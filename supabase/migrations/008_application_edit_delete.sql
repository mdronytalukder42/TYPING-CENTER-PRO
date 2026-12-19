-- TYPING CENTER PRO - Application Edit & Delete with Safe Ledger Reversal (008_application_edit_delete.sql)
-- Adds update_application_atomic and delete_application_atomic RPCs so Owner/Admin/Manager/Cashier
-- and assigned Staff can edit or delete applications safely.
-- Run this once in Supabase Dashboard -> SQL Editor.

CREATE OR REPLACE FUNCTION public.update_application_atomic(
  p_app_id UUID,
  p_payload JSONB
) RETURNS VOID AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT := public.current_user_role();
  v_user_staff_id UUID := public.current_user_staff_id();
  v_prof RECORD;
  v_app RECORD;
  v_service_name TEXT;
  v_cust_name TEXT;
  v_agreed NUMERIC(14,2);
  v_due NUMERIC(14,2);
  v_pay_status TEXT;
  v_new_status TEXT;
  v_gov_charge NUMERIC(14,2);
  v_card_id UUID;
  v_card_holder TEXT;
  v_card_status TEXT;
  v_card_note TEXT;
  v_next_staff UUID;
  v_docs TEXT[];
BEGIN
  IF v_uid IS NULL OR v_role IS NULL THEN
    RAISE EXCEPTION 'Not authenticated.';
  END IF;

  SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid;
  SELECT * INTO v_app FROM public.applications WHERE id = p_app_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Application not found.';
  END IF;

  IF v_role NOT IN ('OWNER', 'ADMIN', 'MANAGER', 'CASHIER') AND v_app.assigned_staff_id <> v_user_staff_id THEN
    RAISE EXCEPTION 'You can only edit your own applications.';
  END IF;

  v_service_name := COALESCE(NULLIF(TRIM(COALESCE(p_payload->>'serviceName', '')), ''), v_app.service_name);
  v_cust_name := COALESCE(NULLIF(TRIM(COALESCE(p_payload->>'customerName', '')), ''), v_app.customer_name);
  v_agreed := GREATEST(0, COALESCE((p_payload->>'agreedAmount')::NUMERIC, v_app.agreed_amount));
  v_new_status := COALESCE(NULLIF(TRIM(COALESCE(p_payload->>'status', '')), ''), v_app.status);
  v_gov_charge := GREATEST(0, COALESCE((p_payload->>'govCharge')::NUMERIC, 0));
  v_card_id := NULLIF(COALESCE(p_payload->>'cardUsedId', ''), '')::UUID;
  v_card_holder := NULLIF(TRIM(COALESCE(p_payload->>'cardHolderName', '')), '');
  v_card_status := COALESCE(NULLIF(TRIM(COALESCE(p_payload->>'cardPaymentStatus', '')), ''), 'Not Required');
  v_card_note := NULLIF(TRIM(COALESCE(p_payload->>'cardPaidNote', '')), '');

  IF v_card_status NOT IN ('Not Required', 'Unpaid', 'Paid') THEN
    v_card_status := 'Not Required';
  END IF;

  IF v_card_id IS NOT NULL AND v_card_holder IS NULL THEN
    SELECT card_owner || ' (' || bank_name || ' •••• ' || last_four_digits || ')'
      INTO v_card_holder
      FROM public.staff_cards
     WHERE id = v_card_id;
  END IF;

  v_due := GREATEST(0, ROUND(v_agreed - v_app.paid_amount, 2));
  v_pay_status := CASE
    WHEN v_app.paid_amount <= 0 THEN 'Unpaid'
    WHEN v_due > 0 THEN 'Partially Paid'
    ELSE 'Paid'
  END;

  v_next_staff := CASE
    WHEN v_role IN ('OWNER', 'ADMIN', 'MANAGER') AND NULLIF(COALESCE(p_payload->>'assignedStaffId', ''), '') IS NOT NULL
      THEN (p_payload->>'assignedStaffId')::UUID
    ELSE v_app.assigned_staff_id
  END;

  IF p_payload ? 'documents' AND jsonb_typeof(p_payload->'documents') = 'array' THEN
    SELECT ARRAY(SELECT jsonb_array_elements_text(p_payload->'documents')) INTO v_docs;
  ELSE
    v_docs := v_app.documents;
  END IF;

  UPDATE public.applications
     SET service_name = v_service_name,
         category_label = NULLIF(TRIM(COALESCE(p_payload->>'categoryLabel', '')), ''),
         customer_name = v_cust_name,
         applicant_phone = NULLIF(TRIM(COALESCE(p_payload->>'applicantPhone', '')), ''),
         assigned_staff_id = v_next_staff,
         reference_number = NULLIF(TRIM(COALESCE(p_payload->>'referenceNumber', '')), ''),
         deadline = COALESCE(NULLIF(COALESCE(p_payload->>'deadline', ''), '')::DATE, v_app.deadline),
         status = v_new_status,
         agreed_amount = v_agreed,
         due_amount = v_due,
         payment_status = v_pay_status,
         gov_charge = v_gov_charge,
         card_used_id = v_card_id,
         card_holder_name = v_card_holder,
         card_payment_status = v_card_status,
         card_paid_at = CASE
           WHEN v_card_status = 'Paid' THEN COALESCE(v_app.card_paid_at, NOW())
           ELSE NULL
         END,
         card_paid_note = v_card_note,
         documents = COALESCE(v_docs, '{}'),
         notes = NULLIF(TRIM(COALESCE(p_payload->>'notes', '')), '')
   WHERE id = p_app_id;

  IF v_new_status <> v_app.status THEN
    INSERT INTO public.application_status_history (application_id, status, changed_by, changed_by_name, note)
    VALUES (
      p_app_id,
      v_new_status,
      v_uid,
      COALESCE(v_prof.full_name, 'User'),
      COALESCE(NULLIF(TRIM(COALESCE(p_payload->>'notes', '')), ''), 'Updated status to ' || v_new_status)
    );
  END IF;

  PERFORM public.write_audit_entry(
    'APPLICATION_UPDATED',
    'applications',
    v_app.application_number,
    jsonb_build_object(
      'serviceName', v_app.service_name,
      'customerName', v_app.customer_name,
      'status', v_app.status,
      'agreedAmount', v_app.agreed_amount,
      'govCharge', v_app.gov_charge
    ),
    jsonb_build_object(
      'serviceName', v_service_name,
      'customerName', v_cust_name,
      'status', v_new_status,
      'agreedAmount', v_agreed,
      'govCharge', v_gov_charge,
      'cardHolderName', v_card_holder,
      'cardPaymentStatus', v_card_status
    )
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.delete_application_atomic(
  p_app_id UUID,
  p_reason TEXT DEFAULT 'Deleted from Application Tracking'
) RETURNS VOID AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT := public.current_user_role();
  v_user_staff_id UUID := public.current_user_staff_id();
  v_app RECORD;
  v_pay RECORD;
  v_cash_acc RECORD;
  v_bank_acc RECORD;
  v_next_bal NUMERIC(14,2);
  v_clean_reason TEXT := COALESCE(NULLIF(TRIM(COALESCE(p_reason, '')), ''), 'Deleted from Application Tracking');
BEGIN
  IF v_uid IS NULL OR v_role IS NULL THEN
    RAISE EXCEPTION 'Not authenticated.';
  END IF;

  SELECT * INTO v_app FROM public.applications WHERE id = p_app_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Application not found.';
  END IF;

  IF v_role NOT IN ('OWNER', 'ADMIN', 'MANAGER', 'CASHIER') AND v_app.assigned_staff_id <> v_user_staff_id THEN
    RAISE EXCEPTION 'You can only delete your own applications.';
  END IF;

  -- Reverse any ledger-posted payments before deleting application
  FOR v_pay IN
    SELECT * FROM public.application_payments
     WHERE application_id = p_app_id AND posted_to_ledger = TRUE
  LOOP
    IF v_pay.method = 'Cash' THEN
      SELECT * INTO v_cash_acc FROM public.cash_accounts WHERE staff_id = COALESCE(v_user_staff_id, v_app.assigned_staff_id) FOR UPDATE;
      IF NOT FOUND THEN
        SELECT * INTO v_cash_acc FROM public.cash_accounts WHERE owner_type = 'OWNER_MAIN' ORDER BY created_at LIMIT 1 FOR UPDATE;
      END IF;
      IF FOUND THEN
        v_next_bal := ROUND(v_cash_acc.current_balance - v_pay.amount, 2);
        UPDATE public.cash_accounts SET current_balance = v_next_bal, updated_at = NOW() WHERE id = v_cash_acc.id;
        INSERT INTO public.cash_transactions (
          reference_number, cash_account_id, staff_id, transaction_type, direction,
          amount, balance_after, reason, created_by, approved_by, status
        ) VALUES (
          'APP-DEL-' || LPAD(nextval('public.seq_csh_code')::TEXT, 4, '0'),
          v_cash_acc.id, v_cash_acc.staff_id, 'CASH_REFUND', 'OUT',
          v_pay.amount, v_next_bal,
          'Deleted application ' || v_app.application_number || ': ' || v_clean_reason,
          v_uid, v_uid, 'Posted'
        );
      END IF;
    ELSIF v_pay.method = 'Cash to Owner' THEN
      SELECT * INTO v_cash_acc FROM public.cash_accounts WHERE owner_type = 'OWNER_MAIN' ORDER BY created_at LIMIT 1 FOR UPDATE;
      IF FOUND THEN
        v_next_bal := ROUND(v_cash_acc.current_balance - v_pay.amount, 2);
        UPDATE public.cash_accounts SET current_balance = v_next_bal, updated_at = NOW() WHERE id = v_cash_acc.id;
        INSERT INTO public.cash_transactions (
          reference_number, cash_account_id, staff_id, transaction_type, direction,
          amount, balance_after, reason, created_by, approved_by, status
        ) VALUES (
          'APP-DEL-' || LPAD(nextval('public.seq_csh_code')::TEXT, 4, '0'),
          v_cash_acc.id, v_cash_acc.staff_id, 'CASH_REFUND', 'OUT',
          v_pay.amount, v_next_bal,
          'Deleted application ' || v_app.application_number || ': ' || v_clean_reason,
          v_uid, v_uid, 'Posted'
        );
      END IF;
    ELSIF v_pay.method IN ('Fawran', 'Owner Transfer', 'Bank Transfer', 'Card') THEN
      SELECT * INTO v_bank_acc FROM public.bank_accounts ORDER BY created_at LIMIT 1 FOR UPDATE;
      IF FOUND THEN
        v_next_bal := ROUND(v_bank_acc.current_balance - v_pay.amount, 2);
        UPDATE public.bank_accounts SET current_balance = v_next_bal WHERE id = v_bank_acc.id;
        INSERT INTO public.bank_transactions (
          reference_number, bank_account_id, transaction_type, direction,
          amount, balance_after, description, is_reconciled, created_by, status
        ) VALUES (
          'BNK-ADEL-' || LPAD(nextval('public.seq_bnk_code')::TEXT, 4, '0'),
          v_bank_acc.id, 'Reconciliation', 'OUT', v_pay.amount, v_next_bal,
          'Deleted application ' || v_app.application_number || ': ' || v_clean_reason,
          TRUE, v_uid, 'Posted'
        );
      END IF;
    END IF;
  END LOOP;

  DELETE FROM public.applications WHERE id = p_app_id;

  PERFORM public.write_audit_entry(
    'APPLICATION_UPDATED',
    'applications',
    v_app.application_number,
    jsonb_build_object(
      'serviceName', v_app.service_name,
      'customerName', v_app.customer_name,
      'agreedAmount', v_app.agreed_amount,
      'paidAmount', v_app.paid_amount,
      'status', v_app.status
    ),
    jsonb_build_object('deleted', TRUE, 'reason', v_clean_reason)
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.update_application_atomic(UUID, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_application_atomic(UUID, JSONB) TO authenticated;

REVOKE ALL ON FUNCTION public.delete_application_atomic(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_application_atomic(UUID, TEXT) TO authenticated;

NOTIFY pgrst, 'reload schema';
