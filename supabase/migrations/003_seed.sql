-- TYPING CENTER PRO - System Reference Seed (003_seed.sql)
-- STRICT RULE: Contains ONLY static system lookup tables (roles, permissions, categories, default settings).
-- ZERO fake users, ZERO fake staff, ZERO fake customers, ZERO fake balances or transactions.

INSERT INTO public.roles (code, name, description) VALUES
  ('OWNER', 'Owner / Super Admin', 'Full system, accounting, staff, and audit access'),
  ('ADMIN', 'Administrator', 'Configurable administrative access based on assigned module permissions'),
  ('MANAGER', 'Operations Manager', 'Daily operations, invoicing, staff performance, permitted approvals'),
  ('CASHIER', 'Front Desk Cashier', 'POS billing, customer management, payment collection'),
  ('STAFF', 'Typing Staff', 'Personal cash ledger, own sales, personal cards, online payments, transfers')
ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description;

INSERT INTO public.permissions (role_code, permission_key) VALUES
  ('OWNER', '*'),
  ('ADMIN', 'dashboard'), ('ADMIN', 'pos'), ('ADMIN', 'sales'), ('ADMIN', 'invoices'),
  ('ADMIN', 'customers'), ('ADMIN', 'staff'), ('ADMIN', 'staffCash'), ('ADMIN', 'staffCards'),
  ('ADMIN', 'onlinePayments'), ('ADMIN', 'cashTransfers'), ('ADMIN', 'income'), ('ADMIN', 'expenses'),
  ('ADMIN', 'services'), ('ADMIN', 'applications'), ('ADMIN', 'banks'), ('ADMIN', 'reports'),
  ('ADMIN', 'performance'),
  ('MANAGER', 'dashboard'), ('MANAGER', 'pos'), ('MANAGER', 'sales'), ('MANAGER', 'invoices'),
  ('MANAGER', 'customers'), ('MANAGER', 'staff'), ('MANAGER', 'staffCash'), ('MANAGER', 'staffCards'),
  ('MANAGER', 'onlinePayments'), ('MANAGER', 'cashTransfers'), ('MANAGER', 'income'), ('MANAGER', 'expenses'),
  ('MANAGER', 'services'), ('MANAGER', 'applications'), ('MANAGER', 'banks'), ('MANAGER', 'reports'),
  ('MANAGER', 'performance'),
  ('CASHIER', 'dashboard'), ('CASHIER', 'pos'), ('CASHIER', 'sales'), ('CASHIER', 'customers'),
  ('CASHIER', 'staffCash'), ('CASHIER', 'onlinePayments'), ('CASHIER', 'cashTransfers'), ('CASHIER', 'expenses'),
  ('CASHIER', 'services'), ('CASHIER', 'applications'),
  ('STAFF', 'dashboard'), ('STAFF', 'pos'), ('STAFF', 'sales'), ('STAFF', 'invoices'),
  ('STAFF', 'customers'), ('STAFF', 'staffCash'), ('STAFF', 'staffCards'), ('STAFF', 'onlinePayments'),
  ('STAFF', 'cashTransfers'), ('STAFF', 'expenses'), ('STAFF', 'services'), ('STAFF', 'applications'),
  ('STAFF', 'reports')
ON CONFLICT (role_code, permission_key) DO NOTHING;

INSERT INTO public.service_categories (code, name_en, name_ar, sort_order) VALUES
  ('GOV', 'Government & Hukoomi', 'الخدمات الحكومية وحكومي', 1),
  ('MOI', 'MOI & Immigration', 'وزارة الداخلية والهجرة', 2),
  ('PASS', 'Passport Services', 'خدمات الجوازات', 3),
  ('PRO', 'Company & PRO', 'تأسيس الشركات والمندوب', 4),
  ('BANK', 'Banking & WPS', 'البنوك وحماية الأجور', 5),
  ('HR', 'HR & Labour', 'الموارد البشرية والعمل', 6),
  ('TYPE', 'Typing & Document', 'الطباعة والمستندات', 7),
  ('DESIGN', 'Design & Business Services', 'التصميم وخدمات الأعمال', 8)
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.expense_categories (name_en, name_ar) VALUES
  ('Office Rent', 'إيجار المكتب'),
  ('Staff Salary', 'رواتب الموظفين'),
  ('Staff Advance', 'سلف الموظفين'),
  ('Internet', 'الإنترنت'),
  ('Electricity', 'الكهرباء'),
  ('Stationery', 'القرطاسية'),
  ('Transportation', 'المواصلات'),
  ('Tea and Food', 'الشاي والضيافة'),
  ('Office Maintenance', 'صيانة المكتب'),
  ('Other Expenses', 'مصروفات أخرى')
ON CONFLICT (name_en) DO NOTHING;

INSERT INTO public.settings (
  company_name_en,
  company_name_ar,
  cr_number,
  address_en,
  address_ar,
  phone,
  email,
  currency,
  invoice_prefix
)
SELECT
  'TYPING CENTER PRO',
  'مركز الطباعة المحترف',
  '',
  'Doha, Qatar',
  'الدوحة، قطر',
  '',
  '',
  'QAR',
  'INV-2026-'
WHERE NOT EXISTS (SELECT 1 FROM public.settings);
