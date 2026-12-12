import {type DatabaseConnection} from '../../support/database'
import {expect, test} from '../../support/fixtures'

/** Every table but flyway_schema_history, and the ones among them that hold rows. */
async function readTables(database: DatabaseConnection): Promise<{tables: string[]; filled: string[]}> {
  const rows = await database.query<{name: string}>(
    `select table_name as name
     from information_schema.tables
     where table_schema = current_schema()
       and table_type = 'BASE TABLE'
       and table_name <> 'flyway_schema_history'
     order by table_name`,
  )
  const tables = rows.map(row => row.name)
  const filled: string[] = []
  for (const table of tables) {
    const counted = await database.query<{count: string}>(`select count(*) as count from "${table.replaceAll('"', '""')}"`)
    if (Number(counted[0].count) > 0) {
      filled.push(table)
    }
  }
  return {tables, filled}
}

// The two tests run in this order (one worker, file order): the second one starts after the first one left data behind.
test.describe('the empty start', () => {
  test('a test signs in alice and leaves rows behind', async ({signIn, database}) => {
    await signIn('alice')

    // The precondition of the next test: there is something to empty
    expect((await readTables(database)).filled).not.toEqual([])
  })

  // TC3
  test('the next test starts with every table but flyway_schema_history empty', async ({database}) => {
    const {tables, filled} = await readTables(database)

    expect(tables).not.toEqual([])
    expect(filled).toEqual([])
  })
})
