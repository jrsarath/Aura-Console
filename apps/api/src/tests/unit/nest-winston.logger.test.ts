import NestWinstonLogger from '@common/logger/nest-winston.logger';
import { logger } from '@utils/logger';

/**
 * Nest's own messages are routed through the application's winston logger.
 *
 * Worth pinning because the failure mode is quiet: without the bridge, framework and startup messages go
 * to a second, differently formatted stream, and an operator diagnosing a failed boot has to look in two
 * places to find the cause.
 */
describe('NestWinstonLogger', () => {
  let infoSpy: jest.SpyInstance;
  let errorSpy: jest.SpyInstance;
  let warnSpy: jest.SpyInstance;
  let debugSpy: jest.SpyInstance;
  let verboseSpy: jest.SpyInstance;
  let loggerUnderTest: NestWinstonLogger;

  beforeEach(() => {
    infoSpy = jest.spyOn(logger, 'info').mockImplementation(() => logger);
    errorSpy = jest.spyOn(logger, 'error').mockImplementation(() => logger);
    warnSpy = jest.spyOn(logger, 'warn').mockImplementation(() => logger);
    debugSpy = jest.spyOn(logger, 'debug').mockImplementation(() => logger);
    verboseSpy = jest.spyOn(logger, 'verbose').mockImplementation(() => logger);

    loggerUnderTest = new NestWinstonLogger();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('maps each Nest level onto the matching winston level', () => {
    loggerUnderTest.log('installed');
    loggerUnderTest.warn('deprecated');
    loggerUnderTest.debug('verbose detail');
    loggerUnderTest.verbose('more detail');
    loggerUnderTest.error('failed');

    expect(infoSpy).toHaveBeenCalledWith('installed');
    expect(warnSpy).toHaveBeenCalledWith('deprecated');
    expect(debugSpy).toHaveBeenCalledWith('verbose detail');
    expect(verboseSpy).toHaveBeenCalledWith('more detail');
    expect(errorSpy).toHaveBeenCalledWith('failed');
  });

  it('prefixes the Nest context so the source of a message is identifiable', () => {
    loggerUnderTest.log('route registered', 'RouterExplorer');

    expect(infoSpy).toHaveBeenCalledWith('[RouterExplorer] route registered');
  });

  it('writes the stack as a separate line, so the message stays greppable', () => {
    loggerUnderTest.error('boot failed', 'Error: port in use\n  at somewhere');

    expect(errorSpy).toHaveBeenNthCalledWith(1, 'boot failed');
    expect(errorSpy).toHaveBeenNthCalledWith(2, 'Error: port in use\n  at somewhere');
  });

  it('serialises non-string messages instead of logging "[object Object]"', () => {
    loggerUnderTest.log({ module: 'DatabaseModule', status: 'initialized' });
    loggerUnderTest.log(42);
    loggerUnderTest.log(undefined);

    expect(infoSpy).toHaveBeenNthCalledWith(1, '{"module":"DatabaseModule","status":"initialized"}');
    expect(infoSpy).toHaveBeenNthCalledWith(2, '42');
    // `JSON.stringify(undefined)` is `undefined`; the logger must still receive a string.
    expect(infoSpy).toHaveBeenNthCalledWith(3, undefined);
  });

  it('omits an empty context rather than emitting bare brackets', () => {
    loggerUnderTest.log('plain');

    expect(infoSpy).toHaveBeenCalledWith('plain');
  });
});
