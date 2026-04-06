# Biała lista e-mail — rejestracja na zaproszenie

## Kiedy używać

- Aplikacja w fazie beta (ograniczona liczba użytkowników)
- Narzędzie wewnętrzne firmy
- SaaS z ręcznym onboardingiem klientów
- Każdy projekt, gdzie nie chcesz otwartej rejestracji

## Implementacja

### Krok 1: Tabela białej listy

```sql
CREATE TABLE public.app_allowed_emails (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  added_by UUID REFERENCES auth.users(id),
  note TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.app_allowed_emails ENABLE ROW LEVEL SECURITY;

-- Tylko admin może zarządzać białą listą
CREATE POLICY "Admin manages whitelist"
  ON public.app_allowed_emails
  FOR ALL
  USING (public.is_admin());
```

### Krok 2: Funkcja walidacji

```sql
CREATE OR REPLACE FUNCTION public.is_email_allowed()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.app_allowed_emails
    WHERE LOWER(email) = LOWER(
      (SELECT email FROM auth.users WHERE id = auth.uid())
    )
  );
$$;
```

### Krok 3: Blokowanie dostępu w RLS

Dodaj warunek do KAŻDEJ tabeli:

```sql
-- Użytkownik musi być na białej liście, żeby widzieć cokolwiek
CREATE POLICY "Only whitelisted users"
  ON public.projects
  FOR SELECT
  USING (
    public.is_email_allowed()
    AND auth.uid() = user_id
  );
```

### Krok 4: Blokowanie na poziomie aplikacji

RLS blokuje dostęp do danych, ale użytkownik nadal może się zarejestrować. Zablokuj dostęp w middleware:

```typescript
// middleware.ts (Next.js)
import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

export async function middleware(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.redirect(new URL('/login', request.url))
  }

  // Sprawdź białą listę
  const { data: isAllowed } = await supabase.rpc('is_email_allowed')

  if (!isAllowed) {
    // Wyloguj i przekieruj
    await supabase.auth.signOut()
    return NextResponse.redirect(new URL('/access-denied', request.url))
  }

  return NextResponse.next()
}
```

## Wariant: automatyczne dodawanie po rejestracji z OAuth

Jeśli używasz OAuth (Google Workspace), możesz automatycznie dodawać użytkowników z określonej domeny:

```sql
-- Trigger: po rejestracji sprawdź domenę
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Automatycznie dodaj użytkowników z domeny firmowej
  IF NEW.email LIKE '%@mojafirma.pl' THEN
    INSERT INTO public.app_allowed_emails (email, note)
    VALUES (NEW.email, 'Auto-approved: company domain')
    ON CONFLICT (email) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();
```

## Zarządzanie białą listą (UI)

```typescript
// Dodawanie do białej listy
const addToWhitelist = async (email: string, note?: string) => {
  const { error } = await supabase
    .from('app_allowed_emails')
    .insert({ email: email.toLowerCase(), note })

  if (error?.code === '23505') {
    throw new Error('Ten e-mail jest już na liście')
  }
  if (error) throw error
}

// Usuwanie z białej listy
const removeFromWhitelist = async (id: string) => {
  const { error } = await supabase
    .from('app_allowed_emails')
    .delete()
    .eq('id', id)

  if (error) throw error
}

// Lista dozwolonych
const { data: allowedEmails } = await supabase
  .from('app_allowed_emails')
  .select('*')
  .order('created_at', { ascending: false })
```

## Dobre praktyki

1. **LOWER()** — porównuj e-maile case-insensitive
2. **Strona "Brak dostępu"** — nie zostawiaj pustego ekranu, wyjaśnij co zrobić
3. **Admin zawsze na liście** — dodaj swój e-mail jako pierwszy
4. **Batch import** — przygotuj endpoint do dodawania wielu e-maili naraz

SQL: [`/sql/whitelist.sql`](../sql/whitelist.sql)

→ **Następny wzorzec**: [Migracje](07-migracje.md)
