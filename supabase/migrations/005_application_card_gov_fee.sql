-- TYPING CENTER PRO - Application Gov Charge & Card Holder Settlement Tracking (005_application_card_gov_fee.sql)
-- Adds Gov Charge, Card Used / Card Holder Name, and Card Reimbursement Status (Unpaid / Paid)
-- to public.applications, updates create_application_atomic, and adds update_application_card_settlement.
-- Run this once in Supabase Dashboard -> SQL Editor.

ALTER TABLE public.applications
  ADD COLUMN IF NOT EXISTS gov_charge NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (gov_charge >= 0),
  ADD COLUMN IF NOT EXISTS card_used_id UUID REFERENCES public.staff_cards(id),
  ADD COLUMN IF NOT EXISTS card_holder_name TEXT,
  ADD COLUMN IF NOT EXISTS card_payment_status TEXT NOT NULL DEFAULT 'Not Required'
    CHECK (card_payment_status IN ('Not Required', 'Unpaid', 'Paid')),
  ADD COLUMN IF NOT EXISTS card_paid_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS card_paid_note TEXT;

CREATE OR REPLACE FUNCTION public.create_application_atomic(p_payload JSONB)
RETURNS UUID AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT := public.current_user_role();
  v_user_staff_id UUID := public.current_user_staff_id();
  v_prof RECORD;
  v_cust RECORD;
  v_cust_id UUID;
  v_cust_name TEXT;
  v_cust_phone TEXT;
  v_app_number TEXT;
  v_app_id UUID;
  v_agreed NUMERIC(14,2) := GREATEST(0, COALESCE((p_payload->>'agreedAmount')::NUMERIC, 0));
  v_gov_charge NUMERIC(14,2) := GREATEST(0, COALESCE((p_payload->>'govCharge')::NUMERIC, 0));
  v_paid NUMERIC(14,2) := GREATEST(0, COALESCE((p_payload->>'initialPaidAmount')::NUMERIC, 0));
  v_due NUMERIC(14,2);
  v_pay_status TEXT;
  v_method TEXT := COALESCE(p_payload->>'initialPaymentMethod', 'Cash');
  v_paid_by TEXT;
  v_post_ledger BOOLEAN := COALESCE((p_payload->>'postToLedger')::BOOLEAN, FALSE);
  v_assigned_staff UUID := (p_payload->>'assignedStaffId')::UUID;
  v_card_id UUID := NULLIF(p_payload->>'cardUsedId', '')::UUID;
  v_card_holder TEXT := NULLIF(TRIM(COALESCE(p_payload->>'cardHolderName', '')), '');
  v_card_status TEXT := COALESCE(NULLIF(TRIM(COALESCE(p_payload->>'cardPaymentStatus', '')), ''), 'Not Required');
  v_card_note TEXT := NULLIF(TRIM(COALESCE(p_payload->>'cardPaidNote', '')), '');
  v_collector_id UUID;
  v_cash_acc RECORD;
  v_bank_acc RECORD;
  v_next_bal NUMERIC(14,2);
  v_inv RECORD;
  v_inv_id UUID := NULL;
  v_inv_number TEXT := NULL;
  v_docs TEXT[];
