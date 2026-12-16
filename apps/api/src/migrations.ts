import { readFile } from 'node:fs/promises';
import type { Database } from './db.js';

const migrations = ['001-auth', '002-imports', '003-share-research-results'];

export async function migrate(db: Database) {
  await db.transaction(async (sql) => {
    await sql.query('SELECT pg_advisory_xact_lock(621032318)');
    await sql.query(
      'CREATE TABLE IF NOT EXISTS schema_migrations (id text PRIMARY KEY)',
    );
    const applied = await sql.query<{ id: string }>(
      'SELECT id FROM schema_migrations',
    );
    const known = new Set(applied.rows.map(({ id }) => id));
    for (const migration of migrations) {
      if (known.has(migration)) continue;
      const schema = await readFile(
        new URL(`../migrations/${migration}.sql`, import.meta.url),
        'utf8',
      );
      for (const statement of schema
        .split(';')
        .map((part) => part.trim())
        .filter(Boolean)) {
        await sql.query(statement);
      }
      await sql.query('INSERT INTO schema_migrations (id) VALUES ($1)', [
        migration,
      ]);
    }
  });
}
