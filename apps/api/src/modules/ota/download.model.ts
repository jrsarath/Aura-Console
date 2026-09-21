import { model, Schema, Document, Types } from 'mongoose';

export interface IDownload extends Document {
  device: string;
  hardwareRevision?: string | null; // hardware revision of the device requesting
  firmware?: Types.ObjectId | null; // reference to a Firmware document when available
  filename: string; // requested filename (as served)
  version?: string | null; // optional firmware version metadata
  clientIp?: string | null; // remote IP of the downloader
  userAgent?: string | null; // user agent string
  headers?: any; // optional request headers (kept as mixed)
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
    firmware: { type: Schema.Types.ObjectId, ref: 'Firmware', default: null },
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
