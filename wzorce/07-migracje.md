# Migracje — dobre praktyki i pułapki

## Podstawy

Migracje to wersjonowane pliki SQL, które zmieniają schemat bazy danych. Supabase CLI zarządza nimi automatycznie.

```bash
# Utwórz nową migrację
supabase migration new add_projects_table

# Zastosuj migracje (lokalna baza dev)
supabase db reset

# Zastosuj na produkcji
supabase db push

# Lista migracji
supabase migration list
```

## Struktura pliku migracji

```
supabase/
  migrations/
    20260101120000_create_users_profile.sql
    20260102120000_add_projects_table.sql
    20260103120000_add_rls_policies.sql
```

Nazwa: `YYYYMMDDHHMMSS_opis.sql` — opis krótki, po angielsku, snake_case.

## Zasada nr 1: Migracje są niezmienne

**NIGDY nie edytuj migracji, która została zastosowana** (lokalnie lub na produkcji).

Jeśli pomyliłeś się w migracji:
- **Przed zastosowaniem**: edytuj plik
- **Po zastosowaniu lokalnie**: `supabase db reset` (kasuje dane dev)
- **Po zastosowaniu na produkcji**: utwórz NOWĄ migrację naprawiającą

```sql
-- Źle: edycja zastosowanej migracji
-- Dobrze: nowa migracja naprawiająca
-- 20260104120000_fix_projects_table.sql

ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS description TEXT;
```

## Wzorce migracji

### Tworzenie tabeli

```sql
-- 20260101120000_create_projects.sql

CREATE TABLE public.projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived', 'deleted')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indeksy
CREATE INDEX idx_projects_user ON public.projects(user_id);
CREATE INDEX idx_projects_status ON public.projects(status);

-- RLS
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;

-- Polityki
CREATE POLICY "Users can view own projects"
  ON public.projects FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create projects"
  ON public.projects FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own projects"
  ON public.projects FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Trigger updated_at
CREATE OR REPLACE FUNCTION public.update_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON public.projects
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at();
```

### Dodawanie kolumny

```sql
-- 20260102120000_add_projects_priority.sql

ALTER TABLE public.projects
  ADD COLUMN priority INTEGER NOT NULL DEFAULT 0;

COMMENT ON COLUMN public.projects.priority IS 'Priorytet: 0=normalny, 1=wysoki, 2=krytyczny';
```

### Bezpieczna zmiana nazwy kolumny

```sql
-- Krok 1: dodaj nową kolumnę
ALTER TABLE public.projects ADD COLUMN title TEXT;

-- Krok 2: skopiuj dane
UPDATE public.projects SET title = name;

-- Krok 3: ustaw NOT NULL (po skopiowaniu)
ALTER TABLE public.projects ALTER COLUMN title SET NOT NULL;

-- Krok 4: usuń starą kolumnę (DOPIERO po aktualizacji kodu aplikacji!)
-- ALTER TABLE public.projects DROP COLUMN name;
-- ^ To w osobnej migracji, po deployu nowego kodu
```

### Dodawanie enum (jako CHECK constraint)

```sql
-- Lepiej niż CREATE TYPE (łatwiej dodawać wartości)
ALTER TABLE public.projects
  ADD CONSTRAINT projects_status_check
  CHECK (status IN ('draft', 'active', 'archived', 'deleted'));

-- Dodanie nowej wartości: po prostu DROP + recreate constraint
ALTER TABLE public.projects DROP CONSTRAINT projects_status_check;
ALTER TABLE public.projects
  ADD CONSTRAINT projects_status_check
  CHECK (status IN ('draft', 'active', 'archived', 'deleted', 'paused'));
```

## Typowe pułapki

### 1. Blokujące migracje na produkcji

```sql
-- ŹLE: blokuje tabelę na czas dodawania kolumny z DEFAULT
ALTER TABLE public.projects ADD COLUMN large_field JSONB NOT NULL DEFAULT '{}';
-- Na tabeli z milionami wierszy = downtime

-- DOBRZE: w 2 krokach
ALTER TABLE public.projects ADD COLUMN large_field JSONB;
-- (deploy kodu, który obsługuje NULL)
UPDATE public.projects SET large_field = '{}' WHERE large_field IS NULL;
-- (w batch, nie jedno UPDATE na milion wierszy)
ALTER TABLE public.projects ALTER COLUMN large_field SET NOT NULL;
ALTER TABLE public.projects ALTER COLUMN large_field SET DEFAULT '{}';
```

### 2. Usuwanie kolumny używanej przez RLS

```sql
-- ŹLE: usunięcie kolumny, do której odwołuje się polityka RLS = BŁĄD
ALTER TABLE public.projects DROP COLUMN user_id;
-- ERROR: policy "Users can view own" depends on column "user_id"

-- DOBRZE: najpierw usuń/zaktualizuj politykę
DROP POLICY "Users can view own" ON public.projects;
ALTER TABLE public.projects DROP COLUMN user_id;
-- (i utwórz nową politykę z innym warunkiem)
```

### 3. Circular foreign keys

```sql
-- ŹLE: tabela A → B i B → A jednocześnie
-- Rozwiązanie: użyj jednego FK + trigger lub odroczone constrainty

ALTER TABLE public.a ADD CONSTRAINT fk_a_b
  FOREIGN KEY (b_id) REFERENCES public.b(id)
  DEFERRABLE INITIALLY DEFERRED;
```

## Narzędzia pomocnicze

```bash
# Diff między lokalnym a produkcją
supabase db diff

# Generuj migrację z diff
supabase db diff --use-migra -f my_changes

# Dump aktualnego schematu
supabase db dump --schema public > schema.sql
```

## Checklist przed migracją na produkcji

- [ ] Migracja przetestowana lokalnie (`supabase db reset`)
- [ ] Backup bazy (Supabase robi automatycznie, ale sprawdź)
- [ ] Migracja jest odwracalna (wiesz jak cofnąć)
- [ ] Nie blokuje dużych tabel
- [ ] Nie łamie istniejących polityk RLS
- [ ] Nowe kolumny mają sensowne default (lub kod obsługuje NULL)
- [ ] Indeksy dodane tam, gdzie potrzebne

→ **Następny wzorzec**: [Typy TypeScript](08-typescript-typy.md)
