-- TYPING CENTER PRO - PostgreSQL & Supabase Schema Migration (001_schema.sql)
-- Complete normalized accounting, POS, staff cash, card, banking, application & audit tables.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Roles & Permissions
CREATE TABLE IF NOT EXISTS public.roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL CHECK (code IN ('OWNER', 'ADMIN', 'MANAGER', 'CASHIER', 'STAFF')),
  name TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role_code TEXT NOT NULL REFERENCES public.roles(code) ON DELETE CASCADE,
  permission_key TEXT NOT NULL,
  UNIQUE (role_code, permission_key)
);

-- 2. Staff & Profiles
CREATE TABLE IF NOT EXISTS public.staff (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_code TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  full_name_ar TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  qid_number TEXT,
  position TEXT NOT NULL,
  position_ar TEXT NOT NULL,
  role_code TEXT NOT NULL REFERENCES public.roles(code),
  joining_date DATE NOT NULL DEFAULT CURRENT_DATE,
  compensation_type TEXT NOT NULL DEFAULT 'SALARY' CHECK (compensation_type IN ('SALARY', 'COMMISSION_PERCENT', 'SALARY_PLUS_COMMISSION')),
  basic_salary NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (basic_salary >= 0),
  commission_rate NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (commission_rate >= 0 AND commission_rate <= 100),
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  has_login_account BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  full_name_ar TEXT NOT NULL,
  role_code TEXT NOT NULL REFERENCES public.roles(code),
  staff_id UUID REFERENCES public.staff(id) ON DELETE SET NULL,
  assigned_permissions TEXT[] NOT NULL DEFAULT '{}',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role_code);
CREATE INDEX IF NOT EXISTS idx_profiles_staff ON public.profiles(staff_id);

-- 3. Customers
CREATE TABLE IF NOT EXISTS public.customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_code TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  mobile TEXT NOT NULL,
  email TEXT,
  qid_number TEXT,
  notes TEXT,
  registration_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customers_mobile ON public.customers(mobile);
CREATE INDEX IF NOT EXISTS idx_customers_name ON public.customers(full_name);

-- 4. Service Categories & Services
CREATE TABLE IF NOT EXISTS public.service_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS public.services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID NOT NULL REFERENCES public.service_categories(id),
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  government_fee NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (government_fee >= 0),
  service_charge NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (service_charge >= 0),
  additional_charge NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (additional_charge >= 0),
  default_price NUMERIC(14,2) GENERATED ALWAYS AS (government_fee + service_charge + additional_charge) STORED,
  staff_commission NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (staff_commission >= 0),
  description TEXT,
  is_custom_one_time BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_services_category ON public.services(category_id);

-- 5. Invoices & Invoice Items
CREATE TABLE IF NOT EXISTS public.invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number TEXT UNIQUE NOT NULL,
  invoice_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  customer_id UUID NOT NULL REFERENCES public.customers(id),
  customer_name TEXT NOT NULL DEFAULT '',
  customer_mobile TEXT NOT NULL DEFAULT '',
  customer_qid TEXT,
  assigned_staff_id UUID NOT NULL REFERENCES public.staff(id),
  subtotal_gov_fee NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (subtotal_gov_fee >= 0),
  subtotal_service_charge NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (subtotal_service_charge >= 0),
  subtotal_additional_charge NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (subtotal_additional_charge >= 0),
  total_discount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (total_discount >= 0),
  total_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  paid_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  due_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (due_amount >= 0),
  status TEXT NOT NULL DEFAULT 'Finalized' CHECK (status IN ('Draft', 'Finalized', 'Partially Paid', 'Paid', 'Refunded', 'Cancelled')),
  notes TEXT,
  created_by UUID NOT NULL REFERENCES auth.users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_invoices_staff ON public.invoices(assigned_staff_id);
CREATE INDEX IF NOT EXISTS idx_invoices_customer ON public.invoices(customer_id);
CREATE INDEX IF NOT EXISTS idx_invoices_date ON public.invoices(invoice_date);

