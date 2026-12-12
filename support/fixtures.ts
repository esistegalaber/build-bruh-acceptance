// Specs import `test` and `expect` from here, not from @playwright/test. Page objects and shared
// helpers are fixtures, so a spec asks for what it needs: `async ({homePage}) => ...`.
import {type APIRequestContext, test as base, expect} from '@playwright/test'
import {connectToDatabase, type DatabaseConnection, emptyDatabase, resetDatabase} from './database'
import {env} from './env'
import {BuildSetsPage} from './pages/build-sets.page'
import {BuildsPage} from './pages/builds.page'
import {Alert} from './pages/components/alert'
import {SideNav} from './pages/components/side-nav'
import {DeploymentsPage} from './pages/deployments.page'
import {EditBuildSetPage} from './pages/edit-build-set.page'
import {HomePage} from './pages/home.page'
import {ProjectsPage} from './pages/projects.page'
import {ServersPage} from './pages/servers.page'

/** What a `bruh` run printed. */
export type BruhResult = {exitCode: number; stdout: string; stderr: string}

type TestFixtures = {
  /** Automatic: every test starts from data/testdata.sql. */
  resetDatabase: void
  /** Automatic: every test starts with every table but flyway_schema_history empty. */
  emptyStart: void
  /** STUB: signs in through the UI's GitHub button as the fake GitHub's user `login`, and waits for /home. */
  signIn: (login: string) => Promise<void>
  /** STUB: runs the released `bruh` against the API with the Team token `token`. */
  bruh: (args: string[], options: {token: string}) => Promise<BruhResult>
  /** Calls the API directly, for example to create data a test needs or to check a result. */
  api: APIRequestContext
  homePage: HomePage
  projectsPage: ProjectsPage
  buildsPage: BuildsPage
  buildSetsPage: BuildSetsPage
  editBuildSetPage: EditBuildSetPage
  deploymentsPage: DeploymentsPage
  serversPage: ServersPage
  /** The alert panel above every page */
  alert: Alert
  /** The navigation "Main" in the side bar */
  sideNav: SideNav
}

type WorkerFixtures = {
  /** One connection to the API's database per worker, for the resets. */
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

  resetDatabase: [
    async ({database}, use) => {
      await resetDatabase(database)
      await use()
    },
    {auto: true},
  ],

  emptyStart: [
    async ({database}, use) => {
      await emptyDatabase(database)
      await use()
    },
    {auto: true},
  ],

  // eslint-disable-next-line no-empty-pattern
  signIn: async ({}, use) => {
    await use(() => Promise.reject(new Error('not implemented: signIn()')))
  },

  // eslint-disable-next-line no-empty-pattern
  bruh: async ({}, use) => {
    await use(() => Promise.reject(new Error('not implemented: bruh()')))
  },

  api: async ({playwright}, use) => {
    const api = await playwright.request.newContext({baseURL: env.apiUrl})
    await use(api)
    await api.dispose()
  },

  // Page objects, one per page (support/pages/)
  homePage: async ({page}, use) => {
    await use(new HomePage(page))
  },
  projectsPage: async ({page}, use) => {
    await use(new ProjectsPage(page))
  },
  buildsPage: async ({page}, use) => {
    await use(new BuildsPage(page))
  },
  buildSetsPage: async ({page}, use) => {
    await use(new BuildSetsPage(page))
  },
  editBuildSetPage: async ({page}, use) => {
    await use(new EditBuildSetPage(page))
  },
  deploymentsPage: async ({page}, use) => {
    await use(new DeploymentsPage(page))
  },
  serversPage: async ({page}, use) => {
    await use(new ServersPage(page))
  },

  // Shared parts of every page (support/pages/components/)
  alert: async ({page}, use) => {
    await use(new Alert(page))
  },
  sideNav: async ({page}, use) => {
    await use(new SideNav(page))
  },
})

export {expect}
