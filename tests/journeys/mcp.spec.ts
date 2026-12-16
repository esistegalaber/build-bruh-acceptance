import {type CallToolResult} from '@modelcontextprotocol/sdk/types.js'
import {expect, test} from '../../support/fixtures'
import {TokensPage} from '../../support/pages/tokens'

/** The text parts of a tool result, joined. */
const textOf = (result: CallToolResult): string =>
  (result.content ?? []).map(part => (part.type === 'text' ? part.text : '')).join('\n')

test.describe('An assistant reads a Team through the MCP server', () => {
  // TC2 and TC3 are the stages of one journey: the empty start runs per test, so they can't be separate tests
  test('a Team token made in the UI lists the Team projects over MCP until it is revoked', async ({page, signIn, bruh, mcp}) => {
    const tokens = new TokensPage(page)
    let secret = ''

    await test.step('TC2: alice creates the token assistant and registers a build of mcp-journey with it', async () => {
      await signIn('alice')
      await tokens.open()
      secret = await tokens.create('assistant')
      const registered = await bruh(
        ['build', 'register', '--project', 'mcp-journey', '--branch', 'main', '--build-number', '1'],
        {token: secret},
      )

      expect(registered.exitCode, registered.stderr).toBe(0)
    })

    await test.step('TC2: list_projects over MCP with that token is no error and lists mcp-journey', async () => {
      const result = await mcp('list_projects', {}, {token: secret})

      expect(result.isError ?? false, textOf(result)).toBe(false)
      expect(textOf(result)).toContain('mcp-journey')
    })

    await test.step('TC3: alice revokes assistant on the Tokens page', async () => {
      await tokens.open()
      await tokens.revoke('assistant')
    })

    await test.step('TC3: list_projects with the revoked token is a tool error naming the API refusal, without the project', async () => {
      const result = await mcp('list_projects', {}, {token: secret})

      expect(result.isError).toBe(true)
      expect(textOf(result)).toContain('Unknown or revoked token')
      expect(textOf(result)).not.toContain('mcp-journey')
    })
  })
})
