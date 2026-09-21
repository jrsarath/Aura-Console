import { Types } from 'mongoose';
import { SESSION_ABSOLUTE_TTL_HOURS, SESSION_TTL_MINUTES } from '@config';
import UserModel, { IUser, SafeUser, toSafeUser } from '@modules/auth/user.model';
import SessionModel, { ISession } from '@modules/auth/session.model';
import { Capability, UserRole, UserStatus } from '@common/interfaces/auth.interface';
import { HttpException } from '@common/exceptions/http.exception';
import { logger } from '@utils/logger';
import { capabilitiesFor, isUserRole } from '@utils/rbac';
import { hashPassword, passwordNeedsRehash, validatePasswordStrength, verifyAgainstDummy, verifyPassword } from '@utils/password.util';
import { generateToken, hashToken } from '@utils/token.util';
import { escapeRegex, Paged, parsePagination, toPage } from '@utils/pagination';

/**
 * Authentication, session lifecycle and operator account management.
 *
 * Notable properties:
 * - Sessions are opaque random tokens; only their digest is stored.
 * - The failure path for an unknown email costs the same as a wrong password (dummy hash), and both
 *   return the same message, so the endpoint does not confirm whether an account exists.
 * - Account state (disabled / locked) is only disclosed after the password is verified.
 * - Any change to role, status or password revokes the affected sessions immediately.
 */

export const MAX_FAILED_LOGIN_ATTEMPTS = 5;
export const LOCKOUT_BASE_MS = 60_000;
export const LOCKOUT_MAX_MS = 15 * 60_000;

/** Minimum gap between sliding-expiry writes, so an active session costs one update per minute. */
const SESSION_TOUCH_INTERVAL_MS = 60_000;

export interface LoginInput {
  email: string;
  password: string;
  ip?: string | null;
  userAgent?: string | null;
}

export interface IssuedSession {
  user: SafeUser;
  capabilities: readonly Capability[];
  token: string;
  csrfToken: string;
  expiresAt: Date;
  absoluteExpiresAt: Date;
}

export interface ResolvedSession {
  user: SafeUser;
  capabilities: readonly Capability[];
  sessionId: string;
  csrfTokenHash: string;
  expiresAt: Date;
  absoluteExpiresAt: Date;
}

export interface UserListQuery {
  page?: unknown;
  pageSize?: unknown;
  search?: unknown;
  role?: unknown;
  status?: unknown;
}

export interface CreateUserInput {
  email: string;
  name: string;
  role: UserRole;
  password: string;
}

export interface UpdateUserInput {
  name?: string;
  role?: UserRole;
  status?: UserStatus;
}

const normaliseEmail = (email: string): string =>
  String(email || '')
    .trim()
    .toLowerCase();

const usernameHints = (email: string, name?: string): string[] => {
  const localPart = normaliseEmail(email).split('@')[0];
  const hints = [localPart];
  if (name) {
    hints.push(...name.split(/\s+/).filter(part => part.length >= 3));
  }
  return hints.filter(Boolean);
};

/** Exponential lockout that grows with consecutive failures and saturates. */
const lockoutMsFor = (failedAttempts: number): number => {
  const exponent = Math.min(Math.max(failedAttempts - 1, 0), 8);
  return Math.min(LOCKOUT_BASE_MS * 2 ** exponent, LOCKOUT_MAX_MS);
};

export default class AuthService {
  // -------------------------------------------------------------------------
  // Sessions
  // -------------------------------------------------------------------------

