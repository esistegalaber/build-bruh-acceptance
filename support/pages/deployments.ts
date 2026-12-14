// The Deployments page of the UI.
import {type Locator, type Page} from '@playwright/test'

export class DeploymentsPage {
  constructor(readonly page: Page) {}

  /** Opens the Deployments page, freshly loaded, so that it shows what the API holds now. */
  async open(): Promise<void> {
    await this.page.goto('/deployments')
    await this.page.waitForURL(/\/deployments$/)
  }

  /** The heading with the number of deployments, e.g. "1 deployment". */
  get count(): Locator {
    return this.page.getByRole('heading', {name: /^\d+ deployments?$/})
  }

  /** The row of the deployment to `server`. */
  private row(server: string): Locator {
    return this.page.getByTestId('row-of-deployment').filter({has: this.page.getByRole('checkbox', {name: `Show the builds of the deployment to ${server}`})})
  }

  /** Expands the row of the deployment to `server`, so that its builds show. */
  async expand(server: string): Promise<void> {
    await this.row(server).getByRole('checkbox').check()
  }

  /** The builds listed in the expanded row of the deployment to `server`. */
  buildsOf(server: string): Locator {
    return this.row(server).getByTestId('build-row')
  }

  /** The entry of build `project` #`number` in the expanded row of the deployment to `server`. */
  buildOf(server: string, project: string, number: number): Locator {
    return this.buildsOf(server)
      .filter({has: this.page.getByTitle(project, {exact: true})})
      .filter({hasText: new RegExp(`#${number}\\b`)})
  }
}
