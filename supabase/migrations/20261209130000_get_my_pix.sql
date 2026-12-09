-- RPC: le a propria chave PIX do freelancer (usada na tela Carteira).
CREATE OR REPLACE FUNCTION public.get_my_pix()
RETURNS TABLE (pix_key text, pix_key_type text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
  SELECT f.pix_key::text, f.pix_key_type::text
  FROM public.freelancers f
  WHERE f.profile_id = auth.uid()
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_my_pix() FROM public;
GRANT EXECUTE ON FUNCTION public.get_my_pix() TO authenticated;
