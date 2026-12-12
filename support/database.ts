import pg from 'pg'
import {env} from './env'

/** A connection to the API's PostgreSQL database. */
export interface DatabaseConnection {
  /** Runs one statement and returns its rows. */
  query: <T = Record<string, unknown>>(sql: string) => Promise<T[]>
  end(): Promise<void>
}

/** Connects to the API's PostgreSQL database (`env.db`), the throwaway container. */
export async function connectToDatabase(): Promise<DatabaseConnection> {
  const client = new pg.Client(env.db)
  await client.connect()
  return {
    query: async <T>(sql: string) => (await client.query(sql)).rows as T[],
    end: () => client.end(),
  }
}

/**
 * The empty start: one TRUNCATE of every table but `flyway_schema_history`, so a table a new build-bruh-api
 * migration adds needs no line anywhere. It restarts the identity sequences and cascades.
 *
 * It is one statement on purpose: a build created through the API makes the API insert its project and branch
 * rows asynchronously, and the TRUNCATE takes the locks of all tables at once, so no insert lands between two
 * tables and fails with a foreign-key violation.
 */
export async function emptyDatabase(connection: DatabaseConnection): Promise<void> {
  const tables = await tablesOf(connection.query)
  await connection.query(`TRUNCATE ${tables.map(quoteIdentifier).join(', ')} RESTART IDENTITY CASCADE`)
}

function quoteIdentifier(name: string): string {
  return `"${name.replaceAll('"', '""')}"`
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
