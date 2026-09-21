import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { Lock, Plus } from 'lucide-react';
import { CapabilityGate } from '@/components/app/capability-gate';
import { DataTable, type Column } from '@/components/app/data-table';
import { FilterBar, SearchField, SelectField } from '@/components/app/filters';
import { ActiveBadge, LifecycleButton } from '@/components/app/lifecycle';
import { PageHeader } from '@/components/app/page-header';
import { Pagination } from '@/components/app/pagination';
import { ErrorPanel } from '@/components/app/states';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { CreateHardwareRevisionDialog, EditHardwareRevisionDialog } from '@/features/hardware-revisions/hardware-revision-dialogs';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { ApiError, api, type ActiveFilter } from '@/lib/api';
import { formatBytes, formatDateTime, productOptionLabel } from '@/lib/format';
import type { HardwareRevisionRecord } from '@/types/api';

const PAGE_SIZE = 25;
/** The API caps a page at 100; catalogue selectors read the first page and note the truncation. */
const OPTION_PAGE_SIZE = 100;

/**
 * Hardware revisions — one physical design of a product.
 *
 * The product filter is part of the URL rather than component state, because other screens link here
 * pre-filtered (a product row links to its revisions). Keeping it in the query string means those links
 * work, the view is shareable, and the back button behaves.
 *
 * A revision is never deleted: the firmware tree is addressed as `firmwares/<device>/<revision>/` and
 * manufacturing profiles point at it, so retiring a design flips `active` instead.
 */
