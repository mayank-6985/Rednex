import { zodResolver } from '@hookform/resolvers/zod';
import {
  type CreateRoleRequest,
  CreateRoleRequestSchema,
  getProcessReadPermission,
  getProcessUpdatePermission,
  type PermissionCatalogGroupDto,
  PERMISSIONS,
  type RoleDto,
} from '@sanolet/contracts';
import type { z } from 'zod';
import { Lock, Plus, Shield } from 'lucide-react';
import { memo, useCallback, useMemo, useState } from 'react';
import { useForm, useWatch, type Control } from 'react-hook-form';
import { usePermission } from '@/features/auth/hooks/useAuth';
import { useCreateRole, usePermissionCatalog, useRoles, useUpdateRole } from '../hooks/useRoles';
import { Button } from '@/shared/components/ui/Button';
import { Checkbox } from '@/shared/components/ui/Checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/shared/components/ui/Dialog';
import { Badge, Card, Input, Skeleton } from '@/shared/components/ui/primitives';
import { useToast } from '@/shared/components/ui/Toast';
import { cn, mapErrorMessage } from '@/shared/lib/utils';

type CreateRoleFormInput = z.input<typeof CreateRoleRequestSchema>;

function applyMatrixPermissionChange(
  current: readonly string[],
  groupKey: string,
  resource: string,
  action: string,
  code: string,
  checked: boolean,
): string[] {
  const next = new Set(current);
  if (checked) {
    next.add(code);
    if (groupKey === 'processes' && action === 'update') {
      next.add(getProcessReadPermission(resource));
    }
  } else {
    next.delete(code);
    if (groupKey === 'processes' && action === 'read') {
      next.delete(getProcessUpdatePermission(resource));
    }
  }
  return Array.from(next);
}

