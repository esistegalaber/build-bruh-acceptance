import {readFile} from 'node:fs/promises'
import {connectToDatabase, resetDatabase} from '../../support/database'
import {env} from '../../support/env'
import {expect, test} from '../../support/fixtures'

/** The ids of the `build` rows data/testdata.sql inserts (not `build_number`, `build_label`, ...). */
async function testDataBuildIds(): Promise<number[]> {
  const sql = await readFile(env.testDataSql, 'utf8')
  const values = [...sql.matchAll(/insert\s+into\s+`?build`?\s*\([^)]*\)\s*values([^;]*);/gi)].flatMap(match => match[1])
  return values.flatMap(block => [...block.matchAll(/\(\s*(\d+)\s*,/g)].map(row => Number(row[1])))
}

test.describe('the test data', () => {
  // TC3: on PostgreSQL the file's explicit ids would leave the identity sequences behind and the next insert
  // would fail with a duplicate key
  test('a build created right after the reset gets an id past every build of the test data', async ({api}) => {
    const baseline = await testDataBuildIds()
    expect(baseline.length).toBeGreaterThan(0)

    const response = await api.post('/api/v1/builds/create', {
      data: {project: 'backend', branch: 'main', buildNumber: 11},
    })

    expect(response.status()).toBe(200)
    const created = (await response.json()) as {id: number}
    expect(created.id).toBeGreaterThan(Math.max(...baseline))
  })

  // TC3: a table a new API migration adds needs no line in data/testdata.sql
  test('the reset empties a table that data/testdata.sql does not name', async () => {
    const table = 'extra_table_without_delete'
    // A fresh connection: the first reset on a connection is the one that checks the tables
    const connection = await connectToDatabase()
    try {
      await connection.query(`create table ${table} (id integer primary key, name text)`)
      await connection.query(`insert into ${table} (id, name) values (1, 'left over')`)

      await expect(resetDatabase(connection)).resolves.toBeUndefined()

      const rows = await connection.query<{count: string}>(`select count(*) as count from ${table}`)
      expect(Number(rows[0].count)).toBe(0)
    } finally {
      await connection.query(`drop table if exists ${table}`)
      await connection.end()
    }
  })
})
