// Playwright's globalSetup: starts the system under test from Docker images before the tests and stops it
// afterwards (the returned function is Playwright's teardown).
//
// The database (PostgreSQL 18), a fake GitHub (WireMock), the API, the MCP server and the UI run on their own
// Docker network, in this order, mapped to host ports. The fake GitHub answers the API's sign-in calls; the
// browser reaches its authorize page on its mapped port. The API's callback address must be the browser's (the
// UI's), so the UI's host port is reserved first and the API starts with it. The URLs, the database port and
// the `bruh` binary reach the tests through process.env: Playwright starts the workers after globalSetup, so
// they inherit them.
import {execFileSync} from 'node:child_process'
import {createWriteStream, mkdirSync, writeFileSync} from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import type {Readable} from 'node:stream'
import {
  GenericContainer,
  Network,
  PullPolicy,
  type StartedNetwork,
  type StartedTestContainer,
  Wait,
} from 'testcontainers'
import {resolveBruh, versionOf} from './bruh'
import {env, stackEnv} from './env'
import {allUsers} from './fake-github/users'
import {
  AUTHORIZE_PATH,
  GITHUB_ALIAS,
  ORGANISATIONS_PATH,
  registerStubs,
  TOKEN_PATH,
  USER_PATH,
} from './fake-github/stubs'

/** The throwaway database: the one place that names its image (Epic build-bruh-api#72). */
const DB_IMAGE = 'postgres:18'
/** The fake GitHub: the one place that names its image. Exact version, so a run names what it tested. */
const GITHUB_IMAGE = 'wiremock/wiremock:3.13.2'
/** The port PostgreSQL listens on inside the network (the API's URL, the mapped host port). */
const DB_PORT = 5432
/** The port the fake GitHub, the API, the MCP server and the UI listen on inside the network. */
const APP_PORT = 8080
/** The images are amd64 only (build-bruh-api#28, build-bruh-ui#86); on Apple Silicon they run emulated. */
const PLATFORM = 'linux/amd64'
/** Pulling, plus the API's start (Flyway) under emulation on Apple Silicon. */
const STARTUP_TIMEOUT_MS = 240_000

const root = path.resolve(import.meta.dirname, '..')
const outDir = path.join(root, 'container-logs')

export default async function globalSetup(): Promise<(() => Promise<void>) | undefined> {
  mkdirSync(outDir, {recursive: true})
  const bruh = await resolveBruh(root)
  const started: (StartedTestContainer | StartedNetwork)[] = []
  try {
    const network = await new Network().start()
    started.push(network)

    const db = await new GenericContainer(DB_IMAGE)
      .withNetwork(network)
      .withNetworkAliases('db')
      .withEnvironment({
        POSTGRES_DB: env.dbCredentials.database,
        POSTGRES_USER: env.dbCredentials.user,
        POSTGRES_PASSWORD: env.dbCredentials.password,
      })
      .withExposedPorts(DB_PORT)
      .withHealthCheck({
        // Over TCP (-h): the image's init server listens on a socket only, so it doesn't count as ready
        test: ['CMD', 'pg_isready', '-h', '127.0.0.1', '-U', env.dbCredentials.user, '-d', env.dbCredentials.database],
        interval: 1_000,
        retries: 60,
      })
      .withWaitStrategy(Wait.forHealthCheck())
      .start()
    started.push(db)

    const github = await new GenericContainer(GITHUB_IMAGE)
      .withNetwork(network)
      .withNetworkAliases(GITHUB_ALIAS)
      // The authorize page is a template (support/fake-github/stubs.ts); nothing else is
      .withCommand(['--local-response-templating', '--disable-banner'])
      .withExposedPorts(APP_PORT)
      .withLogConsumer(logTo('github'))
      .withWaitStrategy(Wait.forHttp('/__admin/mappings', APP_PORT).forStatusCode(200))
      .start()
    started.push(github)
    const githubUrl = `http://${github.getHost()}:${github.getMappedPort(APP_PORT)}`
    await registerStubs(githubUrl, allUsers)

    // The browser's address of the UI: the API's callback must be this one, so the port is chosen before the API starts
    const uiPort = await freePort()
    const uiUrl = `http://${github.getHost()}:${uiPort}`
    const fakeGitHub = `http://${GITHUB_ALIAS}:${APP_PORT}`
    const oauth2 = 'SPRING_SECURITY_OAUTH2_CLIENT'
    const api = await fromImage(env.apiImage, 'api')
      .withNetwork(network)
      .withNetworkAliases('api')
      .withEnvironment({
        SPRING_DATASOURCE_URL: `jdbc:postgresql://db:${DB_PORT}/${env.dbCredentials.database}`,
        SPRING_DATASOURCE_USERNAME: env.dbCredentials.user,
        SPRING_DATASOURCE_PASSWORD: env.dbCredentials.password,
        // The GitHub sign-in, pointed at the fake: dummy client, the browser's authorize address, the network's others
        [`${oauth2}_REGISTRATION_GITHUB_CLIENT_ID`]: 'acceptance-client',
        [`${oauth2}_REGISTRATION_GITHUB_CLIENT_SECRET`]: 'acceptance-secret',
        [`${oauth2}_REGISTRATION_GITHUB_SCOPE`]: 'read:user,read:org',
        [`${oauth2}_REGISTRATION_GITHUB_REDIRECT_URI`]: `${uiUrl}/api/auth/login/oauth2/code/github`,
        [`${oauth2}_PROVIDER_GITHUB_AUTHORIZATION_URI`]: `${githubUrl}${AUTHORIZE_PATH}`,
        [`${oauth2}_PROVIDER_GITHUB_TOKEN_URI`]: `${fakeGitHub}${TOKEN_PATH}`,
        [`${oauth2}_PROVIDER_GITHUB_USER_INFO_URI`]: `${fakeGitHub}${USER_PATH}`,
        BUILDBRUH_AUTH_GITHUB_ORGANISATIONS_URI: `${fakeGitHub}${ORGANISATIONS_PATH}`,
      })
      .withExposedPorts(APP_PORT)
      // Ready once Flyway has migrated and the database answers (build-bruh-api#24)
      .withWaitStrategy(Wait.forHttp('/actuator/health/readiness', APP_PORT).forStatusCode(200))
      .start()
    started.push(api)

    const mcp = await fromImage(env.mcpImage, 'mcp')
      .withNetwork(network)
      .withEnvironment({BRUH_API_URL: `http://api:${APP_PORT}`})
      .withExposedPorts(APP_PORT)
      .withWaitStrategy(Wait.forHttp('/actuator/health', APP_PORT).forStatusCode(200))
      .start()
    started.push(mcp)

    const ui = await fromImage(env.uiImage, 'ui')
      .withNetwork(network)
      .withEnvironment({BUILDZ_API: 'api'})
      .withExposedPorts({container: APP_PORT, host: uiPort})
      .withWaitStrategy(Wait.forHttp('/', APP_PORT).forStatusCode(200))
      .start()
    started.push(ui)

    process.env[stackEnv.baseUrl] = uiUrl
    process.env[stackEnv.apiUrl] = `http://${api.getHost()}:${api.getMappedPort(APP_PORT)}`
    process.env[stackEnv.githubUrl] = githubUrl
    process.env[stackEnv.mcpUrl] = `http://${mcp.getHost()}:${mcp.getMappedPort(APP_PORT)}`
    process.env[stackEnv.dbHost] = db.getHost()
    process.env[stackEnv.dbPort] = String(db.getMappedPort(DB_PORT))
    process.env[stackEnv.bruhBinary] = bruh
    reportImages()
  } catch (error) {
    await stop(started)
    throw error
  }
  return () => stop(started)
}

