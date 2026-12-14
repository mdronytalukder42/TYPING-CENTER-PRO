-- TYPING CENTER PRO - Row Level Security, Audit Triggers & Atomic Financial RPCs (002_rls_and_functions.sql)

-- ============================================================================
-- 1. CONCURRENCY-SAFE REFERENCE SEQUENCES
-- ============================================================================
CREATE SEQUENCE IF NOT EXISTS public.seq_cust_code START 1;
CREATE SEQUENCE IF NOT EXISTS public.seq_emp_code START 1;
CREATE SEQUENCE IF NOT EXISTS public.seq_inv_code START 1;
CREATE SEQUENCE IF NOT EXISTS public.seq_pay_code START 1;
CREATE SEQUENCE IF NOT EXISTS public.seq_csh_code START 1;
CREATE SEQUENCE IF NOT EXISTS public.seq_trf_code START 1;
CREATE SEQUENCE IF NOT EXISTS public.seq_stl_code START 1;
CREATE SEQUENCE IF NOT EXISTS public.seq_inc_code START 1;
CREATE SEQUENCE IF NOT EXISTS public.seq_exp_code START 1;
CREATE SEQUENCE IF NOT EXISTS public.seq_bnk_code START 1;
CREATE SEQUENCE IF NOT EXISTS public.seq_app_code START 1;

-- ============================================================================
-- 2. RBAC & SECURITY HELPER FUNCTIONS
-- ============================================================================
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT AS $$
  SELECT role_code FROM public.profiles WHERE id = auth.uid() AND is_active = TRUE;
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.current_user_staff_id()
RETURNS UUID AS $$
  SELECT staff_id FROM public.profiles WHERE id = auth.uid() AND is_active = TRUE;
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.has_permission(p_key TEXT)
RETURNS BOOLEAN AS $$
DECLARE
  v_role TEXT;
  v_custom TEXT[];
BEGIN
  SELECT role_code, assigned_permissions INTO v_role, v_custom
    FROM public.profiles
   WHERE id = auth.uid() AND is_active = TRUE;
  IF v_role IS NULL THEN RETURN FALSE; END IF;
  IF v_role = 'OWNER' THEN RETURN TRUE; END IF;
  IF v_role = 'ADMIN' AND v_custom IS NOT NULL AND array_length(v_custom, 1) > 0 THEN
    RETURN p_key = ANY(v_custom);
  END IF;
  RETURN EXISTS (
    SELECT 1 FROM public.permissions
     WHERE role_code = v_role AND (permission_key = '*' OR permission_key = p_key)
  );
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.is_ops_role()
RETURNS BOOLEAN AS $$
  SELECT public.current_user_role() IN ('OWNER', 'ADMIN', 'MANAGER');
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.owner_account_exists()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE role_code = 'OWNER' AND is_active = TRUE);
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.owner_account_exists() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.owner_account_exists() TO anon, authenticated;

-- ============================================================================
-- 3. AUDIT HELPER & IMMUTABLE DELETE-PROTECTION TRIGGERS
-- ============================================================================
CREATE OR REPLACE FUNCTION public.write_audit_entry(
  p_action TEXT,
  p_record_type TEXT,
  p_record_id TEXT,
  p_old_values JSONB,
  p_new_values JSONB
) RETURNS VOID AS $$
DECLARE
  v_prof RECORD;
BEGIN
  SELECT full_name, role_code INTO v_prof FROM public.profiles WHERE id = auth.uid();
  INSERT INTO public.audit_logs (user_id, user_name, user_role, action, record_type, record_id, old_values, new_values)
  VALUES (
    auth.uid(),
    COALESCE(v_prof.full_name, 'System'),
    COALESCE(v_prof.role_code, 'OWNER'),
    p_action,
    p_record_type,
    p_record_id,
    p_old_values,
    p_new_values
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.prevent_financial_delete()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Financial ledger and audit records cannot be deleted; post a reversal entry instead.';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_no_delete_cash_tx ON public.cash_transactions;
CREATE TRIGGER trg_no_delete_cash_tx BEFORE DELETE ON public.cash_transactions FOR EACH ROW EXECUTE FUNCTION public.prevent_financial_delete();

DROP TRIGGER IF EXISTS trg_no_delete_payments ON public.payments;
CREATE TRIGGER trg_no_delete_payments BEFORE DELETE ON public.payments FOR EACH ROW EXECUTE FUNCTION public.prevent_financial_delete();

DROP TRIGGER IF EXISTS trg_no_delete_bank_tx ON public.bank_transactions;
CREATE TRIGGER trg_no_delete_bank_tx BEFORE DELETE ON public.bank_transactions FOR EACH ROW EXECUTE FUNCTION public.prevent_financial_delete();

DROP TRIGGER IF EXISTS trg_no_delete_income ON public.income;
CREATE TRIGGER trg_no_delete_income BEFORE DELETE ON public.income FOR EACH ROW EXECUTE FUNCTION public.prevent_financial_delete();

DROP TRIGGER IF EXISTS trg_no_delete_expenses ON public.expenses;
CREATE TRIGGER trg_no_delete_expenses BEFORE DELETE ON public.expenses FOR EACH ROW EXECUTE FUNCTION public.prevent_financial_delete();

DROP TRIGGER IF EXISTS trg_no_delete_card_settlements ON public.card_settlements;
CREATE TRIGGER trg_no_delete_card_settlements BEFORE DELETE ON public.card_settlements FOR EACH ROW EXECUTE FUNCTION public.prevent_financial_delete();

DROP TRIGGER IF EXISTS trg_no_delete_audit_logs ON public.audit_logs;
CREATE TRIGGER trg_no_delete_audit_logs BEFORE DELETE ON public.audit_logs FOR EACH ROW EXECUTE FUNCTION public.prevent_financial_delete();

DROP TRIGGER IF EXISTS trg_no_delete_commissions ON public.commissions;
CREATE TRIGGER trg_no_delete_commissions BEFORE DELETE ON public.commissions FOR EACH ROW EXECUTE FUNCTION public.prevent_financial_delete();

DROP TRIGGER IF EXISTS trg_no_delete_invoices ON public.invoices;
CREATE TRIGGER trg_no_delete_invoices BEFORE DELETE ON public.invoices FOR EACH ROW EXECUTE FUNCTION public.prevent_financial_delete();

-- ============================================================================
-- 4. ENABLE ROW LEVEL SECURITY ACROSS ALL 29 TABLES
-- ============================================================================
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cash_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cash_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cash_transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.online_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.card_settlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expense_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.income ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bank_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bank_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.application_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.application_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 5. COMPLETE RLS POLICIES
-- ============================================================================
-- Drop old partial policies cleanly if re-running migration
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN (
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
  ) LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', r.policyname, r.schemaname, r.tablename);
  END LOOP;
END $$;

-- Roles & Permissions & Lookups
CREATE POLICY "Public read roles for healthcheck" ON public.roles FOR SELECT USING (TRUE);
CREATE POLICY "Auth read permissions" ON public.permissions FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Auth read service_categories" ON public.service_categories FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Auth read expense_categories" ON public.expense_categories FOR SELECT USING (auth.uid() IS NOT NULL);

-- Settings
CREATE POLICY "Auth read settings" ON public.settings FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Owner manage settings" ON public.settings FOR ALL USING (public.current_user_role() = 'OWNER') WITH CHECK (public.current_user_role() = 'OWNER');

-- Profiles
CREATE POLICY "Read own or ops profiles" ON public.profiles FOR SELECT
  USING (id = auth.uid() OR public.is_ops_role());
CREATE POLICY "Ops insert profiles" ON public.profiles FOR INSERT
  WITH CHECK (public.is_ops_role() AND public.has_permission('staff'));
CREATE POLICY "Ops update profiles" ON public.profiles FOR UPDATE
  USING (public.is_ops_role() AND public.has_permission('staff'))
  WITH CHECK (public.is_ops_role() AND public.has_permission('staff'));

-- Staff
CREATE POLICY "Read staff directory or self" ON public.staff FOR SELECT
  USING (auth.uid() IS NOT NULL AND (public.is_ops_role() OR public.current_user_role() = 'CASHIER' OR id = public.current_user_staff_id()));
CREATE POLICY "Ops insert staff" ON public.staff FOR INSERT
  WITH CHECK (public.is_ops_role() AND public.has_permission('staff'));
CREATE POLICY "Ops update staff" ON public.staff FOR UPDATE
  USING (public.is_ops_role() AND public.has_permission('staff'))
  WITH CHECK (public.is_ops_role() AND public.has_permission('staff'));

-- Customers
CREATE POLICY "Auth read customers" ON public.customers FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Auth insert customers" ON public.customers FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "Auth update customers" ON public.customers FOR UPDATE USING (auth.uid() IS NOT NULL);

-- Services
CREATE POLICY "Auth read services" ON public.services FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Ops insert services" ON public.services FOR INSERT
  WITH CHECK (public.is_ops_role() AND public.has_permission('services'));
CREATE POLICY "Ops update services" ON public.services FOR UPDATE
  USING (public.is_ops_role() AND public.has_permission('services'))
  WITH CHECK (public.is_ops_role() AND public.has_permission('services'));
CREATE POLICY "Owner delete unused services" ON public.services FOR DELETE
  USING (public.current_user_role() = 'OWNER');

-- Invoices & Items & Payments
CREATE POLICY "Read scoped invoices" ON public.invoices FOR SELECT
  USING (public.current_user_role() IN ('OWNER', 'ADMIN', 'MANAGER', 'CASHIER') OR assigned_staff_id = public.current_user_staff_id());
CREATE POLICY "Insert scoped invoices" ON public.invoices FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL AND (public.current_user_role() IN ('OWNER', 'ADMIN', 'MANAGER', 'CASHIER') OR assigned_staff_id = public.current_user_staff_id()));
CREATE POLICY "Update scoped invoices" ON public.invoices FOR UPDATE
  USING (public.current_user_role() IN ('OWNER', 'ADMIN', 'MANAGER', 'CASHIER') OR assigned_staff_id = public.current_user_staff_id());

