import { model, Schema, Document, Types } from 'mongoose';

/**
 * Append-only trail of operator activity.
 *
 * The application never updates or deletes rows here; there is no endpoint that can. `actorEmail` is
 * denormalised on purpose so the trail stays readable and attributable after an account is removed
 * or renamed.
 *
 * Known limitation: application-level append-only is not the same as tamper-proof. An attacker with
 * database credentials could rewrite rows. Recommended follow-up: grant the application's database
 * user insert/select only on this collection. See docs/webui-design.md §3.
 */

export type AuditAction =
  | 'auth.login.success'
  | 'auth.login.failure'
  | 'auth.login.locked'
  | 'auth.logout'
  | 'auth.password.change'
  | 'auth.session.revoke'
  | 'authz.denied'
  | 'user.create'
  | 'user.update'
  | 'user.password.reset'
  | 'firmware.download'
  | 'firmware.sign'
  | 'firmware.verify'
  | 'product.create'
  | 'product.update'
  | 'product.activate'
  | 'product.deactivate'
  | 'hardwareRevision.create'
  | 'hardwareRevision.update'
  | 'hardwareRevision.activate'
  | 'hardwareRevision.deactivate'
  | 'manufacturingProfile.create'
  | 'manufacturingProfile.update'
  | 'manufacturingProfile.activate'
  | 'manufacturingProfile.deactivate';

export type AuditResult = 'success' | 'failure';

export interface IAuditLog extends Document {
  actorUserId?: Types.ObjectId | null;
  actorEmail?: string | null;
  action: AuditAction;
  result: AuditResult;
  targetType?: string | null;
  targetId?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
  /** Sanitised detail. Never contains credentials, tokens or cookies — see `sanitizeMetadata`. */
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

const auditLogSchema: Schema = new Schema(
  {
    actorUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    actorEmail: { type: String, default: null, maxlength: 320 },
    action: { type: String, required: true },
    result: { type: String, enum: ['success', 'failure'], required: true, default: 'success' },
    targetType: { type: String, default: null, maxlength: 64 },
    targetId: { type: String, default: null, maxlength: 512 },
    ip: { type: String, default: null, maxlength: 128 },
    userAgent: { type: String, default: null, maxlength: 512 },
    requestId: { type: String, default: null, maxlength: 64 },
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

// Reverse-chronological browsing, plus the two filters the UI exposes.
auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ actorUserId: 1, createdAt: -1 });
auditLogSchema.index({ action: 1, createdAt: -1 });

const auditLogModel = model<IAuditLog>('AuditLog', auditLogSchema);

export default auditLogModel;
