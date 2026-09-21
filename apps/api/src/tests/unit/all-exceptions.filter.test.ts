import { ArgumentsHost, HttpException as NestHttpException } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';
import { HttpException } from '@common/exceptions/http.exception';
import AllExceptionsFilter from '@common/filters/all-exceptions.filter';
import { logger } from '@utils/logger';

/**
 * The error handler decides what a client is allowed to learn. Only errors the application raised
 * deliberately carry a status, so only those may describe themselves; everything else becomes a generic
 * 500 with the detail confined to the server log.
 *
 * These assertions are unchanged from the Express middleware this filter replaced — the filter exists to
 * preserve exactly this contract under Nest's lifecycle, so any difference here is a regression rather
 * than a refactor.
 */

interface FakeResponse extends Response {
  statusCode: number;
  body?: Record<string, unknown>;
  /** Every status code passed to `res.status`, so "never responded" is assertable. */
  statuses: number[];
}

const makeResponse = (headersSent = false): FakeResponse => {
  const res = { headersSent, statusCode: 200, statuses: [] as number[] } as FakeResponse;

  // `unknown` is required because Express types these as `this`-returning methods, which a plain object
  // literal cannot satisfy structurally.
  res.status = ((code: number) => {
    res.statusCode = code;
    res.statuses.push(code);
    return res;
  }) as unknown as FakeResponse['status'];

  res.json = ((payload: Record<string, unknown>) => {
    res.body = payload;
    return res;
  }) as unknown as FakeResponse['json'];

  res.end = (() => res) as unknown as FakeResponse['end'];

  return res;
};

const makeRequest = (requestId?: string): Request => ({ method: 'GET', path: '/api/admin/thing', requestId } as Request);

/**
 * Minimal `ArgumentsHost` stand-in. `getArgByIndex(2)` is the `next` callback, which is how the filter
 * defers to the platform handler for a response that is already in flight.
 */
const makeHost = (req: Request, res: FakeResponse, next?: NextFunction): ArgumentsHost =>
  ({
    switchToHttp: () => ({
      getRequest: () => req,
      getResponse: () => res,
    }),
    getArgByIndex: (index: number) => (index === 2 ? next : undefined),
  } as unknown as ArgumentsHost);

const runFilter = (error: unknown, req: Request, res: FakeResponse, next?: NextFunction): void =>
  new AllExceptionsFilter().catch(error, makeHost(req, res, next));

describe('AllExceptionsFilter', () => {
  let errorSpy: jest.SpyInstance;
  let warnSpy: jest.SpyInstance;

  beforeEach(() => {
    errorSpy = jest.spyOn(logger, 'error').mockImplementation(() => logger);
    warnSpy = jest.spyOn(logger, 'warn').mockImplementation(() => logger);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('returns the message and status of a deliberate HttpException', () => {
    const res = makeResponse();

    runFilter(new HttpException(404, 'Firmware file not found'), makeRequest('req-1'), res);

    expect(res.statusCode).toBe(404);
    expect(res.body).toEqual({ message: 'Firmware file not found', requestId: 'req-1' });
  });

  it('keeps 4xx responses in the info-oriented log rather than the error log', () => {
    runFilter(new HttpException(400, 'Invalid firmware path'), makeRequest(), makeResponse());

    expect(warnSpy).toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('hides the message of an unexpected error behind a generic 500', () => {
    const res = makeResponse();
    const internal = new Error('connect ECONNREFUSED 10.0.0.5:27017 while querying users');

    runFilter(internal, makeRequest('req-2'), res);

    expect(res.statusCode).toBe(500);
    expect(res.body?.message).toBe('Something went wrong');
    // The dangerous part: the internal detail must not reach the client...
    expect(JSON.stringify(res.body)).not.toContain('ECONNREFUSED');
    expect(JSON.stringify(res.body)).not.toContain('10.0.0.5');
  });

  it('logs the stack server-side for an unexpected error so the request id can be traced', () => {
    const internal = new Error('database exploded');

    runFilter(internal, makeRequest('req-3'), makeResponse());

    expect(errorSpy).toHaveBeenCalled();
    const logged = String(errorSpy.mock.calls[0][0]);
    expect(logged).toContain('req-3');
    expect(logged).toContain('database exploded');
  });

  it('treats an out-of-range status as an internal error rather than passing it through', () => {
    const res = makeResponse();
    const weird = Object.assign(new Error('teapot'), { status: 999 });

    runFilter(weird, makeRequest(), res);

    expect(res.statusCode).toBe(500);
    expect(res.body?.message).toBe('Something went wrong');
  });

  it('does not treat a non-error status code as a deliberate client error', () => {
    const res = makeResponse();
    const redirectish = Object.assign(new Error('moved'), { status: 302 });

    runFilter(redirectish, makeRequest(), res);

    expect(res.statusCode).toBe(500);
  });

  it('omits requestId when the request was not tagged', () => {
    const res = makeResponse();

    runFilter(new HttpException(403, 'Forbidden'), makeRequest(undefined), res);

    expect(res.body).toEqual({ message: 'Forbidden' });
  });

  it('delegates when a response has already been partially sent', () => {
    const next = jest.fn() as unknown as NextFunction;
    const res = makeResponse(true);
    const error = new Error('stream failed mid-flight');

    runFilter(error, makeRequest(), res, next);

    expect(next).toHaveBeenCalledWith(error);
    // A second set of headers must not be attempted on a response already in flight.
    expect(res.statuses).toEqual([]);
    expect(res.body).toBeUndefined();
  });

  /**
   * Nest-specific behaviour. Framework-thrown exceptions must keep their own status and description:
   * without this they would be indistinguishable from an unexpected crash and reported as a 500 with a
   * generic message, which would break every validation error the API returns.
   */
  describe('framework exceptions', () => {
    it('honours a Nest HttpException, including its response body message', () => {
      const res = makeResponse();

      runFilter(new NestHttpException('Firmware file not found', 404), makeRequest('req-4'), res);

      expect(res.statusCode).toBe(404);
      expect(res.body).toEqual({ message: 'Firmware file not found', requestId: 'req-4' });
    });

    it('flattens the array of messages a Nest validation failure produces', () => {
      const res = makeResponse();
      const validationFailure = new NestHttpException({ message: ['email must be an email', 'password is required'], statusCode: 400 }, 400);

      runFilter(validationFailure, makeRequest(), res);

      expect(res.statusCode).toBe(400);
      expect(res.body?.message).toBe('email must be an email, password is required');
    });

    it('still hides an unrecognised error object that merely looks like an exception', () => {
      const res = makeResponse();
      const impostor = { status: 500, message: 'secret internal detail' };

      runFilter(impostor, makeRequest(), res);

      expect(res.statusCode).toBe(500);
      expect(res.body?.message).toBe('Something went wrong');
      expect(JSON.stringify(res.body)).not.toContain('secret internal detail');
    });

    it('never throws out of the handler, even when the response object is unusable', () => {
      // A response that throws inside `status()`/`json()` must not take the process down with it.
      const hostile = {
        headersSent: false,
        statuses: [] as number[],
        status: () => {
          throw new Error('socket is gone');
        },
        json: () => {
          throw new Error('socket is gone');
        },
        destroy: jest.fn(),
      } as unknown as FakeResponse;

      expect(() => new AllExceptionsFilter().catch(new Error('boom'), makeHost(makeRequest(), hostile))).not.toThrow();
      expect(errorSpy).toHaveBeenCalled();
      // The fallback could not write a response either, so the socket is destroyed instead of left open.
      expect(hostile.destroy).toHaveBeenCalled();
    });
  });
});
