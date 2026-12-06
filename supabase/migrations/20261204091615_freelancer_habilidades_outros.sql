-- Texto livre quando o freelancer escolhe "Outros" nos tipos de serviço.
alter table public.freelancers
  add column if not exists habilidades_outros text;

comment on column public.freelancers.habilidades_outros is 'Descrição livre quando o freelancer marca "Outros" em habilidades';