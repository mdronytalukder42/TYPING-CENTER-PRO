-- TYPING CENTER PRO - Optional Walk-in / Custom Customer & Custom Invoice Date (009_pos_optional_customer_and_date.sql)
-- Updates create_invoice_atomic so POS invoices can:
-- 1) Use an existing customer, OR a custom typed name (no customer record required), OR blank (Walk-in Customer)
-- 2) Accept an optional invoiceDate (YYYY-MM-DD); defaults to current timestamp (auto date) if omitted.
-- Run this once in Supabase Dashboard -> SQL Editor.

CREATE OR REPLACE FUNCTION public.create_invoice_atomic(p_payload JSONB)
RETURNS UUID AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_user_role TEXT := public.current_user_role();
  v_user_staff_id UUID := public.current_user_staff_id();
  v_customer RECORD;
  v_assigned_staff RECORD;
  v_settings RECORD;
  v_inv_id UUID;
  v_inv_number TEXT;
  v_save_as_draft BOOLEAN := COALESCE((p_payload->>'saveAsDraft')::BOOLEAN, FALSE);
  v_cust_id_text TEXT := NULLIF(TRIM(COALESCE(p_payload->>'customerId', '')), '');
  v_custom_name TEXT := NULLIF(TRIM(COALESCE(p_payload->>'customerName', '')), '');
  v_custom_mobile TEXT := NULLIF(TRIM(COALESCE(p_payload->>'customerMobile', '')), '');
  v_display_name TEXT;
  v_display_mobile TEXT;
  v_inv_date_text TEXT := NULLIF(TRIM(COALESCE(p_payload->>'invoiceDate', '')), '');
  v_inv_date DATE;
  v_inv_ts TIMESTAMPTZ := NOW();
  v_sub_gov NUMERIC(14,2) := 0;
  v_sub_svc NUMERIC(14,2) := 0;
  v_sub_addl NUMERIC(14,2) := 0;
  v_tot_disc NUMERIC(14,2) := 0;
  v_total_amount NUMERIC(14,2) := 0;
  v_paid_amount NUMERIC(14,2) := 0;
  v_due_amount NUMERIC(14,2) := 0;
  v_status TEXT;
  v_item JSONB;
  v_pay JSONB;
  v_qty INT;
  v_gov NUMERIC(14,2);
  v_svc NUMERIC(14,2);
  v_addl NUMERIC(14,2);
  v_disc NUMERIC(14,2);
  v_line_total NUMERIC(14,2);
  v_earned_line NUMERIC(14,2);
  v_comm_line NUMERIC(14,2);
  v_total_comm NUMERIC(14,2) := 0;
  v_earned_rev NUMERIC(14,2) := 0;
  v_collector_id UUID;
  v_pay_id UUID;
  v_pay_ref TEXT;
  v_pay_amt NUMERIC(14,2);
  v_method TEXT;
  v_cash_acc RECORD;
  v_bank_acc RECORD;
  v_card RECORD;
  v_next_bal NUMERIC(14,2);
  v_primary_method TEXT := '';
  v_service_names TEXT := '';