CREATE TABLE IF NOT EXISTS public.invoice_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  service_id UUID REFERENCES public.services(id) ON DELETE SET NULL,
  category_id UUID NOT NULL REFERENCES public.service_categories(id),
  service_name_en TEXT NOT NULL,
  service_name_ar TEXT NOT NULL,
  is_custom_service BOOLEAN NOT NULL DEFAULT FALSE,
  quantity INT NOT NULL DEFAULT 1 CHECK (quantity > 0),
  government_fee NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (government_fee >= 0),
  service_charge NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (service_charge >= 0),
  additional_charge NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (additional_charge >= 0),
  discount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (discount >= 0),
  line_total NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (line_total >= 0),
  commission_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (commission_amount >= 0),
  notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_invoice_items_inv ON public.invoice_items(invoice_id);

-- 6. Bank Accounts & Bank Transactions
CREATE TABLE IF NOT EXISTS public.bank_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bank_name TEXT NOT NULL,
  account_name TEXT NOT NULL,
  account_type TEXT NOT NULL CHECK (account_type IN ('Current', 'Business Savings', 'WPS Corporate')),
  last_four_digits CHAR(4) NOT NULL CHECK (last_four_digits ~ '^[0-9]{4}$'),
  opening_balance NUMERIC(14,2) NOT NULL DEFAULT 0,
  current_balance NUMERIC(14,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.bank_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_number TEXT UNIQUE NOT NULL,
  bank_account_id UUID NOT NULL REFERENCES public.bank_accounts(id),
  transaction_type TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('IN', 'OUT')),
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  balance_after NUMERIC(14,2) NOT NULL,
  transaction_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  description TEXT NOT NULL,
  is_reconciled BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID NOT NULL REFERENCES auth.users(id),
  status TEXT NOT NULL DEFAULT 'Posted' CHECK (status IN ('Posted', 'Reversed'))
);

CREATE INDEX IF NOT EXISTS idx_bank_tx_acc ON public.bank_transactions(bank_account_id);

-- 7. Staff Cards & Online Payments & Settlements (NEVER stores full card #, CVV, PIN, or OTP)
CREATE TABLE IF NOT EXISTS public.staff_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  card_owner TEXT NOT NULL,
  assigned_staff_id UUID NOT NULL REFERENCES public.staff(id),
  bank_name TEXT NOT NULL,
  card_type TEXT NOT NULL CHECK (card_type IN ('Debit', 'Credit', 'Prepaid')),
  last_four_digits CHAR(4) NOT NULL CHECK (last_four_digits ~ '^[0-9]{4}$'),
  card_nickname TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_staff_cards_staff ON public.staff_cards(assigned_staff_id);

CREATE TABLE IF NOT EXISTS public.card_settlements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  settlement_ref TEXT UNIQUE NOT NULL,
  staff_id UUID NOT NULL REFERENCES public.staff(id),
  staff_card_id UUID REFERENCES public.staff_cards(id),
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  paid_from_source TEXT NOT NULL CHECK (paid_from_source IN ('OWNER_CASH', 'BANK')),
  bank_account_id UUID REFERENCES public.bank_accounts(id),
  online_payment_ids UUID[] NOT NULL DEFAULT '{}',
  settlement_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  notes TEXT,
  settled_by UUID NOT NULL REFERENCES auth.users(id)
);

CREATE TABLE IF NOT EXISTS public.online_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_reference_number TEXT UNIQUE NOT NULL,
  invoice_id UUID REFERENCES public.invoices(id),
  invoice_number TEXT,
  customer_id UUID REFERENCES public.customers(id),
  customer_name TEXT NOT NULL DEFAULT 'Walk-in Customer',
  assigned_staff_id UUID NOT NULL REFERENCES public.staff(id),
  staff_card_id UUID NOT NULL REFERENCES public.staff_cards(id),
  card_owner TEXT NOT NULL DEFAULT '',
  bank_name TEXT NOT NULL DEFAULT '',
  last_four_digits CHAR(4) NOT NULL DEFAULT '0000',
  service_name TEXT NOT NULL,
  payment_amount NUMERIC(14,2) NOT NULL CHECK (payment_amount > 0),
  payment_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  payment_status TEXT NOT NULL CHECK (payment_status IN ('Pending', 'Successful', 'Failed', 'Refunded', 'Reversed')),
  is_reimbursable_to_staff BOOLEAN NOT NULL DEFAULT TRUE,
  is_reimbursed BOOLEAN NOT NULL DEFAULT FALSE,
  settlement_id UUID REFERENCES public.card_settlements(id),
  screenshot_ref TEXT,
  notes TEXT,
  created_by UUID NOT NULL REFERENCES auth.users(id)
);

