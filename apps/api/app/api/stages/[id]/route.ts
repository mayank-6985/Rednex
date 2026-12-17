import { PERMISSIONS, UpdateStageInputSchema } from '@sanolet/contracts';
import { parseJsonBody, parseObjectIdParam } from '@/lib/validation';
import { jsonOk } from '@/middleware/security';
import { createPreflightHandler, withAuth } from '@/middleware/withAuth';
import { stageService } from '@/services/stage.service';

export const runtime = 'nodejs';
export const OPTIONS = createPreflightHandler();

export const PATCH = withAuth<{ id: string }>(
  { permission: PERMISSIONS.WORKFLOW_MANAGE },
  async (request, ctx, params) => {
    const id = parseObjectIdParam(params.id, 'Invalid process identifier.');
    const body = await parseJsonBody(request, UpdateStageInputSchema);
    const stages = await stageService.updateStage(ctx.user, id, body);
    return jsonOk(stages, { headers: ctx.securityHeaders });
  },
);

export const DELETE = withAuth<{ id: string }>(
  { permission: PERMISSIONS.WORKFLOW_MANAGE },
  async (_request, ctx, params) => {
    const id = parseObjectIdParam(params.id, 'Invalid process identifier.');
    const result = await stageService.deleteStage(ctx.user, id);
    return jsonOk(result, { headers: ctx.securityHeaders });
  },
);
