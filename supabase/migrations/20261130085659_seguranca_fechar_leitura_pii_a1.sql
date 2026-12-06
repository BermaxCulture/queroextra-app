create or replace function public.company_can_view_freelancer(p_freelancer_id uuid)
returns boolean language sql security definer stable set search_path = public, pg_catalog as $$
  select exists (
    select 1 from applications a
    join jobs j on j.id = a.job_id
    join companies c on c.id = j.company_id
    where a.freelancer_id = p_freelancer_id and c.profile_id = auth.uid()
  );
$$;
revoke execute on function public.company_can_view_freelancer(uuid) from anon, public;
grant execute on function public.company_can_view_freelancer(uuid) to authenticated;

create or replace function public.company_can_view_profile(p_profile_id uuid)
returns boolean language sql security definer stable set search_path = public, pg_catalog as $$
  select exists (
    select 1 from applications a
    join freelancers f on f.id = a.freelancer_id
    join jobs j on j.id = a.job_id
    join companies c on c.id = j.company_id
    where f.profile_id = p_profile_id and c.profile_id = auth.uid()
  );
$$;
revoke execute on function public.company_can_view_profile(uuid) from anon, public;
grant execute on function public.company_can_view_profile(uuid) to authenticated;

drop policy "freelancers: leitura autenticada" on public.freelancers;
create policy "freelancers: leitura propria admin ou empresa participante"
  on public.freelancers for select
  using ( profile_id = auth.uid() or is_admin() or public.company_can_view_freelancer(id) );

drop policy "profiles: leitura autenticada" on public.profiles;
create policy "profiles: leitura propria admin ou empresa participante"
  on public.profiles for select
  using ( id = auth.uid() or is_admin() or public.company_can_view_profile(id) );