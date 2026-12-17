import { buildFullPermissionCatalog, PERMISSIONS } from '@sanolet/contracts';
import { jsonOk } from '@/middleware/security';
import { createPreflightHandler, withAuth } from '@/middleware/withAuth';
import { stageRepository } from '@/repositories/stage.repository';

export const runtime = 'nodejs';
export const OPTIONS = createPreflightHandler();

export const GET = withAuth({ permission: PERMISSIONS.ROLES_READ }, async (_request, ctx) => {
  const activeStages = await stageRepository.findAllActive();
  const catalog = buildFullPermissionCatalog(activeStages);
  return jsonOk(catalog, { headers: ctx.securityHeaders });
});
