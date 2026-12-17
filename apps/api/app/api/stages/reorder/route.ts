import { PERMISSIONS, ReorderStagesInputSchema } from '@sanolet/contracts';
import { parseJsonBody } from '@/lib/validation';
import { jsonOk } from '@/middleware/security';
import { createPreflightHandler, withAuth } from '@/middleware/withAuth';
import { stageService } from '@/services/stage.service';

export const runtime = 'nodejs';
export const OPTIONS = createPreflightHandler();

export const PATCH = withAuth({ permission: PERMISSIONS.WORKFLOW_MANAGE }, async (request, ctx) => {
  const input = await parseJsonBody(request, ReorderStagesInputSchema);
  const stages = await stageService.reorderStages(ctx.user, input);
  return jsonOk(stages, { headers: ctx.securityHeaders });
});
