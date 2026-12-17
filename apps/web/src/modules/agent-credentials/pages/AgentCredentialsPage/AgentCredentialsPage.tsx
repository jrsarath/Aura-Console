import type {
  AgentCredentialDto,
  AgentCredentialPolicyDto,
  CreateAgentCredentialResponse,
  PaginatedResponse,
} from '@aura/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRoundIcon, PlusIcon, RefreshCwIcon, ShieldOffIcon } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { OneTimeSecretDialog } from '@/shared/components/OneTimeSecretDialog';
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

const BENCH_ONLINE_WINDOW_MS = 5 * 60 * 1000;

function getBenchStatus(lastSeenAt: string | null): { label: string; variant: 'default' | 'secondary' | 'outline' } {
  if (!lastSeenAt) {
    return { label: 'Never seen', variant: 'outline' };
  }
  const ageMs = Date.now() - new Date(lastSeenAt).getTime();
  if (ageMs <= BENCH_ONLINE_WINDOW_MS) {
    return { label: 'Online', variant: 'default' };
  }
  return { label: 'Idle', variant: 'secondary' };
}

export function AgentCredentialsPage() {
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [agentId, setAgentId] = useState('');
  const [name, setName] = useState('');
  const [expiresInDays, setExpiresInDays] = useState('');
  const [secretState, setSecretState] = useState<{ title: string; token: string } | null>(null);

  const policyQuery = useQuery({
    queryKey: ['agent-credentials-policy'],
    queryFn: () => adminFetch<AgentCredentialPolicyDto>('/agent-credentials/policy'),
  });

  const credentialsQuery = useQuery({
    queryKey: ['agent-credentials'],
    queryFn: () => adminFetch<PaginatedResponse<AgentCredentialDto>>('/agent-credentials'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      adminFetch<CreateAgentCredentialResponse>('/agent-credentials', {
        method: 'POST',
        body: JSON.stringify({
          agentId: agentId.trim(),
          name: name.trim(),
          ...(expiresInDays.trim() ? { expiresInDays: Number.parseInt(expiresInDays, 10) } : {}),
        }),
      }),
    onSuccess: (res) => {
      setCreateOpen(false);
      setAgentId('');
      setName('');
      setExpiresInDays('');
      setSecretState({
        title: `Agent token created for ${res.credential.agentId}`,
        token: res.token,
      });
      void queryClient.invalidateQueries({ queryKey: ['agent-credentials'] });
    },
  });

  const rotateMutation = useMutation({
    mutationFn: (id: string) =>
      adminFetch<CreateAgentCredentialResponse>(`/agent-credentials/${id}/rotate`, {
        method: 'POST',
        body: JSON.stringify({}),
      }),
    onSuccess: (res) => {
      setSecretState({
        title: `Rotated token for ${res.credential.agentId}`,
        token: res.token,
      });
      void queryClient.invalidateQueries({ queryKey: ['agent-credentials'] });
    },
  });

  const revokeMutation = useMutation({
    mutationFn: (id: string) =>
      adminFetch<AgentCredentialDto>(`/agent-credentials/${id}/revoke`, {
        method: 'POST',
        body: JSON.stringify({}),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['agent-credentials'] });
    },
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    createMutation.mutate();
  };

  const items = credentialsQuery.data?.items ?? [];

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Agent Credentials</h1>
          <p className="text-sm text-muted-foreground">
            Manage hashed bearer tokens for local manufacturing benches (Surface 4).
          </p>
        </div>
        <Can capability="agent-credentials:write">
          <Button type="button" onClick={() => setCreateOpen(true)}>
            <PlusIcon data-icon="inline-start" />
            New agent credential
          </Button>
        </Can>
      </header>

      {policyQuery.data && (
        <Alert>
          <KeyRoundIcon />
          <AlertTitle>Token TTL Policy</AlertTitle>
          <AlertDescription>
            Default TTL: {policyQuery.data.defaultTtlDays} days · Maximum TTL: {policyQuery.data.maxTtlDays} days ·
            Non-expiring tokens: {policyQuery.data.allowNoExpiry ? 'allowed' : 'disabled'}. Plaintext tokens are shown
            once and stored only as SHA-256 hashes.
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Registered Manufacturing Benches</CardTitle>
          <CardDescription>
            Live bench connectivity is inferred from recent authenticated agent API activity.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Agent ID</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Bench Activity</TableHead>
                <TableHead>Expires</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.length === 0 ? (
                <TableEmptyState
                  colSpan={6}
                  title="No agent credentials yet"
                  description="Issue a bearer token to connect a local manufacturing bench."
                />
              ) : (
                items.map((cred) => {
                  const bench = getBenchStatus(cred.lastSeenAt);
                  return (
                    <TableRow key={cred.id}>
                      <TableCell className="font-mono text-xs">{cred.agentId}</TableCell>
                      <TableCell>{cred.name}</TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            cred.effectiveStatus === 'active'
                              ? 'default'
                              : cred.effectiveStatus === 'expired'
                                ? 'secondary'
                                : 'destructive'
                          }
                        >
                          {cred.effectiveStatus}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Badge variant={bench.variant}>{bench.label}</Badge>
                          {cred.lastSeenAt && (
                            <span className="text-xs text-muted-foreground">
                              {new Date(cred.lastSeenAt).toLocaleString()}
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {cred.expiresAt ? new Date(cred.expiresAt).toLocaleDateString() : 'Never'}
                      </TableCell>
                      <TableCell className="text-right">
                        <Can capability="agent-credentials:write">
                          <div className="flex justify-end gap-2">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={cred.status === 'revoked' || rotateMutation.isPending}
                              onClick={() => rotateMutation.mutate(cred.id)}
                            >
                              <RefreshCwIcon data-icon="inline-start" />
                              Rotate
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="destructive"
                              disabled={cred.status === 'revoked' || revokeMutation.isPending}
                              onClick={() => revokeMutation.mutate(cred.id)}
                            >
                              <ShieldOffIcon data-icon="inline-start" />
                              Revoke
                            </Button>
                          </div>
                        </Can>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>Create Agent Credential</DialogTitle>
              <DialogDescription>
                Issue a new bearer token for a manufacturing bench running aura-manufacturing-agent.
              </DialogDescription>
            </DialogHeader>

            {createMutation.error instanceof ApiError && (
              <Alert variant="destructive">
                <AlertTitle>Creation failed</AlertTitle>
                <AlertDescription>{createMutation.error.message}</AlertDescription>
              </Alert>
            )}

            <div className="flex flex-col gap-2">
              <Label htmlFor="agent-id">Agent ID</Label>
              <Input
                id="agent-id"
                placeholder="bench-01"
                value={agentId}
                onChange={(e) => setAgentId(e.target.value)}
                required
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="agent-name">Display Name</Label>
              <Input
                id="agent-name"
                placeholder="Primary Flashing Bench 01"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="agent-ttl">Expires in Days (optional)</Label>
              <Input
                id="agent-ttl"
                type="number"
                min={1}
                placeholder={String(policyQuery.data?.defaultTtlDays ?? 90)}
                value={expiresInDays}
                onChange={(e) => setExpiresInDays(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={createMutation.isPending}>
                Create credential
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <OneTimeSecretDialog
        open={secretState !== null}
        title={secretState?.title ?? ''}
        description="Configure this token as AURA_AGENT_TOKEN on the manufacturing bench."
        secretLabel="Bearer Token"
        secretValue={secretState?.token ?? ''}
        onClose={() => setSecretState(null)}
      />
    </div>
  );
}
