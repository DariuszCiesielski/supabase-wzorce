[🇬🇧 English](README.md) | [🇵🇱 Polski](README.pl.md)

# Supabase Patterns

Production-tested **Supabase patterns** — Auth, Row Level Security, multi-tenant architectures, Edge Functions, and TypeScript integration. Extracted from 20+ real-world projects.

## What's Inside

### Guides (`/wzorce/`)

| # | Pattern | Description |
|---|---------|-------------|
| 01 | [Auth Basics](wzorce/01-auth-podstawy.md) | Email/password, OAuth, magic links setup |
| 02 | [RLS Policies](wzorce/02-rls-polityki.md) | 5 common Row Level Security patterns |
| 03 | [Multi-Tenant](wzorce/03-multi-tenant.md) | Organization-based data isolation |
| 04 | [Edge Functions](wzorce/04-edge-functions.md) | Proxy, webhook handlers, cron patterns |
| 05 | [Admin Role](wzorce/05-admin-role.md) | `is_admin()` SECURITY DEFINER separation |
| 06 | [Email Whitelist](wzorce/06-whitelist-email.md) | Invite-only registration pattern |
| 07 | [Migrations](wzorce/07-migracje.md) | Migration best practices and pitfalls |
| 08 | [TypeScript Types](wzorce/08-typescript-typy.md) | Auto-generated types workflow |

### SQL Examples (`/sql/`)

Ready-to-use SQL snippets — copy, adapt, apply:

- `rls-basic.sql` — Fundamental RLS policies
- `rls-multi-tenant.sql` — Organization-scoped RLS
- `admin-function.sql` — `is_admin()` with SECURITY DEFINER
- `whitelist.sql` — Email whitelist table
- `vault-keys.sql` — API key storage with Vault

### Code Examples (`/examples/`)

TypeScript/React code for common Supabase integrations:

- `auth-provider.tsx` — React AuthProvider component
- `protected-route.tsx` — Route protection with redirect
- `use-auth-hook.ts` — Custom `useAuth()` hook
- `supabase-client.ts` — Server + browser client setup

### Edge Functions (`/edge-functions/`)

Deno-based Edge Function patterns:

- `webhook-handler.ts` — HMAC signature verification
- `cron-job.ts` — Scheduled task with error handling
- `proxy.ts` — API proxy with CORS and auth

## Who Is This For

- **Developers** building apps with Supabase (Next.js, React, Vue, etc.)
- **Teams** adopting Supabase for the first time
- **Solo developers** who want production-ready patterns without trial and error

## Key Principles

1. **RLS first** — Never rely on application-level security alone
2. **SECURITY DEFINER for admin** — Separate admin logic from RLS
3. **Type safety** — Auto-generate types, never manual `any`
4. **Migrations are immutable** — Never edit applied migrations, create new ones
5. **Edge Functions for secrets** — Keep API keys out of the client

## Language

All guides and documentation are in **Polish**. Code comments are in English. SQL and TypeScript are universal.

## License

[MIT](LICENSE)
