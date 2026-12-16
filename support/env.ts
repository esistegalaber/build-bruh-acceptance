// Where the system under test lives. `npm test`: Docker images that support/stack.ts starts on random ports;
// it passes their URLs, the database port and the `bruh` binary on through the variables in `stackEnv`.
// The values are read on every access, because globalSetup sets them after this module has loaded.

/** The variables support/stack.ts sets for the tests (the workers inherit them). */
export const stackEnv = {
  baseUrl: 'BB_BASE_URL',
  apiUrl: 'BB_API_URL',
  githubUrl: 'BB_GITHUB_URL',
  dbHost: 'BB_DB_HOST',
  dbPort: 'BB_DB_PORT',
  bruhBinary: 'BB_BRUH_BINARY',
  mcpUrl: 'BB_MCP_URL',
} as const

const variable = (name: string): string | undefined => process.env[name] || undefined

/** A variable only support/stack.ts sets: reading it without a stack is a mistake worth a clear message. */
function started(name: string): string {
  const value = variable(name)
  if (value === undefined) {
    throw new Error(`${name} is not set: the stack starts in globalSetup (support/stack.ts), run the tests with \`npm test\``)
  }
  return value
}

export const env = {
  /** The images `npm test` runs: any reference, a registry one (always pulled) or a local one. */
  get apiImage(): string {
    return variable('API_IMAGE') ?? 'ghcr.io/esistegalaber/build-bruh-api:main'
  },
  get uiImage(): string {
    return variable('UI_IMAGE') ?? 'ghcr.io/esistegalaber/build-bruh-ui:main'
  },
  get mcpImage(): string {
    return variable('MCP_IMAGE') ?? 'ghcr.io/esistegalaber/build-bruh-mcp:main'
  },

  /** A `bruh` binary to use instead of downloading a release. */
  get bruhBinaryOverride(): string | undefined {
    return variable('BRUH_BINARY')
  },
  /** The release of `bruh` to download from build-bruh-releases: a version (`v0.9.0` or `0.9.0`) or `latest`, the highest published. */
  get bruhVersion(): string {
    return variable('BRUH_VERSION') ?? 'latest'
  },

  /** Where the browser opens the app: the UI container. */
  get baseUrl(): string {
    return started(stackEnv.baseUrl)
  },
  /** The API, for direct calls from tests and for `bruh`. */
  get apiUrl(): string {
    return started(stackEnv.apiUrl)
  },
  /** The fake GitHub's address from the host (WireMock's admin API and the authorize page). */
  get githubUrl(): string {
    return started(stackEnv.githubUrl)
  },
  /** The MCP server, for the `mcp` fixture and direct calls from tests. */
  get mcpUrl(): string {
    return started(stackEnv.mcpUrl)
  },
  /** The `bruh` binary the stack resolved: `BRUH_BINARY` or the downloaded release. */
  get bruhBinary(): string {
    return started(stackEnv.bruhBinary)
  },

  /** The credentials the throwaway database is created with (support/stack.ts) and the tests connect with. */
  get dbCredentials() {
    return {
      user: variable('DB_USER') ?? 'build_bruh',
      password: variable('DB_PASSWORD') ?? 'build_bruh',
      database: variable('DB_NAME') ?? 'build_bruh',
    }
  },
  /** The API's PostgreSQL database, emptied before every test: the throwaway container. */
  get db() {
    return {
      ...this.dbCredentials,
      host: started(stackEnv.dbHost),
      port: Number(started(stackEnv.dbPort)),
    }
  },
}
