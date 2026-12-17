# build-bruh-acceptance

Acceptance tests for Build Bruh. [Playwright](https://playwright.dev) drives a real browser against a
live [build-bruh-api](https://github.com/esistegalaber/build-bruh-api) and
[build-bruh-ui](https://github.com/esistegalaber/build-bruh-ui), the way a user would.

## Running

Needs Node (`.nvmrc`) and Docker, and internet access to download `bruh` from the public build-bruh-releases (not
needed with `BRUH_BINARY`). No `gh`, no token for that, no checkouts of the other projects, no JDK.

1. Install: `nvm use`, `npm ci`, then `npm run browsers:install` (once, downloads Chromium).
2. `docker login ghcr.io` (a token with `read:packages`): the images are private. Not needed for images you built yourself.
3. `npm test`

`npm test` starts the published images of the API, the MCP server and the UI (`main` by default), a fake GitHub
([WireMock](https://wiremock.org)) and a throwaway database (PostgreSQL 18) with
[Testcontainers](https://node.testcontainers.org), on their own network, and runs the tests in Chromium. The API
is pointed at the fake GitHub with environment variables only: no real provider is called. It also resolves
`bruh`, the CLI (see below). Before **each** test it empties every table of the database but
`flyway_schema_history`: a test starts with no data at all and creates what it needs. Afterwards the containers
are removed. Your local database and any dev servers you run are not touched. At the start it prints which images
and which `bruh` it tests, with their digests and version; the API's, the MCP server's, the UI's and the fake
GitHub's logs go to `container-logs/`.

The images are amd64 only. On Apple Silicon they run emulated: it works, the API just starts slower.

A hand-started CI run runs the suite once, in the job `Acceptance tests`.

| Script | What it does |
|---|---|
| `npm test` | Runs all tests headless, against the images |
| `npm run test:headed` | The same, with a visible browser |
| `npm run test:ui` | Playwright's UI mode: pick, watch and debug tests |
| `npm run report` | Opens the HTML report of the last run (with traces of failed tests) |
| `npm run typecheck` | `tsc` over config, setup and tests |
| `npm run lint` | ESLint with the Playwright rules |

## Configuration

`support/env.ts` reads these variables.

| Variable | Default | Meaning |
|---|---|---|
| `API_IMAGE` | `ghcr.io/esistegalaber/build-bruh-api:main` | The API image `npm test` runs |
| `UI_IMAGE` | `ghcr.io/esistegalaber/build-bruh-ui:main` | The UI image `npm test` runs |
| `MCP_IMAGE` | `ghcr.io/esistegalaber/build-bruh-mcp:main` | The MCP server image `npm test` runs |
| `BRUH_BINARY` | none | A `bruh` binary to use, e.g. one you built from build-bruh-cli; nothing is downloaded |
| `BRUH_VERSION` | `latest` | Without `BRUH_BINARY`: the build-bruh-releases release of `bruh` to download (`v0.9.0` or `0.9.0`); `latest` is the highest published `bruh-vX.Y.Z` |
| `DB_USER`, `DB_PASSWORD`, `DB_NAME` | `build_bruh` ×3 | The credentials of the throwaway database |

Any image reference works: a release (`:1.2.0`), one commit of `main` (`:sha-abc1234`) or an image you
built yourself (`build-bruh-ui:dev`). Registry references
(`ghcr.io/...`) are pulled on every run, because tags like `main` move; local ones are used as they are.

**`bruh`** is the released CLI, the way a pipeline uses it. `BRUH_BINARY` names a binary; otherwise `npm test`
downloads it anonymously from the public [build-bruh-releases](https://github.com/esistegalaber/build-bruh-releases)
(tag `bruh-vX.Y.Z`) into `.bruh/bruh-vX.Y.Z/` (git-ignored), for your platform, and checks the file against the
release's `SHA256SUMS`. `latest` (the default) is the highest published `bruh-vX.Y.Z` by semver, found with one call
of the releases API (60 per hour anonymous; `BRUH_VERSION=v0.9.0` skips it); other products, drafts and
pre-releases don't count. An unpublished `bruh` can't be downloaded: build it and set `BRUH_BINARY`. The run's
header names its version.

## The fake GitHub

A WireMock container (the image is named once, `GITHUB_IMAGE` in `support/stack.ts`) stands in for GitHub. The API's
`github` registration points at it (`SPRING_SECURITY_OAUTH2_CLIENT_*`, `BUILDBRUH_AUTH_GITHUB_ORGANISATIONS_URI`); the
client id and secret are dummy values. Its **fixed users** live in `support/fake-github/users.ts`, the one source
of the stubs and of the tests:

| Login | Organisations (Teams besides the Solo-Team) |
|---|---|
| `alice` | `acme` |
| `bob` | `globex` |
| `carol` | `acme`, `globex` |

The stubs are stateless: the code of the sign-in is the user's login, and the access token is that code. The
authorize page lists a link per user. Nothing needs resetting between tests. A new user is one entry in `users.ts`.

## Writing tests

- Specs go in `tests/<feature>/` as `*.spec.ts` (`tests/journeys/` for flows across pages and the CLI,
  `tests/smoke/` for the first steps, `tests/stack/` for checks of the system under test itself, e.g. which
  database runs or what the fake GitHub answers).
- Import `test` and `expect` from `support/fixtures.ts`, not from `@playwright/test`. It provides:
  - `signIn(login, page?)`: on the test's `page` or the one given, opens `/login`, clicks the GitHub button, picks the fake user (`'alice'`, `'bob'`, `'carol'`)
    and waits for `/home`.
  - `bruh(args, {token})`: runs the released `bruh` against the API with that Team token and returns `{exitCode, stdout, stderr}`.
  - `database`: a connection to the API's database, for checks.
- Every test starts with an empty database: an automatic fixture empties it before each test. Journeys create
  everything they need (sign in, create a token, a build, ...) and don't clean up afterwards. Fixed names are
  fine. Never assert on IDs the API generates.
- The tests run one at a time (`workers: 1`) until there is a database per worker.
- Find elements the way a user does: `getByRole`, `getByLabel`, `getByText`.
- `support/pages/` holds the page objects the journeys use: one class per page, built on a `Page`, with its navigation, locators and actions (`TokensPage`, `ProjectsPage`, `BuildsPage`, `ServersPage`, `DeploymentsPage`). Specs hold steps and assertions, no locators. `TokensPage.create(name)` returns the secret to pass to `bruh(args, {token})`. A second user signs in in a browser context of their own: `signIn(login, page)` takes that context's page.

## CI

`.github/workflows/build.yml` runs the suite only by hand (`workflow_dispatch`, with an image tag for the API,
one for the UI, `mcp_tag` for the MCP server and a `bruh_version`, `latest` by default): it checks out only
this repo, logs in to ghcr.io and runs `npx playwright test` against the published images. The repo secret
`ACCEPTANCE_TOKEN`, a classic personal access token with `read:packages`, is only the ghcr.io login (the
images are private); `bruh` is downloaded anonymously from the public build-bruh-releases, so `bruh_version` must be a release published there (`publish.sh`). The job
summary names the images with their digests and the version of `bruh`. The HTML report and `container-logs/` are
kept as the `playwright-report` artifact.

The job `register` (the Register build stage of build-bruh-workflows) runs after every `build.yml` run that isn't
cancelled, passed or failed, and registers a build of `build-bruh-acceptance` in Build Bruh prod, numbered like the
run. Its data keys:

| Key | Value |
|---|---|
| `tested.api`, `tested.ui`, `tested.mcp` | the image reference with its digest (`ghcr.io/esistegalaber/build-bruh-api:main@sha256:…`); the input as given (`…:main`) if the stack never started |
| `tested.bruh` | the version of `bruh` that ran; the input as given (`latest`) if the stack never started |
| `result` | `passed` or `failed` |
| the stage's own | `git.sha`, `version`, `run` (the run's page, with the report) |

The resolved values come from `container-logs/tested.txt`, written by `support/stack.ts`. The repo secret
`BRUH_TOKEN` is the Team token `build-bruh-acceptance`. Without it, or with Build Bruh down, `register` is green and
only warns. `check.yml` registers nothing.

`.github/workflows/check.yml` runs on every push to `main` and every pull request (a new push to a PR cancels its
running one). It is built from the shared stages of [build-bruh-workflows](https://github.com/esistegalaber/build-bruh-workflows)
(its README lists each stage and its inputs), pinned to a release by its full commit SHA (`# vX.Y.Z` names the
version); no tool version is set here. Its jobs:

- `Typecheck and lint`: `npm run typecheck` and `npm run lint -- --max-warnings 0`, then the Dependency scan stage.
- `Security`: the Security stage (Semgrep, gitleaks).
- `Workflow lint`: the Workflow lint stage (actionlint, zizmor) on `.github/workflows`; settings, if a rule must be off,
  in `.github/zizmor.yml` with the reason.

`main` requires `Typecheck and lint`. The suite itself stays hand-started (`build.yml`).

### Security checks

| Check | What | Fails the run on |
|---|---|---|
| Semgrep CE | the whole repo (free rules `p/default` and `p/typescript`; `node_modules` is left out by default) | a finding of severity ERROR |
| gitleaks | the commits of the run: a push's `before..after`, a PR's base to head, `origin/main` on a new branch; the checkout on hand-started runs | any secret |
| Trivy `fs` | `package-lock.json`, dev dependencies included (the step sets `TRIVY_INCLUDE_DEV_DEPS`; the reason is in `check.yml`) | a HIGH or CRITICAL finding that has a fix |

A false positive is suppressed only through the tool's ignore file in the repo root (`.semgrepignore`,
`.gitleaksignore`, `.trivyignore`), and every entry carries a comment that says why. The tool versions are set only in build-bruh-workflows (its README, "Tool versions"); run a check locally with the
image and version named there.

Dependabot (`.github/dependabot.yml`) proposes updates for GitHub Actions (weekly, the shared stages included) and npm
(monthly, minor and patch grouped, a major one PR each). Because build-bruh-workflows is private, the `github-actions`
entry reads it through a `git` registry with the Dependabot secret `BUILD_BRUH_WORKFLOWS_TOKEN` (Settings → Secrets
and variables → Dependabot; not an Actions secret): a fine-grained token with Contents read-only on build-bruh-workflows
only. Renewing it and bumping the pin by hand: that README's "Moving to a new version".

## Testing other images

The suite runs against the images of the API, the UI and the MCP server that you name; the default is `main`
for all.

**In CI** (the run shows on the Actions tab, with the report as an artifact):

```bash
gh workflow run build.yml -R esistegalaber/build-bruh-acceptance -f api_tag=sha-abc1234 -f ui_tag=1.2.0 -f mcp_tag=0.9.0 -f bruh_version=v0.9.0
```

Or on GitHub: Actions → "Acceptance tests" → Run workflow, and enter the tags (`mcp_tag` included, and
optionally a published `bruh` release). Leave one at `main` to test a single image against the other
project's `main`.

**Locally:**

```bash
API_IMAGE=ghcr.io/esistegalaber/build-bruh-api:sha-abc1234 UI_IMAGE=ghcr.io/esistegalaber/build-bruh-ui:1.2.0 BRUH_VERSION=v0.9.0 npm test
```

Which states can be tested:

| Tag | Image of | Exists |
|---|---|---|
| `main` | the commit of `main` last published by hand, no longer always the newest | always |
| `sha-<7>` | a commit of `main` published by hand | for the 20 newest; a weekly cleanup deletes older ones |
| `X.Y.Z`, `X.Y`, `latest` | a release `vX.Y.Z` | always |

An unmerged change can only be tested locally, from an image you built yourself and pass by name, e.g.
`UI_IMAGE=build-bruh-ui:dev npm test`.

## Licence

MIT, see `LICENSE`.
