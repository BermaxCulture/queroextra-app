-- Remove a leitura direta de perfis de empresa por usuarios em geral.
-- Nome e avatar das empresas passam a vir por get_company_cards. Leitura do
-- proprio perfil, admin e empresa participante seguem nas demais policies.

DROP POLICY IF EXISTS "profiles: leitura pública de empresas" ON public.profiles;
