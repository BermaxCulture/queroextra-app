-- C1: profiles.tipo e status só admin/backend podem mudar
create or replace function public.guard_profiles_privileged()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if is_admin() or auth.role() = 'service_role' then return new; end if;
  if new.tipo   is distinct from old.tipo   then raise exception 'Alteracao de tipo nao permitida'; end if;
  if new.status is distinct from old.status then raise exception 'Alteracao de status nao permitida'; end if;
  return new;
end $$;
drop trigger if exists trg_guard_profiles_privileged on public.profiles;
create trigger trg_guard_profiles_privileged before update on public.profiles
  for each row execute function public.guard_profiles_privileged();

-- C1b: freelancers campos de onboarding/ValidaPay
create or replace function public.guard_freelancers_privileged()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if is_admin() or auth.role() = 'service_role' then return new; end if;
  if new.validapay_onboarding_status is distinct from old.validapay_onboarding_status
     or new.validapay_account_number is distinct from old.validapay_account_number
     or new.validapay_form_id        is distinct from old.validapay_form_id
     or new.cpf                      is distinct from old.cpf then
    raise exception 'Alteracao de campos de onboarding/ValidaPay nao permitida';
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_freelancers_privileged on public.freelancers;
create trigger trg_guard_freelancers_privileged before update on public.freelancers
  for each row execute function public.guard_freelancers_privileged();

-- C1c: companies.status
create or replace function public.guard_companies_privileged()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if is_admin() or auth.role() = 'service_role' then return new; end if;
  if new.status is distinct from old.status then raise exception 'Alteracao de status da empresa nao permitida'; end if;
  return new;
end $$;
drop trigger if exists trg_guard_companies_privileged on public.companies;
create trigger trg_guard_companies_privileged before update on public.companies
  for each row execute function public.guard_companies_privileged();

-- C2: signup não confia no tipo do metadata
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  user_tipo text;
  user_habilidades text[];
  user_nome text;
begin
  user_tipo := case when new.raw_user_meta_data->>'tipo' = 'empresa' then 'empresa' else 'freelancer' end;
  user_nome := coalesce(new.raw_user_meta_data->>'nome_empresa', new.raw_user_meta_data->>'nome');
  insert into public.profiles (id, tipo, nome, email, celular, status)
  values (new.id, user_tipo, user_nome, new.email,
    coalesce(new.raw_user_meta_data->>'celular', new.raw_user_meta_data->>'telefone'), 'ativo')
  on conflict (id) do nothing;
  if user_tipo = 'freelancer' then
    if new.raw_user_meta_data->'habilidades' is not null
       and jsonb_typeof(new.raw_user_meta_data->'habilidades') = 'array' then
      select coalesce(array_agg(elem), '{}') into user_habilidades
      from jsonb_array_elements_text(new.raw_user_meta_data->'habilidades') as elem;
    else user_habilidades := '{}'; end if;
    insert into public.freelancers (profile_id, cpf, habilidades)
    values (new.id, new.raw_user_meta_data->>'cpf', user_habilidades)
    on conflict (profile_id) do nothing;
  elsif user_tipo = 'empresa' then
    insert into public.companies (profile_id, cnpj_cpf, area, status)
    values (new.id, new.raw_user_meta_data->>'cnpj_cpf', new.raw_user_meta_data->>'area', 'pendente')
    on conflict (profile_id) do nothing;
  end if;
  return new;
end $$;

-- Higiene: anon não precisa de UPDATE nessas tabelas
revoke update on public.profiles, public.freelancers, public.companies from anon;