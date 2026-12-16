import {env} from '../../support/env'
import {expect, test} from '../../support/fixtures'

test.describe('the MCP server in the stack', () => {
  // TC1: the container runs and its filter stands in front: a malformed token is refused before any API call
  test('POST /mcp with the token bruh_invalid is answered with 401', async ({request}) => {
    const response = await request.post(`${env.mcpUrl}/mcp`, {
      headers: {
        Authorization: 'Bearer bruh_invalid',
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      },
      data: {
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {protocolVersion: '2025-03-26', capabilities: {}, clientInfo: {name: 'acceptance', version: '0'}},
      },
    })

    expect(response.status()).toBe(401)
  })
})
