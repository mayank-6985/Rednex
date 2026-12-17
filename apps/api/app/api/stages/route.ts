import { CreateStageInputSchema, PERMISSIONS } from '@sanolet/contracts';
import { parseJsonBody } from '@/lib/validation';
import { jsonOk } from '@/middleware/security';
import { createPreflightHandler, withAuth } from '@/middleware/withAuth';
import { stageService } from '@/services/stage.service';

export const runtime = 'nodejs';
export const OPTIONS = createPreflightHandler();

export const GET = withAuth({}, async (_request, ctx) => {
  const stages = await stageService.listStages();
  return jsonOk(stages, { headers: ctx.securityHeaders });
});

export const POST = withAuth({ permission: PERMISSIONS.WORKFLOW_MANAGE }, async (request, ctx) => {
  const body = await parseJsonBody(request, CreateStageInputSchema);
  const stages = await stageService.createStage(ctx.user, body);
  return jsonOk(stages, { status: 201, headers: ctx.securityHeaders });
});
