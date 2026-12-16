import { ZodError } from 'zod';
import { createApi } from './app.js';
import { discoverOidc } from './auth/oidc.js';
import { createDatabase } from './db.js';
import { readSettings } from './settings.js';

async function main() {
  const settings = readSettings(process.env);
  const db = createDatabase(settings.DATABASE_URL);
  try {
    await db.query('SELECT 1 FROM auth_sessions LIMIT 0');
    await db.query('SELECT 1 FROM research_answers LIMIT 0');
    await db.query('SELECT shared_with_members FROM research_imports LIMIT 0');
    const oidc = await discoverOidc(settings);
    const app = await createApi(settings, db, oidc);
    await app.listen(settings.PORT, settings.HOST);

    const stop = async () => {
      try {
        await app.close();
      } finally {
        await db.close();
      }
    };
    process.once(
      'SIGTERM',
      () =>
        void stop().catch(() => {
          process.exitCode = 1;
        }),
    );
    process.once(
      'SIGINT',
      () =>
        void stop().catch(() => {
          process.exitCode = 1;
        }),
    );
  } catch (error) {
    await db.close();
    throw error;
  }
}

await main().catch((error: unknown) => {
  const hint =
    error instanceof ZodError
      ? ` Verifique ${error.issues.map((issue) => issue.path.join('.')).join(', ')}.`
      : ' Verifique PostgreSQL, migrações, configuração HTTPS e provedor OIDC.';
  process.stderr.write(`A API não pôde iniciar.${hint}\n`);
  process.exitCode = 1;
});
