import { model, Schema, Document } from 'mongoose';

export interface IFirmware extends Document {
  device: string;
  filename: string; // actual filename in firmware folder
  hardwareRevision?: string | null; // hardware revision / device version
  version?: string | null; // legacy semantic version metadata (optional)
  path?: string; // optional stored path
  size?: number;
  createdAt: Date;
}

const firmwareSchema: Schema = new Schema(
  {
    device: { type: String, required: true, index: true },
    filename: { type: String, required: true },
    hardwareRevision: { type: String, index: true },
    version: { type: String },
    path: { type: String },
    size: { type: Number },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

const firmwareModel = model<IFirmware>('Firmware', firmwareSchema);

export default firmwareModel;
