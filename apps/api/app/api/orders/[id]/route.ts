import { PERMISSIONS, UpdateSalesOrderInputSchema } from '@sanolet/contracts';
import { parseJsonBody, parseObjectIdParam } from '@/lib/validation';
import { jsonOk } from '@/middleware/security';
import { createPreflightHandler, withAuth } from '@/middleware/withAuth';
import { orderService } from '@/services/order.service';

export const runtime = 'nodejs';
export const OPTIONS = createPreflightHandler();

export const GET = withAuth<{ id: string }>({}, async (_request, ctx, params) => {
  const id = parseObjectIdParam(params.id, 'Invalid order identifier.');
  const order = await orderService.getOrderById(ctx.user, ctx.permissions, id);
  return jsonOk(order, { headers: ctx.securityHeaders });
});

export const PATCH = withAuth<{ id: string }>(
  { permission: PERMISSIONS.ORDERS_UPDATE },
  async (request, ctx, params) => {
    const id = parseObjectIdParam(params.id, 'Invalid order identifier.');
    const input = await parseJsonBody(request, UpdateSalesOrderInputSchema);
    const updated = await orderService.updateOrder(ctx.user, ctx.permissions, id, input);
    return jsonOk(updated, { headers: ctx.securityHeaders });
  },
);
