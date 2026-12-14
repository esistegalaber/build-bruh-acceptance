// The Servers page of the UI.
import {type Locator, type Page} from '@playwright/test'
import {Nav} from './nav'

export class ServersPage {
  private readonly nav: Nav

  constructor(readonly page: Page) {
    this.nav = new Nav(page)
  }

  /** Opens the Servers page through the side navigation. */
  async open(): Promise<void> {
    await this.nav.open('servers')
  }

  /** The heading with the number of servers, e.g. "1 server". */
  get count(): Locator {
    return this.page.getByRole('heading', {name: /^\d+ servers?$/})
  }

  /** The entry of the server called `name`. */
  server(name: string): Locator {
    return this.page.getByTestId(`server-${name}`)
  }
}
