import {
  ObjectIdStringSchema,
  PERMISSIONS,
  ToggleStageParallelInputSchema,
} from '@sanolet/contracts';
import { AppError } from '@/lib/errors';
import { parseJsonBody } from '@/lib/validation';
import { jsonOk } from '@/middleware/security';
import { createPreflightHandler, withAuth } from '@/middleware/withAuth';
import { stageService } from '@/services/stage.service';

export const runtime = 'nodejs';
export const OPTIONS = createPreflightHandler();

export const PATCH = withAuth<{ id: string }>(
  { permission: PERMISSIONS.WORKFLOW_MANAGE },
  async (request, ctx, params) => {
    const idParsed = ObjectIdStringSchema.safeParse(params.id);
    if (!idParsed.success) {
      throw new AppError({
        status: 400,
        code: 'VALIDATION_ERROR',
        message: 'Invalid stage identifier.',
      });
    }
    const input = await parseJsonBody(request, ToggleStageParallelInputSchema);
    const stages = await stageService.toggleParallel(ctx.user, idParsed.data, input);
    return jsonOk(stages, { headers: ctx.securityHeaders });
  },
);
