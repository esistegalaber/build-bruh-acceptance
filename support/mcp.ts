// The MCP server as an assistant calls it. Stub: the implementation comes with the task.
import {type CallToolResult} from '@modelcontextprotocol/sdk/types.js'

/** Calls the tool `tool` of the MCP server at `url` with the Team token `options.token`. */
export function callTool(
  url: string,
  tool: string,
  args: Record<string, unknown>,
  options: {token: string},
): Promise<CallToolResult> {
  void [url, tool, args, options]
  return Promise.reject(new Error('not implemented: support/mcp.ts callTool'))
}
