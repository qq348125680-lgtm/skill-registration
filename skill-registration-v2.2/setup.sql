-- Run once in Supabase SQL Editor. No changes to existing business tables.
create table if not exists public.skill_members (uid uuid primary key references auth.users(id), role text not null check(role in ('teacher','student')), class_name text not null, enabled boolean not null default true);
create table if not exists public.skill_forms (uid uuid primary key references public.skill_members(uid), data jsonb not null, status text not null default 'submitted' check(status in ('submitted','returned','approved','locked')), paid boolean not null default false, note text not null default '', updated_at timestamptz not null default now(), check(octet_length(data::text)<100000));
alter table public.skill_members enable row level security;
alter table public.skill_forms enable row level security;
revoke all on public.skill_members,public.skill_forms from anon,authenticated;
grant select on public.skill_members to authenticated;
grant select,insert,update on public.skill_forms to authenticated;
create policy skill_member_self on public.skill_members for select to authenticated using(uid=auth.uid() and enabled);
create policy skill_form_read on public.skill_forms for select to authenticated using(exists(select 1 from public.skill_members m where m.uid=auth.uid() and m.enabled and (m.role='teacher' or skill_forms.uid=m.uid)));
create policy skill_form_insert on public.skill_forms for insert to authenticated with check(uid=auth.uid() and status='submitted' and not paid and note='' and exists(select 1 from public.skill_members m where m.uid=auth.uid() and m.enabled and m.role='student'));
create policy skill_form_update on public.skill_forms for update to authenticated using(exists(select 1 from public.skill_members m where m.uid=auth.uid() and m.enabled and (m.role='teacher' or (skill_forms.uid=m.uid and status in ('submitted','returned'))))) with check(exists(select 1 from public.skill_members m where m.uid=auth.uid() and m.enabled and (m.role='teacher' or (skill_forms.uid=m.uid and status='submitted' and note=''))));
-- Add users in Authentication > Users, then register their UUIDs here, e.g.
-- insert into public.skill_members(uid,role,class_name) values ('actual-uuid','teacher','经信系');

-- Protect primary key and final submissions from all browser updates.
create or replace function public.skill_guard_update() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.uid <> old.uid then raise exception 'Cannot change owner'; end if;
  if old.status = 'locked' then raise exception 'Locked submission'; end if;
  if not exists(select 1 from public.skill_members m where m.uid=auth.uid() and m.enabled and m.role='teacher') then
    if new.paid is distinct from old.paid then raise exception 'Cannot modify payment'; end if;
  end if;
  return new;
end; $$;
create trigger skill_guard_update before update on public.skill_forms for each row execute function public.skill_guard_update();
