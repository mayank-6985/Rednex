import { DashboardSummaryQuerySchema, PERMISSIONS } from '@sanolet/contracts';
import { parseSearchQuery } from '@/lib/validation';
import { jsonOk } from '@/middleware/security';
import { createPreflightHandler, withAuth } from '@/middleware/withAuth';
import { dashboardService } from '@/services/dashboard.service';

export const runtime = 'nodejs';
export const OPTIONS = createPreflightHandler();

export const GET = withAuth({ permission: PERMISSIONS.DASHBOARD_READ }, async (request, ctx) => {
  const query = parseSearchQuery(request.url, DashboardSummaryQuerySchema);
  const summary = await dashboardService.getSummary(ctx.user, query);
  return jsonOk(summary, { headers: ctx.securityHeaders });
});
