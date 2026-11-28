-- Apply after setup.sql and upgrade.sql. Enable anonymous sign-ins and CAPTCHA in Auth settings.
-- Only a teacher in the roster's class can issue a code; codes are random, hashed, expire after 7 days.
create schema if not exists skill_private;
revoke all on schema skill_private from public,anon,authenticated;
create table skill_private.codes (class_name text not null, student_no text not null, digest bytea unique not null, expires_at timestamptz not null, primary key(class_name,student_no), foreign key(class_name,student_no) references public.skill_roster(class_name,student_no) on delete cascade);
revoke all on skill_private.codes from public,anon,authenticated;
create function public.skill_issue_code(p_student_no text,p_code text) returns void language plpgsql security definer set search_path='' as $$
declare c text;
begin
 select class_name into c from public.skill_members where uid=auth.uid() and enabled and role='teacher';
 if c is null or p_code !~ '^[0-9a-f]{32}$' then raise exception 'Invalid request'; end if;
 perform 1 from public.skill_roster where class_name=c and student_no=p_student_no and uid is null for update;
 if not found then raise exception 'Student already bound or not found'; end if;
 insert into skill_private.codes values(c,p_student_no,pg_catalog.sha256(pg_catalog.convert_to(p_code,'UTF8')),now()+interval '7 days') on conflict(class_name,student_no) do update set digest=excluded.digest,expires_at=excluded.expires_at;
end $$;
revoke all on function public.skill_issue_code(text,text) from public,anon,authenticated;
grant execute on function public.skill_issue_code(text,text) to authenticated;
create function public.skill_claim_code(p_code text) returns void language plpgsql security definer set search_path='' as $$
declare r skill_private.codes%rowtype; n integer;
begin
 if auth.uid() is null or p_code !~ '^[0-9a-f]{32}$' or coalesce(auth.jwt()->>'is_anonymous','false') <> 'true' then raise exception 'Invalid code or session'; end if;
 if exists(select 1 from public.skill_members where uid=auth.uid()) then raise exception 'Already bound'; end if;
 select * into r from skill_private.codes where digest=pg_catalog.sha256(pg_catalog.convert_to(p_code,'UTF8')) and expires_at>now();
 if not found then raise exception 'Invalid or expired code'; end if;
 -- Lock roster first, then consume code, matching issue lock order.
 perform 1 from public.skill_roster where class_name=r.class_name and student_no=r.student_no and uid is null for update;
 if not found then raise exception 'Code already used'; end if;
 delete from skill_private.codes where class_name=r.class_name and student_no=r.student_no and digest=r.digest and expires_at>now();
 get diagnostics n=row_count; if n<>1 then raise exception 'Invalid or expired code'; end if;
 insert into public.skill_members(uid,role,class_name) values(auth.uid(),'student',r.class_name);
 update public.skill_roster set uid=auth.uid() where class_name=r.class_name and student_no=r.student_no;
end $$;
revoke all on function public.skill_claim_code(text) from public,anon,authenticated;
grant execute on function public.skill_claim_code(text) to authenticated;
