-- TYPING CENTER PRO - Zero-Email Random Username Staff Login (004_username_login.sql)
-- Creates staff login accounts directly in Supabase Auth (already confirmed, NO email sent,
-- NO email rate limit exceeded, NO domain/MX rejection errors).
-- Run this file once in Supabase Dashboard -> SQL Editor.

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- 1. Username-to-email resolver used on the Login Page when staff enters only a username (e.g. "staff7383")
CREATE OR REPLACE FUNCTION public.resolve_login_email(p_identifier TEXT)
RETURNS TEXT AS $$
DECLARE
  v_clean TEXT := lower(trim(COALESCE(p_identifier, '')));
  v_email TEXT;
BEGIN
  IF v_clean = '' THEN
    RETURN NULL;
  END IF;

  IF position('@' IN v_clean) > 0 THEN
    RETURN v_clean;
  END IF;

  SELECT p.email INTO v_email
    FROM public.profiles p
   WHERE p.is_active = TRUE
     AND (
       lower(p.email) = v_clean || '@1234.com'
       OR (
         position('+' IN split_part(lower(p.email), '@', 1)) > 0
         AND split_part(split_part(lower(p.email), '@', 1), '+', 2) = v_clean
       )
     )
   LIMIT 1;

  RETURN v_email;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.resolve_login_email(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_login_email(TEXT) TO anon, authenticated;

-- 2. Create a new Staff member + Cash Ledger + Confirmed Supabase Auth User (NO EMAIL SENT)
CREATE OR REPLACE FUNCTION public.create_staff_with_login_atomic(
  p_full_name TEXT,
  p_full_name_ar TEXT,
  p_phone TEXT,
  p_username_email TEXT,
  p_password TEXT,
  p_qid_number TEXT,
  p_position TEXT,
  p_position_ar TEXT,
  p_role_code TEXT,
  p_joining_date DATE,
  p_compensation_type TEXT,
  p_basic_salary NUMERIC,
  p_commission_rate NUMERIC,
  p_assigned_permissions TEXT[] DEFAULT '{}'
) RETURNS UUID AS $$
DECLARE
  v_role TEXT := public.current_user_role();
  v_clean_email TEXT := lower(trim(COALESCE(p_username_email, '')));
  v_user_id UUID;
  v_encrypted_password TEXT;
  v_staff_id UUID;
BEGIN
  IF v_role NOT IN ('OWNER', 'ADMIN', 'MANAGER') OR NOT public.has_permission('staff') THEN
    RAISE EXCEPTION 'Only Owner, Admin, or Manager can add staff.';
  END IF;
  IF p_role_code = 'OWNER' AND v_role <> 'OWNER' THEN
    RAISE EXCEPTION 'Only Owner can create another Owner account.';
  END IF;
  IF v_clean_email = '' THEN
    RAISE EXCEPTION 'Login username is required.';
  END IF;
  IF length(COALESCE(p_password, '')) < 6 THEN
    RAISE EXCEPTION 'Password must be at least 6 characters.';
  END IF;
  IF EXISTS (SELECT 1 FROM auth.users WHERE lower(email) = v_clean_email) THEN
    RAISE EXCEPTION 'This login username already exists. Click Random ID to generate another.';
  END IF;

  v_user_id := gen_random_uuid();
  v_encrypted_password := extensions.crypt(p_password, extensions.gen_salt('bf'));

  INSERT INTO auth.users (
    instance_id,
    id,
    aud,
    role,
    email,
    encrypted_password,
    email_confirmed_at,
    raw_app_meta_data,
    raw_user_meta_data,
    is_super_admin,
    created_at,
    updated_at,
    confirmation_token,
    email_change,
    email_change_token_new,
    recovery_token
  ) VALUES (
    '00000000-0000-0000-0000-000000000000',
    v_user_id,
    'authenticated',
    'authenticated',
    v_clean_email,
    v_encrypted_password,
    NOW(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('full_name', trim(p_full_name)),
    FALSE,
    NOW(),
    NOW(),
    '',
    '',
    '',
    ''
  );

  INSERT INTO auth.identities (
    id,
    user_id,
    identity_data,
    provider,
    provider_id,
    last_sign_in_at,
    created_at,
    updated_at
  ) VALUES (
    gen_random_uuid(),
    v_user_id,
    jsonb_build_object(
      'sub', v_user_id::text,
      'email', v_clean_email,
      'email_verified', TRUE,
      'phone_verified', FALSE
    ),
    'email',
    v_user_id::text,
    NOW(),
    NOW(),
    NOW()
  );

  v_staff_id := public.create_staff_with_ledger_atomic(
    v_user_id,
    p_full_name,
    p_full_name_ar,
    p_phone,
    v_clean_email,
    p_qid_number,
    p_position,
    p_position_ar,
    p_role_code,
    p_joining_date,
    p_compensation_type,
    p_basic_salary,
    p_commission_rate,
    TRUE,
    COALESCE(p_assigned_permissions, '{}')
  );

  RETURN v_staff_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions;

REVOKE ALL ON FUNCTION public.create_staff_with_login_atomic(
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, DATE, TEXT, NUMERIC, NUMERIC, TEXT[]
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_staff_with_login_atomic(
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, DATE, TEXT, NUMERIC, NUMERIC, TEXT[]
) TO authenticated;

-- 3. Attach a Confirmed Supabase Auth Login to an existing Staff member (NO EMAIL SENT)
CREATE OR REPLACE FUNCTION public.attach_staff_login_atomic(
  p_staff_id UUID,
  p_username_email TEXT,
  p_password TEXT,
  p_assigned_permissions TEXT[] DEFAULT '{}'
) RETURNS UUID AS $$
DECLARE
  v_role TEXT := public.current_user_role();
  v_clean_email TEXT := lower(trim(COALESCE(p_username_email, '')));
  v_staff RECORD;
  v_user_id UUID;
  v_encrypted_password TEXT;
BEGIN
  IF v_role NOT IN ('OWNER', 'ADMIN', 'MANAGER') OR NOT public.has_permission('staff') THEN
    RAISE EXCEPTION 'Only Owner, Admin, or Manager can enable staff login.';
  END IF;
  SELECT * INTO v_staff FROM public.staff WHERE id = p_staff_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Staff member not found.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE staff_id = p_staff_id) THEN
    RAISE EXCEPTION 'This staff member already has a login account.';
  END IF;
  IF v_clean_email = '' THEN
    RAISE EXCEPTION 'Login username is required.';
  END IF;
  IF length(COALESCE(p_password, '')) < 6 THEN
    RAISE EXCEPTION 'Password must be at least 6 characters.';
  END IF;
  IF EXISTS (SELECT 1 FROM auth.users WHERE lower(email) = v_clean_email) THEN
    RAISE EXCEPTION 'This login username already exists.';
  END IF;

  v_user_id := gen_random_uuid();
  v_encrypted_password := extensions.crypt(p_password, extensions.gen_salt('bf'));

  INSERT INTO auth.users (
    instance_id,
    id,
    aud,
    role,
    email,
    encrypted_password,
    email_confirmed_at,
    raw_app_meta_data,
    raw_user_meta_data,
    is_super_admin,
    created_at,
    updated_at,
    confirmation_token,
    email_change,
    email_change_token_new,
    recovery_token
  ) VALUES (
    '00000000-0000-0000-0000-000000000000',
    v_user_id,
    'authenticated',
    'authenticated',
    v_clean_email,
    v_encrypted_password,
    NOW(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('full_name', v_staff.full_name),
    FALSE,
    NOW(),
    NOW(),
    '',
    '',
    '',
    ''
  );

  INSERT INTO auth.identities (
    id,
    user_id,
    identity_data,
    provider,
    provider_id,
    last_sign_in_at,
    created_at,
    updated_at
  ) VALUES (
    gen_random_uuid(),
    v_user_id,
    jsonb_build_object(
      'sub', v_user_id::text,
      'email', v_clean_email,
      'email_verified', TRUE,
      'phone_verified', FALSE
    ),
    'email',
    v_user_id::text,
    NOW(),
    NOW(),
    NOW()
  );

  UPDATE public.staff
     SET email = v_clean_email,
         has_login_account = TRUE
   WHERE id = p_staff_id;

  INSERT INTO public.profiles (
    id, email, full_name, full_name_ar, role_code, staff_id, assigned_permissions, is_active
  ) VALUES (
    v_user_id,
    v_clean_email,
    v_staff.full_name,
    v_staff.full_name_ar,
    v_staff.role_code,
    p_staff_id,
    COALESCE(p_assigned_permissions, '{}'),
    v_staff.status = 'Active'
  );

  RETURN v_user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions;

REVOKE ALL ON FUNCTION public.attach_staff_login_atomic(UUID, TEXT, TEXT, TEXT[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.attach_staff_login_atomic(UUID, TEXT, TEXT, TEXT[]) TO authenticated;
