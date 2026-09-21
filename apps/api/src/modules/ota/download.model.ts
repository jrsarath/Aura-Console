import { model, Schema, Document } from 'mongoose';
import { DiagnosticHeaders } from '@utils/request.util';

/**
 * One firmware download served by the device-facing `/aura` endpoints.
 *
 * `headers` deliberately holds only the allowlisted diagnostic headers selected by
 * `pickDiagnosticHeaders` — never the raw header set. It stays declared as `Mixed` in the schema
 * because it is an opaque, rarely queried blob whose shape comes from that allowlist; documents
 * written before this change may still contain full header sets, so nothing may assume the field's
 * contents or that only the allowlisted names appear.
 *
 * Retention: this collection grows with device traffic. The intended window is configured by
 * `DOWNLOAD_RECORD_RETENTION_DAYS`; see `@utils/retention`. Nothing deletes these records automatically
 * yet.
 */
export interface IDownload extends Document {
  device: string;
  hardwareRevision?: string | null; // hardware revision of the device requesting
  filename: string; // requested filename (as served)
  version?: string | null; // optional firmware version metadata
  clientIp?: string | null; // remote IP of the downloader
  userAgent?: string | null; // user agent string
  headers?: DiagnosticHeaders; // allowlisted diagnostic request headers only
  size?: number; // size of the served file in bytes
  durationMs?: number; // how long the download took (approx)
  status: 'success' | 'failed';
  errorMessage?: string | null; // optional failure message
  createdAt: Date;
}

const downloadSchema: Schema = new Schema(
  {
    device: { type: String, required: true, index: true },
    hardwareRevision: { type: String, default: null },
    filename: { type: String, required: true },
    version: { type: String, default: null },
    clientIp: { type: String, default: null },
    userAgent: { type: String, default: null },
    headers: { type: Schema.Types.Mixed, default: {} },
    size: { type: Number },
    durationMs: { type: Number },
    status: { type: String, enum: ['success', 'failed'], default: 'success' },
    errorMessage: { type: String, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

// Helpful indexes for querying recent downloads and per-device stats
downloadSchema.index({ createdAt: -1 });
downloadSchema.index({ device: 1, hardwareRevision: 1, createdAt: -1 });

const downloadModel = model<IDownload>('Download', downloadSchema);

export default downloadModel;
