-- Restringe a leitura das colunas sensiveis de freelancers ao proprio dono
-- (via get_my_pix) e ao service_role. Revoga o SELECT no nivel da tabela e
-- regranta apenas as colunas de exibicao para anon e authenticated.

REVOKE SELECT ON public.freelancers FROM anon, authenticated;

GRANT SELECT (
  id,
  profile_id,
  habilidades,
  habilidades_outros,
  stripe_account_id,
  created_at,
  bio,
  ocupacao,
  anos_experiencia,
  valor_hora,
  raio_km,
  perfil_completo_at,
  validapay_form_id,
  validapay_onboarding_status,
  validapay_url_documentscopy,
  validapay_proposal_id,
  validapay_documents_received_at,
  validapay_approval_seen_at
) ON public.freelancers TO anon, authenticated;
