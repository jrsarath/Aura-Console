/**
 * The database connection lifecycle.
 *
 * Two properties matter enough to test directly, because both are load-bearing for the rest of the
 * application:
 *
 * 1. The connection is **started, not awaited** — `createApplication()` must resolve immediately so the
 *    HTTP layer comes up while Mongoose buffers operations.
 * 2. An unreachable database produces a message naming the credential-redacted URL and the remedy, then
 *    stops the process. Silently continuing would give the dashboard a page full of confusing 500s.
 *
 * `mongoose` is mocked: this suite must not open a connection or depend on a running server.
 */

const connectMock = jest.fn();
const disconnectMock = jest.fn();
const setMock = jest.fn();

jest.mock('mongoose', () => ({
  connect: (...args: unknown[]) => connectMock(...args),
  disconnect: (...args: unknown[]) => disconnectMock(...args),
  set: (...args: unknown[]) => setMock(...args),
}));

import { DatabaseConnection, shouldExitOnStartupFailure } from '@database/database-connection.service';
import { logger } from '@utils/logger';

describe('DatabaseConnection', () => {
  let errorSpy: jest.SpyInstance;
  let exitSpy: jest.SpyInstance;

  beforeEach(() => {
    connectMock.mockReset().mockResolvedValue(undefined);
    disconnectMock.mockReset().mockResolvedValue(undefined);
    setMock.mockReset();

    errorSpy = jest.spyOn(logger, 'error').mockImplementation(() => logger);
    exitSpy = jest.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('starts the connection without awaiting it', () => {
    // A promise that never settles: if `onModuleInit` awaited it, this test would hang rather than fail.
    connectMock.mockReturnValue(new Promise(() => undefined));

    const connection = new DatabaseConnection();
    connection.onModuleInit();

    expect(connectMock).toHaveBeenCalledTimes(1);
    expect(connectMock.mock.calls[0][0]).toMatch(/^mongodb:\/\//);
    expect(exitSpy).not.toHaveBeenCalled();
  });

  it('enables mongoose query debugging outside production', () => {
    new DatabaseConnection().onModuleInit();

    expect(setMock).toHaveBeenCalledWith('debug', true);
  });

  it('reports an unreachable database with a redacted URL and the remedy', async () => {
    // Credentials in a connection string end up in start-up diagnostics, which are exactly the lines
    // people paste into tickets — so the password must not survive into the log.
    const databaseModule = require('@database');
    const original = databaseModule.dbConnection;
    const withCredentials = String(original.url).replace('mongodb://', 'mongodb://operator:sup3r-secret@');

    Object.defineProperty(databaseModule, 'dbConnection', {
      value: { ...original, url: withCredentials },
      configurable: true,
      writable: true,
    });

    connectMock.mockRejectedValue(new Error('connect ECONNREFUSED 127.0.0.1:27017'));

    try {
      new DatabaseConnection().onModuleInit();
      // Let the rejection handler run.
      await new Promise(resolve => setImmediate(resolve));

      expect(errorSpy).toHaveBeenCalled();
      const message = errorSpy.mock.calls.map(call => String(call[0])).join('\n');

      expect(message).toContain('Cannot reach MongoDB');
      expect(message).not.toContain('sup3r-secret');
      expect(message).toContain('ECONNREFUSED');
      // Actionable, not just accurate.
      expect(message).toContain('docker compose up -d mongo');
      expect(message).toContain('DB_URI');
    } finally {
      Object.defineProperty(databaseModule, 'dbConnection', { value: original, configurable: true, writable: true });
    }
  });

  it('does not exit the process while running under a test runner', async () => {
    connectMock.mockRejectedValue(new Error('boom'));

    new DatabaseConnection().onModuleInit();
    await new Promise(resolve => setImmediate(resolve));

    expect(exitSpy).not.toHaveBeenCalled();
  });

  describe('shouldExitOnStartupFailure', () => {
    it('stops the process in every real environment', () => {
      // Fail fast is deliberate: the admin API, the audit trail and download logging all need the
      // database, so continuing only produces a dashboard full of confusing 500s.
      expect(shouldExitOnStartupFailure('production', undefined)).toBe(true);
      expect(shouldExitOnStartupFailure('development', undefined)).toBe(true);
      expect(shouldExitOnStartupFailure(undefined, undefined)).toBe(true);
    });

    it('stays alive under a test runner, so a broken harness reports its own failures', () => {
      expect(shouldExitOnStartupFailure('test', undefined)).toBe(false);
      // `JEST_WORKER_ID` is set by Jest even when NODE_ENV has not been changed to `test`.
      expect(shouldExitOnStartupFailure('production', '1')).toBe(false);
      expect(shouldExitOnStartupFailure('development', '3')).toBe(false);
    });
  });

  it('closes the connection and is safe to call more than once', async () => {
    const connection = new DatabaseConnection();
    connection.onModuleInit();

    await connection.close();
    expect(disconnectMock).toHaveBeenCalledTimes(1);

    // A second close must be a no-op rather than an error: the shutdown hook and the test suites both
    // call it.
    await expect(connection.close()).resolves.toBeUndefined();
    expect(disconnectMock).toHaveBeenCalledTimes(1);
  });

  it('does nothing when closed before it ever connected', async () => {
    // A partial module graph (a unit test constructing a single module, or a bootstrap that failed
    // before the database hook) must not trip over a disconnect it never earned.
    const connection = new DatabaseConnection();

    await expect(connection.close()).resolves.toBeUndefined();
    expect(disconnectMock).not.toHaveBeenCalled();
  });

  it('logs a disconnect failure without throwing', async () => {
    disconnectMock.mockRejectedValue(new Error('socket closed unexpectedly'));

    const connection = new DatabaseConnection();
    connection.onModuleInit();

    await expect(connection.close()).resolves.toBeUndefined();
    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('socket closed unexpectedly'));
  });
});
