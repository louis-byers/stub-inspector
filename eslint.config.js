import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/dist/', '**/.terraform/'] },
  eslint.configs.recommended,
  tseslint.configs.strict,
  { rules: { 'no-param-reassign': ['error', { props: true }], 'prefer-const': 'error' } },
  {
    // Each edge function is a standalone script. Its handler is called by code the build adds.
    files: ['packages/edge/src/viewer-*.ts'],
    rules: { '@typescript-eslint/no-unused-vars': ['error', { varsIgnorePattern: '^handleViewer' }] },
  },
  {
    // The logger is the only code that may write to a Lambda's logs.
    files: ['services/**/*.ts'],
    ignores: ['services/api/src/logger.ts'],
    rules: { 'no-console': 'error' },
  },
  {
    files: ['apps/web/public/**/*.js'],
    languageOptions: { globals: { document: 'readonly', fetch: 'readonly', location: 'readonly' } },
  },
);
