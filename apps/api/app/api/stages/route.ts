import { jsonOk } from '@/middleware/security';
import { createPreflightHandler, withAuth } from '@/middleware/withAuth';
import { stageService } from '@/services/stage.service';

export const runtime = 'nodejs';
export const OPTIONS = createPreflightHandler();

export const GET = withAuth({}, async (_request, ctx) => {
  const stages = await stageService.listStages();
  return jsonOk(stages, { headers: ctx.securityHeaders });
});
