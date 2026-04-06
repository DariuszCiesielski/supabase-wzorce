# Podstawy Supabase Auth

## Przegląd

Supabase Auth to gotowy system uwierzytelniania zbudowany na GoTrue. Obsługuje:
- E-mail + hasło
- OAuth (Google, GitHub, Discord, itd.)
- Magic links (logowanie bez hasła)
- OTP (jednorazowe kody)

## Konfiguracja projektu

### 1. Inicjalizacja klienta

```typescript
// lib/supabase.ts
import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

export const supabase = createClient(supabaseUrl, supabaseAnonKey)
```

Pełny przykład z rozdziałem server/client: [`/examples/supabase-client.ts`](../examples/supabase-client.ts)

### 2. Zmienne środowiskowe

```env
NEXT_PUBLIC_SUPABASE_URL=https://xxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_ROLE_KEY=eyJ...  # NIGDY nie eksponuj publicznie!
```

## Rejestracja i logowanie

### E-mail + hasło

```typescript
// Rejestracja
const { data, error } = await supabase.auth.signUp({
  email: 'user@example.com',
  password: 'securepassword123',
})

// Logowanie
const { data, error } = await supabase.auth.signInWithPassword({
  email: 'user@example.com',
  password: 'securepassword123',
})

// Wylogowanie
const { error } = await supabase.auth.signOut()
```

### OAuth (np. Google)

```typescript
const { data, error } = await supabase.auth.signInWithOAuth({
  provider: 'google',
  options: {
    redirectTo: `${window.location.origin}/auth/callback`,
  },
})
```

**Konfiguracja w Supabase Dashboard:**
1. Authentication → Providers → Google
2. Wklej Client ID i Client Secret z Google Cloud Console
3. Ustaw Redirect URL: `https://xxx.supabase.co/auth/v1/callback`

### Magic Link

```typescript
const { data, error } = await supabase.auth.signInWithOtp({
  email: 'user@example.com',
  options: {
    emailRedirectTo: `${window.location.origin}/auth/callback`,
  },
})
```

## Obsługa callback (App Router)

```typescript
// app/auth/callback/route.ts
import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const next = searchParams.get('next') ?? '/'

  if (code) {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      return NextResponse.redirect(`${origin}${next}`)
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth`)
}
```

## Sesja użytkownika

### Pobranie aktualnego użytkownika

```typescript
// Na serwerze (bezpieczne)
const { data: { user } } = await supabase.auth.getUser()

// Na kliencie (z cache, szybsze, ale mniej bezpieczne)
const { data: { session } } = await supabase.auth.getSession()
```

**Ważne:** `getSession()` czyta z localStorage — nie używaj do autoryzacji po stronie serwera. Na serwerze zawsze `getUser()` (waliduje token z Supabase).

### Nasłuchiwanie zmian sesji

```typescript
supabase.auth.onAuthStateChange((event, session) => {
  if (event === 'SIGNED_IN') {
    // Użytkownik się zalogował
  }
  if (event === 'SIGNED_OUT') {
    // Użytkownik się wylogował
  }
  if (event === 'TOKEN_REFRESHED') {
    // Token odświeżony automatycznie
  }
})
```

## Reset hasła

```typescript
// Krok 1: Wyślij link resetujący
const { data, error } = await supabase.auth.resetPasswordForEmail(
  'user@example.com',
  { redirectTo: `${window.location.origin}/reset-password` }
)

// Krok 2: Po kliknięciu linku — ustaw nowe hasło
const { data, error } = await supabase.auth.updateUser({
  password: 'newpassword123',
})
```

## Dobre praktyki

1. **Zawsze waliduj na serwerze** — `getUser()`, nie `getSession()`
2. **Service role key** — tylko na serwerze, nigdy w kliencie
3. **Redirect URLs** — whitelist w Dashboard → Authentication → URL Configuration
4. **RLS włączone** — auth bez RLS to jak zamek bez drzwi
5. **E-mail templates** — dostosuj w Dashboard → Authentication → Email Templates

## Typowe błędy

| Błąd | Przyczyna | Rozwiązanie |
|------|-----------|-------------|
| "Invalid login credentials" | Błędne hasło lub niezweryfikowany e-mail | Sprawdź czy e-mail jest potwierdzony |
| "Email not confirmed" | Użytkownik nie kliknął linku potwierdzającego | Wyłącz potwierdzenie (dev) lub zresenduj |
| OAuth redirect loop | Zły Redirect URL | Dodaj URL do whitelisty w Dashboard |
| "JWT expired" | Token wygasł, brak odświeżenia | Upewnij się, że `onAuthStateChange` nasłuchuje |

→ **Następny wzorzec**: [Polityki RLS](02-rls-polityki.md)
