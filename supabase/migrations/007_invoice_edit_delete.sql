-- TYPING CENTER PRO - Invoice / Sale Edit & Soft-Delete with Ledger Reversal (007_invoice_edit_delete.sql)
-- Adds update_invoice_atomic and delete_invoice_atomic RPCs so both Owner/Admin/Manager/Cashier
-- and assigned Staff can edit or delete (cancel with full ledger reversal) invoices safely.
-- Run this once in Supabase Dashboard -> SQL Editor.

CREATE OR REPLACE FUNCTION public.update_invoice_atomic(
  p_invoice_id UUID,
  p_customer_name TEXT,
  p_customer_mobile TEXT,
  p_customer_qid TEXT DEFAULT NULL,
  p_notes TEXT DEFAULT NULL,
  p_items JSONB DEFAULT '[]'::JSONB,
  p_assigned_staff_id UUID DEFAULT NULL
) RETURNS VOID AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT := public.current_user_role();
  v_user_staff_id UUID := public.current_user_staff_id();
  v_inv RECORD;
  v_item JSONB;
  v_fallback_cat_id UUID;
  v_cat_id UUID;
  v_qty INT;
  v_gov NUMERIC(14,2);
  v_svc NUMERIC(14,2);
  v_addl NUMERIC(14,2);
  v_disc NUMERIC(14,2);
  v_comm NUMERIC(14,2);
  v_line_total NUMERIC(14,2);
  v_sub_gov NUMERIC(14,2) := 0;
  v_sub_svc NUMERIC(14,2) := 0;
  v_sub_addl NUMERIC(14,2) := 0;
  v_tot_disc NUMERIC(14,2) := 0;
  v_tot_amt NUMERIC(14,2) := 0;
  v_due NUMERIC(14,2) := 0;
  v_status TEXT;
  v_next_staff UUID;
  v_svc_rev NUMERIC(14,2) := 0;
  v_income_count INT := 0;
