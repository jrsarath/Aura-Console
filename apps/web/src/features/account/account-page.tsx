import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { z } from 'zod';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { PageHeader } from '@/components/app/page-header';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/components/providers/auth-provider';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { formatDateTime, formatRelativeTime } from '@/lib/format';

/**
 * Self-service account screen.
 *
 * The password rules mirrored here exist to give immediate feedback; the server applies the same policy
 * (and is the only thing that can be trusted to). Changing the password revokes every other session,
 * which is stated up front rather than discovered by being signed out on another device.
 */

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password'),
    newPassword: z.string().min(12, 'Use at least 12 characters'),
    confirmPassword: z.string().min(1, 'Repeat the new password'),
  })
  .refine(values => values.newPassword === values.confirmPassword, {
    message: 'The two new passwords do not match',
    path: ['confirmPassword'],
  });

type ChangePasswordValues = z.infer<typeof changePasswordSchema>;

const ROLE_DESCRIPTION: Record<string, string> = {
  admin: 'Full access, including operators, the audit log and key management.',
  operator: 'Can sign and download firmware, and read all operational data.',
  viewer: 'Read-only access to devices, firmware and download logs.',
};

export function AccountPage() {
  const { user, expiresAt, absoluteExpiresAt, logout } = useAuth();
  const [changed, setChanged] = useState(false);

  const form = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  const changeMutation = useMutation({
    mutationFn: (values: ChangePasswordValues) => api.auth.changePassword(values.currentPassword, values.newPassword),
    onSuccess: () => {
      setChanged(true);
      form.reset();
    },
  });

  const onSubmit = form.handleSubmit(values => changeMutation.mutate(values));

  return (
    <div className="space-y-6">
      <PageHeader title="Account" description="Your identity, session and password." />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Identity</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <dl className="grid gap-3 sm:grid-cols-2">
            <Field label="Name" value={user?.name ?? '—'} />
            <Field label="Email" value={user?.email ?? '—'} />
            <Field label="Role" value={user?.role ?? '—'} />
            <Field label="Role grants" value={user ? ROLE_DESCRIPTION[user.role] ?? '' : ''} />
            <Field label="Session expires" value={`${formatDateTime(expiresAt)} (${formatRelativeTime(expiresAt)})`} />
            <Field label="Session cannot outlive" value={formatDateTime(absoluteExpiresAt)} />
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Change password</CardTitle>
          <CardDescription>Signing in elsewhere with the new password will invalidate this session, so sign out last if you are switching devices.</CardDescription>
        </CardHeader>
        <CardContent>
          {changed ? (
            <Alert variant="success" className="mb-4">
              <CheckCircle2 className="h-4 w-4" />
              <AlertTitle>Password changed</AlertTitle>
              <AlertDescription>Your other sessions have been signed out.</AlertDescription>
            </Alert>
          ) : null}

          {changeMutation.isError ? (
            <Alert variant="destructive" className="mb-4">
              <AlertTitle>Could not change the password</AlertTitle>
              <AlertDescription>{errorMessage(changeMutation.error)}</AlertDescription>
            </Alert>
          ) : null}

          <form className="max-w-md space-y-4" onSubmit={onSubmit} noValidate>
            <div className="space-y-2">
              <Label htmlFor="currentPassword">Current password</Label>
              <Input id="currentPassword" type="password" autoComplete="current-password" {...form.register('currentPassword')} />
              {form.formState.errors.currentPassword ? <p className="text-sm text-destructive">{form.formState.errors.currentPassword.message}</p> : null}
            </div>

            <div className="space-y-2">
              <Label htmlFor="newPassword">New password</Label>
              <Input id="newPassword" type="password" autoComplete="new-password" {...form.register('newPassword')} />
              <p className="text-xs text-muted-foreground">
                At least 12 characters. It must not contain your name or email address, and common passwords are rejected.
              </p>
              {form.formState.errors.newPassword ? <p className="text-sm text-destructive">{form.formState.errors.newPassword.message}</p> : null}
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirmPassword">Repeat new password</Label>
              <Input id="confirmPassword" type="password" autoComplete="new-password" {...form.register('confirmPassword')} />
              {form.formState.errors.confirmPassword ? <p className="text-sm text-destructive">{form.formState.errors.confirmPassword.message}</p> : null}
            </div>

            <div className="flex gap-2">
              <Button type="submit" disabled={changeMutation.isPending}>
                {changeMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                Change password
              </Button>
              <Button type="button" variant="outline" onClick={() => void logout()}>
                Sign out
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 space-y-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="break-anywhere text-sm">{value}</dd>
    </div>
  );
}
