import DownloadModel from '@modules/ota/download.model';
import { escapeRegex, Paged, parseDateRange, parsePagination, toPage } from '@utils/pagination';

/**
 * Read model over the `Download` collection written by `OTAService.logDownload`.
 *
 * The collection is append-heavy and only ever read by the dashboard, so queries here are paginated
 * and index-backed (`createdAt`, `device+hardwareRevision+createdAt`). Filters are built from
 * validated values and free-text search is escaped before reaching a RegExp.
 *
 * Note: `durationMs` is always null in records written by the current controller (see AGENTS.md §9),
 * so the UI must not present it as meaningful.
 */

export interface DownloadListQuery {
  page?: unknown;
  pageSize?: unknown;
  device?: unknown;
  hardwareRevision?: unknown;
  status?: unknown;
  search?: unknown;
  from?: unknown;
  to?: unknown;
}

export interface SerializedDownload {
  id: string;
  device: string;
  hardwareRevision: string | null;
  filename: string;
  clientIp: string | null;
  userAgent: string | null;
  size: number | null;
  durationMs: number | null;
  status: 'success' | 'failed';
  errorMessage: string | null;
  createdAt: string;
}

export interface DownloadTotals {
  total: number;
  success: number;
  failed: number;
  uniqueDevices: number;
  uniqueClientIps: number;
}

export interface DailyDownloadCount {
  date: string;
  success: number;
  failed: number;
}

export interface DownloadCountByKey {
  key: string;
  count: number;
}

export interface DownloadStats {
  days: number;
  totals: DownloadTotals;
  daily: DailyDownloadCount[];
  topDevices: DownloadCountByKey[];
  topFirmwares: DownloadCountByKey[];
}

export interface DeviceDownloadSummary {
  device: string;
  downloadCount: number;
  failedCount: number;
  lastDownloadAt: string | null;
}

const serialize = (document: Record<string, any>): SerializedDownload => ({
  id: String(document._id),
  device: String(document.device),
  hardwareRevision: (document.hardwareRevision as string) ?? null,
  filename: String(document.filename),
  clientIp: (document.clientIp as string) ?? null,
  userAgent: (document.userAgent as string) ?? null,
  size: typeof document.size === 'number' ? document.size : null,
  durationMs: typeof document.durationMs === 'number' ? document.durationMs : null,
  status: document.status === 'failed' ? 'failed' : 'success',
  errorMessage: (document.errorMessage as string) ?? null,
  createdAt: document.createdAt instanceof Date ? document.createdAt.toISOString() : String(document.createdAt),
});

const MAX_STATS_DAYS = 365;

export default class DownloadAnalyticsService {
  public async list(query: DownloadListQuery = {}): Promise<Paged<SerializedDownload>> {
    const pagination = parsePagination(query as { page?: unknown; pageSize?: unknown });
    const filter: Record<string, unknown> = {};

    if (typeof query.device === 'string' && query.device.trim().length > 0) filter.device = query.device.trim();
    if (typeof query.hardwareRevision === 'string' && query.hardwareRevision.trim().length > 0) {
      filter.hardwareRevision = query.hardwareRevision.trim();
    }
    if (query.status === 'success' || query.status === 'failed') filter.status = query.status;

    if (typeof query.search === 'string' && query.search.trim().length > 0) {
      const pattern = { $regex: escapeRegex(query.search.trim()), $options: 'i' };
      filter.$or = [{ filename: pattern }, { clientIp: pattern }, { userAgent: pattern }];
    }

    const createdAt = parseDateRange(query.from, query.to);
    if (createdAt) filter.createdAt = createdAt;

    const [documents, total] = await Promise.all([
      DownloadModel.find(filter).sort({ createdAt: -1 }).skip(pagination.skip).limit(pagination.pageSize).lean(),
      DownloadModel.countDocuments(filter),
    ]);

    return toPage(documents.map(serialize), total, pagination);
  }

  public async stats(days = 30): Promise<DownloadStats> {
    const windowDays = Number.isFinite(days) ? Math.min(Math.max(Math.floor(days), 1), MAX_STATS_DAYS) : 30;
    const since = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000);
    const windowFilter = { createdAt: { $gte: since } };

    const [totalsAggregation, dailyAggregation, topDevices, topFirmwares] = await Promise.all([
      DownloadModel.aggregate([
        { $match: windowFilter },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            failed: { $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] } },
            devices: { $addToSet: '$device' },
            clientIps: { $addToSet: '$clientIp' },
          },
        },
      ]),
      DownloadModel.aggregate([
        { $match: windowFilter },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            success: { $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 0, 1] } },
            failed: { $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] } },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      DownloadModel.aggregate([
        { $match: windowFilter },
        { $group: { _id: '$device', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 10 },
      ]),
      DownloadModel.aggregate([
        { $match: windowFilter },
        { $group: { _id: { $concat: ['$device', '/', '$filename'] }, count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 10 },
      ]),
    ]);

    const totals = totalsAggregation[0] ?? { total: 0, failed: 0, devices: [], clientIps: [] };

    return {
      days: windowDays,
      totals: {
        total: totals.total ?? 0,
        success: (totals.total ?? 0) - (totals.failed ?? 0),
        failed: totals.failed ?? 0,
        uniqueDevices: Array.isArray(totals.devices) ? totals.devices.filter(Boolean).length : 0,
        uniqueClientIps: Array.isArray(totals.clientIps) ? totals.clientIps.filter(Boolean).length : 0,
      },
      daily: dailyAggregation.map(entry => ({
        date: String(entry._id),
        success: entry.success ?? 0,
        failed: entry.failed ?? 0,
      })),
      topDevices: topDevices.map(entry => ({ key: String(entry._id ?? 'unknown'), count: entry.count ?? 0 })),
      topFirmwares: topFirmwares.map(entry => ({ key: String(entry._id ?? 'unknown'), count: entry.count ?? 0 })),
    };
  }

  /** Per-device download rollups, keyed by device name, for the devices overview. */
  public async aggregateByDevice(): Promise<Map<string, DeviceDownloadSummary>> {
    const rows = await DownloadModel.aggregate([
      {
        $group: {
          _id: '$device',
          downloadCount: { $sum: 1 },
          failedCount: { $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] } },
          lastDownloadAt: { $max: '$createdAt' },
        },
      },
    ]);

    const summaries = new Map<string, DeviceDownloadSummary>();

    for (const row of rows) {
      const device = String(row._id ?? '');
      if (!device) continue;

      summaries.set(device, {
        device,
        downloadCount: row.downloadCount ?? 0,
        failedCount: row.failedCount ?? 0,
        lastDownloadAt: row.lastDownloadAt instanceof Date ? row.lastDownloadAt.toISOString() : null,
      });
    }

    return summaries;
  }
}
