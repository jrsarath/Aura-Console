import {
  allowedTransitions,
  DEVICE_TRANSITIONS,
  type DeviceDto,
  type DeviceStatus,
  type DeviceTimelineEntryDto,
} from '@aura/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from '@tanstack/react-router';
import { PencilIcon } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { IdentifierChip } from '@/shared/components/IdentifierChip';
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
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';
import { TableEmptyState } from '@/shared/components/TableEmptyState';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/components/ui/table';
import { Can } from '@/modules/auth';
import { DeviceCrossDomainCards } from '@/modules/devices/pages/DeviceDetailPage/views/DeviceCrossDomainCards';
import { adminFetch, ApiError } from '@/infrastructure/api/adminApi';

export function DeviceDetailPage() {
  const { deviceRef } = useParams({ strict: false }) as { deviceRef: string };
  const queryClient = useQueryClient();
  const [macInput, setMacInput] = useState('');
  const [efuseInput, setEfuseInput] = useState('');
  const [editOpen, setEditOpen] = useState(false);
  const [editSerialNumber, setEditSerialNumber] = useState('');

  const deviceQuery = useQuery({
    queryKey: ['devices', deviceRef],
    queryFn: () => adminFetch<DeviceDto>(`/devices/${encodeURIComponent(deviceRef)}`),
  });

  const timelineQuery = useQuery({
    queryKey: ['devices', deviceRef, 'timeline'],
    queryFn: () =>
      adminFetch<{ items: DeviceTimelineEntryDto[] }>(`/devices/${encodeURIComponent(deviceRef)}/timeline`),
  });

  const updateMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      adminFetch<DeviceDto>(`/devices/${encodeURIComponent(deviceRef)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setMacInput('');
      setEfuseInput('');
      setEditOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['devices', deviceRef] });
      void queryClient.invalidateQueries({ queryKey: ['devices', deviceRef, 'timeline'] });
      void queryClient.invalidateQueries({ queryKey: ['devices'] });
    },
  });

  const device = deviceQuery.data;
  if (deviceQuery.isLoading) {
    return <p className="text-sm text-muted-foreground">Loading device…</p>;
  }
  if (!device) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Device not found</AlertTitle>
        <AlertDescription>No unit matches reference {deviceRef}.</AlertDescription>
      </Alert>
    );
  }

  const nextStatuses = allowedTransitions(DEVICE_TRANSITIONS, device.status);

  const handleIdentitySubmit = (event: FormEvent) => {
    event.preventDefault();
    const hardwareIdentity: Record<string, string> = {};
    if (macInput.trim()) hardwareIdentity.macAddress = macInput.trim();
    if (efuseInput.trim()) hardwareIdentity.efuseId = efuseInput.trim();
    if (Object.keys(hardwareIdentity).length > 0) {
      updateMutation.mutate({ hardwareIdentity });
    }
  };

  const handleEditSubmit = (event: FormEvent) => {
    event.preventDefault();
    updateMutation.mutate({ serialNumber: editSerialNumber.trim() || null });
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-3">
            <h1 className="font-mono text-2xl font-semibold tracking-tight">{device.publicDeviceId}</h1>
            <Badge variant={device.status === 'retired' ? 'destructive' : 'secondary'}>{device.status}</Badge>
          </div>
          <div className="flex flex-wrap gap-2">
            <IdentifierChip kind="publicDeviceId" value={device.publicDeviceId} />
            {device.serialNumber && <IdentifierChip kind="serial" value={device.serialNumber} />}
            {device.hardwareIdentity.macAddress && (
              <IdentifierChip kind="mac" value={device.hardwareIdentity.macAddress} />
            )}
            {device.hardwareIdentity.efuseId && (
              <IdentifierChip kind="efuse" value={device.hardwareIdentity.efuseId} />
            )}
          </div>
        </div>
        {device.status !== 'retired' && (
          <Can capability="devices:write">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setEditSerialNumber(device.serialNumber ?? '');
                updateMutation.reset();
                setEditOpen(true);
              }}
            >
              <PencilIcon data-icon="inline-start" />
              Edit unit
            </Button>
          </Can>
        )}
      </header>

      {updateMutation.isError && (
        <Alert variant="destructive">
          <AlertTitle>Update rejected</AlertTitle>
          <AlertDescription>
            {updateMutation.error instanceof ApiError ? updateMutation.error.message : 'Update failed.'}
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Hardware identity</CardTitle>
            <CardDescription>MAC address and eFuse ID are strictly write-once once recorded.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-col gap-1 text-sm">
              <div>
                <span className="text-muted-foreground">MAC:</span>{' '}
                <code className="font-mono text-xs">{device.hardwareIdentity.macAddress ?? 'Not recorded'}</code>
              </div>
              <div>
                <span className="text-muted-foreground">eFuse:</span>{' '}
                <code className="font-mono text-xs">{device.hardwareIdentity.efuseId ?? 'Not recorded'}</code>
              </div>
            </div>

            {device.status !== 'retired' &&
              (!device.hardwareIdentity.macAddress || !device.hardwareIdentity.efuseId) && (
                <Can capability="devices:write">
                  <form onSubmit={handleIdentitySubmit} className="flex flex-col gap-3">
                    {!device.hardwareIdentity.macAddress && (
                      <div className="flex flex-col gap-1.5">
                        <Label htmlFor="bind-mac">Bind MAC address</Label>
                        <Input
                          id="bind-mac"
                          placeholder="aa:bb:cc:dd:ee:ff"
                          value={macInput}
                          onChange={(e) => setMacInput(e.target.value)}
                        />
                      </div>
                    )}
                    {!device.hardwareIdentity.efuseId && (
                      <div className="flex flex-col gap-1.5">
                        <Label htmlFor="bind-efuse">Bind eFuse ID</Label>
                        <Input
                          id="bind-efuse"
                          placeholder="AABBCCDDEEFF"
                          value={efuseInput}
                          onChange={(e) => setEfuseInput(e.target.value)}
                        />
                      </div>
                    )}
                    <div>
                      <Button type="submit" size="sm" disabled={updateMutation.isPending}>
                        Record identity
                      </Button>
                    </div>
                  </form>
                </Can>
              )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Lifecycle controls</CardTitle>
            <CardDescription>
              Provisioning: {device.provisioningStatus} · Commissioning: {device.commissioningStatus}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {nextStatuses.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                This device is in a terminal state ({device.status}) and is immutable.
              </p>
            ) : (
              <Can
                capability="devices:write"
                fallback={
                  <p className="text-xs text-muted-foreground">
                    Write capability (devices:write) is required to transition device lifecycle status.
                  </p>
                }
              >
                <div className="flex flex-wrap gap-2">
                  {nextStatuses.map((target: DeviceStatus) => (
                    <Button
                      key={target}
                      type="button"
                      variant={target === 'retired' ? 'destructive' : 'outline'}
                      size="sm"
                      disabled={updateMutation.isPending}
                      onClick={() => updateMutation.mutate({ status: target })}
                    >
                      Transition → {target}
                    </Button>
                  ))}
                </div>
              </Can>
            )}
          </CardContent>
        </Card>
      </div>

      <DeviceCrossDomainCards deviceId={device.id} />

      <Card>
        <CardHeader>
          <CardTitle>Device timeline</CardTitle>
          <CardDescription>
            Unified chronological history (audit, provisioning, OTA, commissioning, diagnostics) for{' '}
            {device.publicDeviceId}.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Time</TableHead>
                <TableHead>Source</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>Actor</TableHead>
                <TableHead>Result</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(timelineQuery.data?.items ?? []).length === 0 ? (
                <TableEmptyState
                  colSpan={5}
                  title="No timeline events yet"
                  description="Lifecycle, provisioning, OTA, commissioning, and diagnostic events will appear here."
                />
              ) : (
                (timelineQuery.data?.items ?? []).map((entry) => (
                <TableRow key={entry.id}>
                  <TableCell className="text-xs text-muted-foreground">
                    {new Date(entry.timestamp).toLocaleString()}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="text-[11px]">
                      {entry.source}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{entry.action}</TableCell>
                  <TableCell className="font-mono text-xs">{entry.actorEmail ?? 'system'}</TableCell>
                  <TableCell>
                    <Badge variant={entry.result === 'success' || entry.result === 'info' ? 'secondary' : 'destructive'}>
                      {entry.result}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit device {device.publicDeviceId}</DialogTitle>
            <DialogDescription>
              Public ID, product, and hardware revision are immutable. Retire the unit via Lifecycle controls instead of
              deleting.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEditSubmit} className="flex flex-col gap-4">
            {updateMutation.isError && (
              <Alert variant="destructive">
                <AlertTitle>Unable to update device</AlertTitle>
                <AlertDescription>
                  {updateMutation.error instanceof ApiError ? updateMutation.error.message : 'Update failed.'}
                </AlertDescription>
              </Alert>
            )}
            <div className="flex flex-col gap-2">
              <Label htmlFor="edit-device-serial">Serial number</Label>
              <Input
                id="edit-device-serial"
                placeholder="SN-0001"
                value={editSerialNumber}
                onChange={(e) => setEditSerialNumber(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={updateMutation.isPending}>
                {updateMutation.isPending ? 'Saving…' : 'Save changes'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
