import 'dotenv/config';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '@/app.module';
import { AgentCredentialsService } from '@/modules/agent-credentials/agent-credentials.service';

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  let agentId = '';
  let name = '';
  let expiresInDays: number | undefined;
  let rotateTarget = '';
  let revokeTarget = '';
  let listMode = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]!;
    if (arg === '--list') listMode = true;
    else if (arg === '--agent-id' && argv[i + 1]) agentId = argv[++i]!;
    else if (arg === '--name' && argv[i + 1]) name = argv[++i]!;
    else if (arg === '--expires-in-days' && argv[i + 1]) expiresInDays = Number.parseInt(argv[++i]!, 10);
    else if (arg === '--rotate' && argv[i + 1]) rotateTarget = argv[++i]!;
    else if (arg === '--revoke' && argv[i + 1]) revokeTarget = argv[++i]!;
  }

  const app = await NestFactory.createApplicationContext(AppModule, { logger: false });
  try {
    const service = app.get(AgentCredentialsService);

    if (listMode) {
      const { items } = await service.list({ limit: 200 });
      for (const item of items) {
        process.stdout.write(`${item.agentId}\t${item.effectiveStatus}\t${item.name}\t${item.expiresAt ?? 'never'}\n`);
      }
      return;
    }

    if (rotateTarget) {
      const res = await service.rotate(rotateTarget, expiresInDays, true);
      process.stdout.write(`Rotated agent ${res.credential.agentId}\nToken (shown once): ${res.token}\n`);
      return;
    }

    if (revokeTarget) {
      const res = await service.revoke(revokeTarget, 'cli', true);
      process.stdout.write(`Revoked agent ${res.agentId}\n`);
      return;
    }

    if (!agentId || !name) {
      throw new Error('Usage: create-agent --agent-id <id> --name <name> [--expires-in-days <n>] | --rotate <agentId> | --revoke <agentId> | --list');
    }

    const res = await service.create({ agentId, name, expiresInDays }, 'cli');
    process.stdout.write(`Created agent ${res.credential.agentId}\nToken (shown once): ${res.token}\n`);
  } finally {
    await app.close();
  }
}

main().catch((err: unknown) => {
  process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
  process.exitCode = 1;
});
