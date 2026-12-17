import type { FirmwareFileEntryDto, SignatureDto } from '@aura/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DownloadIcon, FileSignatureIcon, UploadIcon } from 'lucide-react';
import { useState, type ChangeEvent, type FormEvent } from 'react';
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
import { adminFetch, ApiError, downloadAdminBlob } from '@/infrastructure/api/adminApi';

export function FirmwaresPage() {
  const queryClient = useQueryClient();
  const [uploadOpen, setUploadOpen] = useState(false);
  const [deviceSlug, setDeviceSlug] = useState('');
  const [hardwareSlug, setHardwareSlug] = useState('');
  const [filename, setFilename] = useState('');
  const [contentBase64, setContentBase64] = useState('');

  const firmwaresQuery = useQuery({
    queryKey: ['firmwares'],
    queryFn: () => adminFetch<{ items: FirmwareFileEntryDto[] }>('/firmwares'),
  });

  const signMutation = useMutation({
    mutationFn: (storageKey: string) =>
      adminFetch<SignatureDto>('/signing/sign', {
        method: 'POST',
        body: JSON.stringify({ storageKey }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['firmwares'] });
      void queryClient.invalidateQueries({ queryKey: ['firmware-artifacts'] });
    },
  });

  const uploadMutation = useMutation({
    mutationFn: () =>
      adminFetch('/firmwares/upload', {
        method: 'POST',
        body: JSON.stringify({
          deviceSlug: deviceSlug.trim(),
          hardwareSlug: hardwareSlug.trim(),
          filename: filename.trim(),
          contentBase64,
        }),
      }),
    onSuccess: () => {
      setUploadOpen(false);
      setDeviceSlug('');
      setHardwareSlug('');
      setFilename('');
      setContentBase64('');
      void queryClient.invalidateQueries({ queryKey: ['firmwares'] });
    },
  });

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!filename) setFilename(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] ?? '' : result;
      setContentBase64(base64);
    };
    reader.readAsDataURL(file);
  };

  const handleUploadSubmit = (event: FormEvent) => {
    event.preventDefault();
    uploadMutation.mutate();
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Firmware files</h1>
          <p className="text-sm text-muted-foreground">
            Binaries on disk under FIRMWARE_DIR. Signing states shown here are shallow until verified.
          </p>
        </div>
        <Can capability="firmwares:upload">
          <Button type="button" onClick={() => setUploadOpen(true)}>
            <UploadIcon data-icon="inline-start" />
            Upload firmware (.bin)
          </Button>
        </Can>
      </header>

      {signMutation.isError && (
        <Alert variant="destructive">
          <AlertTitle>Signing failed</AlertTitle>
          <AlertDescription>
            {signMutation.error instanceof ApiError ? signMutation.error.message : 'Unable to sign firmware.'}
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Files</CardTitle>
          <CardDescription>{firmwaresQuery.data?.items.length ?? 0} binaries found.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Storage key</TableHead>
                <TableHead>Size</TableHead>
                <TableHead>Signing</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(firmwaresQuery.data?.items ?? []).length === 0 ? (
                <TableEmptyState
                  colSpan={4}
                  title="No firmware binaries on disk"
                  description="Upload a .bin file or place binaries under FIRMWARE_DIR to inspect and sign them."
                />
              ) : (
                (firmwaresQuery.data?.items ?? []).map((item) => (
                <TableRow key={item.firmwareId}>
                  <TableCell className="font-mono text-xs">{item.storageKey}</TableCell>
                  <TableCell className="font-mono text-xs">{item.sizeBytes.toLocaleString()} B</TableCell>
                  <TableCell>
                    <Badge variant={item.signing.state === 'signed' ? 'default' : 'secondary'}>
                      {item.signing.state}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void downloadAdminBlob(`/firmwares/${item.firmwareId}/download`, item.filename)}
                      >
                        <DownloadIcon data-icon="inline-start" />
                        Download
                      </Button>
                      <Can capability="signing:sign">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={signMutation.isPending}
                          onClick={() => signMutation.mutate(item.storageKey)}
                        >
                          <FileSignatureIcon data-icon="inline-start" />
                          Sign
                        </Button>
                      </Can>
                    </div>
                  </TableCell>
                </TableRow>
              ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
        <DialogContent>
          <form onSubmit={handleUploadSubmit} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>Upload Firmware Binary (Quarantined)</DialogTitle>
              <DialogDescription>
                Validates .bin extension and stages in quarantine before moving atomically into FIRMWARE_DIR.
              </DialogDescription>
            </DialogHeader>

            {uploadMutation.error instanceof ApiError && (
              <Alert variant="destructive">
                <AlertTitle>Upload failed</AlertTitle>
                <AlertDescription>{uploadMutation.error.message}</AlertDescription>
              </Alert>
            )}

            <div className="flex flex-col gap-2">
              <Label htmlFor="fw-device-slug">Device Slug</Label>
              <Input
                id="fw-device-slug"
                placeholder="aura-switch"
                value={deviceSlug}
                onChange={(e) => setDeviceSlug(e.target.value)}
                required
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="fw-hw-slug">Hardware Slug</Label>
              <Input
                id="fw-hw-slug"
                placeholder="rev-a"
                value={hardwareSlug}
                onChange={(e) => setHardwareSlug(e.target.value)}
                required
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="fw-file">Binary File (.bin)</Label>
              <Input id="fw-file" type="file" accept=".bin" onChange={handleFileChange} required />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="fw-filename">Target Filename</Label>
              <Input
                id="fw-filename"
                placeholder="aura-switch-1.0.0.bin"
                value={filename}
                onChange={(e) => setFilename(e.target.value)}
                required
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setUploadOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!contentBase64 || uploadMutation.isPending}>
                Upload
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
