import {
  HTTP_SURFACES,
  type AgentCredentialDto,
  type CommissioningSessionDto,
  type FleetHealthResponseDto,
  type OtaDeploymentDto,
  type PaginatedResponse,
  type ProvisioningJobDto,
} from '@aura/contracts';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
  ActivityIcon,
  AlertTriangleIcon,
  ArrowRightIcon,
  CpuIcon,
  RadioIcon,
  ShieldCheckIcon,
  WrenchIcon,
} from 'lucide-react';
import { adminFetch } from '@/infrastructure/api/adminApi';
import { useSession } from '@/modules/auth';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/components/ui/card';
import { Separator } from '@/shared/components/ui/separator';

const SURFACE_DETAILS = [
  { id: HTTP_SURFACES[0], path: 'GET /', auth: 'None (200 OK empty liveness probe)' },
  { id: HTTP_SURFACES[1], path: 'GET /admin/**', auth: 'Static SPA shell (same-origin)' },
  { id: HTTP_SURFACES[2], path: '/api/admin/**', auth: 'Session cookie + CSRF + RBAC (fail-closed 401)' },
  { id: HTTP_SURFACES[3], path: '/api/agent/**', auth: 'Hashed bearer token (isolated 401)' },
  { id: HTTP_SURFACES[4], path: '/aura/**', auth: 'Unauthenticated ESP32 OTA & diagnostics surface' },
] as const;

const ONLINE_BENCH_WINDOW_MS = 5 * 60 * 1000;

