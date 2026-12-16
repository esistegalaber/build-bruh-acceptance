// Specs import `test` and `expect` from here, not from @playwright/test. Shared helpers are fixtures, so a spec
// asks for what it needs: `async ({signIn, bruh}) => ...`.
import {test as base, expect, type Page} from '@playwright/test'
import {type CallToolResult} from '@modelcontextprotocol/sdk/types.js'
import {type BruhResult, runBruh} from './bruh'
import {connectToDatabase, type DatabaseConnection, emptyDatabase} from './database'
import {env} from './env'
import {type FakeLogin} from './fake-github/users'
import {callTool} from './mcp'

type TestFixtures = {
  /** Automatic: every test starts with every table but flyway_schema_history empty. */
  emptyStart: void
  /** Signs in through the UI's GitHub button as the fake GitHub's user `login`, and waits for /home. Uses the test's `page` unless `page` is given (a second user in a browser context of their own). */
  signIn: (login: FakeLogin, page?: Page) => Promise<void>
  /** Runs the released `bruh` against the API with the Team token `token`. */
  bruh: (args: string[], options: {token: string}) => Promise<BruhResult>
  /** Calls the MCP server's tool `tool` with the Team token `token` and returns its result (a tool error has `isError: true`). */
  mcp: (tool: string, args: Record<string, unknown>, options: {token: string}) => Promise<CallToolResult>
}

type WorkerFixtures = {
  /** One connection to the API's database per worker, for the empty start and for checks. */
  database: DatabaseConnection
}

export const test = base.extend<TestFixtures, WorkerFixtures>({
  // The UI's URL is only known after globalSetup has started it (support/stack.ts), so not in the config
  // eslint-disable-next-line no-empty-pattern
  baseURL: async ({}, use) => {
    await use(env.baseUrl)
  },

  database: [
    // Playwright reads a fixture's dependencies from its first parameter, which must be destructured
    // eslint-disable-next-line no-empty-pattern
    async ({}, use) => {
      const connection = await connectToDatabase()
      await use(connection)
      await connection.end()
    },
    {scope: 'worker'},
  ],

  emptyStart: [
    async ({database}, use) => {
      await emptyDatabase(database)
      await use()
    },
    {auto: true},
  ],

  signIn: async ({page}, use) => {
    await use(async (login, onPage) => {
      const target = onPage ?? page
      await target.goto('/login')
      await target.getByRole('link', {name: 'GitHub'}).click()
      // The fake GitHub's page lists one link per user (support/fake-github/stubs.ts)
      await target.getByRole('link', {name: login, exact: true}).click()
      await target.waitForURL(/\/home$/)
    })
  },

  // eslint-disable-next-line no-empty-pattern
  bruh: async ({}, use) => {
    await use((args, {token}) => runBruh(env.bruhBinary, args, {url: env.apiUrl, token}))
  },

  // eslint-disable-next-line no-empty-pattern
  mcp: async ({}, use) => {
    await use((tool, args, {token}) => callTool(env.mcpUrl, tool, args, {token}))
  },
})

export {expect}
