import { zodResolver } from '@hookform/resolvers/zod';
import {
  type CreateUserRequest,
  CreateUserRequestSchema,
  PERMISSIONS,
  type PlantScope,
  type RoleDto,
  UpdateUserRequestSchema,
  type UserDto,
  type UserSortBy,
} from '@sanolet/contracts';
import type { z } from 'zod';
import * as TabsPrimitive from '@radix-ui/react-tabs';
import { type ColumnDef, flexRender, getCoreRowModel, useReactTable } from '@tanstack/react-table';
import {
  AlertCircle,
  ArrowUpDown,
  Check,
  Copy,
  Edit2,
  KeyRound,
  Plus,
  Search,
  ShieldAlert,
  UserCheck,
  UserX,
} from 'lucide-react';
import { memo, useCallback, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useAuth, usePermission } from '@/features/auth/hooks/useAuth';
import { RolesMatrixPanel } from '@/features/roles/components/RolesMatrixPanel';
import { useRoles } from '@/features/roles/hooks/useRoles';
import {
  useCreateUser,
  useResetUserPassword,
  useToggleUserStatus,
  useUpdateUser,
  useUsers,
  useUsersFilterParams,
} from '../hooks/useUsers';
import { Button } from '@/shared/components/ui/Button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/shared/components/ui/Dialog';
import { Badge, Card, Input, Select, Skeleton } from '@/shared/components/ui/primitives';
import { useToast } from '@/shared/components/ui/Toast';
import { cn, mapErrorMessage } from '@/shared/lib/utils';

interface UserRowProps {
  user: UserDto;
  isSelf: boolean;
  canUpdate: boolean;
  canDeactivate: boolean;
  canReset: boolean;
  onEdit: (u: UserDto) => void;
  onToggleStatus: (u: UserDto) => void;
  onResetPassword: (u: UserDto) => void;
}

const UserTableRow = memo(function UserTableRow({
  user,
  isSelf,
  canUpdate,
  canDeactivate,
  canReset,
  onEdit,
  onToggleStatus,
  onResetPassword,
}: UserRowProps) {
  return (
    <tr className="border-b border-border-subtle last:border-b-0 hover:bg-surface-subtle/60">
      <td className="px-5 py-3.5 whitespace-nowrap">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-ink">{user.name}</span>
          {isSelf && (
            <Badge className="border-border-subtle bg-surface-subtle text-ink-subtle">You</Badge>
          )}
        </div>
        <p className="text-xs text-ink-subtle">{user.email}</p>
      </td>
      <td className="px-5 py-3.5 text-sm text-ink-muted whitespace-nowrap">{user.roleName}</td>
      <td className="px-5 py-3.5 whitespace-nowrap">
        <Badge className="border-border-subtle bg-surface-subtle text-ink-muted">
          {user.plantScope === 'All' ? 'All Plants' : `${user.plantScope} Plant`}
        </Badge>
      </td>
      <td className="px-5 py-3.5 whitespace-nowrap">
        <Badge
          className={
            user.status === 'active'
              ? 'border-success-border bg-success-soft text-success'
              : 'border-border-subtle bg-surface-subtle text-ink-subtle'
          }
        >
          {user.status === 'active' ? 'Active' : 'Inactive'}
        </Badge>
      </td>
      <td className="px-5 py-3.5 text-right whitespace-nowrap">
        <div className="inline-flex items-center gap-1">
          {canUpdate && (
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Edit ${user.name}`}
              onClick={() => onEdit(user)}
            >
              <Edit2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Edit</span>
            </Button>
          )}
          {canReset && (
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Reset password for ${user.name}`}
              onClick={() => onResetPassword(user)}
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          )}
          {canDeactivate && (
            <Button
              variant={user.status === 'active' ? 'dangerOutline' : 'secondary'}
              size="sm"
              onClick={() => onToggleStatus(user)}
            >
              {user.status === 'active' ? (
                <>
                  <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Deactivate</span>
                </>
              ) : (
                <>
                  <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Reactivate</span>
                </>
              )}
            </Button>
          )}
        </div>
      </td>
    </tr>
  );
});

