-- Auto-aprovacao: a trigger de criacao de usuario (handle_new_user) nao deve mais
-- forcar 'pendente' na empresa. O status fica a cargo do DEFAULT da coluna
-- companies.status ('aprovado'), definido na migracao companies_status_default_aprovado.
CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    -- Sem 'status': usa o DEFAULT da coluna ('aprovado'). Auto-aprovacao.
    insert into public.companies (profile_id, cnpj_cpf, area)
    values (new.id, new.raw_user_meta_data->>'cnpj_cpf', new.raw_user_meta_data->>'area')
    on conflict (profile_id) do nothing;
  end if;
  return new;
end $function$;
