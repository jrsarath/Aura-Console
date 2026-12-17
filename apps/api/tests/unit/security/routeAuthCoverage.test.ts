import 'reflect-metadata';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const MODULES_ROOT = path.resolve(__dirname, '../../../src/modules');

const SELF_AUTH_CONTROLLERS = new Set(['auth.controller.ts']);

function findControllers(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      findControllers(full, out);
    } else if (entry.name.endsWith('.controller.ts')) {
      out.push(full);
    }
  }
  return out;
}

describe('Phase R2 Security Audit: 100% Admin RBAC Coverage & Surface Isolation', () => {
  it('ensures every /api/admin controller route declares @RequireCapability (except self-auth) and /api/agent never uses operator RBAC', () => {
    const violations: string[] = [];
    const controllers = findControllers(MODULES_ROOT);

    for (const file of controllers) {
      const name = path.basename(file);
      const src = fs.readFileSync(file, 'utf8');
      const controllerMatch = src.match(/@Controller\(['"]([^'"]*)['"]\)/);
      const prefix = controllerMatch?.[1] ?? '';

      if (prefix.startsWith('api/admin') && !SELF_AUTH_CONTROLLERS.has(name)) {
        // Count HTTP method decorators vs @RequireCapability decorators
        const httpDecorators = src.match(/@(Get|Post|Put|Patch|Delete)\(/g) ?? [];
        const capDecorators = src.match(/@RequireCapability\(/g) ?? [];
        if (httpDecorators.length === 0) continue;
        if (capDecorators.length < httpDecorators.length) {
          violations.push(
            `${name} (${prefix}): ${httpDecorators.length} routes but only ${capDecorators.length} @RequireCapability decorators`,
          );
        }
      }

      if (prefix.startsWith('api/agent')) {
        if (src.includes('@RequireCapability(')) {
          violations.push(`${name}: /api/agent controller must be isolated from operator RBAC`);
        }
      }
    }

    expect(violations).toEqual([]);
  });
});
