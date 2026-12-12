// The fake GitHub's users (task 02-journey-stack): the one source of the stubs (support/fake-github/stubs.ts) and of
// the journeys, which import it. A user's code on the fake authorize page is its login, so signing in as a user
// needs no state to set up or reset. The ids are fixed; users and organisations have separate ranges, as the
// API's Teams take them as ids.

export type FakeOrganisation = {id: number; login: string}

export type FakeUser = {
  id: number
  login: string
  name: string
  /** The organisations GitHub lists for the user: they become the user's Teams next to the Solo-Team. */
  organisations: FakeOrganisation[]
}

export const acme: FakeOrganisation = {id: 201, login: 'acme'}
export const globex: FakeOrganisation = {id: 202, login: 'globex'}

export const users = {
  alice: {id: 101, login: 'alice', name: 'Alice Acme', organisations: [acme]},
  bob: {id: 102, login: 'bob', name: 'Bob Globex', organisations: [globex]},
  carol: {id: 103, login: 'carol', name: 'Carol Both', organisations: [acme, globex]},
} as const satisfies Record<string, FakeUser>

export type FakeLogin = keyof typeof users

export const allUsers: readonly FakeUser[] = Object.values(users)
