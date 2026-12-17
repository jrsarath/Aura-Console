import type { SessionInfoDto } from '@aura/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Alert, AlertDescription, AlertTitle } from '@/shared/components/ui/alert';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/components/ui/card';
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';
import { TableEmptyState } from '@/shared/components/TableEmptyState';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/components/ui/table';
import { adminFetch, ApiError } from '@/infrastructure/api/adminApi';
import { useSession } from '@/modules/auth/api/authQueries';

export function AccountPage() {
  const { data: session } = useSession();
  const queryClient = useQueryClient();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordSaved, setPasswordSaved] = useState(false);

  const sessionsQuery = useQuery({
    queryKey: ['auth', 'sessions'],
    queryFn: () => adminFetch<{ items: SessionInfoDto[] }>('/auth/sessions'),
  });

  const changePasswordMutation = useMutation({
    mutationFn: () =>
      adminFetch<void>('/auth/password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      }),
    onSuccess: () => {
      setCurrentPassword('');
      setNewPassword('');
      setPasswordSaved(true);
      void queryClient.invalidateQueries({ queryKey: ['auth', 'sessions'] });
    },
  });

  const revokeSessionMutation = useMutation({
    mutationFn: (sessionId: string) => adminFetch<void>(`/auth/sessions/${sessionId}`, { method: 'DELETE' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['auth', 'sessions'] });
    },
  });

  const handlePasswordSubmit = (event: FormEvent) => {
    event.preventDefault();
    setPasswordSaved(false);
    changePasswordMutation.mutate();
  };

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Account</h1>
        <p className="text-sm text-muted-foreground">
          {session?.user.name} ({session?.user.email}) — <Badge variant="secondary">{session?.user.role}</Badge>
        </p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Change password</CardTitle>
          <CardDescription>
            Minimum 12 characters. Changing your password revokes all other active sessions.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handlePasswordSubmit} className="flex max-w-md flex-col gap-4">
            {passwordSaved && (
              <Alert>
                <AlertTitle>Password updated</AlertTitle>
                <AlertDescription>All other active sessions for your account have been revoked.</AlertDescription>
              </Alert>
            )}
            {changePasswordMutation.isError && (
              <Alert variant="destructive">
                <AlertTitle>Unable to update password</AlertTitle>
                <AlertDescription>
                  {changePasswordMutation.error instanceof ApiError
                    ? changePasswordMutation.error.message
                    : 'Password update failed.'}
                </AlertDescription>
              </Alert>
            )}

            <div className="flex flex-col gap-2">
              <Label htmlFor="current-password">Current password</Label>
              <Input
                id="current-password"
                type="password"
                autoComplete="current-password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="new-password">New password</Label>
              <Input
                id="new-password"
                type="password"
                autoComplete="new-password"
                required
                minLength={12}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>

            <div>
              <Button type="submit" disabled={changePasswordMutation.isPending}>
                {changePasswordMutation.isPending ? 'Updating…' : 'Update password'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Active sessions</CardTitle>
          <CardDescription>Review and revoke active browser sessions for your operator account.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>IP</TableHead>
                <TableHead>Last seen</TableHead>
                <TableHead>Expires</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(sessionsQuery.data?.items ?? []).length === 0 ? (
                <TableEmptyState
                  colSpan={4}
                  title="No active sessions"
                  description="Your signed-in browser sessions will be listed here."
                />
              ) : (
                (sessionsQuery.data?.items ?? []).map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="font-mono text-xs">
                    {item.ip ?? 'unknown'}{' '}
                    {item.current && <Badge variant="secondary">Current</Badge>}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {new Date(item.lastSeenAt).toLocaleString()}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {new Date(item.expiresAt).toLocaleString()}
                  </TableCell>
                  <TableCell className="text-right">
                    {!item.current && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={revokeSessionMutation.isPending}
                        onClick={() => revokeSessionMutation.mutate(item.id)}
                      >
                        Revoke
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
