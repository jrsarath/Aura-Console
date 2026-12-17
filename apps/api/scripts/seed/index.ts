import 'dotenv/config';
import { loadAppConfig } from '@/config/env.schema';

export function assertSeedAllowed(nodeEnv: string): void {
  if (nodeEnv === 'production') {
    throw new Error('Refusing to run development seed script when NODE_ENV=production');
  }
}

async function main(): Promise<void> {
  const config = loadAppConfig(process.env);
  assertSeedAllowed(config.nodeEnv);
  process.stdout.write(
    `Aura Console dev seed verified for ${config.nodeEnv} (${config.databaseUrl.replace(/:[^:@/]+@/, ':***@')}). Domain fixtures will populate starting in Phase 1.\n`,
  );
}

const isDirect = process.argv[1]?.endsWith('seed/index.ts') || process.argv[1]?.endsWith('seed/index.js');
if (isDirect) {
  main().catch((err: unknown) => {
    process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
    process.exitCode = 1;
  });
}
