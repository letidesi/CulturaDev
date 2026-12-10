import base from '@culturadev/config/eslint';
import next from '@next/eslint-plugin-next';
import { defineConfig, globalIgnores } from 'eslint/config';

export default defineConfig(
  base,
  next.configs['core-web-vitals'],
  globalIgnores(['next-env.d.ts', 'test-results/**', 'playwright-report/**']),
);
