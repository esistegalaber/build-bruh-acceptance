// The Builds page of the UI.
import {type Locator, type Page} from '@playwright/test'
import {Nav} from './nav'

export class BuildsPage {
  constructor(readonly page: Page) {}

  /** Opens the Builds page through the side navigation. */
  async open(): Promise<void> {
    await new Nav(this.page).open('builds')
  }

  /** The heading with the number of builds, e.g. "2 builds". */
  get count(): Locator {
    return this.page.getByRole('heading', {name: /^\d+ builds?$/})
  }
}
