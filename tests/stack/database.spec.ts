import {env} from '../../support/env'
import {expect, test} from '../../support/fixtures'

// The database the suite resets is the one the API runs on: `TEST_DB` picks it (unset = mariadb).
const expectations = {
  mariadb: {version: /^12\.3\..*mariadb/i, notVersion: /^$/},
  mysql: {version: /^9\.7\./, notVersion: /mariadb/i},
  postgresql: {version: /^PostgreSQL 19(\.|\s)/, notVersion: /mariadb/i},
}
const expected = expectations[(process.env.TEST_DB ?? 'mariadb') as keyof typeof expectations] ?? expectations.mariadb

test.describe('the database under test', () => {
  // TC1
  test('runs on the database TEST_DB picks (MariaDB 12.3 by default, MySQL 9.7 for mysql, PostgreSQL 19 for postgresql)', async ({database}) => {
    const rows: {version: string}[] = await database.query('select version() as version')

    expect(rows[0].version).toMatch(expected.version)
    expect(rows[0].version).not.toMatch(expected.notVersion)
  })

  // TC2
  test.describe('with an unknown TEST_DB', () => {
    const original = process.env.TEST_DB

    test.beforeEach(() => {
      process.env.TEST_DB = 'oracle'
    })

    test.afterEach(() => {
      if (original === undefined) {
        delete process.env.TEST_DB
      } else {
        process.env.TEST_DB = original
      }
    })

    test('reading the database choice throws and names the allowed values', () => {
      expect(() => env.testDb).toThrow(/(?=.*mariadb)(?=.*mysql)(?=.*postgresql)/s)
    })
  })
})
