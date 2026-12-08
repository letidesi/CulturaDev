import { execFileSync } from 'node:child_process';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));

function git(...args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trimEnd();
}

function run(program, args, failureMessage) {
  try {
    execFileSync(program, args, { cwd: root, stdio: 'inherit' });
  } catch {
    throw new Error(failureMessage);
  }
}

function assertCleanWorktree() {
  if (
    git('diff', '--name-only') ||
    git('ls-files', '--others', '--exclude-standard')
  ) {
    throw new Error(
      'Inclua as alterações revisadas no staging antes de publicar.',
    );
  }
}

function publish() {
  const [confirmation, message, ...extra] = process.argv.slice(2);
  if (confirmation !== '--reviewed' || !message?.trim() || extra.length) {
    throw new Error('Uso: pnpm publish:branch --reviewed "mensagem do commit"');
  }

  const branch = git('branch', '--show-current');
  if (!branch || ['main', 'master'].includes(branch)) {
    throw new Error('Execute a publicação em uma branch de trabalho.');
  }
  if (!process.env.npm_execpath) {
    throw new Error('Execute o comando pelo pnpm.');
  }

  assertCleanWorktree();
  const parent = git('rev-parse', 'HEAD');
  const stagedTree = git('write-tree');
  if (stagedTree === git('rev-parse', 'HEAD^{tree}')) {
    throw new Error(
      'Inclua as alterações revisadas no staging antes de publicar.',
    );
  }

  git('diff', '--cached', '--check');
  git('remote', 'get-url', '--push', 'origin');
  run(
    process.execPath,
    [process.env.npm_execpath, 'install', '--frozen-lockfile'],
    'A instalação com lockfile congelado falhou.',
  );
  run(
    process.execPath,
    [process.env.npm_execpath, 'verify'],
    'As verificações do monorepo falharam.',
  );

  assertCleanWorktree();
  if (
    git('branch', '--show-current') !== branch ||
    git('rev-parse', 'HEAD') !== parent ||
    git('write-tree') !== stagedTree
  ) {
    throw new Error(
      'A branch ou o staging mudou. Revise o diff antes de tentar novamente.',
    );
  }

  run('git', ['commit', '-m', message], 'O Git não conseguiu criar o commit.');
  const commit = git('rev-parse', 'HEAD');
  if (
    git('rev-parse', 'HEAD^{tree}') !== stagedTree ||
    git('rev-list', '--parents', '-1', 'HEAD') !== `${commit} ${parent}` ||
    git('branch', '--show-current') !== branch
  ) {
    throw new Error(
      'O commit local difere da versão verificada. Revise-o antes de publicar.',
    );
  }

  run(
    'git',
    [
      'push',
      '--set-upstream',
      'origin',
      `refs/heads/${branch}:refs/heads/${branch}`,
    ],
    `O commit ${commit} foi criado localmente. Corrija a falha do push e publique a branch ${branch}.`,
  );
}

try {
  publish();
} catch (error) {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
}
