import type { FirmwareArtifactDto, PaginatedResponse } from '@aura/contracts';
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
import { TableEmptyState } from '@/shared/components/TableEmptyState';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/components/ui/table';
import { Can } from '@/modules/auth';
import { adminFetch, ApiError } from '@/infrastructure/api/adminApi';

export function FirmwareArtifactsPage() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [storageKey, setStorageKey] = useState('');
  const [expectedSha256, setExpectedSha256] = useState('');

  const artifactsQuery = useQuery({
    queryKey: ['firmware-artifacts'],
    queryFn: () => adminFetch<PaginatedResponse<FirmwareArtifactDto>>('/firmware-artifacts'),
  });

  const importMutation = useMutation({
    mutationFn: () =>
      adminFetch<FirmwareArtifactDto>('/firmware-artifacts/import', {
        method: 'POST',
        body: JSON.stringify({
          storageKey,
          expectedSha256: expectedSha256.trim() || undefined,
        }),
      }),
    onSuccess: () => {
      setOpen(false);
      setStorageKey('');
      setExpectedSha256('');
      void queryClient.invalidateQueries({ queryKey: ['firmware-artifacts'] });
    },
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    importMutation.mutate();
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <header className="flex items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Firmware artifacts</h1>
          <p className="text-sm text-muted-foreground">
            Immutable imported firmware binaries with server-computed SHA-256 digests.
          </p>
        </div>
        <Can capability="firmware-artifacts:write">
          <Button type="button" onClick={() => setOpen(true)}>
            <PlusIcon data-icon="inline-start" />
            Import artifact
          </Button>
        </Can>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Imported artifacts</CardTitle>
          <CardDescription>{artifactsQuery.data?.items.length ?? 0} artifacts.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Storage key</TableHead>
                <TableHead>SHA-256</TableHead>
                <TableHead>Size</TableHead>
                <TableHead>Signing</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(artifactsQuery.data?.items ?? []).length === 0 ? (
                <TableEmptyState
                  colSpan={4}
                  title="No firmware artifacts imported"
                  description="Import a signed binary from FIRMWARE_DIR to create an immutable artifact."
                />
              ) : (
                (artifactsQuery.data?.items ?? []).map((art) => (
                <TableRow key={art.id}>
                  <TableCell className="font-mono text-xs">{art.storageKey}</TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {art.sha256.slice(0, 16)}…
                  </TableCell>
                  <TableCell className="font-mono text-xs">{art.sizeBytes.toLocaleString()} B</TableCell>
                  <TableCell>
                    <Badge variant={art.signing.state === 'signed' ? 'default' : 'secondary'}>
                      {art.signing.state}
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
            <DialogTitle>Import firmware artifact</DialogTitle>
            <DialogDescription>Validates path containment inside FIRMWARE_DIR and hashes bytes server-side.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {importMutation.isError && (
              <Alert variant="destructive">
                <AlertTitle>Import failed</AlertTitle>
                <AlertDescription>
                  {importMutation.error instanceof ApiError ? importMutation.error.message : 'Import failed.'}
                </AlertDescription>
              </Alert>
            )}
            <div className="flex flex-col gap-2">
              <Label htmlFor="art-key">Storage key</Label>
              <Input
                id="art-key"
                required
                placeholder="switch/rev-a/aura-switch-1.0.0.bin"
                value={storageKey}
                onChange={(e) => setStorageKey(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="art-sha">Expected SHA-256 (optional)</Label>
              <Input
                id="art-sha"
                placeholder="64 lowercase hex characters"
                value={expectedSha256}
                onChange={(e) => setExpectedSha256(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={importMutation.isPending}>
                {importMutation.isPending ? 'Importing…' : 'Import'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
