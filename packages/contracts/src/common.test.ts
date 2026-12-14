import { describe, expect, it } from 'vitest';
import {
  ObjectIdStringSchema,
  PaginationQuerySchema,
  PlantFilterSchema,
  ApiErrorEnvelopeSchema,
  createSuccessEnvelopeSchema,
} from './common';
import { z } from 'zod';

describe('common contracts', () => {
  it('accepts valid 24-hex ObjectId strings and rejects malformed or operator values', () => {
    expect(ObjectIdStringSchema.parse('507f1f77bcf86cd799439011')).toBe('507f1f77bcf86cd799439011');
    expect(() => ObjectIdStringSchema.parse('not-an-id')).toThrow();
    expect(() => ObjectIdStringSchema.parse('507f1f77bcf86cd79943901g')).toThrow();
    expect(() => ObjectIdStringSchema.parse({ $ne: null })).toThrow();
    expect(() => ObjectIdStringSchema.parse('')).toThrow();
  });

  it('parses pagination query bounds and rejects unknown keys or Mongo operators', () => {
    expect(PaginationQuerySchema.parse({})).toEqual({ page: 1, limit: 20 });
    expect(PaginationQuerySchema.parse({ page: '3', limit: '50' })).toEqual({ page: 3, limit: 50 });
    expect(() => PaginationQuerySchema.parse({ page: '0' })).toThrow();
    expect(() => PaginationQuerySchema.parse({ limit: '500' })).toThrow();
    expect(() => PaginationQuerySchema.parse({ page: '1', $where: '1==1' })).toThrow();
  });

  it('validates plant filter values', () => {
    expect(PlantFilterSchema.parse(undefined)).toBe('All');
    expect(PlantFilterSchema.parse('Beta')).toBe('Beta');
    expect(PlantFilterSchema.parse('General')).toBe('General');
    expect(() => PlantFilterSchema.parse('Gamma')).toThrow();
  });

  it('validates success and error API envelopes', () => {
    const schema = createSuccessEnvelopeSchema(z.object({ ok: z.boolean() }));
    expect(schema.parse({ success: true, data: { ok: true } })).toEqual({
      success: true,
      data: { ok: true },
    });
    expect(
      ApiErrorEnvelopeSchema.parse({
        success: false,
        error: {
          code: 'LAST_ADMIN_PROTECTED',
          message: 'At least one active Admin must remain.',
        },
      }),
    ).toEqual({
      success: false,
      error: {
        code: 'LAST_ADMIN_PROTECTED',
        message: 'At least one active Admin must remain.',
      },
    });
    expect(() =>
      ApiErrorEnvelopeSchema.parse({
        success: false,
        error: { code: 'UNKNOWN_CODE', message: 'nope' },
      }),
    ).toThrow();
  });
});