CREATE POLICY "Read scoped invoice_items" ON public.invoice_items FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.invoices i WHERE i.id = invoice_id));
CREATE POLICY "Insert invoice_items" ON public.invoice_items FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Read scoped payments" ON public.payments FOR SELECT
  USING (public.current_user_role() IN ('OWNER', 'ADMIN', 'MANAGER', 'CASHIER') OR collected_by_staff_id = public.current_user_staff_id());
CREATE POLICY "Insert scoped payments" ON public.payments FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Read payment_allocations" ON public.payment_allocations FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.payments p WHERE p.id = payment_id));
CREATE POLICY "Insert payment_allocations" ON public.payment_allocations FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

-- Cash Accounts, Transactions & Transfers
CREATE POLICY "Read scoped cash_accounts" ON public.cash_accounts FOR SELECT
  USING (public.is_ops_role() OR staff_id = public.current_user_staff_id());
CREATE POLICY "Ops manage cash_accounts" ON public.cash_accounts FOR ALL
  USING (public.is_ops_role()) WITH CHECK (public.is_ops_role());

CREATE POLICY "Read scoped cash_transactions" ON public.cash_transactions FOR SELECT
  USING (public.is_ops_role() OR staff_id = public.current_user_staff_id());

CREATE POLICY "Read scoped cash_transfers" ON public.cash_transfers FOR SELECT
  USING (
    public.is_ops_role()
    OR EXISTS (
      SELECT 1 FROM public.cash_accounts ca
      WHERE (ca.id = from_account_id OR ca.id = to_account_id)
        AND ca.staff_id = public.current_user_staff_id()
    )
  );
CREATE POLICY "Request cash_transfers" ON public.cash_transfers FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL AND requested_by = auth.uid());
CREATE POLICY "Ops update cash_transfers" ON public.cash_transfers FOR UPDATE
  USING (public.is_ops_role());

-- Staff Cards, Online Payments, Settlements
CREATE POLICY "Read scoped staff_cards" ON public.staff_cards FOR SELECT
  USING (public.is_ops_role() OR assigned_staff_id = public.current_user_staff_id());
CREATE POLICY "Insert scoped staff_cards" ON public.staff_cards FOR INSERT
  WITH CHECK (public.is_ops_role() OR assigned_staff_id = public.current_user_staff_id());
CREATE POLICY "Update scoped staff_cards" ON public.staff_cards FOR UPDATE
  USING (public.is_ops_role() OR assigned_staff_id = public.current_user_staff_id());

CREATE POLICY "Read scoped online_payments" ON public.online_payments FOR SELECT
  USING (public.is_ops_role() OR assigned_staff_id = public.current_user_staff_id());
CREATE POLICY "Insert scoped online_payments" ON public.online_payments FOR INSERT
  WITH CHECK (public.is_ops_role() OR assigned_staff_id = public.current_user_staff_id());
CREATE POLICY "Update scoped online_payments" ON public.online_payments FOR UPDATE
  USING (public.is_ops_role() OR assigned_staff_id = public.current_user_staff_id());

CREATE POLICY "Read scoped card_settlements" ON public.card_settlements FOR SELECT
  USING (public.is_ops_role() OR staff_id = public.current_user_staff_id());

-- Income & Expenses
CREATE POLICY "Ops read income" ON public.income FOR SELECT USING (public.is_ops_role());
CREATE POLICY "Read scoped expenses" ON public.expenses FOR SELECT
  USING (public.is_ops_role() OR staff_id = public.current_user_staff_id() OR created_by = auth.uid());

-- Bank Accounts & Transactions
CREATE POLICY "Auth read bank_accounts" ON public.bank_accounts FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Ops manage bank_accounts" ON public.bank_accounts FOR ALL
  USING (public.is_ops_role()) WITH CHECK (public.is_ops_role());

CREATE POLICY "Ops read bank_transactions" ON public.bank_transactions FOR SELECT USING (public.is_ops_role());
CREATE POLICY "Ops update bank_transactions" ON public.bank_transactions FOR UPDATE USING (public.is_ops_role());

-- Commissions
CREATE POLICY "Read scoped commissions" ON public.commissions FOR SELECT
  USING (public.is_ops_role() OR staff_id = public.current_user_staff_id());

-- Applications, Payments, History, Documents
CREATE POLICY "Read scoped applications" ON public.applications FOR SELECT
  USING (public.current_user_role() IN ('OWNER', 'ADMIN', 'MANAGER', 'CASHIER') OR assigned_staff_id = public.current_user_staff_id());
CREATE POLICY "Insert scoped applications" ON public.applications FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL AND (public.current_user_role() IN ('OWNER', 'ADMIN', 'MANAGER', 'CASHIER') OR assigned_staff_id = public.current_user_staff_id()));
CREATE POLICY "Update scoped applications" ON public.applications FOR UPDATE
  USING (public.current_user_role() IN ('OWNER', 'ADMIN', 'MANAGER', 'CASHIER') OR assigned_staff_id = public.current_user_staff_id());

CREATE POLICY "Read scoped application_payments" ON public.application_payments FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.applications a WHERE a.id = application_id));
CREATE POLICY "Read scoped application_history" ON public.application_status_history FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.applications a WHERE a.id = application_id));
CREATE POLICY "Insert scoped application_history" ON public.application_status_history FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL AND changed_by = auth.uid());

CREATE POLICY "Auth read documents" ON public.documents FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Auth insert documents" ON public.documents FOR INSERT WITH CHECK (auth.uid() = uploaded_by);

-- Audit Logs
CREATE POLICY "Owner only reads audit_logs" ON public.audit_logs FOR SELECT
  USING (public.current_user_role() = 'OWNER');
CREATE POLICY "Auth inserts own audit_logs" ON public.audit_logs FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL AND user_id = auth.uid());

-- ============================================================================
-- 6. ATOMIC POSTGRESQL RPC FUNCTIONS (ALL VALIDATE AUTH & ROLES INTERNALLY)
-- ============================================================================

-- 6A. Initial OWNER Workspace Bootstrap (only runs if 0 active OWNER profiles exist)
CREATE OR REPLACE FUNCTION public.bootstrap_first_owner(
  p_full_name TEXT,
  p_full_name_ar TEXT,
  p_phone TEXT,
  p_company_name_en TEXT DEFAULT 'TYPING CENTER PRO',
  p_company_name_ar TEXT DEFAULT 'مركز الطباعة المحترف'
) RETURNS UUID AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_email TEXT;
  v_staff_id UUID;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE role_code = 'OWNER' AND is_active = TRUE) THEN
    RAISE EXCEPTION 'An Owner account already exists. Ask Owner to add additional accounts.';
  END IF;

  SELECT email INTO v_email FROM auth.users WHERE id = v_uid;
  IF v_email IS NULL THEN
    RAISE EXCEPTION 'Auth user not found';
  END IF;

  INSERT INTO public.staff (
    employee_code, full_name, full_name_ar, phone, email,
    position, position_ar, role_code, joining_date,
    compensation_type, basic_salary, commission_rate, status, has_login_account
  ) VALUES (
    'EMP-' || LPAD(nextval('public.seq_emp_code')::TEXT, 3, '0'),
    TRIM(p_full_name),
    COALESCE(NULLIF(TRIM(p_full_name_ar), ''), TRIM(p_full_name)),
    TRIM(p_phone),
    LOWER(v_email),
    'Owner & Managing Director',
    'المالك والمدير العام',
    'OWNER',
    CURRENT_DATE,
    'SALARY',
    0,
    0,
    'Active',
    TRUE
  ) RETURNING id INTO v_staff_id;

  INSERT INTO public.profiles (id, email, full_name, full_name_ar, role_code, staff_id, is_active)
  VALUES (
    v_uid,
    LOWER(v_email),
    TRIM(p_full_name),
    COALESCE(NULLIF(TRIM(p_full_name_ar), ''), TRIM(p_full_name)),
    'OWNER',
    v_staff_id,
    TRUE
  );

  IF NOT EXISTS (SELECT 1 FROM public.cash_accounts WHERE owner_type = 'OWNER_MAIN') THEN
    INSERT INTO public.cash_accounts (owner_type, staff_id, account_name, account_name_ar, opening_balance, current_balance)
    VALUES ('OWNER_MAIN', NULL, 'Owner Main Cash Safe', 'الخزينة الرئيسية للمالك', 0, 0);
  END IF;

  IF EXISTS (SELECT 1 FROM public.settings) THEN
    UPDATE public.settings
       SET company_name_en = COALESCE(NULLIF(TRIM(p_company_name_en), ''), company_name_en),
           company_name_ar = COALESCE(NULLIF(TRIM(p_company_name_ar), ''), company_name_ar),
           updated_at = NOW();
  ELSE
    INSERT INTO public.settings (company_name_en, company_name_ar)
    VALUES (
      COALESCE(NULLIF(TRIM(p_company_name_en), ''), 'TYPING CENTER PRO'),
      COALESCE(NULLIF(TRIM(p_company_name_ar), ''), 'مركز الطباعة المحترف')
    );
  END IF;

  RETURN v_staff_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 6B. Staff Creation Helper (called by Owner/Admin/Manager after auth.signUp or without login)
