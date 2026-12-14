// The Deployments page of the UI.
import {type Locator, type Page} from '@playwright/test'

export class DeploymentsPage {
  constructor(readonly page: Page) {}

  /** Opens the Deployments page through the side navigation. */
  open(): Promise<void> {
    return Promise.reject(new Error('not implemented'))
  }

  /** The heading with the number of deployments, e.g. "1 deployment". */
  get count(): Locator {
    throw new Error('not implemented')
  }

  /** Expands the row of the deployment to `server`, so that its builds show. */
  expand(server: string): Promise<void> {
    return Promise.reject(new Error(`not implemented: expand ${server}`))
  }

  /** The builds listed in the expanded row of the deployment to `server`. */
  buildsOf(server: string): Locator {
    throw new Error(`not implemented: buildsOf ${server}`)
  }

  /** The entry of build `project` #`number` in the expanded row of the deployment to `server`. */
  buildOf(server: string, project: string, number: number): Locator {
    throw new Error(`not implemented: buildOf ${server} ${project} ${number}`)
  }
}
