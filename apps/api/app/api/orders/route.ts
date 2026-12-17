import {
  CreateSalesOrderInputSchema,
  OrdersListQuerySchema,
  PERMISSIONS,
} from '@sanolet/contracts';
import { buildPaginationMeta } from '@/lib/queryHelpers';
import { parseJsonBody, parseSearchQuery } from '@/lib/validation';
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

export const POST = withAuth({ permission: PERMISSIONS.ORDERS_CREATE }, async (request, ctx) => {
  const input = await parseJsonBody(request, CreateSalesOrderInputSchema);
  const created = await orderService.createOrder(ctx.user, ctx.permissions, input);
  return jsonOk(created, { status: 201, headers: ctx.securityHeaders });
});
