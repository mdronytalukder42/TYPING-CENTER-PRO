-- TYPING CENTER PRO - Fawran / Owner Transfer / Cash-to-Owner & Smart Card Settlement (006_fawran_owner_flow.sql)
-- Adds support for recording where client payments went (Fawran -> Owner, Transfer -> Owner, Cash -> Owner, Cash -> Staff Hand, Card / POS)
-- and who received each payment (received_by_name).
-- Run this once in Supabase Dashboard -> SQL Editor.

-- 1) Expand application_payments.method CHECK constraint safely (works regardless of constraint name)
DO $$
DECLARE
  v_con RECORD;
BEGIN
  FOR v_con IN
    SELECT con.conname
      FROM pg_constraint con
      JOIN pg_class rel ON rel.oid = con.conrelid
      JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
     WHERE nsp.nspname = 'public'
       AND rel.relname = 'application_payments'
       AND con.contype = 'c'
       AND pg_get_constraintdef(con.oid) ILIKE '%method%'
  LOOP
    EXECUTE format('ALTER TABLE public.application_payments DROP CONSTRAINT IF EXISTS %I', v_con.conname);
  END LOOP;
END $$;

ALTER TABLE public.application_payments
  ADD CONSTRAINT application_payments_method_check
  CHECK (method IN ('Cash', 'Card', 'Bank Transfer', 'Online Staff Card', 'Fawran', 'Owner Transfer', 'Cash to Owner'));

-- 2) Track who actually received the money (e.g. ABDELAZIZ for Fawran/Owner Transfer, or staff name for Cash in Hand)
ALTER TABLE public.application_payments
  ADD COLUMN IF NOT EXISTS received_by_name TEXT;

-- 3) Update create_application_atomic to save received_by_name and route ledger correctly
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
  v_method TEXT := COALESCE(NULLIF(TRIM(COALESCE(p_payload->>'initialPaymentMethod', '')), ''), 'Fawran');
  v_paid_by TEXT;
  v_received_by TEXT := NULLIF(TRIM(COALESCE(p_payload->>'receivedByName', '')), '');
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
  v_reason TEXT;
BEGIN
  IF v_uid IS NULL OR v_role IS NULL THEN RAISE EXCEPTION 'Not authenticated.'; END IF;
  SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid;

  IF v_method NOT IN ('Cash', 'Card', 'Bank Transfer', 'Online Staff Card', 'Fawran', 'Owner Transfer', 'Cash to Owner') THEN
    RAISE EXCEPTION 'Invalid payment method: %', v_method;
  END IF;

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
    INSERT INTO public.application_payments (
      application_id, amount, method, paid_by, collected_by, received_by_name, posted_to_ledger, note
    ) VALUES (
      v_app_id, v_paid, v_method, v_paid_by, v_prof.full_name, v_received_by, v_post_ledger,
      COALESCE(NULLIF(p_payload->>'notes', ''), 'Initial collection on ' || v_app_number)
    );

    v_reason := 'Application ' || v_app_number || ' (' || TRIM(p_payload->>'serviceName') || ') via ' || v_method ||
                ' from ' || v_paid_by || COALESCE(' -> ' || v_received_by, '');

    IF v_post_ledger THEN
      IF v_method = 'Cash' THEN
        -- Cash in Staff Hand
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
            v_reason, v_uid, 'Posted'
          );
        END IF;
      ELSIF v_method = 'Cash to Owner' THEN
        -- Cash handed directly to Owner safe (never staff's cash hand)
        SELECT * INTO v_cash_acc FROM public.cash_accounts WHERE owner_type = 'OWNER_MAIN' ORDER BY created_at LIMIT 1 FOR UPDATE;
        IF FOUND THEN
          v_next_bal := ROUND(v_cash_acc.current_balance + v_paid, 2);
          UPDATE public.cash_accounts SET current_balance = v_next_bal, updated_at = NOW() WHERE id = v_cash_acc.id;
          INSERT INTO public.cash_transactions (
            reference_number, cash_account_id, staff_id, transaction_type, direction,
            amount, balance_after, reason, created_by, status
          ) VALUES (
            'CSH-2026-' || LPAD(nextval('public.seq_csh_code')::TEXT, 4, '0'),
            v_cash_acc.id, v_cash_acc.staff_id, 'CASH_RECEIVED', 'IN', v_paid, v_next_bal,
            v_reason, v_uid, 'Posted'
          );
        END IF;
      ELSIF v_method IN ('Fawran', 'Owner Transfer', 'Bank Transfer', 'Card') THEN
        -- Digital transfer to Owner / Bank (never staff's cash hand)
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
            v_reason, FALSE, v_uid, 'Posted'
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
      'paidAmount', v_paid,
      'method', v_method,
      'receivedByName', v_received_by
    )
  );
  RETURN v_app_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 4) Drop old 7-argument signature so PostgREST has no overload ambiguity, then create updated 8-argument function
