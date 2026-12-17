import 'dotenv/config';
import 'reflect-metadata';
import { USER_ROLES, type UserRole } from '@aura/contracts';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '@/app.module';
import { UsersService } from '@/modules/users/users.service';

interface ParsedArgs {
  email: string;
  name: string;
  role: UserRole;
  update: boolean;
  passwordStdin: boolean;
}

export function parseCreateAdminArgs(argv: readonly string[]): ParsedArgs {
  let email = '';
  let name = '';
  let role: UserRole = 'admin';
  let update = false;
  let passwordStdin = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]!;
    if (arg === '--password' || arg.startsWith('--password=')) {
      throw new Error('Passwords must never be passed as CLI flags. Use --password-stdin or ADMIN_PASSWORD.');
    }
    if (arg === '--update') {
      update = true;
    } else if (arg === '--password-stdin') {
      passwordStdin = true;
    } else if (arg === '--email' && argv[i + 1]) {
      email = argv[++i]!;
    } else if (arg.startsWith('--email=')) {
      email = arg.slice('--email='.length);
    } else if (arg === '--name' && argv[i + 1]) {
      name = argv[++i]!;
    } else if (arg.startsWith('--name=')) {
      name = arg.slice('--name='.length);
    } else if (arg === '--role' && argv[i + 1]) {
      const candidate = argv[++i] as UserRole;
      if (!(USER_ROLES as readonly string[]).includes(candidate)) {
        throw new Error(`Invalid role "${candidate}". Must be one of: ${USER_ROLES.join(', ')}`);
      }
      role = candidate;
    } else if (arg.startsWith('--role=')) {
      const candidate = arg.slice('--role='.length) as UserRole;
      if (!(USER_ROLES as readonly string[]).includes(candidate)) {
        throw new Error(`Invalid role "${candidate}". Must be one of: ${USER_ROLES.join(', ')}`);
      }
      role = candidate;
    }
  }

  if (!email) throw new Error('--email is required');
  if (!name) throw new Error('--name is required');

  return { email, name, role, update, passwordStdin };
}

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString('utf8').replace(/\r?\n$/, '');
}

async function main(): Promise<void> {
  const args = parseCreateAdminArgs(process.argv.slice(2));
  let password: string | undefined;
  if (args.passwordStdin) {
    password = await readStdin();
  } else if (process.env.ADMIN_PASSWORD) {
    password = process.env.ADMIN_PASSWORD;
  }

  const app = await NestFactory.createApplicationContext(AppModule, { logger: false });
  try {
    const usersService = app.get(UsersService);
    const res = await usersService.upsertCliOperator({
      email: args.email,
      name: args.name,
      role: args.role,
      password,
      update: args.update,
    });

    process.stdout.write(
      `${res.created ? 'Created' : 'Updated'} operator ${res.user.email} (${res.user.role}, id=${res.user.id})\n`,
    );
    if (res.generatedPassword) {
      process.stdout.write(`Generated password (shown once): ${res.generatedPassword}\n`);
    }
  } finally {
    await app.close();
  }
}

const isDirect =
  process.argv[1]?.endsWith('create-admin/index.ts') ||
  process.argv[1]?.endsWith('create-admin/index.js');
if (isDirect) {
  main().catch((err: unknown) => {
    process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
    process.exitCode = 1;
  });
}
