import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', '**/dist', '**/dist-ssr', '**/api/**']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/no-explicit-any': 'warn',
      'react-refresh/only-export-components': 'warn',
      'react-hooks/set-state-in-effect': 'warn',
    },
  },
  // Boundary rules between apps
  {
    files: ['apps/site/src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          '@neondatabase/*',
          '@upstash/*',
          '**/apps/labs/**',
          '**/apps/console/**',
          '**/apps/portal/**',
        ],
      }],
    },
  },
  {
    files: ['apps/labs/src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          '@neondatabase/*',
          '@upstash/*',
          'resend',
          '**/apps/site/**',
          '**/apps/console/**',
          '**/apps/portal/**',
        ],
      }],
    },
  },
  {
    files: ['apps/console/src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          '**/apps/site/**',
          '**/apps/labs/**',
          '**/apps/portal/**',
        ],
      }],
    },
  },
  {
    files: ['apps/portal/src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          '**/apps/site/**',
          '**/apps/labs/**',
          '**/apps/console/**',
        ],
      }],
    },
  },
  {
    files: ['packages/shared/src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          '@neondatabase/*',
          '@upstash/*',
          'resend',
          '**/apps/site/**',
          '**/apps/labs/**',
          '**/apps/console/**',
          '**/apps/portal/**',
        ],
      }],
    },
  },
  // Clean Architecture / DDD layer guardrails
  {
    files: ['**/domain/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          '@neondatabase/*',
          '@upstash/*',
          'resend',
          '@playwright/*',
          '@vercel/node',
          'react',
          'react-dom',
          '**/infrastructure/**',
          '**/application/**',
          '**/presentation/**',
        ],
      }],
    },
  },
  {
    files: ['**/application/**/*.{ts,tsx}'],
    ignores: ['apps/console/src/observatory/application/ObservatoryContainer.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          '@neondatabase/*',
          '@upstash/*',
          'resend',
          '@vercel/node',
          'react',
          'react-dom',
        ],
      }],
    },
  },
])
