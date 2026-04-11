<p align="center">
  <strong>Wzorce Supabase — Auth, RLS, Multi-Tenant</strong><br/>
  Produkcyjne wzorce Supabase po polsku — autentykacja, Row Level Security, multi-tenant, Edge Functions i integracja z TypeScript.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Język-Polski-red" alt="Polski" />
  <img src="https://img.shields.io/badge/Licencja-MIT-green" alt="MIT" />
  <img src="https://img.shields.io/badge/Wzorce-8-blue" alt="8 wzorców" />
  <img src="https://img.shields.io/badge/Przykłady_SQL-5-orange" alt="5 SQL" />
</p>

---

## Dlaczego to ważne

| Fakt | Wartość |
|------|---------|
| Projektów zbudowanych na Supabase | **1 000 000+** |
| Bugów autoryzacji eliminowanych przez RLS | **90%** |
| Alternatywa Firebase | **z pełnym Postgresem** |
| Multi-tenant od dnia 1 | **tak** |

Supabase rośnie błyskawicznie, ale dokumentacja nie pokazuje **produkcyjnych wzorców**. To repozytorium wypełnia tę lukę — 8 przetestowanych wzorców wyciągniętych z 20+ realnych projektów.

---

## Spis treści

### Przewodniki (`/wzorce/`)

| # | Wzorzec | Opis |
|---|---------|------|
| 01 | [Auth — podstawy](wzorce/01-auth-podstawy.md) | Email/hasło, OAuth, magic links |
| 02 | [Polityki RLS](wzorce/02-rls-polityki.md) | 5 typowych wzorców Row Level Security |
| 03 | [Multi-Tenant](wzorce/03-multi-tenant.md) | Izolacja danych wg organizacji |
| 04 | [Edge Functions](wzorce/04-edge-functions.md) | Proxy, webhooki, cron |
| 05 | [Rola admina](wzorce/05-admin-role.md) | `is_admin()` z SECURITY DEFINER |
| 06 | [Biała lista email](wzorce/06-whitelist-email.md) | Rejestracja tylko na zaproszenie |
| 07 | [Migracje](wzorce/07-migracje.md) | Dobre praktyki i pułapki migracji |
| 08 | [Typy TypeScript](wzorce/08-typescript-typy.md) | Auto-generowane typy z Supabase |

### Przykłady SQL (`/sql/`)

- `rls-basic.sql` — Podstawowe polityki RLS
- `rls-multi-tenant.sql` — RLS z zakresem na organizację
- `admin-function.sql` — `is_admin()` z SECURITY DEFINER
- `whitelist.sql` — Tabela białej listy email
- `vault-keys.sql` — Przechowywanie kluczy API z Vault

### Przykłady kodu (`/examples/`)

- `auth-provider.tsx` — Komponent React AuthProvider
- `protected-route.tsx` — Ochrona tras z redirectem
- `use-auth-hook.ts` — Custom hook `useAuth()`
- `supabase-client.ts` — Setup klienta (serwer + przeglądarka)

### Edge Functions (`/edge-functions/`)

- `webhook-handler.ts` — Weryfikacja podpisu HMAC
- `cron-job.ts` — Zadanie cykliczne z obsługą błędów
- `proxy.ts` — Proxy API z CORS i autentykacją

---

## Dla kogo

- ✅ **Programiści** — budujesz aplikacje na Supabase (Next.js, React, Vue) i szukasz sprawdzonych wzorców
- ✅ **Zespoły** — wdrażacie Supabase po raz pierwszy i chcecie uniknąć typowych błędów
- ✅ **Solo developerzy** — potrzebujesz produkcyjnych rozwiązań bez prób i błędów

---

## Kluczowe zasady

1. **RLS najpierw** — nigdy nie polegaj wyłącznie na zabezpieczeniach na poziomie aplikacji
2. **SECURITY DEFINER dla admina** — oddziel logikę admina od RLS
3. **Bezpieczeństwo typów** — auto-generuj typy, nigdy ręczne `any`
4. **Migracje są niezmienne** — nie edytuj zastosowanych migracji, twórz nowe
5. **Edge Functions dla sekretów** — trzymaj klucze API z dala od klienta

---

## Chcesz to wdrożyć?

Wiedza jest darmowa. Wdrożenie wymaga doświadczenia i narzędzi.

👉 **[AI w Biznesie](https://aiwbiznesie.online)** — blog, narzędzia i case studies wdrożeń

👉 **[Umów konsultację](https://aiwbiznesie.online/kontakt/)** — pomogę zaprojektować architekturę Supabase dla Twojego projektu

---

## Licencja

MIT — szczegóły w pliku [LICENSE](LICENSE).

<p align="center"><sub>Zbudowane przez <a href="https://aiwbiznesie.online">AI w Biznesie</a></sub></p>
