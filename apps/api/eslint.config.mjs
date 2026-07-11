import base from '@graphforge/config/eslint';

export default [
  ...base,
  {
    rules: {
      // Nest DI needs runtime type imports (reflect-metadata) — do not force `import type`.
      '@typescript-eslint/consistent-type-imports': 'off',
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
];
