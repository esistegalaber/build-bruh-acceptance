// The Servers page of the UI.
import {type Locator, type Page} from '@playwright/test'

export class ServersPage {
  constructor(readonly page: Page) {}

  /** Opens the Servers page, freshly loaded, so that it shows what the API holds now. */
  async open(): Promise<void> {
    await this.page.goto('/servers')
    await this.page.waitForURL(/\/servers$/)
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
