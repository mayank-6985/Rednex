import { PERMISSION_CATALOG, PERMISSIONS } from '@rednex/contracts';
import { jsonOk } from '@/middleware/security';
import { createPreflightHandler, withAuth } from '@/middleware/withAuth';

export const runtime = 'nodejs';
export const OPTIONS = createPreflightHandler();

export const GET = withAuth({ permission: PERMISSIONS.ROLES_READ }, (_request, ctx) =>
  jsonOk(PERMISSION_CATALOG, { headers: ctx.securityHeaders }),
);
