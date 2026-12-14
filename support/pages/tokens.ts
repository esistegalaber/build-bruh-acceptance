// The Tokens page of the UI: the shared token flow of the journeys.
import {expect, type Page} from '@playwright/test'
import {Nav} from './nav'

export class TokensPage {
  private readonly nav: Nav

  constructor(readonly page: Page) {
    this.nav = new Nav(page)
  }

  /** Opens the Tokens page through the side navigation. */
  async open(): Promise<void> {
    await this.nav.open('tokens')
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
