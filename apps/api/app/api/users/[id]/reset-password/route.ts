import { ObjectIdStringSchema, PERMISSIONS } from '@sanolet/contracts';
import { AppError } from '@/lib/errors';
import { jsonOk } from '@/middleware/security';
import { createPreflightHandler, withAuth } from '@/middleware/withAuth';
import { userService } from '@/services/user.service';

export const runtime = 'nodejs';
export const OPTIONS = createPreflightHandler();

export const POST = withAuth<{ id: string }>(
  { permission: PERMISSIONS.USERS_PASSWORD_RESET },
  async (_request, ctx, params) => {
    const idParsed = ObjectIdStringSchema.safeParse(params.id);
    if (!idParsed.success) {
      throw new AppError({
        status: 400,
        code: 'VALIDATION_ERROR',
        message: 'Invalid user identifier.',
      });
    }
    const result = await userService.resetPassword(ctx.user, idParsed.data);
    return jsonOk(result, { headers: ctx.securityHeaders });
  },
);
