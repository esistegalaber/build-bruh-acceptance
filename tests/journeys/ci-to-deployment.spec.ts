import {writeFileSync} from 'node:fs'
import {expect, test} from '../../support/fixtures'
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
    const buildsCount = page.getByRole('heading', {name: /^\d+ builds?$/})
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
      await page.getByRole('link', {name: 'Builds', exact: true}).click()
      await page.waitForURL(/\/builds$/)
      // the API stores builds asynchronously, so look again until all of them show
      await expect(async () => {
        await page.reload()
        await expect(buildsCount).toHaveText('3 builds', {timeout: 2_000})
      }).toPass()
    })

    await test.step('TC2: she opens a new build set and names it staging', async () => {
      await page.getByRole('link', {name: 'Build Sets', exact: true}).click()
      await page.waitForURL(/\/build-sets$/)
      await page.getByTestId('build-set-add').click()
      await page.waitForURL(/\/edit-build-set\/new$/)
      await page.getByTestId('build-set-name-input').fill('staging')
    })

    await test.step('TC2: she includes backend and frontend on main, latest, and the resolved panel shows backend #2 and frontend #1', async () => {
      for (const project of ['backend', 'frontend']) {
        const row = page.getByTestId(`build-template-${project}`)
        await row.getByTestId('project-toggle').check()
        await row.getByTestId('template-branch-select').selectOption('main')
        await expect(row.getByTestId('template-build-number')).toHaveValue('')
      }

      await expect(page.getByTestId('resolved-backend')).toContainText('#2')
      await expect(page.getByTestId('resolved-frontend')).toContainText('#1')
    })

    await test.step('TC2: after saving, staging is listed under Build sets', async () => {
      await page.getByTestId('build-set-save').click()
      await page.getByRole('link', {name: 'Build Sets', exact: true}).click()
      await page.waitForURL(/\/build-sets$/)

      await expect(page.getByTestId('build-set-name-staging')).toBeVisible()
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
      await page.getByRole('link', {name: 'Deployments', exact: true}).click()
      await page.waitForURL(/\/deployments$/)
      // the API may store the deployment asynchronously, so look again until it shows
      await expect(async () => {
        await page.reload()
        await expect(page.getByRole('heading', {name: /^\d+ deployments?$/})).toHaveText('1 deployment', {timeout: 2_000})
      }).toPass()
    })

    await test.step('TC3: its row expanded shows staging-01 with backend #2 and frontend #1, not backend #1', async () => {
      const row = page.getByTestId('row-of-deployment').filter({has: page.getByTestId(`deployment-${deploymentId}`)})
      await row.getByTestId(`deployment-${deploymentId}`).check()

      await expect(row).toContainText('staging-01')
      const builds = row.getByTestId('build-row')
      await expect(builds).toHaveCount(2)
      await expect(builds.filter({hasText: 'backend'})).toContainText('#2')
      await expect(builds.filter({hasText: 'frontend'})).toContainText('#1')
      await expect(builds.filter({hasText: /backend[\s\S]*#1\b/})).toHaveCount(0)
    })
  })
})
