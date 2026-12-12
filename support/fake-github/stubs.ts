// The WireMock stubs of the fake GitHub, built from the users (support/fake-github/users.ts) and registered
// through WireMock's admin API by support/stack.ts. The code of the sign-in is the user's login, and the access
// token is that code, so every stub is stateless.
import {type FakeUser} from './users'

/** The address GitHub's API has in the stack's network (the API container reaches the fake by this alias). */
export const GITHUB_ALIAS = 'github'
export const GITHUB_PORT = 8080

export const AUTHORIZE_PATH = '/login/oauth/authorize'
export const TOKEN_PATH = '/login/oauth/access_token'
export const USER_PATH = '/user'
export const ORGANISATIONS_PATH = '/user/orgs'

/** One WireMock mapping, as the admin API takes it. */
export type Stub = {
  request: Record<string, unknown>
  response: Record<string, unknown>
}

const json = {'Content-Type': 'application/json'}

/** HTML-escapes text for the authorize page (the logins and names are fixed, but the page stays valid HTML). */
function escapeHtml(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

/**
 * The authorize page: a link per user back to the redirect address the API sent, with the user's login as the
 * code and the state unchanged. WireMock's response templating fills in the two query parameters.
 */
function authorizePage(users: readonly FakeUser[]): string {
  const links = users
    .map(user => `<li><a href="{{{request.query.redirect_uri}}}?code=${user.login}&amp;state={{{request.query.state}}}">${escapeHtml(user.login)}</a></li>`)
    .join('')
  return `<!doctype html><html><head><title>Fake GitHub</title></head><body><h1>Sign in with the fake GitHub</h1><ul>${links}</ul></body></html>`
}

/** The stubs of the fake GitHub for these users. */
export function buildStubs(users: readonly FakeUser[]): Stub[] {
  const authorize: Stub = {
    request: {method: 'GET', urlPath: AUTHORIZE_PATH},
    response: {
      status: 200,
      headers: {'Content-Type': 'text/html'},
      body: authorizePage(users),
      transformers: ['response-template'],
    },
  }
  const perUser = users.flatMap<Stub>(user => [
    {
      request: {
        method: 'POST',
        urlPath: TOKEN_PATH,
        bodyPatterns: [{matches: `(.*&)?code=${user.login}(&.*)?`}],
      },
      response: {status: 200, headers: json, jsonBody: {access_token: user.login, token_type: 'bearer'}},
    },
    {
      request: {method: 'GET', urlPath: USER_PATH, headers: {Authorization: {equalTo: `Bearer ${user.login}`}}},
      response: {status: 200, headers: json, jsonBody: {id: user.id, login: user.login, name: user.name}},
    },
    {
      request: {method: 'GET', urlPath: ORGANISATIONS_PATH, headers: {Authorization: {equalTo: `Bearer ${user.login}`}}},
      response: {
        status: 200,
        headers: json,
        jsonBody: user.organisations.map(organisation => ({id: organisation.id, login: organisation.login})),
      },
    },
  ])
  return [authorize, ...perUser]
}

/** Registers the stubs at a running WireMock (`baseUrl` is its address from the host). */
export async function registerStubs(baseUrl: string, users: readonly FakeUser[]): Promise<void> {
  for (const stub of buildStubs(users)) {
    const response = await fetch(`${baseUrl}/__admin/mappings`, {
      method: 'POST',
      headers: json,
      body: JSON.stringify(stub),
    })
    if (response.status !== 201) {
      throw new Error(`The fake GitHub refused a stub (${response.status}): ${await response.text()}`)
    }
  }
}