  /**
   * Issues a new session. A fresh token is minted on every login, which closes off session fixation:
   * presenting an old token can never yield a session created for someone else.
   */
  private async issueSession(user: IUser, ip?: string | null, userAgent?: string | null): Promise<IssuedSession> {
    const token = generateToken();
    const csrfToken = generateToken();

    const now = Date.now();
    const expiresAt = new Date(now + SESSION_TTL_MINUTES * 60_000);
    const absoluteExpiresAt = new Date(now + SESSION_ABSOLUTE_TTL_HOURS * 3_600_000);

    await SessionModel.create({
      tokenHash: hashToken(token),
      csrfTokenHash: hashToken(csrfToken),
      userId: user._id,
      expiresAt,
      absoluteExpiresAt,
      lastSeenAt: new Date(now),
      ip: ip || null,
      userAgent: userAgent || null,
    });

    return {
      user: toSafeUser(user),
      capabilities: capabilitiesFor(user.role),
      token,
      csrfToken,
      expiresAt,
      absoluteExpiresAt,
    };
  }

  public async login(input: LoginInput): Promise<IssuedSession> {
    const email = normaliseEmail(input.email);
    const user = await UserModel.findOne({ email }).select('+passwordHash');

    if (!user) {
      // Consume comparable CPU time so response timing does not reveal that the account is unknown.
      await verifyAgainstDummy(input.password);
      throw new HttpException(401, 'Invalid email or password');
    }

    const lockedUntil = user.lockedUntil instanceof Date ? user.lockedUntil : null;
    if (lockedUntil && lockedUntil.getTime() > Date.now()) {
      throw new HttpException(429, 'Too many failed attempts. Try again later.');
    }

    const passwordMatches = await verifyPassword(input.password, user.passwordHash);

    if (!passwordMatches) {
      const failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
      const nextLock = failedLoginAttempts >= MAX_FAILED_LOGIN_ATTEMPTS ? new Date(Date.now() + lockoutMsFor(failedLoginAttempts)) : null;

      await UserModel.updateOne({ _id: user._id }, { $set: { failedLoginAttempts, lockedUntil: nextLock } }).catch(error =>
        logger.error(`Failed to persist login failure counters: ${error}`),
      );

      throw new HttpException(401, 'Invalid email or password');
    }

    // Account state is checked only after the password is proven, so this cannot be used to probe
    // which accounts exist.
    if (user.status !== 'active') {
      throw new HttpException(403, 'This account is disabled');
    }

    const update: Record<string, unknown> = {
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: new Date(),
    };

    // Opportunistically upgrade hashes created with weaker parameters — the plaintext is only
    // available here.
    if (passwordNeedsRehash(user.passwordHash)) {
      update.passwordHash = await hashPassword(input.password);
      update.passwordChangedAt = new Date();
      logger.info(`Upgraded password hash parameters for user ${user.email}`);
    }

    await UserModel.updateOne({ _id: user._id }, { $set: update });

    const session = await this.issueSession(user, input.ip, input.userAgent);

    return session;
  }

  /**
   * Resolves a presented session token to a user, applying idle-refresh and absolute-expiry rules.
   * Returns null for anything invalid — never throws — so the middleware can decide the response.
   */
  public async resolveSession(token: string): Promise<ResolvedSession | null> {
    if (typeof token !== 'string' || token.length === 0) return null;

    const session = await SessionModel.findOne({ tokenHash: hashToken(token) });
    if (!session) return null;

    const now = Date.now();
    if (session.revokedAt) return null;
    if (session.expiresAt.getTime() <= now) return null;
    if (session.absoluteExpiresAt.getTime() <= now) return null;

    const user = await UserModel.findById(session.userId);
    if (!user || user.status !== 'active') return null;

    await this.touchSession(session, now);

    return {
      user: toSafeUser(user),
      capabilities: capabilitiesFor(user.role),
      sessionId: String(session._id),
      csrfTokenHash: session.csrfTokenHash,
      expiresAt: session.expiresAt,
      absoluteExpiresAt: session.absoluteExpiresAt,
    };
  }

