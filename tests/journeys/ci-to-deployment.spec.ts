import {writeFileSync} from 'node:fs'
import {expect, test} from '../../support/fixtures'
import {BuildSetEditorPage} from '../../support/pages/build-set-editor'
import {BuildSetsPage} from '../../support/pages/build-sets'
import {BuildsPage} from '../../support/pages/builds'
import {DeploymentsPage} from '../../support/pages/deployments'
import {TokensPage} from '../../support/pages/tokens'

const BUILDS = [
  {project: 'backend', number: '1'},
  {project: 'backend', number: '2'},
  {project: 'frontend', number: '1'},
]

test.describe('CI to deployment', () => {
  // TC1, TC2 and TC3 are the stages of one journey: the empty start runs per test, so they can't be separate tests
  test('builds registered through bruh are put in a build set and deployed to a server through bruh', async ({page, signIn, bruh}, testInfo) => {
    // three registrations, the editor and the deployment on an emulated API are more than the default 30 seconds
    test.setTimeout(120_000)
    const tokens = new TokensPage(page)
    const builds = new BuildsPage(page)
    const buildSets = new BuildSetsPage(page)
    const editor = new BuildSetEditorPage(page)
    const deployments = new DeploymentsPage(page)
    let secret = ''
    let deploymentId = ''

    await test.step('TC1: alice signs in and creates the token ci', async () => {
      await signIn('alice')
      await tokens.open()
      secret = await tokens.create('ci')

      expect(secret).not.toBe('')
    })

    await test.step('TC1: bruh build register of backend #1, backend #2 and frontend #1 on main exits 0 for each', async () => {
      for (const {project, number} of BUILDS) {
        const result = await bruh(['build', 'register', '--project', project, '--branch', 'main', '--build-number', number], {token: secret})

        expect(result.exitCode, `${project} #${number}: ${result.stderr}`).toBe(0)
      }
    })

    await test.step('TC1: the Builds page shows 3 builds', async () => {
      await builds.open()

      await expect(builds.count).toHaveText('3 builds')
    })

    await test.step('TC2: she opens a new build set and names it staging', async () => {
      await buildSets.open()
      await buildSets.add()
      await editor.setName('staging')
    })

    await test.step('TC2: she includes backend and frontend on main, latest, and the resolved panel shows backend #2 and frontend #1', async () => {
      for (const project of ['backend', 'frontend']) {
        await editor.include(project, 'main')
        await expect(editor.buildNumber(project)).toHaveValue('')
      }

      await expect(editor.resolved('backend')).toContainText('#2')
      await expect(editor.resolved('frontend')).toContainText('#1')
    })

    await test.step('TC2: after saving, staging is listed under Build sets', async () => {
      await editor.save()
      await buildSets.open()

      await expect(buildSets.buildSet('staging')).toBeVisible()
    })

    await test.step('TC3: bruh build-set resolve of staging goes to a file and bruh deployment record exits 0 and prints an id', async () => {
      const resolved = await bruh(['build-set', 'resolve', '--name', 'staging', '-o', 'json'], {token: secret})
      expect(resolved.exitCode, resolved.stderr).toBe(0)
      const file = testInfo.outputPath('staging-builds.json')
      writeFileSync(file, resolved.stdout)

      const recorded = await bruh(['deployment', 'record', '--server', 'staging-01', '--builds-from', file], {token: secret})

      expect(recorded.exitCode, recorded.stderr).toBe(0)
      deploymentId = recorded.stdout.trim()
      expect(deploymentId).toMatch(/^\d+$/)
    })

    await test.step('TC3: the Deployments page shows 1 deployment', async () => {
      await deployments.open()

      await expect(deployments.count).toHaveText('1 deployment')
    })

    await test.step('TC3: its row expanded shows staging-01 with backend #2 and frontend #1, not backend #1', async () => {
      await deployments.expandRow(deploymentId)

      await expect(deployments.row(deploymentId)).toContainText('staging-01')
      await expect(deployments.rowBuilds(deploymentId)).toHaveCount(2)
      await expect(deployments.rowBuildsOf(deploymentId, 'backend')).toContainText('#2')
      await expect(deployments.rowBuildsOf(deploymentId, 'frontend')).toContainText('#1')
      await expect(deployments.rowBuild(deploymentId, 'backend', 1)).toHaveCount(0)
    })
  })
})
