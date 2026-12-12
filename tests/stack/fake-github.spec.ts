import {env} from '../../support/env'
import {AUTHORIZE_PATH, ORGANISATIONS_PATH, TOKEN_PATH, USER_PATH} from '../../support/fake-github/stubs'
import {acme, allUsers, globex, users} from '../../support/fake-github/users'
import {expect, test} from '../../support/fixtures'

const bearer = (login: string) => ({headers: {Authorization: `Bearer ${login}`}})

test.describe('the fake GitHub', () => {
  test('GET /user answers the fixed user the bearer token names', async ({request}) => {
    const response = await request.get(`${env.githubUrl}${USER_PATH}`, bearer('bob'))

    expect(response.status()).toBe(200)
    expect(await response.json()).toEqual({id: users.bob.id, login: 'bob', name: users.bob.name})
  })

  test('GET /user/orgs lists the organisations of a user in two of them', async ({request}) => {
    const response = await request.get(`${env.githubUrl}${ORGANISATIONS_PATH}`, bearer('carol'))

    expect(await response.json()).toEqual([
      {id: acme.id, login: 'acme'},
      {id: globex.id, login: 'globex'},
    ])
  })

  test('GET /user is refused for a token that names no fixed user', async ({request}) => {
    const response = await request.get(`${env.githubUrl}${USER_PATH}`, bearer('mallory'))

    expect(response.status()).toBe(404)
  })

  test('the token endpoint exchanges the code, which is the login, for an access token of the same name', async ({request}) => {
    const response = await request.post(`${env.githubUrl}${TOKEN_PATH}`, {
      form: {grant_type: 'authorization_code', code: 'alice', redirect_uri: 'http://localhost/callback'},
    })

    expect(await response.json()).toEqual({access_token: 'alice', token_type: 'bearer'})
  })

  test('the authorize page links every user back to the redirect address with the state', async ({request}) => {
    const response = await request.get(
      `${env.githubUrl}${AUTHORIZE_PATH}?redirect_uri=${encodeURIComponent('http://localhost:1/cb')}&state=xyz`,
    )

    const page = await response.text()
    for (const user of allUsers) {
      expect(page).toContain(`href="http://localhost:1/cb?code=${user.login}&amp;state=xyz"`)
    }
  })
})
