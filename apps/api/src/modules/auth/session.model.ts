import { model, Schema, Document, Types } from 'mongoose';

/**
 * Server-side session. The client holds an opaque random token; the database holds only its
 * SHA-256 digest, so read access to this collection does not yield usable cookies.
 *
 * Two expiries are tracked: `expiresAt` slides forward as the operator works, while
 * `absoluteExpiresAt` is a hard ceiling so a session cannot live forever through constant use.
 * A TTL index removes expired rows without a cleanup job.
 */
export interface ISession extends Document {
  tokenHash: string;
  /** SHA-256 of the CSRF token issued to the browser; bound to this session. */
  csrfTokenHash: string;
  userId: Types.ObjectId;
  expiresAt: Date;
  absoluteExpiresAt: Date;
  lastSeenAt: Date;
  ip?: string | null;
  userAgent?: string | null;
  revokedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const sessionSchema: Schema = new Schema(
  {
    tokenHash: { type: String, required: true, unique: true },
    csrfTokenHash: { type: String, required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    expiresAt: { type: Date, required: true },
    absoluteExpiresAt: { type: Date, required: true },
    lastSeenAt: { type: Date, required: true, default: () => new Date() },
    ip: { type: String, default: null },
    userAgent: { type: String, default: null, maxlength: 512 },
    revokedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

// Mongoose removes documents once expiresAt passes.
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
// Listing and bulk-revoking a user's sessions.
sessionSchema.index({ userId: 1, revokedAt: 1 });

const sessionModel = model<ISession>('Session', sessionSchema);

export default sessionModel;
