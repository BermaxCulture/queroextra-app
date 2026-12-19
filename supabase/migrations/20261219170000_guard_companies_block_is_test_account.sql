-- Garante que apenas admin/service_role possa alterar status e is_test_account de companies.
create or replace function public.guard_companies_privileged()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if is_admin() or auth.role() = 'service_role' then return new; end if;
  if new.status is distinct from old.status then
    raise exception 'Alteracao de status da empresa nao permitida';
  end if;
  if new.is_test_account is distinct from old.is_test_account then
    raise exception 'Alteracao de conta de teste nao permitida';
  end if;
  return new;
end $$;
