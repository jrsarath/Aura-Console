import {
  CREDENTIAL_PROFILES,
  type CommissioningSessionDto,
  type CredentialProfile,
  type DeviceDto,
  type MatterControllerInfoDto,
  type MatterIdentityDto,
  type MatterProviderInfoDto,
  type PaginatedResponse,
} from '@aura/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2Icon, KeyIcon, PencilIcon, PlusIcon, ShieldAlertIcon, ShieldOffIcon } from 'lucide-react';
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

export function MatterIdentitiesPage() {
  const queryClient = useQueryClient();
  const [registerOpen, setRegisterOpen] = useState(false);
  const [deviceId, setDeviceId] = useState('');
  const [issueTargetId, setIssueTargetId] = useState<string | null>(null);
  const [issueProvider, setIssueProvider] = useState<CredentialProfile>('mock');

  const [editTarget, setEditTarget] = useState<MatterIdentityDto | null>(null);
  const [editVendorId, setEditVendorId] = useState('');
  const [editProductId, setEditProductId] = useState('');
  const [editDeviceType, setEditDeviceType] = useState('');

  const identitiesQuery = useQuery({
    queryKey: ['matter-identities'],
    queryFn: () => adminFetch<PaginatedResponse<MatterIdentityDto>>('/matter-identities'),
  });

  const providersQuery = useQuery({
    queryKey: ['matter-identity-providers'],
    queryFn: () => adminFetch<{ items: MatterProviderInfoDto[] }>('/matter-identities/providers'),
  });

  const controllersQuery = useQuery({
    queryKey: ['matter-controllers'],
    queryFn: () => adminFetch<{ items: MatterControllerInfoDto[] }>('/matter-controllers'),
  });

  const sessionsQuery = useQuery({
    queryKey: ['commissioning-sessions'],
    queryFn: () => adminFetch<{ items: CommissioningSessionDto[] }>('/commissioning-sessions'),
  });

  const devicesQuery = useQuery({
    queryKey: ['devices'],
    queryFn: () => adminFetch<PaginatedResponse<DeviceDto>>('/devices'),
  });

  const registerMutation = useMutation({
    mutationFn: () =>
      adminFetch<MatterIdentityDto>('/matter-identities', {
        method: 'POST',
        body: JSON.stringify({ deviceId }),
      }),
    onSuccess: () => {
      setRegisterOpen(false);
      setDeviceId('');
      void queryClient.invalidateQueries({ queryKey: ['matter-identities'] });
    },
  });

  const issueMutation = useMutation({
    mutationFn: (vars: { id: string; provider: CredentialProfile }) =>
      adminFetch<MatterIdentityDto>(`/matter-identities/${vars.id}/issue`, {
        method: 'POST',
        body: JSON.stringify({ provider: vars.provider }),
      }),
    onSuccess: () => {
      setIssueTargetId(null);
      void queryClient.invalidateQueries({ queryKey: ['matter-identities'] });
    },
  });

  const verifyMutation = useMutation({
    mutationFn: (id: string) =>
      adminFetch<MatterIdentityDto>(`/matter-identities/${id}/verify`, {
        method: 'POST',
        body: JSON.stringify({}),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['matter-identities'] });
    },
  });

  const revokeMutation = useMutation({
    mutationFn: (id: string) =>
      adminFetch<MatterIdentityDto>(`/matter-identities/${id}/revoke`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Revoked by operator' }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['matter-identities'] });
    },
  });

  const updateMutation = useMutation({
    mutationFn: () => {
      if (!editTarget) {
        throw new Error('No identity selected');
      }
      const payload: Record<string, number> = {};
      if (editVendorId.trim()) payload.vendorId = Number.parseInt(editVendorId, 10);
      if (editProductId.trim()) payload.productId = Number.parseInt(editProductId, 10);
      if (editDeviceType.trim()) payload.deviceType = Number.parseInt(editDeviceType, 10);
      return adminFetch<MatterIdentityDto>(`/matter-identities/${editTarget.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: () => {
      setEditTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['matter-identities'] });
    },
  });

  const openEditDialog = (ident: MatterIdentityDto) => {
    setEditTarget(ident);
    setEditVendorId(ident.matter.vendorId !== null ? String(ident.matter.vendorId) : '');
    setEditProductId(ident.matter.productId !== null ? String(ident.matter.productId) : '');
    setEditDeviceType(ident.matter.deviceType !== null ? String(ident.matter.deviceType) : '');
    updateMutation.reset();
  };

  const handleRegisterSubmit = (event: FormEvent) => {
    event.preventDefault();
    registerMutation.mutate();
  };

  const handleEditSubmit = (event: FormEvent) => {
    event.preventDefault();
    updateMutation.mutate();
  };

  const identities = identitiesQuery.data?.items ?? [];
  const providers = providersQuery.data?.items ?? [];
  const controllers = controllersQuery.data?.items ?? [];
  const sessions = sessionsQuery.data?.items ?? [];
  const devices = devicesQuery.data?.items ?? [];

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Matter Identities &amp; Commissioning</h1>
          <p className="text-sm text-muted-foreground">
            Manage device attestation lifecycles, honest-state provider verification, and operator-recorded commissioning.
          </p>
        </div>
        <Can capability="matter-identities:write">
          <Button type="button" onClick={() => setRegisterOpen(true)}>
            <PlusIcon data-icon="inline-start" />
            Register identity
          </Button>
        </Can>
      </header>

      <Alert>
        <ShieldAlertIcon />
        <AlertTitle>Honest-State Attestation &amp; Commissioning Notice</AlertTitle>
        <AlertDescription>
          Mock and development providers always report <code>chainVerified: false</code> (no production PAA/PAI chain).
          Manual commissioning sessions always report <code>operator_recorded</code> — never{' '}
          <code>controller_verified</code>.
        </AlertDescription>
      </Alert>

      <Card>
        <CardHeader>
          <CardTitle>Matter Identities</CardTitle>
          <CardDescription>
            Identities are bound to unit hardware (MAC/eFuse) and cascade onboarding asset supersession on revoke.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Identity</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Provider</TableHead>
                <TableHead>Verification</TableHead>
                <TableHead>Hardware Binding</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {identities.length === 0 ? (
                <TableEmptyState
                  colSpan={6}
                  title="No Matter identities yet"
                  description="Register a Matter identity for a device with a recorded MAC or eFuse ID."
                />
              ) : (
                identities.map((ident) => (
                  <TableRow key={ident.id}>
                    <TableCell className="font-mono text-xs">{ident.id.slice(0, 8)}…</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          variant={
                            ident.status === 'verified'
                              ? 'default'
                              : ident.status === 'failed' || ident.status === 'revoked'
                                ? 'destructive'
                                : 'secondary'
                          }
                        >
                          {ident.status}
                        </Badge>
                        {!ident.current && <Badge variant="outline">historical</Badge>}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{ident.provider ?? '—'}</TableCell>
                    <TableCell className="text-xs">
                      <div className="flex flex-col gap-0.5">
                        <span>{ident.verificationStatus}</span>
                        {ident.attestation && !ident.attestation.chainVerified && (
                          <span className="text-muted-foreground">No PAA/PAI chain</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {ident.hardwareBinding.macAddress ?? ident.hardwareBinding.efuseId ?? '—'}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        {ident.current && ident.credentialKind === 'none' && (
                          <Can capability="matter-identities:issue">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => setIssueTargetId(ident.id)}
                            >
                              <KeyIcon data-icon="inline-start" />
                              Issue
                            </Button>
                          </Can>
                        )}
                        {ident.current && ident.status === 'credential_issued' && (
                          <Can capability="matter-identities:verify">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={verifyMutation.isPending}
                              onClick={() => verifyMutation.mutate(ident.id)}
                            >
                              <CheckCircle2Icon data-icon="inline-start" />
                              Verify
                            </Button>
                          </Can>
                        )}
                        {ident.current && ident.status !== 'revoked' && (
                          <Can capability="matter-identities:write">
                            <Button type="button" size="sm" variant="outline" onClick={() => openEditDialog(ident)}>
                              <PencilIcon data-icon="inline-start" />
                              Edit
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="destructive"
                              disabled={revokeMutation.isPending}
                              onClick={() => revokeMutation.mutate(ident.id)}
                            >
                              <ShieldOffIcon data-icon="inline-start" />
                              Revoke
                            </Button>
                          </Can>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <section className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Attestation Providers</CardTitle>
            <CardDescription>Server-registered Matter credential providers.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {providers.map((p) => (
              <div key={p.id} className="flex flex-col gap-1 rounded-md border p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium">{p.label}</span>
                  <Badge variant={p.available ? 'secondary' : 'destructive'}>
                    {p.available ? 'Available' : 'Unavailable (503)'}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">{p.honestStateNote}</p>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Matter Controllers &amp; Sessions</CardTitle>
            <CardDescription>
              {sessions.length} commissioning session(s) recorded across registered controllers.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {controllers.map((c) => (
              <div key={c.id} className="flex flex-col gap-1 rounded-md border p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium">{c.label}</span>
                  <Badge variant={c.available ? 'secondary' : 'destructive'}>
                    {c.available ? c.sourceType : 'Unavailable (503)'}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">{c.honestStateNote}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </section>

      <Dialog open={registerOpen} onOpenChange={setRegisterOpen}>
        <DialogContent>
          <form onSubmit={handleRegisterSubmit} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>Register Matter Identity</DialogTitle>
              <DialogDescription>
                Select a device with a recorded MAC address or eFuse ID.
              </DialogDescription>
            </DialogHeader>

            {registerMutation.error instanceof ApiError && (
              <Alert variant="destructive">
                <AlertTitle>Registration failed</AlertTitle>
                <AlertDescription>{registerMutation.error.message}</AlertDescription>
              </Alert>
            )}

            <div className="flex flex-col gap-2">
              <Label>Device</Label>
              <Select value={deviceId} onValueChange={setDeviceId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select a device" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {devices.map((d) => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.publicDeviceId} {d.hardwareIdentity.macAddress ? `(${d.hardwareIdentity.macAddress})` : ''}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRegisterOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!deviceId || registerMutation.isPending}>
                Register
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={issueTargetId !== null} onOpenChange={(next) => (!next ? setIssueTargetId(null) : undefined)}>
        <DialogContent>
          <div className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>Issue Matter Attestation Credential</DialogTitle>
              <DialogDescription>
                Choose a provider. Selecting production fails closed with 503 until PKI/HSM integration is configured.
              </DialogDescription>
            </DialogHeader>

            {issueMutation.error instanceof ApiError && (
              <Alert variant="destructive">
                <AlertTitle>Issuance failed</AlertTitle>
                <AlertDescription>{issueMutation.error.message}</AlertDescription>
              </Alert>
            )}

            <div className="flex flex-col gap-2">
              <Label>Provider</Label>
              <Select value={issueProvider} onValueChange={(v) => setIssueProvider(v as CredentialProfile)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {CREDENTIAL_PROFILES.map((p) => (
                      <SelectItem key={p} value={p}>
                        {p}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIssueTargetId(null)}>
                Cancel
              </Button>
              <Button
                type="button"
                disabled={issueMutation.isPending}
                onClick={() =>
                  issueTargetId && issueMutation.mutate({ id: issueTargetId, provider: issueProvider })
                }
              >
                Issue credential
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={editTarget !== null} onOpenChange={(next) => (!next ? setEditTarget(null) : undefined)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Matter identity {editTarget?.id.slice(0, 8)}…</DialogTitle>
            <DialogDescription>
              Update decimal Matter Vendor ID, Product ID, and Device Type metadata. Hardware binding is immutable.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEditSubmit} className="flex flex-col gap-4">
            {updateMutation.isError && (
              <Alert variant="destructive">
                <AlertTitle>Unable to update Matter identity</AlertTitle>
                <AlertDescription>
                  {updateMutation.error instanceof ApiError ? updateMutation.error.message : 'Update failed.'}
                </AlertDescription>
              </Alert>
            )}
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="flex flex-col gap-2">
                <Label htmlFor="edit-mi-vid">Vendor ID</Label>
                <Input
                  id="edit-mi-vid"
                  type="number"
                  min={1}
                  max={65535}
                  placeholder="65521"
                  value={editVendorId}
                  onChange={(e) => setEditVendorId(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="edit-mi-pid">Product ID</Label>
                <Input
                  id="edit-mi-pid"
                  type="number"
                  min={1}
                  max={65535}
                  placeholder="4096"
                  value={editProductId}
                  onChange={(e) => setEditProductId(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="edit-mi-dtype">Device type</Label>
                <Input
                  id="edit-mi-dtype"
                  type="number"
                  min={0}
                  max={65535}
                  placeholder="266"
                  value={editDeviceType}
                  onChange={(e) => setEditDeviceType(e.target.value)}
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
