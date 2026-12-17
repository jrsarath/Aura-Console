import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const WEB_ROOT = path.resolve(__dirname, '../../..');
const SRC_ROOT = path.join(WEB_ROOT, 'src');
const MODULES_ROOT = path.join(SRC_ROOT, 'modules');
const ESLINT_CONFIG_PATH = path.join(WEB_ROOT, 'eslint.config.mjs');

const TOP_LEVEL_SRC_DIRS = new Set(['app', 'modules', 'shared', 'infrastructure', 'theme', 'assets']);
const TOP_LEVEL_SRC_FILES = new Set(['main.tsx']);

const MODULE_ROLE_DIRS = new Set([
  'routes',
  'pages',
  'components',
  'layouts',
  'api',
  'types',
  'schemas',
  'hooks',
  'context',
  'utils',
  'styles',
  'mocks',
]);

const KEBAB_CASE = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const PASCAL_CASE = /^[A-Z][a-zA-Z0-9]*$/;
const CAMEL_CASE = /^[a-z][a-zA-Z0-9]*$/;
const FORBIDDEN_DOTTED_ROLES = /\.(schema|api|queries|mapper|model|store|handlers|fixtures|styles\.tsx)$/i;

function walk(dir: string): Array<{ full: string; rel: string; name: string; isDir: boolean }> {
  if (!fs.existsSync(dir)) return [];
  const results: Array<{ full: string; rel: string; name: string; isDir: boolean }> = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(SRC_ROOT, full);
    results.push({ full, rel, name: entry.name, isDir: entry.isDirectory() });
    if (entry.isDirectory()) {
      results.push(...walk(full));
    }
  }
  return results;
}

describe('Frontend file structure & naming conventions (apps/web)', () => {
  it('enforces the top-level src/ layout and forbids tests inside src/', () => {
    const violations: string[] = [];

    for (const entry of fs.readdirSync(SRC_ROOT, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (!TOP_LEVEL_SRC_DIRS.has(entry.name)) {
          violations.push(`src/${entry.name}: unexpected top-level directory`);
        }
      } else if (!TOP_LEVEL_SRC_FILES.has(entry.name)) {
        violations.push(`src/${entry.name}: unexpected top-level file`);
      }
    }

    for (const item of walk(SRC_ROOT)) {
      if (!item.isDir && /\.(test|spec)\.(ts|tsx)$/.test(item.name)) {
        violations.push(`src/${item.rel}: tests must live in tests/, not src/`);
      }
    }

    expect(violations).toEqual([]);
  });

  it('enforces kebab-case module folders, allowed role folders, and ESLint BUSINESS_MODULES sync', () => {
    const violations: string[] = [];
    const eslintConfig = fs.readFileSync(ESLINT_CONFIG_PATH, 'utf8');
    const moduleEntries = fs.readdirSync(MODULES_ROOT, { withFileTypes: true }).filter((e) => e.isDirectory());

    for (const modEntry of moduleEntries) {
      const modName = modEntry.name;
      if (!KEBAB_CASE.test(modName)) {
        violations.push(`src/modules/${modName}: module folder must be kebab-case`);
      }
      if (!eslintConfig.includes(`'${modName}'`)) {
        violations.push(`src/modules/${modName}: missing from BUSINESS_MODULES in eslint.config.mjs`);
      }

      const modDir = path.join(MODULES_ROOT, modName);
      for (const child of fs.readdirSync(modDir, { withFileTypes: true })) {
        if (child.isDirectory()) {
          if (!MODULE_ROLE_DIRS.has(child.name)) {
            violations.push(`src/modules/${modName}/${child.name}: disallowed module folder`);
          }
        } else if (child.name !== 'index.ts' && child.name !== 'README.md') {
          violations.push(`src/modules/${modName}/${child.name}: only index.ts and README.md allowed at module root`);
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it('enforces PascalCase component/page/layout/provider folders with Name.tsx + index.ts and camelCase for other files', () => {
    const violations: string[] = [];
    const uiRoot = path.join(SRC_ROOT, 'shared', 'components', 'ui');

    for (const item of walk(SRC_ROOT)) {
      if (item.full === uiRoot || item.full.startsWith(`${uiRoot}${path.sep}`)) {
        continue;
      }

      const segments = item.rel.split(path.sep);
      const parentDir = (segments.length >= 2 ? segments[segments.length - 2] : '') ?? '';

      // Component / layout / page / context provider folder checks
      if (item.isDir && (parentDir === 'components' || parentDir === 'layouts' || parentDir === 'pages' || parentDir === 'context')) {
        if (!PASCAL_CASE.test(item.name)) {
          violations.push(`src/${item.rel}: folder must be PascalCase`);
          continue;
        }
        if (parentDir === 'pages' && !item.name.endsWith('Page')) {
          violations.push(`src/${item.rel}: page folder must end with Page`);
        }
        if (parentDir === 'context' && !item.name.endsWith('Provider')) {
          violations.push(`src/${item.rel}: context provider folder must end with Provider`);
        }
        if (!fs.existsSync(path.join(item.full, `${item.name}.tsx`))) {
          violations.push(`src/${item.rel}: missing ${item.name}.tsx`);
        }
        if (!fs.existsSync(path.join(item.full, 'index.ts'))) {
          violations.push(`src/${item.rel}: missing index.ts`);
        }
      }

      // File casing checks
      if (!item.isDir && (item.name.endsWith('.ts') || item.name.endsWith('.tsx'))) {
        if (item.name === 'index.ts' || item.name === 'main.tsx') continue;

        const baseBeforeFirstDot = item.name.split('.')[0] ?? '';

        if (FORBIDDEN_DOTTED_ROLES.test(item.name)) {
          violations.push(`src/${item.rel}: role words must be part of the camelCase name, not dotted`);
        }

        const isFolderEntryComponent = item.name === `${parentDir}.tsx` && PASCAL_CASE.test(parentDir);
        const isViewComponent = parentDir === 'views' && item.name.endsWith('.tsx') && PASCAL_CASE.test(baseBeforeFirstDot);

        if (isFolderEntryComponent || isViewComponent) {
          if (!PASCAL_CASE.test(baseBeforeFirstDot)) {
            violations.push(`src/${item.rel}: component/view file must be PascalCase`);
          }
        } else if (!CAMEL_CASE.test(baseBeforeFirstDot)) {
          violations.push(`src/${item.rel}: non-component file must be camelCase before the first dot`);
        }
      }
    }

    expect(violations).toEqual([]);
  });
});
