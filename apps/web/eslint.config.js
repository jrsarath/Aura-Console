import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/**
 * Flat ESLint configuration.
 *
 * The type-checker already covers types and unused locals; these rules add the things it cannot see:
 * React hook dependency correctness, and a guard against editing the generated shadcn primitives in
 * `components/ui` (which are replaced wholesale when a component is re-added from the registry).
 */
export default tseslint.config(
  { ignores: ['dist', 'coverage', 'node_modules'] },

  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: {
      ecmaVersion: 2022,
      globals: { ...globals.browser },
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      // Server messages are rendered as text; nothing here inserts raw HTML.
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': ['error', { prefer: 'type-imports' }],
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'no-console': 'error',
    },
  },

  {
    // Generated primitives: never hand-edited, so lint them only for genuine errors.
    files: ['src/components/ui/**/*.tsx'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },

  {
    // Tests and the harness may stub globals and log.
    files: ['src/**/*.test.{ts,tsx}', 'src/test/**/*.{ts,tsx}'],
    rules: {
      'no-console': 'off',
    },
  },

  {
    /**
     * Modules that legitimately export a component alongside other values: a route table with its
     * factory, and a provider with its hooks. Fast refresh is coarser for these files, which is an
     * acceptable trade for not splitting them artificially.
     */
    files: ['src/routes/**/*.tsx', 'src/components/providers/**/*.tsx', 'src/components/ui/**/*.tsx'],
    rules: {
      'react-refresh/only-export-components': 'off',
    },
  },
);
