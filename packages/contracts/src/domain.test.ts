import { describe, expect, it } from 'vitest';
import { LoginRequestSchema, ChangePasswordRequestSchema, AuthSessionDtoSchema } from './auth';
import { CreateUserRequestSchema, UpdateUserRequestSchema, UserListQuerySchema } from './users';
import { CreateRoleRequestSchema, UpdateRoleRequestSchema } from './roles';
import { DashboardSummaryQuerySchema } from './dashboard';

describe('domain request contracts', () => {
  it('validates login and rejects NoSQL operator injection', () => {
    expect(LoginRequestSchema.parse({ email: '  Admin@Sanolet.com ', password: 'secret' })).toEqual(
      {
        email: 'admin@sanolet.com',
        password: 'secret',
      },
    );
    expect(() => LoginRequestSchema.parse({ email: { $ne: '' }, password: 'x' })).toThrow();
    expect(() =>
      LoginRequestSchema.parse({ email: 'a@b.com', password: 'x', extra: true }),
    ).toThrow();
  });

  it('accepts simple passwords of at least 7 characters without complexity rules', () => {
    expect(
      ChangePasswordRequestSchema.parse({
        currentPassword: 'OldPassword1!',
        newPassword: 'sanolet',
      }),
    ).toBeTruthy();
    expect(
      ChangePasswordRequestSchema.parse({
        currentPassword: 'OldPassword1!',
        newPassword: '1234567',
      }),
    ).toBeTruthy();
    expect(() =>
      ChangePasswordRequestSchema.parse({
        currentPassword: 'old',
        newPassword: 'short6',
      }),
    ).toThrow(/7 characters/i);
    expect(() =>
      ChangePasswordRequestSchema.parse({
        currentPassword: 'Same123',
        newPassword: 'Same123',
      }),
    ).toThrow();
  });

  it('validates user list, create, and update schemas strictly including email update', () => {
    expect(UserListQuerySchema.parse({})).toEqual({
      page: 1,
      limit: 20,
      sortBy: 'createdAt',
      sortOrder: 'desc',
    });
    expect(
      CreateUserRequestSchema.parse({
        name: '  Dr. Priya Patel ',
        email: 'PRIYA@sanolet.com',
        roleId: '507f1f77bcf86cd799439011',
        plantScope: 'Beta',
      }),
    ).toEqual({
      name: 'Dr. Priya Patel',
      email: 'priya@sanolet.com',
      roleId: '507f1f77bcf86cd799439011',
      plantScope: 'Beta',
    });
    const missingRole = CreateUserRequestSchema.safeParse({
      name: 'Dr. Priya Patel',
      email: 'priya@sanolet.com',
      roleId: '',
    });
    expect(missingRole.success).toBe(false);
    if (!missingRole.success) {
      expect(missingRole.error.issues[0]?.message).toBe('Please select a role');
    }
    expect(() =>
      UpdateUserRequestSchema.parse({
        name: 'Renamed',
      }),
    ).toThrow();
    expect(
      UpdateUserRequestSchema.parse({
        name: 'Renamed',
        email: ' UPDATED@Sanolet.com ',
        version: 2,
      }),
    ).toEqual({ name: 'Renamed', email: 'updated@sanolet.com', version: 2 });
    expect(() =>
      UpdateUserRequestSchema.parse({
        email: 'not-an-email',
        version: 2,
      }),
    ).toThrow();
  });

  it('validates role and dashboard query schemas including dynamic process permissions', () => {
    expect(
      CreateRoleRequestSchema.parse({
        name: 'Quality Reviewer',
        description: 'Read-only access to dashboard and custom process',
        permissions: ['dashboard:read', 'granulation:read', 'granulation:update'],
      }),
    ).toBeTruthy();
    expect(() =>
      UpdateRoleRequestSchema.parse({
        permissions: ['not a permission'],
      }),
    ).toThrow();
    expect(DashboardSummaryQuerySchema.parse({ plant: 'Beta' })).toEqual({ plant: 'Beta' });
  });

  it('validates AuthSessionDto with optional sessionToken for cross-site fallback', () => {
    const baseUser = {
      id: '507f1f77bcf86cd799439011',
      name: 'Admin User',
      email: 'admin@sanolet.com',
      roleId: '507f1f77bcf86cd799439012',
      roleKey: 'admin',
      roleName: 'Admin',
      plantScope: 'All' as const,
      status: 'active' as const,
      mustChangePassword: false,
      permissions: ['dashboard:read'],
    };

    expect(
      AuthSessionDtoSchema.parse({ user: baseUser, csrfToken: 'csrf-1' }).sessionToken,
    ).toBeUndefined();
    expect(
      AuthSessionDtoSchema.parse({
        user: baseUser,
        csrfToken: 'csrf-1',
        sessionToken: 'opaque-token-abc',
      }).sessionToken,
    ).toBe('opaque-token-abc');
    expect(() =>
      AuthSessionDtoSchema.parse({
        user: baseUser,
        csrfToken: 'csrf-1',
        sessionToken: '',
      }),
    ).toThrow();
  });
});
