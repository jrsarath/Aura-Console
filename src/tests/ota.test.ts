import request from 'supertest';
import App from '@/app';
import OTARoute from '@routes/ota.route';

// Mock the OTAService so tests don't touch filesystem or DB
jest.mock('@services/ota.service');
import OTAService from '@services/ota.service';
import { Readable } from 'stream';

jest.setTimeout(10000);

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

    const app = new App([new OTARoute()]);
    const res = await request(app.getServer()).get('/aura/climate/rev1').expect(200);

    expect(res.headers['content-type']).toMatch(/application\/octet-stream/);
    expect(res.headers['content-disposition']).toContain(entry.filename);
    expect(res.headers['x-device']).toBe(entry.device);
    expect(res.headers['x-device-hw-revision']).toBe(entry.hardwareRevision);
    expect(res.headers['x-firmware-name']).toBe(entry.filename);
    // response body should match the fake content streamed
    expect(res.text).toBe(fakeContent);

    expect(mockLogDownload).toHaveBeenCalled();

    await app.closeDatabaseConnection();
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

    const app = new App([new OTARoute()]);
    const res = await request(app.getServer()).get(`/aura/climate/hw1/${entry1.filename}`).expect(200);

    expect(res.headers['content-disposition']).toContain(entry1.filename);
    expect(res.headers['x-device']).toBe(entry1.device);
    expect(res.headers['x-device-hw-revision']).toBe(entry1.hardwareRevision);
    expect(res.headers['x-firmware-name']).toBe(entry1.filename);
    expect(res.text).toBe(fakeContent);
    expect(mockLogDownload).toHaveBeenCalled();

    await app.closeDatabaseConnection();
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

    const app = new App([new OTARoute()]);
    const res = await request(app.getServer()).get(`/aura/climate/${entry.hardwareRevision}/${entry.filename}`).expect(200);

    expect(res.headers['content-disposition']).toContain(entry.filename);
    expect(res.headers['x-device']).toBe(entry.device);
    expect(res.headers['x-device-hw-revision']).toBe(entry.hardwareRevision);
    expect(res.headers['x-firmware-name']).toBe(entry.filename);
    expect(res.text).toBe(fakeContent);
    expect(mockLogDownload).toHaveBeenCalled();

    await app.closeDatabaseConnection();
  });

  it('returns 404 when no firmware available for device/hardware revision', async () => {
    const mockFindLatest = jest.fn().mockResolvedValue(null);
    (OTAService as unknown as jest.Mock).mockImplementation(() => ({
      findLatest: mockFindLatest,
    }));

    const app = new App([new OTARoute()]);
    const res = await request(app.getServer()).get('/aura/unknown-device/revX').expect(404);

    expect(res.body).toHaveProperty('message', 'No firmware available for device/hardware revision');

    await app.closeDatabaseConnection();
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

    const app = new App([new OTARoute()]);
    const res = await request(app.getServer()).get('/aura/climate/versions').expect(200);

    expect(res.body).toHaveProperty('device', 'climate');
    expect(Array.isArray(res.body.versions)).toBe(true);
    expect(res.body.versions.length).toBe(2);
    expect(res.body.versions[0]).toHaveProperty('hardwareRevision', '1.0.0');

    await app.closeDatabaseConnection();
  });
});
