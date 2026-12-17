import {
  ObjectIdStringSchema,
  PERMISSIONS,
  UpdateUserStatusRequestSchema,
} from '@sanolet/contracts';
import { AppError } from '@/lib/errors';
import { parseJsonBody } from '@/lib/validation';
import { jsonOk } from '@/middleware/security';
import { createPreflightHandler, withAuth } from '@/middleware/withAuth';
import { userService } from '@/services/user.service';

export const runtime = 'nodejs';
export const OPTIONS = createPreflightHandler();

export const PATCH = withAuth<{ id: string }>(
  { permission: PERMISSIONS.USERS_DEACTIVATE },
  async (request, ctx, params) => {
    const idParsed = ObjectIdStringSchema.safeParse(params.id);
    if (!idParsed.success) {
      throw new AppError({
        status: 400,
        code: 'VALIDATION_ERROR',
        message: 'Invalid user identifier.',
      });
    }
    const input = await parseJsonBody(request, UpdateUserStatusRequestSchema);
    const updated = await userService.updateStatus(ctx.user, idParsed.data, input);
    return jsonOk(updated, { headers: ctx.securityHeaders });
  },
);