CREATE OR REPLACE FUNCTION public.create_staff_with_ledger_atomic(
  p_profile_id UUID,
  p_full_name TEXT,
  p_full_name_ar TEXT,
  p_phone TEXT,
  p_email TEXT,
  p_qid_number TEXT,
  p_position TEXT,
  p_position_ar TEXT,
  p_role_code TEXT,
  p_joining_date DATE,
  p_compensation_type TEXT,
  p_basic_salary NUMERIC,
  p_commission_rate NUMERIC,
  p_has_login_account BOOLEAN,
  p_assigned_permissions TEXT[] DEFAULT '{}'
) RETURNS UUID AS $$
DECLARE
  v_role TEXT := public.current_user_role();
  v_emp_code TEXT;
  v_staff_id UUID;
BEGIN
  IF v_role NOT IN ('OWNER', 'ADMIN', 'MANAGER') OR NOT public.has_permission('staff') THEN
    RAISE EXCEPTION 'Only Owner, Admin, or Manager can add staff.';
  END IF;
  IF p_role_code = 'OWNER' AND v_role <> 'OWNER' THEN
    RAISE EXCEPTION 'Only Owner can create another Owner account.';
  END IF;

  v_emp_code := 'EMP-' || LPAD(nextval('public.seq_emp_code')::TEXT, 3, '0');

  INSERT INTO public.staff (
    employee_code, full_name, full_name_ar, phone, email, qid_number,
    position, position_ar, role_code, joining_date, compensation_type,
    basic_salary, commission_rate, status, has_login_account
  ) VALUES (
    v_emp_code,
    TRIM(p_full_name),
    COALESCE(NULLIF(TRIM(p_full_name_ar), ''), TRIM(p_full_name)),
    TRIM(p_phone),
    LOWER(TRIM(p_email)),
    NULLIF(TRIM(p_qid_number), ''),
    COALESCE(NULLIF(TRIM(p_position), ''), 'Staff Officer'),
    COALESCE(NULLIF(TRIM(p_position_ar), ''), 'موظف'),
    p_role_code,
    COALESCE(p_joining_date, CURRENT_DATE),
    p_compensation_type,
    CASE WHEN p_compensation_type = 'COMMISSION_PERCENT' THEN 0 ELSE GREATEST(0, COALESCE(p_basic_salary, 0)) END,
    CASE WHEN p_compensation_type = 'SALARY' THEN 0 ELSE GREATEST(0, LEAST(100, COALESCE(p_commission_rate, 0))) END,
    'Active',
    p_has_login_account
  ) RETURNING id INTO v_staff_id;

  IF p_profile_id IS NOT NULL THEN
    INSERT INTO public.profiles (id, email, full_name, full_name_ar, role_code, staff_id, assigned_permissions, is_active)
    VALUES (
      p_profile_id,
      LOWER(TRIM(p_email)),
      TRIM(p_full_name),
      COALESCE(NULLIF(TRIM(p_full_name_ar), ''), TRIM(p_full_name)),
      p_role_code,
      v_staff_id,
      COALESCE(p_assigned_permissions, '{}'),
      p_has_login_account
    )
    ON CONFLICT (id) DO UPDATE SET
      role_code = EXCLUDED.role_code,
      staff_id = EXCLUDED.staff_id,
      assigned_permissions = EXCLUDED.assigned_permissions,
      is_active = EXCLUDED.is_active;
  END IF;

  INSERT INTO public.cash_accounts (owner_type, staff_id, account_name, account_name_ar, opening_balance, current_balance)
  VALUES (
    'STAFF',
    v_staff_id,
    TRIM(p_full_name) || ' — Cash Account',
    COALESCE(NULLIF(TRIM(p_full_name_ar), ''), TRIM(p_full_name)) || ' — عهدة نقدية',
    0,
    0
  );

  PERFORM public.write_audit_entry(
    'STAFF_UPDATED',
    'staff',
    v_staff_id::TEXT,
    NULL,
    jsonb_build_object('employeeCode', v_emp_code, 'fullName', p_full_name, 'role', p_role_code, 'compensationType', p_compensation_type)
  );

  RETURN v_staff_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 6C. Atomic Invoice Creation (with Payment Splits, Cash Ledger, Bank Ledger, Staff Card Online Log, Service Revenue & Commissions)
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

  SELECT * INTO v_customer FROM public.customers WHERE id = (p_payload->>'customerId')::UUID;
  IF NOT FOUND THEN RAISE EXCEPTION 'Customer not found.'; END IF;

  SELECT * INTO v_assigned_staff FROM public.staff WHERE id = (p_payload->>'assignedStaffId')::UUID;
  IF NOT FOUND THEN RAISE EXCEPTION 'Assigned staff not found.'; END IF;

  IF v_user_role = 'STAFF' AND v_assigned_staff.id <> v_user_staff_id THEN
    RAISE EXCEPTION 'Staff can only issue invoices under their own staff account.';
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
    v_inv_number, NOW(), v_customer.id, v_customer.full_name, v_customer.mobile, v_customer.qid_number,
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
        NOW(), 'Completed', 'POS payment for ' || v_inv_number, v_uid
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
          amount, balance_after, reason, related_invoice_id, created_by, status
        ) VALUES (
          'CSH-2026-' || LPAD(nextval('public.seq_csh_code')::TEXT, 4, '0'),
          v_cash_acc.id, v_cash_acc.staff_id, 'CASH_SALES', 'IN',
          v_pay_amt, v_next_bal, 'Cash payment for ' || v_inv_number || ' (' || v_customer.full_name || ')',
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
            amount, balance_after, description, is_reconciled, created_by, status
          ) VALUES (
            'BNK-2026-' || LPAD(nextval('public.seq_bnk_code')::TEXT, 4, '0'),
            v_bank_acc.id, 'Invoice Payment', 'IN', v_pay_amt, v_next_bal,
            v_method || ' for ' || v_inv_number || ' (' || v_customer.full_name || ')',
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
            v_pay_ref, v_inv_id, v_inv_number, v_customer.id, v_customer.full_name,
            v_card.assigned_staff_id, v_card.id, v_card.card_owner, v_card.bank_name, v_card.last_four_digits,
            v_service_names, v_pay_amt, NOW(), 'Successful', TRUE, FALSE,
            'Recorded via POS (' || v_inv_number || ')', v_uid
          );
        END IF;
      END IF;
    END LOOP;

    v_earned_rev := GREATEST(0, v_sub_svc + v_sub_addl - v_tot_disc);
    IF v_earned_rev > 0 THEN
      INSERT INTO public.income (
        reference_number, category_name, amount, received_into, staff_id,
        description, related_invoice_id, created_by, status
      ) VALUES (
        'INC-2026-' || LPAD(nextval('public.seq_inc_code')::TEXT, 4, '0'),
        'Service Income', v_earned_rev,
        CASE WHEN v_primary_method IN ('Bank Transfer', 'Card') THEN 'BANK' ELSE 'STAFF_CASH' END,
        v_assigned_staff.id,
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
    jsonb_build_object('totalAmount', v_total_amount, 'govFee', v_sub_gov, 'paidAmount', v_paid_amount, 'dueAmount', v_due_amount, 'status', v_status)
  );

  RETURN v_inv_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 6D. Record Invoice Due Payment
CREATE OR REPLACE FUNCTION public.record_invoice_payment_atomic(p_invoice_id UUID, p_payment JSONB)
RETURNS TEXT AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_user_role TEXT := public.current_user_role();
  v_user_staff_id UUID := public.current_user_staff_id();
  v_inv RECORD;
  v_amt NUMERIC(14,2) := COALESCE((p_payment->>'amount')::NUMERIC, 0);
  v_method TEXT := p_payment->>'method';
  v_pay_ref TEXT;
  v_pay_id UUID;
  v_collector_id UUID;
  v_new_paid NUMERIC(14,2);
  v_new_due NUMERIC(14,2);
  v_new_status TEXT;
  v_cash_acc RECORD;
  v_bank_acc RECORD;
  v_next_bal NUMERIC(14,2);
