#!/usr/bin/env node
/*
  Script: generate-signing-key.ts
  Generates the ECDSA P-256 key pair used to sign firmware images.

  Usage:
    npm run signing:generate-key
    SIGNING_KEY_PASSPHRASE='...' npm run signing:generate-key     # writes an encrypted key
    npm run signing:generate-key -- --force                       # overwrite an existing key

  The private key is written as PKCS#8 PEM with mode 0600. When `SIGNING_KEY_PASSPHRASE` is set the
  key is encrypted with it (aes-256-cbc) and the same value must be present in the server's
  environment. When it is not set the key is written unencrypted and a warning is printed.

  Overwriting an existing key is refused unless `--force` is passed: replacing the signing key
  invalidates every signature produced with the previous one, which on a fleet with secure boot
  enabled is an unrecoverable state for already-provisioned devices.
*/

import { createPublicKey, generateKeyPairSync } from 'crypto';
import { chmodSync, existsSync, mkdirSync, writeFileSync } from 'fs';
import { dirname } from 'path';
import { SIGNING_KEY_PASSPHRASE } from '@config';
import { logger } from '@utils/logger';
import { publicKeyFingerprint, resolveBaseDir } from '@utils/safe-path';

const DEFAULT_KEY_PATH = 'keys/firmware-signing.pem';

const run = () => {
  const argv = process.argv.slice(2);
  const keyPath = resolveBaseDir(process.env.SIGNING_KEY_PATH || DEFAULT_KEY_PATH);

  if (existsSync(keyPath) && !argv.includes('--force')) {
    throw new Error(`${keyPath} already exists. Refusing to overwrite a signing key; pass --force only if you intend to retire it.`);
  }

  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });

  const privatePem = SIGNING_KEY_PASSPHRASE
    ? privateKey.export({ type: 'pkcs8', format: 'pem', cipher: 'aes-256-cbc', passphrase: SIGNING_KEY_PASSPHRASE })
    : privateKey.export({ type: 'pkcs8', format: 'pem' });

  mkdirSync(dirname(keyPath), { recursive: true });
  writeFileSync(keyPath, privatePem, { mode: 0o600 });
  chmodSync(keyPath, 0o600);

  const publicPem = createPublicKey(privateKey).export({ type: 'spki', format: 'pem' }) as string;
  const fingerprint = publicKeyFingerprint(publicKey);

  logger.info(`Wrote ${keyPath} (mode 0600, ${SIGNING_KEY_PASSPHRASE ? 'encrypted' : 'unencrypted'})`);

  if (!SIGNING_KEY_PASSPHRASE) {
    logger.warn('No SIGNING_KEY_PASSPHRASE was set, so the key is unencrypted. Anyone who can read the file can sign firmware.');
  }

  process.stdout.write(
    [
      '',
      `  Fingerprint: ${fingerprint}`,
      '',
      '  Public key (share with devices / verification tooling):',
      '',
      publicPem.replace(/^/gm, '    '),
      '  Keep the private key off version control and back it up: losing it prevents signing updates',
      '  for devices that already trust it.',
      '',
    ].join('\n'),
  );
};

try {
  run();
  process.exit(0);
} catch (error) {
  logger.error(`generate-signing-key failed: ${(error as Error).message}`);
  process.exit(1);
}
