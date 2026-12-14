import { AuditLogListQuerySchema, PERMISSIONS } from '@rednex/contracts';
import { parseSearchQuery } from '@/lib/validation';
import { jsonOk } from '@/middleware/security';
import { createPreflightHandler, withAuth } from '@/middleware/withAuth';
import { auditService } from '@/services/audit.service';

export const runtime = 'nodejs';
export const OPTIONS = createPreflightHandler();

export const GET = withAuth({ permission: PERMISSIONS.AUDIT_READ }, async (request, ctx) => {
  const query = parseSearchQuery(request.url, AuditLogListQuerySchema);
  const result = await auditService.listLogs(query);
  return jsonOk(result.items, { meta: result.meta, headers: ctx.securityHeaders });
});
