import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { Readable } from 'stream';

// Mock the OTAService so tests don't touch filesystem or DB for the firmware tree itself.
jest.mock('@modules/ota/ota.service');
import OTAService from '@modules/ota/ota.service';

/**
 * Device-facing OTA routes.
 *
 * The service is mocked, but a real application (and therefore the real middleware stack, the real
 * controller and a real database connection) is exercised. MongoDB runs in memory, configured before the
 * bootstrap is required, so this suite needs no Docker — `@config` reads `process.env` at import time,
 * which is why the bootstrap is required lazily inside `createApp` rather than hoisted to the top.
 */

/**
 * Environment variables this suite overrides, captured before the first assignment so they can be
 * restored on teardown. Jest reuses a worker process across test files, and `process.env` is shared, so
 * a suite that lowers `SCRYPT_COST` (or points `FIRMWARE_DIR` at a temp directory) would otherwise
 * change the behaviour of whatever runs next in the same worker.
 */
const ENV_KEYS = ['DB_URI', 'NODE_ENV', 'SCRYPT_COST', 'FIRMWARE_DIR', 'WEBUI_DIST_DIR', 'SIGNING_KEY_PATH'] as const;
const originalEnv = Object.fromEntries(ENV_KEYS.map(key => [key, process.env[key]])) as Record<string, string | undefined>;

const restoreEnv = (): void => {
  for (const key of ENV_KEYS) {
    const value = originalEnv[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
};

jest.setTimeout(60_000);

let mongo: MongoMemoryServer;

const createApp = async () => {
  const { createApplication, getServer } = require('@/bootstrap/create-application');

  const app = await createApplication();
  return { app, server: getServer(app) };
};

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  process.env.DB_URI = mongo.getUri('aura-ota-test');
  process.env.NODE_ENV = 'test';
});

afterAll(async () => {
  await mongoose.connection.dropDatabase().catch(() => undefined);
  await mongo?.stop();
  restoreEnv();
});

