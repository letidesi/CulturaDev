import { z } from 'zod';
import { createDatabase } from './db.js';
import { migrate } from './migrations.js';

const schema = z.url({ protocol: /^postgres(?:ql)?$/ });
const url = schema.safeParse(process.env.DATABASE_URL);

if (!url.success) {
  process.stderr.write(
    'Configure DATABASE_URL antes de executar as migrações.\n',
  );
  process.exitCode = 1;
} else {
  const db = createDatabase(url.data);
  try {
    await migrate(db);
    process.stdout.write('Migrações aplicadas.\n');
  } catch {
    process.stderr.write(
      'A migração falhou. Verifique a conexão e as permissões do PostgreSQL.\n',
    );
    process.exitCode = 1;
  } finally {
    await db.close();
  }
}
