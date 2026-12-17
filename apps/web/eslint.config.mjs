import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export const BUSINESS_MODULES = [
  'agent-credentials',
  'audit',
  'auth',
  'devices',
  'diagnostics',
  'downloads',
  'firmware-artifacts',
  'firmware-releases',
  'firmwares',
  'hardware-revisions',
  'label-templates',
  'manufacturing-batches',
  'manufacturing-profiles',
  'matter-identities',
  'ota-deployments',
  'products',
  'provisioning',
  'signing',
  'users',
];

const RELATIVE_IMPORT_PATTERN = {
  group: ['./*', '../*'],
  message: 'Use the @/ path alias instead of relative imports.',
};

const APP_IMPORT_PATTERN = {
  group: ['@/app', '@/app/*'],
  message: 'Dependencies flow one way: app -> modules -> shared, infrastructure, theme.',
};

const MODULES_IMPORT_PATTERN = {
  group: ['@/modules', '@/modules/*'],
  message: 'Generic layers (shared, infrastructure, theme) must not import from modules.',
};

const SHARED_IMPORT_PATTERN = {
  group: ['@/shared', '@/shared/*'],
  message: 'Infrastructure and theme layers must not import from shared.',
};

const INFRASTRUCTURE_IMPORT_PATTERN = {
  group: ['@/infrastructure', '@/infrastructure/*'],
  message: 'Theme layer must not import from infrastructure.',
};

const THEME_IMPORT_PATTERN = {
  group: ['@/theme', '@/theme/*'],
  message: 'Infrastructure layer must not import from theme.',
};

const APP_DEEP_MODULE_IMPORT_PATTERN = {
  group: ['@/modules/*/*', '!@/modules/*/routes', '!@/modules/*/mocks'],
  message: 'Modules are closed: app may import a module only via its public index.ts, routes/, or mocks/.',
};

function restrictImports(patterns) {
  return {
    'no-restricted-imports': ['error', { patterns }],
  };
}

export default tseslint.config(
  { ignores: ['dist/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      globals: globals.browser,
    },
    plugins: {
      'react-hooks': reactHooks,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      ...restrictImports([RELATIVE_IMPORT_PATTERN]),
    },
  },
  // App layer: may import modules only via public index.ts, routes/, or mocks/
  {
    files: ['src/app/**/*.{ts,tsx}', 'src/main.tsx'],
    rules: restrictImports([RELATIVE_IMPORT_PATTERN, APP_DEEP_MODULE_IMPORT_PATTERN]),
  },
  // Modules layer: one-way dependency (no @/app) and closed module boundaries (other modules via index.ts only)
  ...BUSINESS_MODULES.map((mod) => ({
    files: [`src/modules/${mod}/**/*.{ts,tsx}`],
    rules: restrictImports([
      RELATIVE_IMPORT_PATTERN,
      APP_IMPORT_PATTERN,
      {
        group: BUSINESS_MODULES.filter((other) => other !== mod).map((other) => `@/modules/${other}/*`),
        message: 'Modules are closed: import other modules only through their public index.ts.',
      },
    ]),
  })),
  // Shared layer: no app or modules
  {
    files: ['src/shared/**/*.{ts,tsx}'],
    rules: restrictImports([RELATIVE_IMPORT_PATTERN, APP_IMPORT_PATTERN, MODULES_IMPORT_PATTERN]),
  },
  // Infrastructure layer: no app, modules, shared, or theme
  {
    files: ['src/infrastructure/**/*.{ts,tsx}'],
    rules: restrictImports([
      RELATIVE_IMPORT_PATTERN,
      APP_IMPORT_PATTERN,
      MODULES_IMPORT_PATTERN,
      SHARED_IMPORT_PATTERN,
      THEME_IMPORT_PATTERN,
    ]),
  },
  // Theme layer: no app, modules, shared, or infrastructure
  {
    files: ['src/theme/**/*.{ts,tsx}'],
    rules: restrictImports([
      RELATIVE_IMPORT_PATTERN,
      APP_IMPORT_PATTERN,
      MODULES_IMPORT_PATTERN,
      SHARED_IMPORT_PATTERN,
      INFRASTRUCTURE_IMPORT_PATTERN,
    ]),
  },
);
