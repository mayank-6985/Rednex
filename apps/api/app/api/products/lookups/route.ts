import { PERMISSIONS } from '@sanolet/contracts';
import { jsonOk } from '@/middleware/security';
import { createPreflightHandler, withAuth } from '@/middleware/withAuth';
import { productService } from '@/services/product.service';

export const runtime = 'nodejs';
export const OPTIONS = createPreflightHandler();

export const GET = withAuth(
  { permission: PERMISSIONS.PRODUCT_MASTER_READ },
  async (_request, ctx) => {
    const lookups = await productService.getLookups();
    return jsonOk(lookups, { headers: ctx.securityHeaders });
  },
);