BEGIN
  IF v_uid IS NULL OR v_user_role IS NULL THEN RAISE EXCEPTION 'Not authenticated.'; END IF;
  SELECT * INTO v_inv FROM public.invoices WHERE id = p_invoice_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invoice not found.'; END IF;
  IF v_inv.status IN ('Refunded', 'Cancelled') THEN RAISE EXCEPTION 'Cannot pay a refunded or cancelled invoice.'; END IF;
  IF v_amt <= 0 THEN RAISE EXCEPTION 'Payment amount must be positive.'; END IF;
  IF v_amt > v_inv.due_amount + 0.01 THEN RAISE EXCEPTION 'Payment exceeds remaining due balance.'; END IF;

  IF NULLIF(TRIM(p_payment->>'referenceNumber'), '') IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.payments WHERE reference_number = TRIM(p_payment->>'referenceNumber')
  ) THEN
    RAISE EXCEPTION 'Duplicate payment reference.';
  END IF;

  v_pay_ref := COALESCE(NULLIF(TRIM(p_payment->>'referenceNumber'), ''), 'PAY-2026-' || LPAD(nextval('public.seq_pay_code')::TEXT, 4, '0'));
  v_collector_id := COALESCE(v_user_staff_id, v_inv.assigned_staff_id);
  v_new_paid := ROUND(v_inv.paid_amount + v_amt, 2);
  v_new_due := GREATEST(0, ROUND(v_inv.total_amount - v_new_paid, 2));
  v_new_status := CASE WHEN v_new_due <= 0 THEN 'Paid' ELSE 'Partially Paid' END;

  INSERT INTO public.payments (
    reference_number, invoice_id, customer_id, collected_by_staff_id, payment_method,
    amount, bank_account_id, staff_card_id, status, notes, created_by
  ) VALUES (
    v_pay_ref, v_inv.id, v_inv.customer_id, v_collector_id, v_method,
    v_amt, NULLIF(p_payment->>'bankAccountId', '')::UUID, NULLIF(p_payment->>'staffCardId', '')::UUID,
    'Completed', 'Due payment collection', v_uid
  ) RETURNING id INTO v_pay_id;

  INSERT INTO public.payment_allocations (payment_id, invoice_id, amount) VALUES (v_pay_id, v_inv.id, v_amt);

  IF v_method = 'Cash' THEN
    SELECT * INTO v_cash_acc FROM public.cash_accounts WHERE staff_id = v_collector_id FOR UPDATE;
    IF NOT FOUND THEN
      SELECT * INTO v_cash_acc FROM public.cash_accounts WHERE owner_type = 'OWNER_MAIN' FOR UPDATE;
    END IF;
    v_next_bal := ROUND(v_cash_acc.current_balance + v_amt, 2);
    UPDATE public.cash_accounts SET current_balance = v_next_bal, updated_at = NOW() WHERE id = v_cash_acc.id;
    INSERT INTO public.cash_transactions (
      reference_number, cash_account_id, staff_id, transaction_type, direction,
      amount, balance_after, reason, related_invoice_id, created_by, status
    ) VALUES (
      'CSH-2026-' || LPAD(nextval('public.seq_csh_code')::TEXT, 4, '0'),
      v_cash_acc.id, v_cash_acc.staff_id, 'CASH_RECEIVED', 'IN',
      v_amt, v_next_bal, 'Due collection for ' || v_inv.invoice_number || ' (' || v_inv.customer_name || ')',
      v_inv.id, v_uid, 'Posted'
    );
  ELSIF v_method IN ('Bank Transfer', 'Card') THEN
    IF NULLIF(p_payment->>'bankAccountId', '') IS NOT NULL THEN
      SELECT * INTO v_bank_acc FROM public.bank_accounts WHERE id = (p_payment->>'bankAccountId')::UUID FOR UPDATE;
    ELSE
      SELECT * INTO v_bank_acc FROM public.bank_accounts WHERE status = 'Active' ORDER BY created_at LIMIT 1 FOR UPDATE;
    END IF;
    IF FOUND THEN
      v_next_bal := ROUND(v_bank_acc.current_balance + v_amt, 2);
      UPDATE public.bank_accounts SET current_balance = v_next_bal WHERE id = v_bank_acc.id;
      INSERT INTO public.bank_transactions (
        reference_number, bank_account_id, transaction_type, direction,
        amount, balance_after, description, is_reconciled, created_by, status
      ) VALUES (
        'BNK-2026-' || LPAD(nextval('public.seq_bnk_code')::TEXT, 4, '0'),
        v_bank_acc.id, 'Invoice Payment', 'IN', v_amt, v_next_bal,
        'Due collection (' || v_method || ') for ' || v_inv.invoice_number,
        FALSE, v_uid, 'Posted'
      );
    END IF;
  END IF;

  UPDATE public.invoices
     SET paid_amount = v_new_paid, due_amount = v_new_due, status = v_new_status, updated_at = NOW()
   WHERE id = v_inv.id;

  PERFORM public.write_audit_entry(
    'PAYMENT_RECEIVED', 'payments', v_pay_ref,
    jsonb_build_object('dueAmount', v_inv.due_amount),
    jsonb_build_object('paid', v_amt, 'remainingDue', v_new_due)
  );

  RETURN v_pay_ref;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 6E. Finalize Draft Invoice
CREATE OR REPLACE FUNCTION public.finalize_draft_invoice_atomic(p_invoice_id UUID, p_payments JSONB)
RETURNS VOID AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_inv RECORD;
  v_pay JSONB;
  v_earned NUMERIC(14,2);
  v_has_pays BOOLEAN := FALSE;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated.'; END IF;
  SELECT * INTO v_inv FROM public.invoices WHERE id = p_invoice_id FOR UPDATE;
  IF NOT FOUND OR v_inv.status <> 'Draft' THEN
    RAISE EXCEPTION 'Only Draft invoices can be finalized.';
  END IF;

  UPDATE public.invoices SET status = 'Finalized', updated_at = NOW() WHERE id = p_invoice_id;

  FOR v_pay IN SELECT * FROM jsonb_array_elements(COALESCE(p_payments, '[]'::JSONB)) LOOP
    IF COALESCE((v_pay->>'amount')::NUMERIC, 0) > 0 THEN
      v_has_pays := TRUE;
      PERFORM public.record_invoice_payment_atomic(p_invoice_id, v_pay);
    END IF;
  END LOOP;

  IF v_has_pays THEN
    v_earned := GREATEST(0, v_inv.subtotal_service_charge + v_inv.subtotal_additional_charge - v_inv.total_discount);
    IF v_earned > 0 THEN
      INSERT INTO public.income (
        reference_number, category_name, amount, received_into, staff_id,
        description, related_invoice_id, created_by, status
      ) VALUES (
        'INC-2026-' || LPAD(nextval('public.seq_inc_code')::TEXT, 4, '0'),
        'Service Income', v_earned, 'STAFF_CASH', v_inv.assigned_staff_id,
        'Earned revenue from finalized ' || v_inv.invoice_number, v_inv.id, v_uid, 'Posted'
      );
    END IF;
  END IF;

  PERFORM public.write_audit_entry('INVOICE_UPDATED', 'invoices', v_inv.invoice_number, '{"status":"Draft"}'::JSONB, '{"status":"Finalized"}'::JSONB);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 6F. Refund Invoice with Full Reversal
CREATE OR REPLACE FUNCTION public.refund_invoice_atomic(p_invoice_id UUID, p_reason TEXT)
RETURNS VOID AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT := public.current_user_role();
  v_inv RECORD;
  v_pay RECORD;
  v_cash_acc RECORD;
  v_bank_acc RECORD;
  v_next_bal NUMERIC(14,2);
