import { PERMISSIONS, UpdateProductStatusInputSchema } from '@sanolet/contracts';
import { parseJsonBody, parseObjectIdParam } from '@/lib/validation';
import { jsonOk } from '@/middleware/security';
import { createPreflightHandler, withAuth } from '@/middleware/withAuth';
import { productService } from '@/services/product.service';

export const runtime = 'nodejs';
export const OPTIONS = createPreflightHandler();

export const PATCH = withAuth<{ id: string }>(
  { permission: PERMISSIONS.PRODUCT_MASTER_MANAGE },
  async (request, ctx, params) => {
    const id = parseObjectIdParam(params.id, 'Invalid product identifier.');
    const input = await parseJsonBody(request, UpdateProductStatusInputSchema);
    const updated = await productService.updateProductStatus(ctx.user, id, input);
    return jsonOk(updated, { headers: ctx.securityHeaders });
  },
);
