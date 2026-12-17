import { PERMISSIONS, UpdateProductBrandInputSchema } from '@sanolet/contracts';
import { parseJsonBody, parseObjectIdParam } from '@/lib/validation';
import { jsonOk } from '@/middleware/security';
import { createPreflightHandler, withAuth } from '@/middleware/withAuth';
import { productService } from '@/services/product.service';

export const runtime = 'nodejs';
export const OPTIONS = createPreflightHandler();

export const GET = withAuth<{ id: string }>(
  { permission: PERMISSIONS.PRODUCT_MASTER_READ },
  async (_request, ctx, params) => {
    const id = parseObjectIdParam(params.id, 'Invalid product identifier.');
    const product = await productService.getProductById(ctx.user, id);
    return jsonOk(product, { headers: ctx.securityHeaders });
  },
);

export const PATCH = withAuth<{ id: string }>(
  { permission: PERMISSIONS.PRODUCT_MASTER_MANAGE },
  async (request, ctx, params) => {
    const id = parseObjectIdParam(params.id, 'Invalid product identifier.');
    const input = await parseJsonBody(request, UpdateProductBrandInputSchema);
    const updated = await productService.updateProduct(ctx.user, id, input);
    return jsonOk(updated, { headers: ctx.securityHeaders });
  },
);
