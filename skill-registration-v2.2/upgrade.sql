-- Run after setup.sql, on a dedicated test project first.
create table if not exists public.skill_roster (
 class_name text not null, student_no text not null, name text not null,
 uid uuid unique references auth.users(id), primary key(class_name,student_no)
);
alter table public.skill_roster enable row level security;
revoke all on public.skill_roster from anon,authenticated;
grant select,insert,update on public.skill_roster to authenticated;
create policy skill_roster_read on public.skill_roster for select to authenticated using (exists(select 1 from public.skill_members m where m.uid=auth.uid() and m.enabled and m.class_name=skill_roster.class_name and (m.role='teacher' or skill_roster.uid=m.uid)));
create policy skill_roster_add on public.skill_roster for insert to authenticated with check (uid is null and exists(select 1 from public.skill_members m where m.uid=auth.uid() and m.enabled and m.role='teacher' and m.class_name=skill_roster.class_name));
-- Account binding is performed by the SQL administrator; teachers can import only unbound rows.
revoke update on public.skill_roster from authenticated;
drop policy skill_form_read on public.skill_forms;
create policy skill_form_read on public.skill_forms for select to authenticated using(exists(select 1 from public.skill_members m where m.uid=auth.uid() and m.enabled and (skill_forms.uid=m.uid or (m.role='teacher' and exists(select 1 from public.skill_roster r where r.uid=skill_forms.uid and r.class_name=m.class_name)))));
drop policy skill_form_insert on public.skill_forms;
create policy skill_form_insert on public.skill_forms for insert to authenticated with check(uid=auth.uid() and status='submitted' and not paid and note='' and exists(select 1 from public.skill_members m join public.skill_roster r on r.uid=m.uid and r.class_name=m.class_name where m.uid=auth.uid() and m.enabled and m.role='student' and data->>'className'=r.class_name and data->>'name'=r.name and data->>'studentNo'=r.student_no));
drop policy skill_form_update on public.skill_forms;
create policy skill_form_update on public.skill_forms for update to authenticated using(exists(select 1 from public.skill_members m join public.skill_roster r on r.class_name=m.class_name and r.uid=skill_forms.uid where m.uid=auth.uid() and m.enabled and (m.role='teacher' or (m.uid=skill_forms.uid and status in ('submitted','returned'))))) with check(exists(select 1 from public.skill_members m join public.skill_roster r on r.class_name=m.class_name and r.uid=skill_forms.uid where m.uid=auth.uid() and m.enabled and data->>'className'=r.class_name and data->>'name'=r.name and data->>'studentNo'=r.student_no and (m.role='teacher' or (m.uid=skill_forms.uid and status='submitted' and note=''))));
