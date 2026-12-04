import {
  auditLogsResponseSchema,
  permissionGroupsResponseSchema,
  roleResponseSchema,
  rolesResponseSchema,
  successResponseSchema,
  userListResponseSchema,
  userResponseSchema,
  type AuditLogsResponse,
  type PermissionGroupsResponse,
  type Role,
  type RoleCreateRequest,
  type RoleUpdateRequest,
  type UserCreateRequest,
  type UserUpdateRequest,
  type AdminUser,
} from '@portalone/shared';
import { apiRequest } from '@/lib/api';

export async function changePassword(
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  await apiRequest('/api/private/auth/change-password', {
    method: 'POST',
    body: { currentPassword, newPassword },
    schema: successResponseSchema,
  });
}

export async function listUsers(): Promise<AdminUser[]> {
  const response = await apiRequest('/api/private/users', {
    schema: userListResponseSchema,
  });

  return response.users;
}

export async function createUser(input: UserCreateRequest): Promise<AdminUser> {
  const response = await apiRequest('/api/private/users', {
    method: 'POST',
    body: input,
    schema: userResponseSchema,
  });

  return response.user;
}

export async function updateUser(id: string, input: UserUpdateRequest): Promise<AdminUser> {
  const response = await apiRequest(`/api/private/users/${id}`, {
    method: 'PATCH',
    body: input,
    schema: userResponseSchema,
  });

  return response.user;
}

export async function listRoles(): Promise<Role[]> {
  const response = await apiRequest('/api/private/roles', {
    schema: rolesResponseSchema,
  });

  return response.roles;
}

export async function createRole(input: RoleCreateRequest): Promise<Role> {
  const response = await apiRequest('/api/private/roles', {
    method: 'POST',
    body: input,
    schema: roleResponseSchema,
  });

  return response.role;
}

export async function updateRole(id: string, input: RoleUpdateRequest): Promise<Role> {
  const response = await apiRequest(`/api/private/roles/${id}`, {
    method: 'PATCH',
    body: input,
    schema: roleResponseSchema,
  });

  return response.role;
}

export async function deleteRole(id: string): Promise<void> {
  await apiRequest(`/api/private/roles/${id}`, {
    method: 'DELETE',
    schema: successResponseSchema,
  });
}

export async function listPermissionGroups(): Promise<PermissionGroupsResponse> {
  return apiRequest('/api/private/permissions', {
    schema: permissionGroupsResponseSchema,
  });
}

export async function listAuditLogs(page: number, pageSize = 25): Promise<AuditLogsResponse> {
  return apiRequest(`/api/private/audit-logs?page=${page}&pageSize=${pageSize}`, {
    schema: auditLogsResponseSchema,
  });
}
