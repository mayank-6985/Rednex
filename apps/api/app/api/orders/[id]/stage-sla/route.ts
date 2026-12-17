import { PERMISSIONS, UpdateOrderStageSlaInputSchema } from '@sanolet/contracts';
import { parseJsonBody, parseObjectIdParam } from '@/lib/validation';
import { jsonOk } from '@/middleware/security';
import { createPreflightHandler, withAuth } from '@/middleware/withAuth';
import { orderService } from '@/services/order.service';

export const runtime = 'nodejs';
export const OPTIONS = createPreflightHandler();

export const PATCH = withAuth<{ id: string }>(
  { permission: PERMISSIONS.WORKFLOW_MANAGE },
  async (request, ctx, params) => {
    const id = parseObjectIdParam(params.id, 'Invalid order identifier.');
    const input = await parseJsonBody(request, UpdateOrderStageSlaInputSchema);
    const updated = await orderService.updateOrderStageSla(ctx.user, id, input);
    return jsonOk(updated, { headers: ctx.securityHeaders });
  },
);
