# CLAUDE.md

Acceptance tests for Build Bruh: Playwright (TypeScript) drives the UI against the live API, UI and a database. Setup, running, variables and CI: see `README.md`.

## Gotchas

- **`npm test` uses throwaway containers** (database, fake GitHub, API, MCP server, UI) and is always safe; it never touches your local stack. It needs internet access to pull the public images and for `bruh` (or `BRUH_BINARY`); no `gh`, no token for `bruh`.
- **Run `npm run typecheck` and `npm run lint` after every change.** Playwright doesn't type-check, and the lint catches a missing `await`. CI fails on warnings too.
- **Import `test` and `expect` from `support/fixtures.ts`**, never from `@playwright/test`.
- **Sign in with the `signIn(login)` fixture** as one of the fixed fake GitHub users in `support/fake-github/users.ts` (`alice`: `acme`, `bob`: `globex`, `carol`: both). It is the one source of the WireMock stubs: a new user is one entry there. The code of the sign-in is the login, so the stubs are stateless and need no reset.
- **The UI's host port is reserved before the API starts** (`support/stack.ts`): the API's `…GITHUB_REDIRECT_URI` must be the browser's (the UI's) address, and the session cookie only matches that origin. Start order stays db, fake GitHub, API, MCP, UI.
- **`bruh` is the released CLI,** from `BRUH_BINARY` or an anonymous download from the public build-bruh-releases (tag `bruh-vX.Y.Z`) into `.bruh/bruh-vX.Y.Z/`, checked against `SHA256SUMS`. `BRUH_VERSION` `latest` is the highest published `bruh-vX.Y.Z` by semver from the releases API (not `releases/latest`: shared by all products); an unpublished version fails, use `BRUH_BINARY`; run it with the `bruh(args, {token})` fixture, never from a spec directly. Its asset names come from build-bruh-cli's release workflow.
- **Call the MCP server only through the `mcp(tool, args, {token})` fixture** (`support/mcp.ts`, the SDK's client, a fresh one per call), never with a client built in a spec; a revoked token is a tool error (`isError`), a malformed one an HTTP 401.
- **Journeys read a token's secret from `token-secret`, never the clipboard** (`TokensPage.create` does): Copy needs browser permissions and is flaky headless.
- **Locate by role, label or text**, `getByTestId()` only where nothing else works. If the UI has no handle, add one in build-bruh-ui (a separate PR), preferably a role or label.
- **Specs drive the UI through page objects** in `support/pages/`: one class per page, built on a `Page` (like `TokensPage`), with its navigation, locators and actions. Specs hold steps and assertions, no locators. A page's `open()` goes through `Nav` (`support/pages/nav.ts`); page objects expose locators and reads, specs keep the `expect`s. A spec that needs a page without one adds it in the same change.
- **A second user signs in in a browser context of their own:** one context holds one session. `browser.newContext({baseURL})` (a new context doesn't inherit it) and `signIn(login, page)`.
- **Icons are ligature text**, so a card's text includes icon names (`inventory_290Builds`). Match exact child texts, not `toContainText` on the whole card.
- **Never assert on generated IDs or on timestamp formats.**
- **Every test starts with an empty database:** an automatic fixture truncates every table but `flyway_schema_history` (`RESTART IDENTITY CASCADE`, one statement, so foreign keys dictate no order and a new table needs no line). There is no test data; a journey builds its state through the UI, the API or `bruh`.
- **`workers: 1` stays:** the empty start truncates every table, so a second worker would lose its data mid-test.
- **`support/env.ts` uses getters** because `globalSetup` sets the `BB_*` variables after the module has loaded. Don't turn them into constants.
- **The database is PostgreSQL 18 only**, named in one place, `DB_IMAGE` in `support/stack.ts`. There is no `TEST_DB`.
- **Suppress a false positive only in the tool's ignore file** (`.semgrepignore`, `.gitleaksignore`, `.trivyignore`), each entry with a comment that says why. CI's `check.yml` is the shared stages of build-bruh-workflows pinned by commit SHA (no tool version is set here); dev dependencies are scanned too (README, "CI").
- **`build.yml` reads `container-logs/tested.txt`** (written by `support/stack.ts` next to `images.md`) and registers its `tested.*` lines in Build Bruh: keep the keys `tested.api`, `tested.ui`, `tested.mcp`, `tested.bruh`.
- **Dependencies are pinned to exact versions.** Upgrade `@playwright/test` and the browsers together (`npm run browsers:install`).
