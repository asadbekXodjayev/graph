import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';
import globals from 'globals';

/**
 * Shared flat ESLint config for GraphForge packages.
 * Extend per package: `export default [...base, { ...overrides }]`.
 */
export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/.next/**',
      '**/node_modules/**',
      '**/coverage/**',
      '**/.turbo/**',
      '**/*.config.{js,cjs,mjs,ts}',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      globals: { ...globals.node, ...globals.browser },
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'inline-type-imports' },
      ],
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-explicit-any': 'warn',
      // House rule: no emoji in source (design mandate). Covers common ranges.
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "Literal[value=/[\\u{1F000}-\\u{1FAFF}\\u{2600}-\\u{27BF}\\u{1F300}-\\u{1F9FF}]/u]",
          message: 'No emoji in source — use the icon registry (Lucide/Phosphor/Heroicons).',
        },
      ],
    },
  },
  prettier,
);
