import {connectToDatabase} from '../../support/database'
import {env} from '../../support/env'
import {expect, test} from '../../support/fixtures'

// The database the suite resets is the one the API runs on: `TEST_DB` picks it (unset = postgresql).
const expectations = {
  mariadb: {version: /^12\.3\..*mariadb/i, notVersion: /^$/},
  mysql: {version: /^9\.7\./, notVersion: /mariadb/i},
  postgresql: {version: /^PostgreSQL 18(\.|\s)/, notVersion: /mariadb/i},
}
const expected = expectations[(process.env.TEST_DB ?? 'postgresql') as keyof typeof expectations] ?? expectations.postgresql
const postgresql19 = /^PostgreSQL 19(\.|\s)/

/** Runs `action` with the variables set (`undefined` = removed) and puts them back afterwards. */
async function withEnv<T>(variables: Record<string, string | undefined>, action: () => Promise<T> | T): Promise<T> {
  const originals = Object.fromEntries(Object.keys(variables).map(name => [name, process.env[name]]))
  const apply = (values: Record<string, string | undefined>) => {
    for (const [name, value] of Object.entries(values)) {
      if (value === undefined) {
        delete process.env[name]
      } else {
        process.env[name] = value
      }
    }
  }
  apply(variables)
  try {
    return await action()
  } finally {
    apply(originals)
  }
}

test.describe('the database under test', () => {
  // TC1: the run's own TEST_DB is unset locally (expected is PostgreSQL 18 then); in CI every job sets it
  test('runs on PostgreSQL 18 when TEST_DB is unset', async ({database}) => {
    const rows: {version: string}[] = await database.query('select version() as version')

    expect(rows[0].version).toMatch(expected.version)
    await expect(withEnv({TEST_DB: undefined}, () => env.testDb)).resolves.toBe('postgresql')
  })

  // TC2: as each CI job sets TEST_DB
  test('runs on the database TEST_DB picks: PostgreSQL 18, MariaDB 12.3 or MySQL 9.7, never PostgreSQL 19', async ({database}) => {
    const rows: {version: string}[] = await database.query('select version() as version')

    expect(rows[0].version).toMatch(expected.version)
    expect(rows[0].version).not.toMatch(expected.notVersion)
    expect(rows[0].version).not.toMatch(postgresql19)
  })

  // TC3: `npm run test:dev` resets the database TEST_DB names, with the driver that fits it
  test('connectToDatabase() under STACK=dev connects to the database TEST_DB names', async () => {
    const version = await withEnv({STACK: 'dev'}, async () => {
      const connection = await connectToDatabase()
      try {
        const rows = await connection.query<{version: string}>('select version() as version')
        return rows[0].version
      } finally {
        await connection.end()
      }
    })

    expect(version).toMatch(expected.version)
    expect(version).not.toMatch(expected.notVersion)
  })

  // TC4
  test.describe('the local database port', () => {
    const withoutPorts = {BB_DB_PORT: undefined, DB_PORT: undefined}
    const defaults: [string | undefined, number][] = [
      [undefined, 5432],
      ['postgresql', 5432],
      ['mariadb', 3306],
      ['mysql', 3306],
    ]

    for (const [testDb, port] of defaults) {
      test(`is ${port} without BB_DB_PORT and DB_PORT when TEST_DB is ${testDb ?? 'unset'}`, async () => {
        const actual = await withEnv({...withoutPorts, TEST_DB: testDb}, () => env.db.port)

        expect(actual).toBe(port)
      })
    }

    test('is DB_PORT when it is set', async () => {
      const actual = await withEnv({BB_DB_PORT: undefined, DB_PORT: '6543'}, () => env.db.port)

      expect(actual).toBe(6543)
    })
  })

  // TC5 (guard)
  test('reading the database choice throws for an unknown TEST_DB and names the allowed values', async () => {
    const read = () => withEnv({TEST_DB: 'oracle'}, () => env.testDb)

    await expect(read()).rejects.toThrow(/(?=.*mariadb)(?=.*mysql)(?=.*postgresql)/s)
  })
})
