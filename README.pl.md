[🇬🇧 English](README.md) | [🇵🇱 Polski](README.pl.md)

![Last updated](https://img.shields.io/badge/Last%20updated-April%202026-blue)
![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)
![Contributions welcome](https://img.shields.io/badge/Contributions-welcome-brightgreen.svg)

# Wzorce Supabase

Przetestowane produkcyjnie **wzorce Supabase** — Auth, Row Level Security, architektury multi-tenant, Edge Functions i integracja z TypeScript. Wyciągnięte z ponad 20 projektów produkcyjnych.

## Co znajdziesz

### Przewodniki (`/wzorce/`)

| # | Wzorzec | Opis |
|---|---------|------|
| 01 | [Podstawy Auth](wzorce/01-auth-podstawy.md) | Email/hasło, OAuth, magic links |
| 02 | [Polityki RLS](wzorce/02-rls-polityki.md) | 5 typowych wzorców Row Level Security |
| 03 | [Multi-Tenant](wzorce/03-multi-tenant.md) | Izolacja danych z organizacjami |
| 04 | [Edge Functions](wzorce/04-edge-functions.md) | Proxy, webhook handlery, cron |
| 05 | [Rola admina](wzorce/05-admin-role.md) | `is_admin()` SECURITY DEFINER |
| 06 | [Biała lista e-mail](wzorce/06-whitelist-email.md) | Rejestracja tylko na zaproszenie |
| 07 | [Migracje](wzorce/07-migracje.md) | Dobre praktyki i pułapki migracji |
| 08 | [Typy TypeScript](wzorce/08-typescript-typy.md) | Automatyczne generowanie typów |

### Przykłady SQL (`/sql/`)

Gotowe snippety SQL — skopiuj, dostosuj, zastosuj.

### Przykłady kodu (`/examples/`)

TypeScript/React do typowych integracji z Supabase.

### Edge Functions (`/edge-functions/`)

Wzorce Edge Functions (Deno) do webhooków, cronów i proxy.

## Dla kogo

- **Deweloperzy** budujący aplikacje z Supabase
- **Zespoły** wdrażające Supabase po raz pierwszy
- **Solo deweloperzy** szukający gotowych wzorców produkcyjnych

## Kluczowe zasady

1. **RLS na pierwszym miejscu** — nigdy nie polegaj wyłącznie na bezpieczeństwie aplikacji
2. **SECURITY DEFINER dla admina** — oddziel logikę admina od RLS
3. **Bezpieczeństwo typów** — generuj typy automatycznie, nigdy ręcznie `any`
4. **Migracje są niezmienne** — nigdy nie edytuj zastosowanych migracji
5. **Edge Functions na sekrety** — trzymaj klucze API z dala od klienta

## Powiązane repozytoria

- [agent-orchestration-patterns](https://github.com/DariuszCiesielski/agent-orchestration-patterns/blob/main/README.pl.md) — wzorce orkiestracji, które dobrze łączą się z backendami Supabase
- [ai-workflow-automations](https://github.com/DariuszCiesielski/ai-workflow-automations/blob/main/README.pl.md) — workflow AI, które często potrzebują bezpiecznego storage i warstwy deduplikacji
- [claude-code-kompendium](https://github.com/DariuszCiesielski/claude-code-kompendium/blob/main/README.pl.md) — workflow developerskie i wzorce wdrażania z AI

## Bądź w kontakcie

- **Newsletter**: [AI w Biznesie](https://aiwbiznesie.pl)
- **LinkedIn**: [Dariusz Ciesielski](https://www.linkedin.com/in/dariuszciesielski/)
- **Więcej repozytoriów**: [DariuszCiesielski na GitHub](https://github.com/DariuszCiesielski)

## Licencja

[MIT](LICENSE)
