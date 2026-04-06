# Polityki Row Level Security (RLS)

## Czym jest RLS

Row Level Security to mechanizm PostgreSQL, który kontroluje dostęp do wierszy na poziomie bazy danych. Supabase domyślnie eksponuje tabele przez API — **bez RLS każdy z kluczem `anon` ma dostęp do wszystkiego**.

## Włączanie RLS

```sql
-- Włącz RLS na tabeli
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;

-- WAŻNE: bez żadnych polityk = nikt nie ma dostępu (nawet zalogowani)
-- Musisz dodać polityki, żeby cokolwiek działało
```

## 5 typowych wzorców

### Wzorzec 1: Użytkownik widzi tylko swoje dane

Najprostszy i najczęstszy wzorzec. Kolumna `user_id` łączy wiersz z właścicielem.

```sql
-- SELECT: użytkownik widzi tylko swoje wiersze
CREATE POLICY "Users can view own data"
  ON public.projects
  FOR SELECT
  USING (auth.uid() = user_id);

-- INSERT: użytkownik może dodać wiersz tylko ze swoim user_id
CREATE POLICY "Users can insert own data"
  ON public.projects
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- UPDATE: użytkownik może edytować tylko swoje wiersze
CREATE POLICY "Users can update own data"
  ON public.projects
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- DELETE: użytkownik może usunąć tylko swoje wiersze
CREATE POLICY "Users can delete own data"
  ON public.projects
  FOR DELETE
  USING (auth.uid() = user_id);
```

**Kiedy używać:** większość tabel z danymi użytkownika (projekty, ustawienia, notatki).

### Wzorzec 2: Dane publiczne (odczyt dla wszystkich)

Dane widoczne dla każdego, edycja tylko przez właściciela.

```sql
-- Każdy może czytać (w tym niezalogowani z kluczem anon)
CREATE POLICY "Public read access"
  ON public.blog_posts
  FOR SELECT
  USING (published = true);

-- Tylko autor może edytować
CREATE POLICY "Author can update"
  ON public.blog_posts
  FOR UPDATE
  USING (auth.uid() = author_id)
  WITH CHECK (auth.uid() = author_id);
```

**Kiedy używać:** blogi, portfolio, katalogi produktów, strony publiczne.

### Wzorzec 3: Admin widzi wszystko

Admin (z funkcją `is_admin()`) ma dostęp do wszystkich wierszy. Zwykły użytkownik — tylko do swoich.

```sql
-- Admin widzi wszystko, user widzi swoje
CREATE POLICY "Admin full access, user own data"
  ON public.projects
  FOR SELECT
  USING (
    public.is_admin()
    OR auth.uid() = user_id
  );

-- Admin może edytować wszystko
CREATE POLICY "Admin can update all"
  ON public.projects
  FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());
```

Funkcja `is_admin()` — patrz [`05-admin-role.md`](05-admin-role.md) i [`/sql/admin-function.sql`](../sql/admin-function.sql).

**Kiedy używać:** panele administracyjne, dashboardy, systemy z rolami.

### Wzorzec 4: Dostęp na poziomie organizacji (multi-tenant)

Użytkownik widzi dane swojej organizacji. Wymaga tabeli `organization_members`.

```sql
-- Użytkownik widzi dane swojej organizacji
CREATE POLICY "Org members can view org data"
  ON public.projects
  FOR SELECT
  USING (
    org_id IN (
      SELECT om.org_id
      FROM public.organization_members om
      WHERE om.user_id = auth.uid()
    )
  );

-- Użytkownik może dodawać dane do swojej organizacji
CREATE POLICY "Org members can insert"
  ON public.projects
  FOR INSERT
  WITH CHECK (
    org_id IN (
      SELECT om.org_id
      FROM public.organization_members om
      WHERE om.user_id = auth.uid()
    )
  );
```

Pełny wzorzec multi-tenant: [`03-multi-tenant.md`](03-multi-tenant.md) i [`/sql/rls-multi-tenant.sql`](../sql/rls-multi-tenant.sql).

**Kiedy używać:** SaaS z organizacjami, multi-tenant, współdzielone workspace'y.

### Wzorzec 5: Dostęp z granularnymi uprawnieniami

Różne poziomy dostępu (viewer, editor, admin) w ramach organizacji.

```sql
-- Viewer: tylko odczyt
CREATE POLICY "Viewers can read"
  ON public.documents
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.organization_members om
      WHERE om.org_id = documents.org_id
        AND om.user_id = auth.uid()
        AND om.role IN ('viewer', 'editor', 'admin')
    )
  );

-- Editor: odczyt + zapis
CREATE POLICY "Editors can update"
  ON public.documents
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.organization_members om
      WHERE om.org_id = documents.org_id
        AND om.user_id = auth.uid()
        AND om.role IN ('editor', 'admin')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.organization_members om
      WHERE om.org_id = documents.org_id
        AND om.user_id = auth.uid()
        AND om.role IN ('editor', 'admin')
    )
  );

-- Admin: pełny dostęp (w tym usuwanie)
CREATE POLICY "Admins can delete"
  ON public.documents
  FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.organization_members om
      WHERE om.org_id = documents.org_id
        AND om.user_id = auth.uid()
        AND om.role = 'admin'
    )
  );
```

**Kiedy używać:** systemy z zaawansowanymi uprawnieniami, edytory współdzielone, CRM-y.

## Debugowanie RLS

### Sprawdź aktywne polityki

```sql
SELECT
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
FROM pg_policies
WHERE tablename = 'projects';
```

### Testowanie polityki

```sql
-- Ustaw kontekst użytkownika (symulacja)
SET request.jwt.claims = '{"sub": "user-uuid-here"}';

-- Sprawdź co widzi
SELECT * FROM public.projects;
```

### Typowe błędy

| Problem | Przyczyna | Rozwiązanie |
|---------|-----------|-------------|
| Pusta tabela po włączeniu RLS | Brak polityk = brak dostępu | Dodaj polityki SELECT |
| Użytkownik widzi cudze dane | Brak warunku `auth.uid() = user_id` | Sprawdź USING clause |
| INSERT nie działa | Brak polityki INSERT lub złe WITH CHECK | Dodaj politykę INSERT |
| Nieskończona pętla | Polityka odwołuje się do tabeli, która ma politykę odwołującą się do pierwszej | Użyj SECURITY DEFINER function |

## Dobre praktyki

1. **Zawsze włączaj RLS** — nawet jeśli "to tylko prototyp"
2. **Testuj z anonowym kluczem** — nie z service role
3. **USING vs WITH CHECK** — USING filtruje odczyt, WITH CHECK waliduje zapis
4. **Unikaj `FOR ALL`** — twórz osobne polityki per operacja (SELECT, INSERT, UPDATE, DELETE)
5. **Indeksy na kolumnach w RLS** — `user_id`, `org_id` powinny mieć indeks

→ **Następny wzorzec**: [Multi-Tenant](03-multi-tenant.md)
