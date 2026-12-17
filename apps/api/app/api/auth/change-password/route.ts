import { ChangePasswordRequestSchema } from '@sanolet/contracts';
import { parseJsonBody } from '@/lib/validation';
import { jsonOk } from '@/middleware/security';
import { createPreflightHandler, withAuth } from '@/middleware/withAuth';
import { authService } from '@/services/auth.service';

export const runtime = 'nodejs';
export const OPTIONS = createPreflightHandler();

export const POST = withAuth({ allowPasswordChangePending: true }, async (request, ctx) => {
  const input = await parseJsonBody(request, ChangePasswordRequestSchema);
  await authService.changePassword(ctx.user.id, input);
  return jsonOk({ message: 'Password updated.' }, { headers: ctx.securityHeaders });
});
