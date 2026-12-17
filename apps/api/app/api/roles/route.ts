import { CreateRoleRequestSchema, PERMISSIONS } from '@sanolet/contracts';
import { parseJsonBody } from '@/lib/validation';
import { jsonOk } from '@/middleware/security';
import { createPreflightHandler, withAuth } from '@/middleware/withAuth';
import { roleService } from '@/services/role.service';

export const runtime = 'nodejs';
export const OPTIONS = createPreflightHandler();

export const GET = withAuth({ permission: PERMISSIONS.ROLES_READ }, async (_request, ctx) => {
  const roles = await roleService.listRoles();
  return jsonOk(roles, { headers: ctx.securityHeaders });
});

export const POST = withAuth({ permission: PERMISSIONS.ROLES_MANAGE }, async (request, ctx) => {
  const input = await parseJsonBody(request, CreateRoleRequestSchema);
  const created = await roleService.createRole(ctx.user, ctx.permissions, input);
  return jsonOk(created, { status: 201, headers: ctx.securityHeaders });
});