const UserMobileCard = memo(function UserMobileCard({
  user,
  isSelf,
  canUpdate,
  canDeactivate,
  canReset,
  onEdit,
  onToggleStatus,
  onResetPassword,
}: UserRowProps) {
  return (
    <article className="border-b border-border-subtle p-4 space-y-3 last:border-b-0">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <p className="truncate font-semibold text-ink">{user.name}</p>
            {isSelf && (
              <Badge className="border-border-subtle bg-surface-subtle text-ink-subtle">You</Badge>
            )}
          </div>
          <p className="truncate text-xs text-ink-subtle">{user.email}</p>
        </div>
        <Badge
          className={
            user.status === 'active'
              ? 'border-success-border bg-success-soft text-success'
              : 'border-border-subtle bg-surface-subtle text-ink-subtle'
          }
        >
          {user.status === 'active' ? 'Active' : 'Inactive'}
        </Badge>
      </div>
      <div className="flex flex-wrap gap-2 text-xs text-ink-muted">
        <span className="font-medium text-ink">{user.roleName}</span>
        <span>&middot;</span>
        <span>{user.plantScope === 'All' ? 'All Plants' : `${user.plantScope} Plant`}</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {canUpdate && (
          <Button variant="secondary" size="md" onClick={() => onEdit(user)}>
            <Edit2 className="h-3.5 w-3.5" /> Edit
          </Button>
        )}
        {canReset && (
          <Button
            variant="secondary"
            size="md"
            aria-label={`Reset password for ${user.name}`}
            onClick={() => onResetPassword(user)}
          >
            <KeyRound className="h-3.5 w-3.5" /> Reset
          </Button>
        )}
        {canDeactivate && (
          <Button
            variant={user.status === 'active' ? 'dangerOutline' : 'secondary'}
            size="md"
            onClick={() => onToggleStatus(user)}
          >
            {user.status === 'active' ? 'Deactivate' : 'Reactivate'}
          </Button>
        )}
      </div>
    </article>
  );
});

