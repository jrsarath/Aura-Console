import {
  DEVICE_STATUSES,
  type DeviceDto,
  type DeviceStatus,
  type HardwareRevisionDto,
  type PaginatedResponse,
  type ProductDto,
} from '@aura/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { PlusIcon } from 'lucide-react';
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
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/shared/components/ui/select';
import { TableEmptyState } from '@/shared/components/TableEmptyState';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/components/ui/table';
import { Can } from '@/modules/auth';
import { adminFetch, ApiError } from '@/infrastructure/api/adminApi';

export function DevicesPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const [open, setOpen] = useState(false);
  const [productId, setProductId] = useState('');
  const [hardwareRevisionId, setHardwareRevisionId] = useState('');
  const [serialNumber, setSerialNumber] = useState('');

  const params = new URLSearchParams();
  if (search.trim()) params.set('q', search.trim());
  if (statusFilter !== 'all') params.set('status', statusFilter);
  const qs = params.toString();

  const devicesQuery = useQuery({
    queryKey: ['devices', search, statusFilter],
    queryFn: () => adminFetch<PaginatedResponse<DeviceDto>>(`/devices${qs ? `?${qs}` : ''}`),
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

  const createMutation = useMutation({
    mutationFn: () =>
      adminFetch<DeviceDto>('/devices', {
        method: 'POST',
        body: JSON.stringify({
          productId,
          hardwareRevisionId,
          serialNumber: serialNumber.trim() || undefined,
        }),
      }),
    onSuccess: () => {
      setOpen(false);
      setSerialNumber('');
      void queryClient.invalidateQueries({ queryKey: ['devices'] });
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
          <h1 className="text-2xl font-semibold tracking-tight">Devices</h1>
          <p className="text-sm text-muted-foreground">
            Physical units with server-minted public IDs and write-once hardware identities.
          </p>
        </div>
        <Can capability="devices:write">
          <Button type="button" onClick={() => setOpen(true)}>
            <PlusIcon data-icon="inline-start" />
            Register device
          </Button>
        </Can>
      </header>

      <div className="flex flex-wrap gap-3">
        <Input
          className="max-w-xs"
          placeholder="Search public ID, serial, MAC, eFuse…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value="all">All statuses</SelectItem>
              {DEVICE_STATUSES.map((st: DeviceStatus) => (
                <SelectItem key={st} value={st}>
                  {st}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Units</CardTitle>
          <CardDescription>{devicesQuery.data?.items.length ?? 0} devices matched.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Public ID</TableHead>
                <TableHead>Serial</TableHead>
                <TableHead>Hardware Identity</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Provisioning</TableHead>
                <TableHead>Commissioning</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(devicesQuery.data?.items ?? []).length === 0 ? (
                <TableEmptyState
                  colSpan={6}
                  title="No devices found"
                  description="Register a unit or adjust your active filters to see devices."
                />
              ) : (
                (devicesQuery.data?.items ?? []).map((device) => (
                <TableRow key={device.id}>
                  <TableCell>
                    <Link
                      to="/devices/$deviceRef"
                      params={{ deviceRef: device.publicDeviceId }}
                      className="font-mono text-xs font-medium underline-offset-4 hover:underline"
                    >
                      {device.publicDeviceId}
                    </Link>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{device.serialNumber ?? '—'}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {device.hardwareIdentity.macAddress && (
                        <IdentifierChip kind="mac" value={device.hardwareIdentity.macAddress} />
                      )}
                      {device.hardwareIdentity.efuseId && (
                        <IdentifierChip kind="efuse" value={device.hardwareIdentity.efuseId} />
                      )}
                      {!device.hardwareIdentity.macAddress && !device.hardwareIdentity.efuseId && (
                        <span className="text-xs text-muted-foreground">Unbound</span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant={device.status === 'retired' ? 'destructive' : 'secondary'}>{device.status}</Badge>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{device.provisioningStatus}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{device.commissioningStatus}</TableCell>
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
            <DialogTitle>Register physical device</DialogTitle>
            <DialogDescription>Mints a monotonic 6-digit publicDeviceId for the selected product.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {createMutation.isError && (
              <Alert variant="destructive">
                <AlertTitle>Unable to register device</AlertTitle>
                <AlertDescription>
                  {createMutation.error instanceof ApiError ? createMutation.error.message : 'Registration failed.'}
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
                  <SelectValue placeholder="Select active product" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {(productsQuery.data?.items ?? [])
                      .filter((p) => p.status === 'active')
                      .map((p) => (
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
              <Label htmlFor="dev-serial">Serial number (optional)</Label>
              <Input
                id="dev-serial"
                placeholder="SN-000001"
                value={serialNumber}
                onChange={(e) => setSerialNumber(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!productId || !hardwareRevisionId || createMutation.isPending}>
                {createMutation.isPending ? 'Registering…' : 'Register'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
