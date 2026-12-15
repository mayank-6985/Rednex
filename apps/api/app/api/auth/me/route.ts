import { jsonOk } from '@/middleware/security';
import { createPreflightHandler, withAuth } from '@/middleware/withAuth';

export const runtime = 'nodejs';
export const OPTIONS = createPreflightHandler();

export const GET = withAuth({ allowPasswordChangePending: true }, (_request, ctx) =>
  jsonOk({ user: ctx.user, csrfToken: ctx.csrfToken }, { headers: ctx.securityHeaders }),
);
