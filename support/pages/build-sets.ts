// The Build Sets page of the UI.
import {type Locator, type Page} from '@playwright/test'
import {Nav} from './nav'

export class BuildSetsPage {
  private readonly nav: Nav

  constructor(readonly page: Page) {
    this.nav = new Nav(page)
  }

  /** Opens the Build Sets page through the side navigation. */
  async open(): Promise<void> {
    await this.nav.open('build-sets')
  }

  /** Starts a new build set: opens its editor. */
  async add(): Promise<void> {
    await this.page.getByTestId('build-set-add').click()
    await this.page.waitForURL(/\/edit-build-set\/new$/)
  }

  /** The entry of the build set called `name` in the list. */
  buildSet(name: string): Locator {
    return this.page.getByTestId(`build-set-name-${name}`)
  }
}
