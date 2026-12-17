import { isApiErrorCode, type ApiErrorBody, type ApiErrorCode, type ApiFieldError } from '@aura/contracts';

/**
 * Cookie + session-bound CSRF fetch client for /api/admin/** (Spec §3.1, §8.2).
 * Never stores tokens in localStorage or sessionStorage.
 */

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const prefix = `${name}=`;
  for (const part of document.cookie.split(';')) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return null;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: ApiErrorCode;
  public readonly fieldErrors?: ApiFieldError[];
  public readonly details?: unknown;
  public readonly requestId?: string;

  constructor(status: number, body: Partial<ApiErrorBody> | undefined, fallbackMessage: string) {
    super(typeof body?.message === 'string' ? body.message : fallbackMessage);
    this.name = 'ApiError';
    this.status = status;
    this.code = isApiErrorCode(body?.code) ? body.code : 'INTERNAL';
    this.fieldErrors = body?.fieldErrors;
    this.details = body?.details;
    this.requestId = body?.requestId;
  }
}

function buildHeaders(method: string, init: RequestInit): Headers {
  const headers = new Headers(init.headers);
  if (!SAFE_METHODS.has(method)) {
    const csrf = readCookie('aura_csrf');
    if (csrf) {
      headers.set('X-CSRF-Token', csrf);
    }
  }
  if (init.body && !headers.has('Content-Type') && !(init.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  return headers;
}

export async function adminFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? 'GET').toUpperCase();
  const response = await fetch(`/api/admin${path}`, {
    ...init,
    method,
    headers: buildHeaders(method, init),
    credentials: 'same-origin',
  });

  if (!response.ok) {
    const payload = (await response.json().catch(() => undefined)) as Partial<ApiErrorBody> | undefined;
    throw new ApiError(response.status, payload, `Request failed with status ${response.status}`);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

/**
 * Authenticated Blob download helper (Spec §8.2) so 401/403 errors render cleanly in UI
 * instead of navigating to a raw JSON error page.
 */
export async function downloadAdminBlob(path: string, fallbackFilename: string): Promise<void> {
  const response = await fetch(`/api/admin${path}`, {
    method: 'GET',
    credentials: 'same-origin',
  });

  if (!response.ok) {
    const payload = (await response.json().catch(() => undefined)) as Partial<ApiErrorBody> | undefined;
    throw new ApiError(response.status, payload, `Download failed with status ${response.status}`);
  }

  const blob = await response.blob();
  const disposition = response.headers.get('content-disposition');
  const match = disposition?.match(/filename="?([^";]+)"?/i);
  const filename = match?.[1] ?? fallbackFilename;

  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
  } finally {
    URL.revokeObjectURL(url);
  }
}
