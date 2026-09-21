import type {
  AuditLogRecord,
  Capability,
  DeviceSummary,
  DownloadRecord,
  DownloadStats,
  FirmwareRecord,
  HardwareRevisionCreateRequest,
  HardwareRevisionRecord,
  HardwareRevisionUpdateRequest,
  ListQuery,
  LoginResponse,
  ManufacturingProfileCreateRequest,
  ManufacturingProfileRecord,
  ManufacturingProfileUpdateRequest,
  Paged,
  ProductCreateRequest,
  ProductRecord,
  ProductStatus,
  ProductUpdateRequest,
  SafeUser,
  SessionResponse,
  SignFirmwareResponse,
  SigningKeyInfo,
  UserRole,
  UserStatus,
  VerifyFirmwareResponse,
} from '@/types/api';

/**
 * The single place the browser talks to the API.
 *
 * Everything security-relevant about client/server interaction lives here so it cannot be forgotten at
 * a call site:
 *  - Cookies are sent (`credentials: 'same-origin'`) because the session is an HttpOnly cookie.
 *  - The CSRF token is read from its cookie and echoed in a header on every mutating request.
 *  - Non-2xx responses become a typed `ApiError` carrying the server's message, instead of being
 *    treated as data.
 *  - 401 is surfaced distinctly so the app can return the operator to the login screen.
 *
 * Nothing here stores credentials or tokens in `localStorage`: the session cookie is HttpOnly, and the
 * CSRF cookie is not a credential on its own.
 */

const CSRF_COOKIE_NAME = 'aura_csrf';
const CSRF_HEADER_NAME = 'X-CSRF-Token';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export class ApiError extends Error {
  public readonly status: number;
  public readonly requestId?: string;

  constructor(status: number, message: string, requestId?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.requestId = requestId;
  }

  /** True when the operator's session is missing, expired or revoked. */
  get isUnauthenticated(): boolean {
    return this.status === 401;
  }

  /** True when the operator is signed in but their role does not grant the capability. */
  get isForbidden(): boolean {
    return this.status === 403;
  }
}

