import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Boxes, Lock, Plus } from 'lucide-react';
import { CapabilityGate } from '@/components/app/capability-gate';
import { DataTable, type Column } from '@/components/app/data-table';
import { FilterBar, SearchField, SelectField } from '@/components/app/filters';
import { ActiveBadge, LifecycleButton } from '@/components/app/lifecycle';
import { PageHeader } from '@/components/app/page-header';
import { Pagination } from '@/components/app/pagination';
import { ErrorPanel } from '@/components/app/states';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { CreateProductDialog, EditProductDialog } from '@/features/products/product-dialogs';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { ApiError, api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import type { ProductRecord, ProductStatus } from '@/types/api';

const PAGE_SIZE = 25;

/**
 * Products — the device families Aura makes.
 *
 * This is the top of the catalogue: a product is a definition, never an individual unit. Hardware
 * revisions hang off it, and manufacturing profiles hang off those. Nothing on this screen is deleted,
 * because firmware folders, audit entries and (later) device records all point at a product by code, so
 * retiring a family flips its status instead.
 */
export function ProductsPage() {
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<ProductRecord | null>(null);

  const debouncedSearch = useDebouncedValue(search, 300);

  const productsQuery = useQuery({
    queryKey: ['products', { page, search: debouncedSearch, status }],
    queryFn: ({ signal }) =>
      api.products.list({ page, pageSize: PAGE_SIZE, search: debouncedSearch || undefined, status: status as ProductStatus | '' }, signal),
    retry: false,
  });

  const invalidateProducts = () => {
    void queryClient.invalidateQueries({ queryKey: ['products'] });
  };

  const lifecycleMutation = useMutation({
    mutationFn: ({ id, next }: { id: string; next: ProductStatus }) => api.products.update(id, { status: next }),
    onSuccess: invalidateProducts,
  });

  const forbidden = productsQuery.error instanceof ApiError && productsQuery.error.isForbidden;

  const columns: Array<Column<ProductRecord>> = [
    {
      id: 'code',
      header: 'Code',
      cell: product => <span className="font-mono text-sm font-medium">{product.code}</span>,
    },
    {
      id: 'product',
      header: 'Name',
      cell: product => (
        <div className="space-y-0.5">
          <div className="font-medium">{product.name}</div>
          <div className="font-mono text-xs text-muted-foreground">{product.slug}</div>
          {product.description ? <div className="max-w-md text-xs text-muted-foreground">{product.description}</div> : null}
        </div>
      ),
    },
    {
      id: 'matterVendorId',
      header: 'Matter VID',
      cell: product =>
        product.matterVendorId === null ? <span className="text-sm text-muted-foreground">Not set</span> : <span className="font-mono text-sm">{product.matterVendorId}</span>,
    },
    {
      id: 'revisions',
      header: 'Hardware revisions',
      cell: product => (
        <Button asChild variant="ghost" size="sm" className="h-auto px-0 py-0 font-normal underline-offset-4 hover:bg-transparent hover:underline">
          <Link to={`/hardware-revisions?productId=${encodeURIComponent(product.id)}`}>
            {product.hardwareRevisionCount === 1 ? '1 revision' : `${product.hardwareRevisionCount} revisions`}
          </Link>
        </Button>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      cell: product => <ActiveBadge active={product.status === 'active'} />,
    },
    {
      id: 'createdAt',
      header: 'Created',
      cell: product => <span className="text-sm text-muted-foreground">{formatDateTime(product.createdAt)}</span>,
    },
    {
      id: 'updatedAt',
      header: 'Updated',
      cell: product => <span className="text-sm text-muted-foreground">{formatDateTime(product.updatedAt)}</span>,
    },
    {
      id: 'actions',
      header: '',
      className: 'text-right',
      cell: product => (
        <div className="flex justify-end gap-1">
          <CapabilityGate capability="products:write">
            <LifecycleButton
              active={product.status === 'active'}
              isPending={lifecycleMutation.isPending && lifecycleMutation.variables?.id === product.id}
              onToggle={() => lifecycleMutation.mutate({ id: product.id, next: product.status === 'active' ? 'inactive' : 'active' })}
            />
            <Button variant="ghost" size="sm" onClick={() => setEditing(product)}>
              Edit
            </Button>
          </CapabilityGate>
        </div>
      ),
    },
  ];

  if (forbidden) {
    return (
      <div className="space-y-6">
        <PageHeader title="Products" />
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Lock className="h-4 w-4" aria-hidden="true" />
              Catalogue access required
            </CardTitle>
            <CardDescription>Reading the product catalogue requires the products:read capability. Ask an administrator to grant it to your role.</CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Products"
        description="Device families Aura makes. A product defines identity and naming for its hardware revisions — it is never a single unit."
        actions={
          <CapabilityGate capability="products:write">
            <Button onClick={() => setCreating(true)} className="gap-2">
              <Plus className="h-4 w-4" aria-hidden="true" />
              New product
            </Button>
          </CapabilityGate>
        }
      />

      <FilterBar>
        <SearchField
          id="products-search"
          label="Search"
          value={search}
          onChange={value => {
            setSearch(value);
            setPage(1);
          }}
          placeholder="code, name or description"
        />
        <SelectField
          id="products-status"
          label="Status"
          value={status}
          onChange={value => {
            setStatus(value);
            setPage(1);
          }}
          options={[
            { value: '', label: 'Any status' },
            { value: 'active', label: 'Active' },
            { value: 'inactive', label: 'Inactive' },
          ]}
        />
      </FilterBar>

      {lifecycleMutation.isError ? (
        <ErrorPanel error={lifecycleMutation.error} title="Could not change the product status" />
      ) : null}

      {productsQuery.isError ? (
        <ErrorPanel error={productsQuery.error} title="Could not load products" onRetry={() => void productsQuery.refetch()} />
      ) : (
        <DataTable
          columns={columns}
          rows={productsQuery.data?.items}
          rowKey={product => product.id}
          isLoading={productsQuery.isPending}
          emptyMessage="No products match these filters. Create the first product to start the catalogue."
          footer={<Pagination page={productsQuery.data} onChange={setPage} noun="products" />}
        />
      )}

      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Boxes className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Device identifiers will be built from the product code, for example AURS-000001. The code is immutable for that reason.</span>
      </div>

      <CapabilityGate capability="products:write">
        <CreateProductDialog
          open={creating}
          onOpenChange={setCreating}
          onCreated={() => {
            invalidateProducts();
            setCreating(false);
          }}
        />

        <EditProductDialog
          // Remounting on selection keeps the form in step with the chosen product without an effect.
          key={editing?.id ?? 'none'}
          product={editing}
          onOpenChange={open => {
            if (!open) setEditing(null);
          }}
          onUpdated={() => {
            invalidateProducts();
            setEditing(null);
          }}
        />
      </CapabilityGate>
    </div>
  );
}