CREATE INDEX IF NOT EXISTS idx_online_pay_staff ON public.online_payments(assigned_staff_id);

-- 8. Payments & Allocations
CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_number TEXT UNIQUE NOT NULL,
  invoice_id UUID NOT NULL REFERENCES public.invoices(id),
  customer_id UUID NOT NULL REFERENCES public.customers(id),
  collected_by_staff_id UUID NOT NULL REFERENCES public.staff(id),
  payment_method TEXT NOT NULL CHECK (payment_method IN ('Cash', 'Card', 'Bank Transfer', 'Online Staff Card')),
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  bank_account_id UUID REFERENCES public.bank_accounts(id),
  staff_card_id UUID REFERENCES public.staff_cards(id),
  payment_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status TEXT NOT NULL DEFAULT 'Completed' CHECK (status IN ('Completed', 'Reversed', 'Refunded')),
  notes TEXT,
  created_by UUID NOT NULL REFERENCES auth.users(id)
);

CREATE INDEX IF NOT EXISTS idx_payments_invoice ON public.payments(invoice_id);
CREATE INDEX IF NOT EXISTS idx_payments_staff ON public.payments(collected_by_staff_id);

CREATE TABLE IF NOT EXISTS public.payment_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id UUID NOT NULL REFERENCES public.payments(id) ON DELETE CASCADE,
  invoice_id UUID NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0)
);

-- 9. Cash Accounts, Transactions & Transfers
CREATE TABLE IF NOT EXISTS public.cash_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_type TEXT NOT NULL CHECK (owner_type IN ('OWNER_MAIN', 'STAFF')),
  staff_id UUID UNIQUE REFERENCES public.staff(id),
  account_name TEXT NOT NULL,
  account_name_ar TEXT NOT NULL,
  opening_balance NUMERIC(14,2) NOT NULL DEFAULT 0,
  current_balance NUMERIC(14,2) NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.cash_transfers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transfer_code TEXT UNIQUE NOT NULL,
  from_account_id UUID NOT NULL REFERENCES public.cash_accounts(id),
  to_account_id UUID NOT NULL REFERENCES public.cash_accounts(id),
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  transfer_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reason TEXT NOT NULL,
  notes TEXT,
  attachment TEXT,
  requested_by UUID NOT NULL REFERENCES auth.users(id),
  approved_by UUID REFERENCES auth.users(id),
  received_confirmed_by UUID REFERENCES auth.users(id),
  received_confirmed_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Completed', 'Rejected', 'Reversed')),
  CHECK (from_account_id <> to_account_id)
);

-- 10. Expense Categories, Expenses & Income
CREATE TABLE IF NOT EXISTS public.expense_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name_en TEXT UNIQUE NOT NULL,
  name_ar TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS public.expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_number TEXT UNIQUE NOT NULL,
  category_name TEXT NOT NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  paid_from_account TEXT NOT NULL CHECK (paid_from_account IN ('OWNER_CASH', 'STAFF_CASH', 'BANK')),
  staff_id UUID REFERENCES public.staff(id),
  bank_account_id UUID REFERENCES public.bank_accounts(id),
  paid_to TEXT NOT NULL,
  expense_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reason TEXT NOT NULL,
  receipt_ref TEXT,
  approval_status TEXT NOT NULL DEFAULT 'Pending' CHECK (approval_status IN ('Pending', 'Approved', 'Rejected', 'Reversed')),
  created_by UUID NOT NULL REFERENCES auth.users(id),
  approved_by UUID REFERENCES auth.users(id)
);

CREATE INDEX IF NOT EXISTS idx_expenses_staff ON public.expenses(staff_id);

