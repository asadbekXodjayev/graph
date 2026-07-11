import base from '@graphforge/config/eslint';

export default [
  ...base,
  {
    rules: {
      // The Yjs doc is the source of truth; version/registry deps are intentional.
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
];
