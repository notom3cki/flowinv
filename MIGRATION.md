# Flowinv – przewodnik: uruchomienie lokalne i przejście na własny hosting

Dokument dla człowieka lub agenta AI, który ma ocenić projekt, rozwijać go dalej
albo przenieść poza Lovable. Projekt powstał w Lovable i jest z nim zsynchronizowany
przez GitHub (gałąź `main`). Zasady pracy w synchronizacji z Lovable są w `AGENTS.md`.

## 1. Co to jest

Aplikacja webowa (PWA) dla firmy spożywczej: lista cen kontraktowych dostawców,
import cenników i faktur (XLSX/PDF) z odczytem przez AI, dopasowanie pozycji faktur
do produktów, konta z dostępem personelu. Frontend i backend: TanStack Start
(React + Vite + Nitro), baza i logowanie: Supabase, styl: Tailwind.
(`README.md` opisuje pierwotny pomysł z FastAPI. To już nieaktualne – backend to
`createServerFn` w TanStack Start.)

## 2. Uruchomienie lokalne

Wymagane: Node.js LTS i Bun (projekt używa `bun.lock`).

```
bun install
bun run dev      # serwer deweloperski
bun run build    # build produkcyjny (.output/)
bun run test     # testy (vitest)
bun run lint
```

Zmienne środowiskowe (plik `.env` w repo zawiera tylko wartości publiczne):

| Zmienna | Gdzie | Rodzaj |
|---|---|---|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID` | przeglądarka | publiczne |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | serwer (SSR) | publiczne |
| `SUPABASE_SERVICE_ROLE_KEY` | serwer | **sekret** – tylko w sekretach hostingu, nigdy w repo |
| `LOVABLE_API_KEY` | serwer | **sekret** – tylko przy AI Gateway Lovable (patrz niżej) |

## 3. Zależności od Lovable i czym je zastąpić

| Element | Gdzie w kodzie | Co robi | Zamiennik przy własnym hostingu |
|---|---|---|---|
| **AI Gateway** | `src/lib/claude.server.ts`, pakiet `@lovable.dev/ai-gateway`, `src/generated/ai-gateway/` | Odczyt cenników i faktur modelem Claude (`anthropic/claude-sonnet-5`) | Oficjalny SDK Anthropic (`@anthropic-ai/sdk`) z własnym `ANTHROPIC_API_KEY`. Zmiana dotyczy w praktyce jednej funkcji `callClaudeTool`; format wiadomości i narzędzi jest już zgodny z API Anthropic. |
| **Logowanie Google/Microsoft** | `src/integrations/lovable/index.ts` (plik generowany), `src/routes/auth.tsx` (`lovable.auth.signInWithOAuth`), pakiet `@lovable.dev/cloud-auth-js` | OAuth przez pośrednika Lovable | Natywne `supabase.auth.signInWithOAuth({ provider })` i własne dane OAuth skonfigurowane w panelu Supabase (Authentication → Providers). Logowanie e-mail/hasło działa już teraz przez Supabase. |
| **Konfiguracja Vite** | `vite.config.ts`, pakiet `@lovable.dev/vite-tanstack-config` | Zestaw wtyczek: TanStack Start, React, Tailwind, Nitro (cel: Cloudflare), alias `@` | Można zostawić (to zwykły pakiet npm) albo rozpisać ręcznie. Cel Nitro zmienia się zmienną `NITRO_PRESET` lub opcją w konfiguracji (np. `node-server`). |
| **Backend** | `src/lib/*.functions.ts`, `src/integrations/supabase/auth-middleware.ts` | `createServerFn` – wymaga środowiska serwerowego (Worker/Node). Nie nadaje się na hosting czysto statyczny (np. GitHub Pages). | Cloudflare Workers (build generuje `wrangler.json`) albo Node (`node-server`). |
| **Publikacja i sekrety** | panel Lovable | Przycisk Publish, Secrets | Własny CI/CD i sekrety hostingu. |
| **Synchronizacja z Lovable** | `AGENTS.md` (blok `LOVABLE`) | Commity na `main` pojawiają się w edytorze Lovable | Po odłączeniu projektu blok można usunąć. Do tego czasu: nie przepisywać historii (`force push`, `rebase`, `squash`). |

Pliki z nagłówkiem „auto-generated” (`src/integrations/**`, `src/generated/**`,
`src/routeTree.gen.ts`) generuje Lovable lub narzędzia. Nie edytować ich ręcznie, dopóki
projekt jest z Lovable połączony.

## 4. Baza danych (Supabase / Postgres)

- Migracje: `drizzle/migrations/0000…0009_*.sql`, schemat: `drizzle/schema.ts`.
- Tabele: `suppliers`, `products`, `supplier_products`, `contract_prices`,
  `price_imports`, `invoices`, `invoice_lines`, `product_link_decisions`,
  `user_roles`, `account_data_access`.
- Role: `admin`, `manager`, `staff` (funkcja `has_role`). Dostęp do danych jest
  izolowany per konto przez **RLS** i triggery sprawdzające własność (`created_by`).
- Storage: buckety `price-lists` i `invoices` z politykami opartymi o konto.
- Przy własnym Supabase: utworzyć projekt, zastosować migracje po kolei (SQL Editor lub
  `supabase db push`), utworzyć oba buckety, ustawić zmienne z sekcji 2, skonfigurować
  providery logowania i adresy przekierowań.

Przed upublicznieniem aplikacji sprawdzić, że **RLS jest włączony na wszystkich
tabelach** – klucz `publishable` jest jawny w repozytorium, więc ochrona danych opiera się
wyłącznie na RLS.

## 5. Plan przejścia na własny hosting

1. Założyć własny projekt Supabase, zastosować migracje, utworzyć buckety (sekcja 4).
2. Wymienić AI Gateway na SDK Anthropic (`callClaudeTool`) i dodać `ANTHROPIC_API_KEY`.
3. Wymienić logowanie OAuth Lovable na `supabase.auth.signInWithOAuth`.
4. Wybrać hosting z obsługą serwera:
   - **Cloudflare Workers** (domyślny cel buildu): `wrangler login`, sekrety przez
     `wrangler secret put`, `bun run build`, `npx nitro deploy --prebuilt`;
   - albo Node (`node-server`) na VPS/Docker.
5. Ustawić zmienne i sekrety z sekcji 2 w hostingu.
6. Przetestować: logowanie, import cennika i faktury (AI), panel personelu, upload plików.
7. Odłączyć projekt od Lovable (usunąć blok `LOVABLE` z `AGENTS.md`) dopiero po
   pomyślnych testach.

## 6. Znane ograniczenia

- Brak hostingu czysto statycznego: funkcje serwerowe (odczyt AI, zarządzanie personelem
  z kluczem `service_role`) wymagają środowiska serwerowego.
- `README.md` jest nieaktualny (opisuje FastAPI).
- Reguły dopasowania i przeliczania jednostek są w czystych modułach `src/lib`
  (`units.ts`, `matching.ts`, `linking.ts`) z testami. AI tylko odczytuje wartości
  z dokumentów. Zachować ten podział przy zmianie modelu.
