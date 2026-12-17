import {
  allowedTransitions,
  FIRMWARE_CHANNELS,
  FIRMWARE_RELEASE_TRANSITIONS,
  type FirmwareArtifactDto,
  type FirmwareChannel,
  type FirmwareReleaseDto,
  type FirmwareReleaseStatus,
  type HardwareRevisionDto,
  type PaginatedResponse,
  type ProductDto,
  type ReleaseReadinessDto,
} from '@aura/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PlusIcon, ShieldCheckIcon } from 'lucide-react';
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
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/shared/components/ui/select';
import { TableEmptyState } from '@/shared/components/TableEmptyState';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/components/ui/table';
import { Can } from '@/modules/auth';
import { adminFetch, ApiError } from '@/infrastructure/api/adminApi';

export function FirmwareReleasesPage() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [productId, setProductId] = useState('');
  const [hardwareRevisionId, setHardwareRevisionId] = useState('');
  const [artifactId, setArtifactId] = useState('');
  const [version, setVersion] = useState('');
  const [name, setName] = useState('');
  const [channel, setChannel] = useState<FirmwareChannel>('stable');
  const [readinessCheck, setReadinessCheck] = useState<ReleaseReadinessDto | null>(null);

  const releasesQuery = useQuery({
    queryKey: ['firmware-releases'],
    queryFn: () => adminFetch<PaginatedResponse<FirmwareReleaseDto>>('/firmware-releases'),
  });
  const productsQuery = useQuery({
    queryKey: ['products'],
    queryFn: () => adminFetch<PaginatedResponse<ProductDto>>('/products'),
  });
  const revisionsQuery = useQuery({
    queryKey: ['hardware-revisions', productId],
    queryFn: () =>
      adminFetch<PaginatedResponse<HardwareRevisionDto>>(
        `/hardware-revisions${productId ? `?productId=${productId}` : ''}`,
      ),
  });
  const artifactsQuery = useQuery({
    queryKey: ['firmware-artifacts'],
    queryFn: () => adminFetch<PaginatedResponse<FirmwareArtifactDto>>('/firmware-artifacts'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      adminFetch<FirmwareReleaseDto>('/firmware-releases', {
        method: 'POST',
        body: JSON.stringify({
          productId,
          version,
          name,
          channel,
          artifactId,
          hardwareRevisionIds: [hardwareRevisionId],
        }),
      }),
    onSuccess: () => {
      setOpen(false);
      setVersion('');
      setName('');
      void queryClient.invalidateQueries({ queryKey: ['firmware-releases'] });
    },
  });

  const transitionMutation = useMutation({
    mutationFn: (vars: { id: string; status: FirmwareReleaseStatus }) =>
      adminFetch<FirmwareReleaseDto>(`/firmware-releases/${vars.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: vars.status }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['firmware-releases'] });
    },
  });

  const checkReadinessMutation = useMutation({
    mutationFn: (id: string) => adminFetch<ReleaseReadinessDto>(`/firmware-releases/${id}/readiness`),
    onSuccess: (res) => setReadinessCheck(res),
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    createMutation.mutate();
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <header className="flex items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Firmware releases</h1>
          <p className="text-sm text-muted-foreground">
            A FirmwareRelease approves firmware; promoting to released requires deep cryptographic verification.
          </p>
        </div>
        <Can capability="firmware-releases:write">
          <Button type="button" onClick={() => setOpen(true)}>
            <PlusIcon data-icon="inline-start" />
            New release
          </Button>
        </Can>
      </header>

      {transitionMutation.isError && (
        <Alert variant="destructive">
          <AlertTitle>Transition blocked</AlertTitle>
          <AlertDescription>
            {transitionMutation.error instanceof ApiError ? transitionMutation.error.message : 'Transition failed.'}
          </AlertDescription>
        </Alert>
      )}

      {readinessCheck && (
        <Alert variant={readinessCheck.ready ? 'default' : 'destructive'}>
          <ShieldCheckIcon />
          <AlertTitle>
            Readiness check: {readinessCheck.ready ? 'Ready for promotion' : 'Blocked'}
          </AlertTitle>
          <AlertDescription>
            {readinessCheck.ready
              ? 'Deep on-disk signature verification and hardware revision checks passed.'
              : `Blocking reasons: ${readinessCheck.reasons.join(', ')}`}
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Releases</CardTitle>
          <CardDescription>{releasesQuery.data?.items.length ?? 0} releases.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Version</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Channel</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(releasesQuery.data?.items ?? []).length === 0 ? (
                <TableEmptyState
                  colSpan={5}
                  title="No firmware releases yet"
                  description="Create a release from an imported artifact to begin testing and promotion."
                />
              ) : (
                (releasesQuery.data?.items ?? []).map((rel) => {
                const nextStates = allowedTransitions(FIRMWARE_RELEASE_TRANSITIONS, rel.status);
                return (
                  <TableRow key={rel.id}>
                    <TableCell className="font-mono text-xs font-medium">{rel.version}</TableCell>
                    <TableCell>{rel.name}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{rel.channel}</Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={rel.status === 'released' ? 'default' : 'secondary'}>{rel.status}</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => checkReadinessMutation.mutate(rel.id)}
                        >
                          Check readiness
                        </Button>
                        <Can capability="firmware-releases:write">
                          {nextStates.map((target) => (
                            <Button
                              key={target}
                              type="button"
                              variant={target === 'retired' ? 'destructive' : 'outline'}
                              size="sm"
                              disabled={transitionMutation.isPending}
                              onClick={() => transitionMutation.mutate({ id: rel.id, status: target })}
                            >
                              → {target}
                            </Button>
                          ))}
                        </Can>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New firmware release</DialogTitle>
            <DialogDescription>Starts in draft status. Identity fields freeze outside draft.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {createMutation.isError && (
              <Alert variant="destructive">
                <AlertTitle>Unable to create release</AlertTitle>
                <AlertDescription>
                  {createMutation.error instanceof ApiError ? createMutation.error.message : 'Creation failed.'}
                </AlertDescription>
              </Alert>
            )}
            <div className="flex flex-col gap-2">
              <Label>Product</Label>
              <Select
                value={productId}
                onValueChange={(val) => {
                  setProductId(val);
                  setHardwareRevisionId('');
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select product" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {(productsQuery.data?.items ?? []).map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.code} — {p.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-2">
              <Label>Hardware revision</Label>
              <Select value={hardwareRevisionId} onValueChange={setHardwareRevisionId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select revision" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {(revisionsQuery.data?.items ?? []).map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {r.code} — {r.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-2">
              <Label>Artifact</Label>
              <Select value={artifactId} onValueChange={setArtifactId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select imported artifact" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {(artifactsQuery.data?.items ?? []).map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.storageKey}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="rel-ver">Version (semver)</Label>
              <Input id="rel-ver" required placeholder="1.0.0" value={version} onChange={(e) => setVersion(e.target.value)} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="rel-name">Name</Label>
              <Input id="rel-name" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="flex flex-col gap-2">
              <Label>Channel</Label>
              <Select value={channel} onValueChange={(val) => setChannel(val as FirmwareChannel)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {FIRMWARE_CHANNELS.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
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
              <Button
                type="submit"
                disabled={!productId || !hardwareRevisionId || !artifactId || createMutation.isPending}
              >
                {createMutation.isPending ? 'Creating…' : 'Create release'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
