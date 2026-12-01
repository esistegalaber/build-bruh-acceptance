import {readFile} from 'node:fs/promises'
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
})