const CreateRolePermissionsField = memo(function CreateRolePermissionsField({
  control,
  catalog,
  onChange,
}: {
  control: Control<CreateRoleFormInput>;
  catalog: PermissionCatalogGroupDto[];
  onChange: (next: string[]) => void;
}) {
  const rawWatchedPerms = useWatch({ control, name: 'permissions' });
  const watchedPerms = useMemo(() => rawWatchedPerms ?? [], [rawWatchedPerms]);
  const permSet = useMemo(() => new Set(watchedPerms), [watchedPerms]);

  return (
    <div className="snl-scroll max-h-56 space-y-3 overflow-y-auto rounded-xl border border-border-subtle p-3">
      {catalog.map((group) => (
        <div key={group.groupKey} className="space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
            {group.groupLabel}
          </p>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {group.items.map((item) => {
              const checked = permSet.has(item.code);
              const id = `new-role-${item.code}`;
              return (
                <label
                  key={item.code}
                  htmlFor={id}
                  className="flex min-h-[36px] items-center gap-2 text-xs text-ink cursor-pointer"
                >
                  <Checkbox
                    id={id}
                    checked={checked}
                    onCheckedChange={(val) => {
                      const next = applyMatrixPermissionChange(
                        watchedPerms,
                        group.groupKey,
                        item.resource,
                        item.action,
                        item.code,
                        val === true,
                      );
                      onChange(next);
                    }}
                  />
                  <span>{item.label}</span>
                </label>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
});

export function RolesMatrixPanel() {
  const { toast } = useToast();
  const canManageRoles = usePermission(PERMISSIONS.ROLES_MANAGE);
  const rolesQuery = useRoles(true);
  const catalogQuery = usePermissionCatalog(true);
  const createRoleMutation = useCreateRole();
  const updateRoleMutation = useUpdateRole();

  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [draftPerms, setDraftPerms] = useState<string[] | null>(null);

  const roles = useMemo(() => rolesQuery.data ?? [], [rolesQuery.data]);
  const catalog = catalogQuery.data ?? [];

  const activeRole = useMemo<RoleDto | undefined>(() => {
    if (!roles.length) return undefined;
    return roles.find((r) => r.id === selectedRoleId) ?? roles[0];
  }, [roles, selectedRoleId]);

  const effectiveDraft = useMemo(() => {
    if (!activeRole) return new Set<string>();
    if (selectedRoleId === activeRole.id && draftPerms !== null) return new Set(draftPerms);
    return new Set(activeRole.permissions);
  }, [activeRole, selectedRoleId, draftPerms]);

  const selectRole = useCallback((role: RoleDto) => {
    setSelectedRoleId(role.id);
    setDraftPerms(null);
  }, []);

  const isAdminProtected = activeRole?.isSystem && activeRole.key === 'admin';

  const handleTogglePermission = useCallback(
    (groupKey: string, resource: string, action: string, code: string, checked: boolean) => {
      if (!activeRole || isAdminProtected || !canManageRoles) return;
      const base =
        selectedRoleId === activeRole.id && draftPerms !== null
          ? draftPerms
          : activeRole.permissions;
      setSelectedRoleId(activeRole.id);
      setDraftPerms(applyMatrixPermissionChange(base, groupKey, resource, action, code, checked));
    },
    [activeRole, isAdminProtected, canManageRoles, selectedRoleId, draftPerms],
  );

  const handleSaveRole = () => {
    if (!activeRole || isAdminProtected) return;
    updateRoleMutation.mutate(
      {
        roleId: activeRole.id,
        payload: {
          permissions: Array.from(effectiveDraft),
          description: activeRole.description,
        },
      },
      {
        onSuccess: (updated) => {
          setDraftPerms(updated.permissions);
          toast.success(`Saved permissions for ${updated.name}.`);
        },
        onError: (err) => toast.error(mapErrorMessage(err)),
      },
    );
  };

  const form = useForm<CreateRoleFormInput, unknown, CreateRoleRequest>({
    resolver: zodResolver(CreateRoleRequestSchema),
    defaultValues: { name: '', description: '', permissions: [] },
  });

  const handleCreatePermissionsChange = useCallback(
    (next: string[]) => {
      form.setValue('permissions', next);
    },
    [form],
  );

  const submitCreateRole = (values: CreateRoleRequest) => {
    createRoleMutation.mutate(values, {
      onSuccess: (created) => {
        setCreateOpen(false);
        form.reset();
        setSelectedRoleId(created.id);
        setDraftPerms(created.permissions);
        toast.success(`Created custom role "${created.name}".`);
      },
      onError: (err) => toast.error(mapErrorMessage(err)),
    });
  };

  if (rolesQuery.isLoading || catalogQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-12 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-ink">Permission Matrix</h2>
          <p className="text-xs text-ink-subtle">
            Assign granular resource &times; action access. System Admin remains protected.
          </p>
        </div>
        {canManageRoles && (
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> New Custom Role
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="p-3 lg:col-span-4 space-y-1.5">
          {roles.map((role) => {
            const selected = activeRole?.id === role.id;
            return (
              <button
                key={role.id}
                type="button"
                onClick={() => selectRole(role)}
                className={cn(
                  'flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left transition-all duration-150 ease-out active:scale-[0.985] cursor-pointer',
                  selected
                    ? 'bg-primary-soft text-primary ring-1 ring-inset ring-primary-border'
                    : 'hover:bg-surface-subtle text-ink',
                )}
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{role.name}</p>
                  <p className="text-xs text-ink-subtle">
                    {role.userCount ?? 0} {role.userCount === 1 ? 'user' : 'users'} &middot;{' '}
                    {role.permissions.includes('*')
                      ? 'All permissions'
                      : `${role.permissions.length} perms`}
                  </p>
                </div>
                {role.isSystem && (
                  <Badge className="border-border-subtle bg-surface text-ink-subtle">System</Badge>
                )}
              </button>
            );
          })}
        </Card>

        <Card className="p-5 lg:col-span-8 space-y-5">
          {activeRole ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border-subtle pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <Shield className="h-4 w-4 text-primary" aria-hidden="true" />
                    <h3 className="text-base font-semibold text-ink">{activeRole.name}</h3>
                    {isAdminProtected && (
                      <Badge className="border-primary-border bg-primary-soft text-primary">
                        <Lock className="h-3 w-3" aria-hidden="true" /> Protected
                      </Badge>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-ink-muted">{activeRole.description}</p>
                </div>
                {canManageRoles && !isAdminProtected && (
                  <Button
                    size="sm"
                    onClick={handleSaveRole}
                    disabled={updateRoleMutation.isPending}
                  >
                    {updateRoleMutation.isPending ? 'Saving...' : 'Save permissions'}
                  </Button>
                )}
              </div>

              <div className="space-y-5">
                {!catalog.some((g) => g.groupKey === 'processes') && (
                  <p className="rounded-xl border border-dashed border-border-subtle bg-surface-subtle/40 px-3.5 py-2.5 text-xs text-ink-muted">
                    No active processes configured yet. Processes created in Process Builder appear
                    here automatically with per-stage View and Update permissions.
                  </p>
                )}
                {catalog.map((group) => (
                  <div key={group.groupKey} className="space-y-2.5">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-ink-subtle">
                      {group.groupLabel}
                    </h4>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {group.items.map((item) => {
                        const checked = effectiveDraft.has('*') || effectiveDraft.has(item.code);
                        const checkboxId = `role-perm-${activeRole.id}-${item.code}`;
                        return (
                          <label
                            key={item.code}
                            htmlFor={checkboxId}
                            className="flex min-h-[44px] items-center gap-2.5 rounded-xl border border-border-subtle bg-surface-subtle/50 px-3 py-2 text-sm text-ink cursor-pointer"
                          >
                            <Checkbox
                              id={checkboxId}
                              checked={checked}
                              disabled={!canManageRoles || Boolean(isAdminProtected)}
                              onCheckedChange={(val) =>
                                handleTogglePermission(
                                  group.groupKey,
                                  item.resource,
                                  item.action,
                                  item.code,
                                  val === true,
                                )
                              }
                            />
                            <span className="truncate font-medium">{item.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <p className="text-sm text-ink-subtle">Select a role to view permissions.</p>
          )}
        </Card>
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogTitle>Create Custom Role</DialogTitle>
          <DialogDescription>
            Define a new role name and select the permissions it grants.
          </DialogDescription>

          <form
            onSubmit={(e) => void form.handleSubmit(submitCreateRole)(e)}
            className="mt-5 space-y-4"
            noValidate
          >
            <div className="space-y-1.5">
              <label htmlFor="role-name" className="block text-xs font-semibold text-ink">
                Role name
              </label>
              <Input id="role-name" {...form.register('name')} placeholder="e.g. Plant Reviewer" />
              {form.formState.errors.name && (
                <p className="text-xs text-danger">{form.formState.errors.name.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="role-desc" className="block text-xs font-semibold text-ink">
                Description
              </label>
              <Input
                id="role-desc"
                {...form.register('description')}
                placeholder="Brief summary of responsibilities"
              />
            </div>

            <CreateRolePermissionsField
              control={form.control}
              catalog={catalog}
              onChange={handleCreatePermissionsChange}
            />

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" size="sm" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={createRoleMutation.isPending}>
                {createRoleMutation.isPending ? 'Creating...' : 'Create role'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
