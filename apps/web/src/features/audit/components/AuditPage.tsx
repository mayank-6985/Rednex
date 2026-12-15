import { type AuditTargetResource, humanizeLabel, PERMISSIONS } from '@rednex/contracts';
import { History, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { useAuth, usePermission } from '@/features/auth/hooks/useAuth';
import { useAuditLogs } from '../hooks/useAuditLogs';
import { Button } from '@/shared/components/ui/Button';
import { Badge, Card, Select, Skeleton } from '@/shared/components/ui/primitives';
import { formatDateTime, mapErrorMessage } from '@/shared/lib/utils';

export function AuditPage() {
  const { isLoading: authLoading } = useAuth();
  const canRead = usePermission(PERMISSIONS.AUDIT_READ);
  const [resourceFilter, setResourceFilter] = useState<string>('');
  const [page, setPage] = useState(1);

  const query = useAuditLogs(
    {
      page,
      limit: 20,
      targetResource: (resourceFilter || undefined) as AuditTargetResource | undefined,
    },
    !authLoading && canRead,
  );

  if (authLoading) {
    return <Skeleton className="h-64 w-full rounded-2xl" />;
  }

  if (!canRead) {
    return (
      <Card role="alert" className="mx-auto max-w-lg p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-warning-soft text-warning">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-lg font-semibold text-ink">Access Restricted</h1>
        <p className="mt-1.5 text-sm text-ink-muted">
          Only administrators with audit access can review change history.
        </p>
      </Card>
    );
  }

  const items = query.data?.items ?? [];
  const meta = query.data?.meta;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Audit Trail</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Append-only log of user, role, permission, and workflow sequence changes.
          </p>
        </div>

        <Select
          aria-label="Filter audit logs by resource"
          value={resourceFilter}
          onChange={(e) => {
            setResourceFilter(e.target.value);
            setPage(1);
          }}
          className="w-44"
        >
          <option value="">All Resources</option>
          <option value="user">Users</option>
          <option value="role">Roles</option>
          <option value="stage">Workflow Stages</option>
          <option value="order">Order SLA</option>
          <option value="product">Product Master</option>
        </Select>
      </div>

      <Card className="overflow-hidden">
        {query.isLoading ? (
          <div className="space-y-3 p-5">
            {[0, 1, 2].map((idx) => (
              <Skeleton key={idx} className="h-14 w-full rounded-xl" />
            ))}
          </div>
        ) : query.isError ? (
          <div role="alert" className="p-6 text-sm text-danger">
            {mapErrorMessage(query.error)}
          </div>
        ) : items.length === 0 ? (
          <div className="p-12 text-center">
            <History className="mx-auto h-8 w-8 text-ink-subtle" />
            <p className="mt-2 text-sm font-medium text-ink">No audit entries found</p>
          </div>
        ) : (
          <div className="rdx-scroll overflow-x-auto">
            <table aria-label="Audit trail" className="w-full text-left text-sm">
              <thead className="border-b border-border-subtle bg-surface-subtle/70 text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
                <tr>
                  <th className="px-5 py-3">Timestamp</th>
                  <th className="px-5 py-3">Actor</th>
                  <th className="px-5 py-3">Action</th>
                  <th className="px-5 py-3">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {items.map((entry) => (
                  <tr key={entry.id} className="hover:bg-surface-subtle/60">
                    <td className="px-5 py-3.5 font-mono text-xs text-ink-muted font-tabular whitespace-nowrap">
                      {formatDateTime(entry.timestamp)}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <p className="font-medium text-ink">{entry.actorName}</p>
                      <p className="text-xs text-ink-subtle">{entry.actorEmail}</p>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <Badge className="border-primary-border bg-primary-soft text-primary">
                        {humanizeLabel(entry.action)}
                      </Badge>
                    </td>
                    <td className="px-5 py-3.5 text-ink-muted">{entry.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {meta && meta.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-border-subtle px-5 py-3 text-xs text-ink-muted">
            <span>
              Page {meta.page} of {meta.totalPages} ({meta.total} events)
            </span>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={meta.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={meta.page >= meta.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
