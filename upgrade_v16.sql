-- Dedicated test project only. Run after upgrade_v14.sql; V1.5 has no migration.
begin;
alter table skill_private.codes add column recovery_uid uuid;
create table skill_private.recovery_log (id bigint generated always as identity primary key, class_name text not null, student_no text not null, old_uid uuid not null, new_uid uuid, actor uuid not null, action text not null, happened_at timestamptz not null default now());
revoke all on skill_private.recovery_log from public,anon,authenticated;
-- Recovery uses the existing one-time code flow. Old access is disabled only on successful redemption.
create function public.skill_issue_recovery(p_student_no text,p_code text) returns void language plpgsql security definer set search_path='' as $$
declare c text; u uuid;
begin
 select class_name into c from public.skill_members where uid=auth.uid() and enabled and role='teacher';
 if c is null or p_code is null or p_code !~ '^[0-9a-f]{32}$' then raise exception 'Invalid request'; end if;
 select uid into u from public.skill_roster where class_name=c and student_no=p_student_no for update;
 if u is null or not exists(select 1 from public.skill_members where uid=u and role='student' and enabled and class_name=c) then raise exception 'Student not bound or inactive'; end if;
 insert into skill_private.codes(class_name,student_no,digest,expires_at,recovery_uid) values(c,p_student_no,pg_catalog.sha256(pg_catalog.convert_to(p_code,'UTF8')),now()+interval '24 hours',u) on conflict(class_name,student_no) do update set digest=excluded.digest,expires_at=excluded.expires_at,recovery_uid=excluded.recovery_uid;
 insert into skill_private.recovery_log(class_name,student_no,old_uid,actor,action) values(c,p_student_no,u,auth.uid(),'issued');
end $$;
revoke all on function public.skill_issue_recovery(text,text) from public,anon,authenticated;
grant execute on function public.skill_issue_recovery(text,text) to authenticated;
create or replace function public.skill_claim_code(p_code text) returns void language plpgsql security definer set search_path='' as $$
declare r skill_private.codes%rowtype; u uuid; n integer; f public.skill_forms%rowtype;
begin
 if auth.uid() is null or p_code is null or p_code !~ '^[0-9a-f]{32}$' or coalesce(auth.jwt()->>'is_anonymous','false') <> 'true' then raise exception 'Invalid code or session'; end if;
 if exists(select 1 from public.skill_members where uid=auth.uid()) then raise exception 'Already bound; switch account'; end if;
 select * into r from skill_private.codes where digest=pg_catalog.sha256(pg_catalog.convert_to(p_code,'UTF8')) and expires_at>now();
 if not found then raise exception 'Invalid or expired code'; end if;
 select uid into u from public.skill_roster where class_name=r.class_name and student_no=r.student_no for update;
 if not found or u is distinct from r.recovery_uid then raise exception 'Binding changed'; end if;
 delete from skill_private.codes where class_name=r.class_name and student_no=r.student_no and digest=r.digest and expires_at>now();
 get diagnostics n=row_count; if n<>1 then raise exception 'Invalid or expired code'; end if;
 insert into public.skill_members(uid,role,class_name) values(auth.uid(),'student',r.class_name);
 if u is not null then
  update public.skill_members set enabled=false where uid=u and role='student' and class_name=r.class_name and enabled;
  if not found then raise exception 'Old account inactive'; end if;
  select * into f from public.skill_forms where uid=u for update;
  if found then
   delete from public.skill_forms where uid=u;
   insert into public.skill_forms(uid,data,status,paid,note,updated_at) values(auth.uid(),f.data,f.status,f.paid,f.note,f.updated_at);
  end if;
  insert into skill_private.recovery_log(class_name,student_no,old_uid,new_uid,actor,action) values(r.class_name,r.student_no,u,auth.uid(),auth.uid(),'claimed');
 end if;
 update public.skill_roster set uid=auth.uid() where class_name=r.class_name and student_no=r.student_no;
