import {env} from '../../support/env'
import {buildStubs} from '../../support/fake-github/stubs'
import {acme, allUsers, globex, users} from '../../support/fake-github/users'
import {expect, test} from '../../support/fixtures'

const bearer = (login: string) => ({headers: {Authorization: `Bearer ${login}`}})

test.describe('the fake GitHub', () => {
  test('GET /user answers the fixed user the bearer token names', async ({request}) => {
    const response = await request.get(`${env.githubUrl}/user`, bearer('bob'))

    expect(response.status()).toBe(200)
    expect(await response.json()).toEqual({id: users.bob.id, login: 'bob', name: users.bob.name})
  })

  test('GET /user/orgs lists the organisations of a user in two of them', async ({request}) => {
    const response = await request.get(`${env.githubUrl}/user/orgs`, bearer('carol'))

    expect(await response.json()).toEqual([
      {id: acme.id, login: 'acme'},
      {id: globex.id, login: 'globex'},
    ])
  })

  test('GET /user is refused for a token that names no fixed user', async ({request}) => {
    const response = await request.get(`${env.githubUrl}/user`, bearer('mallory'))

    expect(response.status()).toBe(404)
  })

  test('the token endpoint exchanges the code, which is the login, for an access token of the same name', async ({request}) => {
    const response = await request.post(`${env.githubUrl}/login/oauth/access_token`, {
      form: {grant_type: 'authorization_code', code: 'alice', redirect_uri: 'http://localhost/callback'},
    })

    expect(await response.json()).toEqual({access_token: 'alice', token_type: 'bearer'})
  })

  test('the authorize page links every user back to the redirect address with the state', async ({request}) => {
    const response = await request.get(
      `${env.githubUrl}/login/oauth/authorize?redirect_uri=${encodeURIComponent('http://localhost:1/cb')}&state=xyz`,
    )

    const page = await response.text()
    for (const user of allUsers) {
      expect(page).toContain(`href="http://localhost:1/cb?code=${user.login}&amp;state=xyz"`)
    }
  })

  test('the stubs are built from the users: the authorize page and three per user', () => {
    // authorize + token, user and organisations per user
    expect(buildStubs(allUsers)).toHaveLength(1 + 3 * allUsers.length)
  })
})
