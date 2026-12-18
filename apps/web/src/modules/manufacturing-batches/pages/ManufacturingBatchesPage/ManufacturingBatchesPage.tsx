import {
  allowedTransitions,
  BATCH_TRANSITIONS,
  type BatchStatus,
  type BulkImportDevicesResult,
  type HardwareRevisionDto,
  type ManufacturingBatchDto,
  type PaginatedResponse,
  type ProductDto,
} from '@aura/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PencilIcon, PlusIcon, UploadIcon } from 'lucide-react';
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

export function ManufacturingBatchesPage() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [productId, setProductId] = useState('');
  const [hardwareRevisionId, setHardwareRevisionId] = useState('');

  const [importBatch, setImportBatch] = useState<ManufacturingBatchDto | null>(null);
  const [serialLines, setSerialLines] = useState('');
  const [dryRunResult, setDryRunResult] = useState<BulkImportDevicesResult | null>(null);

  const [editTarget, setEditTarget] = useState<ManufacturingBatchDto | null>(null);
  const [editName, setEditName] = useState('');
  const [editNotes, setEditNotes] = useState('');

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
  const batchesQuery = useQuery({
    queryKey: ['manufacturing-batches'],
    queryFn: () => adminFetch<PaginatedResponse<ManufacturingBatchDto>>('/manufacturing-batches'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      adminFetch<ManufacturingBatchDto>('/manufacturing-batches', {
        method: 'POST',
        body: JSON.stringify({ code, name, productId, hardwareRevisionId }),
      }),
    onSuccess: () => {
      setOpen(false);
      setCode('');
      setName('');
      void queryClient.invalidateQueries({ queryKey: ['manufacturing-batches'] });
    },
  });

  const transitionMutation = useMutation({
    mutationFn: (vars: { id: string; status: BatchStatus }) =>
      adminFetch<ManufacturingBatchDto>(`/manufacturing-batches/${vars.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: vars.status }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['manufacturing-batches'] });
    },
  });

  const updateMutation = useMutation({
    mutationFn: () => {
      if (!editTarget) {
        throw new Error('No batch selected');
      }
      return adminFetch<ManufacturingBatchDto>(`/manufacturing-batches/${editTarget.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editName.trim(),
          notes: editNotes.trim() || null,
        }),
      });
    },
    onSuccess: () => {
      setEditTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['manufacturing-batches'] });
    },
  });

  const openEditDialog = (batch: ManufacturingBatchDto) => {
    setEditTarget(batch);
    setEditName(batch.name);
    setEditNotes(batch.notes ?? '');
    updateMutation.reset();
  };

  const bulkImportMutation = useMutation({
    mutationFn: (vars: { batchId: string; dryRun: boolean; serials: (string | null)[] }) =>
      adminFetch<BulkImportDevicesResult>(
        `/manufacturing-batches/${vars.batchId}/devices/import${vars.dryRun ? '?dryRun=true' : ''}`,
        {
          method: 'POST',
          body: JSON.stringify({
            devices: vars.serials.map((serialNumber) => (serialNumber ? { serialNumber } : {})),
          }),
        },
      ),
    onSuccess: (res) => {
      if (res.dryRun) {
        setDryRunResult(res);
      } else {
        setImportBatch(null);
        setSerialLines('');
        setDryRunResult(null);
        void queryClient.invalidateQueries({ queryKey: ['manufacturing-batches'] });
        void queryClient.invalidateQueries({ queryKey: ['devices'] });
      }
    },
  });

  const parseSerialLines = (): (string | null)[] =>
    serialLines
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    createMutation.mutate();
  };

  const handleEditSubmit = (event: FormEvent) => {
    event.preventDefault();
    updateMutation.mutate();
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <header className="flex items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Manufacturing batches</h1>
          <p className="text-sm text-muted-foreground">
            Traceability groupings with live derived device counts (no inventory quantities).
          </p>
        </div>
        <Can capability="manufacturing-batches:write">
          <Button type="button" onClick={() => setOpen(true)}>
            <PlusIcon data-icon="inline-start" />
            New batch
          </Button>
        </Can>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Batches</CardTitle>
          <CardDescription>{batchesQuery.data?.items.length ?? 0} batches.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Code</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Devices</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(batchesQuery.data?.items ?? []).length === 0 ? (
                <TableEmptyState
                  colSpan={5}
                  title="No manufacturing batches yet"
                  description="Create a batch to group and bulk-import production units."
                />
              ) : (
                (batchesQuery.data?.items ?? []).map((batch) => {
                const nextStates = allowedTransitions(BATCH_TRANSITIONS, batch.status);
                return (
                  <TableRow key={batch.id}>
                    <TableCell className="font-mono text-xs font-medium">{batch.code}</TableCell>
                    <TableCell>{batch.name}</TableCell>
                    <TableCell>
                      <Badge variant={batch.status === 'active' ? 'default' : 'secondary'}>{batch.status}</Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{batch.deviceCount}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        {(batch.status === 'draft' || batch.status === 'active') && (
                          <Can capability="devices:write">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setImportBatch(batch);
                                setDryRunResult(null);
                              }}
                            >
                              <UploadIcon data-icon="inline-start" />
                              Bulk import
                            </Button>
                          </Can>
                        )}
                        <Can capability="manufacturing-batches:write">
                          <Button type="button" variant="outline" size="sm" onClick={() => openEditDialog(batch)}>
                            <PencilIcon data-icon="inline-start" />
                            Edit
                          </Button>
                          {nextStates.map((target) => (
                            <Button
                              key={target}
                              type="button"
                              variant={target === 'cancelled' ? 'destructive' : 'outline'}
                              size="sm"
                              disabled={transitionMutation.isPending}
                              onClick={() => transitionMutation.mutate({ id: batch.id, status: target })}
                            >
                              Mark {target}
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
            <DialogTitle>New manufacturing batch</DialogTitle>
            <DialogDescription>Batch starts in draft status.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {createMutation.isError && (
              <Alert variant="destructive">
                <AlertTitle>Unable to create batch</AlertTitle>
                <AlertDescription>
                  {createMutation.error instanceof ApiError ? createMutation.error.message : 'Creation failed.'}
                </AlertDescription>
              </Alert>
            )}
            <div className="flex flex-col gap-2">
              <Label htmlFor="batch-code">Batch code</Label>
              <Input id="batch-code" required placeholder="B-2026-01" value={code} onChange={(e) => setCode(e.target.value)} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="batch-name">Name</Label>
              <Input id="batch-name" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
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
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!productId || !hardwareRevisionId || createMutation.isPending}>
                {createMutation.isPending ? 'Creating…' : 'Create batch'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={importBatch !== null} onOpenChange={(next) => (!next ? setImportBatch(null) : undefined)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Bulk import devices into {importBatch?.code}</DialogTitle>
            <DialogDescription>
              Paste one serial number per line (up to 1,000). Preview first before committing.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            {bulkImportMutation.isError && (
              <Alert variant="destructive">
                <AlertTitle>Import failed</AlertTitle>
                <AlertDescription>
                  {bulkImportMutation.error instanceof ApiError ? bulkImportMutation.error.message : 'Import failed.'}
                </AlertDescription>
              </Alert>
            )}
            <textarea
              className="min-h-32 w-full rounded-md border bg-background p-3 font-mono text-xs"
              placeholder={'SN-0001\nSN-0002\nSN-0003'}
              value={serialLines}
              onChange={(e) => {
                setSerialLines(e.target.value);
                setDryRunResult(null);
              }}
            />
            {dryRunResult && (
              <Alert>
                <AlertTitle>Dry-run preview ({dryRunResult.count} units)</AlertTitle>
                <AlertDescription>
                  Will mint {dryRunResult.devices[0]?.publicDeviceId} through{' '}
                  {dryRunResult.devices[dryRunResult.devices.length - 1]?.publicDeviceId}.
                </AlertDescription>
              </Alert>
            )}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={parseSerialLines().length === 0 || bulkImportMutation.isPending}
              onClick={() =>
                importBatch &&
                bulkImportMutation.mutate({
                  batchId: importBatch.id,
                  dryRun: true,
                  serials: parseSerialLines(),
                })
              }
            >
              Dry-run preview
            </Button>
            <Button
              type="button"
              disabled={parseSerialLines().length === 0 || bulkImportMutation.isPending}
              onClick={() =>
                importBatch &&
                bulkImportMutation.mutate({
                  batchId: importBatch.id,
                  dryRun: false,
                  serials: parseSerialLines(),
                })
              }
            >
              Commit import
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={editTarget !== null} onOpenChange={(next) => (!next ? setEditTarget(null) : undefined)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit batch {editTarget?.code}</DialogTitle>
            <DialogDescription>Batch code, product, and hardware revision are immutable.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEditSubmit} className="flex flex-col gap-4">
            {updateMutation.isError && (
              <Alert variant="destructive">
                <AlertTitle>Unable to update batch</AlertTitle>
                <AlertDescription>
                  {updateMutation.error instanceof ApiError ? updateMutation.error.message : 'Update failed.'}
                </AlertDescription>
              </Alert>
            )}
            <div className="flex flex-col gap-2">
              <Label htmlFor="edit-batch-name">Name</Label>
              <Input
                id="edit-batch-name"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="edit-batch-notes">Notes</Label>
              <Input
                id="edit-batch-notes"
                placeholder="Optional manufacturing notes"
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditTarget(null)}>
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