end $$;
-- Explicit server validation on browser writes; recovery is a privileged transaction preserving the original record verbatim.
create or replace function public.skill_guard_update() returns trigger language plpgsql security invoker set search_path='' as $$
declare teacher boolean; d jsonb; ident text; birth date; k text; i int; total int:=0; weights int[]:=array[7,9,10,5,8,4,2,1,6,3,7,9,10,5,8,4,2]; pic bytea; nation_map jsonb:= '{"汉族": "01", "蒙古族": "02", "回族": "03", "藏族": "04", "维吾尔族": "05", "苗族": "06", "彝族": "07", "壮族": "08", "布依族": "09", "朝鲜族": "10", "满族": "11", "侗族": "12", "瑶族": "13", "白族": "14", "土家族": "15", "哈尼族": "16", "哈萨克族": "17", "傣族": "18", "黎族": "19", "傈傈族": "20", "佤族": "21", "畲族": "22", "高山族": "23", "拉祜族": "24", "水族": "25", "东乡族": "26", "纳西族": "27", "景颇族": "28", "柯尔克孜族": "29", "土族": "30", "达翰尔族": "31", "仫佬族": "32", "羌族": "33", "布朗族": "34", "撒拉族": "35", "毛南族": "36", "仡佬族": "37", "锡伯族": "38", "阿昌族": "39", "普米族": "40", "塔吉克族": "41", "怒族": "42", "乌孜别克族": "43", "俄罗斯族": "44", "鄂温克族": "45", "德昂族": "46", "保安族": "47", "裕固族": "48", "京族": "49", "塔塔尔族": "50", "独龙族": "51", "鄂伦春族": "52", "赫哲族": "53", "门巴族": "54", "珞巴族": "55", "基诺族": "56", "外国血统": "57", "其他": "99"}'::jsonb;
begin
 if current_user not in ('authenticated','anon') then return new; end if;
 select exists(select 1 from public.skill_members m where m.uid=auth.uid() and m.enabled and m.role='teacher') into teacher;
 if tg_op='UPDATE' then
  if new.uid<>old.uid or old.status='locked' then raise exception 'Locked record or owner change'; end if;
  if teacher then
   if new.data is distinct from old.data then raise exception 'Teacher must return for correction'; end if;
   if new.status='locked' and old.status<>'approved' then raise exception 'Approve first'; end if;
   if new.status='submitted' and old.status<>'submitted' then raise exception 'Invalid status transition'; end if;
   if new.status='returned' and btrim(new.note)='' then raise exception 'Return reason required'; end if;
  else
   if old.status not in ('submitted','returned') or new.status<>'submitted' or new.paid is distinct from old.paid or new.note<>'' then raise exception 'Invalid student update'; end if;
  end if;
 end if;
 if tg_op='UPDATE' and teacher and new.status='returned' then
  if new.paid is distinct from old.paid then raise exception 'Change payment separately'; end if;
  new.updated_at:=now(); return new;
 end if;
 d:=new.data; ident:=d->>'id';
 if jsonb_typeof(d) is distinct from 'object' or coalesce(ident,'') !~ '^[0-9]{17}[0-9X]$' then raise exception 'Invalid ID'; end if;
 for i in 1..17 loop total:=total+substr(ident,i,1)::int*weights[i]; end loop;
 if substr('10X98765432',total%11+1,1)<>right(ident,1) then raise exception 'Invalid ID checksum'; end if;
 birth:=make_date(substr(ident,7,4)::int,substr(ident,11,2)::int,substr(ident,13,2)::int);
 if birth>current_date or d->>'birth' is distinct from to_char(birth,'YYYY-MM-DD') or d->>'gender' is distinct from case when substr(ident,17,1)::int%2=1 then '男' else '女' end then raise exception 'Birth or gender mismatch'; end if;
 if coalesce(d->>'choice','') not in ('参加考试','自愿放弃','已有证书免申报') then raise exception 'Invalid choice'; end if;
 if d->>'choice'<>'参加考试' and new.paid then raise exception 'No payment for nonparticipants'; end if;
 if new.status='locked' and d->>'choice'='参加考试' and not new.paid then raise exception 'Payment required'; end if;
 -- A teacher may return a legacy invalid row without changing its data, but cannot approve/lock it.
 if d->>'choice'='参加考试' and new.status<>'returned' then
  if coalesce(d->>'level','') not in ('三级','四级') or coalesce(d->>'job','') not in ('电工','车工（数控车工）','汽车维修工','养老护理员','保健按摩师','计算机维修工','信息通信网络运行管理员','网络与信息安全管理员') then raise exception 'Invalid job or level'; end if;
  if extract(year from age((now() at time zone 'Asia/Shanghai')::date,birth)) < case when d->>'level'='三级' then 18 else 16 end then raise exception 'Under age'; end if;
  if nation_map->>(d->>'nation') is null or nation_map->>(d->>'nation') is distinct from d->>'nationCode' or coalesce(d->>'eduCode','') not in ('10','20','30','40','50','51','52','60','61','70','80','90') then raise exception 'Invalid dictionary code'; end if;
  foreach k in array array['homeProvince','homeCity','province','city'] loop if coalesce(d->>k,'') !~ '^[0-9]{6}$' then raise exception 'Invalid region code'; end if; end loop;
  foreach k in array array['enroll','graduate'] loop if coalesce(d->>k,'') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or to_char((d->>k)::date,'YYYY-MM-DD') is distinct from d->>k then raise exception 'Invalid date'; end if; end loop;
  if (d->>'graduate')::date < (d->>'enroll')::date or coalesce(d->>'phone','') !~ '^1[0-9]{10}$' then raise exception 'Invalid dates or phone'; end if;
  foreach k in array array['department','major','email','address','resume','duration','education','politics'] loop if btrim(coalesce(d->>k,''))='' then raise exception 'Missing required field: %',k; end if; end loop;
  if coalesce(d->>'photo','') !~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$' then raise exception 'JPEG required'; end if;
  pic:=decode(split_part(d->>'photo',',',2),'base64');
  if octet_length(pic)<4 or octet_length(pic)>=20000 or substring(pic from 1 for 2)<>decode('ffd8','hex') or substring(pic from octet_length(pic)-1 for 2)<>decode('ffd9','hex') then raise exception 'Invalid JPEG size or markers'; end if;
 end if;
 new.updated_at:=now(); return new;
end $$;
drop trigger skill_guard_update on public.skill_forms;
create trigger skill_guard_update before insert or update on public.skill_forms for each row execute function public.skill_guard_update();
commit;
