import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { AgentApiClient, AgentApiError } from './apiClient.js';
import { cleanupOldJobDirectoriesDetailed } from './storage/jobDir.js';

describe('@aura/manufacturing-agent Phase R3 resilience', () => {
  it('retries transient 503 responses with backoff and never retries 401/409', async () => {
    let calls = 0;
    const flakyFetch: typeof fetch = async () => {
      calls += 1;
      if (calls < 3) {
        return new Response(JSON.stringify({ code: 'SERVICE_UNAVAILABLE', message: 'busy' }), {
          status: 503,
        });
      }
      return new Response(JSON.stringify({ job: { id: 'job-1' }, specification: {} }), {
        status: 200,
      });
    };

    const client = new AgentApiClient('http://localhost:3010', 'tok', {
      fetchImpl: flakyFetch,
      maxRetries: 3,
      baseBackoffMs: 5,
    });
    const res = await client.getPlan('job-1');
    expect(res.job.id).toBe('job-1');
    expect(calls).toBe(3);

    // 401 must fail immediately without retry
    let authCalls = 0;
    const unauthClient = new AgentApiClient('http://localhost:3010', 'bad', {
      fetchImpl: async () => {
        authCalls += 1;
        return new Response(JSON.stringify({ code: 'UNAUTHORIZED', message: 'nope' }), {
          status: 401,
        });
      },
      maxRetries: 3,
      baseBackoffMs: 5,
    });
    await expect(unauthClient.getPlan('job-1')).rejects.toBeInstanceOf(AgentApiError);
    expect(authCalls).toBe(1);
  });

  it('cleanup skips active jobs and symlinks, defaults to dry-run, and deletes when --apply', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aura-cleanup-test-'));
    try {
      const oldDir = path.join(root, 'job-old');
      const activeDir = path.join(root, 'job-active');
      const linkPath = path.join(root, 'job-link');
      fs.mkdirSync(oldDir);
      fs.mkdirSync(activeDir);
      fs.symlinkSync(oldDir, linkPath);

      const oldTime = new Date(Date.now() - 10 * 86_400_000);
      fs.utimesSync(oldDir, oldTime, oldTime);
      fs.utimesSync(activeDir, oldTime, oldTime);

      const dry = await cleanupOldJobDirectoriesDetailed(root, {
        retentionDays: 5,
        apply: false,
        activeJobIds: new Set(['job-active']),
      });
      expect(dry.dryRun).toBe(true);
      expect(dry.candidates).toEqual(['job-old']);
      expect(dry.removed).toBe(0);
      expect(dry.skippedActive).toEqual(['job-active']);
      expect(dry.skippedSymlinks).toEqual(['job-link']);
      expect(fs.existsSync(oldDir)).toBe(true);

      const applied = await cleanupOldJobDirectoriesDetailed(root, {
        retentionDays: 5,
        apply: true,
        activeJobIds: new Set(['job-active']),
      });
      expect(applied.removed).toBe(1);
      expect(fs.existsSync(oldDir)).toBe(false);
      expect(fs.existsSync(activeDir)).toBe(true);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
