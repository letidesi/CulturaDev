import pg from 'pg';
import type { QueryResultRow } from 'pg';

export interface Sql {
  query<Row extends QueryResultRow>(
    statement: string,
    params?: unknown[],
  ): Promise<{ rows: Row[] }>;
}

export interface Database extends Sql {
  transaction<Result>(work: (sql: Sql) => Promise<Result>): Promise<Result>;
}

export function createDatabase(connectionString: string) {
  const pool = new pg.Pool({
    connectionString,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 30000,
  });

  pool.on('error', () => {
    process.stderr.write('An idle PostgreSQL connection failed.\n');
  });

  return {
    query: <Row extends QueryResultRow>(
      statement: string,
      params?: unknown[],
    ) => pool.query<Row>(statement, params),
    async transaction<Result>(work: (sql: Sql) => Promise<Result>) {
      const client = await pool.connect();
      let discard = false;
      try {
        await client.query('BEGIN');
        const result = await work(client);
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {
          discard = true;
        });
        throw error;
      } finally {
        client.release(discard);
      }
    },
    close: () => pool.end(),
  };
}
