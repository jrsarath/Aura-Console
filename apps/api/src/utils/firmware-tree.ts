import { Dirent, realpathSync, statSync } from 'fs';
import { readdir } from 'fs/promises';
import { join } from 'path';
import { logger } from '@utils/logger';
import { isWithin, realBaseDir } from '@utils/safe-path';
import { byVersionDescending } from '@utils/version';

/**
 * Deterministic, contained traversal of the on-disk firmware tree.
 *
 * Layout: `<root>/<device>/<hardwareRevision>/*.bin`, plus the legacy `<root>/<device>/*.bin` whose
 * hardware revision is unknown and therefore reported as `null`. The download-log directory (`logs/`)
 * lives inside the root and is skipped, as are hidden entries (a leading dot means "not firmware",
 * even when the name ends in `.bin`).
 *
 * This module exists because the device-facing listing (`OTAService.listVersions`) and the dashboard
 * inventory (`FirmwareInventoryService.scan`) used to walk the tree with two similar-but-divergent
 * implementations, which is exactly how a dashboard ends up reporting a different "latest" artifact
 * than the one devices download. It is deliberately HTTP-agnostic: it never throws for a missing or
 * unreadable path (those yield an empty list so one bad directory cannot take down a listing), it
 * returns plain data, and callers are expected to have validated the directory names they pass in
 * (see `@utils/safe-path`).
 */

export const FIRMWARE_EXTENSION = '.bin';

/** Child of the firmware root that holds OTA download logs rather than artifacts. */
export const FIRMWARE_LOG_DIRECTORY = 'logs';

export interface FirmwareFile {
  device: string;
  /** `null` for legacy artifacts stored directly under the device directory. */
  hardwareRevision: string | null;
  filename: string;
  /** Real path, verified to be inside the firmware root. */
  absolutePath: string;
  /** `<device>/<hardwareRevision>/<filename>` or `<device>/<filename>`, `/`-separated. */
  relativePath: string;
  size: number;
  modifiedAt: string;
}

export interface FirmwareScanContext {
  baseDir: string;
  device: string;
  hardwareRevision: string | null;
}

/** Only `*.bin` artifacts are firmware; hidden files never are. */
export const isFirmwareFilename = (filename: string): boolean =>
  filename.length > 0 && !filename.startsWith('.') && filename.toLowerCase().endsWith(FIRMWARE_EXTENSION);

const isIgnoredEntry = (name: string): boolean => name.startsWith('.') || name === FIRMWARE_LOG_DIRECTORY;

const relativePathOf = (context: FirmwareScanContext, filename: string): string =>
  [context.device, context.hardwareRevision, filename].filter((segment): segment is string => Boolean(segment)).join('/');

/**
 * `realpath(candidate)` when it stays inside the firmware root, `null` otherwise.
 *
 * Symlinks are followed rather than banned — mounting firmware from another volume or linking a
 * revision directory is a legitimate deployment — but the link target has to stay under the root, so
 * `firmware.bin -> /etc/shadow` (or a directory symlink to `/`) is skipped instead of listed or
 * streamed. This is the last containment layer after the caller's parameter validation and directory
 * resolution: containment is verified on what the filesystem actually resolves, not on the requested
 * string.
 */
const containedRealPath = (candidate: string, baseDir: string): string | null => {
  let real: string;
  try {
    real = realpathSync(candidate);
  } catch (error) {
    logger.error(`Failed to resolve firmware entry ${candidate}: ${error}`);
    return null;
  }

  if (!isWithin(realBaseDir(baseDir), real)) {
    logger.warn(`Ignoring firmware entry that resolves outside the firmware root: ${candidate} -> ${real}`);
    return null;
  }

  return real;
};

const describeFile = (realPath: string, context: FirmwareScanContext, filename: string): FirmwareFile | null => {
  let stats;
  try {
    stats = statSync(realPath);
  } catch (error) {
    logger.error(`Failed to stat firmware file ${realPath}: ${error}`);
    return null;
  }

  if (!stats.isFile()) return null;

  return {
    device: context.device,
    hardwareRevision: context.hardwareRevision,
    filename,
    absolutePath: realPath,
    relativePath: relativePathOf(context, filename),
    size: stats.size,
    modifiedAt: stats.mtime.toISOString(),
  };
};

