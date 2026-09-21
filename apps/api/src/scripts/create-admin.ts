#!/usr/bin/env node
/*
  Script: create-admin.ts
  Creates an operator account, or resets the password of an existing one.

  Usage:
    npm run create-admin -- --email=ops@example.com [--name="Ops"] [--role=admin]
    echo "$STRONG_PASSWORD" | npm run create-admin -- --email=ops@example.com --password-stdin
    npm run create-admin -- --email=ops@example.com --update

  Options:
    --email            Account email (required)
    --name             Display name (defaults to the email local part)
    --role             admin | operator | viewer         (default: admin)
    --password-stdin   Read the password from stdin instead of generating one
    --update           If the account exists, reset its password and role instead of failing
    --help             Show this message

  Password sources, in order of precedence:
    1. ADMIN_PASSWORD environment variable
    2. --password-stdin
    3. A generated 32-character random password, printed once

  Passwords are never accepted as command-line arguments: arguments are visible in shell history and
  in the process list. The environment variable is preferable to typing a password inline.
*/

import { randomBytes } from 'crypto';
import { createInterface } from 'readline';
import { connect, disconnect } from 'mongoose';
import { NODE_ENV } from '@config';
import { dbConnection } from '@database';
import UserModel from '@modules/auth/user.model';
import AuthService from '@modules/auth/auth.service';
import { logger } from '@utils/logger';
import { hasCapability, isUserRole } from '@utils/rbac';
import { validatePasswordStrength } from '@utils/password.util';

interface Options {
  email: string;
  name?: string;
  role: 'admin' | 'operator' | 'viewer';
  passwordStdin: boolean;
  update: boolean;
}

const parseArgs = (argv: string[]): Options => {
  const get = (flag: string): string | undefined => {
    const withEquals = argv.find(argument => argument.startsWith(`--${flag}=`));
    if (withEquals) return withEquals.slice(flag.length + 3);

    const index = argv.indexOf(`--${flag}`);
    if (index >= 0 && index + 1 < argv.length && !argv[index + 1].startsWith('--')) return argv[index + 1];

    return undefined;
  };

  const role = get('role') ?? 'admin';
  if (!isUserRole(role)) throw new Error(`Invalid --role "${role}". Expected admin, operator or viewer.`);

  const email = get('email');
  if (!email) throw new Error('--email is required');

  return {
    email,
    name: get('name'),
    role,
    passwordStdin: argv.includes('--password-stdin'),
    update: argv.includes('--update'),
  };
};

const readLineFromStdin = async (): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = createInterface({ input: process.stdin, terminal: false });
    reader.once('line', line => {
      reader.close();
      resolve(line.trim());
    });
    reader.once('error', reject);
  });

/** Ambiguous characters (0/O, 1/l/I) are excluded so a printed password can be transcribed safely. */
const generatePassword = (): string => {
  const alphabet = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(32);

  let password = '';
  for (let i = 0; i < 32; i++) {
    password += alphabet[bytes[i] % alphabet.length];
  }

  return password;
};

const resolvePassword = async (options: Options): Promise<{ password: string; generated: boolean }> => {
  if (process.env.ADMIN_PASSWORD) return { password: process.env.ADMIN_PASSWORD, generated: false };
  if (options.passwordStdin) {
    const password = await readLineFromStdin();
    if (!password) throw new Error('No password received on stdin');
    return { password, generated: false };
  }

  return { password: generatePassword(), generated: true };
};

async function main() {
  if (process.argv.includes('--help')) {
    process.stdout.write(
      'Usage: npm run create-admin -- --email=<address> [--name=<display name>] [--role=admin|operator|viewer] [--password-stdin] [--update]\n',
    );
    return;
  }

  const options = parseArgs(process.argv.slice(2));
  const authService = new AuthService();

  await connect(dbConnection.url);

  try {
    const email = options.email.trim().toLowerCase();
    const name = options.name?.trim() || email.split('@')[0];
    const existing = await UserModel.findOne({ email });

    if (existing && !options.update) {
      throw new Error(`An account already exists for ${email}. Re-run with --update to reset its password and role.`);
    }

    const { password, generated } = await resolvePassword(options);

    const strengthError = validatePasswordStrength(password, [email.split('@')[0], name]);
    if (strengthError) throw new Error(`Password rejected: ${strengthError}`);

    if (existing) {
      // The administrative service methods refuse self-directed role changes, so the bootstrap path
      // sets the role directly after revoking sessions via the password reset.
      await authService.resetUserPassword(String(existing._id), password);
      await UserModel.updateOne({ _id: existing._id }, { $set: { role: options.role, status: 'active' } });

      logger.info(`Updated existing account ${email} (role: ${options.role}); sign-in sessions were revoked.`);
    } else {
      const created = await authService.createUser({ email, name, role: options.role, password });
      logger.info(`Created ${created.role} account ${created.email}`);
    }

    if (!hasCapability(options.role, 'users:manage')) {
      logger.warn(`Role "${options.role}" cannot manage users. At least one admin account is required to administer the dashboard.`);
    }

    if (generated) {
      // Printed once, to stdout rather than the log files, so it is not persisted.
      process.stdout.write(
        `\n  One-time password for ${email}:\n\n    ${password}\n\n  This will not be shown again. Change it after signing in.\n\n`,
      );
    }
  } finally {
    await disconnect();
  }
}

main()
  .then(() => {
    process.exit(0);
  })
  .catch((error: Error) => {
    logger.error(`create-admin failed: ${error.message}`);
    if (NODE_ENV !== 'production') {
      logger.debug(String(error.stack));
    }
    process.exit(1);
  });
