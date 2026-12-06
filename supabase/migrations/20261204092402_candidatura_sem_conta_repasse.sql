-- Permite candidatura mesmo sem a conta de repasse (ValidaPay) aprovada.
-- O repasse passa a ser exigido somente no momento do pagamento, nao na candidatura.
-- Mantem as protecoes: so a propria pessoa se candidata e a empresa nao pode estar bloqueando.

-- Remove a politica que exigia onboarding aprovado. Ela tambem nao checava
-- freelancer_id nem bloqueio, o que permitia a um aprovado inserir candidatura
-- como outra pessoa ou para empresa que o bloqueou; drop fecha essa brecha.
DROP POLICY IF EXISTS "candidatura_requer_onboarding_aprovado" ON public.applications;

-- Reescreve a politica principal de insercao sem o gate de onboarding aprovado.
DROP POLICY IF EXISTS "applications: inserção pelo freelancer" ON public.applications;

CREATE POLICY "applications: inserção pelo freelancer"
ON public.applications
FOR INSERT
TO authenticated
WITH CHECK (
  (NOT is_blocked_by_company((
    SELECT jobs.company_id FROM jobs WHERE jobs.id = applications.job_id
  )))
  AND (freelancer_id IN (
    SELECT freelancers.id FROM freelancers WHERE freelancers.profile_id = auth.uid()
  ))
);