  /** Slides the idle expiry forward, without ever exceeding the absolute cap. */
  private async touchSession(session: ISession, now: number): Promise<void> {
    if (now - session.lastSeenAt.getTime() < SESSION_TOUCH_INTERVAL_MS) return;

    const slidingExpiry = now + SESSION_TTL_MINUTES * 60_000;
    const expiresAt = new Date(Math.min(slidingExpiry, session.absoluteExpiresAt.getTime()));

    try {
      await SessionModel.updateOne({ _id: session._id }, { $set: { lastSeenAt: new Date(now), expiresAt } });
    } catch (error) {
      // A failed refresh must not fail the request; the session simply keeps its previous expiry.
      logger.error(`Failed to refresh session expiry: ${error}`);
    }
  }

  public async revokeSession(sessionId: string): Promise<void> {
    if (!Types.ObjectId.isValid(sessionId)) return;
    await SessionModel.updateOne({ _id: sessionId, revokedAt: null }, { $set: { revokedAt: new Date() } });
  }

  /** Revokes every session for a user, optionally sparing the caller's own session. */
  public async revokeUserSessions(userId: string, exceptSessionId?: string): Promise<number> {
    if (!Types.ObjectId.isValid(userId)) return 0;

    const filter: Record<string, unknown> = { userId: new Types.ObjectId(userId), revokedAt: null };
    if (exceptSessionId && Types.ObjectId.isValid(exceptSessionId)) {
      filter._id = { $ne: new Types.ObjectId(exceptSessionId) };
    }

    const result = await SessionModel.updateMany(filter, { $set: { revokedAt: new Date() } });
    return result.modifiedCount ?? 0;
  }

  public async changePassword(userId: string, currentPassword: string, newPassword: string, currentSessionId?: string): Promise<void> {
    const user = await this.findUserByIdWithHash(userId);

    const matches = await verifyPassword(currentPassword, user.passwordHash);
    if (!matches) throw new HttpException(400, 'Current password is incorrect');

    const strengthError = validatePasswordStrength(newPassword, usernameHints(user.email, user.name));
    if (strengthError) throw new HttpException(400, strengthError);

    if (await verifyPassword(newPassword, user.passwordHash)) {
      throw new HttpException(400, 'New password must be different from the current password');
    }

    await UserModel.updateOne({ _id: user._id }, { $set: { passwordHash: await hashPassword(newPassword), passwordChangedAt: new Date() } });

    // Other sessions are dropped so a stolen cookie dies with the password change.
    await this.revokeUserSessions(String(user._id), currentSessionId);
  }

  // -------------------------------------------------------------------------
  // User management
  // -------------------------------------------------------------------------

  private async findUserByIdWithHash(userId: string): Promise<IUser> {
    if (!Types.ObjectId.isValid(userId)) throw new HttpException(404, 'User not found');

    const user = await UserModel.findById(userId).select('+passwordHash');
    if (!user) throw new HttpException(404, 'User not found');

    return user;
  }

  public async listUsers(query: UserListQuery = {}): Promise<Paged<SafeUser>> {
    const pagination = parsePagination(query as { page?: unknown; pageSize?: unknown });
    const filter: Record<string, unknown> = {};

    if (typeof query.search === 'string' && query.search.trim().length > 0) {
      const pattern = { $regex: escapeRegex(query.search.trim()), $options: 'i' };
      filter.$or = [{ email: pattern }, { name: pattern }];
    }

    if (isUserRole(query.role)) filter.role = query.role;
    if (query.status === 'active' || query.status === 'disabled') filter.status = query.status;

    const [users, total] = await Promise.all([
      UserModel.find(filter).sort({ createdAt: -1 }).skip(pagination.skip).limit(pagination.pageSize),
      UserModel.countDocuments(filter),
    ]);

    return toPage(users.map(toSafeUser), total, pagination);
  }

  public async getUser(userId: string): Promise<SafeUser> {
    const user = await this.findUserByIdWithHash(userId);
    return toSafeUser(user);
  }

