import { ObjectIdStringSchema } from '@sanolet/contracts';
import { type ZodTypeAny, type z } from 'zod';
import { AppError } from './errors';

export function parseObjectIdParam(rawId: string, message = 'Invalid identifier.'): string {
  const parsed = ObjectIdStringSchema.safeParse(rawId);
  if (!parsed.success) {
    throw new AppError({ status: 400, code: 'VALIDATION_ERROR', message });
  }
  return parsed.data;
}

export async function parseJsonBody<TSchema extends ZodTypeAny>(
  request: Request,
  schema: TSchema,
): Promise<z.infer<TSchema>> {
  const raw: unknown = await request.json().catch(() => null);
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join('.') || '_root';
      fieldErrors[key] = [...(fieldErrors[key] ?? []), issue.message];
    }
    throw new AppError({
      status: 400,
      code: 'VALIDATION_ERROR',
      message: parsed.error.issues[0]?.message ?? 'Invalid request payload.',
      fieldErrors,
    });
  }
  return parsed.data as z.infer<TSchema>;
}

export function parseSearchQuery<TSchema extends ZodTypeAny>(
  urlString: string,
  schema: TSchema,
): z.infer<TSchema> {
  const url = new URL(urlString);
  const obj: Record<string, string> = {};
  for (const [k, v] of url.searchParams.entries()) {
    obj[k] = v;
  }
  const parsed = schema.safeParse(obj);
  if (!parsed.success) {
    throw new AppError({
      status: 400,
      code: 'VALIDATION_ERROR',
      message: parsed.error.issues[0]?.message ?? 'Invalid query parameters.',
    });
  }
  return parsed.data as z.infer<TSchema>;
}
