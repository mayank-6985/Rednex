import { OrdersListQuerySchema } from '@rednex/contracts';
import { buildPaginationMeta } from '@/lib/queryHelpers';
import { parseSearchQuery } from '@/lib/validation';
import { jsonOk } from '@/middleware/security';
import { createPreflightHandler, withAuth } from '@/middleware/withAuth';
import { orderService } from '@/services/order.service';

export const runtime = 'nodejs';
export const OPTIONS = createPreflightHandler();

export const GET = withAuth({}, async (request, ctx) => {
  const query = parseSearchQuery(request.url, OrdersListQuerySchema);
  const result = await orderService.listOrders(ctx.user, ctx.permissions, query);
  return jsonOk(result.items, {
    meta: buildPaginationMeta(query.page, query.limit, result.total),
    headers: ctx.securityHeaders,
  });
});
