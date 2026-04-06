-- =============================================================
-- Basic RLS Policies
-- Fundamental patterns for Supabase Row Level Security
-- =============================================================

-- Enable RLS (required before adding any policies)
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------
-- Pattern 1: Authenticated users — own data only
-- ---------------------------------------------------------

-- SELECT: user sees only their rows
CREATE POLICY "users_select_own"
  ON public.projects
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- INSERT: user can only insert with their own user_id
CREATE POLICY "users_insert_own"
  ON public.projects
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- UPDATE: user can only update their own rows
CREATE POLICY "users_update_own"
  ON public.projects
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- DELETE: user can only delete their own rows
CREATE POLICY "users_delete_own"
  ON public.projects
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- ---------------------------------------------------------
-- Pattern 2: Public read, authenticated write
-- ---------------------------------------------------------

-- Anyone (including anon) can read published items
CREATE POLICY "public_read_published"
  ON public.blog_posts
  FOR SELECT
  USING (published = true);

-- Only authenticated author can insert
CREATE POLICY "author_insert"
  ON public.blog_posts
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = author_id);

-- Only author can update their posts
CREATE POLICY "author_update"
  ON public.blog_posts
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = author_id)
  WITH CHECK (auth.uid() = author_id);

-- ---------------------------------------------------------
-- Pattern 3: Admin full access + user own data
-- Requires: is_admin() function (see admin-function.sql)
-- ---------------------------------------------------------

CREATE POLICY "admin_or_owner_select"
  ON public.projects
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR auth.uid() = user_id
  );

CREATE POLICY "admin_or_owner_update"
  ON public.projects
  FOR UPDATE
  TO authenticated
  USING (
    public.is_admin()
    OR auth.uid() = user_id
  )
  WITH CHECK (
    public.is_admin()
    OR auth.uid() = user_id
  );

CREATE POLICY "admin_only_delete"
  ON public.projects
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- ---------------------------------------------------------
-- Useful: updated_at trigger (reusable across tables)
-- ---------------------------------------------------------

CREATE OR REPLACE FUNCTION public.update_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Apply to any table:
-- CREATE TRIGGER set_updated_at
--   BEFORE UPDATE ON public.your_table
--   FOR EACH ROW
--   EXECUTE FUNCTION public.update_updated_at();
