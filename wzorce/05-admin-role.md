# Separacja roli admina — wzorzec is_admin()

## Problem

RLS chroni dane użytkowników, ale admin potrzebuje widzieć wszystko. Jak to pogodzić?

**Złe podejście:** wyłączanie RLS dla adminów (service role key w kliencie).
**Dobre podejście:** funkcja SECURITY DEFINER `is_admin()` wywoływana w politykach RLS.

## Implementacja

### Krok 1: Tabela adminów

```sql
CREATE TABLE public.admins (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- RLS na tabeli adminów (tylko admin może widzieć/zarządzać)
ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;

-- Brak polityk = dostęp tylko przez SECURITY DEFINER functions
-- Celowe — nie chcemy, żeby ktoś odpytywał tę tabelę
```

### Krok 2: Funkcja is_admin()

```sql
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
```

**SECURITY DEFINER** oznacza, że funkcja działa z uprawnieniami jej twórcy (superuser/postgres), nie wywołującego. Dzięki temu może czytać tabelę `admins` mimo braku polityk RLS.

**STABLE** informuje PostgreSQL, że funkcja zwraca ten sam wynik dla tych samych argumentów w ramach jednej transakcji — pozwala na cache.

### Krok 3: Użycie w politykach RLS

```sql
-- Admin widzi wszystkie projekty, user tylko swoje
CREATE POLICY "Select projects"
  ON public.projects
  FOR SELECT
  USING (
    public.is_admin()
    OR auth.uid() = user_id
  );

-- Admin może wszystko, user może edytować swoje
CREATE POLICY "Update projects"
  ON public.projects
  FOR UPDATE
  USING (
    public.is_admin()
    OR auth.uid() = user_id
  )
  WITH CHECK (
    public.is_admin()
    OR auth.uid() = user_id
  );

-- Tylko admin może usuwać
CREATE POLICY "Delete projects"
  ON public.projects
  FOR DELETE
  USING (public.is_admin());
```

### Krok 4: Dodawanie admina

```sql
-- Z poziomu SQL Editor (Dashboard) lub migracji
INSERT INTO public.admins (user_id)
VALUES ('uuid-of-admin-user');
```

Albo z Edge Function / server-side (service role):

```typescript
const { error } = await supabaseAdmin
  .from('admins')
  .insert({ user_id: 'uuid-of-admin-user' })
```

## Sprawdzanie roli w aplikacji

### Na serwerze (SSR / API route)

```typescript
import { createClient } from '@/lib/supabase/server'

export async function isCurrentUserAdmin(): Promise<boolean> {
  const supabase = await createClient()
  const { data } = await supabase.rpc('is_admin')
  return data === true
}
```

### W komponencie React (AuthProvider)

```typescript
// W AuthProvider — po zalogowaniu sprawdź rolę
const { data: isAdmin } = await supabase.rpc('is_admin')
setUser({ ...authUser, isAdmin: isAdmin === true })
```

Pełny przykład: [`/examples/auth-provider.tsx`](../examples/auth-provider.tsx)

## Wariant: wiele ról

Jeśli potrzebujesz więcej niż admin/user:

```sql
CREATE TABLE public.user_roles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('superadmin', 'admin', 'editor', 'user')),
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.get_user_role()
RETURNS TEXT
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT role FROM public.user_roles WHERE user_id = auth.uid()),
    'user'
  );
$$;

CREATE OR REPLACE FUNCTION public.has_role(required_role TEXT)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN required_role = 'user' THEN true
    WHEN required_role = 'editor' THEN public.get_user_role() IN ('editor', 'admin', 'superadmin')
    WHEN required_role = 'admin' THEN public.get_user_role() IN ('admin', 'superadmin')
    WHEN required_role = 'superadmin' THEN public.get_user_role() = 'superadmin'
    ELSE false
  END;
$$;
```

Użycie:

```sql
CREATE POLICY "Editors and above can update"
  ON public.content
  FOR UPDATE
  USING (public.has_role('editor'));
```

## Bezpieczeństwo

1. **NIGDY** nie polegaj na kliencie do sprawdzania roli admina — zawsze RLS + SECURITY DEFINER
2. **search_path = public** — zapobiega atakom z podmianą schematu
3. **Nie eksponuj tabeli admins** — brak polityk RLS = niedostępna przez API
4. **Audyt** — loguj akcje admina (kto, co, kiedy)

SQL: [`/sql/admin-function.sql`](../sql/admin-function.sql)

→ **Następny wzorzec**: [Biała lista e-mail](06-whitelist-email.md)
