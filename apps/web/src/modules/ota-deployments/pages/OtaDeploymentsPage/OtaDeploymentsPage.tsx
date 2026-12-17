import type { DeviceDto, FirmwareReleaseDto, OtaDeploymentDto, PaginatedResponse } from '@aura/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PlusIcon, ShieldAlertIcon } from 'lucide-react';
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

export function OtaDeploymentsPage() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [deviceId, setDeviceId] = useState('');
  const [firmwareReleaseId, setFirmwareReleaseId] = useState('');

  const deploymentsQuery = useQuery({
    queryKey: ['ota-deployments'],
    queryFn: () => adminFetch<PaginatedResponse<OtaDeploymentDto>>('/ota-deployments'),
  });
  const devicesQuery = useQuery({
    queryKey: ['devices'],
    queryFn: () => adminFetch<PaginatedResponse<DeviceDto>>('/devices'),
  });
  const releasesQuery = useQuery({
    queryKey: ['firmware-releases'],
    queryFn: () => adminFetch<PaginatedResponse<FirmwareReleaseDto>>('/firmware-releases?status=released'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      adminFetch<OtaDeploymentDto>('/ota-deployments', {
        method: 'POST',
        body: JSON.stringify({ deviceId, firmwareReleaseId }),
      }),
    onSuccess: () => {
      setOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['ota-deployments'] });
    },
  });

  const actionMutation = useMutation({
    mutationFn: (vars: { id: string; action: 'cancel' | 'retry' }) =>
      adminFetch<OtaDeploymentDto>(`/ota-deployments/${vars.id}/${vars.action}`, {
        method: 'POST',
        body: JSON.stringify({}),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['ota-deployments'] });
    },
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    createMutation.mutate();
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <header className="flex items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">OTA deployments</h1>
          <p className="text-sm text-muted-foreground">Single-device OTA delivery control plane.</p>
        </div>
        <Can capability="ota-deployments:write">
          <Button type="button" onClick={() => setOpen(true)}>
            <PlusIcon data-icon="inline-start" />
            Request deployment
          </Button>
        </Can>
      </header>

      <Alert>
        <ShieldAlertIcon />
        <AlertTitle>Deployment requested — the device must pull and report</AlertTitle>
        <AlertDescription>
          Creating a deployment records delivery intent. Only a verified device report with matching runningVersion
          updates Device.currentFirmwareReleaseId.
        </AlertDescription>
      </Alert>

      <Card>
        <CardHeader>
          <CardTitle>Deployments</CardTitle>
          <CardDescription>{deploymentsQuery.data?.items.length ?? 0} deployments.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Deployment ID</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Attempts</TableHead>
                <TableHead>Requested by</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(deploymentsQuery.data?.items ?? []).length === 0 ? (
                <TableEmptyState
                  colSpan={5}
                  title="No OTA deployments yet"
                  description="Create a deployment to roll out a released firmware to a device."
                />
              ) : (
                (deploymentsQuery.data?.items ?? []).map((dep) => (
                <TableRow key={dep.id}>
                  <TableCell className="font-mono text-xs">{dep.id.slice(0, 12)}…</TableCell>
                  <TableCell>
                    <Badge variant={dep.status === 'succeeded' ? 'default' : dep.status === 'failed' ? 'destructive' : 'secondary'}>
                      {dep.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{dep.attemptCount}</TableCell>
                  <TableCell className="font-mono text-xs">{dep.requestedByEmail ?? '—'}</TableCell>
                  <TableCell className="text-right">
                    <Can capability="ota-deployments:write">
                      <div className="flex justify-end gap-2">
                        {dep.status === 'failed' && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={actionMutation.isPending}
                            onClick={() => actionMutation.mutate({ id: dep.id, action: 'retry' })}
                          >
                            Retry
                          </Button>
                        )}
                        {!dep.terminal && (
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            disabled={actionMutation.isPending}
                            onClick={() => actionMutation.mutate({ id: dep.id, action: 'cancel' })}
                          >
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

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Request OTA deployment</DialogTitle>
            <DialogDescription>Re-verifies deep signature readiness and product/revision compatibility.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {createMutation.isError && (
              <Alert variant="destructive">
                <AlertTitle>Delivery gate rejected</AlertTitle>
                <AlertDescription>
                  {createMutation.error instanceof ApiError ? createMutation.error.message : 'Creation failed.'}
                </AlertDescription>
              </Alert>
            )}
            <div className="flex flex-col gap-2">
              <Label>Device</Label>
              <Select value={deviceId} onValueChange={setDeviceId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select device" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {(devicesQuery.data?.items ?? [])
                      .filter((d) => d.status !== 'retired')
                      .map((d) => (
                        <SelectItem key={d.id} value={d.publicDeviceId}>
                          {d.publicDeviceId} ({d.status})
                        </SelectItem>
                      ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-2">
              <Label>Released firmware</Label>
              <Select value={firmwareReleaseId} onValueChange={setFirmwareReleaseId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select released firmware" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {(releasesQuery.data?.items ?? []).map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {r.version} ({r.channel}) — {r.name}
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
              <Button type="submit" disabled={!deviceId || !firmwareReleaseId || createMutation.isPending}>
                {createMutation.isPending ? 'Requesting…' : 'Request deployment'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