export function OverviewPage() {
  const { data: session } = useSession();
  const caps = session?.capabilities ?? [];

  const canDiag = caps.includes('diagnostics:read');
  const canProv = caps.includes('provisioning-jobs:read');
  const canOta = caps.includes('ota-deployments:read');
  const canComm = caps.includes('commissioning-sessions:read');
  const canAgents = caps.includes('agent-credentials:read');

  const fleetQuery = useQuery({
    queryKey: ['overview-fleet'],
    queryFn: () => adminFetch<FleetHealthResponseDto>('/diagnostics/fleet'),
    enabled: canDiag,
  });

  const jobsQuery = useQuery({
    queryKey: ['overview-jobs'],
    queryFn: () => adminFetch<PaginatedResponse<ProvisioningJobDto>>('/provisioning-jobs?limit=50'),
    enabled: canProv,
  });

  const otaQuery = useQuery({
    queryKey: ['overview-ota'],
    queryFn: () => adminFetch<PaginatedResponse<OtaDeploymentDto>>('/ota-deployments?limit=50'),
    enabled: canOta,
  });

  const commQuery = useQuery({
    queryKey: ['overview-comm'],
    queryFn: () => adminFetch<{ items: CommissioningSessionDto[] }>('/commissioning-sessions'),
    enabled: canComm,
  });

  const agentsQuery = useQuery({
    queryKey: ['overview-agents'],
    queryFn: () => adminFetch<PaginatedResponse<AgentCredentialDto>>('/agent-credentials?limit=50'),
    enabled: canAgents,
  });

  const dist = fleetQuery.data?.distribution;
  const totalDevices = dist
    ? dist.healthy + dist.warning + dist.error + dist.stale + dist.unknown
    : 0;
  const jobs = jobsQuery.data?.items ?? [];
  const activeJobs = jobs.filter((j) => !j.terminal);
  const staleJobs = jobs.filter((j) => j.stale);
  const activeOta = (otaQuery.data?.items ?? []).filter((d) => !d.terminal);
  const unknownComm = (commQuery.data?.items ?? []).filter((s) => s.status === 'outcome_unknown');
  const errorDevices = (fleetQuery.data?.items ?? []).filter((d) => d.healthStatus === 'error');
  const onlineBenches = (agentsQuery.data?.items ?? []).filter(
    (a) =>
      a.effectiveStatus === 'active' &&
      a.lastSeenAt !== null &&
      Date.now() - new Date(a.lastSeenAt).getTime() <= ONLINE_BENCH_WINDOW_MS,
  );

  const exceptionCount = staleJobs.length + unknownComm.length + errorDevices.length;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight">Aura Console</h1>
            <StatusBadge status="active" label="Operations" />
          </div>
          <p className="text-sm text-muted-foreground">
            Signed in as <span className="font-medium text-foreground">{session?.user.name}</span> ({session?.user.role}).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm" variant="outline">
            <Link to="/devices">Browse devices</Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link to="/provisioning-jobs">Open queue</Link>
          </Button>
          <Button asChild size="sm">
            <Link to="/diagnostics">Fleet health</Link>
          </Button>
        </div>
      </header>

      {/* Zone 1: Overview KPI Strip */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Active Fleet</span>
              <CpuIcon className="size-4 text-muted-foreground" />
            </CardDescription>
            <CardTitle className="text-2xl tabular-nums">{totalDevices}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-1.5 text-xs">
            <StatusBadge status="healthy" label={`${dist?.healthy ?? 0} healthy`} />
            {(dist?.warning ?? 0) > 0 && (
              <StatusBadge status="warning" label={`${dist?.warning ?? 0} warn`} />
            )}
            {(dist?.error ?? 0) > 0 && (
              <StatusBadge status="error" label={`${dist?.error ?? 0} err`} />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Provisioning Queue</span>
              <WrenchIcon className="size-4 text-muted-foreground" />
            </CardDescription>
            <CardTitle className="text-2xl tabular-nums">{activeJobs.length}</CardTitle>
          </CardHeader>
          <CardContent className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{staleJobs.length} stale (&gt;30m)</span>
            <Link to="/provisioning-jobs" className="inline-flex items-center gap-1 text-foreground hover:underline">
              Queue <ArrowRightIcon className="size-3" />
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Active OTA</span>
              <RadioIcon className="size-4 text-muted-foreground" />
            </CardDescription>
            <CardTitle className="text-2xl tabular-nums">{activeOta.length}</CardTitle>
          </CardHeader>
          <CardContent className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Non-terminal deployments</span>
            <Link to="/ota-deployments" className="inline-flex items-center gap-1 text-foreground hover:underline">
              OTA <ArrowRightIcon className="size-3" />
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Manufacturing Benches</span>
              <ActivityIcon className="size-4 text-muted-foreground" />
            </CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              {canAgents ? onlineBenches.length : '—'}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{canAgents ? 'Online (last 5m)' : 'Admin view only'}</span>
            {canAgents && (
              <Link to="/agent-credentials" className="inline-flex items-center gap-1 text-foreground hover:underline">
                Benches <ArrowRightIcon className="size-3" />
              </Link>
            )}
          </CardContent>
        </Card>
      </section>

      {/* Zone 2: Attention & Exceptions */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-col gap-1">
              <CardTitle className="flex items-center gap-2 text-base">
                <AlertTriangleIcon className="size-4 text-amber-500" />
                Attention &amp; Exceptions
              </CardTitle>
              <CardDescription>
                Actionable states requiring operator review (stale jobs, unreconciled commissioning, critical telemetry).
              </CardDescription>
            </div>
            <StatusBadge
              status={exceptionCount > 0 ? 'warning' : 'healthy'}
              label={exceptionCount > 0 ? `${exceptionCount} active` : 'All clear'}
            />
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {exceptionCount === 0 ? (
            <p className="text-xs text-muted-foreground">
              No stale provisioning jobs, unreconciled commissioning outcomes, or devices in error health.
            </p>
          ) : (
            <>
              {staleJobs.map((job) => (
                <div key={job.id} className="flex items-center justify-between rounded-md border px-3 py-2 text-xs">
                  <div className="flex items-center gap-2">
                    <StatusBadge status="stale" label="Stale job" />
                    <code className="font-mono">{job.id.slice(0, 8)}…</code>
                    <span className="text-muted-foreground">
                      claimed by {job.claimedByAgentId ?? 'unknown bench'}
                    </span>
                  </div>
                  <Link to="/provisioning-jobs" className="font-medium hover:underline">
                    Inspect
                  </Link>
                </div>
              ))}
              {unknownComm.map((sess) => (
                <div key={sess.id} className="flex items-center justify-between rounded-md border px-3 py-2 text-xs">
                  <div className="flex items-center gap-2">
                    <StatusBadge status="outcome_unknown" label="Needs reconciliation" />
                    <code className="font-mono">{sess.id.slice(0, 8)}…</code>
                    <span className="text-muted-foreground">controller: {sess.controllerId}</span>
                  </div>
                  <Link to="/matter-identities" className="font-medium hover:underline">
                    Reconcile
                  </Link>
                </div>
              ))}
              {errorDevices.slice(0, 5).map((dev) => (
                <div key={dev.deviceId} className="flex items-center justify-between rounded-md border px-3 py-2 text-xs">
                  <div className="flex items-center gap-2">
                    <StatusBadge status="error" label="Critical telemetry" />
                    <code className="font-mono">{dev.publicDeviceId}</code>
                    <span className="text-muted-foreground">{dev.reasons.join(', ')}</span>
                  </div>
                  <Link to="/devices/$deviceRef" params={{ deviceRef: dev.publicDeviceId }} className="font-medium hover:underline">
                    Open device
                  </Link>
                </div>
              ))}
            </>
          )}
        </CardContent>
      </Card>

      <Separator />

      {/* Zone 3: Security & Surface Architecture Reference */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheckIcon className="size-4" />
            Five HTTP Surfaces &amp; Plane Isolation
          </CardTitle>
          <CardDescription>
            Cookie + session-bound CSRF auth on admin routes; isolated bearer tokens on agent routes; zero localStorage tokens.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {SURFACE_DETAILS.map((surface) => (
            <div key={surface.id} className="flex flex-col gap-1 rounded-md border p-3">
              <div className="flex items-center justify-between gap-2">
                <code className="text-xs font-medium">{surface.path}</code>
                <Badge variant="outline">{surface.id}</Badge>
              </div>
              <p className="text-xs text-muted-foreground">{surface.auth}</p>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