DROP FUNCTION IF EXISTS public.record_application_payment_atomic(UUID, NUMERIC, TEXT, TEXT, BOOLEAN, UUID, TEXT);

CREATE OR REPLACE FUNCTION public.record_application_payment_atomic(
  p_app_id UUID,
  p_amount NUMERIC,
  p_method TEXT,
  p_paid_by TEXT,
  p_post_to_ledger BOOLEAN,
  p_bank_account_id UUID DEFAULT NULL,
  p_note TEXT DEFAULT NULL,
  p_received_by_name TEXT DEFAULT NULL
) RETURNS VOID AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT := public.current_user_role();
  v_user_staff_id UUID := public.current_user_staff_id();
  v_prof RECORD;
  v_app RECORD;
  v_new_paid NUMERIC(14,2);
  v_eff_agreed NUMERIC(14,2);
  v_new_due NUMERIC(14,2);
  v_pay_status TEXT;
  v_received_by TEXT := NULLIF(TRIM(COALESCE(p_received_by_name, '')), '');
  v_collector_id UUID;
  v_cash_acc RECORD;
  v_bank_acc RECORD;
  v_next_bal NUMERIC(14,2);
  v_reason TEXT;
BEGIN
  IF v_uid IS NULL OR v_role IS NULL THEN RAISE EXCEPTION 'Not authenticated.'; END IF;
  IF p_method NOT IN ('Cash', 'Card', 'Bank Transfer', 'Online Staff Card', 'Fawran', 'Owner Transfer', 'Cash to Owner') THEN
    RAISE EXCEPTION 'Invalid payment method: %', p_method;
  END IF;

  SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid;
  SELECT * INTO v_app FROM public.applications WHERE id = p_app_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Application not found.'; END IF;
  IF v_role = 'STAFF' AND v_app.assigned_staff_id <> v_user_staff_id THEN
    RAISE EXCEPTION 'You can only collect payments on your own applications.';
  END IF;
  IF p_amount <= 0 THEN RAISE EXCEPTION 'Payment amount must be greater than zero.'; END IF;
  IF v_app.agreed_amount > 0 AND p_amount > v_app.due_amount + 0.01 THEN
    RAISE EXCEPTION 'Amount exceeds remaining due balance.';
  END IF;

  v_new_paid := ROUND(v_app.paid_amount + p_amount, 2);
  v_eff_agreed := CASE WHEN v_app.agreed_amount > 0 THEN v_app.agreed_amount ELSE v_new_paid END;
  v_new_due := GREATEST(0, ROUND(v_eff_agreed - v_new_paid, 2));
  v_pay_status := CASE WHEN v_new_paid <= 0 THEN 'Unpaid' WHEN v_new_due > 0 THEN 'Partially Paid' ELSE 'Paid' END;

  INSERT INTO public.application_payments (
    application_id, amount, method, paid_by, collected_by, received_by_name, posted_to_ledger, note
  ) VALUES (
    p_app_id, p_amount, p_method, TRIM(p_paid_by), v_prof.full_name, v_received_by, p_post_to_ledger, NULLIF(TRIM(p_note), '')
  );

  UPDATE public.applications
     SET agreed_amount = v_eff_agreed, paid_amount = v_new_paid, due_amount = v_new_due, payment_status = v_pay_status
   WHERE id = p_app_id;

  v_reason := 'Application ' || v_app.application_number || ' (' || v_app.service_name || ') via ' || p_method ||
              ' from ' || TRIM(p_paid_by) || COALESCE(' -> ' || v_received_by, '');

  IF p_post_to_ledger THEN
    IF p_method = 'Cash' THEN
      v_collector_id := COALESCE(v_user_staff_id, v_app.assigned_staff_id);
      SELECT * INTO v_cash_acc FROM public.cash_accounts WHERE staff_id = v_collector_id FOR UPDATE;
      IF NOT FOUND THEN SELECT * INTO v_cash_acc FROM public.cash_accounts WHERE owner_type = 'OWNER_MAIN' FOR UPDATE; END IF;
      IF FOUND THEN
        v_next_bal := ROUND(v_cash_acc.current_balance + p_amount, 2);
        UPDATE public.cash_accounts SET current_balance = v_next_bal, updated_at = NOW() WHERE id = v_cash_acc.id;
        INSERT INTO public.cash_transactions (
          reference_number, cash_account_id, staff_id, transaction_type, direction,
          amount, balance_after, reason, created_by, status
        ) VALUES (
          'CSH-2026-' || LPAD(nextval('public.seq_csh_code')::TEXT, 4, '0'),
          v_cash_acc.id, v_cash_acc.staff_id, 'CASH_RECEIVED', 'IN', p_amount, v_next_bal,
          v_reason, v_uid, 'Posted'
        );
      END IF;
    ELSIF p_method = 'Cash to Owner' THEN
      SELECT * INTO v_cash_acc FROM public.cash_accounts WHERE owner_type = 'OWNER_MAIN' ORDER BY created_at LIMIT 1 FOR UPDATE;
      IF FOUND THEN
        v_next_bal := ROUND(v_cash_acc.current_balance + p_amount, 2);
        UPDATE public.cash_accounts SET current_balance = v_next_bal, updated_at = NOW() WHERE id = v_cash_acc.id;
        INSERT INTO public.cash_transactions (
          reference_number, cash_account_id, staff_id, transaction_type, direction,
          amount, balance_after, reason, created_by, status
        ) VALUES (
          'CSH-2026-' || LPAD(nextval('public.seq_csh_code')::TEXT, 4, '0'),
          v_cash_acc.id, v_cash_acc.staff_id, 'CASH_RECEIVED', 'IN', p_amount, v_next_bal,
          v_reason, v_uid, 'Posted'
        );
      END IF;
    ELSIF p_method IN ('Fawran', 'Owner Transfer', 'Bank Transfer', 'Card') THEN
      IF p_bank_account_id IS NOT NULL THEN
        SELECT * INTO v_bank_acc FROM public.bank_accounts WHERE id = p_bank_account_id FOR UPDATE;
      ELSE
        SELECT * INTO v_bank_acc FROM public.bank_accounts ORDER BY created_at LIMIT 1 FOR UPDATE;
      END IF;
      IF FOUND THEN
        v_next_bal := ROUND(v_bank_acc.current_balance + p_amount, 2);
        UPDATE public.bank_accounts SET current_balance = v_next_bal WHERE id = v_bank_acc.id;
        INSERT INTO public.bank_transactions (
          reference_number, bank_account_id, transaction_type, direction,
          amount, balance_after, description, is_reconciled, created_by, status
        ) VALUES (
          'BNK-2026-' || LPAD(nextval('public.seq_bnk_code')::TEXT, 4, '0'),
          v_bank_acc.id, 'Deposit', 'IN', p_amount, v_next_bal,
          v_reason, FALSE, v_uid, 'Posted'
        );
      END IF;
    END IF;
  END IF;

  PERFORM public.write_audit_entry(
    'PAYMENT_RECEIVED', 'applications', v_app.application_number,
    jsonb_build_object('paidAmount', v_app.paid_amount, 'dueAmount', v_app.due_amount),
    jsonb_build_object('amount', p_amount, 'method', p_method, 'paidBy', p_paid_by, 'receivedByName', v_received_by, 'newPaid', v_new_paid)
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.record_application_payment_atomic(UUID, NUMERIC, TEXT, TEXT, BOOLEAN, UUID, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_application_payment_atomic(UUID, NUMERIC, TEXT, TEXT, BOOLEAN, UUID, TEXT, TEXT) TO authenticated;

NOTIFY pgrst, 'reload schema';
