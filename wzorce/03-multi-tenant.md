# Architektura Multi-Tenant z organizacjami

## Przegląd

Multi-tenant oznacza, że wielu klientów (organizacji) korzysta z tej samej aplikacji, ale widzi tylko swoje dane. Supabase + RLS to idealny stos do tego wzorca.

## Struktura tabel

```sql
-- Tabela organizacji
CREATE TABLE public.organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Tabela członków organizacji
CREATE TABLE public.organization_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member', 'viewer')),
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(org_id, user_id)
);

-- Indeksy (krytyczne dla wydajności RLS)
CREATE INDEX idx_org_members_user ON public.organization_members(user_id);
CREATE INDEX idx_org_members_org ON public.organization_members(org_id);
CREATE INDEX idx_org_members_user_org ON public.organization_members(user_id, org_id);

-- Tabela danych (np. projekty) z org_id
CREATE TABLE public.projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_projects_org ON public.projects(org_id);
```

## Polityki RLS

```sql
-- Włącz RLS
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;

-- Organizacje: członek widzi swoją organizację
CREATE POLICY "Members can view their org"
  ON public.organizations
  FOR SELECT
  USING (
    id IN (
      SELECT org_id FROM public.organization_members
      WHERE user_id = auth.uid()
    )
  );

-- Członkowie: widzisz członków swojej organizacji
CREATE POLICY "Members can view org members"
  ON public.organization_members
  FOR SELECT
  USING (
    org_id IN (
      SELECT org_id FROM public.organization_members
      WHERE user_id = auth.uid()
    )
  );

-- Projekty: członkowie organizacji widzą projekty organizacji
CREATE POLICY "Org members can view projects"
  ON public.projects
  FOR SELECT
  USING (
    org_id IN (
      SELECT org_id FROM public.organization_members
      WHERE user_id = auth.uid()
    )
  );

-- Projekty: admin/owner organizacji może tworzyć
CREATE POLICY "Org admins can create projects"
  ON public.projects
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.organization_members
      WHERE org_id = projects.org_id
        AND user_id = auth.uid()
        AND role IN ('owner', 'admin')
    )
  );
```

Pełny SQL: [`/sql/rls-multi-tenant.sql`](../sql/rls-multi-tenant.sql)

## Funkcja pomocnicza: sprawdzanie roli

```sql
-- Funkcja sprawdzająca rolę użytkownika w organizacji
CREATE OR REPLACE FUNCTION public.get_user_org_role(target_org_id UUID)
RETURNS TEXT
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT role
  FROM public.organization_members
  WHERE org_id = target_org_id
    AND user_id = auth.uid()
  LIMIT 1;
$$;
```

Użycie w politykach:

```sql
CREATE POLICY "Only admins can update"
  ON public.projects
  FOR UPDATE
  USING (
    public.get_user_org_role(org_id) IN ('owner', 'admin')
  );
```

## Przełączanie organizacji (frontend)

Gdy użytkownik należy do wielu organizacji, potrzebujesz mechanizmu przełączania:

```typescript
// Przechowuj aktywną organizację w state/cookie
const [activeOrgId, setActiveOrgId] = useState<string | null>(null)

// Pobierz organizacje użytkownika
const { data: memberships } = await supabase
  .from('organization_members')
  .select('org_id, role, organizations(id, name, slug)')
  .eq('user_id', user.id)

// Filtruj dane po aktywnej organizacji
const { data: projects } = await supabase
  .from('projects')
  .select('*')
  .eq('org_id', activeOrgId)
```

## Onboarding — tworzenie organizacji

```sql
-- Funkcja: utwórz organizację i dodaj twórcę jako ownera
CREATE OR REPLACE FUNCTION public.create_organization(
  org_name TEXT,
  org_slug TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  new_org_id UUID;
BEGIN
  INSERT INTO public.organizations (name, slug)
  VALUES (org_name, org_slug)
  RETURNING id INTO new_org_id;

  INSERT INTO public.organization_members (org_id, user_id, role)
  VALUES (new_org_id, auth.uid(), 'owner');

  RETURN new_org_id;
END;
$$;
```

## Zapraszanie członków

```sql
-- Tabela zaproszeń
CREATE TABLE public.org_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member',
  invited_by UUID REFERENCES auth.users(id),
  accepted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(),
  expires_at TIMESTAMPTZ DEFAULT now() + INTERVAL '7 days'
);

-- Funkcja akceptacji zaproszenia
CREATE OR REPLACE FUNCTION public.accept_invitation(invitation_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  inv RECORD;
BEGIN
  SELECT * INTO inv FROM public.org_invitations
  WHERE id = invitation_id
    AND email = (SELECT email FROM auth.users WHERE id = auth.uid())
    AND accepted_at IS NULL
    AND expires_at > now();

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid or expired invitation';
  END IF;

  INSERT INTO public.organization_members (org_id, user_id, role)
  VALUES (inv.org_id, auth.uid(), inv.role)
  ON CONFLICT (org_id, user_id) DO NOTHING;

  UPDATE public.org_invitations SET accepted_at = now()
  WHERE id = invitation_id;
END;
$$;
```

## Typowe pułapki

1. **Brak indeksów** — zapytania RLS z subquery na `organization_members` będą wolne bez indeksów
2. **Circular RLS** — polityka na `organization_members` odwołuje się do `organization_members` → rekurencja. Rozwiązanie: SECURITY DEFINER function
3. **Usuwanie organizacji** — `ON DELETE CASCADE` na foreign keys, inaczej osierocone dane
4. **Service role** — bypass RLS, używaj ostrożnie (tylko w webhookach/cronach)

→ **Następny wzorzec**: [Edge Functions](04-edge-functions.md)
