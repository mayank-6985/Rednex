import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import boundaries from 'eslint-plugin-boundaries';

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/.next/**',
      '**/coverage/**',
      'apps/api/next-env.d.ts',
      'Frontend/**',
      'Photos/**',
      'playwright-report/**',
      'test-results/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: {
      boundaries,
    },
    settings: {
      'boundaries/elements': [
        { type: 'contracts', pattern: 'packages/contracts/src/**' },
        { type: 'web-app', pattern: 'apps/web/src/app/**' },
        { type: 'web-feature-component', pattern: 'apps/web/src/features/*/components/**' },
        { type: 'web-feature-hook', pattern: 'apps/web/src/features/*/hooks/**' },
        { type: 'web-feature-service', pattern: 'apps/web/src/features/*/services/**' },
        { type: 'web-feature-schema', pattern: 'apps/web/src/features/*/schemas/**' },
        { type: 'web-shared-api', pattern: 'apps/web/src/shared/api/**' },
        { type: 'web-shared', pattern: 'apps/web/src/shared/**' },
        { type: 'api-route', pattern: 'apps/api/app/api/**' },
        { type: 'api-middleware', pattern: 'apps/api/src/middleware/**' },
        { type: 'api-service', pattern: 'apps/api/src/services/**' },
        { type: 'api-repository', pattern: 'apps/api/src/repositories/**' },
        { type: 'api-core', pattern: 'apps/api/src/{config,db,lib}/**' },
      ],
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'inline-type-imports' },
      ],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      'boundaries/element-types': [
        'error',
        {
          default: 'allow',
          rules: [
            {
              from: ['contracts'],
              disallow: [
                'web-app',
                'web-feature-component',
                'web-feature-hook',
                'web-feature-service',
                'web-shared',
                'api-route',
                'api-service',
                'api-repository',
              ],
            },
            {
              from: ['web-feature-component'],
              disallow: [
                'web-feature-service',
                'web-shared-api',
                'api-route',
                'api-service',
                'api-repository',
              ],
            },
            {
              from: ['web-feature-hook'],
              disallow: ['web-feature-component', 'web-shared-api'],
            },
            {
              from: ['web-feature-service'],
              disallow: ['web-feature-component', 'web-feature-hook', 'web-app'],
            },
            {
              from: ['api-route'],
              disallow: ['api-repository'],
            },
            {
              from: ['api-service'],
              disallow: ['api-route', 'api-middleware'],
            },
            {
              from: ['api-repository'],
              disallow: ['api-route', 'api-middleware', 'api-service'],
            },
          ],
        },
      ],
    },
  },
  {
    files: ['**/*.{js,mjs,cjs}', '**/*.config.{ts,js,mjs,cjs}'],
    ...tseslint.configs.disableTypeChecked,
  },
  {
    files: ['**/*.{cjs,mjs}'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
  },
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    languageOptions: {
      globals: {
        ...globals.browser,
      },
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
      'jsx-a11y': jsxA11y,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      ...jsxA11y.flatConfigs.strict.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },
  {
    files: [
      'apps/web/src/features/*/components/**/*.{ts,tsx}',
      'apps/web/src/shared/components/**/*.{ts,tsx}',
    ],
    rules: {
      'no-restricted-globals': [
        'error',
        {
          name: 'fetch',
          message: 'Components must never call fetch directly. Use feature hooks instead.',
        },
      ],
    },
  },
  {
    files: ['apps/web/src/features/*/services/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'react', message: 'Service files must remain framework-agnostic (no React).' },
            {
              name: '@tanstack/react-query',
              message:
                'Service files must remain plain async functions without TanStack Query hooks.',
            },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        {
          name: 'fetch',
          message: 'Service files must call shared apiClient instead of raw fetch.',
        },
      ],
    },
  },
  {
    files: ['apps/api/**/*.{ts,tsx}'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
  },
  {
    files: ['**/*.test.{ts,tsx}', '**/*.spec.{ts,tsx}', '**/tests/**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/no-unsafe-return': 'off',
      '@typescript-eslint/unbound-method': 'off',
    },
  },
);