const readCookie = (name: string): string | null => {
  const match = document.cookie.match(new RegExp(`(?:^|; )${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
};

const buildUrl = (path: string, query?: ListQuery): string => {
  const url = new URL(path, window.location.origin);

  for (const [key, value] of Object.entries(query ?? {})) {
    if (value === undefined || value === null || value === '') continue;
    url.searchParams.set(key, String(value));
  }

  return `${url.pathname}${url.search}`;
};

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: ListQuery;
  signal?: AbortSignal;
}

const statusMessage = (status: number): string => {
  if (status === 401) return 'Your session has expired. Please sign in again.';
  if (status === 403) return 'You do not have permission to do that.';
  if (status === 429) return 'Too many requests. Please wait and try again.';
  if (status >= 500) return 'The server encountered an error.';
  return 'The request failed.';
};

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = { Accept: 'application/json' };

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (!SAFE_METHODS.has(method)) {
    const csrfToken = readCookie(CSRF_COOKIE_NAME);
    if (csrfToken) headers[CSRF_HEADER_NAME] = csrfToken;
  }

  const response = await fetch(buildUrl(path, options.query), {
    method,
    headers,
    credentials: 'same-origin',
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    ...(options.signal ? { signal: options.signal } : {}),
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  let payload: unknown = null;

  if (text.length > 0) {
    try {
      payload = JSON.parse(text);
    } catch {
      // A non-JSON body means something upstream intercepted the request; treat it as opaque.
      payload = null;
    }
  }

  if (!response.ok) {
    const message = typeof (payload as { message?: unknown })?.message === 'string' ? (payload as { message: string }).message : statusMessage(response.status);
    const requestId = typeof (payload as { requestId?: unknown })?.requestId === 'string' ? (payload as { requestId: string }).requestId : undefined;

    throw new ApiError(response.status, message, requestId);
  }

  return payload as T;
}

export interface UserListQuery extends ListQuery {
  search?: string;
  role?: UserRole | '';
  status?: UserStatus | '';
}

export interface FirmwareListQuery extends ListQuery {
  device?: string;
  hardwareRevision?: string;
  search?: string;
}

export interface DownloadListQuery extends ListQuery {
  device?: string;
  hardwareRevision?: string;
  status?: string;
  search?: string;
  from?: string;
  to?: string;
}

export interface AuditListQuery extends ListQuery {
  actor?: string;
  action?: string;
  result?: string;
  from?: string;
  to?: string;
}

/**
 * Tri-state lifecycle filter. The API accepts the literal strings `true` / `false` and rejects anything
 * else, so the client keeps the same spelling rather than sending a boolean that JSON would render as
 * `true` — the type also stops `false` from being dropped as a falsy value on the way out.
 */
export type ActiveFilter = 'true' | 'false' | '';

export interface ProductListQuery extends ListQuery {
  search?: string;
  status?: ProductStatus | '';
}

export interface HardwareRevisionListQuery extends ListQuery {
  search?: string;
  productId?: string;
  active?: ActiveFilter;
}

export interface ManufacturingProfileListQuery extends ListQuery {
  search?: string;
  productId?: string;
  hardwareRevisionId?: string;
  active?: ActiveFilter;
}

export const api = {
  auth: {
    session: (signal?: AbortSignal) => request<SessionResponse>('/api/admin/auth/session', { signal }),
    login: (email: string, password: string) => request<LoginResponse>('/api/admin/auth/login', { method: 'POST', body: { email, password } }),
    logout: () => request<void>('/api/admin/auth/logout', { method: 'POST' }),
    changePassword: (currentPassword: string, newPassword: string) =>
      request<void>('/api/admin/auth/password', { method: 'POST', body: { currentPassword, newPassword } }),
  },

  devices: {
    list: (signal?: AbortSignal) => request<{ items: DeviceSummary[] }>('/api/admin/devices', { signal }),
  },

  firmwares: {
    list: (query: FirmwareListQuery = {}, signal?: AbortSignal) => request<Paged<FirmwareRecord>>('/api/admin/firmwares', { query, signal }),
    /**
     * Fetched as a blob rather than navigated to directly, so that an authorization failure surfaces
     * as a message instead of replacing the page with a JSON error body.
     */
    download: async (firmwareId: string, filename: string): Promise<void> => {
      const response = await fetch(buildUrl(`/api/admin/firmwares/${encodeURIComponent(firmwareId)}/download`), {
        credentials: 'same-origin',
        headers: { Accept: 'application/octet-stream' },
      });

      if (!response.ok) {
        const text = await response.text();
        let message = statusMessage(response.status);
        try {
          const parsed = JSON.parse(text) as { message?: string };
          if (parsed?.message) message = parsed.message;
        } catch {
          /* keep the status-derived message */
        }
        throw new ApiError(response.status, message);
      }

      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);

      try {
        const anchor = document.createElement('a');
        anchor.href = objectUrl;
        anchor.download = filename;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    },
  },

  /**
   * Product catalogue. Three resources that describe *designs*, not devices: a product (family), a
   * hardware revision (design revision) and a manufacturing profile (how that pair is provisioned).
   * There is no delete call for any of them — retiring a record is a lifecycle flag, so the reference
   * data stays resolvable for the firmware, audit and (later) device records that point at it.
   */
  products: {
    list: (query: ProductListQuery = {}, signal?: AbortSignal) => request<Paged<ProductRecord>>('/api/admin/products', { query, signal }),
    get: (productId: string, signal?: AbortSignal) => request<ProductRecord>(`/api/admin/products/${encodeURIComponent(productId)}`, { signal }),
    create: (input: ProductCreateRequest) => request<ProductRecord>('/api/admin/products', { method: 'POST', body: input }),
    update: (productId: string, input: ProductUpdateRequest) =>
      request<ProductRecord>(`/api/admin/products/${encodeURIComponent(productId)}`, { method: 'PATCH', body: input }),
  },

  hardwareRevisions: {
    list: (query: HardwareRevisionListQuery = {}, signal?: AbortSignal) =>
      request<Paged<HardwareRevisionRecord>>('/api/admin/hardware-revisions', { query, signal }),
    get: (revisionId: string, signal?: AbortSignal) =>
      request<HardwareRevisionRecord>(`/api/admin/hardware-revisions/${encodeURIComponent(revisionId)}`, { signal }),
    create: (input: HardwareRevisionCreateRequest) => request<HardwareRevisionRecord>('/api/admin/hardware-revisions', { method: 'POST', body: input }),
    update: (revisionId: string, input: HardwareRevisionUpdateRequest) =>
      request<HardwareRevisionRecord>(`/api/admin/hardware-revisions/${encodeURIComponent(revisionId)}`, { method: 'PATCH', body: input }),
  },

  manufacturingProfiles: {
    list: (query: ManufacturingProfileListQuery = {}, signal?: AbortSignal) =>
      request<Paged<ManufacturingProfileRecord>>('/api/admin/manufacturing-profiles', { query, signal }),
    get: (profileId: string, signal?: AbortSignal) =>
      request<ManufacturingProfileRecord>(`/api/admin/manufacturing-profiles/${encodeURIComponent(profileId)}`, { signal }),
    create: (input: ManufacturingProfileCreateRequest) =>
      request<ManufacturingProfileRecord>('/api/admin/manufacturing-profiles', { method: 'POST', body: input }),
    update: (profileId: string, input: ManufacturingProfileUpdateRequest) =>
      request<ManufacturingProfileRecord>(`/api/admin/manufacturing-profiles/${encodeURIComponent(profileId)}`, { method: 'PATCH', body: input }),
  },

  signing: {
    key: (signal?: AbortSignal) => request<SigningKeyInfo>('/api/admin/signing/key', { signal }),
    sign: (firmwareId: string) => request<SignFirmwareResponse>('/api/admin/signing/sign', { method: 'POST', body: { firmwareId } }),
    verify: (firmwareId: string, options: { signatureBase64?: string; publicKeyPem?: string } = {}) =>
      request<VerifyFirmwareResponse>('/api/admin/signing/verify', { method: 'POST', body: { firmwareId, ...options } }),
  },

  downloads: {
    list: (query: DownloadListQuery = {}, signal?: AbortSignal) => request<Paged<DownloadRecord>>('/api/admin/downloads', { query, signal }),
    stats: (days = 30, signal?: AbortSignal) => request<DownloadStats>('/api/admin/downloads/stats', { query: { days }, signal }),
  },

  auditLogs: {
    list: (query: AuditListQuery = {}, signal?: AbortSignal) => request<Paged<AuditLogRecord>>('/api/admin/audit-logs', { query, signal }),
  },

  users: {
    list: (query: UserListQuery = {}, signal?: AbortSignal) => request<Paged<SafeUser>>('/api/admin/users', { query, signal }),
    create: (input: { email: string; name: string; role: UserRole; password: string }) => request<SafeUser>('/api/admin/users', { method: 'POST', body: input }),
    update: (userId: string, input: { name?: string; role?: UserRole; status?: UserStatus }) =>
      request<SafeUser>(`/api/admin/users/${encodeURIComponent(userId)}`, { method: 'PATCH', body: input }),
    resetPassword: (userId: string, newPassword: string) =>
      request<void>(`/api/admin/users/${encodeURIComponent(userId)}/password`, { method: 'POST', body: { newPassword } }),
  },
};

/** Convenience predicate used by capability gates and route guards. */
export const hasCapability = (capabilities: readonly Capability[] | undefined, capability: Capability): boolean =>
  Boolean(capabilities?.includes(capability));

export type { Capability };
