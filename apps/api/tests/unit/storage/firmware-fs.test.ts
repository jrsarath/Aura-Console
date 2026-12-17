import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadAppConfig } from '@/config/env.schema';
import { FirmwareFsService } from '@/infrastructure/storage/firmware-fs';

describe('FirmwareFsService containment & resolution (Spec §2.5, §3.5)', () => {
  let tmpRoot: string;
  let outsideDir: string;
  let service: FirmwareFsService;

  beforeAll(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'aura-fw-test-'));
    outsideDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aura-outside-'));
    fs.writeFileSync(path.join(outsideDir, 'secret.bin'), 'secret-bytes');

    const hwDir = path.join(tmpRoot, 'switch', 'rev-a');
    fs.mkdirSync(hwDir, { recursive: true });
    fs.writeFileSync(path.join(hwDir, 'aura-1.0.0.bin'), 'v1');
    fs.writeFileSync(path.join(hwDir, 'aura-1.2.0.bin'), 'v1.2');
    fs.writeFileSync(path.join(hwDir, 'notes.txt'), 'not a bin');
    fs.symlinkSync(path.join(outsideDir, 'secret.bin'), path.join(hwDir, 'escape.bin'));

    service = new FirmwareFsService(loadAppConfig({ NODE_ENV: 'test', FIRMWARE_DIR: tmpRoot }));
  });

  afterAll(() => {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
    fs.rmSync(outsideDir, { recursive: true, force: true });
  });

  it('rejects path traversal, hidden segments, non-.bin extensions, and symlink escapes', () => {
    expect(() => service.resolveStorageKey('../secret.bin')).toThrow();
    expect(() => service.resolveStorageKey('switch/../secret.bin')).toThrow();
    expect(() => service.resolveStorageKey('switch/.hidden/a.bin')).toThrow();
    expect(() => service.resolveStorageKey('switch/rev-a/notes.txt')).toThrow(/\.bin/);
    expect(() => service.resolveStorageKey('switch/rev-a/escape.bin')).toThrow(/escapes/);
    expect(() => service.resolveStorageKey('only-one-segment.bin')).toThrow(/2 or 3/);
  });

  it('resolves latest binary by semver and lists versions cleanly', () => {
    const latest = service.resolveSafeSegments('switch', 'rev-a');
    expect(latest.filename).toBe('aura-1.2.0.bin');

    const versions = service.listVersions('switch');
    expect(versions.revisions).toEqual([{ hardwareRevision: 'rev-a', files: ['aura-1.0.0.bin', 'aura-1.2.0.bin'] }]);
  });
});
