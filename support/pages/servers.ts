// The Servers page of the UI.
import {type Locator, type Page} from '@playwright/test'

export class ServersPage {
  constructor(readonly page: Page) {}

  /** Opens the Servers page through the side navigation. */
  open(): Promise<void> {
    return Promise.reject(new Error('not implemented'))
  }

  /** The heading with the number of servers, e.g. "1 server". */
  get count(): Locator {
    throw new Error('not implemented')
  }

  /** The entry of the server called `name`. */
  server(name: string): Locator {
    throw new Error(`not implemented: server ${name}`)
  }
}