/**
 * A container from the API's, the MCP server's or the UI's image. Registry references (`ghcr.io/...`) are
 * always pulled, because tags like `main` move; local ones (`build-bruh-ui:dev`) are used as they are. Its
 * log goes to container-logs/<name>.log, which also explains a container that never gets ready.
 */
function fromImage(image: string, name: string): GenericContainer {
  return new GenericContainer(image)
    .withPlatform(PLATFORM)
    .withPullPolicy(isRegistryReference(image) ? PullPolicy.alwaysPull() : PullPolicy.defaultPolicy())
    .withStartupTimeout(STARTUP_TIMEOUT_MS)
    .withLogConsumer(logTo(name))
}

/** A log consumer that writes the container's log to container-logs/<name>.log. */
function logTo(name: string): (stream: Readable) => void {
  return stream => stream.pipe(createWriteStream(path.join(outDir, `${name}.log`)))
}

/** A free host port, found by asking the OS for one and closing it again: the UI's, chosen before the API starts. */
function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.on('error', reject)
    server.listen(0, () => {
      const {port} = server.address() as net.AddressInfo
      server.close(() => resolve(port))
    })
  })
}

/** A reference whose first part is a registry host (`ghcr.io/...`, `localhost:5000/...`). */
function isRegistryReference(image: string): boolean {
  const first = image.split('/')[0]
  return image.includes('/') && (first.includes('.') || first.includes(':') || first === 'localhost')
}

/**
 * Prints which images and which `bruh` were tested, and writes the same to container-logs/images.md. Also writes
 * container-logs/tested.txt, one `tested.*=value` line per key, which build.yml registers in Build Bruh.
 */
function reportImages(): void {
  const bruhVersion = versionOf(env.bruhBinary)
  const images = [env.apiImage, env.uiImage, env.mcpImage, GITHUB_IMAGE, DB_IMAGE]
  const digests = new Map(images.map(image => [image, digestOf(image)]))
  const lines = [...digests].map(([image, digest]) => `- \`${image}\`: \`${digest}\``)
  const report = ['### Images under test', '', ...lines, `- \`bruh\`: \`${bruhVersion}\``, ''].join('\n')
  console.log(report)
  writeFileSync(path.join(outDir, 'images.md'), report)
  const tested = [
    `tested.api=${env.apiImage}@${digests.get(env.apiImage)}`,
    `tested.ui=${env.uiImage}@${digests.get(env.uiImage)}`,
    `tested.mcp=${env.mcpImage}@${digests.get(env.mcpImage)}`,
    `tested.bruh=${bruhVersion.split('\n')[0]}`,
    '',
  ].join('\n')
  writeFileSync(path.join(outDir, 'tested.txt'), tested)
}

/** The registry digest of a pulled image, or the local image ID for an image that was never pushed. */
function digestOf(image: string): string {
  const format = '{"digests":{{json .RepoDigests}},"id":"{{.Id}}"}'
  const inspected = JSON.parse(
    execFileSync('docker', ['image', 'inspect', '--format', format, image], {encoding: 'utf8'}),
  ) as {digests: string[] | null; id: string}
  const repoDigest = inspected.digests?.[0]
  return repoDigest ? repoDigest.slice(repoDigest.indexOf('@') + 1) : inspected.id
}

async function stop(started: (StartedTestContainer | StartedNetwork)[]): Promise<void> {
  for (const resource of started.reverse()) {
    await resource.stop()
  }
}