  public async createUser(input: CreateUserInput): Promise<SafeUser> {
    const email = normaliseEmail(input.email);

    if (!isUserRole(input.role)) throw new HttpException(400, 'Invalid role');

    const strengthError = validatePasswordStrength(input.password, usernameHints(email, input.name));
    if (strengthError) throw new HttpException(400, strengthError);

    const existing = await UserModel.findOne({ email });
    if (existing) throw new HttpException(409, 'A user with that email already exists');

    try {
      const user = await UserModel.create({
        email,
        name: input.name.trim(),
        role: input.role,
        status: 'active',
        passwordHash: await hashPassword(input.password),
        failedLoginAttempts: 0,
        passwordChangedAt: new Date(),
      });

      return toSafeUser(user);
    } catch (error) {
      // Handles the race where two requests pass the existence check concurrently.
      if ((error as { code?: number })?.code === 11000) {
        throw new HttpException(409, 'A user with that email already exists');
      }
      throw error;
    }
  }

  /**
   * Updates role/status/name. Privilege-affecting changes revoke the target's sessions so a demoted
   * or disabled operator loses access immediately rather than at token expiry.
   */
  public async updateUser(userId: string, input: UpdateUserInput, actingUserId: string): Promise<SafeUser> {
    const user = await this.findUserByIdWithHash(userId);

    if (input.role !== undefined && !isUserRole(input.role)) throw new HttpException(400, 'Invalid role');
    if (input.status !== undefined && input.status !== 'active' && input.status !== 'disabled') throw new HttpException(400, 'Invalid status');

    const isSelf = String(user._id) === String(actingUserId);
    const roleChanging = input.role !== undefined && input.role !== user.role;
    const statusChanging = input.status !== undefined && input.status !== user.status;

    if (isSelf && roleChanging) throw new HttpException(400, 'You cannot change your own role');
    if (isSelf && input.status === 'disabled') throw new HttpException(400, 'You cannot disable your own account');

    if (roleChanging || (statusChanging && input.status === 'disabled')) {
      await this.assertNotLastActiveAdmin(user);
    }

    const update: Record<string, unknown> = {};
    if (input.name !== undefined) update.name = input.name.trim();
    if (roleChanging) update.role = input.role;
    if (statusChanging) update.status = input.status;

    // Re-enabling an account clears any accumulated lockout.
    if (input.status === 'active' && user.status === 'disabled') {
      update.failedLoginAttempts = 0;
      update.lockedUntil = null;
    }

    const updated = await UserModel.findByIdAndUpdate(user._id, { $set: update }, { new: true, runValidators: true });
    if (!updated) throw new HttpException(404, 'User not found');

    if (roleChanging || statusChanging) {
      // Self role/status changes are rejected above, so the target is always a different operator and
      // every one of their sessions must go.
      await this.revokeUserSessions(String(user._id));
    }

    return toSafeUser(updated);
  }

  /** Administrative reset: no current password required, target's sessions are revoked. */
  public async resetUserPassword(userId: string, newPassword: string): Promise<void> {
    const user = await this.findUserByIdWithHash(userId);

    const strengthError = validatePasswordStrength(newPassword, usernameHints(user.email, user.name));
    if (strengthError) throw new HttpException(400, strengthError);

    await UserModel.updateOne(
      { _id: user._id },
      { $set: { passwordHash: await hashPassword(newPassword), passwordChangedAt: new Date(), failedLoginAttempts: 0, lockedUntil: null } },
    );

    await this.revokeUserSessions(String(user._id));
  }

  /**
   * Guards against removing the final route back into the dashboard. Without this, disabling the
   * last admin would lock everyone out with no in-app recovery path.
   */
  private async assertNotLastActiveAdmin(user: IUser): Promise<void> {
    if (user.role !== 'admin' || user.status !== 'active') return;

    const otherActiveAdmins = await UserModel.countDocuments({
      _id: { $ne: user._id },
      role: 'admin',
      status: 'active',
    });

    if (otherActiveAdmins === 0) {
      throw new HttpException(409, 'At least one active admin must remain');
    }
  }

  /** Used by the bootstrap script and by tests. */
  public static hasCapability(user: { role: string }, capability: Capability): boolean {
    return capabilitiesFor(user.role).includes(capability);
  }
}
