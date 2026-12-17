import { describe, expect, it } from 'vitest';
import { LoginRequestSchema, ChangePasswordRequestSchema } from './auth';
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

  it('enforces strong password policy on change-password', () => {
    expect(
      ChangePasswordRequestSchema.parse({
        currentPassword: 'OldPassword1!',
        newPassword: 'NewStrongPassword9#',
      }),
    ).toBeTruthy();
    expect(() =>
      ChangePasswordRequestSchema.parse({
        currentPassword: 'old',
        newPassword: 'weak',
      }),
    ).toThrow();
    expect(() =>
      ChangePasswordRequestSchema.parse({
        currentPassword: 'SamePassword1!',
        newPassword: 'SamePassword1!',
      }),
    ).toThrow();
  });

  it('validates user list, create, and update schemas strictly', () => {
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
    expect(() =>
      UpdateUserRequestSchema.parse({
        name: 'Renamed',
      }),
    ).toThrow();
    expect(
      UpdateUserRequestSchema.parse({
        name: 'Renamed',
        version: 2,
      }),
    ).toEqual({ name: 'Renamed', version: 2 });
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
});
