import {
  AGENT_PROVIDERS,
  type AgentProvider,
  type DeviceDto,
  type FirmwareReleaseDto,
  type PaginatedResponse,
  type ProvisioningJobDto,
} from '@aura/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangleIcon, PlusIcon, RotateCcwIcon, XCircleIcon } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Alert, AlertDescription, AlertTitle } from '@/shared/components/ui/alert';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import { Label } from '@/shared/components/ui/label';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/shared/components/ui/select';
import { TableEmptyState } from '@/shared/components/TableEmptyState';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/components/ui/table';
import { Can } from '@/modules/auth';
import { adminFetch, ApiError } from '@/infrastructure/api/adminApi';

interface CredentialProfileMetadata {
  profile: string;
  label: string;
  available: boolean;
  description: string;
  honestStateNote: string;
}

export function ProvisioningJobsPage() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [deviceId, setDeviceId] = useState('');
  const [providerId, setProviderId] = useState<string>('default');
  const [firmwareReleaseId, setFirmwareReleaseId] = useState<string>('none');

  const jobsQuery = useQuery({
    queryKey: ['provisioning-jobs'],
    queryFn: () => adminFetch<PaginatedResponse<ProvisioningJobDto>>('/provisioning-jobs'),
  });

  const devicesQuery = useQuery({
    queryKey: ['devices', 'provisioning_ready'],
    queryFn: () => adminFetch<PaginatedResponse<DeviceDto>>('/devices?status=provisioning_ready'),
  });

  const releasesQuery = useQuery({
    queryKey: ['firmware-releases', 'released'],
    queryFn: () => adminFetch<PaginatedResponse<FirmwareReleaseDto>>('/firmware-releases?status=released'),
  });

  const profilesQuery = useQuery({
    queryKey: ['manufacturing-credential-profiles'],
    queryFn: () => adminFetch<{ items: CredentialProfileMetadata[] }>('/manufacturing-credentials/profiles'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      adminFetch<ProvisioningJobDto>('/provisioning-jobs', {
        method: 'POST',
        body: JSON.stringify({
          deviceId,
          ...(providerId !== 'default' ? { providerId: providerId as AgentProvider } : {}),
          ...(firmwareReleaseId !== 'none' ? { firmwareReleaseId } : {}),
        }),
      }),
    onSuccess: () => {
      setOpen(false);
      setDeviceId('');
      setProviderId('default');
      setFirmwareReleaseId('none');
      void queryClient.invalidateQueries({ queryKey: ['provisioning-jobs'] });
      void queryClient.invalidateQueries({ queryKey: ['devices'] });
    },
  });

  const actionMutation = useMutation({
    mutationFn: (vars: { id: string; action: 'cancel' | 'retry' }) =>
      adminFetch<ProvisioningJobDto>(`/provisioning-jobs/${vars.id}/${vars.action}`, {
        method: 'POST',
        body: JSON.stringify({}),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['provisioning-jobs'] });
    },
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    createMutation.mutate();
  };

  const jobs = jobsQuery.data?.items ?? [];
  const readyDevices = devicesQuery.data?.items ?? [];
  const releasedFirmware = releasesQuery.data?.items ?? [];
  const credentialProfiles = profilesQuery.data?.items ?? [];

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Provisioning Jobs</h1>
          <p className="text-sm text-muted-foreground">
            Queue hardware provisioning work for local manufacturing benches and review honest-state verification.
          </p>
        </div>
        <Can capability="provisioning-jobs:write">
          <Button type="button" onClick={() => setOpen(true)}>
            <PlusIcon data-icon="inline-start" />
            Create provisioning job
          </Button>
        </Can>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Provisioning Queue &amp; History</CardTitle>
          <CardDescription>
            Jobs claimed or running for over 30 minutes are flagged as stale for operator inspection (no silent timeout).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Job ID</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Provider</TableHead>
                <TableHead>Claimed By</TableHead>
                <TableHead>Attempts</TableHead>
                <TableHead>Last Error</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {jobs.length === 0 ? (
                <TableEmptyState
                  colSpan={7}
                  title="No provisioning jobs yet"
                  description="Queue a job for a provisioning-ready device so a bench agent can claim it."
                />
              ) : (
                jobs.map((job) => (
                  <TableRow key={job.id}>
                    <TableCell className="font-mono text-xs">{job.id.slice(0, 8)}…</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          variant={
                            job.status === 'succeeded'
                              ? 'default'
                              : job.status === 'failed'
                                ? 'destructive'
                                : 'secondary'
                          }
                        >
                          {job.status}
                        </Badge>
                        {job.stale && (
                          <Badge variant="destructive" className="gap-1">
                            <AlertTriangleIcon className="size-3" />
                            Stale
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{job.providerId ?? 'profile default'}</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {job.claimedByAgentId ?? '—'}
                    </TableCell>
                    <TableCell>{job.attemptCount}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {job.lastError ? `${job.lastError.code}: ${job.lastError.message}` : '—'}
                    </TableCell>
                    <TableCell className="text-right">
                      <Can capability="provisioning-jobs:write">
                        <div className="flex justify-end gap-2">
                          {job.status === 'failed' && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={actionMutation.isPending}
                              onClick={() => actionMutation.mutate({ id: job.id, action: 'retry' })}
                            >
                              <RotateCcwIcon data-icon="inline-start" />
                              Retry
                            </Button>
                          )}
                          {!job.terminal && (
                            <Button
                              type="button"
                              size="sm"
                              variant="destructive"
                              disabled={actionMutation.isPending}
                              onClick={() => actionMutation.mutate({ id: job.id, action: 'cancel' })}
                            >
                              <XCircleIcon data-icon="inline-start" />
                              Cancel
                            </Button>
                          )}
                        </div>
                      </Can>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {credentialProfiles.length > 0 && (
        <section className="grid gap-4 md:grid-cols-3">
          {credentialProfiles.map((prof) => (
            <Card key={prof.profile}>
              <CardHeader>
                <CardTitle className="flex items-center justify-between gap-2 text-base">
                  <span>{prof.label}</span>
                  <Badge variant={prof.available ? 'secondary' : 'destructive'}>
                    {prof.available ? 'Available' : 'Refused'}
                  </Badge>
                </CardTitle>
                <CardDescription>{prof.description}</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-muted-foreground">{prof.honestStateNote}</p>
              </CardContent>
            </Card>
          ))}
        </section>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>Create Provisioning Job</DialogTitle>
              <DialogDescription>
                Select a device in provisioning_ready state. Its active manufacturing profile will be resolved live by
                the bench agent.
              </DialogDescription>
            </DialogHeader>

            {createMutation.error instanceof ApiError && (
              <Alert variant="destructive">
                <AlertTitle>Cannot create job</AlertTitle>
                <AlertDescription>{createMutation.error.message}</AlertDescription>
              </Alert>
            )}

            <div className="flex flex-col gap-2">
              <Label>Device (provisioning_ready)</Label>
              <Select value={deviceId} onValueChange={setDeviceId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select a ready device" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {readyDevices.map((d) => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.publicDeviceId} {d.serialNumber ? `(${d.serialNumber})` : ''}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-2">
              <Label>Provider Override (optional)</Label>
              <Select value={providerId} onValueChange={setProviderId}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="default">Use manufacturing profile default</SelectItem>
                    {AGENT_PROVIDERS.map((p) => (
                      <SelectItem key={p} value={p}>
                        {p}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-2">
              <Label>Firmware Release (optional, released only)</Label>
              <Select value={firmwareReleaseId} onValueChange={setFirmwareReleaseId}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="none">No firmware flash in this job</SelectItem>
                    {releasedFirmware.map((rel) => (
                      <SelectItem key={rel.id} value={rel.id}>
                        {rel.version} — {rel.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!deviceId || createMutation.isPending}>
                Queue job
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
