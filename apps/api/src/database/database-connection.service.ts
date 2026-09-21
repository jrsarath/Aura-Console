import { Injectable, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { connect, disconnect, set } from 'mongoose';
import { NODE_ENV } from '@config';
import { dbConnection } from '@database';
import { logger } from '@utils/logger';
import { redactUrlCredentials } from '@utils/url.util';

/**
 * Owns the single Mongoose connection.
 *
 * The connection is **started, not awaited**, exactly as before the migration: the application begins
 * accepting requests while Mongoose buffers operations until the connection resolves. Anything that
 * needs a usable connection (the test harnesses, seeding scripts) awaits
 * `mongoose.connection.asPromise()` itself.
 *
 * Failing fast on an unreachable database is deliberate and preserved from the previous
 * implementation: the admin API, the audit trail and download logging all require the database, so
 * continuing would only produce a dashboard full of confusing 500s. The message names the credential-
 * redacted URL and the command that fixes it.
 */
@Injectable()
export class DatabaseConnection implements OnModuleInit, OnApplicationShutdown {
  private connecting: Promise<unknown> | null = null;

  public onModuleInit(): void {
    if (NODE_ENV !== 'production') set('debug', true);

    this.connecting = connect(dbConnection.url);
    this.connecting.catch(error => this.handleFailure(error));
  }

  public async onApplicationShutdown(): Promise<void> {
    await this.close();
  }

  /**
   * Closes the connection. Never throws, and is safe to call more than once.
   *
   * Teardown runs from a shutdown hook *and* from the integration suites' `afterAll`, and a failure to
   * disconnect is not something a caller can act on — the process is on its way out either way. Logging
   * it and resolving keeps a noisy socket error from turning into a failed test suite.
   */
  public async close(): Promise<void> {
    // Nothing to close when the connection never started (a failed bootstrap, or a unit test that built a
    // partial module graph).
    if (!this.connecting) return;

    try {
      await disconnect();
      // eslint-disable-next-line no-console
      console.log('Disconnected from MongoDB');
    } catch (error) {
      logger.error(`Error closing database connection: ${error}`);
    } finally {
      this.connecting = null;
    }
  }

  /**
   * Reports an unreachable database in terms an operator can act on, then stops.
   *
   * The exit is skipped under Jest so a broken harness reports its own failures rather than killing the
   * worker from inside a module hook.
   */
  private handleFailure(error: unknown): void {
    logger.error(
      [
        `Cannot reach MongoDB at ${redactUrlCredentials(dbConnection.url)}.`,
        `  ${error instanceof Error ? error.message : String(error)}`,
        `  • Start a local instance:  docker compose up -d mongo`,
        `  • Or point DB_URI (or DB_HOST/DB_PORT) at a reachable instance.`,
      ].join('\n'),
    );

    if (shouldExitOnStartupFailure(NODE_ENV, process.env.JEST_WORKER_ID)) process.exit(1);
  }
}

/**
 * Whether a start-up failure should stop the process.
 *
 * Extracted so the decision is testable without spawning a process: the behaviour it encodes is
 * deliberate (fail fast in every real environment, stay alive under a test runner) and easy to break by
 * accident when the failure handling is edited.
 */
export const shouldExitOnStartupFailure = (env: string | undefined, testWorkerId: string | undefined): boolean => env !== 'test' && !testWorkerId;
