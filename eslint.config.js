import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';

export default tseslint.config(
  {
    ignores: [
      'dist/**',
      'dist-play/**',
      'node_modules/**',
      'electron/**',
      'mobile/**',
      'release/**',
      'artifacts/**',
      'test-results/**',
      'playwright-report/**',
      // Google Apps Script paste-ins (Apps Script globals; not Node)
      'scripts/*-appscript.js',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  prettier,
  {
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
);