BEGIN
  IF v_uid IS NULL OR v_user_role IS NULL THEN
    RAISE EXCEPTION 'Not authenticated.';
  END IF;

  -- Optional customer: use selected customer, or auto-reuse single 'CUS-WALKIN' record
  IF v_cust_id_text IS NOT NULL THEN
    SELECT * INTO v_customer FROM public.customers WHERE id = v_cust_id_text::UUID;
    IF NOT FOUND THEN RAISE EXCEPTION 'Customer not found.'; END IF;
    v_display_name := COALESCE(v_custom_name, v_customer.full_name);
    v_display_mobile := COALESCE(v_custom_mobile, v_customer.mobile);
  ELSE
    SELECT * INTO v_customer FROM public.customers WHERE customer_code = 'CUS-WALKIN' LIMIT 1;
    IF NOT FOUND THEN
      INSERT INTO public.customers (customer_code, full_name, mobile, notes)
      VALUES ('CUS-WALKIN', 'Walk-in Customer', '', 'System walk-in customer for quick POS invoices without a saved customer profile.')
      RETURNING * INTO v_customer;
    END IF;
    v_display_name := COALESCE(v_custom_name, 'Walk-in Customer');
    v_display_mobile := COALESCE(v_custom_mobile, '');
  END IF;

  SELECT * INTO v_assigned_staff FROM public.staff WHERE id = (p_payload->>'assignedStaffId')::UUID;
  IF NOT FOUND THEN RAISE EXCEPTION 'Assigned staff not found.'; END IF;

  IF v_user_role = 'STAFF' AND v_assigned_staff.id <> v_user_staff_id THEN
    RAISE EXCEPTION 'Staff can only issue invoices under their own staff account.';
  END IF;

  -- Optional invoiceDate (YYYY-MM-DD); defaults to NOW() if omitted or equal to today
  IF v_inv_date_text IS NOT NULL THEN
    BEGIN
      v_inv_date := v_inv_date_text::DATE;
      IF v_inv_date = (NOW() AT TIME ZONE 'Asia/Qatar')::DATE THEN
        v_inv_ts := NOW();
      ELSE
        -- Midday Qatar time (UTC+3) so date never shifts across timezones
        v_inv_ts := (v_inv_date::TEXT || ' 12:00:00+03')::TIMESTAMPTZ;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      v_inv_ts := NOW();
    END;
  END IF;

  SELECT * INTO v_settings FROM public.settings LIMIT 1;
  v_inv_number := COALESCE(v_settings.invoice_prefix, 'INV-2026-') || LPAD(nextval('public.seq_inv_code')::TEXT, 5, '0');

  -- Pre-calculate totals from items array
  FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_payload->'items', '[]'::JSONB)) LOOP
    v_qty := GREATEST(1, COALESCE((v_item->>'quantity')::INT, 1));
    v_gov := GREATEST(0, COALESCE((v_item->>'governmentFee')::NUMERIC, 0)) * v_qty;
    v_svc := GREATEST(0, COALESCE((v_item->>'serviceCharge')::NUMERIC, 0)) * v_qty;
    v_addl := GREATEST(0, COALESCE((v_item->>'additionalCharge')::NUMERIC, 0)) * v_qty;
    v_disc := GREATEST(0, COALESCE((v_item->>'discount')::NUMERIC, 0));
    v_sub_gov := v_sub_gov + v_gov;
    v_sub_svc := v_sub_svc + v_svc;
    v_sub_addl := v_sub_addl + v_addl;
    v_tot_disc := v_tot_disc + v_disc;
  END LOOP;

  v_total_amount := GREATEST(0, v_sub_gov + v_sub_svc + v_sub_addl - v_tot_disc);

  IF NOT v_save_as_draft THEN
    FOR v_pay IN SELECT * FROM jsonb_array_elements(COALESCE(p_payload->'payments', '[]'::JSONB)) LOOP
      v_pay_amt := COALESCE((v_pay->>'amount')::NUMERIC, 0);
      IF v_pay_amt < 0 THEN RAISE EXCEPTION 'Payment amount cannot be negative.'; END IF;
      IF v_pay_amt > 0 THEN
        IF NULLIF(TRIM(v_pay->>'referenceNumber'), '') IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.payments WHERE reference_number = TRIM(v_pay->>'referenceNumber')
        ) THEN
          RAISE EXCEPTION 'Duplicate payment reference: %', TRIM(v_pay->>'referenceNumber');
        END IF;
        v_paid_amount := v_paid_amount + v_pay_amt;
        IF v_primary_method = '' THEN v_primary_method := v_pay->>'method'; END IF;
      END IF;
    END LOOP;
  END IF;

  v_paid_amount := LEAST(v_total_amount, ROUND(v_paid_amount, 2));
  v_due_amount := GREATEST(0, ROUND(v_total_amount - v_paid_amount, 2));
  v_status := CASE
    WHEN v_save_as_draft THEN 'Draft'
    WHEN v_paid_amount <= 0 THEN 'Finalized'
    WHEN v_due_amount > 0 THEN 'Partially Paid'
    ELSE 'Paid'
  END;

  INSERT INTO public.invoices (
    invoice_number, invoice_date, customer_id, customer_name, customer_mobile, customer_qid,
    assigned_staff_id, subtotal_gov_fee, subtotal_service_charge, subtotal_additional_charge,
    total_discount, total_amount, paid_amount, due_amount, status, notes, created_by
  ) VALUES (
    v_inv_number, v_inv_ts, v_customer.id, v_display_name, v_display_mobile,
    CASE WHEN v_cust_id_text IS NOT NULL THEN v_customer.qid_number ELSE NULL END,
    v_assigned_staff.id, v_sub_gov, v_sub_svc, v_sub_addl,
    v_tot_disc, v_total_amount, v_paid_amount, v_due_amount, v_status, NULLIF(p_payload->>'notes', ''), v_uid
  ) RETURNING id INTO v_inv_id;

  -- Insert invoice items + optional permanent custom services
  FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_payload->'items', '[]'::JSONB)) LOOP
    v_qty := GREATEST(1, COALESCE((v_item->>'quantity')::INT, 1));
    v_gov := GREATEST(0, COALESCE((v_item->>'governmentFee')::NUMERIC, 0));
    v_svc := GREATEST(0, COALESCE((v_item->>'serviceCharge')::NUMERIC, 0));
    v_addl := GREATEST(0, COALESCE((v_item->>'additionalCharge')::NUMERIC, 0));
    v_disc := GREATEST(0, COALESCE((v_item->>'discount')::NUMERIC, 0));
    v_line_total := GREATEST(0, (v_gov + v_svc + v_addl) * v_qty - v_disc);
    v_earned_line := GREATEST(0, (v_svc + v_addl) * v_qty - v_disc);

    IF v_assigned_staff.compensation_type = 'SALARY' THEN
      v_comm_line := 0;
    ELSIF v_assigned_staff.commission_rate > 0 THEN
      v_comm_line := ROUND((v_earned_line * v_assigned_staff.commission_rate) / 100.0, 2);
    ELSE
      v_comm_line := GREATEST(0, COALESCE((v_item->>'commissionPerUnit')::NUMERIC, 0)) * v_qty;
    END IF;
    v_total_comm := v_total_comm + v_comm_line;

    IF v_service_names = '' THEN
      v_service_names := v_item->>'serviceNameEn';
    ELSE
      v_service_names := v_service_names || ', ' || (v_item->>'serviceNameEn');
    END IF;

    IF COALESCE((v_item->>'isCustomService')::BOOLEAN, FALSE)
       AND COALESCE((v_item->>'savePermanent')::BOOLEAN, FALSE)
       AND v_user_role = 'OWNER' THEN
      INSERT INTO public.services (
        category_id, name_en, name_ar, government_fee, service_charge, additional_charge, staff_commission, is_active
      ) VALUES (
        (v_item->>'categoryId')::UUID,
        v_item->>'serviceNameEn',
        COALESCE(NULLIF(v_item->>'serviceNameAr', ''), v_item->>'serviceNameEn'),
        v_gov, v_svc, v_addl, COALESCE((v_item->>'commissionPerUnit')::NUMERIC, 0), TRUE
      );
    END IF;

    INSERT INTO public.invoice_items (
      invoice_id, service_id, category_id, service_name_en, service_name_ar,
      is_custom_service, quantity, government_fee, service_charge, additional_charge,
      discount, line_total, commission_amount, notes
    ) VALUES (
      v_inv_id,
      NULLIF(v_item->>'serviceId', '')::UUID,
      (v_item->>'categoryId')::UUID,
      v_item->>'serviceNameEn',
      COALESCE(NULLIF(v_item->>'serviceNameAr', ''), v_item->>'serviceNameEn'),
      COALESCE((v_item->>'isCustomService')::BOOLEAN, FALSE),
      v_qty, v_gov, v_svc, v_addl, v_disc, v_line_total, v_comm_line, NULLIF(v_item->>'notes', '')
    );
  END LOOP;

  IF NOT v_save_as_draft THEN
    v_collector_id := COALESCE(v_user_staff_id, v_assigned_staff.id);

    FOR v_pay IN SELECT * FROM jsonb_array_elements(COALESCE(p_payload->'payments', '[]'::JSONB)) LOOP
      v_pay_amt := COALESCE((v_pay->>'amount')::NUMERIC, 0);
      IF v_pay_amt <= 0 THEN CONTINUE; END IF;
      v_method := v_pay->>'method';
      v_pay_ref := COALESCE(NULLIF(TRIM(v_pay->>'referenceNumber'), ''), 'PAY-2026-' || LPAD(nextval('public.seq_pay_code')::TEXT, 4, '0'));

      INSERT INTO public.payments (
        reference_number, invoice_id, customer_id, collected_by_staff_id, payment_method,
        amount, bank_account_id, staff_card_id, payment_date, status, notes, created_by
      ) VALUES (
        v_pay_ref, v_inv_id, v_customer.id, v_collector_id, v_method,
        v_pay_amt, NULLIF(v_pay->>'bankAccountId', '')::UUID, NULLIF(v_pay->>'staffCardId', '')::UUID,
        v_inv_ts, 'Completed', 'POS payment for ' || v_inv_number, v_uid
      ) RETURNING id INTO v_pay_id;

      INSERT INTO public.payment_allocations (payment_id, invoice_id, amount) VALUES (v_pay_id, v_inv_id, v_pay_amt);

      IF v_method = 'Cash' THEN
        SELECT * INTO v_cash_acc FROM public.cash_accounts WHERE staff_id = v_collector_id FOR UPDATE;
        IF NOT FOUND THEN
          SELECT * INTO v_cash_acc FROM public.cash_accounts WHERE owner_type = 'OWNER_MAIN' FOR UPDATE;
        END IF;
        v_next_bal := ROUND(v_cash_acc.current_balance + v_pay_amt, 2);
        UPDATE public.cash_accounts SET current_balance = v_next_bal, updated_at = NOW() WHERE id = v_cash_acc.id;
        INSERT INTO public.cash_transactions (
          reference_number, cash_account_id, staff_id, transaction_type, direction,
          amount, balance_after, transaction_date, reason, related_invoice_id, created_by, status
        ) VALUES (
          'CSH-2026-' || LPAD(nextval('public.seq_csh_code')::TEXT, 4, '0'),
          v_cash_acc.id, v_cash_acc.staff_id, 'CASH_SALES', 'IN',
          v_pay_amt, v_next_bal, v_inv_ts,
          'Cash payment for ' || v_inv_number || ' (' || v_display_name || ')',
          v_inv_id, v_uid, 'Posted'
        );
      ELSIF v_method IN ('Bank Transfer', 'Card') THEN
        IF NULLIF(v_pay->>'bankAccountId', '') IS NOT NULL THEN
          SELECT * INTO v_bank_acc FROM public.bank_accounts WHERE id = (v_pay->>'bankAccountId')::UUID FOR UPDATE;
        ELSE
          SELECT * INTO v_bank_acc FROM public.bank_accounts WHERE status = 'Active' ORDER BY created_at LIMIT 1 FOR UPDATE;
        END IF;
        IF FOUND THEN
          v_next_bal := ROUND(v_bank_acc.current_balance + v_pay_amt, 2);
          UPDATE public.bank_accounts SET current_balance = v_next_bal WHERE id = v_bank_acc.id;
          INSERT INTO public.bank_transactions (
            reference_number, bank_account_id, transaction_type, direction,
            amount, balance_after, transaction_date, description, is_reconciled, created_by, status
          ) VALUES (
            'BNK-2026-' || LPAD(nextval('public.seq_bnk_code')::TEXT, 4, '0'),
            v_bank_acc.id, 'Invoice Payment', 'IN', v_pay_amt, v_next_bal, v_inv_ts,
            v_method || ' for ' || v_inv_number || ' (' || v_display_name || ')',
            FALSE, v_uid, 'Posted'
          );
        END IF;
      ELSIF v_method = 'Online Staff Card' AND NULLIF(v_pay->>'staffCardId', '') IS NOT NULL THEN
        SELECT * INTO v_card FROM public.staff_cards WHERE id = (v_pay->>'staffCardId')::UUID;
        IF FOUND THEN
          INSERT INTO public.online_payments (
            payment_reference_number, invoice_id, invoice_number, customer_id, customer_name,
            assigned_staff_id, staff_card_id, card_owner, bank_name, last_four_digits,
            service_name, payment_amount, payment_date, payment_status, is_reimbursable_to_staff,
            is_reimbursed, notes, created_by
          ) VALUES (
            v_pay_ref, v_inv_id, v_inv_number, v_customer.id, v_display_name,
            v_card.assigned_staff_id, v_card.id, v_card.card_owner, v_card.bank_name, v_card.last_four_digits,
            v_service_names, v_pay_amt, v_inv_ts, 'Successful', TRUE, FALSE,
            'Recorded via POS (' || v_inv_number || ')', v_uid
          );
        END IF;
      END IF;
    END LOOP;

    v_earned_rev := GREATEST(0, v_sub_svc + v_sub_addl - v_tot_disc);
    IF v_earned_rev > 0 THEN
      INSERT INTO public.income (
        reference_number, category_name, amount, received_into, staff_id,
        income_date, description, related_invoice_id, created_by, status
      ) VALUES (
        'INC-2026-' || LPAD(nextval('public.seq_inc_code')::TEXT, 4, '0'),
        'Service Income', v_earned_rev,
        CASE WHEN v_primary_method IN ('Bank Transfer', 'Card') THEN 'BANK' ELSE 'STAFF_CASH' END,
        v_assigned_staff.id, v_inv_ts,
        'Earned service revenue from ' || v_inv_number || ' (Gov fees QAR ' || v_sub_gov::TEXT || ' excluded)',
        v_inv_id, v_uid, 'Posted'
      );
    END IF;

    IF v_total_comm > 0 THEN
      INSERT INTO public.commissions (staff_id, invoice_id, invoice_number, amount, status)
      VALUES (v_assigned_staff.id, v_inv_id, v_inv_number, v_total_comm, 'Accrued');
    END IF;
  END IF;

  PERFORM public.write_audit_entry(
    'INVOICE_CREATED',
    'invoices',
    v_inv_number,
    NULL,
    jsonb_build_object(
      'customerName', v_display_name,
      'invoiceDate', v_inv_ts,
      'totalAmount', v_total_amount,
      'govFee', v_sub_gov,
      'paidAmount', v_paid_amount,
      'dueAmount', v_due_amount,
      'status', v_status
    )
  );

  RETURN v_inv_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

NOTIFY pgrst, 'reload schema';
