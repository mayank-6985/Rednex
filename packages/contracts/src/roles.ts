import { z } from 'zod';
import { PermissionSchema } from './permissions.js';

export const RoleDtoSchema = z.object({
  id: z.string().min(1),
  key: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  isSystem: z.boolean(),
  permissions: z.array(PermissionSchema),
  userCount: z.number().int().min(0).optional(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});
export type RoleDto = z.infer<typeof RoleDtoSchema>;

export const CreateRoleRequestSchema = z
  .object({
    name: z.string().trim().min(2, 'Role name must be at least 2 characters').max(60),
    description: z.string().trim().max(240).default(''),
    permissions: z.array(PermissionSchema).max(100),
  })
  .strict();
export type CreateRoleRequest = z.infer<typeof CreateRoleRequestSchema>;

export const UpdateRoleRequestSchema = z
  .object({
    name: z.string().trim().min(2, 'Role name must be at least 2 characters').max(60).optional(),
    description: z.string().trim().max(240).optional(),
    permissions: z.array(PermissionSchema).max(100),
  })
  .strict();
export type UpdateRoleRequest = z.infer<typeof UpdateRoleRequestSchema>;

export const PermissionCatalogItemDtoSchema = z.object({
  code: PermissionSchema,
  resource: z.string().min(1),
  action: z.string().min(1),
  label: z.string().min(1),
});

export const PermissionCatalogGroupDtoSchema = z.object({
  groupKey: z.string().min(1),
  groupLabel: z.string().min(1),
  items: z.array(PermissionCatalogItemDtoSchema),
});
export type PermissionCatalogGroupDto = z.infer<typeof PermissionCatalogGroupDtoSchema>;
