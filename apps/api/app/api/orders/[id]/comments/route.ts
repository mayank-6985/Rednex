import { AddOrderCommentInputSchema } from '@sanolet/contracts';
import { parseJsonBody, parseObjectIdParam } from '@/lib/validation';
import { jsonOk } from '@/middleware/security';
import { createPreflightHandler, withAuth } from '@/middleware/withAuth';
import { orderService } from '@/services/order.service';

export const runtime = 'nodejs';
export const OPTIONS = createPreflightHandler();

export const POST = withAuth<{ id: string }>({}, async (request, ctx, params) => {
  const id = parseObjectIdParam(params.id, 'Invalid order identifier.');
  const input = await parseJsonBody(request, AddOrderCommentInputSchema);
  const updated = await orderService.addComment(ctx.user, ctx.permissions, id, input);
  return jsonOk(updated, { status: 201, headers: ctx.securityHeaders });
});