describe('OTA Route', () => {
  beforeEach(() => {
    // clear previous mock implementations
    (OTAService as unknown as jest.Mock).mockReset();
  });

  it('serves the latest firmware for a device hardware revision and logs the download', async () => {
    const fakeContent = 'FAKEBINARY';
    const entry = {
      device: 'climate',
      hardwareRevision: 'rev1',
      filename: 'firmware-rev1.bin',
      path: '/tmp/firmware-rev1.bin',
      size: fakeContent.length,
    };

    const mockFindLatest = jest.fn().mockResolvedValue(entry);
    const mockCreateReadStream = jest.fn().mockReturnValue(Readable.from([Buffer.from(fakeContent)]));
    const mockLogDownload = jest.fn().mockResolvedValue(undefined);

    (OTAService as unknown as jest.Mock).mockImplementation(() => ({
      findLatest: mockFindLatest,
      createReadStream: mockCreateReadStream,
      logDownload: mockLogDownload,
      listVersions: jest.fn().mockResolvedValue([entry]),
    }));

    const { server } = await createApp();
    const res = await request(server).get('/aura/climate/rev1').expect(200);

    expect(res.headers['content-type']).toMatch(/application\/octet-stream/);
    expect(res.headers['content-disposition']).toContain(entry.filename);
    expect(res.headers['x-device']).toBe(entry.device);
    expect(res.headers['x-device-hw-revision']).toBe(entry.hardwareRevision);
    expect(res.headers['x-firmware-name']).toBe(entry.filename);
    // response body should match the fake content streamed. A binary content type is buffered
    // into `res.body`, so `res.text` is undefined here — read whichever the client populated.
    expect(Buffer.isBuffer(res.body) ? res.body.toString('utf8') : res.text).toBe(fakeContent);

    expect(mockLogDownload).toHaveBeenCalled();
  });

  it('serves a specific firmware filename for a hardware revision when requested', async () => {
    const fakeContent = 'SPECIFICBIN';
    const entry1 = {
      device: 'climate',
      hardwareRevision: 'hw1',
      filename: 'firmware-hw1.bin',
      path: '/tmp/firmware-hw1.bin',
      size: fakeContent.length,
    };
    const entry2 = {
      device: 'climate',
      hardwareRevision: 'hw2',
      filename: 'firmware-hw2.bin',
      path: '/tmp/firmware-hw2.bin',
      size: 10,
    };

    const mockListVersions = jest.fn().mockResolvedValue([entry1, entry2]);
    const mockCreateReadStream = jest.fn().mockReturnValue(Readable.from([Buffer.from(fakeContent)]));
    const mockLogDownload = jest.fn().mockResolvedValue(undefined);

    (OTAService as unknown as jest.Mock).mockImplementation(() => ({
      listVersions: mockListVersions,
      createReadStream: mockCreateReadStream,
      logDownload: mockLogDownload,
      findLatest: jest.fn(),
    }));

    const { server } = await createApp();
    const res = await request(server).get(`/aura/climate/hw1/${entry1.filename}`).expect(200);

    expect(res.headers['content-disposition']).toContain(entry1.filename);
    expect(res.headers['x-device']).toBe(entry1.device);
    expect(res.headers['x-device-hw-revision']).toBe(entry1.hardwareRevision);
    expect(res.headers['x-firmware-name']).toBe(entry1.filename);
    expect(Buffer.isBuffer(res.body) ? res.body.toString('utf8') : res.text).toBe(fakeContent);
    expect(mockLogDownload).toHaveBeenCalled();
  });

  it('serves a specific hardware-revisioned route /aura/:device/:hardwareRevision/:file', async () => {
    const fakeContent = 'VERSIONEDBIN';
    const entry = {
      device: 'climate',
      hardwareRevision: '2.0',
      filename: 'firmware-2.0.bin',
      path: '/tmp/firmware-2.0.bin',
      size: fakeContent.length,
    };

    const mockListVersions = jest.fn().mockResolvedValue([entry]);
    const mockCreateReadStream = jest.fn().mockReturnValue(Readable.from([Buffer.from(fakeContent)]));
    const mockLogDownload = jest.fn().mockResolvedValue(undefined);

    (OTAService as unknown as jest.Mock).mockImplementation(() => ({
      listVersions: mockListVersions,
      createReadStream: mockCreateReadStream,
      logDownload: mockLogDownload,
      findLatest: jest.fn(),
    }));

    const { server } = await createApp();
    const res = await request(server).get(`/aura/climate/${entry.hardwareRevision}/${entry.filename}`).expect(200);

    expect(res.headers['content-disposition']).toContain(entry.filename);
    expect(res.headers['x-device']).toBe(entry.device);
    expect(res.headers['x-device-hw-revision']).toBe(entry.hardwareRevision);
    expect(res.headers['x-firmware-name']).toBe(entry.filename);
    expect(Buffer.isBuffer(res.body) ? res.body.toString('utf8') : res.text).toBe(fakeContent);
    expect(mockLogDownload).toHaveBeenCalled();
  });

  it('returns 404 when no firmware available for device/hardware revision', async () => {
    const mockFindLatest = jest.fn().mockResolvedValue(null);
    (OTAService as unknown as jest.Mock).mockImplementation(() => ({
      findLatest: mockFindLatest,
    }));

    const { server } = await createApp();
    const res = await request(server).get('/aura/unknown-device/revX').expect(404);

    expect(res.body).toHaveProperty('message', 'No firmware available for device/hardware revision');
  });

  it('returns a list of available hardware revisions for a device', async () => {
    const versions = [
      { device: 'climate', hardwareRevision: '1.0.0', filename: 'firmware-1.0.0.bin', size: 123 },
      { device: 'climate', hardwareRevision: '2.0.0', filename: 'firmware-2.0.0.bin', size: 456 },
    ];

    const mockListVersions = jest
      .fn()
      .mockResolvedValue(versions.map(v => ({ hardwareRevision: v.hardwareRevision, filename: v.filename, size: v.size })));
    (OTAService as unknown as jest.Mock).mockImplementation(() => ({
      listVersions: mockListVersions,
    }));

    const { server } = await createApp();
    const res = await request(server).get('/aura/climate/versions').expect(200);

    expect(res.body).toHaveProperty('device', 'climate');
    expect(Array.isArray(res.body.versions)).toBe(true);
    expect(res.body.versions.length).toBe(2);
    expect(res.body.versions[0]).toHaveProperty('hardwareRevision', '1.0.0');
  });
});
