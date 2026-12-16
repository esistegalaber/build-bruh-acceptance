// The MCP server as an assistant calls it: the SDK's client over streamable HTTP, with the Team token as a bearer token.
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import {type CallToolResult, CallToolResultSchema} from '@modelcontextprotocol/sdk/types.js'

/**
 * Calls the tool `tool` of the MCP server at `url` with the Team token `options.token`. A fresh client per call:
 * the server is stateless. A tool error is returned (`isError: true`), not thrown; a refusal before the tool runs
 * (HTTP 401) rejects.
 */
export async function callTool(
  url: string,
  tool: string,
  args: Record<string, unknown>,
  options: {token: string},
): Promise<CallToolResult> {
  const client = new Client({name: 'acceptance', version: '0'})
  const transport = new StreamableHTTPClientTransport(new URL('/mcp', url), {
    requestInit: {headers: {Authorization: `Bearer ${options.token}`}},
  })
  try {
    await client.connect(transport)
    return (await client.callTool({name: tool, arguments: args}, CallToolResultSchema)) as CallToolResult
  } finally {
    await client.close()
  }
}
