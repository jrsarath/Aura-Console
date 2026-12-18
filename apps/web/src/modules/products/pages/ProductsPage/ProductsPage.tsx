import type { PaginatedResponse, ProductDto, ProductStatus } from '@aura/contracts';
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
import { TableEmptyState } from '@/shared/components/TableEmptyState';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/components/ui/table';
import { Can } from '@/modules/auth';
import { adminFetch, ApiError } from '@/infrastructure/api/adminApi';

export function ProductsPage() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [matterVendorId, setMatterVendorId] = useState('');

  const [editTarget, setEditTarget] = useState<ProductDto | null>(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editMatterVendorId, setEditMatterVendorId] = useState('');

  const productsQuery = useQuery({
    queryKey: ['products'],
    queryFn: () => adminFetch<PaginatedResponse<ProductDto>>('/products'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      adminFetch<ProductDto>('/products', {
        method: 'POST',
        body: JSON.stringify({
          code,
          name,
          description: description.trim() || undefined,
          matterVendorId: matterVendorId.trim() ? Number.parseInt(matterVendorId, 10) : undefined,
        }),
      }),
    onSuccess: () => {
      setOpen(false);
      setCode('');
      setName('');
      setDescription('');
      setMatterVendorId('');
      void queryClient.invalidateQueries({ queryKey: ['products'] });
    },
  });

  const statusMutation = useMutation({
    mutationFn: (vars: { id: string; status: ProductStatus }) =>
      adminFetch<ProductDto>(`/products/${vars.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: vars.status }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['products'] });
    },
  });

  const updateMutation = useMutation({
    mutationFn: () => {
      if (!editTarget) {
        throw new Error('No product selected');
      }
      return adminFetch<ProductDto>(`/products/${editTarget.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editName.trim(),
          description: editDescription.trim() || null,
          matterVendorId: editMatterVendorId.trim() ? Number.parseInt(editMatterVendorId, 10) : null,
        }),
      });
    },
    onSuccess: () => {
      setEditTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['products'] });
    },
  });

  const openEditDialog = (product: ProductDto) => {
    setEditTarget(product);
    setEditName(product.name);
    setEditDescription(product.description ?? '');
    setEditMatterVendorId(product.matterVendorId !== null ? String(product.matterVendorId) : '');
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
          <h1 className="text-2xl font-semibold tracking-tight">Products</h1>
          <p className="text-sm text-muted-foreground">
            Product codes and slugs are immutable after creation; deactivate instead of deleting to preserve device and
            firmware history.
          </p>
        </div>
        <Can capability="products:write">
          <Button type="button" onClick={() => setOpen(true)}>
            <PlusIcon data-icon="inline-start" />
            New product
          </Button>
        </Can>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Catalogue</CardTitle>
          <CardDescription>{productsQuery.data?.items.length ?? 0} products registered.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Code</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Slug</TableHead>
                <TableHead>Matter VID</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(productsQuery.data?.items ?? []).length === 0 ? (
                <TableEmptyState
                  colSpan={6}
                  title="No products yet"
                  description="Create a product line to define hardware revisions and devices."
                />
              ) : (
                (productsQuery.data?.items ?? []).map((product) => (
                <TableRow key={product.id}>
                  <TableCell className="font-mono text-xs font-medium">{product.code}</TableCell>
                  <TableCell>{product.name}</TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">{product.slug}</TableCell>
                  <TableCell className="font-mono text-xs">
                    {product.matterVendorId !== null
                      ? `0x${product.matterVendorId.toString(16).toUpperCase().padStart(4, '0')}`
                      : '—'}
                  </TableCell>
                  <TableCell>
                    <Badge variant={product.status === 'active' ? 'default' : 'secondary'}>{product.status}</Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <Can capability="products:write">
                      <div className="flex justify-end gap-2">
                        <Button type="button" variant="outline" size="sm" onClick={() => openEditDialog(product)}>
                          <PencilIcon data-icon="inline-start" />
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant={product.status === 'active' ? 'destructive' : 'outline'}
                          size="sm"
                          disabled={statusMutation.isPending}
                          onClick={() =>
                            statusMutation.mutate({
                              id: product.id,
                              status: product.status === 'active' ? 'inactive' : 'active',
                            })
                          }
                        >
                          {product.status === 'active' ? 'Deactivate' : 'Activate'}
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
            <DialogTitle>New product</DialogTitle>
            <DialogDescription>Code must be 2–8 alphanumeric characters starting with a letter.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {createMutation.isError && (
              <Alert variant="destructive">
                <AlertTitle>Unable to create product</AlertTitle>
                <AlertDescription>
                  {createMutation.error instanceof ApiError ? createMutation.error.message : 'Creation failed.'}
                </AlertDescription>
              </Alert>
            )}
            <div className="flex flex-col gap-2">
              <Label htmlFor="prod-code">Code</Label>
              <Input
                id="prod-code"
                required
                placeholder="AURS"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="prod-name">Name</Label>
              <Input
                id="prod-name"
                required
                placeholder="Aura Smart Switch"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="prod-vid">Matter Vendor ID (decimal, optional)</Label>
              <Input
                id="prod-vid"
                type="number"
                min={1}
                max={65535}
                placeholder="65521"
                value={matterVendorId}
                onChange={(e) => setMatterVendorId(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="prod-desc">Description</Label>
              <Input id="prod-desc" value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending ? 'Creating…' : 'Create product'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={editTarget !== null} onOpenChange={(next) => (!next ? setEditTarget(null) : undefined)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit product {editTarget?.code}</DialogTitle>
            <DialogDescription>
              Code ({editTarget?.code}) and slug ({editTarget?.slug}) are immutable.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEditSubmit} className="flex flex-col gap-4">
            {updateMutation.isError && (
              <Alert variant="destructive">
                <AlertTitle>Unable to update product</AlertTitle>
                <AlertDescription>
                  {updateMutation.error instanceof ApiError ? updateMutation.error.message : 'Update failed.'}
                </AlertDescription>
              </Alert>
            )}
            <div className="flex flex-col gap-2">
              <Label htmlFor="edit-prod-name">Name</Label>
              <Input
                id="edit-prod-name"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="edit-prod-vid">Matter Vendor ID (decimal, optional)</Label>
              <Input
                id="edit-prod-vid"
                type="number"
                min={1}
                max={65535}
                placeholder="65521"
                value={editMatterVendorId}
                onChange={(e) => setEditMatterVendorId(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="edit-prod-desc">Description</Label>
              <Input
                id="edit-prod-desc"
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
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
