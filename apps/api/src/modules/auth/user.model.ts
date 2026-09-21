import { model, Schema, Document } from 'mongoose';
import { UserRole, UserStatus } from '@common/interfaces/auth.interface';

/**
 * Operator account for the internal dashboard.
 *
 * `passwordHash` is `select: false` so it is absent from ordinary queries by default — a controller
 * cannot leak it by spreading a document into a response. Callers that need it (login, password
 * change) must opt in with `.select('+passwordHash')`. `toSafeUser` is the only sanctioned way to
 * serialise a user.
 */
export interface IUser extends Document {
  email: string;
  name: string;
  passwordHash: string;
  role: UserRole;
  status: UserStatus;
  failedLoginAttempts: number;
  lockedUntil?: Date | null;
  lastLoginAt?: Date | null;
  passwordChangedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema: Schema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['viewer', 'operator', 'admin'], required: true, default: 'viewer' },
    status: { type: String, enum: ['active', 'disabled'], required: true, default: 'active' },
    failedLoginAttempts: { type: Number, required: true, default: 0, min: 0 },
    lockedUntil: { type: Date, default: null },
    lastLoginAt: { type: Date, default: null },
    passwordChangedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

const userModel = model<IUser>('User', userSchema);

export default userModel;

/** JSON-safe projection of a user. Never includes credential or lockout internals. */
export interface SafeUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  status: UserStatus;
  lastLoginAt: string | null;
  createdAt: string;
}

const toIso = (value: Date | null | undefined): string | null => (value instanceof Date ? value.toISOString() : null);

export const toSafeUser = (user: IUser): SafeUser => ({
  id: String(user._id),
  email: user.email,
  name: user.name,
  role: user.role,
  status: user.status,
  lastLoginAt: toIso(user.lastLoginAt),
  createdAt: toIso(user.createdAt) ?? new Date(0).toISOString(),
});
