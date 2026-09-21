import { mkdtempSync, mkdirSync, realpathSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { HttpException } from '@common/exceptions/http.exception';
import FirmwareInventoryService from '@modules/firmware/firmware-inventory.service';

/**
 * Exercises the read model against a fixture tree that mirrors production shape, including the two
 * things that are easy to get wrong: the `logs` directory that `OTAService` writes into the firmware
 * root must not appear as a device, and revision folders must sort numerically (`10` after `2`).
 */
describe('FirmwareInventoryService', () => {
  let workspace: string;
  let inventory: FirmwareInventoryService;

  const write = (relativePath: string, contents = 'BIN') => {
    const absolute = join(workspace, relativePath);
    mkdirSync(join(absolute, '..'), { recursive: true });
    writeFileSync(absolute, contents);
    return absolute;
  };

  beforeAll(() => {
    // realpath matters on macOS, where the temp directory is reached through /var -> /private/var.
    // Containment is asserted against resolved paths, so the fixture must be resolved too.
    workspace = realpathSync(mkdtempSync(join(tmpdir(), 'aura-firmware-')));

    // Preferred layout: device/revision/*.bin
    write('climate/2/firmware-2.0.0.bin', 'CLIMATE-2');
    write('climate/10/firmware-10.0.0.bin', 'CLIMATE-10');
    // Legacy layout: device/*.bin (no revision)
    write('climate/firmware-legacy.bin', 'LEGACY');
    write('sensor/1.0.0/firmware-1.0.0.bin', 'SENSOR');
    // Noise that must be ignored
    write('climate/notes.txt', 'not firmware');
    write('climate/2/readme.md', 'not firmware');
    write('logs/climate.log', 'download log line');
    write('.DS_Store', 'junk');
    mkdirSync(join(workspace, 'empty-device'), { recursive: true });

    inventory = new FirmwareInventoryService(workspace);
  });

  afterAll(() => {
    rmSync(workspace, { recursive: true, force: true });
  });

  describe('listFirmware', () => {
    it('returns only .bin files, ignoring other content in the tree', async () => {
      const records = await inventory.listFirmware();

      expect(records).toHaveLength(4);
      expect(records.every(record => record.filename.endsWith('.bin'))).toBe(true);
      expect(records.some(record => record.filename === 'notes.txt')).toBe(false);
    });

    it('excludes the logs directory, which lives inside the firmware root', async () => {
      const records = await inventory.listFirmware();

      expect(records.some(record => record.device === 'logs')).toBe(false);
    });

    it('records device, revision and size for the preferred layout', async () => {
      const records = await inventory.listFirmware({ device: 'climate' });
      const two = records.find(record => record.hardwareRevision === '2');

      expect(two).toMatchObject({ device: 'climate', filename: 'firmware-2.0.0.bin', hardwareRevision: '2' });
      expect(two?.size).toBe('CLIMATE-2'.length);
    });

    it('assigns a null revision to files directly under a device (legacy layout)', async () => {
      const records = await inventory.listFirmware({ device: 'climate' });
      const legacy = records.find(record => record.filename === 'firmware-legacy.bin');

      expect(legacy?.hardwareRevision).toBeNull();
      expect(legacy?.relativePath).toBe('climate/firmware-legacy.bin');
    });

    it('sorts revisions numerically within a device, newest first', async () => {
      const climate = (await inventory.listFirmware({ device: 'climate' })).map(record => record.hardwareRevision);

      // 10 must precede 2, and the revision-less legacy file comes last.
      expect(climate).toEqual(['10', '2', null]);
    });

    it('sorts devices by name', async () => {
      const devices = (await inventory.listFirmware()).map(record => record.device);
      expect(devices[0]).toBe('climate');
      expect(devices[devices.length - 1]).toBe('sensor');
    });

    it('filters by revision and by free-text search', async () => {
      await expect(inventory.listFirmware({ hardwareRevision: '2' })).resolves.toHaveLength(1);
      await expect(inventory.listFirmware({ search: '10.0.0' })).resolves.toHaveLength(1);
      await expect(inventory.listFirmware({ search: 'SENSOR' })).resolves.toHaveLength(1);
      await expect(inventory.listFirmware({ search: 'nothing-matches-this' })).resolves.toHaveLength(0);
    });

    it('treats search text as a literal', async () => {
      await expect(inventory.listFirmware({ search: '.*' })).resolves.toHaveLength(0);
    });

    it('returns an empty list for an unknown device', async () => {
      await expect(inventory.listFirmware({ device: 'nonexistent' })).resolves.toHaveLength(0);
    });
  });

  describe('listDevices', () => {
    it('aggregates firmware per device with revisions newest first', async () => {
      const devices = await inventory.listDevices();
      const climate = devices.find(device => device.device === 'climate');

      expect(devices.map(device => device.device)).toEqual(['climate', 'sensor']);
      expect(climate?.firmwareCount).toBe(3);
      expect(climate?.revisions).toEqual(['10', '2']);
      expect(climate?.latest?.hardwareRevision).toBe('10');
    });

    it('sums artifact bytes per device', async () => {
      const devices = await inventory.listDevices();
      const climate = devices.find(device => device.device === 'climate');

      expect(climate?.totalBytes).toBe('CLIMATE-2'.length + 'CLIMATE-10'.length + 'LEGACY'.length);
    });

    it('omits an empty device directory', async () => {
      const devices = await inventory.listDevices();
      expect(devices.some(device => device.device === 'empty-device')).toBe(false);
    });
  });

  describe('stats', () => {
    it('counts devices, artifacts and bytes', async () => {
      const stats = await inventory.stats();

      expect(stats.devices).toBe(2);
      expect(stats.firmwareFiles).toBe(4);
      expect(stats.totalBytes).toBe('CLIMATE-2'.length + 'CLIMATE-10'.length + 'LEGACY'.length + 'SENSOR'.length);
    });
  });

  describe('firmware ids', () => {
    it('round-trips a relative path', () => {
      const id = inventory.encodeFirmwareId('climate/2/firmware-2.0.0.bin');

      expect(id).toMatch(/^[A-Za-z0-9_-]+$/);
      expect(inventory.decodeFirmwareId(id)).toBe('climate/2/firmware-2.0.0.bin');
    });

    it('does not expose the path in plain text', () => {
      const id = inventory.encodeFirmwareId('climate/2/firmware-2.0.0.bin');
      expect(id).not.toContain('climate');
      expect(id).not.toContain('/');
    });

    it('rejects malformed, oversized and non-canonical ids', () => {
      const canonical = inventory.encodeFirmwareId('climate/2/firmware-2.0.0.bin');

      for (const candidate of ['', 'x'.repeat(5000), undefined, null, 42, {}, canonical.slice(0, -1), `${canonical}!!!`]) {
        expect(() => inventory.decodeFirmwareId(candidate)).toThrow(HttpException);
      }
    });

    it('rejects an id that decodes to a traversal path', async () => {
      const traversal = Buffer.from('../../etc/passwd', 'utf8').toString('base64url');

      // Canonical, so it survives decoding — then the containment check must reject it.
      expect(inventory.decodeFirmwareId(traversal)).toBe('../../etc/passwd');
      await expect(inventory.resolveById(traversal)).rejects.toBeInstanceOf(HttpException);
    });
  });

  describe('resolveById', () => {
    it('returns the record and an absolute path inside the base directory', async () => {
      const id = inventory.encodeFirmwareId('climate/2/firmware-2.0.0.bin');
      const { record, absolutePath } = await inventory.resolveById(id);

      expect(record.filename).toBe('firmware-2.0.0.bin');
      expect(absolutePath.startsWith(workspace)).toBe(true);
      expect(absolutePath.endsWith('firmware-2.0.0.bin')).toBe(true);
    });

    it('reports a missing artifact as 404', async () => {
      const id = inventory.encodeFirmwareId('climate/2/absent.bin');

      try {
        await inventory.resolveById(id);
        throw new Error('expected a rejection');
      } catch (error) {
        expect((error as HttpException).status).toBe(404);
      }
    });

    it('refuses to resolve a non-firmware file even though it exists', async () => {
      const id = inventory.encodeFirmwareId('logs/climate.log');

      await expect(inventory.resolveById(id)).rejects.toBeInstanceOf(HttpException);
    });

    it('refuses a directory', async () => {
      const id = inventory.encodeFirmwareId('climate/2');

      await expect(inventory.resolveById(id)).rejects.toBeInstanceOf(HttpException);
    });
  });

  it('reports an empty tree rather than throwing when the base directory is absent', async () => {
    const missing = new FirmwareInventoryService(join(workspace, 'not-created'));

    await expect(missing.listFirmware()).resolves.toEqual([]);
    await expect(missing.listDevices()).resolves.toEqual([]);
    await expect(missing.stats()).resolves.toEqual({ devices: 0, firmwareFiles: 0, totalBytes: 0 });
  });
});
