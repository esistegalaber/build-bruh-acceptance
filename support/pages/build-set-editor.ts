// The editor of a build set in the UI (`/edit-build-set/…`).
import {type Locator, type Page} from '@playwright/test'

export class BuildSetEditorPage {
  constructor(readonly page: Page) {}

  /** Names the build set. */
  async setName(name: string): Promise<void> {
    await this.page.getByTestId('build-set-name-input').fill(name)
  }

  /** The template row of `project`. */
  private template(project: string): Locator {
    return this.page.getByTestId(`build-template-${project}`)
  }

  /** Includes `project` in the build set, on `branch`. */
  async include(project: string, branch: string): Promise<void> {
    const row = this.template(project)
    await row.getByTestId('project-toggle').check()
    await row.getByTestId('template-branch-select').selectOption(branch)
  }

  /** The build number field of the template row of `project`; empty means the latest build. */
  buildNumber(project: string): Locator {
    return this.template(project).getByTestId('template-build-number')
  }

  /** The resolved panel's entry of `project`: the build the template resolves to. */
  resolved(project: string): Locator {
    return this.page.getByTestId(`resolved-${project}`)
  }

  /** Saves the build set. */
  async save(): Promise<void> {
    await this.page.getByTestId('build-set-save').click()
  }
}
