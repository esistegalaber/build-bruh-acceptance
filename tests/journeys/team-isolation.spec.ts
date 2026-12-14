import {expect, test} from '../../support/fixtures'
import {BuildsPage} from '../../support/pages/builds'
import {DeploymentsPage} from '../../support/pages/deployments'
import {ProjectsPage} from '../../support/pages/projects'
import {ServersPage} from '../../support/pages/servers'
import {TokensPage} from '../../support/pages/tokens'

const SERVER = 'prod-01'

/** The builds a `bruh` listing prints (project, branch, number and id per line, tab separated) as `project #number`, sorted. */
function printedBuilds(stdout: string): string[] {
  return stdout
    .split('\n')
    .filter(line => line.trim() !== '')
    .map(line => {
      const [project, , number] = line.split('\t')
      return `${project} #${number}`
    })
    .sort()
}

test.describe('Team isolation', () => {
  // TC1 and TC2 are the stages of one journey: the empty start runs per test, so they can't be separate tests
  test('a member of a Team and a token of it see only that Team\'s projects, builds, servers and deployments', async ({browser, baseURL, signIn, bruh}) => {
    // two sign-ins, two tokens, five registrations and two deployments on an emulated API are more than the default 30 seconds
    test.setTimeout(180_000)
    const aliceContext = await browser.newContext({baseURL})
    const bobContext = await browser.newContext({baseURL})
    try {
      const alicePage = await aliceContext.newPage()
      const bobPage = await bobContext.newPage()
      const pagesOf = (page: typeof alicePage) => ({
        tokens: new TokensPage(page),
        projects: new ProjectsPage(page),
        builds: new BuildsPage(page),
        servers: new ServersPage(page),
        deployments: new DeploymentsPage(page),
      })
      const alice = pagesOf(alicePage)
      const bob = pagesOf(bobPage)
      let aliceToken = ''
      let bobToken = ''

      const register = async (token: string, project: string, number: number): Promise<string> => {
        const result = await bruh(['build', 'register', '--project', project, '--branch', 'main', '--build-number', String(number)], {token})
        expect(result.exitCode, `${project} #${number}: ${result.stderr}`).toBe(0)
        const id = result.stdout.trim()
        expect(id).toMatch(/^\d+$/)
        return id
      }
      const deploy = async (token: string, ids: string[]): Promise<void> => {
        const result = await bruh(['deployment', 'record', '--server', SERVER, ...ids.flatMap(id => ['--build-id', id])], {token})
        expect(result.exitCode, result.stderr).toBe(0)
      }

      await test.step('data: alice (acme) and bob (globex) sign in, each in a browser context of their own, and create the token ci', async () => {
        await signIn('alice', alicePage)
        await alice.tokens.open()
        aliceToken = await alice.tokens.create('ci')
        await signIn('bob', bobPage)
        await bob.tokens.open()
        bobToken = await bob.tokens.create('ci')

        expect(aliceToken).not.toBe('')
        expect(bobToken).not.toBe('')
        expect(bobToken).not.toBe(aliceToken)
      })

      await test.step('data: acme has backend #1 and acme-web #1 on main, deployed: backend #1 to prod-01', async () => {
        const backend = await register(aliceToken, 'backend', 1)
        await register(aliceToken, 'acme-web', 1)
        await deploy(aliceToken, [backend])
      })

      await test.step('data: globex has backend #1, backend #2 and globex-web #1 on main, deployed: backend #2 and globex-web #1 to prod-01', async () => {
        await register(bobToken, 'backend', 1)
        const backend = await register(bobToken, 'backend', 2)
        const web = await register(bobToken, 'globex-web', 1)
        await deploy(bobToken, [backend, web])
      })

      await test.step('TC1: alice sees backend and acme-web but not globex-web, 2 builds, only prod-01 and its deployment with backend #1 only', async () => {
        await alice.projects.open()
        await expect(alice.projects.project('backend')).toBeVisible()
        await expect(alice.projects.project('acme-web')).toBeVisible()
        await expect(alice.projects.project('globex-web')).toHaveCount(0)

        await alice.builds.open()
        await expect(alice.builds.count).toHaveText('2 builds')

        await alice.servers.open()
        await expect(alice.servers.count).toHaveText('1 server')
        await expect(alice.servers.server(SERVER)).toBeVisible()

        await alice.deployments.open()
        await expect(alice.deployments.count).toHaveText('1 deployment')
        await alice.deployments.expand(SERVER)
        await expect(alice.deployments.buildsOf(SERVER)).toHaveCount(1)
        await expect(alice.deployments.buildOf(SERVER, 'backend', 1)).toBeVisible()
      })

      await test.step('TC1: bob sees backend and globex-web but not acme-web, 3 builds, only prod-01 and its deployment with backend #2 and globex-web #1', async () => {
        await bob.projects.open()
        await expect(bob.projects.project('backend')).toBeVisible()
        await expect(bob.projects.project('globex-web')).toBeVisible()
        await expect(bob.projects.project('acme-web')).toHaveCount(0)

        await bob.builds.open()
        await expect(bob.builds.count).toHaveText('3 builds')

        await bob.servers.open()
        await expect(bob.servers.count).toHaveText('1 server')
        await expect(bob.servers.server(SERVER)).toBeVisible()

        await bob.deployments.open()
        await expect(bob.deployments.count).toHaveText('1 deployment')
        await bob.deployments.expand(SERVER)
        await expect(bob.deployments.buildsOf(SERVER)).toHaveCount(2)
        await expect(bob.deployments.buildOf(SERVER, 'backend', 2)).toBeVisible()
        await expect(bob.deployments.buildOf(SERVER, 'globex-web', 1)).toBeVisible()
      })

      await test.step('TC2: acme\'s token prints only backend #1 for deployment current, and backend #1 and acme-web #1 for build search', async () => {
        const current = await bruh(['deployment', 'current', '--server', SERVER], {token: aliceToken})
        expect(current.exitCode, current.stderr).toBe(0)
        const search = await bruh(['build', 'search', '--all'], {token: aliceToken})
        expect(search.exitCode, search.stderr).toBe(0)

        expect(printedBuilds(current.stdout)).toEqual(['backend #1'])
        expect(printedBuilds(search.stdout)).toEqual(['acme-web #1', 'backend #1'])
      })

      await test.step('TC2: globex\'s token prints only backend #2 and globex-web #1 for deployment current, and backend #1, #2 and globex-web #1 for build search', async () => {
        const current = await bruh(['deployment', 'current', '--server', SERVER], {token: bobToken})
        expect(current.exitCode, current.stderr).toBe(0)
        const search = await bruh(['build', 'search', '--all'], {token: bobToken})
        expect(search.exitCode, search.stderr).toBe(0)

        expect(printedBuilds(current.stdout)).toEqual(['backend #2', 'globex-web #1'])
        expect(printedBuilds(search.stdout)).toEqual(['backend #1', 'backend #2', 'globex-web #1'])
      })
    } finally {
      await aliceContext.close()
      await bobContext.close()
    }
  })
})
