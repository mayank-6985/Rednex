import { UpdateOrderStageInputSchema } from '@sanolet/contracts';
import { parseJsonBody, parseObjectIdParam } from '@/lib/validation';
import { jsonOk } from '@/middleware/security';
import { createPreflightHandler, withAuth } from '@/middleware/withAuth';
import { orderService } from '@/services/order.service';

export const runtime = 'nodejs';
export const OPTIONS = createPreflightHandler();

export const PATCH = withAuth<{ id: string; stageKey: string }>(
  {},
  async (request, ctx, params) => {
    const id = parseObjectIdParam(params.id, 'Invalid order identifier.');
    const input = await parseJsonBody(request, UpdateOrderStageInputSchema);
    const updated = await orderService.updateOrderStage(
      ctx.user,
      ctx.permissions,
      id,
      params.stageKey,
      input,
    );
    return jsonOk(updated, { headers: ctx.securityHeaders });
  },
);
