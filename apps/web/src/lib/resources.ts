import {
  auditLogsResponseSchema,
  citiesResponseSchema,
  peopleResponseSchema,
  permissionGroupsResponseSchema,
  personCategoriesResponseSchema,
  personCategoryResponseSchema,
  personResponseSchema,
  roleResponseSchema,
  rolesResponseSchema,
  statesResponseSchema,
  successResponseSchema,
  userListResponseSchema,
  userResponseSchema,
  venueResponseSchema,
  venueTypeResponseSchema,
  venueTypesResponseSchema,
  venuesResponseSchema,
  type AdminUser,
  type AuditLogsResponse,
  type CityItem,
  type PeopleQuery,
  type PeopleResponse,
  type PermissionGroupsResponse,
  type Person,
  type PersonCategory,
  type PersonCategoryCreateRequest,
  type PersonCategoryUpdateRequest,
  type PersonCreateRequest,
  type PersonUpdateRequest,
  type Role,
  type RoleCreateRequest,
  type RoleUpdateRequest,
  type StateItem,
  type UserCreateRequest,
  type UserUpdateRequest,
  type Venue,
  type VenueCreateRequest,
  type VenueType,
  type VenueTypeCreateRequest,
  type VenueTypesResponse,
  type VenueTypeUpdateRequest,
  type VenueUpdateRequest,
  type VenuesQuery,
  type VenuesResponse,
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

export async function listStates(): Promise<StateItem[]> {
  const response = await apiRequest('/api/private/locations/states', {
    schema: statesResponseSchema,
  });

  return response.states;
}

export async function listCities(stateId: number, query?: string): Promise<CityItem[]> {
  const params = new URLSearchParams({ stateId: String(stateId) });

  if (query?.trim()) {
    params.set('q', query.trim());
  }

  const response = await apiRequest(`/api/private/locations/cities?${params}`, {
    schema: citiesResponseSchema,
  });

  return response.cities;
}

export async function listPersonCategories(): Promise<PersonCategory[]> {
  const response = await apiRequest('/api/private/settings/person-categories', {
    schema: personCategoriesResponseSchema,
  });

  return response.categories;
}

export async function createPersonCategory(
  input: PersonCategoryCreateRequest,
): Promise<PersonCategory> {
  const response = await apiRequest('/api/private/settings/person-categories', {
    method: 'POST',
    body: input,
    schema: personCategoryResponseSchema,
  });

  return response.category;
}

export async function updatePersonCategory(
  id: string,
  input: PersonCategoryUpdateRequest,
): Promise<PersonCategory> {
  const response = await apiRequest(`/api/private/settings/person-categories/${id}`, {
    method: 'PATCH',
    body: input,
    schema: personCategoryResponseSchema,
  });

  return response.category;
}

export async function deletePersonCategory(id: string): Promise<void> {
  await apiRequest(`/api/private/settings/person-categories/${id}`, {
    method: 'DELETE',
    schema: successResponseSchema,
  });
}

export async function listVenueTypes(): Promise<VenueTypesResponse['venueTypes']> {
  const response = await apiRequest('/api/private/settings/venue-types', {
    schema: venueTypesResponseSchema,
  });

  return response.venueTypes;
}

export async function createVenueType(
  input: VenueTypeCreateRequest,
): Promise<VenueType> {
  const response = await apiRequest('/api/private/settings/venue-types', {
    method: 'POST',
    body: input,
    schema: venueTypeResponseSchema,
  });

  return response.venueType;
}

export async function updateVenueType(
  id: string,
  input: VenueTypeUpdateRequest,
): Promise<VenueType> {
  const response = await apiRequest(`/api/private/settings/venue-types/${id}`, {
    method: 'PATCH',
    body: input,
    schema: venueTypeResponseSchema,
  });

  return response.venueType;
}

export async function deleteVenueType(id: string): Promise<void> {
  await apiRequest(`/api/private/settings/venue-types/${id}`, {
    method: 'DELETE',
    schema: successResponseSchema,
  });
}

export async function listPeople(query: PeopleQuery): Promise<PeopleResponse> {
  const params = new URLSearchParams({
    page: String(query.page),
    pageSize: String(query.pageSize),
    profileFilter: query.profileFilter,
  });

  if (query.q) params.set('q', query.q);
  if (query.categorySlug) params.set('categorySlug', query.categorySlug);
  if (query.isActive !== undefined) params.set('isActive', String(query.isActive));
  if (query.withoutUser) params.set('withoutUser', 'true');

  return apiRequest(`/api/private/people?${params}`, {
    schema: peopleResponseSchema,
  });
}

export async function getPerson(id: string): Promise<Person> {
  const response = await apiRequest(`/api/private/people/${id}`, {
    schema: personResponseSchema,
  });

  return response.person;
}

export async function createPerson(input: PersonCreateRequest): Promise<Person> {
  const response = await apiRequest('/api/private/people', {
    method: 'POST',
    body: input,
    schema: personResponseSchema,
  });

  return response.person;
}

export async function updatePerson(id: string, input: PersonUpdateRequest): Promise<Person> {
  const response = await apiRequest(`/api/private/people/${id}`, {
    method: 'PATCH',
    body: input,
    schema: personResponseSchema,
  });

  return response.person;
}

export async function listVenues(query: VenuesQuery): Promise<VenuesResponse> {
  const params = new URLSearchParams({
    page: String(query.page),
    pageSize: String(query.pageSize),
  });

  if (query.q) params.set('q', query.q);
  if (query.venueTypeId) params.set('venueTypeId', query.venueTypeId);
  if (query.stateId) params.set('stateId', String(query.stateId));
  if (query.cityId) params.set('cityId', String(query.cityId));
  if (query.isActive !== undefined) params.set('isActive', String(query.isActive));

  return apiRequest(`/api/private/venues?${params}`, {
    schema: venuesResponseSchema,
  });
}

export async function getVenue(id: string): Promise<Venue> {
  const response = await apiRequest(`/api/private/venues/${id}`, {
    schema: venueResponseSchema,
  });

  return response.venue;
}

export async function createVenue(input: VenueCreateRequest): Promise<Venue> {
  const response = await apiRequest('/api/private/venues', {
    method: 'POST',
    body: input,
    schema: venueResponseSchema,
  });

  return response.venue;
}

export async function updateVenue(id: string, input: VenueUpdateRequest): Promise<Venue> {
  const response = await apiRequest(`/api/private/venues/${id}`, {
    method: 'PATCH',
    body: input,
    schema: venueResponseSchema,
  });

  return response.venue;
}
