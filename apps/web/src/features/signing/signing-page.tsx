import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, KeyRound, Loader2, ShieldX } from 'lucide-react';
import { PageHeader } from '@/components/app/page-header';
import { CopyButton } from '@/components/app/copy-button';
import { ErrorPanel } from '@/components/app/states';
import { SearchField, SelectField } from '@/components/app/filters';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { formatDateTime, shortenMiddle } from '@/lib/format';
import type { VerifyFirmwareResponse } from '@/types/api';

/**
 * Signing key details and signature verification.
 *
 * The public key and its fingerprint are safe to display and to share with verification tooling; the
 * private key is never sent to the browser at all, so there is nothing here that could leak it.
 *
 * Verification is the more valuable half of this screen: it answers "does the artifact on disk still
 * match what was signed", which is exactly the question a mismatched deployment raises.
 */
export function SigningPage() {
  const keyQuery = useQuery({ queryKey: ['signing', 'key'], queryFn: ({ signal }) => api.signing.key(signal) });
  const firmwareQuery = useQuery({ queryKey: ['firmwares', 'signing'], queryFn: ({ signal }) => api.firmwares.list({ pageSize: 100 }, signal) });

  const [firmwareId, setFirmwareId] = useState('');
  const [signatureBase64, setSignatureBase64] = useState('');
  const [publicKeyPem, setPublicKeyPem] = useState('');

  const verifyMutation = useMutation({
    mutationFn: () =>
      api.signing.verify(firmwareId, {
        ...(signatureBase64.trim() ? { signatureBase64: signatureBase64.trim() } : {}),
        ...(publicKeyPem.trim() ? { publicKeyPem: publicKeyPem.trim() } : {}),
      }),
  });

  const firmwareOptions = [
    { value: '', label: 'Select an artifact…' },
    ...(firmwareQuery.data?.items ?? []).map(firmware => ({
      value: firmware.id,
      label: `${firmware.device}${firmware.hardwareRevision ? ` · rev ${firmware.hardwareRevision}` : ''} — ${firmware.filename}`,
    })),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Signing"
        description="The key used to sign firmware images, and verification of existing signatures."
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            Signing key
          </CardTitle>
          <CardDescription>Only public material is shown. The private key never leaves the server.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {keyQuery.isError ? (
            <ErrorPanel
              error={keyQuery.error}
              title="No signing key available"
              onRetry={() => void keyQuery.refetch()}
            />
          ) : keyQuery.isPending ? (
            <div className="space-y-2">
              <Skeleton className="h-5 w-64" />
              <Skeleton className="h-5 w-80" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : keyQuery.data ? (
            <>
              <dl className="grid gap-3 sm:grid-cols-2">
                <KeyDetail label="Algorithm" value={keyQuery.data.algorithm} />
                <KeyDetail label="Curve" value={keyQuery.data.curve} />
                <KeyDetail label="Key file" value={keyQuery.data.keyPath} mono />
                <KeyDetail label="Loaded at" value={formatDateTime(keyQuery.data.loadedAt)} />
              </dl>

              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Fingerprint (SHA-256 of the public key)</Label>
                <div className="flex items-start gap-2 rounded-md border bg-muted/40 p-3">
                  <code className="break-anywhere font-mono text-xs">{keyQuery.data.fingerprint}</code>
                  <CopyButton value={keyQuery.data.fingerprint} className="ml-auto shrink-0" />
                </div>
              </div>

              {!keyQuery.data.encrypted ? (
                <Alert variant="warning">
                  <AlertTriangle className="h-4 w-4" />
                  <AlertTitle>Key is not passphrase-protected</AlertTitle>
                  <AlertDescription>
                    Anyone who can read the key file can sign firmware for this fleet. Set <code>SIGNING_KEY_PASSPHRASE</code> and re-generate the key.
                  </AlertDescription>
                </Alert>
              ) : (
                <Alert variant="success">
                  <CheckCircle2 className="h-4 w-4" />
                  <AlertTitle>Key is passphrase-protected</AlertTitle>
                  <AlertDescription>The passphrase is read from the server environment and is required at startup.</AlertDescription>
                </Alert>
              )}

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <Label className="text-xs text-muted-foreground">Public key (PEM)</Label>
                  <CopyButton value={keyQuery.data.publicKeyPem} label="Copy PEM" />
                </div>
                <pre className="max-h-48 overflow-auto rounded-md border bg-muted/40 p-3 font-mono text-xs">{keyQuery.data.publicKeyPem}</pre>
              </div>
            </>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Verify a signature</CardTitle>
          <CardDescription>
            Checks the signature of the specified artifact against the bytes currently on disk. Leave the optional fields empty to use the stored
            signature and this server&apos;s key.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField id="verify-firmware" label="Artifact" value={firmwareId} onChange={setFirmwareId} options={firmwareOptions} />
            <SearchField
              id="verify-signature"
              label="Signature (base64, optional)"
              value={signatureBase64}
              onChange={setSignatureBase64}
              placeholder="leave empty to use the stored .sig"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="verify-public-key" className="text-xs text-muted-foreground">
              Public key PEM (optional — use to check against a different key during rotation)
            </Label>
            <textarea
              id="verify-public-key"
              value={publicKeyPem}
              onChange={event => setPublicKeyPem(event.target.value)}
              rows={4}
              spellCheck={false}
              placeholder="-----BEGIN PUBLIC KEY-----"
              className="w-full rounded-md border border-input bg-background p-3 font-mono text-xs ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            />
          </div>

          <Button type="button" onClick={() => verifyMutation.mutate()} disabled={!firmwareId || verifyMutation.isPending}>
            {verifyMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            {verifyMutation.isPending ? 'Verifying…' : 'Verify signature'}
          </Button>

          {verifyMutation.isError ? (
            <Alert variant="destructive">
              <ShieldX className="h-4 w-4" />
              <AlertTitle>Could not verify</AlertTitle>
              <AlertDescription>{errorMessage(verifyMutation.error)}</AlertDescription>
            </Alert>
          ) : null}

          {verifyMutation.data ? <VerifyResult result={verifyMutation.data} /> : null}
        </CardContent>
      </Card>
    </div>
  );
}

function VerifyResult({ result }: { result: VerifyFirmwareResponse }) {
  const artifactChanged = result.matchesStoredArtifact === false;

  return (
    <div className="space-y-3">
      <Alert variant={result.valid && !artifactChanged ? 'success' : 'destructive'}>
        {result.valid && !artifactChanged ? <CheckCircle2 className="h-4 w-4" /> : <ShieldX className="h-4 w-4" />}
        <AlertTitle>{result.valid ? (artifactChanged ? 'Signature valid, but the file has changed' : 'Signature is valid') : 'Signature is not valid'}</AlertTitle>
        <AlertDescription>
          {!result.valid
            ? 'The signature does not match these bytes with this key.'
            : artifactChanged
              ? 'The signature verifies, but the artifact digest differs from the one recorded when it was signed. The file was replaced after signing.'
              : 'The signature matches the exact bytes on disk.'}
        </AlertDescription>
      </Alert>

      <dl className="grid gap-3 rounded-md border p-3 sm:grid-cols-2">
        <KeyDetail label="Signature source" value={result.source} />
        <KeyDetail label="Algorithm" value={result.algorithm} />
        <KeyDetail label="Actual SHA-256" value={result.artifactSha256} mono />
        <KeyDetail label="Recorded at signing" value={result.storedArtifactSha256 ?? 'no stored signature'} mono />
        <KeyDetail label="Key fingerprint" value={result.keyFingerprint} mono />
      </dl>

      <Separator />
    </div>
  );
}

function KeyDetail({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="min-w-0 space-y-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={mono ? 'break-anywhere font-mono text-xs' : 'text-sm'} title={value}>
        {mono ? shortenMiddle(value, 24, 12) : value}
      </dd>
    </div>
  );
}