BEGIN
  IF v_role NOT IN ('OWNER', 'ADMIN', 'MANAGER') THEN
    RAISE EXCEPTION 'Only Owner, Admin, or Manager can authorize an invoice refund.';
  END IF;
  IF NULLIF(TRIM(p_reason), '') IS NULL THEN RAISE EXCEPTION 'Refund reason is mandatory.'; END IF;

  SELECT * INTO v_inv FROM public.invoices WHERE id = p_invoice_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invoice not found.'; END IF;
  IF v_inv.status = 'Refunded' THEN RAISE EXCEPTION 'Invoice already refunded.'; END IF;

  FOR v_pay IN SELECT * FROM public.payments WHERE invoice_id = p_invoice_id AND status = 'Completed' LOOP
    IF v_pay.payment_method = 'Cash' THEN
      SELECT * INTO v_cash_acc FROM public.cash_accounts WHERE staff_id = v_pay.collected_by_staff_id FOR UPDATE;
      IF NOT FOUND THEN SELECT * INTO v_cash_acc FROM public.cash_accounts WHERE owner_type = 'OWNER_MAIN' FOR UPDATE; END IF;
      v_next_bal := ROUND(v_cash_acc.current_balance - v_pay.amount, 2);
      UPDATE public.cash_accounts SET current_balance = v_next_bal, updated_at = NOW() WHERE id = v_cash_acc.id;
      INSERT INTO public.cash_transactions (
        reference_number, cash_account_id, staff_id, transaction_type, direction,
        amount, balance_after, reason, related_invoice_id, created_by, approved_by, status
      ) VALUES (
        'REV-2026-' || LPAD(nextval('public.seq_csh_code')::TEXT, 4, '0'),
        v_cash_acc.id, v_cash_acc.staff_id, 'CASH_REFUND', 'OUT',
        v_pay.amount, v_next_bal, 'Refund reversal for ' || v_inv.invoice_number || ': ' || TRIM(p_reason),
        p_invoice_id, v_uid, v_uid, 'Posted'
      );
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
          'BNK-REV-' || LPAD(nextval('public.seq_bnk_code')::TEXT, 4, '0'),
          v_bank_acc.id, 'Reconciliation', 'OUT', v_pay.amount, v_next_bal,
          'Refund reversal for ' || v_inv.invoice_number || ': ' || TRIM(p_reason), TRUE, v_uid, 'Posted'
        );
      END IF;
    END IF;
  END LOOP;

  UPDATE public.invoices SET status = 'Refunded', due_amount = 0, updated_at = NOW() WHERE id = p_invoice_id;
  UPDATE public.payments SET status = 'Refunded' WHERE invoice_id = p_invoice_id;
  UPDATE public.income SET status = 'Reversed' WHERE related_invoice_id = p_invoice_id;
  UPDATE public.commissions SET status = 'Reversed' WHERE invoice_id = p_invoice_id;

  PERFORM public.write_audit_entry(
    'REFUND', 'invoices', v_inv.invoice_number,
    jsonb_build_object('status', v_inv.status, 'paid', v_inv.paid_amount),
    jsonb_build_object('status', 'Refunded', 'reason', p_reason)
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 6G. Staff Cash Entry & Reversal
CREATE OR REPLACE FUNCTION public.post_cash_entry_atomic(
  p_cash_account_id UUID,
  p_direction TEXT,
  p_transaction_type TEXT,
  p_amount NUMERIC,
  p_reason TEXT
) RETURNS TEXT AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT := public.current_user_role();
  v_staff_id UUID := public.current_user_staff_id();
  v_acc RECORD;
  v_next_bal NUMERIC(14,2);
  v_ref TEXT;
BEGIN
  IF v_uid IS NULL OR v_role IS NULL THEN RAISE EXCEPTION 'Not authenticated.'; END IF;
  IF p_amount <= 0 THEN RAISE EXCEPTION 'Amount must be greater than zero.'; END IF;
  IF NULLIF(TRIM(p_reason), '') IS NULL THEN RAISE EXCEPTION 'Reason is required.'; END IF;

  SELECT * INTO v_acc FROM public.cash_accounts WHERE id = p_cash_account_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Cash account not found.'; END IF;
  IF v_role = 'STAFF' AND v_acc.staff_id IS DISTINCT FROM v_staff_id THEN
    RAISE EXCEPTION 'Staff cannot post entries to another cash account.';
  END IF;
  IF p_direction = 'OUT' AND v_acc.current_balance < p_amount THEN
    RAISE EXCEPTION 'Insufficient cash balance.';
  END IF;

  v_next_bal := ROUND(CASE WHEN p_direction = 'IN' THEN v_acc.current_balance + p_amount ELSE v_acc.current_balance - p_amount END, 2);
  v_ref := 'CSH-2026-' || LPAD(nextval('public.seq_csh_code')::TEXT, 4, '0');

  UPDATE public.cash_accounts SET current_balance = v_next_bal, updated_at = NOW() WHERE id = p_cash_account_id;
  INSERT INTO public.cash_transactions (
    reference_number, cash_account_id, staff_id, transaction_type, direction,
    amount, balance_after, reason, created_by, status
  ) VALUES (
    v_ref, p_cash_account_id, v_acc.staff_id, p_transaction_type, p_direction,
    p_amount, v_next_bal, TRIM(p_reason), v_uid, 'Posted'
  );

  PERFORM public.write_audit_entry(
    'CASH_ENTRY', 'cash_transactions', v_ref,
    jsonb_build_object('balance', v_acc.current_balance),
    jsonb_build_object('balance', v_next_bal, 'direction', p_direction, 'amount', p_amount, 'reason', p_reason)
  );
  RETURN v_ref;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.reverse_cash_transaction_atomic(p_tx_id UUID, p_reason TEXT)
RETURNS TEXT AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT := public.current_user_role();
  v_tx RECORD;
  v_acc RECORD;
  v_rev_dir TEXT;
  v_next_bal NUMERIC(14,2);
  v_ref TEXT;
BEGIN
  IF v_role NOT IN ('OWNER', 'ADMIN', 'MANAGER') THEN
    RAISE EXCEPTION 'Only Owner, Admin, or Manager can post cash reversals.';
  END IF;
  SELECT * INTO v_tx FROM public.cash_transactions WHERE id = p_tx_id FOR UPDATE;
  IF NOT FOUND OR v_tx.status = 'Reversed' THEN RAISE EXCEPTION 'Transaction missing or already reversed.'; END IF;
  SELECT * INTO v_acc FROM public.cash_accounts WHERE id = v_tx.cash_account_id FOR UPDATE;

  v_rev_dir := CASE WHEN v_tx.direction = 'IN' THEN 'OUT' ELSE 'IN' END;
  IF v_rev_dir = 'OUT' AND v_acc.current_balance < v_tx.amount THEN
    RAISE EXCEPTION 'Insufficient cash balance to reverse this inflow.';
  END IF;

  v_next_bal := ROUND(CASE WHEN v_rev_dir = 'IN' THEN v_acc.current_balance + v_tx.amount ELSE v_acc.current_balance - v_tx.amount END, 2);
  v_ref := v_tx.reference_number || '-REV';

  UPDATE public.cash_accounts SET current_balance = v_next_bal, updated_at = NOW() WHERE id = v_acc.id;
  UPDATE public.cash_transactions SET status = 'Reversed' WHERE id = p_tx_id;
  INSERT INTO public.cash_transactions (
    reference_number, cash_account_id, staff_id, transaction_type, direction,
    amount, balance_after, reason, created_by, approved_by, status
  ) VALUES (
    v_ref, v_acc.id, v_acc.staff_id, 'CORRECTION_REVERSAL', v_rev_dir,
    v_tx.amount, v_next_bal, 'Reversal of ' || v_tx.reference_number || ': ' || COALESCE(NULLIF(TRIM(p_reason), ''), 'Authorized correction'),
    v_uid, v_uid, 'Posted'
  );

  PERFORM public.write_audit_entry(
    'REFUND', 'cash_transactions', v_tx.reference_number,
    '{"status":"Posted"}'::JSONB, jsonb_build_object('status', 'Reversed', 'reversalRef', v_ref)
  );
  RETURN v_ref;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 6H. Cash Transfer Request, Execute & Reverse
CREATE OR REPLACE FUNCTION public.execute_cash_transfer_atomic(p_transfer_id UUID)
RETURNS VOID AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT := public.current_user_role();
  v_transfer RECORD;
  v_from RECORD;
  v_to RECORD;
BEGIN
  IF v_uid IS NULL OR (v_role NOT IN ('OWNER', 'ADMIN', 'MANAGER') AND NOT EXISTS (
    SELECT 1 FROM public.cash_transfers WHERE id = p_transfer_id AND requested_by = v_uid
  )) THEN
    RAISE EXCEPTION 'Unauthorized transfer execution.';
  END IF;

  SELECT * INTO v_transfer FROM public.cash_transfers WHERE id = p_transfer_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transfer not found.'; END IF;
  IF v_transfer.status NOT IN ('Pending', 'Approved') THEN RAISE EXCEPTION 'Transfer already processed.'; END IF;

  SELECT * INTO v_from FROM public.cash_accounts WHERE id = v_transfer.from_account_id FOR UPDATE;
  SELECT * INTO v_to FROM public.cash_accounts WHERE id = v_transfer.to_account_id FOR UPDATE;
  IF v_from.current_balance < v_transfer.amount THEN
    RAISE EXCEPTION 'Insufficient cash balance in source account.';
  END IF;

  UPDATE public.cash_accounts SET current_balance = current_balance - v_transfer.amount, updated_at = NOW() WHERE id = v_from.id;
  UPDATE public.cash_accounts SET current_balance = current_balance + v_transfer.amount, updated_at = NOW() WHERE id = v_to.id;

  INSERT INTO public.cash_transactions (
    reference_number, cash_account_id, staff_id, transaction_type, direction,
    amount, balance_after, reason, related_transfer_id, created_by, approved_by, status
  ) VALUES (
    v_transfer.transfer_code || '-OUT', v_from.id, v_from.staff_id, 'CASH_TRANSFER_OUT', 'OUT',
    v_transfer.amount, v_from.current_balance - v_transfer.amount,
    'Transfer to ' || v_to.account_name || ': ' || v_transfer.reason, v_transfer.id, v_transfer.requested_by, v_uid, 'Posted'
  ), (
    v_transfer.transfer_code || '-IN', v_to.id, v_to.staff_id, 'CASH_TRANSFER_IN', 'IN',
    v_transfer.amount, v_to.current_balance + v_transfer.amount,
    'Transfer from ' || v_from.account_name || ': ' || v_transfer.reason, v_transfer.id, v_transfer.requested_by, v_uid, 'Posted'
  );

  UPDATE public.cash_transfers
     SET status = 'Completed', approved_by = v_uid, received_confirmed_by = v_uid, received_confirmed_at = NOW()
   WHERE id = p_transfer_id;

  PERFORM public.write_audit_entry(
    'CASH_TRANSFER', 'cash_transfers', v_transfer.transfer_code,
    jsonb_build_object('status', v_transfer.status), jsonb_build_object('status', 'Completed', 'amount', v_transfer.amount)
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.request_cash_transfer_atomic(
  p_from_account_id UUID,
  p_to_account_id UUID,
  p_amount NUMERIC,
  p_reason TEXT,
  p_notes TEXT DEFAULT NULL
) RETURNS UUID AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT := public.current_user_role();
  v_staff_id UUID := public.current_user_staff_id();
  v_from RECORD;
  v_settings RECORD;
  v_code TEXT;
  v_trf_id UUID;
  v_auto BOOLEAN;
BEGIN
  IF v_uid IS NULL OR v_role IS NULL THEN RAISE EXCEPTION 'Not authenticated.'; END IF;
  IF p_from_account_id = p_to_account_id THEN RAISE EXCEPTION 'Source and destination accounts must differ.'; END IF;
  IF p_amount <= 0 THEN RAISE EXCEPTION 'Amount must be greater than zero.'; END IF;
  IF NULLIF(TRIM(p_reason), '') IS NULL THEN RAISE EXCEPTION 'Reason is required.'; END IF;

  SELECT * INTO v_from FROM public.cash_accounts WHERE id = p_from_account_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Source cash account not found.'; END IF;
  IF v_role = 'STAFF' AND v_from.staff_id IS DISTINCT FROM v_staff_id THEN
    RAISE EXCEPTION 'Staff can only initiate transfers from their own cash account.';
  END IF;
  IF v_from.current_balance < p_amount THEN RAISE EXCEPTION 'Insufficient balance in source cash account.'; END IF;

  SELECT * INTO v_settings FROM public.settings LIMIT 1;
  v_auto := (v_role = 'OWNER') OR (NOT COALESCE(v_settings.require_manager_approval_transfers, TRUE) AND v_role IN ('ADMIN', 'MANAGER'));
  v_code := 'TRF-2026-' || LPAD(nextval('public.seq_trf_code')::TEXT, 4, '0');

  INSERT INTO public.cash_transfers (
    transfer_code, from_account_id, to_account_id, amount, reason, notes, requested_by, status
  ) VALUES (
    v_code, p_from_account_id, p_to_account_id, p_amount, TRIM(p_reason), NULLIF(p_notes, ''), v_uid, 'Pending'
  ) RETURNING id INTO v_trf_id;

  IF v_auto THEN
    PERFORM public.execute_cash_transfer_atomic(v_trf_id);
  ELSE
    PERFORM public.write_audit_entry('CASH_TRANSFER', 'cash_transfers', v_code, NULL, jsonb_build_object('status', 'Pending', 'amount', p_amount));
  END IF;

  RETURN v_trf_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.reverse_cash_transfer_atomic(p_transfer_id UUID)
RETURNS VOID AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT := public.current_user_role();
  v_trf RECORD;
  v_from RECORD;
  v_to RECORD;
BEGIN
  IF v_role NOT IN ('OWNER', 'ADMIN', 'MANAGER') THEN RAISE EXCEPTION 'Unauthorized.'; END IF;
  SELECT * INTO v_trf FROM public.cash_transfers WHERE id = p_transfer_id FOR UPDATE;
  IF NOT FOUND OR v_trf.status <> 'Completed' THEN RAISE EXCEPTION 'Only completed transfers can be reversed.'; END IF;

  SELECT * INTO v_from FROM public.cash_accounts WHERE id = v_trf.from_account_id FOR UPDATE;
  SELECT * INTO v_to FROM public.cash_accounts WHERE id = v_trf.to_account_id FOR UPDATE;
  IF v_to.current_balance < v_trf.amount THEN RAISE EXCEPTION 'Destination account lacks balance to reverse.'; END IF;

  UPDATE public.cash_accounts SET current_balance = current_balance + v_trf.amount, updated_at = NOW() WHERE id = v_from.id;
  UPDATE public.cash_accounts SET current_balance = current_balance - v_trf.amount, updated_at = NOW() WHERE id = v_to.id;

  INSERT INTO public.cash_transactions (
    reference_number, cash_account_id, staff_id, transaction_type, direction,
    amount, balance_after, reason, related_transfer_id, created_by, approved_by, status
  ) VALUES (
    v_trf.transfer_code || '-REV-IN', v_from.id, v_from.staff_id, 'CORRECTION_REVERSAL', 'IN',
    v_trf.amount, v_from.current_balance + v_trf.amount, 'Reversal of transfer ' || v_trf.transfer_code, v_trf.id, v_uid, v_uid, 'Posted'
  ), (
    v_trf.transfer_code || '-REV-OUT', v_to.id, v_to.staff_id, 'CORRECTION_REVERSAL', 'OUT',
    v_trf.amount, v_to.current_balance - v_trf.amount, 'Reversal of transfer ' || v_trf.transfer_code, v_trf.id, v_uid, v_uid, 'Posted'
  );

  UPDATE public.cash_transfers SET status = 'Reversed' WHERE id = p_transfer_id;
  PERFORM public.write_audit_entry('REFUND', 'cash_transfers', v_trf.transfer_code, '{"status":"Completed"}'::JSONB, '{"status":"Reversed"}'::JSONB);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 6I. Staff Card Reimbursement Settlement
CREATE OR REPLACE FUNCTION public.settle_card_reimbursements_atomic(
  p_staff_id UUID,
  p_online_payment_ids UUID[],
  p_paid_from_source TEXT,
  p_bank_account_id UUID DEFAULT NULL,
  p_notes TEXT DEFAULT NULL
) RETURNS TEXT AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT := public.current_user_role();
  v_total NUMERIC(14,2) := 0;
  v_count INT := 0;
  v_ref TEXT;
  v_stl_id UUID;
  v_staff RECORD;
  v_owner_cash RECORD;
  v_bank RECORD;
  v_next_bal NUMERIC(14,2);
BEGIN
  IF v_role NOT IN ('OWNER', 'ADMIN', 'MANAGER') THEN
    RAISE EXCEPTION 'Only Owner, Admin, or Manager can settle card reimbursements.';
  END IF;

  SELECT COUNT(*), COALESCE(SUM(payment_amount), 0) INTO v_count, v_total
    FROM public.online_payments
   WHERE id = ANY(p_online_payment_ids)
     AND assigned_staff_id = p_staff_id
     AND is_reimbursable_to_staff = TRUE
     AND is_reimbursed = FALSE
     AND payment_status = 'Successful';

  IF v_count = 0 OR v_total <= 0 THEN RAISE EXCEPTION 'No eligible unsettled reimbursements selected.'; END IF;
  SELECT * INTO v_staff FROM public.staff WHERE id = p_staff_id;
  v_ref := 'STL-2026-' || LPAD(nextval('public.seq_stl_code')::TEXT, 4, '0');

  IF p_paid_from_source = 'OWNER_CASH' THEN
    SELECT * INTO v_owner_cash FROM public.cash_accounts WHERE owner_type = 'OWNER_MAIN' FOR UPDATE;
    IF NOT FOUND OR v_owner_cash.current_balance < v_total THEN
      RAISE EXCEPTION 'Insufficient balance in Owner Main Cash.';
    END IF;
    v_next_bal := ROUND(v_owner_cash.current_balance - v_total, 2);
    UPDATE public.cash_accounts SET current_balance = v_next_bal, updated_at = NOW() WHERE id = v_owner_cash.id;
    INSERT INTO public.cash_transactions (
      reference_number, cash_account_id, staff_id, transaction_type, direction,
      amount, balance_after, reason, created_by, approved_by, status
    ) VALUES (
      v_ref || '-CSH', v_owner_cash.id, NULL, 'CASH_HANDOVER', 'OUT',
      v_total, v_next_bal, 'Card reimbursement settlement to ' || COALESCE(v_staff.full_name, 'Staff') || ' (' || v_count || ' txns)',
      v_uid, v_uid, 'Posted'
    );
  ELSE
    SELECT * INTO v_bank FROM public.bank_accounts WHERE id = p_bank_account_id FOR UPDATE;
    IF NOT FOUND OR v_bank.current_balance < v_total THEN
      RAISE EXCEPTION 'Insufficient balance in selected Bank Account.';
    END IF;
    v_next_bal := ROUND(v_bank.current_balance - v_total, 2);
    UPDATE public.bank_accounts SET current_balance = v_next_bal WHERE id = v_bank.id;
    INSERT INTO public.bank_transactions (
      reference_number, bank_account_id, transaction_type, direction,
      amount, balance_after, description, is_reconciled, created_by, status
    ) VALUES (
      v_ref || '-BNK', v_bank.id, 'Card Payment Settlement', 'OUT',
      v_total, v_next_bal, 'Reimbursement settlement to ' || COALESCE(v_staff.full_name, 'Staff') || ' (' || v_count || ' txns)',
      TRUE, v_uid, 'Posted'
    );
  END IF;

  INSERT INTO public.card_settlements (
    settlement_ref, staff_id, amount, paid_from_source, bank_account_id, online_payment_ids, notes, settled_by
  ) VALUES (
    v_ref, p_staff_id, v_total, p_paid_from_source, p_bank_account_id, p_online_payment_ids, NULLIF(p_notes, ''), v_uid
  ) RETURNING id INTO v_stl_id;

  UPDATE public.online_payments SET is_reimbursed = TRUE, settlement_id = v_stl_id WHERE id = ANY(p_online_payment_ids);

  PERFORM public.write_audit_entry(
    'CARD_SETTLEMENT', 'card_settlements', v_ref, NULL,
    jsonb_build_object('staffId', p_staff_id, 'totalAmount', v_total, 'count', v_count)
  );
  RETURN v_ref;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 6J. Record Income
CREATE OR REPLACE FUNCTION public.record_income_atomic(
  p_category TEXT,
  p_amount NUMERIC,
  p_received_into TEXT,
  p_staff_id UUID,
  p_bank_account_id UUID,
  p_description TEXT
) RETURNS TEXT AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT := public.current_user_role();
  v_ref TEXT;
  v_cash_acc RECORD;
  v_bank RECORD;
  v_next_bal NUMERIC(14,2);
BEGIN
  IF v_role NOT IN ('OWNER', 'ADMIN', 'MANAGER') THEN RAISE EXCEPTION 'Unauthorized.'; END IF;
  IF p_amount <= 0 THEN RAISE EXCEPTION 'Amount must be greater than zero.'; END IF;
  v_ref := 'INC-2026-' || LPAD(nextval('public.seq_inc_code')::TEXT, 4, '0');

  INSERT INTO public.income (
    reference_number, category_name, amount, received_into, staff_id, bank_account_id, description, created_by, status
  ) VALUES (
    v_ref, p_category, p_amount, p_received_into, p_staff_id, p_bank_account_id, TRIM(p_description), v_uid, 'Posted'
  );

  IF p_received_into IN ('OWNER_CASH', 'STAFF_CASH') THEN
    IF p_received_into = 'OWNER_CASH' THEN
      SELECT * INTO v_cash_acc FROM public.cash_accounts WHERE owner_type = 'OWNER_MAIN' FOR UPDATE;
    ELSE
      SELECT * INTO v_cash_acc FROM public.cash_accounts WHERE staff_id = p_staff_id FOR UPDATE;
    END IF;
    IF FOUND THEN
      v_next_bal := ROUND(v_cash_acc.current_balance + p_amount, 2);
      UPDATE public.cash_accounts SET current_balance = v_next_bal, updated_at = NOW() WHERE id = v_cash_acc.id;
      INSERT INTO public.cash_transactions (
        reference_number, cash_account_id, staff_id, transaction_type, direction,
        amount, balance_after, reason, created_by, status
      ) VALUES (
        v_ref || '-CSH', v_cash_acc.id, v_cash_acc.staff_id, 'CASH_RECEIVED', 'IN',
        p_amount, v_next_bal, p_category || ': ' || TRIM(p_description), v_uid, 'Posted'
      );
    END IF;
  ELSIF p_received_into = 'BANK' AND p_bank_account_id IS NOT NULL THEN
    SELECT * INTO v_bank FROM public.bank_accounts WHERE id = p_bank_account_id FOR UPDATE;
    IF FOUND THEN
      v_next_bal := ROUND(v_bank.current_balance + p_amount, 2);
      UPDATE public.bank_accounts SET current_balance = v_next_bal WHERE id = v_bank.id;
      INSERT INTO public.bank_transactions (
        reference_number, bank_account_id, transaction_type, direction,
        amount, balance_after, description, is_reconciled, created_by, status
      ) VALUES (
        v_ref || '-BNK', v_bank.id, 'Deposit', 'IN', p_amount, v_next_bal,
        p_category || ': ' || TRIM(p_description), FALSE, v_uid, 'Posted'
      );
    END IF;
  END IF;

  PERFORM public.write_audit_entry('INCOME_ENTRY', 'income', v_ref, NULL, jsonb_build_object('amount', p_amount, 'category', p_category));
  RETURN v_ref;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 6K. Record Expense & Approval/Reversal
CREATE OR REPLACE FUNCTION public.record_expense_atomic(
  p_category TEXT,
  p_amount NUMERIC,
  p_paid_from_account TEXT,
  p_staff_id UUID,
  p_bank_account_id UUID,
  p_paid_to TEXT,
  p_reason TEXT,
  p_receipt_ref TEXT DEFAULT NULL
) RETURNS JSONB AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT := public.current_user_role();
  v_user_staff_id UUID := public.current_user_staff_id();
  v_eff_staff_id UUID := COALESCE(p_staff_id, v_user_staff_id);
  v_settings RECORD;
  v_cash_acc RECORD;
  v_bank RECORD;
  v_needs_approval BOOLEAN;
  v_status TEXT;
  v_ref TEXT;
  v_exp_id UUID;
  v_next_bal NUMERIC(14,2);
BEGIN
  IF v_uid IS NULL OR v_role IS NULL THEN RAISE EXCEPTION 'Not authenticated.'; END IF;
  IF p_amount <= 0 THEN RAISE EXCEPTION 'Amount must be greater than zero.'; END IF;

  IF p_paid_from_account = 'STAFF_CASH' THEN
    SELECT * INTO v_cash_acc FROM public.cash_accounts WHERE staff_id = v_eff_staff_id FOR UPDATE;
    IF NOT FOUND OR v_cash_acc.current_balance < p_amount THEN RAISE EXCEPTION 'Insufficient staff cash balance.'; END IF;
  ELSIF p_paid_from_account = 'OWNER_CASH' THEN
    IF v_role = 'STAFF' THEN RAISE EXCEPTION 'Staff cannot spend directly from Owner Safe.'; END IF;
    SELECT * INTO v_cash_acc FROM public.cash_accounts WHERE owner_type = 'OWNER_MAIN' FOR UPDATE;
    IF NOT FOUND OR v_cash_acc.current_balance < p_amount THEN RAISE EXCEPTION 'Insufficient owner cash balance.'; END IF;
  ELSIF p_paid_from_account = 'BANK' THEN
    IF v_role = 'STAFF' THEN RAISE EXCEPTION 'Staff cannot spend directly from Company Bank.'; END IF;
    SELECT * INTO v_bank FROM public.bank_accounts WHERE id = p_bank_account_id FOR UPDATE;
    IF NOT FOUND OR v_bank.current_balance < p_amount THEN RAISE EXCEPTION 'Insufficient bank balance.'; END IF;
  END IF;

  SELECT * INTO v_settings FROM public.settings LIMIT 1;
  v_needs_approval := (v_role <> 'OWNER') AND (p_amount > COALESCE(v_settings.require_owner_approval_expenses_over, 500) OR p_paid_from_account = 'OWNER_CASH');
  v_status := CASE WHEN v_needs_approval THEN 'Pending' ELSE 'Approved' END;
  v_ref := 'EXP-2026-' || LPAD(nextval('public.seq_exp_code')::TEXT, 4, '0');

  INSERT INTO public.expenses (
    reference_number, category_name, amount, paid_from_account, staff_id, bank_account_id,
    paid_to, reason, receipt_ref, approval_status, created_by, approved_by
  ) VALUES (
    v_ref, p_category, p_amount, p_paid_from_account,
    CASE WHEN p_paid_from_account = 'STAFF_CASH' THEN v_eff_staff_id ELSE NULL END,
    CASE WHEN p_paid_from_account = 'BANK' THEN p_bank_account_id ELSE NULL END,
    TRIM(p_paid_to), TRIM(p_reason), NULLIF(p_receipt_ref, ''), v_status, v_uid,
    CASE WHEN v_needs_approval THEN NULL ELSE v_uid END
  ) RETURNING id INTO v_exp_id;

  IF NOT v_needs_approval THEN
    IF p_paid_from_account IN ('OWNER_CASH', 'STAFF_CASH') THEN
      v_next_bal := ROUND(v_cash_acc.current_balance - p_amount, 2);
      UPDATE public.cash_accounts SET current_balance = v_next_bal, updated_at = NOW() WHERE id = v_cash_acc.id;
      INSERT INTO public.cash_transactions (
        reference_number, cash_account_id, staff_id, transaction_type, direction,
        amount, balance_after, reason, related_expense_id, created_by, approved_by, status
      ) VALUES (
        v_ref || '-CSH', v_cash_acc.id, v_cash_acc.staff_id, 'CASH_EXPENSE', 'OUT',
        p_amount, v_next_bal, p_category || ' (' || TRIM(p_paid_to) || '): ' || TRIM(p_reason),
        v_exp_id, v_uid, v_uid, 'Posted'
      );
    ELSIF p_paid_from_account = 'BANK' THEN
      v_next_bal := ROUND(v_bank.current_balance - p_amount, 2);
      UPDATE public.bank_accounts SET current_balance = v_next_bal WHERE id = v_bank.id;
      INSERT INTO public.bank_transactions (
        reference_number, bank_account_id, transaction_type, direction,
        amount, balance_after, description, is_reconciled, created_by, status
      ) VALUES (
        v_ref || '-BNK', v_bank.id, 'Expense Payment', 'OUT', p_amount, v_next_bal,
        p_category || ' (' || TRIM(p_paid_to) || '): ' || TRIM(p_reason), FALSE, v_uid, 'Posted'
      );
    END IF;
  END IF;

  PERFORM public.write_audit_entry('EXPENSE_ENTRY', 'expenses', v_ref, NULL, jsonb_build_object('amount', p_amount, 'category', p_category, 'status', v_status));
  RETURN jsonb_build_object('ref', v_ref, 'status', v_status);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.process_expense_approval_atomic(p_expense_id UUID, p_decision TEXT)
RETURNS VOID AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT := public.current_user_role();
  v_exp RECORD;
  v_cash_acc RECORD;
  v_bank RECORD;
  v_next_bal NUMERIC(14,2);
BEGIN
  IF v_role NOT IN ('OWNER', 'ADMIN', 'MANAGER') THEN RAISE EXCEPTION 'Unauthorized.'; END IF;
  SELECT * INTO v_exp FROM public.expenses WHERE id = p_expense_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Expense not found.'; END IF;

  IF p_decision = 'Rejected' THEN
    IF v_exp.approval_status <> 'Pending' THEN RAISE EXCEPTION 'Only pending expenses can be rejected.'; END IF;
    UPDATE public.expenses SET approval_status = 'Rejected', approved_by = v_uid WHERE id = p_expense_id;
    PERFORM public.write_audit_entry('APPROVAL_CHANGED', 'expenses', v_exp.reference_number, '{"status":"Pending"}'::JSONB, '{"status":"Rejected"}'::JSONB);
  ELSIF p_decision = 'Approved' THEN
    IF v_exp.approval_status <> 'Pending' THEN RAISE EXCEPTION 'Expense already processed.'; END IF;
    IF v_exp.paid_from_account IN ('OWNER_CASH', 'STAFF_CASH') THEN
      IF v_exp.paid_from_account = 'OWNER_CASH' THEN
        SELECT * INTO v_cash_acc FROM public.cash_accounts WHERE owner_type = 'OWNER_MAIN' FOR UPDATE;
      ELSE
        SELECT * INTO v_cash_acc FROM public.cash_accounts WHERE staff_id = v_exp.staff_id FOR UPDATE;
      END IF;
      IF NOT FOUND OR v_cash_acc.current_balance < v_exp.amount THEN RAISE EXCEPTION 'Insufficient cash balance to approve expense.'; END IF;
      v_next_bal := ROUND(v_cash_acc.current_balance - v_exp.amount, 2);
      UPDATE public.cash_accounts SET current_balance = v_next_bal, updated_at = NOW() WHERE id = v_cash_acc.id;
      INSERT INTO public.cash_transactions (
        reference_number, cash_account_id, staff_id, transaction_type, direction,
        amount, balance_after, reason, related_expense_id, created_by, approved_by, status
      ) VALUES (
        v_exp.reference_number || '-CSH', v_cash_acc.id, v_cash_acc.staff_id, 'CASH_EXPENSE', 'OUT',
        v_exp.amount, v_next_bal, v_exp.category_name || ' (' || v_exp.paid_to || '): ' || v_exp.reason,
        v_exp.id, v_exp.created_by, v_uid, 'Posted'
      );
    ELSIF v_exp.paid_from_account = 'BANK' THEN
      SELECT * INTO v_bank FROM public.bank_accounts WHERE id = v_exp.bank_account_id FOR UPDATE;
      IF NOT FOUND OR v_bank.current_balance < v_exp.amount THEN RAISE EXCEPTION 'Insufficient bank balance.'; END IF;
      v_next_bal := ROUND(v_bank.current_balance - v_exp.amount, 2);
      UPDATE public.bank_accounts SET current_balance = v_next_bal WHERE id = v_bank.id;
      INSERT INTO public.bank_transactions (
        reference_number, bank_account_id, transaction_type, direction,
        amount, balance_after, description, is_reconciled, created_by, status
      ) VALUES (
        v_exp.reference_number || '-BNK', v_bank.id, 'Expense Payment', 'OUT',
        v_exp.amount, v_next_bal, v_exp.category_name || ' (' || v_exp.paid_to || '): ' || v_exp.reason,
        FALSE, v_exp.created_by, 'Posted'
      );
    END IF;
    UPDATE public.expenses SET approval_status = 'Approved', approved_by = v_uid WHERE id = p_expense_id;
    PERFORM public.write_audit_entry('APPROVAL_CHANGED', 'expenses', v_exp.reference_number, '{"status":"Pending"}'::JSONB, '{"status":"Approved"}'::JSONB);
  ELSIF p_decision = 'Reversed' THEN
    IF v_exp.approval_status <> 'Approved' THEN RAISE EXCEPTION 'Only approved expenses can be reversed.'; END IF;
    IF v_exp.paid_from_account IN ('OWNER_CASH', 'STAFF_CASH') THEN
      IF v_exp.paid_from_account = 'OWNER_CASH' THEN
        SELECT * INTO v_cash_acc FROM public.cash_accounts WHERE owner_type = 'OWNER_MAIN' FOR UPDATE;
      ELSE
        SELECT * INTO v_cash_acc FROM public.cash_accounts WHERE staff_id = v_exp.staff_id FOR UPDATE;
      END IF;
      IF FOUND THEN
        v_next_bal := ROUND(v_cash_acc.current_balance + v_exp.amount, 2);
        UPDATE public.cash_accounts SET current_balance = v_next_bal, updated_at = NOW() WHERE id = v_cash_acc.id;
        INSERT INTO public.cash_transactions (
          reference_number, cash_account_id, staff_id, transaction_type, direction,
          amount, balance_after, reason, related_expense_id, created_by, approved_by, status
        ) VALUES (
          v_exp.reference_number || '-REV', v_cash_acc.id, v_cash_acc.staff_id, 'CORRECTION_REVERSAL', 'IN',
          v_exp.amount, v_next_bal, 'Reversal of expense ' || v_exp.reference_number,
          v_exp.id, v_uid, v_uid, 'Posted'
        );
      END IF;
    ELSIF v_exp.paid_from_account = 'BANK' THEN
      SELECT * INTO v_bank FROM public.bank_accounts WHERE id = v_exp.bank_account_id FOR UPDATE;
      IF FOUND THEN
        v_next_bal := ROUND(v_bank.current_balance + v_exp.amount, 2);
        UPDATE public.bank_accounts SET current_balance = v_next_bal WHERE id = v_bank.id;
        INSERT INTO public.bank_transactions (
          reference_number, bank_account_id, transaction_type, direction,
          amount, balance_after, description, is_reconciled, created_by, status
        ) VALUES (
          v_exp.reference_number || '-REV', v_bank.id, 'Reconciliation', 'IN',
          v_exp.amount, v_next_bal, 'Reversal of expense ' || v_exp.reference_number, TRUE, v_uid, 'Posted'
        );
      END IF;
    END IF;
    UPDATE public.expenses SET approval_status = 'Reversed' WHERE id = p_expense_id;
    PERFORM public.write_audit_entry('REFUND', 'expenses', v_exp.reference_number, '{"status":"Approved"}'::JSONB, '{"status":"Reversed"}'::JSONB);
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 6L. Bank Transaction
CREATE OR REPLACE FUNCTION public.record_bank_tx_atomic(
  p_bank_account_id UUID,
  p_transaction_type TEXT,
  p_direction TEXT,
  p_amount NUMERIC,
  p_description TEXT,
  p_reference_number TEXT DEFAULT NULL
) RETURNS TEXT AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT := public.current_user_role();
  v_bank RECORD;
  v_next_bal NUMERIC(14,2);
  v_ref TEXT;
BEGIN
  IF v_role NOT IN ('OWNER', 'ADMIN', 'MANAGER') THEN RAISE EXCEPTION 'Unauthorized.'; END IF;
  IF p_amount <= 0 THEN RAISE EXCEPTION 'Amount must be positive.'; END IF;

  SELECT * INTO v_bank FROM public.bank_accounts WHERE id = p_bank_account_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Bank account not found.'; END IF;
  IF p_direction = 'OUT' AND v_bank.current_balance < p_amount THEN
    RAISE EXCEPTION 'Insufficient bank account balance.';
  END IF;

  v_next_bal := ROUND(CASE WHEN p_direction = 'IN' THEN v_bank.current_balance + p_amount ELSE v_bank.current_balance - p_amount END, 2);
  v_ref := COALESCE(NULLIF(TRIM(p_reference_number), ''), 'BNK-2026-' || LPAD(nextval('public.seq_bnk_code')::TEXT, 4, '0'));

  UPDATE public.bank_accounts SET current_balance = v_next_bal WHERE id = v_bank.id;
  INSERT INTO public.bank_transactions (
    reference_number, bank_account_id, transaction_type, direction,
    amount, balance_after, description, is_reconciled, created_by, status
  ) VALUES (
    v_ref, v_bank.id, p_transaction_type, p_direction, p_amount, v_next_bal, TRIM(p_description), FALSE, v_uid, 'Posted'
  );

  PERFORM public.write_audit_entry(
    'BANK_TRANSACTION', 'bank_transactions', v_ref,
    jsonb_build_object('balance', v_bank.current_balance),
    jsonb_build_object('balance', v_next_bal, 'type', p_transaction_type)
  );
  RETURN v_ref;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 6M. Applications Creation & Payment Collection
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
  v_paid NUMERIC(14,2) := GREATEST(0, COALESCE((p_payload->>'initialPaidAmount')::NUMERIC, 0));
  v_due NUMERIC(14,2);
  v_pay_status TEXT;
  v_method TEXT := COALESCE(p_payload->>'initialPaymentMethod', 'Cash');
  v_paid_by TEXT;
  v_post_ledger BOOLEAN := COALESCE((p_payload->>'postToLedger')::BOOLEAN, FALSE);
  v_assigned_staff UUID := (p_payload->>'assignedStaffId')::UUID;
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
    payment_status, documents, notes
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

  PERFORM public.write_audit_entry('APPLICATION_UPDATED', 'applications', v_app_number, NULL, jsonb_build_object('serviceName', p_payload->>'serviceName', 'agreedAmount', v_agreed, 'paidAmount', v_paid));
  RETURN v_app_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.record_application_payment_atomic(
  p_app_id UUID,
  p_amount NUMERIC,
  p_method TEXT,
  p_paid_by TEXT,
  p_post_to_ledger BOOLEAN,
  p_bank_account_id UUID DEFAULT NULL,
  p_note TEXT DEFAULT NULL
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
  v_collector_id UUID;
  v_cash_acc RECORD;
  v_bank_acc RECORD;
  v_next_bal NUMERIC(14,2);
BEGIN
  IF v_uid IS NULL OR v_role IS NULL THEN RAISE EXCEPTION 'Not authenticated.'; END IF;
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

  INSERT INTO public.application_payments (application_id, amount, method, paid_by, collected_by, posted_to_ledger, note)
  VALUES (p_app_id, p_amount, p_method, TRIM(p_paid_by), v_prof.full_name, p_post_to_ledger, NULLIF(TRIM(p_note), ''));

  UPDATE public.applications
     SET agreed_amount = v_eff_agreed, paid_amount = v_new_paid, due_amount = v_new_due, payment_status = v_pay_status
   WHERE id = p_app_id;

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
          'Application ' || v_app.application_number || ' (' || v_app.service_name || ') from ' || TRIM(p_paid_by),
          v_uid, 'Posted'
        );
      END IF;
    ELSIF p_method IN ('Bank Transfer', 'Card') THEN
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
          'Application ' || v_app.application_number || ' (' || v_app.service_name || ') from ' || TRIM(p_paid_by),
          FALSE, v_uid, 'Posted'
        );
      END IF;
    END IF;
  END IF;

  PERFORM public.write_audit_entry(
    'PAYMENT_RECEIVED', 'applications', v_app.application_number,
    jsonb_build_object('paidAmount', v_app.paid_amount, 'dueAmount', v_app.due_amount),
    jsonb_build_object('amount', p_amount, 'method', p_method, 'paidBy', p_paid_by, 'newPaid', v_new_paid)
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
