// The Builds page of the UI.
import {type Locator, type Page} from '@playwright/test'

export class BuildsPage {
  constructor(readonly page: Page) {}

  /** Opens the Builds page, freshly loaded, so that it shows what the API holds now. */
  async open(): Promise<void> {
    await this.page.goto('/builds')
    await this.page.waitForURL(/\/builds$/)
  }

  /** The heading with the number of builds, e.g. "2 builds". */
  get count(): Locator {
    return this.page.getByRole('heading', {name: /^\d+ builds?$/})
  }
}