BEGIN
  IF v_uid IS NULL OR v_role IS NULL THEN RAISE EXCEPTION 'Not authenticated.'; END IF;
  SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid;

  IF v_agreed > 0 AND v_paid > v_agreed + 0.01 THEN
    RAISE EXCEPTION 'Initial payment cannot exceed agreed fee.';
  END IF;

  IF v_card_status NOT IN ('Not Required', 'Unpaid', 'Paid') THEN
    v_card_status := 'Not Required';
  END IF;

  IF v_card_id IS NOT NULL AND v_card_holder IS NULL THEN
    SELECT card_owner || ' (' || bank_name || ' •••• ' || last_four_digits || ')'
      INTO v_card_holder
      FROM public.staff_cards
     WHERE id = v_card_id;
  END IF;

  v_app_number := 'APP-2026-' || LPAD(nextval('public.seq_app_code')::TEXT, 4, '0');

  IF NULLIF(p_payload->>'customerId', '') IS NOT NULL THEN
    SELECT * INTO v_cust FROM public.customers WHERE id = (p_payload->>'customerId')::UUID;
    IF NOT FOUND THEN RAISE EXCEPTION 'Customer not found.'; END IF;
    v_cust_id := v_cust.id;
    v_cust_name := v_cust.full_name;
    v_cust_phone := v_cust.mobile;
  ELSE
    v_cust_name := TRIM(COALESCE(p_payload->>'customCustomerName', ''));
    IF v_cust_name = '' THEN RAISE EXCEPTION 'Select a customer or enter client name.'; END IF;
    v_cust_phone := NULLIF(TRIM(p_payload->>'applicantPhone'), '');
    INSERT INTO public.customers (customer_code, full_name, mobile, notes)
    VALUES (
      'CUS-' || LPAD(nextval('public.seq_cust_code')::TEXT, 4, '0'),
      v_cust_name,
      COALESCE(v_cust_phone, 'N/A'),
      'Added from ' || v_app_number || ' (' || TRIM(p_payload->>'serviceName') || ')'
    ) RETURNING id INTO v_cust_id;
  END IF;

  IF v_agreed = 0 AND v_paid > 0 THEN v_agreed := v_paid; END IF;
  v_due := GREATEST(0, ROUND(v_agreed - v_paid, 2));
  v_pay_status := CASE WHEN v_paid <= 0 THEN 'Unpaid' WHEN v_due > 0 THEN 'Partially Paid' ELSE 'Paid' END;
  v_paid_by := COALESCE(NULLIF(TRIM(p_payload->>'paidByName'), ''), v_cust_name);

  IF NULLIF(p_payload->>'relatedInvoiceId', '') IS NOT NULL THEN
    SELECT * INTO v_inv FROM public.invoices WHERE id = (p_payload->>'relatedInvoiceId')::UUID;
    IF FOUND THEN
      v_inv_id := v_inv.id;
      v_inv_number := v_inv.invoice_number;
      v_post_ledger := FALSE;
    END IF;
  END IF;

  SELECT ARRAY(SELECT jsonb_array_elements_text(COALESCE(p_payload->'documents', '[]'::JSONB))) INTO v_docs;

  INSERT INTO public.applications (
    application_number, customer_id, customer_name, applicant_phone, service_id, service_name,
    category_label, assigned_staff_id, related_invoice_id, related_invoice_number,
    reference_number, deadline, status, agreed_amount, paid_amount, due_amount,
    payment_status, gov_charge, card_used_id, card_holder_name, card_payment_status,
    card_paid_at, card_paid_note, documents, notes
  ) VALUES (
    v_app_number, v_cust_id, v_cust_name,
    COALESCE(NULLIF(TRIM(p_payload->>'applicantPhone'), ''), v_cust_phone),
    NULLIF(p_payload->>'serviceId', '')::UUID,
    TRIM(p_payload->>'serviceName'),
    NULLIF(TRIM(p_payload->>'categoryLabel'), ''),
    v_assigned_staff,
    v_inv_id, v_inv_number,
    NULLIF(TRIM(p_payload->>'referenceNumber'), ''),
    (p_payload->>'deadline')::DATE,
    COALESCE(p_payload->>'status', 'New Request'),
    v_agreed, v_paid, v_due, v_pay_status,
    v_gov_charge, v_card_id, v_card_holder, v_card_status,
    CASE WHEN v_card_status = 'Paid' THEN NOW() ELSE NULL END,
    v_card_note,
    COALESCE(v_docs, '{}'),
    NULLIF(p_payload->>'notes', '')
  ) RETURNING id INTO v_app_id;

  INSERT INTO public.application_status_history (application_id, status, changed_by, changed_by_name, note)
  VALUES (
    v_app_id,
    COALESCE(p_payload->>'status', 'New Request'),
    v_uid,
    v_prof.full_name,
    COALESCE(NULLIF(p_payload->>'notes', ''), 'Application opened (' || v_pay_status || ')')
  );

  IF v_paid > 0 THEN
    INSERT INTO public.application_payments (application_id, amount, method, paid_by, collected_by, posted_to_ledger, note)
    VALUES (v_app_id, v_paid, v_method, v_paid_by, v_prof.full_name, v_post_ledger, COALESCE(NULLIF(p_payload->>'notes', ''), 'Initial collection on ' || v_app_number));

    IF v_post_ledger THEN
      IF v_method = 'Cash' THEN
        v_collector_id := COALESCE(v_user_staff_id, v_assigned_staff);
        SELECT * INTO v_cash_acc FROM public.cash_accounts WHERE staff_id = v_collector_id FOR UPDATE;
        IF NOT FOUND THEN SELECT * INTO v_cash_acc FROM public.cash_accounts WHERE owner_type = 'OWNER_MAIN' FOR UPDATE; END IF;
        IF FOUND THEN
          v_next_bal := ROUND(v_cash_acc.current_balance + v_paid, 2);
          UPDATE public.cash_accounts SET current_balance = v_next_bal, updated_at = NOW() WHERE id = v_cash_acc.id;
          INSERT INTO public.cash_transactions (
            reference_number, cash_account_id, staff_id, transaction_type, direction,
            amount, balance_after, reason, created_by, status
          ) VALUES (
            'CSH-2026-' || LPAD(nextval('public.seq_csh_code')::TEXT, 4, '0'),
            v_cash_acc.id, v_cash_acc.staff_id, 'CASH_RECEIVED', 'IN', v_paid, v_next_bal,
            'Application ' || v_app_number || ' (' || TRIM(p_payload->>'serviceName') || ') received from ' || v_paid_by,
            v_uid, 'Posted'
          );
        END IF;
      ELSIF v_method IN ('Bank Transfer', 'Card') THEN
        IF NULLIF(p_payload->>'bankAccountId', '') IS NOT NULL THEN
          SELECT * INTO v_bank_acc FROM public.bank_accounts WHERE id = (p_payload->>'bankAccountId')::UUID FOR UPDATE;
        ELSE
          SELECT * INTO v_bank_acc FROM public.bank_accounts ORDER BY created_at LIMIT 1 FOR UPDATE;
        END IF;
        IF FOUND THEN
          v_next_bal := ROUND(v_bank_acc.current_balance + v_paid, 2);
          UPDATE public.bank_accounts SET current_balance = v_next_bal WHERE id = v_bank_acc.id;
          INSERT INTO public.bank_transactions (
            reference_number, bank_account_id, transaction_type, direction,
            amount, balance_after, description, is_reconciled, created_by, status
          ) VALUES (
            'BNK-2026-' || LPAD(nextval('public.seq_bnk_code')::TEXT, 4, '0'),
            v_bank_acc.id, 'Deposit', 'IN', v_paid, v_next_bal,
            'Application ' || v_app_number || ' (' || TRIM(p_payload->>'serviceName') || ') from ' || v_paid_by,
            FALSE, v_uid, 'Posted'
          );
        END IF;
      END IF;
    END IF;
  END IF;

  PERFORM public.write_audit_entry(
    'APPLICATION_UPDATED',
    'applications',
    v_app_number,
    NULL,
    jsonb_build_object(
      'serviceName', p_payload->>'serviceName',
      'agreedAmount', v_agreed,
      'govCharge', v_gov_charge,
      'cardHolderName', v_card_holder,
      'cardPaymentStatus', v_card_status,
      'paidAmount', v_paid
    )
  );
  RETURN v_app_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.update_application_card_settlement(
  p_app_id UUID,
  p_gov_charge NUMERIC,
  p_card_used_id UUID DEFAULT NULL,
  p_card_holder_name TEXT DEFAULT NULL,
  p_card_payment_status TEXT DEFAULT 'Not Required',
  p_card_paid_note TEXT DEFAULT NULL
) RETURNS VOID AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT := public.current_user_role();
  v_app RECORD;
  v_holder TEXT := NULLIF(TRIM(COALESCE(p_card_holder_name, '')), '');
  v_status TEXT := COALESCE(NULLIF(TRIM(COALESCE(p_card_payment_status, '')), ''), 'Not Required');
