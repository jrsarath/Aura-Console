import type { HardwareRevisionDto, PaginatedResponse, ProductDto } from '@aura/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PencilIcon, PlusIcon } from 'lucide-react';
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

export function HardwareRevisionsPage() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [productId, setProductId] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [chip, setChip] = useState('ESP32-C6');

  const [editTarget, setEditTarget] = useState<HardwareRevisionDto | null>(null);
  const [editName, setEditName] = useState('');
  const [editChip, setEditChip] = useState('');
  const [editPartitionScheme, setEditPartitionScheme] = useState('');
  const [editEspIdfVersion, setEditEspIdfVersion] = useState('');
  const [editEspMatterVersion, setEditEspMatterVersion] = useState('');

  const productsQuery = useQuery({
    queryKey: ['products'],
    queryFn: () => adminFetch<PaginatedResponse<ProductDto>>('/products'),
  });

  const revisionsQuery = useQuery({
    queryKey: ['hardware-revisions'],
    queryFn: () => adminFetch<PaginatedResponse<HardwareRevisionDto>>('/hardware-revisions'),
  });

  const productById = new Map((productsQuery.data?.items ?? []).map((p) => [p.id, p]));

  const createMutation = useMutation({
    mutationFn: () =>
      adminFetch<HardwareRevisionDto>('/hardware-revisions', {
        method: 'POST',
        body: JSON.stringify({ productId, code, name, chip: chip.trim() || undefined }),
      }),
    onSuccess: () => {
      setOpen(false);
      setCode('');
      setName('');
      void queryClient.invalidateQueries({ queryKey: ['hardware-revisions'] });
    },
  });

  const toggleMutation = useMutation({
    mutationFn: (vars: { id: string; active: boolean }) =>
      adminFetch<HardwareRevisionDto>(`/hardware-revisions/${vars.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: vars.active }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['hardware-revisions'] });
    },
  });

  const updateMutation = useMutation({
    mutationFn: () => {
      if (!editTarget) {
        throw new Error('No revision selected');
      }
      return adminFetch<HardwareRevisionDto>(`/hardware-revisions/${editTarget.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editName.trim(),
          chip: editChip.trim() || null,
          partitionScheme: editPartitionScheme.trim() || null,
          espIdfVersion: editEspIdfVersion.trim() || null,
          espMatterVersion: editEspMatterVersion.trim() || null,
        }),
      });
    },
    onSuccess: () => {
      setEditTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['hardware-revisions'] });
    },
  });

  const openEditDialog = (rev: HardwareRevisionDto) => {
    setEditTarget(rev);
    setEditName(rev.name);
    setEditChip(rev.chip ?? '');
    setEditPartitionScheme(rev.partitionScheme ?? '');
    setEditEspIdfVersion(rev.espIdfVersion ?? '');
    setEditEspMatterVersion(rev.espMatterVersion ?? '');
    updateMutation.reset();
  };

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
          <h1 className="text-2xl font-semibold tracking-tight">Hardware revisions</h1>
          <p className="text-sm text-muted-foreground">Board revisions bound to a parent product.</p>
        </div>
        <Can capability="hardware-revisions:write">
          <Button type="button" onClick={() => setOpen(true)}>
            <PlusIcon data-icon="inline-start" />
            New revision
          </Button>
        </Can>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Revisions</CardTitle>
          <CardDescription>{revisionsQuery.data?.items.length ?? 0} revisions registered.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Product</TableHead>
                <TableHead>Code</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Chip</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(revisionsQuery.data?.items ?? []).length === 0 ? (
                <TableEmptyState
                  colSpan={6}
                  title="No hardware revisions yet"
                  description="Create a hardware revision under a product to track board variants."
                />
              ) : (
                (revisionsQuery.data?.items ?? []).map((rev) => (
                <TableRow key={rev.id}>
                  <TableCell className="font-mono text-xs">{productById.get(rev.productId)?.code ?? rev.productId}</TableCell>
                  <TableCell className="font-mono text-xs font-medium">{rev.code}</TableCell>
                  <TableCell>{rev.name}</TableCell>
                  <TableCell className="font-mono text-xs">{rev.chip ?? '—'}</TableCell>
                  <TableCell>
                    <Badge variant={rev.active ? 'default' : 'secondary'}>{rev.active ? 'active' : 'inactive'}</Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <Can capability="hardware-revisions:write">
                      <div className="flex justify-end gap-2">
                        <Button type="button" variant="outline" size="sm" onClick={() => openEditDialog(rev)}>
                          <PencilIcon data-icon="inline-start" />
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant={rev.active ? 'destructive' : 'outline'}
                          size="sm"
                          disabled={toggleMutation.isPending}
                          onClick={() => toggleMutation.mutate({ id: rev.id, active: !rev.active })}
                        >
                          {rev.active ? 'Deactivate' : 'Activate'}
                        </Button>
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
            <DialogTitle>New hardware revision</DialogTitle>
            <DialogDescription>Product and revision code are immutable after creation.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {createMutation.isError && (
              <Alert variant="destructive">
                <AlertTitle>Unable to create revision</AlertTitle>
                <AlertDescription>
                  {createMutation.error instanceof ApiError ? createMutation.error.message : 'Creation failed.'}
                </AlertDescription>
              </Alert>
            )}
            <div className="flex flex-col gap-2">
              <Label htmlFor="rev-product">Product</Label>
              <Select value={productId} onValueChange={setProductId}>
                <SelectTrigger id="rev-product">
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
              <Label htmlFor="rev-code">Code</Label>
              <Input id="rev-code" required placeholder="REV-A" value={code} onChange={(e) => setCode(e.target.value)} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="rev-name">Name</Label>
              <Input id="rev-name" required placeholder="Revision A" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="rev-chip">Chip</Label>
              <Input id="rev-chip" value={chip} onChange={(e) => setChip(e.target.value)} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!productId || createMutation.isPending}>
                {createMutation.isPending ? 'Creating…' : 'Create revision'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={editTarget !== null} onOpenChange={(next) => (!next ? setEditTarget(null) : undefined)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit hardware revision {editTarget?.code}</DialogTitle>
            <DialogDescription>Product and revision code are immutable after creation.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEditSubmit} className="flex flex-col gap-4">
            {updateMutation.isError && (
              <Alert variant="destructive">
                <AlertTitle>Unable to update revision</AlertTitle>
                <AlertDescription>
                  {updateMutation.error instanceof ApiError ? updateMutation.error.message : 'Update failed.'}
                </AlertDescription>
              </Alert>
            )}
            <div className="flex flex-col gap-2">
              <Label htmlFor="edit-rev-name">Name</Label>
              <Input
                id="edit-rev-name"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="edit-rev-chip">Chip</Label>
              <Input id="edit-rev-chip" value={editChip} onChange={(e) => setEditChip(e.target.value)} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="edit-rev-partition">Partition scheme (optional)</Label>
              <Input
                id="edit-rev-partition"
                placeholder="8MB dual OTA"
                value={editPartitionScheme}
                onChange={(e) => setEditPartitionScheme(e.target.value)}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor="edit-rev-idf">ESP-IDF version</Label>
                <Input
                  id="edit-rev-idf"
                  placeholder="v5.4"
                  value={editEspIdfVersion}
                  onChange={(e) => setEditEspIdfVersion(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="edit-rev-matter">ESP-Matter version</Label>
                <Input
                  id="edit-rev-matter"
                  placeholder="v1.4"
                  value={editEspMatterVersion}
                  onChange={(e) => setEditEspMatterVersion(e.target.value)}
                />
              </div>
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
