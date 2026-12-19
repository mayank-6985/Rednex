import { PERMISSIONS, UpdateOrderProcessFlowInputSchema } from '@sanolet/contracts';
import { parseJsonBody, parseObjectIdParam } from '@/lib/validation';
import { jsonOk } from '@/middleware/security';
import { createPreflightHandler, withAuth } from '@/middleware/withAuth';
import { orderService } from '@/services/order.service';

export const runtime = 'nodejs';
export const OPTIONS = createPreflightHandler();

export const PATCH = withAuth<{ id: string }>(
  { permission: PERMISSIONS.ORDERS_UPDATE },
  async (request, ctx, params) => {
    const id = parseObjectIdParam(params.id, 'Invalid order identifier.');
    const input = await parseJsonBody(request, UpdateOrderProcessFlowInputSchema);
    const updated = await orderService.updateOrderProcessFlow(ctx.user, ctx.permissions, id, input);
    return jsonOk(updated, { headers: ctx.securityHeaders });
  },
);
