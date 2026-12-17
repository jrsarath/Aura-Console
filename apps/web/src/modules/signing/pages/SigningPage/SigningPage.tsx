import type { SigningKeyInfoDto, SigningStateDto } from '@aura/contracts';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ShieldAlertIcon, ShieldCheckIcon } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Alert, AlertDescription, AlertTitle } from '@/shared/components/ui/alert';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/components/ui/card';
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';
import { adminFetch, ApiError } from '@/infrastructure/api/adminApi';

export function SigningPage() {
  const [storageKey, setStorageKey] = useState('');

  const keyQuery = useQuery({
    queryKey: ['signing', 'key'],
    queryFn: () => adminFetch<SigningKeyInfoDto>('/signing/key'),
  });

  const verifyMutation = useMutation({
    mutationFn: () =>
      adminFetch<SigningStateDto>('/signing/verify', {
        method: 'POST',
        body: JSON.stringify({ storageKey }),
      }),
  });

  const handleVerify = (event: FormEvent) => {
    event.preventDefault();
    verifyMutation.mutate();
  };

  const keyInfo = keyQuery.data;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Firmware signing</h1>
        <p className="text-sm text-muted-foreground">
          Detached ECDSA P-256 (SHA-256) signing key status and deep on-disk verification.
        </p>
      </header>

      {keyInfo && !keyInfo.available && (
        <Alert variant="destructive">
          <ShieldAlertIcon />
          <AlertTitle>Signing key unavailable</AlertTitle>
          <AlertDescription>
            {keyInfo.reason ?? 'No valid ECDSA P-256 signing key is configured at SIGNING_KEY_PATH.'}
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheckIcon className="size-4" />
            Active signing key
          </CardTitle>
          <CardDescription>Algorithm: {keyInfo?.algorithm ?? 'ecdsa-p256-sha256'}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">Status:</span>
            <Badge variant={keyInfo?.available ? 'default' : 'destructive'}>
              {keyInfo?.available ? 'available' : 'unavailable'}
            </Badge>
          </div>
          {keyInfo?.keyFingerprint && (
            <div className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">SPKI SHA-256 Fingerprint</span>
              <code className="rounded-md border bg-muted px-3 py-2 font-mono text-xs break-all">
                {keyInfo.keyFingerprint}
              </code>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Deep cryptographic verification</CardTitle>
          <CardDescription>Re-hashes bytes on disk and verifies the detached signature.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleVerify} className="flex max-w-lg flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="verify-key">Storage key</Label>
              <Input
                id="verify-key"
                required
                placeholder="switch/rev-a/aura-switch-1.0.0.bin"
                value={storageKey}
                onChange={(e) => setStorageKey(e.target.value)}
              />
            </div>
            <div>
              <Button type="submit" disabled={verifyMutation.isPending}>
                {verifyMutation.isPending ? 'Verifying…' : 'Verify on disk'}
              </Button>
            </div>
            {verifyMutation.isError && (
              <Alert variant="destructive">
                <AlertTitle>Verification failed</AlertTitle>
                <AlertDescription>
                  {verifyMutation.error instanceof ApiError ? verifyMutation.error.message : 'Request failed.'}
                </AlertDescription>
              </Alert>
            )}
            {verifyMutation.data && (
              <Alert variant={verifyMutation.data.state === 'signed' ? 'default' : 'destructive'}>
                <AlertTitle>State: {verifyMutation.data.state}</AlertTitle>
                <AlertDescription>
                  {verifyMutation.data.reason
                    ? `Reason: ${verifyMutation.data.reason}`
                    : `Verified with key ${verifyMutation.data.keyFingerprint ?? ''}`}
                </AlertDescription>
              </Alert>
            )}
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
