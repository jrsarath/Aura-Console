import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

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

const KEBAB_CASE_TS = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\.[a-z0-9]+(?:-[a-z0-9]+)*)*\.ts$/;

/** Keep empty — all modules must obey the one-file-per-kind rule. */
const ALLOWED_EXCEPTIONS = new Set<string>([]);

function walkTsFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkTsFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.ts')) {
      results.push(full);
    }
  }
  return results;
}

describe('Module structure & naming conventions (docs/engineering/module-development-guidelines.md)', () => {
  it('enforces kebab-case filenames and keeps tests/scripts out of apps/api/src', () => {
    const violations: string[] = [];
    for (const file of walkTsFiles(SRC_ROOT)) {
      const name = path.basename(file);
      const rel = path.relative(SRC_ROOT, file);
      if (!KEBAB_CASE_TS.test(name)) {
        violations.push(`${rel}: not kebab-case`);
      }
      if (name.endsWith('.test.ts') || name.endsWith('.spec.ts')) {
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
