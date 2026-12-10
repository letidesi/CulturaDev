import { readFile } from 'node:fs/promises';
import type { Database } from './db.js';

const migration = '001-auth';

export async function migrate(db: Database) {
  const schema = await readFile(
    new URL('../migrations/001-auth.sql', import.meta.url),
    'utf8',
  );

  await db.transaction(async (sql) => {
    await sql.query('SELECT pg_advisory_xact_lock(621032318)');
    await sql.query(
      'CREATE TABLE IF NOT EXISTS schema_migrations (id text PRIMARY KEY)',
    );
    const applied = await sql.query(
      'SELECT id FROM schema_migrations WHERE id = $1',
      [migration],
    );
    if (applied.rows.length) return;
    for (const statement of schema
      .split(';')
      .map((part) => part.trim())
      .filter(Boolean)) {
      await sql.query(statement);
    }
    await sql.query('INSERT INTO schema_migrations (id) VALUES ($1)', [
      migration,
    ]);
  });
}
