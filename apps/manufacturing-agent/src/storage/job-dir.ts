import { createHash } from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { assertSafePathSegment } from '@aura/contracts';

export async function createJobDirectory(baseDir: string, jobId: string): Promise<string> {
  assertSafePathSegment(jobId);
  await fsp.mkdir(baseDir, { recursive: true, mode: 0o700 });
  const realBase = await fsp.realpath(baseDir);
  const jobDir = path.join(realBase, jobId);
  await fsp.mkdir(jobDir, { recursive: true, mode: 0o700 });
  const realJob = await fsp.realpath(jobDir);
  if (!realJob.startsWith(`${realBase}${path.sep}`)) {
    throw new Error('CONFIGURATION_INVALID: job directory escaped base artifact directory');
  }
  return realJob;
}

export async function computeFileSha256(filePath: string): Promise<{ sha256: string; sizeBytes: number }> {
  const hash = createHash('sha256');
  let sizeBytes = 0;
  await new Promise<void>((resolve, reject) => {
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk: Buffer | string) => {
      const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
      sizeBytes += buf.length;
      hash.update(buf);
    });
    stream.on('end', () => resolve());
    stream.on('error', reject);
  });
  return { sha256: hash.digest('hex'), sizeBytes };
}

export async function cleanupOldJobDirectories(
  baseDir: string,
  retentionDays: number,
  now = new Date(),
): Promise<number> {
  if (retentionDays <= 0 || !fs.existsSync(baseDir)) {
    return 0;
  }
  const cutoffMs = now.getTime() - retentionDays * 86_400_000;
  const entries = await fsp.readdir(baseDir, { withFileTypes: true });
  let removed = 0;
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const fullPath = path.join(baseDir, entry.name);
    const stat = await fsp.stat(fullPath);
    if (stat.mtimeMs < cutoffMs) {
      await fsp.rm(fullPath, { recursive: true, force: true });
      removed += 1;
    }
  }
  return removed;
}
