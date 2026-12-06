
-- Path C (repasse manual): dinheiro entra na conta master via PIX e o admin
-- repassa manualmente ao freelancer. Precisamos de (1) um estado que "reserve"
-- o saldo liberado enquanto o repasse nao foi pago e (2) uma fila de repasses.

-- 1) Novo status de transacao: em_saque (reservado, aguardando repasse manual).
ALTER TABLE public.transactions DROP CONSTRAINT IF EXISTS transactions_status_check;
ALTER TABLE public.transactions ADD CONSTRAINT transactions_status_check
  CHECK (status = ANY (ARRAY['pendente','retido','liberado','em_saque','sacado','estornado']::text[]));

-- 2) Fila de repasses manuais.
CREATE TABLE IF NOT EXISTS public.withdrawal_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  freelancer_id uuid NOT NULL REFERENCES public.freelancers(id) ON DELETE CASCADE,
  valor numeric NOT NULL CHECK (valor > 0),
  pix_key text NOT NULL,
  pix_key_type text NOT NULL,
  cpf text NOT NULL,
  transaction_ids uuid[] NOT NULL,
  status text NOT NULL DEFAULT 'pendente'
    CHECK (status = ANY (ARRAY['pendente','pago','cancelado']::text[])),
  comprovante text,
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz,
  paid_by uuid REFERENCES public.profiles(id),
  is_test boolean NOT NULL DEFAULT false
);

CREATE INDEX IF NOT EXISTS idx_withdrawal_requests_status ON public.withdrawal_requests(status);
CREATE INDEX IF NOT EXISTS idx_withdrawal_requests_freelancer ON public.withdrawal_requests(freelancer_id);

ALTER TABLE public.withdrawal_requests ENABLE ROW LEVEL SECURITY;

-- Freelancer ve apenas os proprios pedidos.
DROP POLICY IF EXISTS withdrawal_requests_select_own ON public.withdrawal_requests;
CREATE POLICY withdrawal_requests_select_own ON public.withdrawal_requests
  FOR SELECT TO authenticated
  USING (freelancer_id IN (SELECT id FROM public.freelancers WHERE profile_id = auth.uid()));

-- Admin ve e gerencia tudo.
DROP POLICY IF EXISTS withdrawal_requests_admin_all ON public.withdrawal_requests;
CREATE POLICY withdrawal_requests_admin_all ON public.withdrawal_requests
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Sem policy de INSERT para freelancer: a solicitacao e criada pela edge
-- function request-withdrawal com service_role (bypassa RLS), que valida saldo
-- e reserva as transacoes atomicamente.

REVOKE ALL ON public.withdrawal_requests FROM anon;
