import { model, Schema, Document, Types } from 'mongoose';

/**
 * A signature produced for a specific firmware artifact.
 *
 * `artifactSha256` binds the signature to the exact bytes that were signed. Without it, a signature
 * row alone would not tell you whether the file on disk still matches what was signed. The unique
 * index is per (firmware, key) so re-signing with the same key updates the record, while signatures
 * from a different key are retained — useful when rotating keys and both must remain verifiable.
 */

export type SignatureAlgorithm = 'ecdsa-p256-sha256';

export interface ISignature extends Document {
  firmwareId: string;
  relativePath: string;
  algorithm: SignatureAlgorithm;
  keyFingerprint: string;
  signatureB64: string;
  artifactSha256: string;
  size: number;
  signedByUserId?: Types.ObjectId | null;
  signedByEmail?: string | null;
  createdAt: Date;
}

const signatureSchema: Schema = new Schema(
  {
    firmwareId: { type: String, required: true },
    relativePath: { type: String, required: true, maxlength: 1024 },
    algorithm: { type: String, enum: ['ecdsa-p256-sha256'], required: true, default: 'ecdsa-p256-sha256' },
    keyFingerprint: { type: String, required: true, maxlength: 256 },
    signatureB64: { type: String, required: true },
    artifactSha256: { type: String, required: true, maxlength: 64 },
    size: { type: Number, required: true, min: 0 },
    signedByUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    signedByEmail: { type: String, default: null, maxlength: 320 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

signatureSchema.index({ firmwareId: 1, keyFingerprint: 1 }, { unique: true });
signatureSchema.index({ createdAt: -1 });

const signatureModel = model<ISignature>('Signature', signatureSchema);

export default signatureModel;
