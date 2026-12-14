# TYPING CENTER PRO — Supabase PostgreSQL Setup Guide

Follow these steps once to connect your live Supabase PostgreSQL database and Authentication.

---

## 1. Create a Supabase Project
1. Sign in to [https://supabase.com](https://supabase.com) and create a new project.
2. Open **Project Settings → API** and copy:
   - **Project URL** → `VITE_SUPABASE_URL`
   - **anon / public key** → `VITE_SUPABASE_ANON_KEY`
3. **Security Rule:** Never expose or place your `service_role` secret key inside any `VITE_*` frontend environment variable.

## 2. Configure Environment Variables
Add these two variables in your `.env` file or AI Studio Environment / Secrets settings:

```env
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-public-anon-key
```

Restart the application after saving environment variables.

## 3. Run SQL Migrations (In Exact Order)
Open **Supabase Dashboard → SQL Editor → New Query** and execute these three scripts in order:

1. `supabase/migrations/001_schema.sql` — Creates all 29 normalized PostgreSQL tables, constraints, and indexes.
2. `supabase/migrations/002_rls_and_functions.sql` — Enables Row Level Security (RLS) across all tables, installs immutable ledger delete-protection triggers, and installs atomic PostgreSQL RPC functions (`create_invoice_atomic`, `execute_cash_transfer_atomic`, `bootstrap_first_owner`, etc.).
3. `supabase/migrations/003_seed.sql` — Inserts static reference lookup rows (`roles`, `permissions`, `service_categories`, `expense_categories`, and default company `settings`). Zero fake users, customers, or financial data are seeded.

## 4. Create the Initial OWNER Account
You have two options:

### Option A — Directly inside the App UI (Recommended)
1. In **Supabase Dashboard → Authentication → Users → Add User** (or enable Email Sign-Up temporarily), create your Owner login account (email + password) and mark **Auto Confirm User**.
2. Open **TYPING CENTER PRO** and sign in on the **Admin / Owner / Manager Login** tab using that email and password.
3. Because the database has 0 `OWNER` accounts, the **Initial Owner Workspace Setup** form opens automatically. Enter your Owner name, phone, and company details to claim `OWNER` and initialize the **Owner Main Cash Safe** at `QAR 0.00`.

### Option B — SQL Manual Owner Setup (Fallback)
Replace `<AUTH_USER_UUID>`, email, name, and phone in Supabase SQL Editor:

```sql
WITH new_staff AS (
  INSERT INTO public.staff (
    employee_code, full_name, full_name_ar, phone, email,
    position, position_ar, role_code, joining_date,
    compensation_type, basic_salary, commission_rate, status, has_login_account
  ) VALUES (
    'EMP-001', 'Center Owner', 'مالك المركز', '+974 5000 0000', 'owner@yourcenter.qa',
    'Owner & Managing Director', 'المالك والمدير العام', 'OWNER', CURRENT_DATE,
    'SALARY', 0, 0, 'Active', TRUE
  ) RETURNING id
)
INSERT INTO public.profiles (id, email, full_name, full_name_ar, role_code, staff_id, is_active)
SELECT '<AUTH_USER_UUID>', 'owner@yourcenter.qa', 'Center Owner', 'مالك المركز', 'OWNER', id, TRUE FROM new_staff;

INSERT INTO public.cash_accounts (owner_type, staff_id, account_name, account_name_ar, opening_balance, current_balance)
VALUES ('OWNER_MAIN', NULL, 'Owner Main Cash Safe', 'الخزينة الرئيسية للمالك', 0, 0);
```

## 5. Adding Staff & Managers
Once signed in as `OWNER`, `ADMIN`, or `MANAGER`:
- Go to **Staff Management** to add employees (with Salary, Commission %, or Salary + Commission %) or import staff via Excel.
- Each staff member automatically receives their own isolated `cash_accounts` ledger starting at `QAR 0.00`.
- Note: If **Confirm Email** is enabled under **Supabase Auth → Providers → Email**, newly invited staff must confirm their email or have an admin verify them in Supabase Auth before signing in.
