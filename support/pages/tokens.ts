// The Tokens page of the UI: the shared token flow of the journeys.
import {expect, type Page} from '@playwright/test'

export class TokensPage {
  constructor(readonly page: Page) {}

  /** Opens the Tokens page through the side navigation (its link sits in the Setup group, closed unless the page is open). */
  async open(): Promise<void> {
    const link = this.page.getByTestId('nav-tokens')
    if (!(await link.isVisible())) {
      await this.page.getByTestId('nav-setup').locator('summary').click()
    }
    await link.click()
    await this.page.waitForURL(/\/tokens$/)
  }

  /** Creates a token called `name`, reads its secret from the dialog, closes the dialog and returns the secret. */
  async create(name: string): Promise<string> {
    await this.page.getByTestId('token-name').fill(name)
    await this.page.getByTestId('token-create').click()
    // The secret is read from the dialog's field, never from the clipboard (Copy needs browser permissions)
    const secret = this.page.getByTestId('token-secret')
    await expect(secret).toBeVisible()
    const value = await secret.inputValue()
    await this.page.getByTestId('token-secret-close').click()
    await expect(secret).toBeHidden()
    return value
  }

  /** Revokes the token called `name` and waits until its row shows Revoked. */
  async revoke(name: string): Promise<void> {
    const row = this.page.getByTestId('token-row').filter({has: this.page.getByRole('cell', {name, exact: true})})
    await row.getByTestId('token-revoke').click()
    await this.page.getByTestId('token-revoke-confirm').click()
    await expect(row).toContainText('Revoked')
  }
}
