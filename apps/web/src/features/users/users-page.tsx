import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { KeyRound, Loader2, Lock, UserPlus } from 'lucide-react';
import { PageHeader } from '@/components/app/page-header';
import { DataTable, type Column } from '@/components/app/data-table';
import { FilterBar, SearchField, SelectField } from '@/components/app/filters';
import { Pagination } from '@/components/app/pagination';
import { ErrorPanel } from '@/components/app/states';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/components/providers/auth-provider';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { ApiError, api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { formatDateTime, formatRelativeTime } from '@/lib/format';
import type { SafeUser, UserRole, UserStatus } from '@/types/api';

const PAGE_SIZE = 25;

/**
 * Operator account administration (administrators only).
 *
 * Two rules the server enforces are surfaced here rather than being left to fail: an administrator
 * cannot change their own role or disable themselves, and the last active administrator cannot be
 * removed. Both exist so the dashboard cannot be locked out of itself, and showing the constraint is
 * clearer than letting the request be rejected.
 */

const createUserSchema = z.object({
  email: z.string().min(1, 'Email is required').email('Enter a valid email address'),
  name: z.string().min(1, 'Name is required').max(120, 'Name is too long'),
  role: z.enum(['viewer', 'operator', 'admin']),
  password: z.string().min(12, 'Use at least 12 characters'),
});

type CreateUserValues = z.infer<typeof createUserSchema>;

const generatePassword = (): string => {
  // Ambiguous characters excluded so a password can be read aloud or transcribed safely.
  const alphabet = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint32Array(24);
  crypto.getRandomValues(bytes);

  return Array.from(bytes, value => alphabet[value % alphabet.length]).join('');
};

