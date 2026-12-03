import {connectToDatabase} from '../../support/database'
import {env} from '../../support/env'
import {expect, test} from '../../support/fixtures'

const postgresql18 = /^PostgreSQL 18(\.|\s)/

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

/** Connects with `connectToDatabase()` and reads the server's version. */
async function readVersion(): Promise<string> {
  const connection = await connectToDatabase()
  try {
    const rows = await connection.query<{version: string}>('select version() as version')
    return rows[0].version
  } finally {
    await connection.end()
  }
}

test.describe('the database under test', () => {
  // TC1 (guard)
  test('runs on PostgreSQL 18 when TEST_DB is unset', async () => {
    const version = await withEnv({TEST_DB: undefined}, readVersion)

    expect(version).toMatch(postgresql18)
  })

  // TC2: a leftover TEST_DB (also under `npm run test:dev`, STACK=dev) doesn't change the database
  test('connectToDatabase() connects to PostgreSQL 18 although TEST_DB=mariadb is set', async () => {
    const version = await withEnv({STACK: 'dev', TEST_DB: 'mariadb'}, readVersion)

    expect(version).toMatch(postgresql18)
  })

  test.describe('the local database port', () => {
    const withoutPorts = {BB_DB_PORT: undefined, DB_PORT: undefined}
    const defaults: [string | undefined, number][] = [
      [undefined, 5432],
      ['postgresql', 5432],
      ['mariadb', 5432],
      ['mysql', 5432],
    ]

    for (const [testDb, port] of defaults) {
      test(`is ${port} without BB_DB_PORT and DB_PORT when a leftover TEST_DB is ${testDb ?? 'unset'}`, async () => {
        const actual = await withEnv({...withoutPorts, TEST_DB: testDb}, () => env.db.port)

        expect(actual).toBe(port)
      })
    }

    test('is DB_PORT when it is set', async () => {
      const actual = await withEnv({BB_DB_PORT: undefined, DB_PORT: '6543'}, () => env.db.port)

      expect(actual).toBe(6543)
    })
  })
})
