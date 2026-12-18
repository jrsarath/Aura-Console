import {
  USER_ROLES,
  type CreateUserResponse,
  type PaginatedResponse,
  type ResetPasswordResponse,
  type UserDto,
  type UserRole,
  type UserStatus,
} from '@aura/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRoundIcon, PencilIcon, PlusIcon } from 'lucide-react';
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
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/shared/components/ui/select';
import { TableEmptyState } from '@/shared/components/TableEmptyState';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/components/ui/table';
import { Can, useSession } from '@/modules/auth';
import { adminFetch, ApiError } from '@/infrastructure/api/adminApi';

export function UsersPage() {
  const { data: session } = useSession();
  const queryClient = useQueryClient();

  const [createOpen, setCreateOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<UserRole>('operator');

  const [editTarget, setEditTarget] = useState<UserDto | null>(null);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('operator');

  const [secretModal, setSecretModal] = useState<{ title: string; description: string; value: string } | null>(null);

  const usersQuery = useQuery({
    queryKey: ['users'],
    queryFn: () => adminFetch<PaginatedResponse<UserDto>>('/users'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      adminFetch<CreateUserResponse>('/users', {
        method: 'POST',
        body: JSON.stringify({ email, name, role }),
      }),
    onSuccess: (res) => {
      setCreateOpen(false);
      setEmail('');
      setName('');
      setRole('operator');
      void queryClient.invalidateQueries({ queryKey: ['users'] });
      if (res.generatedPassword) {
        setSecretModal({
          title: 'Operator created',
          description: `Initial password generated for ${res.user.email}.`,
          value: res.generatedPassword,
        });
      }
    },
  });

  const updateMutation = useMutation({
    mutationFn: (vars: { id: string; name?: string; role?: UserRole; status?: UserStatus }) =>
      adminFetch<UserDto>(`/users/${vars.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          ...(vars.name !== undefined ? { name: vars.name } : {}),
          ...(vars.role !== undefined ? { role: vars.role } : {}),
          ...(vars.status !== undefined ? { status: vars.status } : {}),
        }),
      }),
    onSuccess: () => {
      setEditTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['users'] });
    },
  });

  const openEditDialog = (user: UserDto) => {
    setEditTarget(user);
    setEditName(user.name);
    setEditRole(user.role);
    updateMutation.reset();
  };

  const resetPasswordMutation = useMutation({
    mutationFn: (user: UserDto) =>
      adminFetch<ResetPasswordResponse>(`/users/${user.id}/password`, {
        method: 'POST',
        body: JSON.stringify({}),
      }),
    onSuccess: (res) => {
      if (res.generatedPassword) {
        setSecretModal({
          title: 'Password reset',
          description: `New one-time password for ${res.user.email}. Existing sessions have been revoked.`,
          value: res.generatedPassword,
        });
      }
    },
  });

  const handleCreate = (event: FormEvent) => {
    event.preventDefault();
    createMutation.mutate();
  };

  const handleEdit = (event: FormEvent) => {
    event.preventDefault();
    if (!editTarget) {
      return;
    }
    const isSelfEdit = editTarget.id === session?.user.id;
    updateMutation.mutate({
      id: editTarget.id,
      name: editName.trim(),
      ...(isSelfEdit ? {} : { role: editRole }),
    });
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <header className="flex items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Operators</h1>
          <p className="text-sm text-muted-foreground">
            Manage dashboard accounts, roles, and active status. Role or status changes revoke all open sessions.
          </p>
        </div>
        <Can capability="users:manage">
          <Button type="button" onClick={() => setCreateOpen(true)}>
            <PlusIcon data-icon="inline-start" />
            New operator
          </Button>
        </Can>
      </header>

      {(updateMutation.isError || resetPasswordMutation.isError) && (
        <Alert variant="destructive">
          <AlertTitle>Action failed</AlertTitle>
          <AlertDescription>
            {updateMutation.error instanceof ApiError
              ? updateMutation.error.message
              : resetPasswordMutation.error instanceof ApiError
                ? resetPasswordMutation.error.message
                : 'Operator update failed.'}
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Accounts</CardTitle>
          <CardDescription>Self role/status modification and removing the last active admin are blocked.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(usersQuery.data?.items ?? []).length === 0 ? (
                <TableEmptyState
                  colSpan={5}
                  title="No operator accounts found"
                  description="Create an operator or viewer account to grant console access."
                />
              ) : (
                (usersQuery.data?.items ?? []).map((user) => {
                const isSelf = user.id === session?.user.id;
                return (
                  <TableRow key={user.id}>
                    <TableCell className="font-medium">
                      {user.name} {isSelf && <Badge variant="outline">You</Badge>}
                    </TableCell>
                    <TableCell className="font-mono text-xs">{user.email}</TableCell>
                    <TableCell>
                      <Badge variant="secondary">{user.role}</Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={user.status === 'active' ? 'default' : 'destructive'}>{user.status}</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Can capability="users:manage">
                        <div className="flex justify-end gap-2">
                          <Button type="button" variant="outline" size="sm" onClick={() => openEditDialog(user)}>
                            <PencilIcon data-icon="inline-start" />
                            Edit
                          </Button>
                          <Button
                            type="button"
                            variant={user.status === 'active' ? 'destructive' : 'outline'}
                            size="sm"
                            disabled={isSelf || updateMutation.isPending}
                            onClick={() =>
                              updateMutation.mutate({
                                id: user.id,
                                status: user.status === 'active' ? 'disabled' : 'active',
                              })
                            }
                          >
                            {user.status === 'active' ? 'Disable' : 'Enable'}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={resetPasswordMutation.isPending}
                            onClick={() => resetPasswordMutation.mutate(user)}
                          >
                            <KeyRoundIcon data-icon="inline-start" />
                            Reset password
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
          <DialogHeader>
            <DialogTitle>New operator</DialogTitle>
            <DialogDescription>A 32-character unambiguous password will be generated and shown once.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="flex flex-col gap-4">
            {createMutation.isError && (
              <Alert variant="destructive">
                <AlertTitle>Unable to create operator</AlertTitle>
                <AlertDescription>
                  {createMutation.error instanceof ApiError ? createMutation.error.message : 'Creation failed.'}
                </AlertDescription>
              </Alert>
            )}
            <div className="flex flex-col gap-2">
              <Label htmlFor="op-name">Name</Label>
              <Input id="op-name" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="op-email">Email</Label>
              <Input id="op-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="op-role">Role</Label>
              <Select value={role} onValueChange={(val) => setRole(val as UserRole)}>
                <SelectTrigger id="op-role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {USER_ROLES.map((r) => (
                      <SelectItem key={r} value={r}>
                        {r}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending ? 'Creating…' : 'Create operator'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={editTarget !== null} onOpenChange={(next) => (!next ? setEditTarget(null) : undefined)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit operator {editTarget?.email}</DialogTitle>
            <DialogDescription>
              Changing an operator&apos;s role revokes all active browser sessions for that account.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEdit} className="flex flex-col gap-4">
            {updateMutation.isError && (
              <Alert variant="destructive">
                <AlertTitle>Unable to update operator</AlertTitle>
                <AlertDescription>
                  {updateMutation.error instanceof ApiError ? updateMutation.error.message : 'Update failed.'}
                </AlertDescription>
              </Alert>
            )}
            <div className="flex flex-col gap-2">
              <Label htmlFor="edit-op-name">Name</Label>
              <Input
                id="edit-op-name"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="edit-op-role">Role</Label>
              <Select
                value={editRole}
                onValueChange={(val) => setEditRole(val as UserRole)}
                disabled={editTarget?.id === session?.user.id}
              >
                <SelectTrigger id="edit-op-role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {USER_ROLES.map((r) => (
                      <SelectItem key={r} value={r}>
                        {r}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              {editTarget?.id === session?.user.id && (
                <p className="text-xs text-muted-foreground">You cannot change your own role.</p>
              )}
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

      <OneTimeSecretDialog
        open={secretModal !== null}
        title={secretModal?.title ?? ''}
        description={secretModal?.description ?? ''}
        secretLabel="One-time password"
        secretValue={secretModal?.value ?? ''}
        onClose={() => setSecretModal(null)}
      />
    </div>
  );
}
