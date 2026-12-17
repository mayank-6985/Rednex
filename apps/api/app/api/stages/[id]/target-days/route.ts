import { PERMISSIONS, UpdateStageTargetDaysInputSchema } from '@sanolet/contracts';
import { parseJsonBody, parseObjectIdParam } from '@/lib/validation';
import { jsonOk } from '@/middleware/security';
import { createPreflightHandler, withAuth } from '@/middleware/withAuth';
import { stageService } from '@/services/stage.service';

export const runtime = 'nodejs';
export const OPTIONS = createPreflightHandler();

export const PATCH = withAuth<{ id: string }>(
  { permission: PERMISSIONS.WORKFLOW_MANAGE },
  async (request, ctx, params) => {
    const id = parseObjectIdParam(params.id, 'Invalid stage identifier.');
    const input = await parseJsonBody(request, UpdateStageTargetDaysInputSchema);
    const stages = await stageService.updateTargetDays(ctx.user, id, input.targetDays);
    return jsonOk(stages, { headers: ctx.securityHeaders });
  },
);
