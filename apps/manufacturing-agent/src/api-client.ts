import type {
  ApiErrorBody,
  ProvisioningAttemptDto,
  ProvisioningJobDto,
  ProvisioningSpecificationDto,
} from '@aura/contracts';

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

export class AgentApiClient {
  private readonly baseUrl: string;
  private readonly token: string;

  constructor(baseUrl: string, token: string) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.token = token;
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      method,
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
      const errBody = parsed as Partial<ApiErrorBody> | null;
      throw new AgentApiError(
        res.status,
        errBody?.code ?? 'INTERNAL',
        errBody?.message ?? `HTTP ${res.status} calling ${method} ${path}`,
      );
    }

    return parsed as T;
  }

  async checkHealth(): Promise<boolean> {
    const res = await fetch(`${this.baseUrl}/`);
    return res.ok;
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
