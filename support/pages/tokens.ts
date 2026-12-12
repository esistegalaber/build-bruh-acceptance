// The Tokens page of the UI: the shared token flow of the journeys.
import {type Page} from '@playwright/test'

export class TokensPage {
  constructor(readonly page: Page) {}

  /** Opens the Tokens page through the side navigation. */
  open(): Promise<void> {
    return Promise.reject(new Error('TokensPage.open is not implemented'))
  }

  /** Creates a token called `name`, reads its secret from the dialog, closes the dialog and returns the secret. */
  create(name: string): Promise<string> {
    return Promise.reject(new Error(`TokensPage.create(${name}) is not implemented`))
  }

  /** Revokes the token called `name` and waits until its row shows Revoked. */
  revoke(name: string): Promise<void> {
    return Promise.reject(new Error(`TokensPage.revoke(${name}) is not implemented`))
  }
}
