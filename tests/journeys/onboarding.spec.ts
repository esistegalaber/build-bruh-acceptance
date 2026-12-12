import {expect, test} from '../../support/fixtures'
import {TokensPage} from '../../support/pages/tokens'

const REGISTER = ['build', 'register', '--project', 'onboarding', '--branch', 'main']

test.describe('Team onboarding', () => {
  // TC1 and TC2 are the stages of one journey: the empty start runs per test, so they can't be separate tests
  test('a Team token made in the UI registers a build through bruh until it is revoked', async ({page, signIn, bruh}) => {
    const tokens = new TokensPage(page)
    const buildsCount = page.getByRole('heading', {name: /^\d+ builds?$/})
    let secret = ''

    await test.step('TC1: alice signs in and sees acme as her Team', async () => {
      await signIn('alice')

      await page.getByRole('button', {name: 'Account menu'}).click()
      await expect(page.getByRole('button', {name: 'acme', exact: true})).toBeVisible()
    })

    await test.step('TC1: she creates the token ci on the Tokens page', async () => {
      await tokens.open()
      secret = await tokens.create('ci')

      expect(secret).not.toBe('')
    })

    await test.step('TC1: bruh build register with its secret exits 0 and the Builds page shows 1 build', async () => {
      const result = await bruh([...REGISTER, '--build-number', '1'], {token: secret})

      expect(result.exitCode, result.stderr).toBe(0)
      await page.getByRole('link', {name: 'Builds', exact: true}).click()
      await page.waitForURL(/\/builds$/)
      // the API stores builds asynchronously, so look again until the build shows
      await expect(async () => {
        await page.reload()
        await expect(buildsCount).toHaveText('1 build', {timeout: 2_000})
      }).toPass()
    })

    await test.step('TC2: she revokes ci and its row shows Revoked', async () => {
      await tokens.open()
      await tokens.revoke('ci')
    })

    await test.step('TC2: the register with --build-number 2 exits 1 with the API refusal', async () => {
      const result = await bruh([...REGISTER, '--build-number', '2'], {token: secret})

      expect(result.exitCode).toBe(1)
      expect(result.stderr).toContain('Unknown or revoked token')
    })

    await test.step('TC2: the Builds page, reloaded, still shows 1 build', async () => {
      await page.getByRole('link', {name: 'Builds', exact: true}).click()
      await page.waitForURL(/\/builds$/)
      await page.reload()

      await expect(buildsCount).toHaveText('1 build')
    })
  })
})