export function HardwareRevisionsPage() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  // URL is the single source of truth for the product filter; `page` and the other filters stay local.
  const productId = searchParams.get('productId') ?? '';
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [active, setActive] = useState('');
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<HardwareRevisionRecord | null>(null);

  const debouncedSearch = useDebouncedValue(search, 300);

  const setProductId = (next: string) => {
    const params = new URLSearchParams(searchParams);
    if (next === '') params.delete('productId');
    else params.set('productId', next);
    setSearchParams(params, { replace: true });
    setPage(1);
  };

  const productsQuery = useQuery({
    queryKey: ['products', 'options'],
    queryFn: ({ signal }) => api.products.list({ pageSize: OPTION_PAGE_SIZE }, signal),
    retry: false,
    staleTime: 60_000,
  });

  const revisionsQuery = useQuery({
    queryKey: ['hardware-revisions', { page, search: debouncedSearch, productId, active }],
    queryFn: ({ signal }) =>
      api.hardwareRevisions.list(
        { page, pageSize: PAGE_SIZE, search: debouncedSearch || undefined, productId: productId || undefined, active: active as ActiveFilter },
        signal,
      ),
    retry: false,
  });

  const invalidateRevisions = () => {
    void queryClient.invalidateQueries({ queryKey: ['hardware-revisions'] });
    // The products list carries a revision count, so it is stale after any create.
    void queryClient.invalidateQueries({ queryKey: ['products'] });
  };

  const lifecycleMutation = useMutation({
    mutationFn: ({ id, next }: { id: string; next: boolean }) => api.hardwareRevisions.update(id, { active: next }),
    onSuccess: invalidateRevisions,
  });

  const products = productsQuery.data?.items ?? [];
  const productsTruncated = (productsQuery.data?.total ?? 0) > products.length;
  const productOptions = [{ value: '', label: 'Any product' }, ...products.map(product => ({ value: product.id, label: productOptionLabel(product) }))];

  const forbidden = revisionsQuery.error instanceof ApiError && revisionsQuery.error.isForbidden;

  const columns: Array<Column<HardwareRevisionRecord>> = [
    {
      id: 'product',
      header: 'Product',
      cell: revision => (
        <div className="space-y-0.5">
          <div className="font-mono text-sm">{revision.productCode}</div>
          <div className="text-xs text-muted-foreground">{revision.productName}</div>
        </div>
      ),
    },
    {
      id: 'revision',
      header: 'Revision',
      cell: revision => (
        <div className="space-y-0.5">
          <div className="font-mono text-sm font-medium">{revision.code}</div>
          {revision.name ? <div className="text-xs text-muted-foreground">{revision.name}</div> : null}
        </div>
      ),
    },
    { id: 'chip', header: 'Chip', cell: revision => <span className="font-mono text-sm">{revision.chip}</span> },
    {
      id: 'espIdfVersion',
      header: 'ESP-IDF',
      cell: revision => <span className="font-mono text-sm">{revision.espIdfVersion ?? '—'}</span>,
    },
    {
      id: 'espMatterVersion',
      header: 'ESP-Matter',
      cell: revision => <span className="font-mono text-sm">{revision.espMatterVersion ?? '—'}</span>,
    },
    {
      id: 'flashSize',
      header: 'Flash',
      cell: revision => (
        <div className="space-y-0.5">
          <div className="text-sm">{formatBytes(revision.flashSize)}</div>
          {revision.flashSize !== null ? <div className="font-mono text-xs text-muted-foreground">{revision.flashSize} B</div> : null}
        </div>
      ),
    },
    {
      id: 'partitionScheme',
      header: 'Partition scheme',
      cell: revision => <span className="font-mono text-xs">{revision.partitionScheme ?? '—'}</span>,
    },
    {
      id: 'profiles',
      header: 'Profiles',
      cell: revision => (
        <Button asChild variant="ghost" size="sm" className="h-auto px-0 py-0 font-normal underline-offset-4 hover:bg-transparent hover:underline">
          <Link to={`/manufacturing-profiles?productId=${encodeURIComponent(revision.productId)}&hardwareRevisionId=${encodeURIComponent(revision.id)}`}>
            {revision.manufacturingProfileCount === 1 ? '1 profile' : `${revision.manufacturingProfileCount} profiles`}
          </Link>
        </Button>
      ),
    },
    { id: 'status', header: 'Status', cell: revision => <ActiveBadge active={revision.active} /> },
    {
      id: 'updatedAt',
      header: 'Updated',
      cell: revision => <span className="text-sm text-muted-foreground">{formatDateTime(revision.updatedAt)}</span>,
    },
    {
      id: 'actions',
      header: '',
      className: 'text-right',
      cell: revision => (
        <div className="flex justify-end gap-1">
          <CapabilityGate capability="hardware-revisions:write">
            <LifecycleButton
              active={revision.active}
              isPending={lifecycleMutation.isPending && lifecycleMutation.variables?.id === revision.id}
              onToggle={() => lifecycleMutation.mutate({ id: revision.id, next: !revision.active })}
            />
            <Button variant="ghost" size="sm" onClick={() => setEditing(revision)}>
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
        <PageHeader title="Hardware revisions" />
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Lock className="h-4 w-4" aria-hidden="true" />
              Catalogue access required
            </CardTitle>
            <CardDescription>Reading hardware revisions requires the hardware-revisions:read capability. Ask an administrator to grant it to your role.</CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Hardware revisions"
        description="Physical design revisions of a product. Manufacturing profiles reference a product and revision pair."
        actions={
          <CapabilityGate capability="hardware-revisions:write">
            <Button onClick={() => setCreating(true)} className="gap-2">
              <Plus className="h-4 w-4" aria-hidden="true" />
              New revision
            </Button>
          </CapabilityGate>
        }
      />

      <FilterBar>
        <SelectField id="revisions-product" label="Product" value={productId} onChange={setProductId} options={productOptions} />
        <SelectField
          id="revisions-active"
          label="Status"
          value={active}
          onChange={value => {
            setActive(value);
            setPage(1);
          }}
          options={[
            { value: '', label: 'Any status' },
            { value: 'true', label: 'Active' },
            { value: 'false', label: 'Inactive' },
          ]}
        />
        <SearchField
          id="revisions-search"
          label="Search"
          value={search}
          onChange={value => {
            setSearch(value);
            setPage(1);
          }}
          placeholder="code, name or chip"
        />
      </FilterBar>

      {productsTruncated ? (
        <p className="text-xs text-muted-foreground">Showing the first {OPTION_PAGE_SIZE} products in the filter. Search the product list if the one you need is missing.</p>
      ) : null}

      {lifecycleMutation.isError ? <ErrorPanel error={lifecycleMutation.error} title="Could not change the revision status" /> : null}

      {revisionsQuery.isError ? (
        <ErrorPanel error={revisionsQuery.error} title="Could not load hardware revisions" onRetry={() => void revisionsQuery.refetch()} />
      ) : (
        <DataTable
          columns={columns}
          rows={revisionsQuery.data?.items}
          rowKey={revision => revision.id}
          isLoading={revisionsQuery.isPending}
          emptyMessage="No hardware revisions match these filters."
          footer={<Pagination page={revisionsQuery.data} onChange={setPage} noun="revisions" />}
        />
      )}

      <CapabilityGate capability="hardware-revisions:write">
        <CreateHardwareRevisionDialog
          open={creating}
          onOpenChange={setCreating}
          onCreated={() => {
            invalidateRevisions();
            setCreating(false);
          }}
          products={products}
          defaultProductId={productId}
        />

        <EditHardwareRevisionDialog
          // Remounting per revision keeps the form in step with the selected record.
          key={editing?.id ?? 'none'}
          revision={editing}
          onOpenChange={open => {
            if (!open) setEditing(null);
          }}
          onUpdated={() => {
            invalidateRevisions();
            setEditing(null);
          }}
        />
      </CapabilityGate>
    </div>
  );
}
