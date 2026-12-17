import { CreateUserRequestSchema, PERMISSIONS, UserListQuerySchema } from '@sanolet/contracts';
import { parseJsonBody, parseSearchQuery } from '@/lib/validation';
import { jsonOk } from '@/middleware/security';
import { createPreflightHandler, withAuth } from '@/middleware/withAuth';
import { userService } from '@/services/user.service';

export const runtime = 'nodejs';
export const OPTIONS = createPreflightHandler();

export const GET = withAuth({ permission: PERMISSIONS.USERS_READ }, async (request, ctx) => {
  const query = parseSearchQuery(request.url, UserListQuerySchema);
  const result = await userService.listUsers(query);
  return jsonOk(result.items, { meta: result.meta, headers: ctx.securityHeaders });
});

export const POST = withAuth({ permission: PERMISSIONS.USERS_CREATE }, async (request, ctx) => {
  const input = await parseJsonBody(request, CreateUserRequestSchema);
  const created = await userService.createUser(ctx.user, ctx.permissions, input);
  return jsonOk(created, { status: 201, headers: ctx.securityHeaders });
});