CREATE TABLE IF NOT EXISTS public.cash_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_number TEXT UNIQUE NOT NULL,
  cash_account_id UUID NOT NULL REFERENCES public.cash_accounts(id),
  staff_id UUID REFERENCES public.staff(id),
  transaction_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  transaction_type TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('IN', 'OUT')),
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  balance_after NUMERIC(14,2) NOT NULL,
  reason TEXT NOT NULL,
  related_invoice_id UUID REFERENCES public.invoices(id),
  related_transfer_id UUID REFERENCES public.cash_transfers(id),
  related_expense_id UUID REFERENCES public.expenses(id),
  created_by UUID NOT NULL REFERENCES auth.users(id),
  approved_by UUID REFERENCES auth.users(id),
  receipt_attachment TEXT,
  status TEXT NOT NULL DEFAULT 'Posted' CHECK (status IN ('Posted', 'Reversed'))
);

CREATE INDEX IF NOT EXISTS idx_cash_tx_account ON public.cash_transactions(cash_account_id);
CREATE INDEX IF NOT EXISTS idx_cash_tx_staff ON public.cash_transactions(staff_id);

CREATE TABLE IF NOT EXISTS public.income (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_number TEXT UNIQUE NOT NULL,
  category_name TEXT NOT NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  received_into TEXT NOT NULL CHECK (received_into IN ('OWNER_CASH', 'STAFF_CASH', 'BANK')),
  staff_id UUID REFERENCES public.staff(id),
  bank_account_id UUID REFERENCES public.bank_accounts(id),
  income_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  description TEXT NOT NULL,
  related_invoice_id UUID REFERENCES public.invoices(id),
  created_by UUID NOT NULL REFERENCES auth.users(id),
  status TEXT NOT NULL DEFAULT 'Posted' CHECK (status IN ('Posted', 'Reversed'))
);

-- 11. Commissions
CREATE TABLE IF NOT EXISTS public.commissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID NOT NULL REFERENCES public.staff(id),
  invoice_id UUID NOT NULL REFERENCES public.invoices(id),
  invoice_number TEXT NOT NULL DEFAULT '',
  amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  commission_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status TEXT NOT NULL DEFAULT 'Accrued' CHECK (status IN ('Accrued', 'Paid', 'Reversed'))
);

-- 12. Applications, History & Documents
CREATE TABLE IF NOT EXISTS public.applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_number TEXT UNIQUE NOT NULL,
  customer_id UUID NOT NULL REFERENCES public.customers(id),
  customer_name TEXT NOT NULL DEFAULT '',
  applicant_phone TEXT,
  service_id UUID REFERENCES public.services(id),
  service_name TEXT NOT NULL,
  category_label TEXT,
  assigned_staff_id UUID NOT NULL REFERENCES public.staff(id),
  related_invoice_id UUID REFERENCES public.invoices(id),
  related_invoice_number TEXT,
  reference_number TEXT,
  submission_date DATE NOT NULL DEFAULT CURRENT_DATE,
  deadline DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'New Request' CHECK (status IN ('New Request', 'Processing', 'Submitted', 'Confirmed', 'Completed', 'Rejected', 'Cancelled')),
  agreed_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (agreed_amount >= 0),
  paid_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  due_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (due_amount >= 0),
  payment_status TEXT NOT NULL DEFAULT 'Unpaid' CHECK (payment_status IN ('Unpaid', 'Partially Paid', 'Paid')),
  documents TEXT[] NOT NULL DEFAULT '{}',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_applications_staff ON public.applications(assigned_staff_id);

CREATE TABLE IF NOT EXISTS public.application_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES public.applications(id) ON DELETE CASCADE,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  method TEXT NOT NULL CHECK (method IN ('Cash', 'Card', 'Bank Transfer', 'Online Staff Card')),
  paid_by TEXT NOT NULL,
  collected_by TEXT NOT NULL,
  posted_to_ledger BOOLEAN NOT NULL DEFAULT TRUE,
  note TEXT,
  paid_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.application_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES public.applications(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  changed_by UUID NOT NULL REFERENCES auth.users(id),
  changed_by_name TEXT NOT NULL DEFAULT '',
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  note TEXT
);

