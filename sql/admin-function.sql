-- =============================================================
-- Admin Role Separation
-- is_admin() SECURITY DEFINER pattern
-- =============================================================

-- ---------------------------------------------------------
-- Step 1: Admins table (no RLS policies = hidden from API)
-- ---------------------------------------------------------

CREATE TABLE public.admins (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS but add NO policies
-- This means: no one can access via API, only via SECURITY DEFINER
ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------
-- Step 2: is_admin() function
-- ---------------------------------------------------------

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admins
    WHERE user_id = auth.uid()
  );
$$;

-- ---------------------------------------------------------
-- Step 3: Add your first admin
-- Run this in SQL Editor with the UUID of your admin user
-- ---------------------------------------------------------

-- INSERT INTO public.admins (user_id) VALUES ('your-user-uuid-here');

-- ---------------------------------------------------------
-- Step 4: Usage in RLS policies
-- ---------------------------------------------------------

-- Example: Admin sees all, user sees own
-- CREATE POLICY "admin_or_owner_select"
--   ON public.some_table
--   FOR SELECT
--   TO authenticated
--   USING (
--     public.is_admin()
--     OR auth.uid() = user_id
--   );

-- Example: Admin-only table
-- CREATE POLICY "admin_only"
--   ON public.settings
--   FOR ALL
--   TO authenticated
--   USING (public.is_admin())
--   WITH CHECK (public.is_admin());

-- ---------------------------------------------------------
-- Variant: Multiple roles
-- ---------------------------------------------------------

-- CREATE TABLE public.user_roles (
--   user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
--   role TEXT NOT NULL DEFAULT 'user'
--     CHECK (role IN ('superadmin', 'admin', 'editor', 'user')),
--   created_at TIMESTAMPTZ NOT NULL DEFAULT now()
-- );
--
-- ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
--
-- CREATE OR REPLACE FUNCTION public.get_user_role()
-- RETURNS TEXT
-- LANGUAGE sql
-- SECURITY DEFINER
-- STABLE
-- SET search_path = public
-- AS $$
--   SELECT COALESCE(
--     (SELECT role FROM public.user_roles WHERE user_id = auth.uid()),
--     'user'
--   );
-- $$;
--
-- CREATE OR REPLACE FUNCTION public.has_role(required_role TEXT)
-- RETURNS BOOLEAN
-- LANGUAGE sql
-- SECURITY DEFINER
-- STABLE
-- SET search_path = public
-- AS $$
--   SELECT CASE
--     WHEN required_role = 'user' THEN true
--     WHEN required_role = 'editor' THEN public.get_user_role() IN ('editor', 'admin', 'superadmin')
--     WHEN required_role = 'admin' THEN public.get_user_role() IN ('admin', 'superadmin')
--     WHEN required_role = 'superadmin' THEN public.get_user_role() = 'superadmin'
--     ELSE false
--   END;
-- $$;