BEGIN
  IF v_uid IS NULL OR v_role IS NULL THEN
    RAISE EXCEPTION 'Not authenticated.';
  END IF;

  SELECT * INTO v_inv FROM public.invoices WHERE id = p_invoice_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invoice not found.';
  END IF;

  IF v_role NOT IN ('OWNER', 'ADMIN', 'MANAGER', 'CASHIER') AND v_inv.assigned_staff_id <> v_user_staff_id THEN
    RAISE EXCEPTION 'You can only edit your own invoices.';
  END IF;

  IF v_inv.status IN ('Cancelled', 'Refunded') THEN
    RAISE EXCEPTION 'Cannot edit a % invoice.', v_inv.status;
  END IF;

  IF jsonb_typeof(COALESCE(p_items, '[]'::JSONB)) <> 'array' OR jsonb_array_length(COALESCE(p_items, '[]'::JSONB)) = 0 THEN
    RAISE EXCEPTION 'At least one invoice service item is required.';
  END IF;

  SELECT id INTO v_fallback_cat_id FROM public.service_categories ORDER BY sort_order, created_at LIMIT 1;
  IF v_fallback_cat_id IS NULL THEN
    RAISE EXCEPTION 'No service category found.';
  END IF;

  DELETE FROM public.invoice_items WHERE invoice_id = p_invoice_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_qty := GREATEST(1, COALESCE((v_item->>'quantity')::INT, 1));
    v_gov := GREATEST(0, COALESCE((v_item->>'governmentFee')::NUMERIC, 0));
    v_svc := GREATEST(0, COALESCE((v_item->>'serviceCharge')::NUMERIC, 0));
    v_addl := GREATEST(0, COALESCE((v_item->>'additionalCharge')::NUMERIC, 0));
    v_disc := GREATEST(0, COALESCE((v_item->>'discount')::NUMERIC, 0));
    v_comm := GREATEST(0, COALESCE((v_item->>'commissionPerUnit')::NUMERIC, 0));
    v_line_total := GREATEST(0, ROUND(((v_gov + v_svc + v_addl) * v_qty) - v_disc, 2));

    v_cat_id := NULLIF(COALESCE(v_item->>'categoryId', ''), '')::UUID;
    IF v_cat_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.service_categories WHERE id = v_cat_id) THEN
      v_cat_id := v_fallback_cat_id;
    END IF;

    INSERT INTO public.invoice_items (
      invoice_id, service_id, category_id, service_name_en, service_name_ar,
      is_custom_service, quantity, government_fee, service_charge, additional_charge,
      discount, line_total, commission_amount, notes
    ) VALUES (
      p_invoice_id,
      NULLIF(COALESCE(v_item->>'serviceId', ''), '')::UUID,
      v_cat_id,
      COALESCE(NULLIF(TRIM(COALESCE(v_item->>'serviceNameEn', '')), ''), 'Service'),
      COALESCE(NULLIF(TRIM(COALESCE(v_item->>'serviceNameAr', '')), ''), COALESCE(NULLIF(TRIM(COALESCE(v_item->>'serviceNameEn', '')), ''), 'خدمة')),
      COALESCE((v_item->>'isCustomService')::BOOLEAN, FALSE),
      v_qty, v_gov, v_svc, v_addl, v_disc, v_line_total,
      ROUND(v_comm * v_qty, 2),
      NULLIF(TRIM(COALESCE(v_item->>'notes', '')), '')
    );

    v_sub_gov := ROUND(v_sub_gov + (v_gov * v_qty), 2);
    v_sub_svc := ROUND(v_sub_svc + (v_svc * v_qty), 2);
    v_sub_addl := ROUND(v_sub_addl + (v_addl * v_qty), 2);
    v_tot_disc := ROUND(v_tot_disc + v_disc, 2);
  END LOOP;

  v_tot_amt := GREATEST(0, ROUND(v_sub_gov + v_sub_svc + v_sub_addl - v_tot_disc, 2));
  v_due := GREATEST(0, ROUND(v_tot_amt - v_inv.paid_amount, 2));

  IF v_inv.status = 'Draft' THEN
    v_status := 'Draft';
  ELSIF v_inv.paid_amount >= v_tot_amt AND v_tot_amt > 0 THEN
    v_status := 'Paid';
  ELSIF v_inv.paid_amount > 0 THEN
    v_status := 'Partially Paid';
  ELSE
    v_status := 'Finalized';
  END IF;

  v_next_staff := CASE
    WHEN v_role IN ('OWNER', 'ADMIN', 'MANAGER') AND p_assigned_staff_id IS NOT NULL THEN p_assigned_staff_id
    ELSE v_inv.assigned_staff_id
  END;

  UPDATE public.invoices
     SET customer_name = COALESCE(NULLIF(TRIM(COALESCE(p_customer_name, '')), ''), customer_name),
         customer_mobile = COALESCE(NULLIF(TRIM(COALESCE(p_customer_mobile, '')), ''), customer_mobile),
         customer_qid = NULLIF(TRIM(COALESCE(p_customer_qid, '')), ''),
         assigned_staff_id = v_next_staff,
         subtotal_gov_fee = v_sub_gov,
         subtotal_service_charge = v_sub_svc,
         subtotal_additional_charge = v_sub_addl,
         total_discount = v_tot_disc,
         total_amount = v_tot_amt,
         due_amount = v_due,
         status = v_status,
         notes = NULLIF(TRIM(COALESCE(p_notes, '')), ''),
         updated_at = NOW()
   WHERE id = p_invoice_id;

  -- Keep linked single posted income entry in sync with edited service revenue when positive
  v_svc_rev := GREATEST(0, ROUND(v_sub_svc + v_sub_addl - v_tot_disc, 2));
  SELECT COUNT(*) INTO v_income_count
    FROM public.income
   WHERE related_invoice_id = p_invoice_id AND status = 'Posted';
  IF v_income_count = 1 AND v_svc_rev > 0 THEN
    UPDATE public.income
       SET amount = v_svc_rev
     WHERE related_invoice_id = p_invoice_id AND status = 'Posted';
  END IF;

  PERFORM public.write_audit_entry(
    'INVOICE_UPDATED',
    'invoices',
    v_inv.invoice_number,
    jsonb_build_object(
      'customerName', v_inv.customer_name,
      'totalAmount', v_inv.total_amount,
      'govFee', v_inv.subtotal_gov_fee,
      'status', v_inv.status
    ),
    jsonb_build_object(
      'customerName', p_customer_name,
      'totalAmount', v_tot_amt,
      'govFee', v_sub_gov,
      'status', v_status
    )
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.delete_invoice_atomic(
  p_invoice_id UUID,
  p_reason TEXT DEFAULT 'Deleted from Sales Management'
) RETURNS VOID AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT := public.current_user_role();
  v_user_staff_id UUID := public.current_user_staff_id();
  v_inv RECORD;
  v_pay RECORD;
  v_cash_acc RECORD;
  v_bank_acc RECORD;
  v_next_bal NUMERIC(14,2);
  v_clean_reason TEXT := COALESCE(NULLIF(TRIM(COALESCE(p_reason, '')), ''), 'Deleted from Sales Management');
BEGIN
  IF v_uid IS NULL OR v_role IS NULL THEN
    RAISE EXCEPTION 'Not authenticated.';
  END IF;

  SELECT * INTO v_inv FROM public.invoices WHERE id = p_invoice_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invoice not found.';
  END IF;

  IF v_role NOT IN ('OWNER', 'ADMIN', 'MANAGER', 'CASHIER') AND v_inv.assigned_staff_id <> v_user_staff_id THEN
    RAISE EXCEPTION 'You can only delete your own invoices.';
  END IF;

  IF v_inv.status = 'Cancelled' THEN
    RETURN;
  END IF;

  -- Reverse all completed payments so cash/bank balances stay accurate
  FOR v_pay IN SELECT * FROM public.payments WHERE invoice_id = p_invoice_id AND status = 'Completed' LOOP
    IF v_pay.payment_method = 'Cash' THEN
      SELECT * INTO v_cash_acc FROM public.cash_accounts WHERE staff_id = v_pay.collected_by_staff_id FOR UPDATE;
      IF NOT FOUND THEN
        SELECT * INTO v_cash_acc FROM public.cash_accounts WHERE owner_type = 'OWNER_MAIN' FOR UPDATE;
      END IF;
      IF FOUND THEN
        v_next_bal := ROUND(v_cash_acc.current_balance - v_pay.amount, 2);
        UPDATE public.cash_accounts SET current_balance = v_next_bal, updated_at = NOW() WHERE id = v_cash_acc.id;
        INSERT INTO public.cash_transactions (
          reference_number, cash_account_id, staff_id, transaction_type, direction,
          amount, balance_after, reason, related_invoice_id, created_by, approved_by, status
        ) VALUES (
          'DEL-2026-' || LPAD(nextval('public.seq_csh_code')::TEXT, 4, '0'),
          v_cash_acc.id, v_cash_acc.staff_id, 'CASH_REFUND', 'OUT',
          v_pay.amount, v_next_bal, 'Invoice deleted reversal for ' || v_inv.invoice_number || ': ' || v_clean_reason,
          p_invoice_id, v_uid, v_uid, 'Posted'
        );
      END IF;
    ELSIF v_pay.payment_method IN ('Bank Transfer', 'Card') THEN
      IF v_pay.bank_account_id IS NOT NULL THEN
        SELECT * INTO v_bank_acc FROM public.bank_accounts WHERE id = v_pay.bank_account_id FOR UPDATE;
      ELSE
        SELECT * INTO v_bank_acc FROM public.bank_accounts ORDER BY created_at LIMIT 1 FOR UPDATE;
      END IF;
      IF FOUND THEN
        v_next_bal := ROUND(v_bank_acc.current_balance - v_pay.amount, 2);
        UPDATE public.bank_accounts SET current_balance = v_next_bal WHERE id = v_bank_acc.id;
        INSERT INTO public.bank_transactions (
          reference_number, bank_account_id, transaction_type, direction,
          amount, balance_after, description, is_reconciled, created_by, status
        ) VALUES (
          'BNK-DEL-' || LPAD(nextval('public.seq_bnk_code')::TEXT, 4, '0'),
          v_bank_acc.id, 'Reconciliation', 'OUT', v_pay.amount, v_next_bal,
          'Invoice deleted reversal for ' || v_inv.invoice_number || ': ' || v_clean_reason,
          TRUE, v_uid, 'Posted'
        );
      END IF;
    END IF;
  END LOOP;

  UPDATE public.invoices
     SET status = 'Cancelled',
         due_amount = 0,
         notes = CASE
           WHEN NULLIF(TRIM(COALESCE(notes, '')), '') IS NULL THEN 'Deleted: ' || v_clean_reason
           ELSE notes || ' | Deleted: ' || v_clean_reason
         END,
         updated_at = NOW()
   WHERE id = p_invoice_id;

  UPDATE public.payments SET status = 'Refunded' WHERE invoice_id = p_invoice_id AND status = 'Completed';
  UPDATE public.income SET status = 'Reversed' WHERE related_invoice_id = p_invoice_id AND status = 'Posted';
  UPDATE public.commissions SET status = 'Reversed' WHERE invoice_id = p_invoice_id AND status = 'Accrued';

  PERFORM public.write_audit_entry(
    'INVOICE_UPDATED',
    'invoices',
    v_inv.invoice_number,
    jsonb_build_object('status', v_inv.status, 'totalAmount', v_inv.total_amount, 'paidAmount', v_inv.paid_amount),
    jsonb_build_object('status', 'Cancelled', 'reason', v_clean_reason)
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.update_invoice_atomic(UUID, TEXT, TEXT, TEXT, TEXT, JSONB, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_invoice_atomic(UUID, TEXT, TEXT, TEXT, TEXT, JSONB, UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.delete_invoice_atomic(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_invoice_atomic(UUID, TEXT) TO authenticated;

NOTIFY pgrst, 'reload schema';
