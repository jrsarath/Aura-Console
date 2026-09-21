import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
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
import { CreateManufacturingProfileDialog, EditManufacturingProfileDialog } from '@/features/manufacturing-profiles/manufacturing-profile-dialogs';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { ApiError, api, type ActiveFilter } from '@/lib/api';
import { formatDateTime, productOptionLabel } from '@/lib/format';
import type { ManufacturingProfileRecord } from '@/types/api';

const PAGE_SIZE = 25;
const OPTION_PAGE_SIZE = 100;

/**
 * Manufacturing profiles — how a product and hardware revision pair is manufactured.
 *
 * Both filters live in the URL because this screen is linked to pre-filtered from the revisions table; the
 * revision filter is deliberately scoped to the selected product, since a revision belongs to exactly one
 * product and offering the full list would invite an impossible combination.
 *
 * These records describe configuration, not devices, and hold no credential material: the commissioning
 * fields record only how a future provisioning run should *produce* a discriminator or passcode.
 */
export function ManufacturingProfilesPage() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const productId = searchParams.get('productId') ?? '';
  const hardwareRevisionId = searchParams.get('hardwareRevisionId') ?? '';
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [active, setActive] = useState('');
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<ManufacturingProfileRecord | null>(null);

  const debouncedSearch = useDebouncedValue(search, 300);

  const updateParams = (changes: Record<string, string>) => {
    const params = new URLSearchParams(searchParams);
    Object.entries(changes).forEach(([key, value]) => {
      if (value === '') params.delete(key);
      else params.set(key, value);
    });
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
    queryKey: ['hardware-revisions', 'options', productId],
    queryFn: ({ signal }) => api.hardwareRevisions.list({ productId, pageSize: OPTION_PAGE_SIZE }, signal),
    enabled: productId !== '',
    retry: false,
    staleTime: 60_000,
  });

  const profilesQuery = useQuery({
    queryKey: ['manufacturing-profiles', { page, search: debouncedSearch, productId, hardwareRevisionId, active }],
    queryFn: ({ signal }) =>
      api.manufacturingProfiles.list(
        {
          page,
          pageSize: PAGE_SIZE,
          search: debouncedSearch || undefined,
          productId: productId || undefined,
          hardwareRevisionId: hardwareRevisionId || undefined,
          active: active as ActiveFilter,
        },
        signal,
      ),
    retry: false,
  });

  const invalidateProfiles = () => {
    void queryClient.invalidateQueries({ queryKey: ['manufacturing-profiles'] });
    // A revision row shows its profile count, so that list is stale after any create.
    void queryClient.invalidateQueries({ queryKey: ['hardware-revisions'] });
  };

  const lifecycleMutation = useMutation({
    mutationFn: ({ id, next }: { id: string; next: boolean }) => api.manufacturingProfiles.update(id, { active: next }),
    onSuccess: invalidateProfiles,
  });

  const products = productsQuery.data?.items ?? [];
  const revisions = revisionsQuery.data?.items ?? [];

  const productOptions = [{ value: '', label: 'Any product' }, ...products.map(product => ({ value: product.id, label: productOptionLabel(product) }))];
  const revisionOptions = [
    { value: '', label: productId === '' ? 'Any revision' : 'Any revision of this product' },
    ...revisions.map(revision => ({ value: revision.id, label: revision.code })),
  ];

  const forbidden = profilesQuery.error instanceof ApiError && profilesQuery.error.isForbidden;

  const columns: Array<Column<ManufacturingProfileRecord>> = [
    {
      id: 'profile',
      header: 'Profile',
      cell: profile => (
        <div className="space-y-0.5">
          <div className="font-medium">{profile.name}</div>
          {profile.description ? <div className="max-w-md text-xs text-muted-foreground">{profile.description}</div> : null}
        </div>
      ),
    },
    {
      id: 'product',
      header: 'Product',
      cell: profile => (
        <div className="space-y-0.5">
          <div className="font-mono text-sm">{profile.productCode}</div>
          <div className="text-xs text-muted-foreground">{profile.productName}</div>
        </div>
      ),
    },
    { id: 'revision', header: 'Hardware revision', cell: profile => <span className="font-mono text-sm">{profile.hardwareRevisionCode}</span> },
    {
      id: 'provider',
      header: 'Provisioning provider',
      cell: profile => <span className="font-mono text-sm">{profile.provisioningProvider}</span>,
    },
    {
      id: 'matter',
      header: 'Matter',
      cell: profile => (
        <div className="space-y-0.5 font-mono text-xs">
          <div>VID {profile.matter.vendorId ?? '—'}</div>
          <div>PID {profile.matter.productId ?? '—'}</div>
          <div>Type {profile.matter.deviceType ?? '—'}</div>
        </div>
      ),
    },
    {
      id: 'tooling',
      header: 'Toolchain',
      cell: profile => (
        <div className="space-y-0.5 text-xs">
          <div>IDF {profile.tooling.espIdfVersion ?? '—'}</div>
          <div>Matter {profile.tooling.espMatterVersion ?? '—'}</div>
        </div>
      ),
    },
    { id: 'status', header: 'Status', cell: profile => <ActiveBadge active={profile.active} /> },
    {
      id: 'updatedAt',
      header: 'Updated',
      cell: profile => <span className="text-sm text-muted-foreground">{formatDateTime(profile.updatedAt)}</span>,
    },
    {
      id: 'actions',
      header: '',
      className: 'text-right',
      cell: profile => (
        <div className="flex justify-end gap-1">
          <CapabilityGate capability="manufacturing-profiles:write">
            <LifecycleButton
              active={profile.active}
              isPending={lifecycleMutation.isPending && lifecycleMutation.variables?.id === profile.id}
              onToggle={() => lifecycleMutation.mutate({ id: profile.id, next: !profile.active })}
            />
            <Button variant="ghost" size="sm" onClick={() => setEditing(profile)}>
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
        <PageHeader title="Manufacturing profiles" />
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Lock className="h-4 w-4" aria-hidden="true" />
              Catalogue access required
            </CardTitle>
            <CardDescription>
              Reading manufacturing profiles requires the manufacturing-profiles:read capability. Ask an administrator to grant it to your role.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Manufacturing profiles"
        description="How a product and hardware revision pair is manufactured. Configuration only — no individual device, and no credentials."
        actions={
          <CapabilityGate capability="manufacturing-profiles:write">
            <Button onClick={() => setCreating(true)} className="gap-2">
              <Plus className="h-4 w-4" aria-hidden="true" />
              New profile
            </Button>
          </CapabilityGate>
        }
      />

      <FilterBar>
        <SelectField
          id="profiles-product"
          label="Product"
          value={productId}
          // A revision belongs to a product, so changing the product drops a revision filter that no
          // longer describes a possible pair.
          onChange={value => updateParams({ productId: value, hardwareRevisionId: '' })}
          options={productOptions}
        />
        <SelectField
          id="profiles-revision"
          label="Hardware revision"
          value={hardwareRevisionId}
          onChange={value => updateParams({ hardwareRevisionId: value })}
          options={revisionOptions}
        />
        <SelectField
          id="profiles-active"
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
          id="profiles-search"
          label="Search"
          value={search}
          onChange={value => {
            setSearch(value);
            setPage(1);
          }}
          placeholder="name, provider or description"
        />
      </FilterBar>

      {lifecycleMutation.isError ? <ErrorPanel error={lifecycleMutation.error} title="Could not change the profile status" /> : null}

      {profilesQuery.isError ? (
        <ErrorPanel error={profilesQuery.error} title="Could not load manufacturing profiles" onRetry={() => void profilesQuery.refetch()} />
      ) : (
        <DataTable
          columns={columns}
          rows={profilesQuery.data?.items}
          rowKey={profile => profile.id}
          isLoading={profilesQuery.isPending}
          emptyMessage="No manufacturing profiles match these filters."
          footer={<Pagination page={profilesQuery.data} onChange={setPage} noun="profiles" />}
        />
      )}

      <CapabilityGate capability="manufacturing-profiles:write">
        <CreateManufacturingProfileDialog
          open={creating}
          onOpenChange={setCreating}
          onCreated={() => {
            invalidateProfiles();
            setCreating(false);
          }}
          products={products}
          defaultProductId={productId}
          defaultHardwareRevisionId={hardwareRevisionId}
        />

        <EditManufacturingProfileDialog
          // Remounting per profile keeps the form in step with the selected record.
          key={editing?.id ?? 'none'}
          profile={editing}
          onOpenChange={open => {
            if (!open) setEditing(null);
          }}
          onUpdated={() => {
            invalidateProfiles();
            setEditing(null);
          }}
        />
      </CapabilityGate>
    </div>
  );
}
