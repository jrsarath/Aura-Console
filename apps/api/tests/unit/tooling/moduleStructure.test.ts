import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = path.resolve(__dirname, '../../../../..');
const MODULES_ROOT = path.resolve(__dirname, '../../../src/modules');
const SRC_ROOT = path.resolve(__dirname, '../../../src');

const MODULE_KINDS = new Set([
  'module',
  'routes',
  'controller',
  'service',
  'repository',
  'schema',
  'dto',
  'types',
  'errors',
  'mapper',
  'policy',
  'audit',
  'utils',
]);

const CAMEL_CASE_FILE = /^[a-z][a-zA-Z0-9]*(?:\.[a-z][a-zA-Z0-9]*)*\.(?:ts|tsx)$/;

const PROJECT_CODE_ROOTS = [
  'apps/api/src',
  'apps/api/scripts',
  'apps/api/tests',
  'apps/web/src',
  'apps/manufacturing-agent/src',
  'packages/contracts/src',
  'packages/matter-codec/src',
] as const;

/** Keep empty — all modules must obey the one-file-per-kind rule. */
const ALLOWED_EXCEPTIONS = new Set<string>([]);

function walkEntries(dir: string, skipDir?: string): Array<{ full: string; name: string; isDir: boolean }> {
  if (!fs.existsSync(dir)) return [];
  const results: Array<{ full: string; name: string; isDir: boolean }> = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (skipDir && full === skipDir) continue;
    results.push({ full, name: entry.name, isDir: entry.isDirectory() });
    if (entry.isDirectory()) {
      results.push(...walkEntries(full, skipDir));
    }
  }
  return results;
}

describe('Module structure & naming conventions (docs/engineering/module-development-guidelines.md)', () => {
  it('enforces camelCase (no kebab-case) inside all projects and uses apps/web/src/modules instead of features', () => {
    const violations: string[] = [];
    const uiDir = path.join(REPO_ROOT, 'apps/web/src/components/ui');

    if (fs.existsSync(path.join(REPO_ROOT, 'apps/web/src/features'))) {
      violations.push('apps/web/src/features must be named apps/web/src/modules');
    }

    for (const relRoot of PROJECT_CODE_ROOTS) {
      const absRoot = path.join(REPO_ROOT, relRoot);
      for (const item of walkEntries(absRoot, uiDir)) {
        const rel = path.relative(REPO_ROOT, item.full);
        if (item.name.includes('-')) {
          violations.push(`${rel}: kebab-case is forbidden inside projects (use camelCase)`);
        }
        if (!item.isDir && (item.name.endsWith('.ts') || item.name.endsWith('.tsx'))) {
          if (!CAMEL_CASE_FILE.test(item.name)) {
            violations.push(`${rel}: filename must be camelCase`);
          }
        }
      }
    }

    for (const item of walkEntries(SRC_ROOT)) {
      if (item.isDir) continue;
      const rel = path.relative(SRC_ROOT, item.full);
      if (item.name.endsWith('.test.ts') || item.name.endsWith('.spec.ts')) {
        violations.push(`${rel}: tests must live in tests/, not src/`);
      }
      if (rel.startsWith('scripts/')) {
        violations.push(`${rel}: scripts must live in scripts/, not src/`);
      }
    }

    expect(violations).toEqual([]);
  });

  it('enforces one file per kind named <module>.<kind>.ts inside each module', () => {
    if (!fs.existsSync(MODULES_ROOT)) return;

    const violations: string[] = [];

    for (const entry of fs.readdirSync(MODULES_ROOT, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const moduleName = entry.name;
      const moduleDir = path.join(MODULES_ROOT, moduleName);
      const seenKinds = new Map<string, string[]>();

      for (const fileEntry of fs.readdirSync(moduleDir, { withFileTypes: true })) {
        if (!fileEntry.isFile() || !fileEntry.name.endsWith('.ts')) continue;

        const rel = `${moduleName}/${fileEntry.name}`;
        if (ALLOWED_EXCEPTIONS.has(rel)) continue;

        const parts = fileEntry.name.slice(0, -3).split('.');
        if (parts.length < 2) continue;

        const kind = parts[parts.length - 1]!;
        if (!MODULE_KINDS.has(kind)) continue;

        const expectedName = `${moduleName}.${kind}.ts`;
        if (fileEntry.name !== expectedName) {
          violations.push(`${rel}: expected "${expectedName}" for kind "${kind}"`);
        }

        const list = seenKinds.get(kind) ?? [];
        list.push(fileEntry.name);
        seenKinds.set(kind, list);
      }

      for (const [kind, files] of seenKinds.entries()) {
        if (files.length > 1) {
          violations.push(`${moduleName}: multiple "${kind}" files found (${files.join(', ')})`);
        }
      }
    }

    expect(violations).toEqual([]);
  });
});