BEGIN
  IF v_uid IS NULL OR v_role IS NULL THEN RAISE EXCEPTION 'Not authenticated.'; END IF;
  IF v_status NOT IN ('Not Required', 'Unpaid', 'Paid') THEN
    RAISE EXCEPTION 'Invalid card payment status.';
  END IF;

  SELECT * INTO v_app FROM public.applications WHERE id = p_app_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Application not found.'; END IF;

  IF p_card_used_id IS NOT NULL AND v_holder IS NULL THEN
    SELECT card_owner || ' (' || bank_name || ' •••• ' || last_four_digits || ')'
      INTO v_holder
      FROM public.staff_cards
     WHERE id = p_card_used_id;
  END IF;

  UPDATE public.applications
     SET gov_charge = GREATEST(0, COALESCE(p_gov_charge, 0)),
         card_used_id = p_card_used_id,
         card_holder_name = v_holder,
         card_payment_status = v_status,
         card_paid_at = CASE WHEN v_status = 'Paid' THEN COALESCE(card_paid_at, NOW()) ELSE NULL END,
         card_paid_note = NULLIF(TRIM(COALESCE(p_card_paid_note, '')), '')
   WHERE id = p_app_id;

  PERFORM public.write_audit_entry(
    'APPLICATION_UPDATED',
    'applications',
    v_app.application_number,
    jsonb_build_object(
      'govCharge', v_app.gov_charge,
      'cardHolderName', v_app.card_holder_name,
      'cardPaymentStatus', v_app.card_payment_status
    ),
    jsonb_build_object(
      'govCharge', GREATEST(0, COALESCE(p_gov_charge, 0)),
      'cardHolderName', v_holder,
      'cardPaymentStatus', v_status,
      'cardPaidNote', p_card_paid_note
    )
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.update_application_card_settlement(UUID, NUMERIC, UUID, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_application_card_settlement(UUID, NUMERIC, UUID, TEXT, TEXT, TEXT) TO authenticated;

NOTIFY pgrst, 'reload schema';
