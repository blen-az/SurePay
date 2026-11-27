import js from '@eslint/js';
import ts from 'typescript-eslint';
export default [
  { ignores: ['**/.next/**', '**/.expo/**', '**/next-env.d.ts'] },
  js.configs.recommended,
  ...ts.configs.recommended,
  { files: ['scripts/**/*.mjs'], languageOptions: { globals: { process: 'readonly', console: 'readonly', Buffer: 'readonly', fetch: 'readonly', crypto: 'readonly', setTimeout: 'readonly', URL: 'readonly' } } },
];
