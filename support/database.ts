import {readFile} from 'node:fs/promises'
import pg from 'pg'
import {env} from './env'

/** A connection to the API's PostgreSQL database. */
export interface DatabaseConnection {
  /** Runs one statement and returns its rows. */
  query: <T = Record<string, unknown>>(sql: string) => Promise<T[]>
  /** Brings the database back to the test data (the text of data/testdata.sql). */
  reset(testData: string): Promise<void>
  end(): Promise<void>
}

/**
 * Connects to the API's PostgreSQL database (`env.db`): the throwaway container, or with `test:dev`
 * (`STACK=dev`) the local one. The reset is one query, so one transaction: a TRUNCATE of every table, the
 * test data, and the identity sequences moved past the ids the file inserted.
 *
 * - A build created through the API makes the API insert its project and branch rows asynchronously. Such an
 *   insert between the reset's steps would fail it with a foreign-key violation. The TRUNCATE takes the locks
 *   of all tables at once and holds them until the commit, so no insert lands in between.
 * - The file inserts explicit ids, which leave the identity sequences behind: the next row the API creates
 *   would fail with a duplicate key.
 */
export async function connectToDatabase(): Promise<DatabaseConnection> {
  const client = new pg.Client(env.db)
  await client.connect()
  let truncate: Promise<string> | undefined
  const query = async <T>(sql: string) => (await client.query(sql)).rows as T[]
  return {
    query,
    reset: async testData => {
      truncate ??= tablesOf(query).then(tables => `TRUNCATE ${tables.map(quoteIdentifier).join(', ')} CASCADE;`)
      // The simple query protocol (no parameters) runs all statements in one implicit transaction
      await client.query(`${await truncate}\n${testData}\n${RESET_IDENTITY_SEQUENCES}`)
    },
    end: () => client.end(),
  }
}

/** Every identity column's sequence goes past the column's maximum, so the next insert gets a fresh id. */
const RESET_IDENTITY_SEQUENCES = `
DO $$
DECLARE
  col record;
BEGIN
  FOR col IN
    SELECT table_schema, table_name, column_name
    FROM information_schema.columns
    WHERE table_schema = current_schema() AND is_identity = 'YES'
  LOOP
    EXECUTE format(
      'SELECT setval(pg_get_serial_sequence(%L, %L), coalesce(max(%I), 0) + 1, false) FROM %I.%I',
      format('%I.%I', col.table_schema, col.table_name), col.column_name, col.column_name,
      col.table_schema, col.table_name);
  END LOOP;
END $$;
`

function quoteIdentifier(name: string): string {
  return `"${name.replaceAll('"', '""')}"`
}

/**
 * STUB (task 02-journey-stack): the empty start, still a no-op. Will run one TRUNCATE of every table but flyway_schema_history
 * (RESTART IDENTITY, CASCADE) and no test data.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function emptyDatabase(connection: DatabaseConnection): Promise<void> {
  return Promise.resolve()
}

let testData: Promise<string> | undefined

/**
 * Brings the API's database back to this repo's data/testdata.sql: it empties every table (so a table a new
 * build-bruh-api migration adds needs no line anywhere) and inserts the test data with fixed IDs, so it can
 * run again and again. The identity sequences are moved past those IDs.
 */
export async function resetDatabase(connection: DatabaseConnection): Promise<void> {
  testData ??= readFile(env.testDataSql, 'utf8')
  await connection.reset(await testData)
}

/** Every base table in the schema except Flyway's history. */
async function tablesOf(query: DatabaseConnection['query']): Promise<string[]> {
  const rows = await query<{name: string}>(
    `select table_name as name
     from information_schema.tables
     where table_schema = current_schema()
       and table_type = 'BASE TABLE'
       and table_name <> 'flyway_schema_history'`,
  )
  return rows.map(row => row.name)
}
