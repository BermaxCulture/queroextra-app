
-- Admin marca um repasse como pago: libera as transacoes reservadas (em_saque)
-- para 'sacado' e fecha o pedido. SECURITY DEFINER com checagem de admin.
CREATE OR REPLACE FUNCTION public.admin_pay_withdrawal(
  p_request_id uuid,
  p_comprovante text DEFAULT NULL
)
RETURNS public.withdrawal_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_catalog'
AS $$
DECLARE
  v_req public.withdrawal_requests;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Acesso negado' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_req FROM public.withdrawal_requests
    WHERE id = p_request_id FOR UPDATE;

  IF v_req.id IS NULL THEN
    RAISE EXCEPTION 'Pedido de repasse nao encontrado';
  END IF;
  IF v_req.status <> 'pendente' THEN
    RAISE EXCEPTION 'Este pedido ja foi %', v_req.status;
  END IF;

  -- As transacoes reservadas viram sacado (repasse efetivado).
  UPDATE public.transactions
    SET status = 'sacado'
    WHERE id = ANY (v_req.transaction_ids) AND status = 'em_saque';

  UPDATE public.withdrawal_requests
    SET status = 'pago', paid_at = now(), paid_by = auth.uid(),
        comprovante = COALESCE(p_comprovante, comprovante)
    WHERE id = p_request_id
    RETURNING * INTO v_req;

  RETURN v_req;
END;
$$;

-- Admin cancela um repasse: devolve o saldo reservado (em_saque -> liberado).
CREATE OR REPLACE FUNCTION public.admin_cancel_withdrawal(
  p_request_id uuid,
  p_motivo text DEFAULT NULL
)
RETURNS public.withdrawal_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_catalog'
AS $$
DECLARE
  v_req public.withdrawal_requests;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Acesso negado' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_req FROM public.withdrawal_requests
    WHERE id = p_request_id FOR UPDATE;

  IF v_req.id IS NULL THEN
    RAISE EXCEPTION 'Pedido de repasse nao encontrado';
  END IF;
  IF v_req.status <> 'pendente' THEN
    RAISE EXCEPTION 'Este pedido ja foi %', v_req.status;
  END IF;

  -- Devolve o saldo: as transacoes reservadas voltam a ficar disponiveis.
  UPDATE public.transactions
    SET status = 'liberado'
    WHERE id = ANY (v_req.transaction_ids) AND status = 'em_saque';

  UPDATE public.withdrawal_requests
    SET status = 'cancelado', comprovante = COALESCE(p_motivo, comprovante)
    WHERE id = p_request_id
    RETURNING * INTO v_req;

  RETURN v_req;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_pay_withdrawal(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_cancel_withdrawal(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_pay_withdrawal(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_cancel_withdrawal(uuid, text) TO authenticated;
