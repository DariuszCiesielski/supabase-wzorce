# Wzorce Edge Functions

## Czym są Edge Functions

Edge Functions w Supabase to funkcje Deno uruchamiane na brzegu sieci. Idealne do:
- Obsługi webhooków (zewnętrzne serwisy → Twoja aplikacja)
- Cronów (zadania cykliczne)
- Proxy API (ukrywanie kluczy przed klientem)
- Przetwarzania danych (transformacje, walidacja)

## Struktura projektu

```
supabase/
  functions/
    webhook-handler/
      index.ts        # Punkt wejścia
    cron-job/
      index.ts
    proxy/
      index.ts
  config.toml         # Konfiguracja projektu
```

## Tworzenie i deploy

```bash
# Tworzenie nowej funkcji
supabase functions new webhook-handler

# Lokalne testowanie
supabase functions serve webhook-handler --env-file .env.local

# Deploy
supabase functions deploy webhook-handler

# Deploy z sekretem
supabase secrets set MY_SECRET=value123
```

## Wzorzec 1: Webhook Handler

Obsługa webhooków z weryfikacją podpisu HMAC.

```typescript
// supabase/functions/webhook-handler/index.ts
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'

const WEBHOOK_SECRET = Deno.env.get('WEBHOOK_SECRET')!

serve(async (req: Request) => {
  // Tylko POST
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 })
  }

  // Weryfikacja HMAC
  const signature = req.headers.get('x-webhook-signature')
  const body = await req.text()

  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(WEBHOOK_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(body))
  const expectedSignature = Array.from(new Uint8Array(sig))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('')

  if (signature !== expectedSignature) {
    return new Response('Invalid signature', { status: 401 })
  }

  // Przetwarzanie
  const payload = JSON.parse(body)

  // Zapis do bazy (service role — bypass RLS)
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  )

  const { error } = await supabase
    .from('webhook_events')
    .insert({ payload, source: 'external', processed: false })

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 })
  }

  return new Response(JSON.stringify({ ok: true }), { status: 200 })
})
```

Pełny przykład: [`/edge-functions/webhook-handler.ts`](../edge-functions/webhook-handler.ts)

## Wzorzec 2: Cron Job

Zadania cykliczne (np. czyszczenie starych danych, wysyłka raportów).

Konfiguracja w `config.toml`:
```toml
[functions.cron-job]
schedule = "0 3 * * *"  # Codziennie o 3:00 UTC
```

Pełny przykład: [`/edge-functions/cron-job.ts`](../edge-functions/cron-job.ts)

## Wzorzec 3: API Proxy

Ukrywanie kluczy API przed klientem (np. OpenAI, Stripe).

```typescript
serve(async (req: Request) => {
  // CORS
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST',
        'Access-Control-Allow-Headers': 'authorization, content-type',
      },
    })
  }

  // Weryfikacja użytkownika Supabase
  const authHeader = req.headers.get('authorization')
  if (!authHeader) {
    return new Response('Unauthorized', { status: 401 })
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { authorization: authHeader } } }
  )

  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) {
    return new Response('Unauthorized', { status: 401 })
  }

  // Proxy do zewnętrznego API (klucz ukryty w secrets)
  const { prompt } = await req.json()
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${Deno.env.get('OPENAI_API_KEY')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'gpt-4o-mini',
      messages: [{ role: 'user', content: prompt }],
    }),
  })

  const data = await response.json()
  return new Response(JSON.stringify(data), {
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
    },
  })
})
```

Pełny przykład: [`/edge-functions/proxy.ts`](../edge-functions/proxy.ts)

## Sekrety (Secrets)

```bash
# Ustaw sekret
supabase secrets set OPENAI_API_KEY=sk-...

# Lista sekretów
supabase secrets list

# Usuń sekret
supabase secrets unset OPENAI_API_KEY
```

**Automatycznie dostępne** (nie trzeba ustawiać):
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `SUPABASE_DB_URL`

## Dobre praktyki

1. **CORS** — zawsze obsłuż `OPTIONS` jeśli funkcja jest wywoływana z przeglądarki
2. **Weryfikacja auth** — zawsze sprawdzaj token użytkownika (chyba że webhook)
3. **Timeout** — Edge Functions mają limit 150s (wall clock), planuj z zapasem
4. **Sekrety** — nigdy nie hardcoduj kluczy, używaj `Deno.env.get()`
5. **Logowanie** — `console.log()` trafia do Supabase Dashboard → Edge Functions → Logs

→ **Następny wzorzec**: [Rola admina](05-admin-role.md)
