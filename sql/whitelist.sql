-- =============================================================
-- Email Whitelist Pattern
-- Invite-only registration for Supabase apps
-- =============================================================

-- ---------------------------------------------------------
-- Step 1: Whitelist table
-- ---------------------------------------------------------

CREATE TABLE public.app_allowed_emails (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  added_by UUID REFERENCES auth.users(id),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Normalize emails to lowercase
CREATE OR REPLACE FUNCTION public.normalize_email()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.email = LOWER(TRIM(NEW.email));
  RETURN NEW;
END;
$$;

CREATE TRIGGER normalize_whitelist_email
  BEFORE INSERT OR UPDATE ON public.app_allowed_emails
  FOR EACH ROW
  EXECUTE FUNCTION public.normalize_email();

-- ---------------------------------------------------------
-- Step 2: RLS — only admins can manage
-- Requires: is_admin() from admin-function.sql
-- ---------------------------------------------------------

ALTER TABLE public.app_allowed_emails ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admin manages whitelist"
  ON public.app_allowed_emails
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ---------------------------------------------------------
-- Step 3: Check function
-- ---------------------------------------------------------

CREATE OR REPLACE FUNCTION public.is_email_allowed()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.app_allowed_emails
    WHERE email = LOWER(
      (SELECT email FROM auth.users WHERE id = auth.uid())
    )
  );
$$;

-- ---------------------------------------------------------
-- Step 4: Use in RLS policies
-- Add to every table that should be restricted
-- ---------------------------------------------------------

-- Example:
-- CREATE POLICY "Only whitelisted users can read"
--   ON public.projects
--   FOR SELECT
--   TO authenticated
--   USING (
--     public.is_email_allowed()
--     AND auth.uid() = user_id
--   );

-- ---------------------------------------------------------
-- Step 5: Auto-approve by domain (optional)
-- Automatically whitelist users from specific email domain
-- ---------------------------------------------------------

-- CREATE OR REPLACE FUNCTION public.auto_whitelist_domain()
-- RETURNS TRIGGER
-- LANGUAGE plpgsql
-- SECURITY DEFINER
-- SET search_path = public
-- AS $$
-- BEGIN
--   IF NEW.email LIKE '%@yourcompany.com' THEN
--     INSERT INTO public.app_allowed_emails (email, note)
--     VALUES (LOWER(NEW.email), 'Auto-approved: company domain')
--     ON CONFLICT (email) DO NOTHING;
--   END IF;
--   RETURN NEW;
-- END;
-- $$;
--
-- CREATE TRIGGER auto_whitelist_on_signup
--   AFTER INSERT ON auth.users
--   FOR EACH ROW
--   EXECUTE FUNCTION public.auto_whitelist_domain();

-- ---------------------------------------------------------
-- Seed: Add initial admin email
-- ---------------------------------------------------------

-- INSERT INTO public.app_allowed_emails (email, note)
-- VALUES ('admin@example.com', 'Initial admin');
