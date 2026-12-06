
-- Quando uma candidatura e aprovada (contratada, apos o pagamento PIX), a vaga
-- deixa de aceitar novas candidaturas: passa de 'aberta' para 'em_andamento'.
-- Fica em um unico ponto (trigger), cobrindo todos os caminhos que aprovam
-- (simulate-payment, webhook de pagamento, etc.).
CREATE OR REPLACE FUNCTION public.fn_fechar_vaga_ao_contratar()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_catalog'
AS $$
BEGIN
  UPDATE public.jobs
    SET status = 'em_andamento'
    WHERE id = NEW.job_id AND status = 'aberta';
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_fechar_vaga_ao_contratar ON public.applications;
CREATE TRIGGER trg_fechar_vaga_ao_contratar
  AFTER UPDATE OF status ON public.applications
  FOR EACH ROW
  WHEN (NEW.status = 'aprovado' AND OLD.status IS DISTINCT FROM 'aprovado')
  EXECUTE FUNCTION public.fn_fechar_vaga_ao_contratar();

-- Trava no banco: nao da pra se candidatar a uma vaga que nao esteja 'aberta'
-- (ja contratada, finalizada ou cancelada). Recria a policy de insert do
-- freelancer somando a condicao de vaga aberta.
DROP POLICY IF EXISTS "applications: inserção pelo freelancer" ON public.applications;
CREATE POLICY "applications: inserção pelo freelancer" ON public.applications
  FOR INSERT TO public
  WITH CHECK (
    (NOT is_blocked_by_company((SELECT jobs.company_id FROM jobs WHERE jobs.id = applications.job_id)))
    AND (freelancer_id IN (SELECT freelancers.id FROM freelancers WHERE freelancers.profile_id = auth.uid()))
    AND (EXISTS (SELECT 1 FROM jobs WHERE jobs.id = applications.job_id AND jobs.status = 'aberta'))
  );

-- Backfill: fecha vagas que ja tem alguem contratado mas continuaram abertas.
UPDATE public.jobs j
  SET status = 'em_andamento'
  WHERE j.status = 'aberta'
    AND EXISTS (SELECT 1 FROM public.applications a WHERE a.job_id = j.id AND a.status = 'aprovado');
