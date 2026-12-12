import {expect, test} from '../../support/fixtures'

test.describe('signing in through the fake GitHub', () => {
  // TC1: the fixed user alice is a member of the organisation acme
  test('alice signs in through the GitHub button, lands on home and sees acme among her Teams', async ({page, signIn}) => {
    await signIn('alice')

    await expect(page).toHaveURL(/\/home$/)
    await page.getByRole('button', {name: 'Account menu'}).click()
    await expect(page.getByRole('button', {name: 'acme', exact: true})).toBeVisible()
  })
})
