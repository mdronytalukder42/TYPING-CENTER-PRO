-- TYPING CENTER PRO - Username Login Resolver (004_username_login.sql)
-- Allows staff to sign in with just their plain username/ID (e.g. "staff9560" or "admin")
-- without typing the underlying RFC-valid auth email alias (e.g. "owner+staff9560@gmail.com").

CREATE OR REPLACE FUNCTION public.resolve_login_email(p_identifier TEXT)
RETURNS TEXT AS $$
DECLARE
  v_clean TEXT := lower(trim(COALESCE(p_identifier, '')));
  v_email TEXT;
BEGIN
  IF v_clean = '' THEN
    RETURN NULL;
  END IF;

  -- If an email was passed directly, return it as-is
  IF position('@' IN v_clean) > 0 THEN
    RETURN v_clean;
  END IF;

  -- Exact match against legacy @1234.com accounts or owner+username@domain aliases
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
