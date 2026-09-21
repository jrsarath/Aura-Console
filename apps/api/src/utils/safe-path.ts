import { createHash, KeyObject } from 'crypto';
import { createReadStream, existsSync, realpathSync, statSync } from 'fs';
import { isAbsolute, join, normalize, resolve, sep } from 'path';
import { HttpException } from '@common/exceptions/http.exception';

/**
 * Filesystem containment helpers.
 *
 * Every path that reaches the filesystem from an HTTP request goes through here. Firmware identity is
 * expressed as a relative path inside the firmware directory; that value is attacker-influenced, so
 * containment is enforced three times: syntactically (absolute paths, `..`, NUL, backslashes are
 * rejected), lexically (`resolve` must stay under the base), and physically (`realpath` must stay
 * under the real base, which defeats symlinks that escape the tree).
 *
 * Note that the base directory itself is allowed to be a symlink — a deployment that mounts firmware
 * from another volume is legitimate — because the comparison is made against the base's real path.
 */

export const projectRoot = (): string => resolve(__dirname, '..', '..');

export const resolveBaseDir = (configured: string): string => (isAbsolute(configured) ? configured : join(projectRoot(), configured));

/** Real path of the base directory, falling back to the lexical path when it does not exist yet. */
export const realBaseDir = (baseDir: string): string => (existsSync(baseDir) ? realpathSync(baseDir) : resolve(baseDir));

export const isWithin = (baseDir: string, candidate: string): boolean => {
  const base = resolve(baseDir);
  const target = resolve(candidate);

  if (target === base) return true;
  return target.startsWith(base.endsWith(sep) ? base : `${base}${sep}`);
};

export interface ResolveOptions {
  /** When true (default) the target must exist and be a regular file. */
  requireFile?: boolean;
}

/**
 * Longest accepted single path component. Device names, hardware revisions and firmware filenames are
 * all short; the cap keeps absurd values out of log lines, response headers and `readdir` calls.
 */
export const MAX_PATH_SEGMENT_LENGTH = 64;

/**
 * Splits a client-supplied relative path into segments, rejecting anything that could denote a
 * different location than the one intended: absolute paths, `..`, NUL (which truncates paths inside
 * syscalls), backslashes (separators on Windows, never legitimate here) and empty/`.`-only values.
 */
const splitRelativeSegments = (relativePath: unknown, message: string): string[] => {
  if (typeof relativePath !== 'string' || relativePath.trim().length === 0) {
    throw new HttpException(400, message);
  }

  if (relativePath.includes('\0') || relativePath.includes('\\') || isAbsolute(relativePath)) {
    throw new HttpException(400, message);
  }

  const segments = normalize(relativePath)
    .split(sep)
    .filter(segment => segment.length > 0 && segment !== '.');
  if (segments.length === 0 || segments.some(segment => segment === '..')) {
    throw new HttpException(400, message);
  }

  return segments;
};

/**
 * Validates a value that arrived as a single URL parameter — a device name, a hardware revision or a
 * firmware filename — before it is used as exactly *one* path component or log field.
 *
 * Containment (see `resolveRelativeWithinBase`) already stops traversal, but a single component is a
 * stronger contract than "stays inside the root": it turns `/aura/..%2F..%2Fetc/versions` into a 400
 * instead of a lookup of a directory literally named `../../etc`, keeps separators, control characters
 * and hidden files out of response headers and log lines, and removes any ambiguity about what a
 * segment means. The message is the caller's and never echoes the rejected value back to the client.
 */
export const assertSafePathSegment = (value: unknown, message: string): string => {
  if (typeof value !== 'string') throw new HttpException(400, message);

  const segment = value;
  if (segment.length === 0 || segment.length > MAX_PATH_SEGMENT_LENGTH) throw new HttpException(400, message);
  // Surrounding whitespace is how ` name ` sneaks past naive comparisons elsewhere; inside a name it is
  // meaningless too, so anything that is not already trimmed is rejected.
  if (segment !== segment.trim()) throw new HttpException(400, message);
  if (segment === '.' || segment === '..' || segment.startsWith('.')) throw new HttpException(400, message);
  // Windows silently strips trailing dots, which would make two different requests name the same file.
  if (segment.endsWith('.')) throw new HttpException(400, message);

  for (const character of segment) {
    const code = character.codePointAt(0) as number;
    if (character === '/' || character === '\\' || code < 0x20 || code === 0x7f) {
      throw new HttpException(400, message);
    }
  }

  return segment;
};

/**
 * Resolves a client-supplied `relativePath` to a real absolute path inside `baseDir`.
 * Throws `HttpException` (400/404) rather than returning a sentinel so callers cannot forget to check.
 */
export const resolveRelativeWithinBase = (baseDir: string, relativePath: unknown, options: ResolveOptions = {}): string => {
  const { requireFile = true } = options;
  const message = 'Invalid firmware path';

  const segments = splitRelativeSegments(relativePath, message);

  const absolute = resolve(baseDir, ...segments);
  if (!isWithin(baseDir, absolute)) {
    throw new HttpException(400, 'Invalid firmware path');
  }

  if (!existsSync(absolute)) {
    throw new HttpException(404, 'Firmware file not found');
  }

  const real = realpathSync(absolute);
  if (!isWithin(realBaseDir(baseDir), real)) {
    throw new HttpException(400, 'Invalid firmware path');
  }

  if (requireFile) {
    const stats = statSync(real);
    if (!stats.isFile()) {
      throw new HttpException(400, 'Firmware path is not a file');
    }
  }

  return real;
};

/**
 * Resolves a client-supplied path to a real directory inside `baseDir`.
 *
 * Unlike `resolveRelativeWithinBase` a missing target is not an error: the caller decides what an
 * absent device or hardware-revision directory means for its own response, and returning `null` keeps
 * that decision out of this helper. Containment violations still throw, because those are always a
 * rejected request rather than an empty result.
 */
export const resolveDirectoryWithinBase = (baseDir: string, relativePath: unknown, message = 'Invalid firmware path'): string | null => {
  const segments = splitRelativeSegments(relativePath, message);

  const absolute = resolve(baseDir, ...segments);
  if (!isWithin(baseDir, absolute)) {
    throw new HttpException(400, message);
  }

  if (!existsSync(absolute)) return null;

  const real = realpathSync(absolute);
  if (!isWithin(realBaseDir(baseDir), real)) {
    throw new HttpException(400, message);
  }

  return statSync(real).isDirectory() ? real : null;
};

/** Streams a file through SHA-256 without holding it all in memory. */
export const hashFileSha256 = (absolutePath: string): Promise<string> =>
  new Promise((resolvePromise, rejectPromise) => {
    const hash = createHash('sha256');
    const stream = createReadStream(absolutePath);

    stream.on('data', chunk => hash.update(chunk));
    stream.on('error', error => rejectPromise(error));
    stream.on('end', () => resolvePromise(hash.digest('hex')));
  });

/**
 * `sha256:ab:cd:...` over the DER-encoded SubjectPublicKeyInfo.
 *
 * This is the standard OpenSSH-style public key fingerprint, so it can be compared against
 * `openssl pkey -pubin -in firmware-signing.pub.pem -outform DER | openssl sha256` when auditing
 * which key signed a release.
 */
export const publicKeyFingerprint = (publicKey: KeyObject): string => {
  const der = publicKey.export({ type: 'spki', format: 'der' });
  const digest = createHash('sha256').update(der).digest('hex');
  const pairs = digest.match(/.{2}/g) || [];

  return `sha256:${pairs.join(':')}`;
};
