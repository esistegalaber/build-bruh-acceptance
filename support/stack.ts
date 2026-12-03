// Playwright's globalSetup (#16): starts the system under test from Docker images before the tests and
// stops it afterwards (the returned function is Playwright's teardown). `STACK=dev` (`npm run test:dev`)
// skips all of this: the tests then use the dev servers that already run (support/env.ts).
//
// The database (PostgreSQL by default, MariaDB or MySQL with TEST_DB), the API and the UI run on their own Docker network,
// mapped to random host ports, so a run never collides with a running dev stack or a second run. The URLs and
// the database port reach the tests through process.env: Playwright starts the workers after globalSetup, so
// they inherit them.
import {execFileSync} from 'node:child_process'
import {createWriteStream, mkdirSync, writeFileSync} from 'node:fs'
import path from 'node:path'
import {
  GenericContainer,
  Network,
  PullPolicy,
  type StartedNetwork,
  type StartedTestContainer,
  Wait,
} from 'testcontainers'
import {env, stackEnv, type TestDb} from './env'

/**
 * The databases `npm test` can run on, picked by TEST_DB (env.testDb): the one place that names a version
 * (Epic build-bruh-api#50). The API's JDBC scheme is the driver it needs for that database.
 */
interface Database {
  name: string
  image: string
  /** The image's environment variables, from the database settings (`env.db`) */
  environment(db: Settings): Record<string, string>
  /** The health check's command, without `CMD` */
  healthCheck(db: Settings): string[]
  /** The port the database listens on inside the network (the API's URL, the mapped host port) */
  port: number
  jdbcScheme: string
}

type Settings = typeof env.db

/** The environment of the MariaDB and MySQL images, which differ only in the prefix. */
const mysqlFamilyEnvironment =
  (prefix: string) =>
  (db: Settings): Record<string, string> => ({
    [`${prefix}_DATABASE`]: db.database,
    [`${prefix}_USER`]: db.user,
    [`${prefix}_PASSWORD`]: db.password,
    [`${prefix}_ROOT_PASSWORD`]: db.password,
  })

const DATABASES: Record<TestDb, Database> = {
  mariadb: {
    name: 'MariaDB',
    image: 'mariadb:12.3',
    environment: mysqlFamilyEnvironment('MARIADB'),
    healthCheck: () => ['healthcheck.sh', '--connect', '--innodb_initialized'],
    port: 3306,
    jdbcScheme: 'jdbc:mariadb',
  },
  mysql: {
    name: 'MySQL',
    image: 'mysql:9.7',
    environment: mysqlFamilyEnvironment('MYSQL'),
    // No credentials: it succeeds once the server accepts TCP, which the image's init (no networking) never does
    healthCheck: () => ['mysqladmin', 'ping', '-h', '127.0.0.1', '--silent'],
    port: 3306,
    jdbcScheme: 'jdbc:mysql',
  },
  postgresql: {
    name: 'PostgreSQL',
    image: 'postgres:18',
    environment: db => ({
      POSTGRES_DB: db.database,
      POSTGRES_USER: db.user,
      POSTGRES_PASSWORD: db.password,
    }),
    // Over TCP (-h): the image's init server listens on a socket only, so it doesn't count as ready
    healthCheck: db => ['pg_isready', '-h', '127.0.0.1', '-U', db.user, '-d', db.database],
    port: 5432,
    jdbcScheme: 'jdbc:postgresql',
  },
}
/** The images are amd64 only (build-bruh-api#28, build-bruh-ui#86); on Apple Silicon they run emulated. */
const PLATFORM = 'linux/amd64'
/** Pulling, plus the API's start (Flyway) under emulation on Apple Silicon. */
const STARTUP_TIMEOUT_MS = 240_000

const outDir = path.resolve(import.meta.dirname, '..', 'container-logs')

