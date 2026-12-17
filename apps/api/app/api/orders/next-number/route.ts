import { NextOrderNumberQuerySchema, PERMISSIONS } from '@sanolet/contracts';
import { parseSearchQuery } from '@/lib/validation';
import { jsonOk } from '@/middleware/security';
import { createPreflightHandler, withAuth } from '@/middleware/withAuth';
import { orderService } from '@/services/order.service';

export const runtime = 'nodejs';
export const OPTIONS = createPreflightHandler();

export const GET = withAuth({ permission: PERMISSIONS.ORDERS_CREATE }, async (request, ctx) => {
  const query = parseSearchQuery(request.url, NextOrderNumberQuerySchema);
  const result = await orderService.getNextOrderNumber(query);
  return jsonOk(result, { headers: ctx.securityHeaders });
});
