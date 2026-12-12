import {connectToDatabase} from '../../support/database'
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

  // TC2: a leftover TEST_DB doesn't change the database
  test('connectToDatabase() connects to PostgreSQL 18 although TEST_DB=mariadb is set', async () => {
    const version = await withEnv({TEST_DB: 'mariadb'}, readVersion)

    expect(version).toMatch(postgresql18)
  })
})