export default async function globalSetup(): Promise<(() => Promise<void>) | undefined> {
  if (process.env.STACK === 'dev') {
    console.log('STACK=dev: testing the dev servers on localhost:4200 and :8080 (their database gets reset)')
    return undefined
  }
  // Before any container starts: an unknown TEST_DB stops the run here
  const database = DATABASES[env.testDb]
  mkdirSync(outDir, {recursive: true})
  const started: (StartedTestContainer | StartedNetwork)[] = []
  try {
    const network = await new Network().start()
    started.push(network)

    const db = await new GenericContainer(database.image)
      .withNetwork(network)
      .withNetworkAliases('db')
      .withEnvironment(database.environment(env.db))
      .withExposedPorts(database.port)
      .withHealthCheck({
        test: ['CMD', ...database.healthCheck(env.db)],
        interval: 1_000,
        retries: 60,
      })
      .withWaitStrategy(Wait.forHealthCheck())
      .start()
    started.push(db)

    const api = await fromImage(env.apiImage, 'api')
      .withNetwork(network)
      .withNetworkAliases('api')
      .withEnvironment({
        SPRING_DATASOURCE_URL: `${database.jdbcScheme}://db:${database.port}/${env.db.database}`,
        SPRING_DATASOURCE_USERNAME: env.db.user,
        SPRING_DATASOURCE_PASSWORD: env.db.password,
      })
      .withExposedPorts(8080)
      // Ready once Flyway has migrated and the database answers (build-bruh-api#24)
      .withWaitStrategy(Wait.forHttp('/actuator/health/readiness', 8080).forStatusCode(200))
      .start()
    started.push(api)

    const ui = await fromImage(env.uiImage, 'ui')
      .withNetwork(network)
      .withEnvironment({BUILDZ_API: 'api'})
      .withExposedPorts(8080)
      .withWaitStrategy(Wait.forHttp('/', 8080).forStatusCode(200))
      .start()
    started.push(ui)

    process.env[stackEnv.baseUrl] = `http://${ui.getHost()}:${ui.getMappedPort(8080)}`
    process.env[stackEnv.apiUrl] = `http://${api.getHost()}:${api.getMappedPort(8080)}`
    process.env[stackEnv.dbHost] = db.getHost()
    process.env[stackEnv.dbPort] = String(db.getMappedPort(database.port))
    reportImages(database)
  } catch (error) {
    await stop(started)
    throw error
  }
  return () => stop(started)
}

/**
 * A container from the API's or the UI's image. Registry references (`ghcr.io/...`) are always pulled,
 * because tags like `main` move; local ones (`build-bruh-ui:dev`) are used as they are. Its log goes to
 * container-logs/<name>.log, which also explains a container that never gets ready.
 */
function fromImage(image: string, name: string): GenericContainer {
  return new GenericContainer(image)
    .withPlatform(PLATFORM)
    .withPullPolicy(isRegistryReference(image) ? PullPolicy.alwaysPull() : PullPolicy.defaultPolicy())
    .withStartupTimeout(STARTUP_TIMEOUT_MS)
    .withLogConsumer(stream => stream.pipe(createWriteStream(path.join(outDir, `${name}.log`))))
}

/** A reference whose first part is a registry host (`ghcr.io/...`, `localhost:5000/...`). */
function isRegistryReference(image: string): boolean {
  const first = image.split('/')[0]
  return image.includes('/') && (first.includes('.') || first.includes(':') || first === 'localhost')
}

/** Prints which images were tested, with their digests, and writes the same to container-logs/images.md. */
function reportImages(database: Database): void {
  const lines = [env.apiImage, env.uiImage, database.image].map(image => `- \`${image}\`: \`${digestOf(image)}\``)
  const heading = `Database: ${database.name} (\`TEST_DB=${env.testDb}\`)`
  const report = ['### Images under test', '', heading, '', ...lines, ''].join('\n')
  console.log(report)
  writeFileSync(path.join(outDir, 'images.md'), report)
}

/** The registry digest of a pulled image, or the local image ID for an image that was never pushed. */
function digestOf(image: string): string {
  const inspect = (format: string) =>
    execFileSync('docker', ['image', 'inspect', '--format', format, image], {encoding: 'utf8'}).trim()
  const repoDigest = inspect('{{join .RepoDigests " "}}').split(' ')[0]
  return repoDigest ? repoDigest.slice(repoDigest.indexOf('@') + 1) : inspect('{{.Id}}')
}

async function stop(started: (StartedTestContainer | StartedNetwork)[]): Promise<void> {
  for (const resource of started.reverse()) {
    await resource.stop()
  }
}
