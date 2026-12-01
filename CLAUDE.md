# CLAUDE.md

Acceptance tests for Build Bruh: Playwright (TypeScript) drives the UI against the live API, UI and a database. Setup, running, variables and CI: see `README.md`.

Layout: the stack (Testcontainers `globalSetup`) is in `support/stack.ts`, settings in `support/env.ts`, the database reset in `support/database.ts`, fixtures in `support/fixtures.ts` and page objects in `support/pages/`. Specs are in `tests/<feature>/`, with `tests/journeys/` for flows across pages.

## Gotchas

- **`npm run test:dev` wipes the database the dev API uses** (by default the local `build_bruh`). Ask before running it. `npm test` uses a throwaway database and is always safe.
- **Run `npm run typecheck` and `npm run lint` after every change.** Playwright doesn't type-check, and the lint catches a missing `await`. CI fails on warnings too.
- **Import `test` and `expect` from `support/fixtures.ts`**, never from `@playwright/test`.
- **Page objects hold locators and actions, never `expect`.** Specs get them as fixtures, never with `new`. A new page object needs an entry in `support/fixtures.ts`.
- **Locate by role, label or text**, `getByTestId()` only where nothing else works. If the UI has no handle, add one in build-bruh-ui (a separate PR), preferably a role or label.
- **Icons are ligature text**, so a card's text includes icon names (`inventory_290Builds`). Match exact child texts, not `toContainText` on the whole card.
- **Never assert on generated IDs or on timestamp formats.** Both differ between the databases.
- **`data/testdata.sql` belongs to this repo** and doesn't follow the API's copy; don't sync it. It must run on MariaDB, MySQL and PostgreSQL (no backticks, `true`/`false`, `INTERVAL '<n>' DAY`). A new API table goes into its delete list in FK-safe order, or the reset fails.
- **`workers: 1` stays:** a reset empties every table, so a second worker would lose its data mid-test.
- **`support/env.ts` uses getters** because `globalSetup` sets the `BB_*` variables after the module has loaded. Don't turn them into constants.
- **Database versions are named in one place**, the `DATABASES` table in `support/stack.ts`.
- **Dependencies are pinned to exact versions.** Upgrade `@playwright/test` and the browsers together (`npm run browsers:install`).
