// The Builds page of the UI.
import {type Locator, type Page} from '@playwright/test'

export class BuildsPage {
  constructor(readonly page: Page) {}

  /** Opens the Builds page through the side navigation. */
  open(): Promise<void> {
    return Promise.reject(new Error('not implemented'))
  }

  /** The heading with the number of builds, e.g. "2 builds". */
  get count(): Locator {
    throw new Error('not implemented')
  }
}
