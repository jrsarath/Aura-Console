import { createPublicKey, generateKeyPairSync, verify as cryptoVerify } from 'crypto';
import { chmodSync, mkdtempSync, readFileSync, rmSync, truncateSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { HttpException } from '@common/exceptions/http.exception';
import SigningService, { MAX_SIGN_BYTES, getSigningService, setSigningService } from '@modules/signing/signing.service';
import { hashFileSha256 } from '@utils/safe-path';

/**
 * Cryptographic behaviour is verified against Node's own primitives (and DER encoding, which is what
 * `openssl dgst` and `espsecure.py` consume), not just against the service's own verify method.
 * Keys are generated per test, so nothing here depends on a checked-in key.
 */

const privateKeyPem = (curve: 'prime256v1' | 'secp384r1' | 'secp521r1' = 'prime256v1'): string =>
  generateKeyPairSync('ec', { namedCurve: curve }).privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

const serviceFor = (pem: string, passphrase?: string): SigningService =>
  new SigningService({ privateKeyPem: pem, passphrase, enforceFilePermissions: false });

describe('SigningService', () => {
  let workspace: string;
  let artifactPath: string;
  const artifactBytes = Buffer.from('a-firmware-image-payload');

  beforeAll(() => {
    workspace = mkdtempSync(join(tmpdir(), 'aura-signing-'));
    artifactPath = join(workspace, 'firmware-1.0.0.bin');
    writeFileSync(artifactPath, artifactBytes);
  });

  afterAll(() => {
    rmSync(workspace, { recursive: true, force: true });
    setSigningService(null);
  });

  describe('getKeyInfo', () => {
    it('reports the algorithm, curve and a formatted fingerprint', () => {
      const info = serviceFor(privateKeyPem()).getKeyInfo();

      expect(info.algorithm).toBe('ecdsa-p256-sha256');
      expect(info.curve).toBe('prime256v1');
      expect(info.fingerprint).toMatch(/^sha256:([0-9a-f]{2}:){31}[0-9a-f]{2}$/);
    });

    it('returns the public key only, never private material', () => {
      const info = serviceFor(privateKeyPem()).getKeyInfo();

      expect(info.publicKeyPem).toContain('BEGIN PUBLIC KEY');
      expect(info.publicKeyPem).not.toContain('PRIVATE');
      expect(JSON.stringify(info)).not.toContain('PRIVATE');
    });

    it('is stable for the same key and distinct across keys', () => {
      const pem = privateKeyPem();
      const other = privateKeyPem();

      expect(serviceFor(pem).getKeyInfo().fingerprint).toBe(serviceFor(pem).getKeyInfo().fingerprint);
      expect(serviceFor(pem).getKeyInfo().fingerprint).not.toBe(serviceFor(other).getKeyInfo().fingerprint);
    });
  });

  describe('signFile', () => {
    it('produces a DER signature over the exact bytes on disk', async () => {
      const service = serviceFor(privateKeyPem());
      const result = await service.signFile(artifactPath);

      expect(result.algorithm).toBe('ecdsa-p256-sha256');
      expect(result.size).toBe(artifactBytes.length);
      expect(result.signature.length).toBeGreaterThan(0);
      expect(result.signatureB64).toBe(result.signature.toString('base64'));
      expect(result.artifactSha256).toBe(await hashFileSha256(artifactPath));
    });

    it('produces a signature that Node itself verifies with the exported public key', async () => {
      const service = serviceFor(privateKeyPem());
      const { publicKeyPem } = service.getKeyInfo();
      const result = await service.signFile(artifactPath);

      const valid = cryptoVerify('sha256', readFileSync(artifactPath), { key: createPublicKey(publicKeyPem), dsaEncoding: 'der' }, result.signature);

      expect(valid).toBe(true);
    });

    it('is ECDSA, so two signatures over the same bytes differ yet both verify', async () => {
      const service = serviceFor(privateKeyPem());

      const first = await service.signFile(artifactPath);
      const second = await service.signFile(artifactPath);

      expect(first.signature.equals(second.signature)).toBe(false);
      await expect(service.verifyFile(artifactPath, first.signature)).resolves.toMatchObject({ valid: true });
      await expect(service.verifyFile(artifactPath, second.signature)).resolves.toMatchObject({ valid: true });
    });

    it('refuses a file beyond the signing size limit', async () => {
      const oversized = join(workspace, 'oversized.bin');
      writeFileSync(oversized, '');
      // Sparse file: instant to create, and larger than the cap without writing real bytes.
      truncateSync(oversized, MAX_SIGN_BYTES + 1);

      try {
        await serviceFor(privateKeyPem()).signFile(oversized);
        throw new Error('expected a rejection');
      } catch (error) {
        expect((error as HttpException).status).toBe(413);
      } finally {
        rmSync(oversized, { force: true });
      }
    });
  });

  describe('verifyFile', () => {
    it('accepts a valid signature', async () => {
      const service = serviceFor(privateKeyPem());
      const { signature } = await service.signFile(artifactPath);

      await expect(service.verifyFile(artifactPath, signature)).resolves.toMatchObject({ valid: true, size: artifactBytes.length });
    });

    it('rejects a signature over different bytes', async () => {
      const service = serviceFor(privateKeyPem());
      const { signature } = await service.signFile(artifactPath);

      const tampered = join(workspace, 'tampered.bin');
      writeFileSync(tampered, Buffer.from('a-firmware-image-payloaX')); // one byte changed

      await expect(service.verifyFile(tampered, signature)).resolves.toMatchObject({ valid: false });
    });

    it('rejects a signature from a different key', async () => {
      const signer = serviceFor(privateKeyPem());
      const verifier = serviceFor(privateKeyPem());
      const { signature } = await signer.signFile(artifactPath);

      await expect(verifier.verifyFile(artifactPath, signature)).resolves.toMatchObject({ valid: false });
    });

    it('returns false rather than throwing for a malformed signature', async () => {
      const service = serviceFor(privateKeyPem());

      await expect(service.verifyFile(artifactPath, Buffer.from('not-a-signature'))).resolves.toMatchObject({ valid: false });
      await expect(service.verifyFile(artifactPath, Buffer.alloc(0))).resolves.toMatchObject({ valid: false });
    });
  });

  describe('verifyFileWithPublicKey', () => {
    it('verifies against an explicitly supplied public key', async () => {
      const service = serviceFor(privateKeyPem());
      const { publicKeyPem } = service.getKeyInfo();
      const { signature } = await service.signFile(artifactPath);

      await expect(service.verifyFileWithPublicKey(artifactPath, signature, publicKeyPem)).resolves.toMatchObject({ valid: true });
    });

    it('reports the fingerprint of the supplied key', async () => {
      const signer = serviceFor(privateKeyPem());
      const other = serviceFor(privateKeyPem());

      const { signature } = await signer.signFile(artifactPath);
      const result = await signer.verifyFileWithPublicKey(artifactPath, signature, other.getKeyInfo().publicKeyPem);

      expect(result.valid).toBe(false);
      expect(result.keyFingerprint).toBe(other.getKeyInfo().fingerprint);
    });
  });

  describe('signature files', () => {
    it('writes and reads a .sig next to the artifact', async () => {
      const service = serviceFor(privateKeyPem());
      const { signature } = await service.signFile(artifactPath);

      const written = service.writeSignatureFile(artifactPath, signature);
      expect(written).toBe(`${artifactPath}.sig`);

      const readBack = service.readSignatureFile(artifactPath);
      expect(readBack?.equals(signature)).toBe(true);
    });

    it('reports null when an artifact has never been signed', () => {
      const service = serviceFor(privateKeyPem());
      expect(service.readSignatureFile(join(workspace, 'unsigned.bin'))).toBeNull();
    });
  });

  describe('key validation', () => {
    it('rejects a key on an unsupported curve', () => {
      const service = serviceFor(privateKeyPem('secp384r1'));

      expect(service.isConfigured()).toBe(false);
      expect(() => service.getKeyInfo()).toThrow(/curve/);
    });

    it('rejects a non-EC key', () => {
      const rsaPem = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

      expect(() => serviceFor(rsaPem).getKeyInfo()).toThrow(/unsupported signing key type/);
    });

    it('requires the passphrase for an encrypted key', () => {
      const encrypted = generateKeyPairSync('ec', { namedCurve: 'prime256v1' }).privateKey.export({
        type: 'pkcs8',
        format: 'pem',
        cipher: 'aes-256-cbc',
        passphrase: 'key-passphrase',
      }) as string;

      expect(() => serviceFor(encrypted).getKeyInfo()).toThrow(/SIGNING_KEY_PASSPHRASE/);
      expect(serviceFor(encrypted, 'key-passphrase').getKeyInfo().encrypted).toBe(true);
    });

    it('reports a missing key file as unavailable rather than crashing', () => {
      const service = new SigningService({ keyPath: join(workspace, 'absent', 'key.pem') });

      expect(service.isConfigured()).toBe(false);
      expect(() => service.getKeyInfo()).toThrow(HttpException);
    });

    it('refuses a group/world-readable key file in production mode', () => {
      const keyPath = join(workspace, 'loose-key.pem');
      writeFileSync(keyPath, privateKeyPem(), { mode: 0o644 });
      chmodSync(keyPath, 0o644);

      expect(() => new SigningService({ keyPath, enforceFilePermissions: true }).getKeyInfo()).toThrow(/group\/world readable/);
    });

    it('loads a 0600 key file and reports the configured path', () => {
      const keyPath = join(workspace, 'tight-key.pem');
      writeFileSync(keyPath, privateKeyPem(), { mode: 0o600 });
      chmodSync(keyPath, 0o600);

      const service = new SigningService({ keyPath, enforceFilePermissions: true });
      expect(service.getKeyInfo().keyPath).toBe(keyPath);
    });

    it('drops cached key material on reset', () => {
      const service = serviceFor(privateKeyPem());

      expect(service.isConfigured()).toBe(true);
      service.reset();
      // Still configured — the key is reloaded from the same source on next use.
      expect(service.isConfigured()).toBe(true);
    });
  });

  describe('process-wide singleton', () => {
    it('returns the same instance until replaced', () => {
      const original = getSigningService();
      expect(getSigningService()).toBe(original);

      const replacement = serviceFor(privateKeyPem());
      setSigningService(replacement);

      expect(getSigningService()).toBe(replacement);
      setSigningService(null);
      expect(getSigningService()).not.toBe(replacement);
    });
  });
});
