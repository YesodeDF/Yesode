import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', '**/dist', '**/api/**']),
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
  },
  {
    files: ['apps/site/src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          '@neondatabase/*',
          '@upstash/*',
          '**/apps/labs/**',
          '**/apps/console/**',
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
        ],
      }],
    },
  },
])
