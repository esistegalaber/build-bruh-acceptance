import {expect, test} from '../../support/fixtures'
import {Nav} from '../../support/pages/nav'

test.describe('signing in through the fake GitHub', () => {
  // TC1: the fixed user alice is a member of the organisation acme
  test('alice signs in through the GitHub button, lands on home and sees acme among her Teams', async ({page, signIn}) => {
    const nav = new Nav(page)
    await signIn('alice')

    await expect(page).toHaveURL(/\/home$/)
    await nav.openUserMenu()
    await expect(nav.team('acme')).toBeVisible()
  })
})
