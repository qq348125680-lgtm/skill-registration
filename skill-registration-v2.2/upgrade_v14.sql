-- Test project only; after v13.
begin;
create table if not exists public.skill_class_defaults (
 class_name text primary key,
 defaults jsonb not null default '{}'::jsonb check(jsonb_typeof(defaults)='object')
);
alter table public.skill_class_defaults enable row level security;
revoke all on public.skill_class_defaults from anon, authenticated;
grant select,insert,update on public.skill_class_defaults to authenticated;
create policy skill_defaults_read on public.skill_class_defaults for select to authenticated using(exists(select 1 from public.skill_members m where m.uid=auth.uid() and m.enabled and m.class_name=skill_class_defaults.class_name));
create policy skill_defaults_insert on public.skill_class_defaults for insert to authenticated with check(exists(select 1 from public.skill_members m where m.uid=auth.uid() and m.enabled and m.role='teacher' and m.class_name=skill_class_defaults.class_name));
create policy skill_defaults_update on public.skill_class_defaults for update to authenticated using(exists(select 1 from public.skill_members m where m.uid=auth.uid() and m.enabled and m.role='teacher' and m.class_name=skill_class_defaults.class_name)) with check(exists(select 1 from public.skill_members m where m.uid=auth.uid() and m.enabled and m.role='teacher' and m.class_name=skill_class_defaults.class_name));
commit;
