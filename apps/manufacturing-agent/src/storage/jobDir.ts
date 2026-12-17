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

export interface CleanupSummary {
  dryRun: boolean;
  retentionDays: number;
  candidates: string[];
  removed: number;
  skippedActive: string[];
  skippedSymlinks: string[];
}

export async function cleanupOldJobDirectoriesDetailed(
  baseDir: string,
  options: {
    retentionDays: number;
    apply?: boolean;
    activeJobIds?: ReadonlySet<string>;
    now?: Date;
  },
): Promise<CleanupSummary> {
  const dryRun = !options.apply;
  const summary: CleanupSummary = {
    dryRun,
    retentionDays: options.retentionDays,
    candidates: [],
    removed: 0,
    skippedActive: [],
    skippedSymlinks: [],
  };

  if (options.retentionDays <= 0 || !fs.existsSync(baseDir)) {
    return summary;
  }

  const now = options.now ?? new Date();
  const cutoffMs = now.getTime() - options.retentionDays * 86_400_000;
  const entries = await fsp.readdir(baseDir);

  for (const name of entries) {
    const fullPath = path.join(baseDir, name);
    const lstat = await fsp.lstat(fullPath);
    if (lstat.isSymbolicLink()) {
      summary.skippedSymlinks.push(name);
      continue;
    }
    if (!lstat.isDirectory()) continue;
    if (options.activeJobIds?.has(name)) {
      summary.skippedActive.push(name);
      continue;
    }
    if (lstat.mtimeMs < cutoffMs) {
      summary.candidates.push(name);
      if (options.apply) {
        await fsp.rm(fullPath, { recursive: true, force: true });
        summary.removed += 1;
      }
    }
  }

  return summary;
}

export async function cleanupOldJobDirectories(
  baseDir: string,
  retentionDays: number,
  now = new Date(),
): Promise<number> {
  const res = await cleanupOldJobDirectoriesDetailed(baseDir, {
    retentionDays,
    apply: true,
    now,
  });
  return res.removed;
}
