import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';

export interface StartedTestPostgres {
  container: StartedPostgreSqlContainer;
  databaseUrl: string;
  stop: () => Promise<void>;
}

export async function startTestPostgres(): Promise<StartedTestPostgres> {
  const container = await new PostgreSqlContainer('postgres:16-alpine')
    .withDatabase('aura_console_test')
    .withUsername('aura')
    .withPassword('aura')
    .start();

  return {
    container,
    databaseUrl: container.getConnectionUri(),
    stop: async () => {
      await container.stop();
    },
  };
}
