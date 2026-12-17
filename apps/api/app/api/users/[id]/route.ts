import { ObjectIdStringSchema, PERMISSIONS, UpdateUserRequestSchema } from '@sanolet/contracts';
import { AppError } from '@/lib/errors';
import { parseJsonBody } from '@/lib/validation';
import { jsonOk } from '@/middleware/security';
import { createPreflightHandler, withAuth } from '@/middleware/withAuth';
import { userService } from '@/services/user.service';

export const runtime = 'nodejs';
export const OPTIONS = createPreflightHandler();

export const GET = withAuth<{ id: string }>(
  { permission: PERMISSIONS.USERS_READ },
  async (_request, ctx, params) => {
    const idParsed = ObjectIdStringSchema.safeParse(params.id);
    if (!idParsed.success) {
      throw new AppError({
        status: 400,
        code: 'VALIDATION_ERROR',
        message: 'Invalid user identifier.',
      });
    }
    const user = await userService.getUserById(idParsed.data);
    return jsonOk(user, { headers: ctx.securityHeaders });
  },
);

export const PATCH = withAuth<{ id: string }>(
  { permission: PERMISSIONS.USERS_UPDATE },
  async (request, ctx, params) => {
    const idParsed = ObjectIdStringSchema.safeParse(params.id);
    if (!idParsed.success) {
      throw new AppError({
        status: 400,
        code: 'VALIDATION_ERROR',
        message: 'Invalid user identifier.',
      });
    }
    const input = await parseJsonBody(request, UpdateUserRequestSchema);
    const updated = await userService.updateUser(ctx.user, ctx.permissions, idParsed.data, input);
    return jsonOk(updated, { headers: ctx.securityHeaders });
  },
);
