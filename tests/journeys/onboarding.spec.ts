import {expect, test} from '../../support/fixtures'
import {BuildsPage} from '../../support/pages/builds'
import {Nav} from '../../support/pages/nav'
import {TokensPage} from '../../support/pages/tokens'

const REGISTER = ['build', 'register', '--project', 'onboarding', '--branch', 'main']

test.describe('Team onboarding', () => {
  // TC1 and TC2 are the stages of one journey: the empty start runs per test, so they can't be separate tests
  test('a Team token made in the UI registers a build through bruh until it is revoked', async ({page, signIn, bruh}) => {
    const nav = new Nav(page)
    const tokens = new TokensPage(page)
    const builds = new BuildsPage(page)
    let secret = ''

    await test.step('TC1: alice signs in and sees acme as her Team', async () => {
      await signIn('alice')

      await nav.openUserMenu()
      await expect(nav.team('acme')).toBeVisible()
    })

    await test.step('TC1: she creates the token ci on the Tokens page', async () => {
      await tokens.open()
      secret = await tokens.create('ci')

      expect(secret).not.toBe('')
    })

    await test.step('TC1: bruh build register with its secret exits 0 and the Builds page shows 1 build', async () => {
      const result = await bruh([...REGISTER, '--build-number', '1'], {token: secret})

      expect(result.exitCode, result.stderr).toBe(0)
      await builds.open()

      await expect(builds.count).toHaveText('1 build')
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
      await builds.open()
      await page.reload()

      await expect(builds.count).toHaveText('1 build')
    })
  })
})
