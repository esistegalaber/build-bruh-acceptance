// The navigation of the UI: the side navigation (the pages) and the user menu (the Teams).
import {type Locator, type Page} from '@playwright/test'

/** The pages the side navigation links to, by their path, with the link's name. */
const LINKS = {
  'build-sets': 'Build Sets',
  builds: 'Builds',
  deployments: 'Deployments',
  servers: 'Servers',
  projects: 'Projects',
  tokens: 'Tokens',
} as const

/** The pages that sit in the Setup group, a group that is closed unless one of its pages is open. */
const SETUP = new Set<NavTarget>(['servers', 'projects', 'tokens'])

export type NavTarget = keyof typeof LINKS

export class Nav {
  constructor(readonly page: Page) {}

  /** Opens a page through the side navigation, opening the Setup group first where its link sits in it. */
  async open(target: NavTarget): Promise<void> {
    const link = this.page.getByRole('navigation', {name: 'Main'}).getByRole('link', {name: LINKS[target], exact: true})
    if (SETUP.has(target) && !(await link.isVisible())) {
      await this.page.getByTestId('nav-setup').locator('summary').click()
    }
    await link.click()
    await this.page.waitForURL(new RegExp(`/${target}$`))
  }

  /** Opens the user menu, which lists the Teams of the signed-in user. */
  async openUserMenu(): Promise<void> {
    await this.page.getByRole('button', {name: 'Account menu'}).click()
  }

  /** The entry of the Team called `name` in the open user menu. */
  team(name: string): Locator {
    return this.page.getByRole('button', {name, exact: true})
  }
}
