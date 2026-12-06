-- Endereco estruturado da vaga para o mapa de vagas.
ALTER TABLE public.jobs
  ADD COLUMN IF NOT EXISTS cep text,
  ADD COLUMN IF NOT EXISTS numero text,
  ADD COLUMN IF NOT EXISTS latitude double precision,
  ADD COLUMN IF NOT EXISTS longitude double precision;

COMMENT ON COLUMN public.jobs.latitude IS 'Latitude do local da vaga (geocodificada do CEP) para exibir no mapa de vagas';
COMMENT ON COLUMN public.jobs.longitude IS 'Longitude do local da vaga (geocodificada do CEP) para exibir no mapa de vagas';