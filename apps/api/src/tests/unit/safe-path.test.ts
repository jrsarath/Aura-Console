import { mkdtempSync, mkdirSync, realpathSync, rmSync, writeFileSync, symlinkSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { HttpException } from '@common/exceptions/http.exception';
import {
  assertSafePathSegment,
  hashFileSha256,
  isWithin,
  MAX_PATH_SEGMENT_LENGTH,
  resolveBaseDir,
  resolveDirectoryWithinBase,
  resolveRelativeWithinBase,
} from '@utils/safe-path';

/**
 * Path containment is the boundary between an HTTP request and the filesystem, so these tests cover
 * the escapes that matter: traversal, absolute paths, NUL injection, backslash tricks, and symlinks
 * that point outside the tree.
 */
describe('safe-path', () => {
  let base: string;
  let outside: string;

  beforeAll(() => {
    base = realpathSync(mkdtempSync(join(tmpdir(), 'aura-base-')));
    outside = realpathSync(mkdtempSync(join(tmpdir(), 'aura-outside-')));

    mkdirSync(join(base, 'climate', '2'), { recursive: true });
    writeFileSync(join(base, 'climate', '2', 'firmware.bin'), 'FIRMWARE');
    writeFileSync(join(base, 'top.bin'), 'TOP');
    mkdirSync(join(base, 'adir'));
    writeFileSync(join(outside, 'secret.bin'), 'SECRET');

    // A symlink inside the tree pointing outside it must not be followed.
    symlinkSync(join(outside, 'secret.bin'), join(base, 'escape.bin'));
    // ...including when it points at an outside *directory*.
    symlinkSync(outside, join(base, 'escape-dir'));
    mkdirSync(join(outside, 'nested'), { recursive: true });
  });

  afterAll(() => {
    rmSync(base, { recursive: true, force: true });
    rmSync(outside, { recursive: true, force: true });
  });

  describe('isWithin', () => {
    it('accepts the base itself and its descendants', () => {
      expect(isWithin(base, base)).toBe(true);
      expect(isWithin(base, join(base, 'a', 'b.txt'))).toBe(true);
    });

    it('rejects a sibling directory sharing a name prefix', () => {
      // The classic prefix bug: /data/firmware-evil must not pass a check for /data/firmware.
      expect(isWithin('/data/firmware', '/data/firmware-evil/x.bin')).toBe(false);
    });

    it('rejects paths that resolve above the base', () => {
      expect(isWithin(base, join(base, '..', 'elsewhere'))).toBe(false);
    });
  });

  describe('resolveRelativeWithinBase', () => {
    it('resolves a nested file to its real path', () => {
      expect(resolveRelativeWithinBase(base, 'climate/2/firmware.bin')).toBe(join(base, 'climate', '2', 'firmware.bin'));
    });

    it('resolves a top-level file', () => {
      expect(resolveRelativeWithinBase(base, 'top.bin')).toBe(join(base, 'top.bin'));
    });

    it('rejects traversal in every syntactic form', () => {
      const attempts = ['../secret.bin', '../../etc/passwd', 'climate/../../secret.bin', 'a/../../../etc/passwd', './../outside.txt', '..'];

      for (const attempt of attempts) {
        expect(() => resolveRelativeWithinBase(base, attempt)).toThrow(HttpException);
      }
    });

    it('rejects absolute paths', () => {
      for (const attempt of ['/etc/passwd', join(outside, 'secret.bin')]) {
        expect(() => resolveRelativeWithinBase(base, attempt)).toThrow(HttpException);
      }
    });

    it('rejects NUL bytes and backslash paths', () => {
      expect(() => resolveRelativeWithinBase(base, 'top.bin\0.txt')).toThrow(HttpException);
      expect(() => resolveRelativeWithinBase(base, '..\\..\\etc\\passwd')).toThrow(HttpException);
      expect(() => resolveRelativeWithinBase(base, 'climate\\2\\firmware.bin')).toThrow(HttpException);
    });

    it('rejects non-string and empty input', () => {
      for (const attempt of [undefined, null, '', '   ', 42, {}, []]) {
        expect(() => resolveRelativeWithinBase(base, attempt)).toThrow(HttpException);
      }
    });

    it('reports a missing file as 404 and a rejected path as 400', () => {
      try {
        resolveRelativeWithinBase(base, 'climate/2/absent.bin');
        throw new Error('expected a rejection');
      } catch (error) {
        expect((error as HttpException).status).toBe(404);
      }

      try {
        resolveRelativeWithinBase(base, '../secret.bin');
        throw new Error('expected a rejection');
      } catch (error) {
        expect((error as HttpException).status).toBe(400);
      }
    });

    it('rejects a directory when a file is required', () => {
      expect(() => resolveRelativeWithinBase(base, 'adir')).toThrow(HttpException);
    });

    it('allows a directory to be resolved when requireFile is false', () => {
      expect(resolveRelativeWithinBase(base, 'adir', { requireFile: false })).toBe(join(base, 'adir'));
    });

    it('refuses to follow a symlink that escapes the base', () => {
      expect(() => resolveRelativeWithinBase(base, 'escape.bin')).toThrow(HttpException);
    });

    it('tolerates redundant separators and dot segments that stay inside', () => {
      expect(resolveRelativeWithinBase(base, './climate//2/./firmware.bin')).toBe(join(base, 'climate', '2', 'firmware.bin'));
    });
  });

  describe('assertSafePathSegment', () => {
    it('returns a legitimate single segment unchanged', () => {
      for (const segment of ['climate', '2.0.0', 'firmware-1.0.0.bin', 'revA', '0']) {
        expect(assertSafePathSegment(segment, 'Invalid device name')).toBe(segment);
      }
    });

    it('rejects traversal, separators and absolute paths in every encoding that reaches a handler', () => {
      const attempts = [
        '..',
        '.',
        '../../etc/passwd',
        'climate/../../etc',
        'a/b',
        '/etc/passwd',
        'C:\\Windows',
        '..\\..\\etc',
        '..%2f..%2fetc',
        '..%5c..%5cetc',
        'x/..',
        'x\\..',
      ];

      for (const attempt of attempts) {
        expect(() => assertSafePathSegment(attempt, 'Invalid device name')).toThrow(HttpException);
      }
    });

    it('treats a doubly-encoded traversal as an opaque name that resolves to nothing', () => {
      // `%2e%2e%2fetc` only becomes `/etc` if something decodes it a second time. Express does not, so
      // the value is a single (nonsensical) directory name — accepting it is safe, and this test pins
      // that it can never reach outside the base even so.
      const attempt = '%2e%2e%2fetc';

      expect(assertSafePathSegment(attempt, 'Invalid device name')).toBe(attempt);
      expect(resolveDirectoryWithinBase(base, attempt, 'Invalid device name')).toBeNull();
      expect(() => resolveRelativeWithinBase(base, attempt)).toThrow(HttpException);
    });

    it('rejects control characters, NUL and hidden names', () => {
      for (const attempt of ['climate\u0000', 'cli\nmate', '\u0007bell', '.hidden', '.env.production.local']) {
        expect(() => assertSafePathSegment(attempt, 'Invalid device name')).toThrow(HttpException);
      }
    });

    it('rejects empty, untrimmed, trailing-dot and over-long values', () => {
      for (const attempt of ['', '   ', ' climate', 'climate ', 'climate.', 'a'.repeat(MAX_PATH_SEGMENT_LENGTH + 1)]) {
        expect(() => assertSafePathSegment(attempt, 'Invalid device name')).toThrow(HttpException);
      }

      expect(assertSafePathSegment('a'.repeat(MAX_PATH_SEGMENT_LENGTH), 'Invalid device name')).toHaveLength(MAX_PATH_SEGMENT_LENGTH);
    });

    it('rejects non-string input', () => {
      for (const attempt of [undefined, null, 42, {}, [], true]) {
        expect(() => assertSafePathSegment(attempt, 'Invalid device name')).toThrow(HttpException);
      }
    });

    it('reports the caller-supplied message and a 400 status', () => {
      try {
        assertSafePathSegment('..', 'Invalid firmware filename');
        throw new Error('expected a rejection');
      } catch (error) {
        expect((error as HttpException).status).toBe(400);
        expect((error as HttpException).message).toBe('Invalid firmware filename');
        expect(JSON.stringify(error)).not.toContain('..');
      }
    });
  });

  describe('resolveDirectoryWithinBase', () => {
    it('resolves a legitimate nested directory and accepts the base itself', () => {
      expect(resolveDirectoryWithinBase(base, 'climate/2', 'Invalid device name')).toBe(join(base, 'climate', '2'));
      expect(resolveDirectoryWithinBase(base, 'adir', 'Invalid device name')).toBe(join(base, 'adir'));
    });

    it('returns null for a target that does not exist or is not a directory', () => {
      expect(resolveDirectoryWithinBase(base, 'ghost', 'Invalid device name')).toBeNull();
      expect(resolveDirectoryWithinBase(base, 'top.bin', 'Invalid device name')).toBeNull();
    });

    it('rejects traversal and absolute paths rather than reporting them as missing', () => {
      for (const attempt of ['../..', '../../etc', '/etc', outside, 'climate/../../..']) {
        expect(() => resolveDirectoryWithinBase(base, attempt, 'Invalid device name')).toThrow(HttpException);
      }
    });

    it('refuses a symlinked directory that escapes the base', () => {
      expect(() => resolveDirectoryWithinBase(base, 'escape-dir', 'Invalid device name')).toThrow(HttpException);
      expect(() => resolveDirectoryWithinBase(base, 'escape-dir/nested', 'Invalid device name')).toThrow(HttpException);
    });

    it('allows the base directory itself to be a symlink', () => {
      // Mounting firmware from another volume is a legitimate deployment, so the comparison is made
      // against the base's real path rather than against the configured string.
      const linkedBase = join(outside, 'linked-base');
      symlinkSync(join(base, 'climate'), linkedBase);

      expect(resolveDirectoryWithinBase(linkedBase, '2', 'Invalid device name')).toBe(join(base, 'climate', '2'));
    });
  });

  describe('resolveBaseDir', () => {
    it('treats relative configuration as relative to the project root', () => {
      expect(resolveBaseDir('firmwares').endsWith('/firmwares')).toBe(true);
      expect(resolveBaseDir('firmwares').startsWith('/')).toBe(true);
    });

    it('passes absolute configuration through unchanged', () => {
      expect(resolveBaseDir('/srv/firmware')).toBe('/srv/firmware');
    });
  });

  describe('hashFileSha256', () => {
    it('matches a known digest, so an accidental algorithm change is caught', async () => {
      // sha256("FIRMWARE"), verified independently with `node -e` / openssl.
      await expect(hashFileSha256(join(base, 'climate', '2', 'firmware.bin'))).resolves.toBe(
        '407d47dc1f3fb482d08a63269de7eaf19e56590672c78c9bc1bbcc4bb110ba19',
      );
    });

    it('produces different digests for different contents', async () => {
      const [top, nested] = await Promise.all([hashFileSha256(join(base, 'top.bin')), hashFileSha256(join(base, 'climate', '2', 'firmware.bin'))]);

      expect(top).not.toBe(nested);
    });
  });
});
