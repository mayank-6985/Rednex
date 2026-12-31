import { z } from 'zod';
import { PlantScopeSchema } from './common.js';
import { PermissionSchema } from './permissions.js';

export const PasswordSchema = z
  .string()
  .min(7, 'Password must be at least 7 characters')
  .max(128, 'Password must be 128 characters or fewer');

export const StrongPasswordSchema = PasswordSchema;

export const LoginRequestSchema = z
  .object({
    email: z.string().trim().toLowerCase().email('Enter a valid email address').max(254),
    password: z.string().min(1, 'Password is required').max(256),
  })
  .strict();
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const ChangePasswordRequestSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required').max(256),
    newPassword: PasswordSchema,
  })
  .strict()
  .refine((val) => val.currentPassword !== val.newPassword, {
    message: 'New password must be different from your current password',
    path: ['newPassword'],
  });
export type ChangePasswordRequest = z.infer<typeof ChangePasswordRequestSchema>;

export const AuthUserDtoSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  email: z.string().email(),
  roleId: z.string().min(1),
  roleKey: z.string().min(1),
  roleName: z.string().min(1),
  plantScope: PlantScopeSchema,
  status: z.enum(['active', 'inactive']),
  mustChangePassword: z.boolean(),
  permissions: z.array(PermissionSchema),
});
export type AuthUserDto = z.infer<typeof AuthUserDtoSchema>;

export const AuthSessionDtoSchema = z.object({
  user: AuthUserDtoSchema,
  csrfToken: z.string().min(1),
  sessionToken: z.string().min(1).optional(),
});
export type AuthSessionDto = z.infer<typeof AuthSessionDtoSchema>;
