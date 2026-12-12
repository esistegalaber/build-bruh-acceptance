import {expect, test} from '../../support/fixtures'

test.describe('the database under test', () => {
  // Guard: the throwaway database is PostgreSQL 18, named in one place (DB_IMAGE in support/stack.ts)
  test('runs on PostgreSQL 18', async ({database}) => {
    const rows = await database.query<{version: string}>('select version() as version')

    expect(rows[0].version).toMatch(/^PostgreSQL 18(\.|\s)/)
  })
})
