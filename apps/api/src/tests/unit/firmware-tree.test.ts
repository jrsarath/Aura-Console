import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import {
  FIRMWARE_EXTENSION,
  FIRMWARE_LOG_DIRECTORY,
  isFirmwareFilename,
  scanDeviceDirectory,
  scanFirmwareDirectory,
  scanFirmwareTree,
  sortFirmwareFiles,
  type FirmwareFile,
} from '@utils/firmware-tree';

/**
 * The firmware walker is shared by the device-facing listing and the dashboard inventory, so its
 * behaviour is a contract rather than an implementation detail: both callers must agree on what exists.
 * These tests pin the layout rules (revision directories vs. legacy files), the filters (`logs/`, hidden
 * entries, non-`.bin` files), determinism, and — most importantly — containment, because a walker that
 * follows a symlink out of the root would hand `/aura` a path to serve.
 */
describe('firmware-tree', () => {
  let base: string;
  let outside: string;

  const write = (relativePath: string, contents = 'BIN'): string => {
    const target = join(base, relativePath);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, contents);
    return target;
  };

  const relativePaths = (files: FirmwareFile[]): string[] => files.map(file => file.relativePath);

  beforeAll(() => {
    base = realpathSync(mkdtempSync(join(tmpdir(), 'aura-tree-')));
    outside = realpathSync(mkdtempSync(join(tmpdir(), 'aura-tree-outside-')));

    // Preferred layout: <device>/<hardwareRevision>/<filename>.bin
    write('climate/2.0.0/firmware-2.0.0.bin', 'CLIMATE-2');
    write('climate/1.0.0/firmware-1.0.0.bin', 'CLIMATE-1');
    write('thermostat/3/firmware.bin', 'THERMOSTAT-3');

    // Legacy layout: <device>/<filename>.bin (hardware revision unknown).
    write('climate/legacy.bin', 'CLIMATE-LEGACY');

    // Noise that must never be listed.
    write('climate/2.0.0/notes.txt', 'not firmware');
    write('climate/2.0.0/.hidden.bin', 'hidden');
    write('climate/README.md', 'readme');
    write('logs/climate.log', 'download log, not firmware');
    write('.DS_Store', 'macos');
    mkdirSync(join(base, 'vacuum'), { recursive: true });

    // A symlink to a file inside the root is a legitimate deployment trick and must be served...
    symlinkSync(join(base, 'climate', '2.0.0', 'firmware-2.0.0.bin'), join(base, 'climate', 'linked.bin'));
    // ...while anything pointing outside the root must be invisible.
    writeFileSync(join(outside, 'secret.bin'), 'SECRET');
    symlinkSync(join(outside, 'secret.bin'), join(base, 'climate', 'escape.bin'));
    symlinkSync(outside, join(base, 'sensor'));
  });

  afterAll(() => {
    // The unreadable-directory test restores permissions, but be defensive: a stale 000 directory would
    // make cleanup throw and mask a real failure.
    chmodSync(join(base, 'climate', 'locked'), 0o755);
    rmSync(base, { recursive: true, force: true });
    rmSync(outside, { recursive: true, force: true });
  });

  describe('isFirmwareFilename', () => {
    it('accepts .bin in any case and rejects everything else', () => {
      expect(isFirmwareFilename('firmware.bin')).toBe(true);
      expect(isFirmwareFilename('FIRMWARE.BIN')).toBe(true);
      expect(isFirmwareFilename('firmware.Bin')).toBe(true);

      for (const name of ['firmware.bin.bak', 'firmware', 'firmware.bin.exe', '', '.bin']) {
        expect(isFirmwareFilename(name)).toBe(false);
      }
    });

    it('never treats a hidden file as firmware', () => {
      expect(isFirmwareFilename('.firmware.bin')).toBe(false);
      expect(isFirmwareFilename('.hidden.bin')).toBe(false);
    });
  });

  describe('scanFirmwareTree', () => {
    it('lists every servable artifact with device, revision and forward-slash relative path', async () => {
      const files = await scanFirmwareTree(base);

      expect(relativePaths(files)).toEqual([
        'climate/2.0.0/firmware-2.0.0.bin',
        'climate/1.0.0/firmware-1.0.0.bin',
        'climate/legacy.bin',
        'climate/linked.bin',
        'thermostat/3/firmware.bin',
      ]);

      expect(files.map(file => file.hardwareRevision)).toEqual(['2.0.0', '1.0.0', null, null, '3']);
      expect(files.every(file => !file.relativePath.includes('\\'))).toBe(true);
      expect(files.every(file => file.absolutePath.startsWith(base))).toBe(true);
    });

    it('orders devices ascending and revisions newest first', async () => {
      const files = await scanFirmwareTree(base);
      const devices = files.map(file => file.device);

      expect(devices).toEqual([...devices].sort((a, b) => a.localeCompare(b)));
      expect(files.filter(file => file.device === 'climate').map(file => file.hardwareRevision)).toEqual(['2.0.0', '1.0.0', null, null]);
    });

    it('skips the log directory, hidden entries and non-firmware files', async () => {
      const listed = relativePaths(await scanFirmwareTree(base));

      expect(listed).not.toContain('logs/climate.log');
      expect(listed).not.toContain('climate/2.0.0/notes.txt');
      expect(listed).not.toContain('climate/README.md');
      expect(listed.some(path => path.includes('.hidden'))).toBe(false);
      expect(listed.some(path => path.includes('.DS_Store'))).toBe(false);
      expect(FIRMWARE_LOG_DIRECTORY).toBe('logs');
      expect(FIRMWARE_EXTENSION).toBe('.bin');
    });

    it('never reports an artifact whose real path escapes the root', async () => {
      const files = await scanFirmwareTree(base);

      expect(relativePaths(files)).not.toContain('climate/escape.bin');
      expect(files.some(file => file.device === 'sensor')).toBe(false);
      expect(files.every(file => !file.absolutePath.startsWith(outside))).toBe(true);
    });

    it('reports size and an ISO modification time for every entry', async () => {
      const [first] = await scanFirmwareTree(base);

      expect(first.size).toBeGreaterThan(0);
      expect(Number.isNaN(Date.parse(first.modifiedAt))).toBe(false);
      expect(new Date(first.modifiedAt).toISOString()).toBe(first.modifiedAt);
    });

    it('returns an empty list for a device directory that holds no firmware', async () => {
      const files = await scanFirmwareTree(base);

      expect(files.some(file => file.device === 'vacuum')).toBe(false);
      await expect(scanDeviceDirectory(join(base, 'vacuum'), base, 'vacuum')).resolves.toEqual([]);
    });

    it('returns an empty list instead of throwing for a missing root', async () => {
      await expect(scanFirmwareTree(join(base, 'does-not-exist'))).resolves.toEqual([]);
    });

    it('is deterministic across repeated scans', async () => {
      const first = await scanFirmwareTree(base);
      const second = await scanFirmwareTree(base);

      expect(relativePaths(second)).toEqual(relativePaths(first));
    });
  });

  describe('scanDeviceDirectory', () => {
    it('treats files in the device directory as legacy artifacts with no hardware revision', async () => {
      const files = await scanDeviceDirectory(join(base, 'climate'), base, 'climate');
      const legacy = files.filter(file => file.hardwareRevision === null);

      // `escape.bin` resolves outside the root and is therefore invisible, not merely unservable.
      expect(legacy.map(file => file.filename)).toEqual(['legacy.bin', 'linked.bin']);
    });

    it('returns an empty list for a directory outside the root', async () => {
      await expect(scanDeviceDirectory(outside, base, 'climate')).resolves.toEqual([]);
    });

    it('returns an empty list for a device that does not exist', async () => {
      await expect(scanDeviceDirectory(join(base, 'ghost'), base, 'ghost')).resolves.toEqual([]);
    });
  });

  describe('scanFirmwareDirectory', () => {
    it('lists only .bin files directly inside the directory', async () => {
      const files = await scanFirmwareDirectory(join(base, 'climate', '2.0.0'), {
        baseDir: base,
        device: 'climate',
        hardwareRevision: '2.0.0',
      });

      expect(relativePaths(files)).toEqual(['climate/2.0.0/firmware-2.0.0.bin']);
    });

    it('returns an empty list when the directory cannot be read', async () => {
      const locked = join(base, 'climate', 'locked');
      mkdirSync(locked, { recursive: true });
      chmodSync(locked, 0o000);

      try {
        await expect(scanFirmwareDirectory(locked, { baseDir: base, device: 'climate', hardwareRevision: 'locked' })).resolves.toEqual([]);
      } finally {
        chmodSync(locked, 0o755);
      }
    });
  });

  describe('sortFirmwareFiles', () => {
    const file = (filename: string, hardwareRevision: string | null): FirmwareFile => ({
      device: 'climate',
      hardwareRevision,
      filename,
      absolutePath: join(base, filename),
      relativePath: filename,
      size: 1,
      modifiedAt: new Date(0).toISOString(),
    });

    it('sorts revisions newest first, then filenames ascending, and does not mutate its input', () => {
      const input = [file('b.bin', '1.0.0'), file('a.bin', '10.0.0'), file('z.bin', null), file('a.bin', '1.0.0')];
      const sorted = sortFirmwareFiles(input);

      expect(sorted.map(entry => entry.relativePath)).toEqual(['a.bin', 'a.bin', 'b.bin', 'z.bin']);
      expect(sorted.map(entry => entry.hardwareRevision)).toEqual(['10.0.0', '1.0.0', '1.0.0', null]);
      expect(input.map(entry => entry.hardwareRevision)).toEqual(['1.0.0', '10.0.0', null, '1.0.0']);
    });

    it('compares revisions numerically rather than lexicographically', () => {
      const sorted = sortFirmwareFiles([file('f.bin', '1.9.0'), file('f.bin', '1.10.0')]);

      expect(sorted.map(entry => entry.hardwareRevision)).toEqual(['1.10.0', '1.9.0']);
    });
  });
});
