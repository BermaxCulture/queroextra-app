-- RPC: card da empresa (nome + avatar) para exibir nas telas do freelancer.
CREATE OR REPLACE FUNCTION public.get_company_cards(p_ids uuid[])
RETURNS TABLE (company_id uuid, profile_id uuid, nome text, avatar_url text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
  SELECT c.id, p.id, p.nome, p.avatar_url
  FROM public.companies c
  JOIN public.profiles p ON p.id = c.profile_id
  WHERE c.id = ANY (p_ids);
$$;

REVOKE ALL ON FUNCTION public.get_company_cards(uuid[]) FROM public;
GRANT EXECUTE ON FUNCTION public.get_company_cards(uuid[]) TO anon, authenticated;
