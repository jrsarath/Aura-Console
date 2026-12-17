import {
  CREDENTIAL_PROFILES,
  type CredentialProfile,
  type HardwareRevisionDto,
  type ManufacturingProfileDto,
  type PaginatedResponse,
  type ProductDto,
} from '@aura/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PlusIcon } from 'lucide-react';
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

export function ManufacturingProfilesPage() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [productId, setProductId] = useState('');
  const [hardwareRevisionId, setHardwareRevisionId] = useState('');
  const [name, setName] = useState('');
  const [provisioningProvider, setProvisioningProvider] = useState('esp-matter');
  const [credentialProfile, setCredentialProfile] = useState<CredentialProfile>('development');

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
  const profilesQuery = useQuery({
    queryKey: ['manufacturing-profiles'],
    queryFn: () => adminFetch<PaginatedResponse<ManufacturingProfileDto>>('/manufacturing-profiles'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      adminFetch<ManufacturingProfileDto>('/manufacturing-profiles', {
        method: 'POST',
        body: JSON.stringify({
          productId,
          hardwareRevisionId,
          name,
          provisioningProvider: provisioningProvider.trim() || undefined,
          espMatter: { credentialProfile },
        }),
      }),
    onSuccess: () => {
      setOpen(false);
      setName('');
      void queryClient.invalidateQueries({ queryKey: ['manufacturing-profiles'] });
    },
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    createMutation.mutate();
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <header className="flex items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Manufacturing profiles</h1>
          <p className="text-sm text-muted-foreground">
            Non-secret bench provisioning configurations. Secret material is never stored on the control plane.
          </p>
        </div>
        <Can capability="manufacturing-profiles:write">
          <Button type="button" onClick={() => setOpen(true)}>
            <PlusIcon data-icon="inline-start" />
            New profile
          </Button>
        </Can>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Profiles</CardTitle>
          <CardDescription>{profilesQuery.data?.items.length ?? 0} profiles configured.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Provider</TableHead>
                <TableHead>Credential profile</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(profilesQuery.data?.items ?? []).length === 0 ? (
                <TableEmptyState
                  colSpan={4}
                  title="No manufacturing profiles yet"
                  description="Define a profile linking product, hardware revision, and provisioning settings."
                />
              ) : (
                (profilesQuery.data?.items ?? []).map((profile) => (
                <TableRow key={profile.id}>
                  <TableCell className="font-medium">{profile.name}</TableCell>
                  <TableCell className="font-mono text-xs">{profile.provisioningProvider ?? '—'}</TableCell>
                  <TableCell>
                    <Badge variant="outline">{profile.espMatter?.credentialProfile ?? 'none'}</Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant={profile.active ? 'default' : 'secondary'}>
                      {profile.active ? 'active' : 'inactive'}
                    </Badge>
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
            <DialogTitle>New manufacturing profile</DialogTitle>
            <DialogDescription>Hardware revision must belong to the selected product.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {createMutation.isError && (
              <Alert variant="destructive">
                <AlertTitle>Unable to create profile</AlertTitle>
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
              <Label htmlFor="prof-name">Profile name</Label>
              <Input id="prof-name" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="prof-provider">Provisioning provider</Label>
              <Input
                id="prof-provider"
                value={provisioningProvider}
                onChange={(e) => setProvisioningProvider(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label>ESP-Matter credential profile</Label>
              <Select
                value={credentialProfile}
                onValueChange={(val) => setCredentialProfile(val as CredentialProfile)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {CREDENTIAL_PROFILES.map((cp) => (
                      <SelectItem key={cp} value={cp}>
                        {cp}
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
                {createMutation.isPending ? 'Creating…' : 'Create profile'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
