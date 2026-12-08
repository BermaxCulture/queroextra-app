-- Auto-aprovacao de empresas: novas empresas entram como 'aprovado' por padrao.
-- O cliente de cadastro (createEmpresaRecords) nao envia mais 'status', para nao
-- disparar o guard guard_companies_privileged (que so permite admin/service_role
-- alterar o status, inclusive pelo caminho ON CONFLICT do upsert).
alter table public.companies alter column status set default 'aprovado';
