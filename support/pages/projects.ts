// The Projects page of the UI.
import {type Locator, type Page} from '@playwright/test'
import {Nav} from './nav'

export class ProjectsPage {
  constructor(readonly page: Page) {}

  /** Opens the Projects page through the side navigation, then reloads it: the UI loads the projects once per session, so the link alone shows the ones from sign-in. */
  async open(): Promise<void> {
    await new Nav(this.page).open('projects')
    await this.page.reload()
  }

  /** The card of the project called `name`. */
  project(name: string): Locator {
    return this.page.getByTestId(`project-${name}`)
  }
}
