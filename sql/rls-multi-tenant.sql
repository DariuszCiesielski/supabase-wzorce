-- =============================================================
-- Multi-Tenant RLS with Organizations
-- Complete setup for organization-based data isolation
-- =============================================================

-- ---------------------------------------------------------
-- Step 1: Organization tables
-- ---------------------------------------------------------

CREATE TABLE public.organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.organization_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member'
    CHECK (role IN ('owner', 'admin', 'member', 'viewer')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(org_id, user_id)
);

-- Critical indexes for RLS performance
CREATE INDEX idx_org_members_user_id ON public.organization_members(user_id);
CREATE INDEX idx_org_members_org_id ON public.organization_members(org_id);
CREATE INDEX idx_org_members_composite ON public.organization_members(user_id, org_id);

-- ---------------------------------------------------------
-- Step 2: Example data table with org_id
-- ---------------------------------------------------------

CREATE TABLE public.projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'archived', 'deleted')),
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_projects_org_id ON public.projects(org_id);

-- ---------------------------------------------------------
-- Step 3: Helper function (SECURITY DEFINER)
-- Avoids circular RLS when checking membership
-- ---------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_user_org_ids()
RETURNS SETOF UUID
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT org_id
  FROM public.organization_members
  WHERE user_id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.get_user_org_role(target_org_id UUID)
RETURNS TEXT
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT role
  FROM public.organization_members
  WHERE org_id = target_org_id
    AND user_id = auth.uid()
  LIMIT 1;
$$;

-- ---------------------------------------------------------
-- Step 4: Enable RLS
-- ---------------------------------------------------------

ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------
-- Step 5: RLS Policies — Organizations
-- ---------------------------------------------------------

CREATE POLICY "Members can view their organizations"
  ON public.organizations
  FOR SELECT
  TO authenticated
  USING (id IN (SELECT public.get_user_org_ids()));

-- Only authenticated users can create orgs (via function below)
CREATE POLICY "Authenticated users can create organizations"
  ON public.organizations
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- Only owner can update org details
CREATE POLICY "Owner can update organization"
  ON public.organizations
  FOR UPDATE
  TO authenticated
  USING (public.get_user_org_role(id) = 'owner');

-- ---------------------------------------------------------
-- Step 6: RLS Policies — Members
-- ---------------------------------------------------------

CREATE POLICY "Members can view org members"
  ON public.organization_members
  FOR SELECT
  TO authenticated
  USING (org_id IN (SELECT public.get_user_org_ids()));

-- Admin/owner can add members
CREATE POLICY "Admins can add members"
  ON public.organization_members
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.get_user_org_role(org_id) IN ('owner', 'admin')
  );

-- Admin/owner can remove members (but not themselves if owner)
CREATE POLICY "Admins can remove members"
  ON public.organization_members
  FOR DELETE
  TO authenticated
  USING (
    public.get_user_org_role(org_id) IN ('owner', 'admin')
    AND user_id != auth.uid()  -- can't remove yourself
  );

-- ---------------------------------------------------------
-- Step 7: RLS Policies — Projects (data)
-- ---------------------------------------------------------

CREATE POLICY "Org members can view projects"
  ON public.projects
  FOR SELECT
  TO authenticated
  USING (org_id IN (SELECT public.get_user_org_ids()));

CREATE POLICY "Admins can create projects"
  ON public.projects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.get_user_org_role(org_id) IN ('owner', 'admin', 'member')
  );

CREATE POLICY "Admins can update projects"
  ON public.projects
  FOR UPDATE
  TO authenticated
  USING (
    public.get_user_org_role(org_id) IN ('owner', 'admin')
  )
  WITH CHECK (
    public.get_user_org_role(org_id) IN ('owner', 'admin')
  );

CREATE POLICY "Only owner/admin can delete projects"
  ON public.projects
  FOR DELETE
  TO authenticated
  USING (
    public.get_user_org_role(org_id) IN ('owner', 'admin')
  );

-- ---------------------------------------------------------
-- Step 8: Organization creation helper
-- Creates org + adds creator as owner in one transaction
-- ---------------------------------------------------------

CREATE OR REPLACE FUNCTION public.create_organization(
  org_name TEXT,
  org_slug TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_org_id UUID;
BEGIN
  -- Validate slug format
  IF org_slug !~ '^[a-z0-9-]+$' THEN
    RAISE EXCEPTION 'Slug may only contain lowercase letters, numbers, and hyphens';
  END IF;

  -- Create organization
  INSERT INTO public.organizations (name, slug)
  VALUES (org_name, org_slug)
  RETURNING id INTO new_org_id;

  -- Add creator as owner
  INSERT INTO public.organization_members (org_id, user_id, role)
  VALUES (new_org_id, auth.uid(), 'owner');

  RETURN new_org_id;
END;
$$;

-- ---------------------------------------------------------
-- Step 9: Triggers
-- ---------------------------------------------------------

CREATE TRIGGER set_organizations_updated_at
  BEFORE UPDATE ON public.organizations
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at();

CREATE TRIGGER set_projects_updated_at
  BEFORE UPDATE ON public.projects
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at();
