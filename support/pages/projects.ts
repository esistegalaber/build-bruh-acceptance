// The Projects page of the UI.
import {type Locator, type Page} from '@playwright/test'

export class ProjectsPage {
  constructor(readonly page: Page) {}

  /** Opens the Projects page, freshly loaded: the UI loads the projects once per session, so a navigation by link shows the ones from sign-in. */
  async open(): Promise<void> {
    await this.page.goto('/projects')
    await this.page.waitForURL(/\/projects$/)
  }

  /** The card of the project called `name`. */
  project(name: string): Locator {
    return this.page.getByTestId(`project-${name}`)
  }
}