export function UsersPage() {
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<SafeUser | null>(null);
  const [resetting, setResetting] = useState<SafeUser | null>(null);
  const [generatedPassword, setGeneratedPassword] = useState<string | null>(null);

  const debouncedSearch = useDebouncedValue(search, 300);

  const usersQuery = useQuery({
    queryKey: ['users', { page, search: debouncedSearch, role, status }],
    queryFn: ({ signal }) =>
      api.users.list(
        {
          page,
          pageSize: PAGE_SIZE,
          search: debouncedSearch || undefined,
          role: role as UserRole | '',
          status: status as UserStatus | '',
        },
        signal,
      ),
    retry: false,
  });

  const invalidateUsers = () => {
    void queryClient.invalidateQueries({ queryKey: ['users'] });
  };

  const columns: Array<Column<SafeUser>> = [
    {
      id: 'operator',
      header: 'Operator',
      cell: user => (
        <div className="space-y-0.5">
          <div className="font-medium">
            {user.name}
            {user.id === currentUser?.id ? <span className="ml-2 text-xs text-muted-foreground">(you)</span> : null}
          </div>
          <div className="text-xs text-muted-foreground">{user.email}</div>
        </div>
      ),
    },
    {
      id: 'role',
      header: 'Role',
      cell: user => (
        <Badge variant={user.role === 'admin' ? 'default' : 'secondary'}>
          {user.role === 'admin' ? 'Administrator' : user.role === 'operator' ? 'Operator' : 'Viewer'}
        </Badge>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      cell: user =>
        user.status === 'active' ? (
          <Badge variant="outline" className="bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
            Active
          </Badge>
        ) : (
          <Badge variant="outline" className="text-muted-foreground">
            Disabled
          </Badge>
        ),
    },
    {
      id: 'lastLogin',
      header: 'Last sign-in',
      cell: user => (
        <div className="space-y-0.5">
          <div className="text-sm text-muted-foreground">{formatRelativeTime(user.lastLoginAt)}</div>
          <div className="text-xs text-muted-foreground">{user.lastLoginAt ? formatDateTime(user.lastLoginAt) : 'never'}</div>
        </div>
      ),
    },
    {
      id: 'actions',
      header: '',
      className: 'text-right',
      cell: user => (
        <div className="flex justify-end gap-1">
          <Button variant="ghost" size="sm" onClick={() => setEditing(user)}>
            Edit
          </Button>
          <Button variant="ghost" size="sm" className="gap-1" onClick={() => setResetting(user)}>
            <KeyRound className="h-3 w-3" aria-hidden="true" />
            Password
          </Button>
        </div>
      ),
    },
  ];

  const forbidden = usersQuery.error instanceof ApiError && usersQuery.error.isForbidden;

  if (forbidden) {
    return (
      <div className="space-y-6">
        <PageHeader title="Operators" />
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Lock className="h-4 w-4" aria-hidden="true" />
              Administrators only
            </CardTitle>
            <CardDescription>Managing operator accounts requires the administrator role. Ask an administrator to make the change for you.</CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Operators"
        description="Accounts that can sign in to this dashboard. Actions here are recorded in the audit log."
        actions={
          <Button onClick={() => setCreating(true)} className="gap-2">
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            Add operator
          </Button>
        }
      />

      <FilterBar>
        <SearchField
          id="users-search"
          label="Search"
          value={search}
          onChange={value => {
            setSearch(value);
            setPage(1);
          }}
          placeholder="name or email"
        />
        <SelectField
          id="users-role"
          label="Role"
          value={role}
          onChange={value => {
            setRole(value);
            setPage(1);
          }}
          options={[
            { value: '', label: 'Any role' },
            { value: 'admin', label: 'Administrator' },
            { value: 'operator', label: 'Operator' },
            { value: 'viewer', label: 'Viewer' },
          ]}
        />
        <SelectField
          id="users-status"
          label="Status"
          value={status}
          onChange={value => {
            setStatus(value);
            setPage(1);
          }}
          options={[
            { value: '', label: 'Any status' },
            { value: 'active', label: 'Active' },
            { value: 'disabled', label: 'Disabled' },
          ]}
        />
      </FilterBar>

      {usersQuery.isError ? (
        <ErrorPanel error={usersQuery.error} title="Could not load operators" onRetry={() => void usersQuery.refetch()} />
      ) : (
        <DataTable
          columns={columns}
          rows={usersQuery.data?.items}
          rowKey={user => user.id}
          isLoading={usersQuery.isPending}
          emptyMessage="No operators match these filters."
          footer={<Pagination page={usersQuery.data} onChange={setPage} noun="operators" />}
        />
      )}

      <CreateOperatorDialog
        open={creating}
        onOpenChange={setCreating}
        onCreated={() => {
          invalidateUsers();
          setCreating(false);
        }}
      />

      <EditOperatorDialog
        // Remounting on selection is what keeps the form fields in sync with the chosen operator; a
        // syncing effect would cause a cascading render and risk stale values.
        key={editing?.id ?? 'none'}
        user={editing}
        currentUserId={currentUser?.id ?? null}
        onOpenChange={open => {
          if (!open) setEditing(null);
        }}
        onUpdated={() => {
          invalidateUsers();
          setEditing(null);
        }}
      />

      <ResetPasswordDialog
        user={resetting}
        generatedPassword={generatedPassword}
        onGenerate={setGeneratedPassword}
        onOpenChange={open => {
          if (!open) {
            setResetting(null);
            setGeneratedPassword(null);
          }
        }}
        onReset={() => {
          invalidateUsers();
          setResetting(null);
        }}
      />
    </div>
  );
}

function CreateOperatorDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (open: boolean) => void; onCreated: () => void }) {
  const form = useForm<CreateUserValues>({
    resolver: zodResolver(createUserSchema),
    defaultValues: { email: '', name: '', role: 'viewer', password: '' },
  });

  const createMutation = useMutation({
    mutationFn: (values: CreateUserValues) => api.users.create(values),
    onSuccess: () => {
      form.reset();
      onCreated();
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add operator</DialogTitle>
          <DialogDescription>Choose the narrowest role that lets the person do their job.</DialogDescription>
        </DialogHeader>

        <form
          id="create-operator-form"
          className="space-y-4"
          onSubmit={form.handleSubmit(values => createMutation.mutate(values))}
          noValidate
        >
          {createMutation.isError ? (
            <Alert variant="destructive">
              <AlertTitle>Could not create the account</AlertTitle>
              <AlertDescription>{errorMessage(createMutation.error)}</AlertDescription>
            </Alert>
          ) : null}

          <div className="space-y-2">
            <Label htmlFor="new-name">Name</Label>
            <Input id="new-name" {...form.register('name')} />
            {form.formState.errors.name ? <p className="text-sm text-destructive">{form.formState.errors.name.message}</p> : null}
          </div>

          <div className="space-y-2">
            <Label htmlFor="new-email">Email</Label>
            <Input id="new-email" type="email" autoComplete="off" {...form.register('email')} />
            {form.formState.errors.email ? <p className="text-sm text-destructive">{form.formState.errors.email.message}</p> : null}
          </div>

          <div className="space-y-2">
            <Label htmlFor="new-role">Role</Label>
            <select
              id="new-role"
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              {...form.register('role')}
            >
              <option value="viewer">Viewer — read-only</option>
              <option value="operator">Operator — can sign firmware</option>
              <option value="admin">Administrator — full access</option>
            </select>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="new-password">Initial password</Label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => form.setValue('password', generatePassword(), { shouldValidate: true })}
              >
                Generate
              </Button>
            </div>
            <Input id="new-password" autoComplete="off" {...form.register('password')} />
            <p className="text-xs text-muted-foreground">At least 12 characters, and it must not contain this person&apos;s name or email.</p>
            {form.formState.errors.password ? <p className="text-sm text-destructive">{form.formState.errors.password.message}</p> : null}
          </div>
        </form>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={createMutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" form="create-operator-form" disabled={createMutation.isPending}>
            {createMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            Create account
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EditOperatorDialog({
  user,
  currentUserId,
  onOpenChange,
  onUpdated,
}: {
  user: SafeUser | null;
  currentUserId: string | null;
  onOpenChange: (open: boolean) => void;
  onUpdated: () => void;
}) {
  // Initialised from the selected operator. The dialog is remounted per operator (see the `key` at the
  // call site), so no synchronising effect is needed.
  const [name, setName] = useState(user?.name ?? '');
  const [role, setRole] = useState<UserRole>(user?.role ?? 'viewer');
  const [status, setStatus] = useState<'active' | 'disabled'>(user?.status ?? 'active');

  const updateMutation = useMutation({
    mutationFn: (input: { name: string; role: UserRole; status: 'active' | 'disabled' }) => api.users.update(user!.id, input),
    onSuccess: onUpdated,
  });

  if (!user) return null;

  const isSelf = user.id === currentUserId;

  return (
    <Dialog open={user !== null} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit {user.email}</DialogTitle>
          <DialogDescription>
            {isSelf
              ? 'You cannot change your own role or disable your own account, so those controls are locked.'
              : 'Changing a role or disabling an account signs that operator out immediately.'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {updateMutation.isError ? (
            <Alert variant="destructive">
              <AlertTitle>Could not save</AlertTitle>
              <AlertDescription>{errorMessage(updateMutation.error)}</AlertDescription>
            </Alert>
          ) : null}

          <div className="space-y-2">
            <Label htmlFor="edit-name">Name</Label>
            <Input id="edit-name" value={name} onChange={event => setName(event.target.value)} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="edit-role">Role</Label>
            <select
              id="edit-role"
              value={role}
              disabled={isSelf}
              onChange={event => setRole(event.target.value as UserRole)}
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm disabled:opacity-50"
            >
              <option value="viewer">Viewer — read-only</option>
              <option value="operator">Operator — can sign firmware</option>
              <option value="admin">Administrator — full access</option>
            </select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="edit-status">Status</Label>
            <select
              id="edit-status"
              value={status}
              disabled={isSelf}
              onChange={event => setStatus(event.target.value as 'active' | 'disabled')}
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm disabled:opacity-50"
            >
              <option value="active">Active</option>
              <option value="disabled">Disabled — cannot sign in</option>
            </select>
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={updateMutation.isPending}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={() => updateMutation.mutate({ name, role, status })}
            disabled={updateMutation.isPending || name.trim().length === 0}
          >
            {updateMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            Save changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ResetPasswordDialog({
  user,
  generatedPassword,
  onGenerate,
  onOpenChange,
  onReset,
}: {
  user: SafeUser | null;
  generatedPassword: string | null;
  onGenerate: (password: string | null) => void;
  onOpenChange: (open: boolean) => void;
  onReset: () => void;
}) {
  const [done, setDone] = useState(false);

  const resetMutation = useMutation({
    mutationFn: (password: string) => api.users.resetPassword(user!.id, password),
    onSuccess: () => setDone(true),
  });

  if (!user) return null;

  return (
    <Dialog
      open={user !== null}
      onOpenChange={open => {
        if (!open) {
          setDone(false);
          onGenerate(null);
        }
        onOpenChange(open);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reset password for {user.email}</DialogTitle>
          <DialogDescription>Their existing sessions are signed out. Share the new password over a channel you trust.</DialogDescription>
        </DialogHeader>

        {done ? (
          <Alert variant="success">
            <AlertTitle>Password reset</AlertTitle>
            <AlertDescription>
              {generatedPassword ? (
                <>
                  Give them this password, then ask them to change it:
                  <code className="mt-2 block break-anywhere rounded bg-muted/60 p-2 font-mono text-xs">{generatedPassword}</code>
                </>
              ) : (
                'The new password is now active.'
              )}
            </AlertDescription>
          </Alert>
        ) : (
          <div className="space-y-3">
            {resetMutation.isError ? (
              <Alert variant="destructive">
                <AlertTitle>Could not reset the password</AlertTitle>
                <AlertDescription>{errorMessage(resetMutation.error)}</AlertDescription>
              </Alert>
            ) : null}

            <div className="rounded-md border p-3">
              <p className="text-sm font-medium">Generate a strong password</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Shown once after the reset. A generated password avoids the weak, reused ones that tend to appear when a person has to invent one.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-2"
                onClick={() => {
                  const password = generatePassword();
                  onGenerate(password);
                  resetMutation.mutate(password);
                }}
                disabled={resetMutation.isPending}
              >
                {resetMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                Generate and reset
              </Button>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          {done ? (
            <Button
              type="button"
              onClick={() => {
                setDone(false);
                onGenerate(null);
                onReset();
              }}
            >
              Done
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
