-- Campos do novo perfil do freelancer (etapa pós-login): o que faz já existe
-- em habilidades; aqui entram experiência, valor/hora, raio de atendimento,
-- coordenadas (mapa + proximidade) e a marca de conclusão da etapa.
alter table public.freelancers
  add column if not exists anos_experiencia text,
  add column if not exists valor_hora numeric(10,2),
  add column if not exists raio_km integer,
  add column if not exists latitude double precision,
  add column if not exists longitude double precision,
  add column if not exists perfil_completo_at timestamptz;

comment on column public.freelancers.anos_experiencia is 'Faixa de experiência: menos_1 | 1_3 | 3_5 | mais_5';
comment on column public.freelancers.valor_hora is 'Valor/hora cobrado pelo freelancer (R$)';
comment on column public.freelancers.raio_km is 'Raio de atendimento em km a partir do endereço';
comment on column public.freelancers.perfil_completo_at is 'Quando o freelancer concluiu a etapa de perfil pós-login';