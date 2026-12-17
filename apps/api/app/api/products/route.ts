import {
  CreateProductBrandInputSchema,
  PERMISSIONS,
  ProductListQuerySchema,
} from '@sanolet/contracts';
import { buildPaginationMeta } from '@/lib/queryHelpers';
import { parseJsonBody, parseSearchQuery } from '@/lib/validation';
import { jsonOk } from '@/middleware/security';
import { createPreflightHandler, withAuth } from '@/middleware/withAuth';
import { productService } from '@/services/product.service';

export const runtime = 'nodejs';
export const OPTIONS = createPreflightHandler();

export const GET = withAuth(
  { permission: PERMISSIONS.PRODUCT_MASTER_READ },
  async (request, ctx) => {
    const query = parseSearchQuery(request.url, ProductListQuerySchema);
    const result = await productService.listProducts(ctx.user, query);
    return jsonOk(result.items, {
      meta: buildPaginationMeta(query.page, query.limit, result.total),
      headers: ctx.securityHeaders,
    });
  },
);

export const POST = withAuth(
  { permission: PERMISSIONS.PRODUCT_MASTER_MANAGE },
  async (request, ctx) => {
    const input = await parseJsonBody(request, CreateProductBrandInputSchema);
    const created = await productService.createProduct(ctx.user, input);
    return jsonOk(created, { status: 201, headers: ctx.securityHeaders });
  },
);