CREATE TABLE IF NOT EXISTS public.documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type TEXT NOT NULL,
  entity_id UUID NOT NULL,
  file_name TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  uploaded_by UUID NOT NULL REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Immutable Audit Logs & Settings
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id),
  user_name TEXT NOT NULL,
  user_role TEXT NOT NULL,
  action TEXT NOT NULL,
  record_type TEXT NOT NULL,
  record_id TEXT NOT NULL,
  old_values JSONB,
  new_values JSONB,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_ts ON public.audit_logs(timestamp DESC);

CREATE TABLE IF NOT EXISTS public.settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_name_en TEXT NOT NULL DEFAULT 'TYPING CENTER PRO',
  company_name_ar TEXT NOT NULL DEFAULT 'مركز الطباعة المحترف',
  cr_number TEXT NOT NULL DEFAULT '',
  address_en TEXT NOT NULL DEFAULT 'Doha, Qatar',
  address_ar TEXT NOT NULL DEFAULT 'الدوحة، قطر',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  currency CHAR(3) NOT NULL DEFAULT 'QAR',
  invoice_prefix TEXT NOT NULL DEFAULT 'INV-2026-',
  tax_or_vat_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  default_cash_shortage_threshold NUMERIC(14,2) NOT NULL DEFAULT 5000.00,
  require_manager_approval_transfers BOOLEAN NOT NULL DEFAULT TRUE,
  require_owner_approval_expenses_over NUMERIC(14,2) NOT NULL DEFAULT 500.00,
  thermal_header_note TEXT NOT NULL DEFAULT 'Typing Center & PRO Services',
  thermal_footer_note TEXT NOT NULL DEFAULT 'Thank you for your business',
  last_backup_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Ensure column compatibility if 001_schema.sql was partially applied earlier
ALTER TABLE public.roles DROP CONSTRAINT IF EXISTS roles_code_check;
ALTER TABLE public.roles ADD CONSTRAINT roles_code_check CHECK (code IN ('OWNER', 'ADMIN', 'MANAGER', 'CASHIER', 'STAFF'));
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS assigned_permissions TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS customer_name TEXT NOT NULL DEFAULT '';
ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS customer_mobile TEXT NOT NULL DEFAULT '';
ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS customer_qid TEXT;
ALTER TABLE public.cash_transactions ADD COLUMN IF NOT EXISTS related_expense_id UUID REFERENCES public.expenses(id);
ALTER TABLE public.card_settlements ADD COLUMN IF NOT EXISTS online_payment_ids UUID[] NOT NULL DEFAULT '{}';
ALTER TABLE public.online_payments ADD COLUMN IF NOT EXISTS invoice_number TEXT;
ALTER TABLE public.online_payments ADD COLUMN IF NOT EXISTS customer_name TEXT NOT NULL DEFAULT '';
ALTER TABLE public.online_payments ADD COLUMN IF NOT EXISTS card_owner TEXT NOT NULL DEFAULT '';
ALTER TABLE public.online_payments ADD COLUMN IF NOT EXISTS bank_name TEXT NOT NULL DEFAULT '';
ALTER TABLE public.online_payments ADD COLUMN IF NOT EXISTS last_four_digits CHAR(4) NOT NULL DEFAULT '0000';
ALTER TABLE public.commissions ADD COLUMN IF NOT EXISTS invoice_number TEXT NOT NULL DEFAULT '';
ALTER TABLE public.applications ADD COLUMN IF NOT EXISTS customer_name TEXT NOT NULL DEFAULT '';
ALTER TABLE public.applications ADD COLUMN IF NOT EXISTS related_invoice_number TEXT;
ALTER TABLE public.applications ADD COLUMN IF NOT EXISTS documents TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE public.application_status_history ADD COLUMN IF NOT EXISTS changed_by_name TEXT NOT NULL DEFAULT '';
ALTER TABLE public.settings ADD COLUMN IF NOT EXISTS tax_or_vat_enabled BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.settings ADD COLUMN IF NOT EXISTS thermal_header_note TEXT NOT NULL DEFAULT 'Typing Center & PRO Services';
ALTER TABLE public.settings ADD COLUMN IF NOT EXISTS thermal_footer_note TEXT NOT NULL DEFAULT 'Thank you for your business';
ALTER TABLE public.settings ADD COLUMN IF NOT EXISTS last_backup_at TIMESTAMPTZ;
