// The Projects page of the UI.
import {type Locator, type Page} from '@playwright/test'

export class ProjectsPage {
  constructor(readonly page: Page) {}

  /** Opens the Projects page, freshly loaded: the UI loads the projects once per session, so a navigation by link shows the ones from sign-in. */
  open(): Promise<void> {
    return Promise.reject(new Error('not implemented'))
  }

  /** The card of the project called `name`. */
  project(name: string): Locator {
    throw new Error(`not implemented: project ${name}`)
  }
}
