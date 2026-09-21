import { AUDIT_LOG_RETENTION_DAYS, DOWNLOAD_RECORD_RETENTION_DAYS, LOG_MAX_FILES, OTA_LOG_RETENTION_DAYS } from '@config';
import { logger } from '@utils/logger';

/**
 * How long each log store is meant to be kept.
 *
 * Aura has three separate log stores, and they age at very different rates:
 *
 * 1. **application logs** — winston files under `LOG_DIR`, rotated daily and pruned by
 *    `winston-daily-rotate-file` at `LOG_MAX_FILES` files per level. Bounded, but by file count rather
 *    than by age, because what matters operationally is "how far back can I read?", not an exact date.
 * 2. **device OTA text logs** — one append-only `.log` per device under `firmwares/logs`. Written by
 *    `OTAService` and consumed by whoever debugs a deployment; never rotated.
 * 3. **database records** — `Download` (per artifact fetch) and `AuditLog` (per privileged action).
 *
 * Only (1) is enforced automatically, and only because winston already does it. There is deliberately no
 * purge job in this pass: deleting a device's download history or someone's audit trail is a decision the
 * project has to make explicitly, per store, with a real retention period. What this module provides is
 * the single place those decisions will live, plus a start-up report so the current behaviour is never a
 * surprise during an incident.
 */

export interface RetentionPolicy {
  /** Rotated application log files kept per level. Enforced by `winston-daily-rotate-file`. */
  applicationLogFiles: number;
  /** Days of per-device text OTA logs kept, or `null` when they are kept indefinitely. */
  otaLogDays: number | null;
  /** Days of `Download` records kept, or `null` when they are kept indefinitely. */
  downloadRecordDays: number | null;
  /** Days of `AuditLog` records kept, or `null` when they are kept indefinitely. */
  auditLogDays: number | null;
}

/**
 * Normalises a configured window: any value that is not a positive, finite day count means "no
 * retention". A typo in the environment therefore keeps data rather than deleting it.
 */
export const retentionWindow = (days: number): number | null => (Number.isFinite(days) && days > 0 ? Math.floor(days) : null);

export const retentionPolicy: RetentionPolicy = {
  applicationLogFiles: LOG_MAX_FILES,
  otaLogDays: retentionWindow(OTA_LOG_RETENTION_DAYS),
  downloadRecordDays: retentionWindow(DOWNLOAD_RECORD_RETENTION_DAYS),
  auditLogDays: retentionWindow(AUDIT_LOG_RETENTION_DAYS),
};

/**
 * The instant before which records of a given kind may be deleted, or `null` when that kind is kept
 * forever. A future purge job must compute its cutoffs through this function so that a record is never
 * deleted on a different interpretation of the configured window than the one reported at start-up.
 */
export const retentionCutoff = (days: number | null, now: Date = new Date()): Date | null =>
  days === null ? null : new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

const describeWindow = (days: number | null): string => (days === null ? 'kept indefinitely' : `${days} days`);

export const describeRetention = (policy: RetentionPolicy = retentionPolicy): string =>
  [
    `application logs: newest ${policy.applicationLogFiles} rotated file(s) per level`,
    `device OTA text logs: ${describeWindow(policy.otaLogDays)}`,
    `download records: ${describeWindow(policy.downloadRecordDays)}`,
    `audit records: ${describeWindow(policy.auditLogDays)}`,
  ].join('; ');

/** Reported once at start-up, next to the environment banner. */
export const logRetentionPolicy = (policy: RetentionPolicy = retentionPolicy): void => {
  logger.info(`Retention — ${describeRetention(policy)}.`);
};
