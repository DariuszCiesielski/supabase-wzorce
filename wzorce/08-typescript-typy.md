# Automatyczne generowanie typów TypeScript

## Dlaczego to ważne

Bez typów, Supabase client zwraca `any` — tracisz autocomplete, walidację i bezpieczeństwo typów. Generowanie typów z bazy danych eliminuje ręczne definiowanie interfejsów.

## Generowanie typów

### Z CLI (rekomendowane)

```bash
# Z loklanej bazy dev
supabase gen types typescript --local > src/types/database.ts

# Z produkcji
supabase gen types typescript --project-id YOUR_PROJECT_REF > src/types/database.ts
```

### Z MCP (jeśli używasz Claude Code + Supabase MCP)

Supabase MCP automatycznie generuje typy — wystarczy wywołać narzędzie.

## Struktura wygenerowanego pliku

```typescript
// src/types/database.ts (wygenerowane automatycznie)
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export interface Database {
  public: {
    Tables: {
      projects: {
        Row: {
          id: string
          user_id: string
          name: string
          description: string | null
          status: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          name: string
          description?: string | null
          status?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          name?: string
          description?: string | null
          status?: string
          created_at?: string
          updated_at?: string
        }
      }
      // ... inne tabele
    }
    Functions: {
      is_admin: {
        Args: Record<string, never>
        Returns: boolean
      }
    }
  }
}
```

## Użycie z klientem Supabase

### Typowany klient

```typescript
import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'

export const supabase = createClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)
```

### Typowane zapytania

```typescript
// Automatyczny autocomplete i walidacja
const { data, error } = await supabase
  .from('projects')  // ← autocomplete nazw tabel
  .select('id, name, status')  // ← autocomplete kolumn
  .eq('status', 'active')  // ← autocomplete kolumn + typ wartości

// data: Pick<Database['public']['Tables']['projects']['Row'], 'id' | 'name' | 'status'>[] | null
```

### Typowane inserty

```typescript
// TypeScript sprawdzi wymagane pola
const { error } = await supabase
  .from('projects')
  .insert({
    user_id: user.id,
    name: 'Nowy projekt',
    // description jest opcjonalne (string | null)
    // status ma default — opcjonalne
  })
```

## Aliasy typów (wygoda)

```typescript
// src/types/index.ts

import type { Database } from './database'

// Aliasy dla częstych typów
export type Project = Database['public']['Tables']['projects']['Row']
export type ProjectInsert = Database['public']['Tables']['projects']['Insert']
export type ProjectUpdate = Database['public']['Tables']['projects']['Update']

// W komponentach
import type { Project } from '@/types'

function ProjectCard({ project }: { project: Project }) {
  return <h2>{project.name}</h2>  // ← pełny autocomplete
}
```

## Workflow regeneracji

### Kiedy regenerować

- Po każdej migracji (`supabase db push`)
- Po zmianie schematu w Dashboard
- Przed commitem (jeśli zmienił się schemat)

### Automatyzacja (skrypt npm)

```json
{
  "scripts": {
    "db:types": "supabase gen types typescript --local > src/types/database.ts",
    "db:types:prod": "supabase gen types typescript --project-id $SUPABASE_PROJECT_REF > src/types/database.ts",
    "db:reset": "supabase db reset && npm run db:types",
    "db:push": "supabase db push && npm run db:types:prod"
  }
}
```

### Git hook (opcjonalnie)

```bash
# .husky/pre-commit
npm run db:types
git add src/types/database.ts
```

## Typowe problemy

### Problem: typy się rozjechały z bazą

```
Error: Column 'priority' does not exist
```

**Rozwiązanie:** Zregeneruj typy (`npm run db:types`).

### Problem: nullable typy po LEFT JOIN

```typescript
// Supabase zwraca zagnieżdżone obiekty jako | null
const { data } = await supabase
  .from('projects')
  .select('*, organizations(name)')

// data[0].organizations?.name — może być null (LEFT JOIN)
```

**Rozwiązanie:** Używaj optional chaining (`?.`) lub null guards.

### Problem: RPC (funkcje) bez typów

```typescript
// Jeśli generowanie nie złapało funkcji, dodaj ręcznie
const { data } = await supabase.rpc('is_admin') as { data: boolean | null }

// Lub rozszerz interfejs Database
```

## Dobre praktyki

1. **Nigdy nie edytuj `database.ts` ręcznie** — zostanie nadpisany przy regeneracji
2. **Aliasy w osobnym pliku** — `types/index.ts` importuje z `database.ts`
3. **Unikaj `any`** — jeśli TypeScript narzeka, to zazwyczaj masz bug
4. **Regeneruj po każdej migracji** — dodaj do pipeline CI/CD
5. **Commituj `database.ts`** — dzięki temu inne osoby w zespole mają aktualne typy
