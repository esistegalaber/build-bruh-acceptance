import {readFile} from 'node:fs/promises'
import mariadb from 'mariadb'
import pg from 'pg'
import {env} from './env'

/**
 * A connection to the API's database, whichever database `TEST_DB` picks (build-bruh-acceptance#32). What
 * differs per database lives with its implementation, not in `if` branches around the callers.
 */
export interface DatabaseConnection {
  /** Runs one statement and returns its rows. */
  query: <T = Record<string, unknown>>(sql: string) => Promise<T[]>
  /** The SQL expression for the schema the tables live in: what `information_schema.table_schema` is compared with. */
  readonly currentSchema: string
  /** Brings the database back to the test data (the text of data/testdata.sql). */
  reset(testData: string): Promise<void>
  end(): Promise<void>
}

/**
 * A connection to the API's database that can run testdata.sql in one query. `test:dev` (`STACK=dev`) ignores
 * TEST_DB and always uses the `mariadb` driver: the local dev database is MariaDB or MySQL.
 */
export function connectToDatabase(): Promise<DatabaseConnection> {
  return process.env.STACK !== 'dev' && env.testDb === 'postgresql' ? connectToPostgres() : connectToMariaDb()
}

/** MariaDB and MySQL: the `mariadb` driver serves both. testdata.sql deletes the rows itself. */
async function connectToMariaDb(): Promise<DatabaseConnection> {
  const connection = await mariadb.createConnection({...env.db, multipleStatements: true})
  return {
    currentSchema: 'database()',
    query: <T>(sql: string) => connection.query<T[]>(sql),
    reset: async testData => {
      await connection.query(testData)
    },
    end: () => connection.end(),
  }
}

/**
 * PostgreSQL. The reset is one query, so one transaction: a TRUNCATE of every table, the test data, and the
 * identity sequences moved past the ids the file inserted.
 *
 * - A build created through the API makes the API insert its project and branch rows asynchronously. Such an
 *   insert between the file's `delete from branch` and `delete from project` would fail the reset with a
 *   foreign-key violation. The TRUNCATE takes the locks of all tables at once and holds them until the commit,
 *   so no insert lands in between (the file's deletes then find empty tables).
 * - The file inserts explicit ids, which leave the identity sequences behind: the next row the API creates
 *   would fail with a duplicate key.
 */
async function connectToPostgres(): Promise<DatabaseConnection> {
  const client = new pg.Client(env.db)
  await client.connect()
  let truncate: Promise<string> | undefined
  const query = async <T>(sql: string) => (await client.query(sql)).rows as T[]
  const currentSchema = 'current_schema()'
  return {
    currentSchema,
    query,
    reset: async testData => {
      truncate ??= tablesOf(query, currentSchema).then(tables => `TRUNCATE ${tables.map(quoteIdentifier).join(', ')} CASCADE;`)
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

let testData: Promise<string> | undefined
const checkedConnections = new WeakSet<DatabaseConnection>()

/**
 * Brings the API's database back to this repo's data/testdata.sql: it deletes all rows and inserts the
 * test data with fixed IDs, so it can run again and again. On MariaDB and MySQL the AUTO_INCREMENT counters
 * stay where they are, so rows the API creates get unpredictable IDs.
 *
 * The first reset on a connection checks that the file empties every table (see assertEmptiesAllTables).
 */
export async function resetDatabase(connection: DatabaseConnection): Promise<void> {
  testData ??= readFile(env.testDataSql, 'utf8')
  const sql = await testData
  if (!checkedConnections.has(connection)) {
    await assertEmptiesAllTables(connection, sql)
    checkedConnections.add(connection)
  }
  await connection.reset(sql)
}

/** Every base table in the schema except Flyway's history. */
async function tablesOf(query: DatabaseConnection['query'], currentSchema: string): Promise<string[]> {
  const rows = await query<{name: string}>(
    `select table_name as name
     from information_schema.tables
     where table_schema = ${currentSchema}
       and table_type = 'BASE TABLE'
       and table_name <> 'flyway_schema_history'`,
  )
  return rows.map(row => row.name)
}

/**
 * Fails when a table in the schema has no `delete from` in testdata.sql. Such a table (for example one
 * a new build-bruh-api migration adds) would keep the rows tests create, and a later test would see them
 * on MariaDB and MySQL. (PostgreSQL empties it anyway; the file's list stays complete for all three.)
 */
async function assertEmptiesAllTables(connection: DatabaseConnection, sql: string): Promise<void> {
  const tables = await tablesOf(connection.query, connection.currentSchema)
  const emptied = deletedTables(sql)
  const missing = tables.filter(name => !emptied.has(name.toLowerCase())).sort()
  if (missing.length > 0) {
    throw new Error(`testdata.sql doesn't empty: ${missing.join(', ')}. Add a delete for each, in FK-safe order.`)
  }
}

/** The tables the script's `delete from <table>` statements empty, in lower case, ignoring `--` comments. */
function deletedTables(sql: string): Set<string> {
  const withoutComments = sql.replace(/--.*$/gm, '')
  const tables = [...withoutComments.matchAll(/\bdelete\s+from\s+(\w+)/gi)].map(match => match[1].toLowerCase())
  return new Set(tables)
}