/**
 * Ordering used everywhere the tree is displayed or selected from: newest hardware revision first
 * (the head is what `findLatest` serves), then filename ascending. Without the filename tiebreak the
 * order inside one revision directory would follow `readdir`, which no filesystem guarantees.
 */
export const sortFirmwareFiles = (files: FirmwareFile[]): FirmwareFile[] =>
  [...files].sort((a, b) => byVersionDescending(a.hardwareRevision, b.hardwareRevision) || a.filename.localeCompare(b.filename));

/**
 * `*.bin` files directly inside one directory. A missing or unreadable directory yields `[]` after
 * logging, so callers can treat an absent device or revision as "no firmware" rather than an error.
 */
export const scanFirmwareDirectory = async (directory: string, context: FirmwareScanContext): Promise<FirmwareFile[]> => {
  let entries: Dirent[];
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) {
    logger.error(`Failed to read firmware directory ${directory}: ${error}`);
    return [];
  }

  const files: FirmwareFile[] = [];
  for (const entry of entries) {
    if (entry.isDirectory() || !isFirmwareFilename(entry.name)) continue;

    const realPath = containedRealPath(join(directory, entry.name), context.baseDir);
    if (!realPath) continue;

    const file = describeFile(realPath, context, entry.name);
    if (file) files.push(file);
  }

  return sortFirmwareFiles(files);
};

/**
 * The top level of one device directory: legacy `.bin` files (revision `null`) plus every
 * hardware-revision subdirectory. Deeper nesting is not a supported layout and is ignored.
 */
export const scanDeviceDirectory = async (deviceDir: string, baseDir: string, device: string): Promise<FirmwareFile[]> => {
  const realDeviceDir = containedRealPath(deviceDir, baseDir);
  if (!realDeviceDir) return [];

  let entries: Dirent[];
  try {
    entries = await readdir(realDeviceDir, { withFileTypes: true });
  } catch (error) {
    logger.error(`Failed to read device directory ${realDeviceDir}: ${error}`);
    return [];
  }

  const files: FirmwareFile[] = [];
  for (const entry of entries) {
    if (isIgnoredEntry(entry.name)) continue;

    const entryPath = join(realDeviceDir, entry.name);

    if (entry.isDirectory() || entry.isSymbolicLink()) {
      const resolved = containedRealPath(entryPath, baseDir);
      if (!resolved) continue;

      if (statSync(resolved, { throwIfNoEntry: false })?.isDirectory()) {
        files.push(...(await scanFirmwareDirectory(resolved, { baseDir, device, hardwareRevision: entry.name })));
        continue;
      }

      // A symlink to a file is not a revision directory: it falls through to the artifact rules below,
      // so a link such as `latest.bin -> firmware-2.0.0.bin` is served rather than silently dropped.
    }

    if (!isFirmwareFilename(entry.name)) continue;

    const realPath = containedRealPath(entryPath, baseDir);
    if (!realPath) continue;

    const file = describeFile(realPath, { baseDir, device, hardwareRevision: null }, entry.name);
    if (file) files.push(file);
  }

  return sortFirmwareFiles(files);
};

/**
 * The whole tree in one list: devices ascending, each device ordered by `sortFirmwareFiles`. `logs/`
 * and hidden entries are skipped, so the result is exactly "every servable artifact".
 */
export const scanFirmwareTree = async (baseDir: string): Promise<FirmwareFile[]> => {
  let entries: Dirent[];
  try {
    entries = await readdir(baseDir, { withFileTypes: true });
  } catch (error) {
    logger.error(`Failed to read firmware root ${baseDir}: ${error}`);
    return [];
  }

  const devices = entries
    .filter(entry => (entry.isDirectory() || entry.isSymbolicLink()) && !isIgnoredEntry(entry.name))
    .map(entry => entry.name)
    .sort((a, b) => a.localeCompare(b));

  const files: FirmwareFile[] = [];
  for (const device of devices) {
    files.push(...(await scanDeviceDirectory(join(baseDir, device), baseDir, device)));
  }

  return files;
};
