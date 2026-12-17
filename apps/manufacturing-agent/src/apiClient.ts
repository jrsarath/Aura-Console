import type {
  ApiErrorBody,
  ProvisioningAttemptDto,
  ProvisioningJobDto,
  ProvisioningSpecificationDto,
} from '@aura/contracts';

const TRANSIENT_HTTP_STATUSES = new Set([429, 502, 503, 504]);
const DEFAULT_TIMEOUT_MS = 30_000;
const MAX_RETRIES = 3;

export class AgentApiError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = 'AgentApiError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface ClaimedJobEnvelope {
  job: ProvisioningJobDto;
  specification: ProvisioningSpecificationDto;
}

export interface AgentApiClientOptions {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  maxRetries?: number;
  baseBackoffMs?: number;
}

export class AgentApiClient {
  private readonly baseUrl: string;
  private readonly token: string;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly baseBackoffMs: number;

  constructor(baseUrl: string, token: string, options: AgentApiClientOptions = {}) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.token = token;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.maxRetries = options.maxRetries ?? MAX_RETRIES;
    this.baseBackoffMs = options.baseBackoffMs ?? 400;
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    let attempt = 0;

    while (true) {
      attempt += 1;
      try {
        const res = await this.fetchImpl(`${this.baseUrl}${path}`, {
          method,
          signal: AbortSignal.timeout(this.timeoutMs),
          headers: {
            Authorization: `Bearer ${this.token}`,
            ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          },
          body: body !== undefined ? JSON.stringify(body) : undefined,
        });

        const text = await res.text();
        let parsed: unknown = null;
        if (text) {
          try {
            parsed = JSON.parse(text);
          } catch {
            parsed = null;
          }
        }

        if (!res.ok) {
          if (TRANSIENT_HTTP_STATUSES.has(res.status) && attempt <= this.maxRetries) {
            const retryAfterSec = Number.parseInt(res.headers.get('retry-after') ?? '', 10);
            const delayMs = Number.isFinite(retryAfterSec)
              ? Math.min(retryAfterSec * 1000, 15_000)
              : Math.round(this.baseBackoffMs * Math.pow(2, attempt - 1) * (0.7 + Math.random() * 0.6));
            await new Promise((resolve) => setTimeout(resolve, delayMs));
            continue;
          }

          const errBody = parsed as Partial<ApiErrorBody> | null;
          throw new AgentApiError(
            res.status,
            errBody?.code ?? 'INTERNAL',
            errBody?.message ?? `HTTP ${res.status} calling ${method} ${path}`,
          );
        }

        return parsed as T;
      } catch (err) {
        if (err instanceof AgentApiError) {
          throw err;
        }
        if (attempt <= this.maxRetries) {
          const delayMs = Math.round(
            this.baseBackoffMs * Math.pow(2, attempt - 1) * (0.7 + Math.random() * 0.6),
          );
          await new Promise((resolve) => setTimeout(resolve, delayMs));
          continue;
        }
        throw err;
      }
    }
  }

  async checkHealth(): Promise<boolean> {
    const res = await this.fetchImpl(`${this.baseUrl}/`, {
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    return res.ok;
  }

  /**
   * Non-destructive bearer token verification for `--preflight`:
   * returns true on 200/404 (authenticated), false on 401 (invalid/revoked/expired).
   */
  async verifyToken(): Promise<boolean> {
    const res = await this.fetchImpl(
      `${this.baseUrl}/api/agent/provisioning-jobs/00000000-0000-0000-0000-000000000000/plan`,
      {
        method: 'GET',
        signal: AbortSignal.timeout(this.timeoutMs),
        headers: { Authorization: `Bearer ${this.token}` },
      },
    );
    return res.status !== 401;
  }

  async claimNext(providerId?: string): Promise<ClaimedJobEnvelope | null> {
    try {
      return await this.request<ClaimedJobEnvelope>('POST', '/api/agent/provisioning-jobs/claim', {
        ...(providerId ? { providerId } : {}),
      });
    } catch (err) {
      if (err instanceof AgentApiError && err.code === 'NO_JOB_AVAILABLE') {
        return null;
      }
      throw err;
    }
  }

  async claimById(jobId: string): Promise<ClaimedJobEnvelope> {
    return this.request<ClaimedJobEnvelope>(
      'POST',
      `/api/agent/provisioning-jobs/${encodeURIComponent(jobId)}/claim`,
      {},
    );
  }

  async getPlan(jobId: string): Promise<ClaimedJobEnvelope> {
    return this.request<ClaimedJobEnvelope>(
      'GET',
      `/api/agent/provisioning-jobs/${encodeURIComponent(jobId)}/plan`,
    );
  }

  async start(jobId: string): Promise<{ job: ProvisioningJobDto; attempt: ProvisioningAttemptDto }> {
    return this.request('POST', `/api/agent/provisioning-jobs/${encodeURIComponent(jobId)}/start`, {});
  }

  async reportResult(jobId: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.request(
      'POST',
      `/api/agent/provisioning-jobs/${encodeURIComponent(jobId)}/result`,
      body,
    );
  }

  async reportFailure(jobId: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.request(
      'POST',
      `/api/agent/provisioning-jobs/${encodeURIComponent(jobId)}/fail`,
      body,
    );
  }
}
