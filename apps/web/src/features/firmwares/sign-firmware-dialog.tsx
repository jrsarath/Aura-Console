import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { CheckCircle2, Loader2, ShieldAlert } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { CopyButton } from '@/components/app/copy-button';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { formatBytes } from '@/lib/format';
import type { FirmwareRecord, SignFirmwareResponse } from '@/types/api';

/**
 * Confirms and performs firmware signing.
 *
 * The dialog is deliberately explicit about what is being signed: the file, its size, and the key
 * fingerprint that will sign it. Signing is the highest-consequence action in the dashboard — the
 * result boots on real devices — so the outcome is shown in full, including the digest that binds the
 * signature to exact bytes, rather than as a transient toast.
 */
export function SignFirmwareDialog({
  firmware,
  open,
  onOpenChange,
}: {
  firmware: FirmwareRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [result, setResult] = useState<SignFirmwareResponse | null>(null);

  const signMutation = useMutation({
    mutationFn: (firmwareId: string) => api.signing.sign(firmwareId),
    onSuccess: data => setResult(data),
  });

  const close = (next: boolean) => {
    if (!next) {
      // Reset so reopening for another artifact never shows the previous result.
      setResult(null);
      signMutation.reset();
    }
    onOpenChange(next);
  };

  if (!firmware) return null;

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{result ? 'Firmware signed' : 'Sign this firmware?'}</DialogTitle>
          <DialogDescription>
            {result
              ? 'The detached signature was written next to the artifact and recorded in the audit log.'
              : 'A detached ECDSA P-256 signature will be produced over these exact bytes and recorded in the audit log.'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <dl className="grid gap-2 rounded-md border p-3 text-sm sm:grid-cols-2">
            <Detail label="File" value={firmware.filename} mono />
            <Detail label="Device" value={`${firmware.device}${firmware.hardwareRevision ? ` · rev ${firmware.hardwareRevision}` : ''}`} />
            <Detail label="Size" value={formatBytes(firmware.size)} />
            <Detail label="Path" value={firmware.relativePath} mono />
          </dl>

          {signMutation.isError ? (
            <Alert variant="destructive">
              <ShieldAlert className="h-4 w-4" />
              <AlertTitle>Signing failed</AlertTitle>
              <AlertDescription>{errorMessage(signMutation.error)}</AlertDescription>
            </Alert>
          ) : null}

          {result ? (
            <Alert variant="success">
              <CheckCircle2 className="h-4 w-4" />
              <AlertTitle>Signature created</AlertTitle>
              <AlertDescription>
                <dl className="mt-2 space-y-2">
                  <ResultRow label="Algorithm" value={result.algorithm} />
                  <ResultRow label="Key fingerprint" value={result.keyFingerprint} />
                  <ResultRow label="Artifact SHA-256" value={result.artifactSha256} />
                  <ResultRow label="Signed by" value={result.signedBy} />
                </dl>
                <p className="mt-3 text-xs">
                  Devices or verification tooling can confirm this with the matching public key. Changing the file after signing will make verification
                  fail.
                </p>
              </AlertDescription>
            </Alert>
          ) : null}
        </div>

        <DialogFooter className="gap-2">
          {result ? (
            <Button type="button" onClick={() => close(false)}>
              Done
            </Button>
          ) : (
            <>
              <Button type="button" variant="outline" onClick={() => close(false)} disabled={signMutation.isPending}>
                Cancel
              </Button>
              <Button type="button" onClick={() => signMutation.mutate(firmware.id)} disabled={signMutation.isPending}>
                {signMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                {signMutation.isPending ? 'Signing…' : 'Sign firmware'}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Detail({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={mono ? 'break-anywhere font-mono text-xs' : 'break-anywhere'}>{value}</dd>
    </div>
  );
}

function ResultRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="shrink-0 text-xs text-muted-foreground">{label}</dt>
      <dd className="flex items-start gap-1">
        <span className="break-anywhere font-mono text-xs">{value}</span>
        <CopyButton value={value} label="" className="sr-only" />
      </dd>
    </div>
  );
}
