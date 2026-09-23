/*
 * Copyright 2024 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *      https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

/**
 * ESLint flat config for `@a2ui/agent-sdk`.
 *
 * This mirrors the monorepo `eslint.preset.mjs` (gts base + shared rule
 * relaxations). The rules are duplicated locally rather than importing the
 * root preset because this package is managed by pnpm, whose strict
 * isolation means the repo-root preset cannot resolve `gts` (the monorepo's
 * yarn setup hoists it to the root `node_modules`; pnpm does not).
 */
import gts from 'gts';

export default [
  ...gts,
  {
    rules: {
      // Decouple formatting from linting (rely strictly on Prettier for formatting)
      'prettier/prettier': 'off',
      // Common monorepo rule relaxations
      eqeqeq: ['error', 'always', {null: 'ignore'}],
      'no-undef': 'off',
    },
  },
  {
    files: ['**/*.ts', '**/*.tsx', '**/*.mts', '**/*.cts'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unsafe-function-type': 'off',
      '@typescript-eslint/no-floating-promises': 'off',
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
      '@typescript-eslint/ban-ts-comment': 'error',
    },
  },
  {
    ignores: [
      '**/dist/**',
      '**/lib/**',
      '**/node_modules/**',
      '**/.angular/**',
      '.wireit/**',
      '**/*.d.ts',
      '**/generated/**',
      '**/generated.ts',
    ],
  },
];
