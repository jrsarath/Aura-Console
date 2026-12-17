import { createHash, generateKeyPairSync } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString('utf8').replace(/\r?\n$/, '');
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  let outPath = 'keys/firmware-signing.pem';
  let force = false;
  let passphraseStdin = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]!;
    if (arg === '--force') force = true;
    else if (arg === '--passphrase-stdin') passphraseStdin = true;
    else if (arg === '--out' && argv[i + 1]) outPath = argv[++i]!;
    else if (arg.startsWith('--out=')) outPath = arg.slice('--out='.length);
  }

  const absOut = path.resolve(process.cwd(), outPath);
  if (fs.existsSync(absOut) && !force) {
    throw new Error(`Signing key already exists at ${absOut} (pass --force to overwrite)`);
  }

  const passphrase = passphraseStdin ? await readStdin() : process.env.SIGNING_KEY_PASSPHRASE;
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });

  const privatePem = passphrase
    ? privateKey.export({ type: 'pkcs8', format: 'pem', cipher: 'aes-256-cbc', passphrase }).toString()
    : privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

  const spkiDer = publicKey.export({ type: 'spki', format: 'der' });
  const fingerprint = createHash('sha256').update(spkiDer).digest('hex');

  fs.mkdirSync(path.dirname(absOut), { recursive: true });
  fs.writeFileSync(absOut, privatePem, { mode: 0o600 });
  fs.chmodSync(absOut, 0o600);

  process.stdout.write(`Generated ECDSA P-256 signing key at ${absOut} (mode 0600)\n`);
  process.stdout.write(`Key fingerprint (SHA-256 SPKI): ${fingerprint}\n`);
}

main().catch((err: unknown) => {
  process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
  process.exitCode = 1;
});
