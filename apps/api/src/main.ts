import { NODE_ENV, PORT } from '@config';
import { createApplication, startApplication } from '@bootstrap/create-application';

/**
 * Entry point.
 *
 * The order is deliberate: the application graph is built first (which validates the environment and
 * starts the database connection), and only then is the port bound. A misconfigured environment or an
 * unreachable database therefore fails before the process claims a port, which keeps the failure
 * legible instead of producing a listening server that answers 500s.
 */
const bootstrap = async (): Promise<void> => {
  const app = await createApplication();
  await startApplication(app, PORT || 3000);
};

bootstrap().catch(error => {
  // Reaching here means start-up failed in a way that was not already reported with a remedy. The
  // stack is logged rather than swallowed so the cause is visible under a process manager.
  // eslint-disable-next-line no-console
  console.error(`Fatal error during start-up (NODE_ENV=${NODE_ENV || 'development'}):`, error);
  process.exit(1);
});
