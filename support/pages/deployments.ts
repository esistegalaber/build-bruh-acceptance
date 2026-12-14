// The Deployments page of the UI.
import {type Locator, type Page} from '@playwright/test'
import {Nav} from './nav'

export class DeploymentsPage {
  private readonly nav: Nav

  constructor(readonly page: Page) {
    this.nav = new Nav(page)
  }

  /** Opens the Deployments page through the side navigation. */
  async open(): Promise<void> {
    await this.nav.open('deployments')
  }

  /** The heading with the number of deployments, e.g. "1 deployment". */
  get count(): Locator {
    return this.page.getByRole('heading', {name: /^\d+ deployments?$/})
  }

  /** The row of the deployment to `server`. */
  private rowTo(server: string): Locator {
    return this.page.getByTestId('row-of-deployment').filter({has: this.page.getByRole('checkbox', {name: `Show the builds of the deployment to ${server}`})})
  }

  /** Expands the row of the deployment to `server`, so that its builds show. */
  async expand(server: string): Promise<void> {
    await this.rowTo(server).getByRole('checkbox').check()
  }

  /** The builds listed in the expanded row of the deployment to `server`. */
  buildsOf(server: string): Locator {
    return this.rowTo(server).getByTestId('build-row')
  }

  /** The row of the deployment with the id `id` (the id `bruh deployment record` prints). */
  row(id: string): Locator {
    return this.page.getByTestId('row-of-deployment').filter({has: this.page.getByTestId(`deployment-${id}`)})
  }

  /** Expands the row of the deployment with the id `id`, so that its builds show. */
  async expandRow(id: string): Promise<void> {
    await this.row(id).getByTestId(`deployment-${id}`).check()
  }

  /** The builds listed in the expanded row of the deployment with the id `id`. */
  rowBuilds(id: string): Locator {
    return this.row(id).getByTestId('build-row')
  }

  /** The entries of `project` in the expanded row of the deployment with the id `id`. */
  rowBuildsOf(id: string, project: string): Locator {
    return this.rowBuilds(id).filter({hasText: project})
  }

  /** The entries of `project` with the build number `number` in the expanded row of the deployment with the id `id`. */
  rowBuild(id: string, project: string, number: number): Locator {
    return this.rowBuilds(id).filter({hasText: new RegExp(`${project}[\\s\\S]*#${number}\\b`)})
  }

  /** The entry of build `project` #`number` in the expanded row of the deployment to `server`. */
  buildOf(server: string, project: string, number: number): Locator {
    return this.buildsOf(server)
      .filter({has: this.page.getByTitle(project, {exact: true})})
      .filter({hasText: new RegExp(`#${number}\\b`)})
  }
}