function CreateUserDialog({
  open,
  onOpenChange,
  roles,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  roles: RoleDto[];
  onCreated: (name: string, temporaryPassword: string) => void;
}) {
  const createMutation = useCreateUser();
  const [formError, setFormError] = useState<string | null>(null);

  type CreateUserFormInput = z.input<typeof CreateUserRequestSchema>;
  const form = useForm<CreateUserFormInput, unknown, CreateUserRequest>({
    resolver: zodResolver(CreateUserRequestSchema),
    // Never default new users to the first role (Admin); require explicit selection.
    defaultValues: { name: '', email: '', roleId: '', plantScope: 'All' },
  });

  const handleSubmit = (values: CreateUserRequest) => {
    setFormError(null);
    createMutation.mutate(values, {
      onSuccess: (res) => {
        form.reset({ name: '', email: '', roleId: '', plantScope: 'All' });
        onOpenChange(false);
        onCreated(res.user.name, res.temporaryPassword);
      },
      onError: (err) => setFormError(mapErrorMessage(err)),
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>Create User</DialogTitle>
        <DialogDescription>
          Provision an individual account. A one-time temporary password will be issued and must be
          changed on first sign in.
        </DialogDescription>

        {formError && (
          <div
            role="alert"
            className="mt-4 flex items-center gap-2 rounded-xl border border-danger-border bg-danger-soft px-3.5 py-2.5 text-sm text-danger"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <form
          onSubmit={(e) => void form.handleSubmit(handleSubmit)(e)}
          className="mt-5 space-y-4"
          noValidate
        >
          <div className="space-y-1.5">
            <label htmlFor="create-name" className="block text-xs font-semibold text-ink">
              Full name
            </label>
            <Input id="create-name" {...form.register('name')} placeholder="Dr. Kavya Rao" />
            {form.formState.errors.name && (
              <p className="text-xs text-danger">{form.formState.errors.name.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="create-email" className="block text-xs font-semibold text-ink">
              Email address
            </label>
            <Input
              id="create-email"
              type="email"
              {...form.register('email')}
              placeholder="kavya.rao@sanolet.com"
            />
            {form.formState.errors.email && (
              <p className="text-xs text-danger">{form.formState.errors.email.message}</p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="create-role" className="block text-xs font-semibold text-ink">
                Role
              </label>
              <Select id="create-role" {...form.register('roleId')}>
                <option value="">Select role...</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </Select>
              {form.formState.errors.roleId && (
                <p className="text-xs text-danger">{form.formState.errors.roleId.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="create-plant" className="block text-xs font-semibold text-ink">
                Plant scope
              </label>
              <Select id="create-plant" {...form.register('plantScope')}>
                <option value="All">All Plants</option>
                <option value="Beta">Beta Plant</option>
                <option value="General">General Plant</option>
              </Select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" size="sm" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={createMutation.isPending}>
              {createMutation.isPending ? 'Creating...' : 'Create User'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditUserDialog({
  user,
  onClose,
  roles,
  onSaved,
}: {
  user: UserDto | null;
  onClose: () => void;
  roles: RoleDto[];
  onSaved: (name: string) => void;
}) {
  const updateMutation = useUpdateUser();
  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [roleId, setRoleId] = useState(user?.roleId ?? '');
  const [plantScope, setPlantScope] = useState<PlantScope>(user?.plantScope ?? 'All');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!user) return null;

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMsg(null);
    const parsed = UpdateUserRequestSchema.safeParse({
      name: name.trim(),
      email: email.trim(),
      roleId: roleId || undefined,
      plantScope,
      version: user.version,
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Please check user details.');
      return;
    }
    updateMutation.mutate(
      {
        userId: user.id,
        payload: parsed.data,
      },
      {
        onSuccess: (updated) => {
          onClose();
          onSaved(updated.name);
        },
        onError: (err) => setErrorMsg(mapErrorMessage(err)),
      },
    );
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogTitle>Edit User</DialogTitle>
        <DialogDescription>
          Update account details for {user.email}. Role changes take effect immediately.
        </DialogDescription>

        {errorMsg && (
          <div
            role="alert"
            className="mt-4 flex items-center gap-2 rounded-xl border border-danger-border bg-danger-soft px-3.5 py-2.5 text-sm text-danger"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
          <div className="space-y-1.5">
            <label htmlFor="edit-name" className="block text-xs font-semibold text-ink">
              Full name
            </label>
            <Input id="edit-name" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="edit-email" className="block text-xs font-semibold text-ink">
              Email address
            </label>
            <Input
              id="edit-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="edit-role" className="block text-xs font-semibold text-ink">
                Role
              </label>
              <Select id="edit-role" value={roleId} onChange={(e) => setRoleId(e.target.value)}>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="edit-plant" className="block text-xs font-semibold text-ink">
                Plant scope
              </label>
              <Select
                id="edit-plant"
                value={plantScope}
                onChange={(e) => setPlantScope(e.target.value as PlantScope)}
              >
                <option value="All">All Plants</option>
                <option value="Beta">Beta Plant</option>
                <option value="General">General Plant</option>
              </Select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={updateMutation.isPending}>
              {updateMutation.isPending ? 'Saving...' : 'Save changes'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function UsersPage() {
  const { user: currentUser, isLoading: authLoading } = useAuth();
  const { toast } = useToast();
  const canReadUsers = usePermission(PERMISSIONS.USERS_READ);
  const canCreate = usePermission(PERMISSIONS.USERS_CREATE);
  const canUpdate = usePermission(PERMISSIONS.USERS_UPDATE);
  const canDeactivate = usePermission(PERMISSIONS.USERS_DEACTIVATE);
  const canReset = usePermission(PERMISSIONS.USERS_PASSWORD_RESET);
  const canReadRoles = usePermission(PERMISSIONS.ROLES_READ);

  const filterParams = useUsersFilterParams();
  const usersQuery = useUsers(filterParams.query, !authLoading && canReadUsers);
  const rolesQuery = useRoles(!authLoading && (canReadUsers || canReadRoles));
  const toggleStatusMutation = useToggleUserStatus();
  const resetPasswordMutation = useResetUserPassword();

  const [createOpen, setCreateOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserDto | null>(null);
  const [tempSecret, setTempSecret] = useState<{ name: string; password: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const handleToggleStatus = useCallback(
    (target: UserDto) => {
      const nextStatus = target.status === 'active' ? 'inactive' : 'active';
      toggleStatusMutation.mutate(
        { userId: target.id, status: nextStatus },
        {
          onSuccess: (updated) => {
            toast.success(
              `${updated.name} is now ${updated.status === 'active' ? 'active' : 'inactive'}.`,
            );
          },
          onError: (err) => toast.error(mapErrorMessage(err)),
        },
      );
    },
    [toggleStatusMutation, toast],
  );

  const handleResetPassword = useCallback(
    (target: UserDto) => {
      resetPasswordMutation.mutate(target.id, {
        onSuccess: (res) => {
          setCopied(false);
          setTempSecret({ name: target.name, password: res.temporaryPassword });
          toast.success(`Issued a temporary password for ${target.name}.`);
        },
        onError: (err) => toast.error(mapErrorMessage(err)),
      });
    },
    [resetPasswordMutation, toast],
  );

  const handleEdit = useCallback((u: UserDto) => setEditingUser(u), []);

  // Memoize table columns so TanStack Table does not recreate headers on filter typing.
  const columns = useMemo<ColumnDef<UserDto>[]>(
    () => [
      { id: 'name', header: 'User' },
      { id: 'role', header: 'Role' },
      { id: 'plant', header: 'Plant' },
      { id: 'status', header: 'Status' },
      { id: 'actions', header: 'Actions' },
    ],
    [],
  );

  const items = usersQuery.data?.items ?? [];
  const meta = usersQuery.data?.meta;
  const roles = rolesQuery.data ?? [];

  const table = useReactTable({
    data: items,
    columns,
    getRowId: (row) => row.id,
    getCoreRowModel: getCoreRowModel(),
  });

  if (authLoading) {
    return <Skeleton className="h-64 w-full rounded-2xl" />;
  }

  if (!canReadUsers) {
    return (
      <Card role="alert" className="mx-auto max-w-lg p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-warning-soft text-warning">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-lg font-semibold text-ink">Access Restricted</h1>
        <p className="mt-1.5 text-sm text-ink-muted">
          You do not have permission to view User Management.
        </p>
      </Card>
    );
  }

  const copySecret = () => {
    if (!tempSecret) return;
    void navigator.clipboard?.writeText(tempSecret.password);
    setCopied(true);
    toast.info('Temporary password copied to clipboard.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Users &amp; Roles</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Individual accounts with server-enforced RBAC and instant session revocation.
          </p>
        </div>

        {canCreate && (
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> New User
          </Button>
        )}
      </div>

      <TabsPrimitive.Root defaultValue="users" className="space-y-4">
        <TabsPrimitive.List className="inline-flex rounded-xl border border-border-subtle bg-surface p-1">
          <TabsPrimitive.Trigger
            value="users"
            className="min-h-[38px] rounded-lg px-4 text-sm font-semibold text-ink-muted transition-all duration-150 ease-out active:scale-[0.97] data-[state=active]:bg-primary-soft data-[state=active]:text-primary cursor-pointer"
          >
            Users Directory
          </TabsPrimitive.Trigger>
          {canReadRoles && (
            <TabsPrimitive.Trigger
              value="roles"
              className="min-h-[38px] rounded-lg px-4 text-sm font-semibold text-ink-muted transition-all duration-150 ease-out active:scale-[0.97] data-[state=active]:bg-primary-soft data-[state=active]:text-primary cursor-pointer"
            >
              Roles &amp; Permissions
            </TabsPrimitive.Trigger>
          )}
        </TabsPrimitive.List>

        <TabsPrimitive.Content
          value="users"
          className="animate-[snl-enter_180ms_ease-out] space-y-4 focus:outline-none"
        >
          <Card className="overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-border-subtle p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1 sm:max-w-sm">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle"
                  aria-hidden="true"
                />
                <Input
                  type="search"
                  aria-label="Search users"
                  placeholder="Search name or email..."
                  value={filterParams.searchInput}
                  onChange={(e) => filterParams.setSearchInput(e.target.value)}
                  className="pl-9"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Select
                  aria-label="Filter by role"
                  value={filterParams.query.roleId ?? ''}
                  onChange={(e) => filterParams.setRoleId(e.target.value)}
                  className="w-44"
                >
                  <option value="">All Roles</option>
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </Select>
                <Select
                  aria-label="Filter by status"
                  value={filterParams.query.status ?? ''}
                  onChange={(e) => filterParams.setStatus(e.target.value)}
                  className="w-36"
                >
                  <option value="">All Status</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </Select>
                {(filterParams.searchInput ||
                  filterParams.query.roleId ||
                  filterParams.query.status) && (
                  <Button variant="secondary" size="sm" onClick={filterParams.resetFilters}>
                    Reset filters
                  </Button>
                )}
              </div>
            </div>

            {usersQuery.isLoading ? (
              <div className="space-y-3 p-5">
                {[0, 1, 2, 3].map((idx) => (
                  <Skeleton key={idx} className="h-14 w-full rounded-xl" />
                ))}
              </div>
            ) : usersQuery.isError ? (
              <div role="alert" className="p-6 text-sm text-danger">
                {mapErrorMessage(usersQuery.error)}
              </div>
            ) : items.length === 0 ? (
              <div className="px-5 py-12 text-center text-sm text-ink-subtle">
                No users match your current filters.
              </div>
            ) : (
              <>
                <div className="snl-scroll hidden overflow-x-auto md:block">
                  <table aria-label="Users directory" className="w-full text-left text-sm">
                    <thead className="border-b border-border-subtle bg-surface-subtle/70 text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
                      {table.getHeaderGroups().map((hg) => (
                        <tr key={hg.id}>
                          {hg.headers.map((header) => {
                            const sortableKey =
                              header.id === 'name' || header.id === 'status'
                                ? (header.id as UserSortBy)
                                : null;
                            return (
                              <th
                                key={header.id}
                                scope="col"
                                className={cn('px-5 py-3', header.id === 'actions' && 'text-right')}
                              >
                                {sortableKey ? (
                                  <button
                                    type="button"
                                    onClick={() => filterParams.toggleSort(sortableKey)}
                                    className="inline-flex items-center gap-1 uppercase transition-all duration-150 ease-out hover:text-ink active:scale-95 cursor-pointer"
                                  >
                                    {flexRender(
                                      header.column.columnDef.header,
                                      header.getContext(),
                                    )}
                                    <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                                  </button>
                                ) : (
                                  flexRender(header.column.columnDef.header, header.getContext())
                                )}
                              </th>
                            );
                          })}
                        </tr>
                      ))}
                    </thead>
                    <tbody>
                      {table.getRowModel().rows.map((row) => (
                        <UserTableRow
                          key={row.id}
                          user={row.original}
                          isSelf={currentUser?.id === row.original.id}
                          canUpdate={canUpdate}
                          canDeactivate={canDeactivate}
                          canReset={canReset}
                          onEdit={handleEdit}
                          onToggleStatus={handleToggleStatus}
                          onResetPassword={handleResetPassword}
                        />
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="md:hidden">
                  {items.map((u) => (
                    <UserMobileCard
                      key={u.id}
                      user={u}
                      isSelf={currentUser?.id === u.id}
                      canUpdate={canUpdate}
                      canDeactivate={canDeactivate}
                      canReset={canReset}
                      onEdit={handleEdit}
                      onToggleStatus={handleToggleStatus}
                      onResetPassword={handleResetPassword}
                    />
                  ))}
                </div>
              </>
            )}

            {meta && meta.totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-border-subtle px-5 py-3 text-xs text-ink-muted">
                <span>
                  Page {meta.page} of {meta.totalPages} ({meta.total} users)
                </span>
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={meta.page <= 1}
                    onClick={() => filterParams.setPage(Math.max(1, meta.page - 1))}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={meta.page >= meta.totalPages}
                    onClick={() => filterParams.setPage(meta.page + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </Card>
        </TabsPrimitive.Content>

        {canReadRoles && (
          <TabsPrimitive.Content
            value="roles"
            className="animate-[snl-enter_180ms_ease-out] focus:outline-none"
          >
            <RolesMatrixPanel />
          </TabsPrimitive.Content>
        )}
      </TabsPrimitive.Root>

      <CreateUserDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        roles={roles}
        onCreated={(name, temporaryPassword) => {
          setCopied(false);
          setTempSecret({ name, password: temporaryPassword });
          toast.success(`Created user ${name}.`);
        }}
      />

      {editingUser && (
        <EditUserDialog
          key={`${editingUser.id}-${editingUser.version}`}
          user={editingUser}
          onClose={() => setEditingUser(null)}
          roles={roles}
          onSaved={(name) => toast.success(`Updated ${name}.`)}
        />
      )}

      <Dialog open={Boolean(tempSecret)} onOpenChange={(open) => !open && setTempSecret(null)}>
        <DialogContent>
          <DialogTitle>One-Time Temporary Password</DialogTitle>
          <DialogDescription>
            Share this securely with <span className="font-semibold">{tempSecret?.name}</span>. It
            will not be shown again once closed, and they must change it upon first login.
          </DialogDescription>
          <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-primary-border bg-primary-soft px-4 py-3">
            <code
              data-testid="temp-password-value"
              className="font-mono text-sm font-semibold text-primary break-all"
            >
              {tempSecret?.password}
            </code>
            <Button variant="secondary" size="sm" onClick={copySecret}>
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </Button>
          </div>
          <div className="mt-5 flex justify-end">
            <Button size="sm" onClick={() => setTempSecret(null)}>
              Done
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
