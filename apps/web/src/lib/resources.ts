import {
  agendaEventsResponseSchema,
  auditLogsResponseSchema,
  citiesResponseSchema,
  contractAssetResponseSchema,
  contractDetailResponseSchema,
  contractListResponseSchema,
  contractPendingLeadsResponseSchema,
  contractTemplateMetaResponseSchema,
  contractTemplateResponseSchema,
  contractTemplatesResponseSchema,
  coordinatorAssignmentCreateRequestSchema,
  coordinatorAssignmentCreateResponseSchema,
  coordinatorAttendanceUpdateRequestSchema,
  coordinatorAttendanceUpdateResponseSchema,
  coordinatorCandidatesResponseSchema,
  coordinatorCheckpointRequestSchema,
  coordinatorCheckpointResponseSchema,
  coordinatorDayCreateRequestSchema,
  coordinatorDayCreateResponseSchema,
  coordinatorEventDetailSchema,
  coordinatorEventsResponseSchema,
  crmBoardResponseSchema,
  crmDashboardResponseSchema,
  crmDocumentResponseSchema,
  crmEventComplexitiesResponseSchema,
  crmEventComplexityResponseSchema,
  crmEventLineResponseSchema,
  crmEventLinesResponseSchema,
  crmEventTypeResponseSchema,
  crmEventTypesResponseSchema,
  crmLeadResponseSchema,
  crmLeadWinResponseSchema,
  crmLeadSourceResponseSchema,
  crmLeadSourcesResponseSchema,
  crmPeopleSuggestionsResponseSchema,
  crmLossReasonResponseSchema,
  crmLossReasonsResponseSchema,
  crmOptionsResponseSchema,
  crmStageResponseSchema,
  crmStagesResponseSchema,
  equipmentListActionResponseSchema,
  equipmentListsResponseSchema,
  eventListResponseSchema,
  eventResponseSchema,
  eventStatusLogsResponseSchema,
  eventTravelUpdateResponseSchema,
  eventTeamAssignmentResponseSchema,
  eventTeamBoardResponseSchema,
  eventTeamCandidatesResponseSchema,
  eventTeamCoordinatorResponseSchema,
  eventTeamDayResponseSchema,
  eventTeamEventLinesResponseSchema,
  eventTeamMutationResponseSchema,
  eventTeamPickerResponseSchema,
  eventTeamResponseSchema,
  eventTeamTechnicalExecutionUsersResponseSchema,
  financeEventInvoiceListResponseSchema,
  financeEventInvoiceResponseSchema,
  generalSettingsSchema,
  logisticsActionResponseSchema,
  logisticsAvailabilityBreakdownResponseSchema,
  logisticsAvailableUnitsResponseSchema,
  logisticsCatalogModelsResponseSchema,
  logisticsEventDetailResponseSchema,
  logisticsEventListResponseSchema,
  logisticsKitResponseSchema,
  logisticsKitsResponseSchema,
  logisticsKpiSummaryResponseSchema,
  logisticsModelAvailabilityResponseSchema,
  logisticsTeamTemplateResponseSchema,
  logisticsTeamTemplateUpsertRequestSchema,
  logisticsTeamTemplatesCatalogResponseSchema,
  myEventsResponseSchema,
  myEventInvoiceResponseSchema,
  peopleResponseSchema,
  permissionGroupsResponseSchema,
  personCategoriesResponseSchema,
  personCategoryResponseSchema,
  personDocumentLookupResponseSchema,
  personResponseSchema,
  roleResponseSchema,
  rolesResponseSchema,
  scheduleBlockResponseSchema,
  scheduleBlocksResponseSchema,
  statesResponseSchema,
  successResponseSchema,
  technicalProjectListResponseSchema,
  technicalProjectUploadResponseSchema,
  userJobFunctionResponseSchema,
  userJobFunctionsResponseSchema,
  userJobRoleResponseSchema,
  userJobRolesResponseSchema,
  userListResponseSchema,
  userResponseSchema,
  venueResponseSchema,
  venueTypeResponseSchema,
  venueTypesResponseSchema,
  venuesResponseSchema,
  warehouseAssetResponseSchema,
  warehouseAssetsBatchResponseSchema,
  warehouseAssetsResponseSchema,
  warehouseAvailableAssetsResponseSchema,
  warehouseCaseModelResponseSchema,
  warehouseCaseModelsResponseSchema,
  warehouseCaseModelUpdateResponseSchema,
  warehouseCaseQuantityItemSetRequestSchema,
  warehouseCaseResponseSchema,
  warehouseCasesBatchResponseSchema,
  warehouseCasesResponseSchema,
  warehouseCategoriesResponseSchema,
  warehouseCategoryResponseSchema,
  warehouseContactOptionsResponseSchema,
  warehouseDashboardResponseSchema,
  warehouseResponseSchema,
  warehousesResponseSchema,
  companyUnitsResponseSchema,
  companyUnitResponseSchema,
  companyUnitUsersResponseSchema,
  userCompanyUnitsResponseSchema,
  warehouseMyUnitsResponseSchema,
  maintenanceOrdersResponseSchema,
  maintenanceOrderResponseSchema,
  maintenanceCandidatesResponseSchema,
  maintenanceLookupResponseSchema,
  maintenanceProvidersResponseSchema,
  maintenanceOptionsResponseSchema,
  warehouseEquipmentModelsBulkUpdateResponseSchema,
  warehouseItemModelDetailResponseSchema,
  warehouseItemModelResponseSchema,
  warehouseItemModelsResponseSchema,
  warehouseBulkCheckoutResponseSchema,
  warehouseDispatchEventDetailResponseSchema,
  warehouseDispatchEventListResponseSchema,
  warehouseEquipmentListAvailableItemsResponseSchema,
  warehouseEquipmentListConfirmSelectionRequestSchema,
  warehouseEquipmentListConfirmSelectionResponseSchema,
  warehouseEquipmentListConfirmUnitRequestSchema,
  warehouseEquipmentListItemUpdateResponseSchema,
  warehouseEquipmentListLookupResponseSchema,
  warehouseEquipmentListUnitMutationResponseSchema,
  warehouseScanOptionsResponseSchema,
  warehouseScanResponseSchema,
  warehouseSeparationListDetailSchema,
  warehouseSeparationListQueueResponseSchema,
  warehouseReturnCheckConfirmRequestSchema,
  warehouseReturnCheckConfirmResponseSchema,
  warehouseReturnCheckEventsResponseSchema,
  warehouseReturnCheckHistoryResponseSchema,
  warehouseReturnCheckItemsResponseSchema,
  warehouseReturnCheckLookupResponseSchema,
  warehouseSummaryResponseSchema,
  warehouseImportExecuteResponseSchema,
  warehouseImportPreviewResponseSchema,
  warehouseImportPurgeResponseSchema,
  warehouseImportStatsSchema,
  type AdminUser,
  type AgendaEventsQuery,
  type AgendaRow,
  type AuditLogsResponse,
  type CityItem,
  type ContractAsset,
  type ContractAssetKind,
  type ContractDetail,
  type ContractListQuery,
  type ContractListResponse,
  type ContractPendingLeadQuery,
  type ContractPendingLeadsResponse,
  type ContractPhotoUpdateRequest,
  type ContractTemplate,
  type ContractTemplateCreateRequest,
  type ContractTemplateDuplicateRequest,
  type ContractTemplateListItem,
  type ContractTemplateMetaResponse,
  type ContractTemplateUpdateRequest,
  type ContractTemplatesQuery,
  type ContractVersionCreateRequest,
  type ContractVersionUpdateRequest,
  type ContractCreateRequest,
  type CoordinatorAssignmentCreateRequest,
  type CoordinatorAssignmentCreateResponse,
  type CoordinatorAttendanceUpdateRequest,
  type CoordinatorAttendanceUpdateResponse,
  type CoordinatorCandidate,
  type CoordinatorCandidatesQuery,
  type CoordinatorCheckpointRequest,
  type CoordinatorCheckpointResponse,
  type CoordinatorDayCreateRequest,
  type CoordinatorDayCreateResponse,
  type CoordinatorEventDetail,
  type CoordinatorEventsQuery,
  type CoordinatorEventsResponse,
  type CrmActivityCreateRequest,
  type CrmBoardQuery,
  type CrmBoardResponse,
  type CrmDashboardQuery,
  type CrmDashboardResponse,
  type CrmDocumentKind,
  type CrmEventComplexity,
  type CrmEventComplexityCreateRequest,
  type CrmEventComplexityUpdateRequest,
  type CrmEventTypeCreateRequest,
  type CrmEventTypeUpdateRequest,
  type CrmLead,
  type CrmLeadCreateRequest,
  type CrmLeadDocument,
  type CrmLeadUpdateRequest,
  type CrmLoseLeadRequest,
  type CrmOptionsResponse,
  type CrmPersonSuggestion,
  type CrmReferenceCreateRequest,
  type CrmReferenceItem,
  type CrmReferenceUpdateRequest,
  type CrmStage,
  type CrmStageCreateRequest,
  type CrmStageReorderRequest,
  type CrmStageUpdateRequest,
  type EquipmentListActionResponse,
  type EquipmentListsResponse,
  type EventActivityCreateRequest,
  type EventDetail,
  type EventListQuery,
  type EventListResponse,
  type EventLogisticsWindowRequest,
  type EventStatusChangeRequest,
  type EventStatusLogsResponse,
  type EventTeamAssignmentCreateRequest,
  type EventTeamAssignmentUpdateRequest,
  type EventTeamBoardQuery,
  type EventTeamBoardResponse,
  type EventTeamCandidate,
  type EventTeamCandidatesQuery,
  type EventTeamCoordinatorUpdateRequest,
  type EventTeamDayCountsRequest,
  type EventTeamDayCreateRequest,
  type EventTeamDayUpdateRequest,
  type EventTeamEventLineOption,
  type EventTeamPickerQuery,
  type EventTeamPickerResponse,
  type EventTeamResponse,
  type EventTeamTechnicalExecutionSyncRequest,
  type EventTeamTechnicalExecutionUser,
  type EventTravelUpdateResponse,
  type EventUpdateRequest,
  type FinanceEventInvoiceItem,
  type FinanceEventInvoiceListQuery,
  type FinanceEventInvoiceReviewRequest,
  type GeneralSettings,
  type GeneralSettingsUpdateRequest,
  type LogisticsAllocationCreateRequest,
  type LogisticsAvailabilityBreakdownQuery,
  type LogisticsAvailabilityBreakdownResponse,
  type LogisticsAvailableUnitsQuery,
  type LogisticsAvailableUnitsResponse,
  type LogisticsCatalogModel,
  type LogisticsCatalogModelsQuery,
  type LogisticsCheckinRequest,
  type LogisticsDamageRequest,
  type LogisticsDemandCreateRequest,
  type LogisticsDemandUpdateRequest,
  type LogisticsEventDetailResponse,
  type LogisticsEventListQuery,
  type LogisticsEventListResponse,
  type LogisticsKit,
  type LogisticsKitApplyRequest,
  type LogisticsKitCreateRequest,
  type LogisticsKitUpdateRequest,
  type LogisticsKitsQuery,
  type LogisticsKpiSummary,
  type LogisticsTeamTemplate,
  type LogisticsTeamTemplateUpsertRequest,
  type LogisticsTeamTemplatesCatalogResponse,
  type MyEventsQuery,
  type MyEventsResponse,
  type MyEventInvoiceResponse,
  type PeopleQuery,
  type PeopleResponse,
  type PermissionGroupsResponse,
  type Person,
  type PersonCategory,
  type PersonCategoryCreateRequest,
  type PersonCategoryUpdateRequest,
  type PersonCreateRequest,
  type PersonDocumentLookup,
  type PersonUpdateRequest,
  type Role,
  type RoleCreateRequest,
  type ScheduleBlockCreateRequest,
  type UserScheduleBlock,
  type RoleUpdateRequest,
  type StateItem,
  type TechnicalProjectListResponse,
  type TechnicalProjectUploadResponse,
  type UserCreateRequest,
  type UserJobFunction,
  type UserJobFunctionCreateRequest,
  type UserJobFunctionsQuery,
  type UserJobFunctionUpdateRequest,
  type UserJobRole,
  type UserJobRoleCreateRequest,
  type UserJobRolesQuery,
  type UserJobRoleUpdateRequest,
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
  type WarehouseAsset,
  type WarehouseAvailableAssetsQuery,
  type WarehouseAvailableAssetsResponse,
  type WarehouseArchiveRequest,
  type WarehouseAssetBatchCreateRequest,
  type WarehouseAssetDetail,
  type WarehouseAssetListQuery,
  type WarehouseAssetUpdateRequest,
  type WarehouseAssetsResponse,
  type WarehouseAutoAllocateRequest,
  type WarehouseCase,
  type WarehouseCaseBatchCreateRequest,
  type WarehouseCaseDetail,
  type WarehouseCaseLinkAssetsRequest,
  type WarehouseCaseListQuery,
  type WarehouseCaseModel,
  type WarehouseCaseModelCreateRequest,
  type WarehouseCaseModelUpdateRequest,
  type WarehouseCaseModelUpdateResponse,
  type WarehouseCaseQuantityItemSetRequest,
  type WarehouseCaseUpdateRequest,
  type WarehouseCasesResponse,
  type WarehouseCategory,
  type WarehouseCategoryCreateRequest,
  type WarehouseBulkCheckinRequest,
  type WarehouseBulkCheckoutRequest,
  type WarehouseBulkCheckoutResponse,
  type WarehouseCategoryUpdateRequest,
  type WarehouseContactOptionsQuery,
  type WarehouseContactUser,
  type WarehouseDashboardKpi,
  type WarehouseDispatchEventDetailResponse,
  type WarehouseDispatchEventListQuery,
  type WarehouseDispatchEventListResponse,
  type WarehouseEquipmentListAvailableItemsResponse,
  type WarehouseEquipmentListConfirmSelectionRequest,
  type WarehouseEquipmentListConfirmSelectionResponse,
  type WarehouseEquipmentListConfirmUnitRequest,
  type WarehouseEquipmentListItemUpdateRequest,
  type WarehouseEquipmentListItemUpdateResponse,
  type WarehouseEquipmentListLookupQuery,
  type WarehouseEquipmentListLookupResponse,
  type WarehouseEquipmentListUnitMutationResponse,
  type WarehouseImportDuplicateStrategy,
  type WarehouseImportExecuteResponse,
  type WarehouseImportFileFormat,
  type WarehouseImportPreviewResponse,
  type WarehouseImportPurgeResponse,
  type WarehouseImportStats,
  type WarehouseEquipmentModelsBulkUpdateRequest,
  type WarehouseEquipmentModelsBulkUpdateResponse,
  type WarehouseItemModel,
  type WarehouseItemModelCreateRequest,
  type WarehouseItemModelDetail,
  type WarehouseItemModelUpdateRequest,
  type CompanyUnitType,
  type CompanyUnitUsersResponse,
  type CompanyUnitUsersUpdateRequest,
  type UserCompanyUnitsResponse,
  type UserCompanyUnitsUpdateRequest,
  type WarehouseLocation,
  type WarehouseLocationCreateRequest,
  type WarehouseLocationQuery,
  type WarehouseLocationUpdateRequest,
  type WarehouseMyUnitsResponse,
  type MaintenanceCandidate,
  type MaintenanceCostCreateRequest,
  type MaintenanceCostUpdateRequest,
  type MaintenanceDiscardRequest,
  type MaintenanceOrderCreateRequest,
  type MaintenanceOrderDetail,
  type MaintenanceOrderListQuery,
  type MaintenanceOrderUpdateRequest,
  type MaintenanceOrdersResponse,
  type MaintenanceOptionsResponse,
  type MaintenancePersonSummary,
  type MaintenanceResolveRequest,
  type WarehouseModelsQuery,
  type WarehouseScanOptionsQuery,
  type WarehouseScanOptionsResponse,
  type WarehouseScanRequest,
  type WarehouseScanResponse,
  type WarehouseSeparationListDetail,
  type WarehouseSeparationListQueueQuery,
  type WarehouseSeparationListQueueResponse,
  type WarehouseReturnCheckConfirmRequest,
  type WarehouseReturnCheckConfirmResponse,
  type WarehouseReturnCheckEventsQuery,
  type WarehouseReturnCheckEventsResponse,
  type WarehouseReturnCheckHistoryQuery,
  type WarehouseReturnCheckHistoryResponse,
  type WarehouseReturnCheckItemsQuery,
  type WarehouseReturnCheckItemsResponse,
  type WarehouseReturnCheckLookupQuery,
  type WarehouseReturnCheckLookupResponse,
  type WarehouseStatusChangeRequest,
  type WarehouseSummary,
} from '@portalone/shared';
import { ApiError, apiFetchBlob, apiRequest, apiUploadFormData } from '@/lib/api';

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

export async function getGeneralSettings(): Promise<GeneralSettings> {
  return apiRequest('/api/private/settings/general', {
    schema: generalSettingsSchema,
  });
}

export async function updateGeneralSettings(
  input: GeneralSettingsUpdateRequest,
): Promise<GeneralSettings> {
  return apiRequest('/api/private/settings/general', {
    method: 'PATCH',
    body: input,
    schema: generalSettingsSchema,
  });
}

export async function getLogisticsTeamTemplatesCatalog(): Promise<LogisticsTeamTemplatesCatalogResponse> {
  return apiRequest('/api/private/settings/logistics/team-templates', {
    schema: logisticsTeamTemplatesCatalogResponseSchema,
  });
}

export async function upsertLogisticsTeamTemplate(
  input: LogisticsTeamTemplateUpsertRequest,
): Promise<LogisticsTeamTemplate> {
  const body = logisticsTeamTemplateUpsertRequestSchema.parse(input);
  const response = await apiRequest(
    '/api/private/settings/logistics/team-templates',
    {
      method: 'PUT',
      body,
      schema: logisticsTeamTemplateResponseSchema,
    },
  );
  return response.template;
}

export async function deleteLogisticsTeamTemplate(
  templateId: string,
): Promise<void> {
  await apiRequest(
    `/api/private/settings/logistics/team-templates/${templateId}`,
    {
      method: 'DELETE',
      schema: successResponseSchema,
    },
  );
}

export async function listUserJobRoles(
  query: UserJobRolesQuery = {},
): Promise<UserJobRole[]> {
  const params = new URLSearchParams();
  if (query.activeOnly) params.set('activeOnly', 'true');
  const suffix = params.toString() ? `?${params.toString()}` : '';
  const response = await apiRequest(
    `/api/private/settings/user-job-roles${suffix}`,
    { schema: userJobRolesResponseSchema },
  );

  return response.jobRoles;
}

export async function createUserJobRole(
  input: UserJobRoleCreateRequest,
): Promise<UserJobRole> {
  const response = await apiRequest('/api/private/settings/user-job-roles', {
    method: 'POST',
    body: input,
    schema: userJobRoleResponseSchema,
  });

  return response.jobRole;
}

export async function updateUserJobRole(
  id: string,
  input: UserJobRoleUpdateRequest,
): Promise<UserJobRole> {
  const response = await apiRequest(
    `/api/private/settings/user-job-roles/${id}`,
    {
      method: 'PATCH',
      body: input,
      schema: userJobRoleResponseSchema,
    },
  );

  return response.jobRole;
}

export async function deleteUserJobRole(id: string): Promise<void> {
  await apiRequest(`/api/private/settings/user-job-roles/${id}`, {
    method: 'DELETE',
    schema: successResponseSchema,
  });
}

export async function listUserJobFunctions(
  query: UserJobFunctionsQuery = {},
): Promise<UserJobFunction[]> {
  const params = new URLSearchParams();
  if (query.activeOnly) params.set('activeOnly', 'true');
  if (query.roleId) params.set('roleId', query.roleId);
  const suffix = params.toString() ? `?${params.toString()}` : '';
  const response = await apiRequest(
    `/api/private/settings/user-job-functions${suffix}`,
    { schema: userJobFunctionsResponseSchema },
  );

  return response.jobFunctions;
}

export async function createUserJobFunction(
  input: UserJobFunctionCreateRequest,
): Promise<UserJobFunction> {
  const response = await apiRequest('/api/private/settings/user-job-functions', {
    method: 'POST',
    body: input,
    schema: userJobFunctionResponseSchema,
  });

  return response.jobFunction;
}

export async function updateUserJobFunction(
  id: string,
  input: UserJobFunctionUpdateRequest,
): Promise<UserJobFunction> {
  const response = await apiRequest(
    `/api/private/settings/user-job-functions/${id}`,
    {
      method: 'PATCH',
      body: input,
      schema: userJobFunctionResponseSchema,
    },
  );

  return response.jobFunction;
}

export async function deleteUserJobFunction(id: string): Promise<void> {
  await apiRequest(`/api/private/settings/user-job-functions/${id}`, {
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

export async function lookupPersonDocument(input: {
  cpf?: string;
  cnpj?: string;
}): Promise<PersonDocumentLookup | null> {
  const params = new URLSearchParams();
  if (input.cpf) params.set('cpf', input.cpf);
  if (input.cnpj) params.set('cnpj', input.cnpj);

  const response = await apiRequest(
    `/api/private/people/lookup-document?${params.toString()}`,
    { schema: personDocumentLookupResponseSchema },
  );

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

// ---------------------------------------------------------------------------
// CRM settings
// ---------------------------------------------------------------------------

export async function listCrmStagesSettings(): Promise<CrmStage[]> {
  const response = await apiRequest('/api/private/settings/crm/stages', {
    schema: crmStagesResponseSchema,
  });

  return response.stages;
}

export async function createCrmStage(
  input: CrmStageCreateRequest,
): Promise<CrmStage> {
  const response = await apiRequest('/api/private/settings/crm/stages', {
    method: 'POST',
    body: input,
    schema: crmStageResponseSchema,
  });

  return response.stage;
}

export async function updateCrmStage(
  id: string,
  input: CrmStageUpdateRequest,
): Promise<CrmStage> {
  const response = await apiRequest(`/api/private/settings/crm/stages/${id}`, {
    method: 'PATCH',
    body: input,
    schema: crmStageResponseSchema,
  });

  return response.stage;
}

export async function reorderCrmStages(
  input: CrmStageReorderRequest,
): Promise<CrmStage[]> {
  const response = await apiRequest('/api/private/settings/crm/stages/reorder', {
    method: 'PUT',
    body: input,
    schema: crmStagesResponseSchema,
  });

  return response.stages;
}

export async function deleteCrmStage(id: string): Promise<void> {
  await apiRequest(`/api/private/settings/crm/stages/${id}`, {
    method: 'DELETE',
    schema: successResponseSchema,
  });
}

export async function listCrmLeadSourcesSettings(): Promise<CrmReferenceItem[]> {
  const response = await apiRequest('/api/private/settings/crm/lead-sources', {
    schema: crmLeadSourcesResponseSchema,
  });

  return response.leadSources;
}

export async function createCrmLeadSource(
  input: CrmReferenceCreateRequest,
): Promise<CrmReferenceItem> {
  const response = await apiRequest('/api/private/settings/crm/lead-sources', {
    method: 'POST',
    body: input,
    schema: crmLeadSourceResponseSchema,
  });

  return response.leadSource;
}

export async function updateCrmLeadSource(
  id: string,
  input: CrmReferenceUpdateRequest,
): Promise<CrmReferenceItem> {
  const response = await apiRequest(
    `/api/private/settings/crm/lead-sources/${id}`,
    {
      method: 'PATCH',
      body: input,
      schema: crmLeadSourceResponseSchema,
    },
  );

  return response.leadSource;
}

export async function deleteCrmLeadSource(id: string): Promise<void> {
  await apiRequest(`/api/private/settings/crm/lead-sources/${id}`, {
    method: 'DELETE',
    schema: successResponseSchema,
  });
}

export async function listCrmEventLinesSettings(): Promise<CrmReferenceItem[]> {
  const response = await apiRequest('/api/private/settings/crm/event-lines', {
    schema: crmEventLinesResponseSchema,
  });

  return response.eventLines;
}

export async function createCrmEventLine(
  input: CrmReferenceCreateRequest,
): Promise<CrmReferenceItem> {
  const response = await apiRequest('/api/private/settings/crm/event-lines', {
    method: 'POST',
    body: input,
    schema: crmEventLineResponseSchema,
  });

  return response.eventLine;
}

export async function updateCrmEventLine(
  id: string,
  input: CrmReferenceUpdateRequest,
): Promise<CrmReferenceItem> {
  const response = await apiRequest(
    `/api/private/settings/crm/event-lines/${id}`,
    {
      method: 'PATCH',
      body: input,
      schema: crmEventLineResponseSchema,
    },
  );

  return response.eventLine;
}

export async function deleteCrmEventLine(id: string): Promise<void> {
  await apiRequest(`/api/private/settings/crm/event-lines/${id}`, {
    method: 'DELETE',
    schema: successResponseSchema,
  });
}

export async function listCrmEventTypesSettings(): Promise<CrmReferenceItem[]> {
  const response = await apiRequest('/api/private/settings/crm/event-types', {
    schema: crmEventTypesResponseSchema,
  });

  return response.eventTypes;
}

export async function createCrmEventType(
  input: CrmEventTypeCreateRequest,
): Promise<CrmReferenceItem> {
  const response = await apiRequest('/api/private/settings/crm/event-types', {
    method: 'POST',
    body: input,
    schema: crmEventTypeResponseSchema,
  });

  return response.eventType;
}

export async function updateCrmEventType(
  id: string,
  input: CrmEventTypeUpdateRequest,
): Promise<CrmReferenceItem> {
  const response = await apiRequest(
    `/api/private/settings/crm/event-types/${id}`,
    {
      method: 'PATCH',
      body: input,
      schema: crmEventTypeResponseSchema,
    },
  );

  return response.eventType;
}

export async function deleteCrmEventType(id: string): Promise<void> {
  await apiRequest(`/api/private/settings/crm/event-types/${id}`, {
    method: 'DELETE',
    schema: successResponseSchema,
  });
}

export async function listCrmEventComplexitiesSettings(): Promise<
  CrmEventComplexity[]
> {
  const response = await apiRequest('/api/private/settings/crm/event-complexities', {
    schema: crmEventComplexitiesResponseSchema,
  });

  return response.eventComplexities;
}

export async function createCrmEventComplexity(
  input: CrmEventComplexityCreateRequest,
): Promise<CrmEventComplexity> {
  const response = await apiRequest('/api/private/settings/crm/event-complexities', {
    method: 'POST',
    body: input,
    schema: crmEventComplexityResponseSchema,
  });

  return response.eventComplexity;
}

export async function updateCrmEventComplexity(
  id: string,
  input: CrmEventComplexityUpdateRequest,
): Promise<CrmEventComplexity> {
  const response = await apiRequest(
    `/api/private/settings/crm/event-complexities/${id}`,
    {
      method: 'PATCH',
      body: input,
      schema: crmEventComplexityResponseSchema,
    },
  );

  return response.eventComplexity;
}

export async function deleteCrmEventComplexity(id: string): Promise<void> {
  await apiRequest(`/api/private/settings/crm/event-complexities/${id}`, {
    method: 'DELETE',
    schema: successResponseSchema,
  });
}

export async function listCrmLossReasonsSettings(): Promise<CrmReferenceItem[]> {
  const response = await apiRequest('/api/private/settings/crm/loss-reasons', {
    schema: crmLossReasonsResponseSchema,
  });

  return response.lossReasons;
}

export async function createCrmLossReason(
  input: CrmReferenceCreateRequest,
): Promise<CrmReferenceItem> {
  const response = await apiRequest('/api/private/settings/crm/loss-reasons', {
    method: 'POST',
    body: input,
    schema: crmLossReasonResponseSchema,
  });

  return response.lossReason;
}

export async function updateCrmLossReason(
  id: string,
  input: CrmReferenceUpdateRequest,
): Promise<CrmReferenceItem> {
  const response = await apiRequest(
    `/api/private/settings/crm/loss-reasons/${id}`,
    {
      method: 'PATCH',
      body: input,
      schema: crmLossReasonResponseSchema,
    },
  );

  return response.lossReason;
}

export async function deleteCrmLossReason(id: string): Promise<void> {
  await apiRequest(`/api/private/settings/crm/loss-reasons/${id}`, {
    method: 'DELETE',
    schema: successResponseSchema,
  });
}

// ---------------------------------------------------------------------------
// CRM leads
// ---------------------------------------------------------------------------

export async function listCrmBoard(query: CrmBoardQuery): Promise<CrmBoardResponse> {
  const params = new URLSearchParams();

  if (query.q) params.set('q', query.q);
  if (query.ownerUserId) params.set('ownerUserId', query.ownerUserId);
  if (query.scope) params.set('scope', query.scope);
  if (query.leadSourceId) params.set('leadSourceId', query.leadSourceId);
  if (query.eventTypeId) params.set('eventTypeId', query.eventTypeId);
  if (query.stageId) params.set('stageId', query.stageId);
  params.set('includeLost', String(query.includeLost ?? false));
  params.set('includeWon', String(query.includeWon ?? false));
  params.set('overdueTasksOnly', String(query.overdueTasksOnly ?? false));
  params.set('limit', String(query.limit ?? 10));
  params.set('offset', String(query.offset ?? 0));

  const suffix = params.toString() ? `?${params.toString()}` : '';
  return apiRequest(`/api/private/crm/board${suffix}`, {
    schema: crmBoardResponseSchema,
  });
}

export async function getCrmOptions(): Promise<CrmOptionsResponse> {
  return apiRequest('/api/private/crm/options', {
    schema: crmOptionsResponseSchema,
  });
}

export async function listCrmPeopleSuggestions(
  search: string,
): Promise<CrmPersonSuggestion[]> {
  const params = new URLSearchParams();
  if (search.trim()) params.set('search', search.trim());
  const suffix = params.toString() ? `?${params.toString()}` : '';
  const response = await apiRequest(
    `/api/private/crm/people-suggestions${suffix}`,
    { schema: crmPeopleSuggestionsResponseSchema },
  );
  return response.items;
}

export async function getWarehouseDashboard(): Promise<WarehouseDashboardKpi> {
  const response = await apiRequest('/api/private/dashboard/warehouse', {
    schema: warehouseDashboardResponseSchema,
  });

  return response.warehouse;
}

export async function getCrmDashboard(
  query: CrmDashboardQuery,
): Promise<CrmDashboardResponse> {
  const params = new URLSearchParams({
    period: query.period,
    scope: query.scope,
  });

  if (query.dateFrom) params.set('dateFrom', query.dateFrom);
  if (query.dateTo) params.set('dateTo', query.dateTo);
  if (query.ownerUserId) params.set('ownerUserId', query.ownerUserId);
  if (query.sourceId) params.set('sourceId', query.sourceId);
  if (query.eventTypeId) params.set('eventTypeId', query.eventTypeId);
  if (query.eventLineId) params.set('eventLineId', query.eventLineId);

  return apiRequest(`/api/private/dashboard/crm?${params.toString()}`, {
    schema: crmDashboardResponseSchema,
  });
}

export async function winCrmLead(id: string): Promise<CrmLead> {
  const response = await apiRequest(`/api/private/crm/leads/${id}/mark-won`, {
    method: 'POST',
    schema: crmLeadWinResponseSchema,
  });

  return response.lead;
}

export async function getCrmLead(id: string): Promise<CrmLead> {
  const response = await apiRequest(`/api/private/crm/leads/${id}`, {
    schema: crmLeadResponseSchema,
  });

  return response.lead;
}

export async function createCrmLead(input: CrmLeadCreateRequest): Promise<CrmLead> {
  const response = await apiRequest('/api/private/crm/leads', {
    method: 'POST',
    body: input,
    schema: crmLeadResponseSchema,
  });

  return response.lead;
}

export async function updateCrmLead(
  id: string,
  input: CrmLeadUpdateRequest,
): Promise<CrmLead> {
  const response = await apiRequest(`/api/private/crm/leads/${id}`, {
    method: 'PATCH',
    body: input,
    schema: crmLeadResponseSchema,
  });

  return response.lead;
}

export async function moveCrmLeadStage(id: string, stageId: string): Promise<CrmLead> {
  const response = await apiRequest(`/api/private/crm/leads/${id}/move-stage`, {
    method: 'POST',
    body: { stageId },
    schema: crmLeadResponseSchema,
  });

  return response.lead;
}

export async function loseCrmLead(
  id: string,
  input: CrmLoseLeadRequest,
): Promise<CrmLead> {
  const response = await apiRequest(`/api/private/crm/leads/${id}/lose`, {
    method: 'POST',
    body: input,
    schema: crmLeadResponseSchema,
  });

  return response.lead;
}

export async function reopenCrmLead(id: string): Promise<CrmLead> {
  const response = await apiRequest(`/api/private/crm/leads/${id}/reopen`, {
    method: 'POST',
    body: {},
    schema: crmLeadResponseSchema,
  });

  return response.lead;
}

export async function createCrmLeadActivity(
  id: string,
  input: CrmActivityCreateRequest,
): Promise<CrmLead> {
  const response = await apiRequest(`/api/private/crm/leads/${id}/activities`, {
    method: 'POST',
    body: input,
    schema: crmLeadResponseSchema,
  });

  return response.lead;
}

export async function completeCrmLeadActivity(
  id: string,
  activityId: string,
  completionNotes: string | null,
): Promise<CrmLead> {
  const response = await apiRequest(
    `/api/private/crm/leads/${id}/activities/${activityId}/complete`,
    {
      method: 'POST',
      body: { completionNotes },
      schema: crmLeadResponseSchema,
    },
  );

  return response.lead;
}

export async function uploadCrmLeadDocument(
  leadId: string,
  input: {
    kind: CrmDocumentKind;
    amountCents: number | null;
    notes: string | null;
    file: File;
  },
): Promise<{ document: CrmLeadDocument; lead: CrmLead }> {
  const formData = new FormData();
  formData.set('kind', input.kind);
  formData.set('file', input.file);

  if (input.amountCents !== null) {
    formData.set('amountCents', String(input.amountCents));
  }

  if (input.notes) {
    formData.set('notes', input.notes);
  }

  const response = await apiUploadFormData(
    `/api/private/crm/leads/${leadId}/documents`,
    formData,
    crmDocumentResponseSchema,
  );

  return { document: response.document, lead: response.lead };
}

export async function approveCrmLeadDocument(
  leadId: string,
  documentId: string,
): Promise<CrmLead> {
  const response = await apiRequest(
    `/api/private/crm/leads/${leadId}/documents/${documentId}/approve`,
    {
      method: 'POST',
      body: {},
      schema: crmLeadResponseSchema,
    },
  );

  return response.lead;
}

export async function deleteCrmLeadDocument(
  leadId: string,
  documentId: string,
): Promise<CrmLead> {
  const response = await apiRequest(
    `/api/private/crm/leads/${leadId}/documents/${documentId}`,
    {
      method: 'DELETE',
      schema: crmLeadResponseSchema,
    },
  );

  return response.lead;
}

export async function fetchCrmLeadDocumentBlob(
  leadId: string,
  documentId: string,
): Promise<Blob> {
  return apiFetchBlob(
    `/api/private/crm/leads/${leadId}/documents/${documentId}/file`,
  );
}

// ---------------------------------------------------------------------------
// Contract templates and assets
// ---------------------------------------------------------------------------

export async function uploadContractAsset(
  kind: ContractAssetKind,
  file: File,
): Promise<ContractAsset> {
  const formData = new FormData();
  formData.set('kind', kind);
  formData.set('file', file);

  const response = await apiUploadFormData(
    '/api/private/contract-assets',
    formData,
    contractAssetResponseSchema,
  );

  return response.asset;
}

export async function fetchContractAssetBlob(assetId: string): Promise<Blob> {
  return apiFetchBlob(`/api/private/contract-assets/${assetId}/file`);
}

export async function getContractTemplateMeta(): Promise<ContractTemplateMetaResponse> {
  return apiRequest('/api/private/contract-templates/meta', {
    schema: contractTemplateMetaResponseSchema,
  });
}

export async function listContractTemplates(
  query: ContractTemplatesQuery,
): Promise<ContractTemplateListItem[]> {
  const params = new URLSearchParams();

  if (query.q) params.set('q', query.q);
  if (query.visibility) params.set('visibility', query.visibility);
  if (query.partyType) params.set('partyType', query.partyType);
  if (query.eventLineId) params.set('eventLineId', query.eventLineId);
  if (query.eventTypeId) params.set('eventTypeId', query.eventTypeId);
  if (query.isActive !== undefined) params.set('isActive', String(query.isActive));

  const suffix = params.toString() ? `?${params.toString()}` : '';
  const response = await apiRequest(`/api/private/contract-templates${suffix}`, {
    schema: contractTemplatesResponseSchema,
  });

  return response.templates;
}

export async function getContractTemplate(id: string): Promise<ContractTemplate> {
  const response = await apiRequest(`/api/private/contract-templates/${id}`, {
    schema: contractTemplateResponseSchema,
  });

  return response.template;
}

export async function createContractTemplate(
  input: ContractTemplateCreateRequest,
): Promise<ContractTemplate> {
  const response = await apiRequest('/api/private/contract-templates', {
    method: 'POST',
    body: input,
    schema: contractTemplateResponseSchema,
  });

  return response.template;
}

export async function updateContractTemplate(
  id: string,
  input: ContractTemplateUpdateRequest,
): Promise<ContractTemplate> {
  const response = await apiRequest(`/api/private/contract-templates/${id}`, {
    method: 'PATCH',
    body: input,
    schema: contractTemplateResponseSchema,
  });

  return response.template;
}

export async function duplicateContractTemplate(
  id: string,
  input: ContractTemplateDuplicateRequest = { visibility: 'PRIVATE' },
): Promise<ContractTemplate> {
  const response = await apiRequest(`/api/private/contract-templates/${id}/duplicate`, {
    method: 'POST',
    body: input,
    schema: contractTemplateResponseSchema,
  });

  return response.template;
}

export async function deleteContractTemplate(id: string): Promise<void> {
  await apiRequest(`/api/private/contract-templates/${id}`, {
    method: 'DELETE',
    schema: successResponseSchema,
  });
}

export async function fetchContractTemplatePreviewBlob(id: string): Promise<Blob> {
  return apiFetchBlob(`/api/private/contract-templates/${id}/preview-pdf`, {
    method: 'POST',
  });
}

// ---------------------------------------------------------------------------
// Lead contracts and versions
// ---------------------------------------------------------------------------

export async function listContracts(
  query: ContractListQuery,
): Promise<ContractListResponse> {
  const params = new URLSearchParams({
    page: String(query.page),
    pageSize: String(query.pageSize),
  });

  if (query.q) params.set('q', query.q);
  if (query.status) params.set('status', query.status);
  if (query.personType) params.set('personType', query.personType);
  if (query.producerId) params.set('producerId', query.producerId);

  return apiRequest(`/api/private/contracts?${params.toString()}`, {
    schema: contractListResponseSchema,
  });
}

export async function listPendingContractLeads(
  query: ContractPendingLeadQuery,
): Promise<ContractPendingLeadsResponse> {
  const params = new URLSearchParams();
  if (query.q) params.set('q', query.q);
  if (query.ownerUserId) params.set('ownerUserId', query.ownerUserId);
  const suffix = params.toString() ? `?${params.toString()}` : '';

  return apiRequest(`/api/private/contracts/pending-leads${suffix}`, {
    schema: contractPendingLeadsResponseSchema,
  });
}

export async function getContract(
  id: string,
  versionId?: string,
): Promise<ContractDetail> {
  const suffix = versionId
    ? `?versionId=${encodeURIComponent(versionId)}`
    : '';
  const response = await apiRequest(`/api/private/contracts/${id}${suffix}`, {
    schema: contractDetailResponseSchema,
  });

  return response.contract;
}

export async function createContract(
  input: ContractCreateRequest,
): Promise<ContractDetail> {
  const response = await apiRequest('/api/private/contracts', {
    method: 'POST',
    body: input,
    schema: contractDetailResponseSchema,
  });

  return response.contract;
}

export async function createContractVersion(
  contractId: string,
  input: ContractVersionCreateRequest,
): Promise<ContractDetail> {
  const response = await apiRequest(`/api/private/contracts/${contractId}/versions`, {
    method: 'POST',
    body: input,
    schema: contractDetailResponseSchema,
  });

  return response.contract;
}

export async function updateContractVersion(
  contractId: string,
  versionId: string,
  input: ContractVersionUpdateRequest,
): Promise<ContractDetail> {
  const response = await apiRequest(
    `/api/private/contracts/${contractId}/versions/${versionId}`,
    {
      method: 'PATCH',
      body: input,
      schema: contractDetailResponseSchema,
    },
  );

  return response.contract;
}

export async function finalizeContractVersion(
  contractId: string,
  versionId: string,
): Promise<ContractDetail> {
  const response = await apiRequest(
    `/api/private/contracts/${contractId}/versions/${versionId}/finalize`,
    {
      method: 'POST',
      body: {},
      schema: contractDetailResponseSchema,
    },
  );

  return response.contract;
}

export async function uploadContractVersionPhotos(
  contractId: string,
  versionId: string,
  files: File[],
): Promise<ContractDetail> {
  const formData = new FormData();

  for (const file of files) {
    formData.append('files', file);
  }

  const response = await apiUploadFormData(
    `/api/private/contracts/${contractId}/versions/${versionId}/photos`,
    formData,
    contractDetailResponseSchema,
  );

  return response.contract;
}

export async function updateContractPhoto(
  contractId: string,
  versionId: string,
  photoId: string,
  input: ContractPhotoUpdateRequest,
): Promise<ContractDetail> {
  const response = await apiRequest(
    `/api/private/contracts/${contractId}/versions/${versionId}/photos/${photoId}`,
    {
      method: 'PATCH',
      body: input,
      schema: contractDetailResponseSchema,
    },
  );

  return response.contract;
}

export async function deleteContractPhoto(
  contractId: string,
  versionId: string,
  photoId: string,
): Promise<ContractDetail> {
  const response = await apiRequest(
    `/api/private/contracts/${contractId}/versions/${versionId}/photos/${photoId}`,
    {
      method: 'DELETE',
      schema: contractDetailResponseSchema,
    },
  );

  return response.contract;
}

export async function signContract(contractId: string): Promise<ContractDetail> {
  const response = await apiRequest(`/api/private/contracts/${contractId}/sign`, {
    method: 'POST',
    body: {},
    schema: contractDetailResponseSchema,
  });

  return response.contract;
}

export async function submitContractForApproval(
  contractId: string,
): Promise<ContractDetail> {
  const response = await apiRequest(
    `/api/private/contracts/${contractId}/submit-for-approval`,
    {
      method: 'POST',
      body: {},
      schema: contractDetailResponseSchema,
    },
  );

  return response.contract;
}

export async function approveContractForSignature(
  contractId: string,
): Promise<ContractDetail> {
  const response = await apiRequest(
    `/api/private/contracts/${contractId}/approve-for-signature`,
    {
      method: 'POST',
      body: {},
      schema: contractDetailResponseSchema,
    },
  );

  return response.contract;
}

export async function uploadSignedContractPdf(
  contractId: string,
  file: File,
): Promise<ContractDetail> {
  const formData = new FormData();
  formData.set('file', file);

  const response = await apiUploadFormData(
    `/api/private/contracts/${contractId}/signed-pdf`,
    formData,
    contractDetailResponseSchema,
  );

  return response.contract;
}

export async function fetchSignedContractPdfBlob(
  contractId: string,
): Promise<Blob> {
  return apiFetchBlob(`/api/private/contracts/${contractId}/signed-pdf`);
}

export async function cancelContract(contractId: string): Promise<ContractDetail> {
  const response = await apiRequest(`/api/private/contracts/${contractId}/cancel`, {
    method: 'POST',
    body: {},
    schema: contractDetailResponseSchema,
  });

  return response.contract;
}

export async function fetchContractVersionPdfBlob(
  contractId: string,
  versionId: string,
  download = false,
): Promise<Blob> {
  return apiFetchBlob(
    `/api/private/contracts/${contractId}/versions/${versionId}/pdf${
      download ? '?download=1' : ''
    }`,
  );
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

export async function listEvents(
  query: EventListQuery,
): Promise<EventListResponse> {
  const params = new URLSearchParams({
    scope: query.scope,
    status: query.status,
    contractStatus: query.contractStatus,
    logisticsWindow: query.logisticsWindow,
    page: String(query.page),
    pageSize: String(query.pageSize),
  });

  if (query.q) params.set('q', query.q);
  if (query.ownerUserId) params.set('ownerUserId', query.ownerUserId);
  if (query.dateFrom) params.set('dateFrom', query.dateFrom);
  if (query.dateTo) params.set('dateTo', query.dateTo);

  return apiRequest(`/api/private/events?${params.toString()}`, {
    schema: eventListResponseSchema,
  });
}

export async function getEvent(id: string): Promise<EventDetail> {
  const response = await apiRequest(`/api/private/events/${id}`, {
    schema: eventResponseSchema,
  });

  return response.event;
}

export async function updateEvent(
  id: string,
  input: EventUpdateRequest,
): Promise<EventDetail> {
  const response = await apiRequest(`/api/private/events/${id}`, {
    method: 'PATCH',
    body: input,
    schema: eventResponseSchema,
  });

  return response.event;
}

export async function updateEventLogisticsWindow(
  id: string,
  input: EventLogisticsWindowRequest,
): Promise<EventDetail> {
  const response = await apiRequest(
    `/api/private/events/${id}/logistics-window`,
    {
      method: 'PATCH',
      body: input,
      schema: eventResponseSchema,
    },
  );

  return response.event;
}

export async function changeEventStatus(
  id: string,
  input: EventStatusChangeRequest,
): Promise<EventDetail> {
  const response = await apiRequest(`/api/private/events/${id}/status`, {
    method: 'POST',
    body: input,
    schema: eventResponseSchema,
  });

  return response.event;
}

export async function createEventActivity(
  id: string,
  input: EventActivityCreateRequest,
): Promise<EventDetail> {
  const response = await apiRequest(`/api/private/events/${id}/activities`, {
    method: 'POST',
    body: input,
    schema: eventResponseSchema,
  });

  return response.event;
}

export async function fetchEventProjectDocumentBlob(
  eventId: string,
  documentId: string,
): Promise<Blob> {
  return apiFetchBlob(
    `/api/private/events/${eventId}/project-documents/${documentId}/file`,
  );
}

// ---------------------------------------------------------------------------
// Logistics / Logística
// ---------------------------------------------------------------------------

export async function getLogisticsKpiSummary(): Promise<LogisticsKpiSummary> {
  const response = await apiRequest('/api/private/logistics/summary', {
    schema: logisticsKpiSummaryResponseSchema,
  });
  return response.summary;
}

export async function listEventTechnicalProjects(
  eventId: string,
): Promise<TechnicalProjectListResponse> {
  return apiRequest(`/api/private/events/${eventId}/technical-projects`, {
    schema: technicalProjectListResponseSchema,
  });
}

export async function uploadEventTechnicalProject(
  eventId: string,
  file: File,
): Promise<TechnicalProjectUploadResponse> {
  const formData = new FormData();
  formData.set('file', file, file.name);
  return apiUploadFormData(
    `/api/private/events/${eventId}/technical-projects`,
    formData,
    technicalProjectUploadResponseSchema,
  );
}

export async function fetchCurrentTechnicalProjectBlob(
  eventId: string,
): Promise<Blob> {
  return apiFetchBlob(
    `/api/private/events/${eventId}/technical-projects/current/download`,
  );
}

export async function fetchTechnicalProjectVersionBlob(
  eventId: string,
  versionId: string,
): Promise<Blob> {
  return apiFetchBlob(
    `/api/private/events/${eventId}/technical-projects/${versionId}/download`,
  );
}

export async function fetchSeparatedEquipmentPdfBlob(
  eventId: string,
): Promise<Blob> {
  return apiFetchBlob(
    `/api/private/events/${eventId}/separated-equipment-pdf`,
  );
}

export async function listLogisticsEvents(
  query: LogisticsEventListQuery,
): Promise<LogisticsEventListResponse> {
  const params = new URLSearchParams();
  if (query.q) params.set('q', query.q);
  if (query.status) params.set('status', query.status);
  if (query.equipmentStatus) {
    params.set('equipmentStatus', query.equipmentStatus);
  }
  if (query.listStatus) params.set('listStatus', query.listStatus);
  if (query.logisticsWindow) params.set('logisticsWindow', query.logisticsWindow);
  if (query.allocationProgress) {
    params.set('allocationProgress', query.allocationProgress);
  }
  if (query.dateFrom) params.set('dateFrom', query.dateFrom);
  if (query.dateTo) params.set('dateTo', query.dateTo);
  params.set('page', String(query.page));
  params.set('pageSize', String(query.pageSize));

  return apiRequest(`/api/private/logistics/events?${params.toString()}`, {
    schema: logisticsEventListResponseSchema,
  });
}

export async function getLogisticsEvent(
  eventId: string,
): Promise<LogisticsEventDetailResponse> {
  return apiRequest(`/api/private/logistics/events/${eventId}`, {
    schema: logisticsEventDetailResponseSchema,
  });
}

export async function updateLogisticsEventTravel(
  eventId: string,
  isTravel: boolean,
  syncVenue = false,
): Promise<EventTravelUpdateResponse> {
  return apiRequest(`/api/private/logistics/events/${eventId}/travel`, {
    method: 'PATCH',
    body: { isTravel, syncVenue },
    schema: eventTravelUpdateResponseSchema,
  });
}

export async function getEventTeamBoard(
  query: Partial<EventTeamBoardQuery> = {},
): Promise<EventTeamBoardResponse> {
  const params = new URLSearchParams();
  if (query.search?.trim()) params.set('search', query.search.trim());
  if (query.dateFrom) params.set('dateFrom', query.dateFrom);
  if (query.dateTo) params.set('dateTo', query.dateTo);
  if (query.includePast !== undefined) {
    params.set('includePast', query.includePast ? 'true' : 'false');
  }
  if (query.eventId) params.set('eventId', query.eventId);
  if (query.eventLineIds && query.eventLineIds.length > 0) {
    params.set('eventLineIds', query.eventLineIds.join(','));
  }
  const suffix = params.toString();
  const response = await apiRequest(
    `/api/private/logistics/team-board${suffix ? `?${suffix}` : ''}`,
    { schema: eventTeamBoardResponseSchema },
  );
  return response;
}

export async function getLogisticsEventLines(): Promise<
  EventTeamEventLineOption[]
> {
  const response = await apiRequest('/api/private/logistics/event-lines', {
    schema: eventTeamEventLinesResponseSchema,
  });
  return response.eventLines;
}

export async function getEventTeamPicker(
  eventId: string,
  query: Partial<EventTeamPickerQuery> = {},
): Promise<EventTeamPickerResponse> {
  const params = new URLSearchParams();
  if (query.search?.trim()) params.set('search', query.search.trim());
  const suffix = params.toString();
  return apiRequest(
    `/api/private/logistics/events/${eventId}/team/picker${suffix ? `?${suffix}` : ''}`,
    { schema: eventTeamPickerResponseSchema },
  );
}

export async function getEventTeam(
  eventId: string,
): Promise<EventTeamResponse> {
  return apiRequest(`/api/private/logistics/events/${eventId}/team`, {
    schema: eventTeamResponseSchema,
  });
}

export async function getEventTeamCandidates(
  query: EventTeamCandidatesQuery,
): Promise<EventTeamCandidate[]> {
  const params = new URLSearchParams({
    eventId: query.eventId,
    mode: query.mode,
  });
  if (query.workDate) params.set('workDate', query.workDate);
  if (query.search) params.set('search', query.search);
  const response = await apiRequest(
    `/api/private/logistics/team/candidates?${params.toString()}`,
    { schema: eventTeamCandidatesResponseSchema },
  );
  return response.candidates;
}

export async function updateEventTeamCoordinator(
  eventId: string,
  input: EventTeamCoordinatorUpdateRequest,
): Promise<EventTeamResponse> {
  const response = await apiRequest(
    `/api/private/logistics/events/${eventId}/team/coordinator`,
    {
      method: 'PATCH',
      body: input,
      schema: eventTeamCoordinatorResponseSchema,
    },
  );
  return response.team;
}

export async function updateEventTeamDayCounts(
  eventId: string,
  input: EventTeamDayCountsRequest,
): Promise<EventTeamResponse> {
  const response = await apiRequest(
    `/api/private/logistics/events/${eventId}/team/days/counts`,
    {
      method: 'PUT',
      body: input,
      schema: eventTeamMutationResponseSchema,
    },
  );
  return response.team;
}

export async function createEventTeamDay(
  eventId: string,
  input: EventTeamDayCreateRequest,
): Promise<EventTeamResponse> {
  const response = await apiRequest(
    `/api/private/logistics/events/${eventId}/team/days`,
    {
      method: 'POST',
      body: input,
      schema: eventTeamDayResponseSchema,
    },
  );
  return response.team;
}

export async function updateEventTeamDay(
  eventId: string,
  dayId: string,
  input: EventTeamDayUpdateRequest,
): Promise<EventTeamResponse> {
  const response = await apiRequest(
    `/api/private/logistics/events/${eventId}/team/days/${dayId}`,
    {
      method: 'PATCH',
      body: input,
      schema: eventTeamDayResponseSchema,
    },
  );
  return response.team;
}

export async function deleteEventTeamDay(
  eventId: string,
  dayId: string,
): Promise<EventTeamResponse> {
  const response = await apiRequest(
    `/api/private/logistics/events/${eventId}/team/days/${dayId}`,
    {
      method: 'DELETE',
      schema: eventTeamMutationResponseSchema,
    },
  );
  return response.team;
}

export async function createEventTeamAssignment(
  eventId: string,
  dayId: string,
  input: EventTeamAssignmentCreateRequest,
): Promise<EventTeamResponse> {
  const response = await apiRequest(
    `/api/private/logistics/events/${eventId}/team/days/${dayId}/assignments`,
    {
      method: 'POST',
      body: input,
      schema: eventTeamAssignmentResponseSchema,
    },
  );
  return response.team;
}

export async function updateEventTeamAssignment(
  eventId: string,
  assignmentId: string,
  input: EventTeamAssignmentUpdateRequest,
): Promise<EventTeamResponse> {
  const response = await apiRequest(
    `/api/private/logistics/events/${eventId}/team/assignments/${assignmentId}`,
    {
      method: 'PATCH',
      body: input,
      schema: eventTeamAssignmentResponseSchema,
    },
  );
  return response.team;
}

export async function deleteEventTeamAssignment(
  eventId: string,
  assignmentId: string,
): Promise<EventTeamResponse> {
  const response = await apiRequest(
    `/api/private/logistics/events/${eventId}/team/assignments/${assignmentId}`,
    {
      method: 'DELETE',
      schema: eventTeamMutationResponseSchema,
    },
  );
  return response.team;
}

export async function getEventTeamTechnicalExecutionUsers(
  eventId?: string,
): Promise<EventTeamTechnicalExecutionUser[]> {
  const params = new URLSearchParams();
  if (eventId) params.set('eventId', eventId);
  const suffix = params.toString();
  const response = await apiRequest(
    `/api/private/logistics/team/technical-execution-users${suffix ? `?${suffix}` : ''}`,
    { schema: eventTeamTechnicalExecutionUsersResponseSchema },
  );
  return response.users;
}

export async function syncEventTechnicalExecutionTeam(
  eventId: string,
  input: EventTeamTechnicalExecutionSyncRequest,
): Promise<EventTeamResponse> {
  const response = await apiRequest(
    `/api/private/logistics/events/${eventId}/team/technical-execution`,
    {
      method: 'POST',
      body: input,
      schema: eventTeamMutationResponseSchema,
    },
  );
  return response.team;
}

export async function getLogisticsAvailableUnits(
  eventId: string,
  query: LogisticsAvailableUnitsQuery,
): Promise<LogisticsAvailableUnitsResponse> {
  const params = new URLSearchParams();
  params.set('demandId', query.demandId);
  if (query.q) params.set('q', query.q);
  params.set('limit', String(query.limit ?? 30));
  return apiRequest(
    `/api/private/warehouse/dispatch/events/${eventId}/available-units?${params.toString()}`,
    { schema: logisticsAvailableUnitsResponseSchema },
  );
}

export async function listWarehouseDispatchEvents(
  query: WarehouseDispatchEventListQuery,
): Promise<WarehouseDispatchEventListResponse> {
  const params = new URLSearchParams();
  if (query.q) params.set('q', query.q);
  if (query.eventStatus) params.set('eventStatus', query.eventStatus);
  if (query.dispatchStatus) params.set('dispatchStatus', query.dispatchStatus);
  if (query.dateFrom) params.set('dateFrom', query.dateFrom);
  if (query.dateTo) params.set('dateTo', query.dateTo);
  params.set('page', String(query.page));
  params.set('pageSize', String(query.pageSize));
  return apiRequest(
    `/api/private/warehouse/dispatch/events?${params.toString()}`,
    { schema: warehouseDispatchEventListResponseSchema },
  );
}

export async function getWarehouseDispatchEvent(
  eventId: string,
): Promise<WarehouseDispatchEventDetailResponse> {
  return apiRequest(`/api/private/warehouse/dispatch/events/${eventId}`, {
    schema: warehouseDispatchEventDetailResponseSchema,
  });
}

export async function createLogisticsDemand(
  eventId: string,
  input: LogisticsDemandCreateRequest,
): Promise<void> {
  await apiRequest(`/api/private/logistics/events/${eventId}/demands`, {
    method: 'POST',
    body: input,
    schema: logisticsActionResponseSchema,
  });
}

export async function updateLogisticsDemand(
  demandId: string,
  input: LogisticsDemandUpdateRequest,
): Promise<void> {
  await apiRequest(`/api/private/logistics/demands/${demandId}`, {
    method: 'PATCH',
    body: input,
    schema: logisticsActionResponseSchema,
  });
}

export async function deleteLogisticsDemand(demandId: string): Promise<void> {
  await apiRequest(`/api/private/logistics/demands/${demandId}`, {
    method: 'DELETE',
    schema: logisticsActionResponseSchema,
  });
}

export async function applyLogisticsKit(
  eventId: string,
  input: LogisticsKitApplyRequest,
): Promise<void> {
  await apiRequest(`/api/private/logistics/events/${eventId}/kits`, {
    method: 'POST',
    body: input,
    schema: logisticsActionResponseSchema,
  });
}

export async function deleteLogisticsKitGroup(
  eventId: string,
  kitGroupId: string,
): Promise<void> {
  await apiRequest(
    `/api/private/logistics/events/${eventId}/kit-groups/${kitGroupId}`,
    {
      method: 'DELETE',
      schema: logisticsActionResponseSchema,
    },
  );
}

export async function sendLogisticsListToWarehouse(
  eventId: string,
): Promise<void> {
  await apiRequest(
    `/api/private/logistics/events/${eventId}/send-to-warehouse`,
    { method: 'POST', schema: logisticsActionResponseSchema },
  );
}

export async function returnLogisticsListToDraft(
  eventId: string,
): Promise<void> {
  await apiRequest(
    `/api/private/logistics/events/${eventId}/return-to-draft`,
    { method: 'POST', schema: logisticsActionResponseSchema },
  );
}

export async function getEventEquipmentLists(
  eventId: string,
): Promise<EquipmentListsResponse> {
  return apiRequest(
    `/api/private/logistics/events/${eventId}/equipment-lists`,
    { schema: equipmentListsResponseSchema },
  );
}

export async function sendEventEquipmentList(
  eventId: string,
): Promise<EquipmentListActionResponse> {
  return apiRequest(
    `/api/private/logistics/events/${eventId}/equipment-lists/send`,
    { method: 'POST', schema: equipmentListActionResponseSchema },
  );
}

export async function reopenEventEquipmentList(
  eventId: string,
  listId: string,
): Promise<EquipmentListActionResponse> {
  return apiRequest(
    `/api/private/logistics/events/${eventId}/equipment-lists/${listId}/reopen`,
    { method: 'POST', schema: equipmentListActionResponseSchema },
  );
}

export async function updateWarehouseEquipmentListItem(
  listId: string,
  itemId: string,
  input: WarehouseEquipmentListItemUpdateRequest,
): Promise<WarehouseEquipmentListItemUpdateResponse> {
  return apiRequest(
    `/api/private/warehouse/equipment-lists/${listId}/items/${itemId}`,
    {
      method: 'PATCH',
      body: input,
      schema: warehouseEquipmentListItemUpdateResponseSchema,
    },
  );
}

export async function listWarehouseSeparationLists(
  query: WarehouseSeparationListQueueQuery = {},
): Promise<WarehouseSeparationListQueueResponse> {
  const params = new URLSearchParams();
  if (query.search?.trim()) params.set('search', query.search.trim());
  if (query.status) params.set('status', query.status);
  const suffix = params.toString() ? `?${params.toString()}` : '';
  return apiRequest(`/api/private/warehouse/equipment-lists${suffix}`, {
    schema: warehouseSeparationListQueueResponseSchema,
  });
}

export async function getWarehouseSeparationListDetail(
  listId: string,
): Promise<WarehouseSeparationListDetail> {
  return apiRequest(`/api/private/warehouse/equipment-lists/${listId}`, {
    schema: warehouseSeparationListDetailSchema,
  });
}

export async function startWarehouseEquipmentListSeparation(
  listId: string,
): Promise<EquipmentListActionResponse> {
  return apiRequest(
    `/api/private/warehouse/equipment-lists/${listId}/start-separation`,
    {
      method: 'POST',
      schema: equipmentListActionResponseSchema,
    },
  );
}

export async function lookupWarehouseEquipmentListUnit(
  listId: string,
  query: WarehouseEquipmentListLookupQuery,
): Promise<WarehouseEquipmentListLookupResponse> {
  const params = new URLSearchParams({
    code: query.code,
    mode: query.mode ?? 'ADDED',
  });
  try {
    return await apiRequest(
      `/api/private/warehouse/equipment-lists/${listId}/lookup-item?${params.toString()}`,
      { schema: warehouseEquipmentListLookupResponseSchema },
    );
  } catch (error) {
    if (error instanceof ApiError && error.payload) {
      const parsed = warehouseEquipmentListLookupResponseSchema.safeParse(
        error.payload,
      );
      if (parsed.success) return parsed.data;
    }
    throw error;
  }
}

export async function confirmWarehouseEquipmentListUnit(
  listId: string,
  input: WarehouseEquipmentListConfirmUnitRequest,
): Promise<WarehouseEquipmentListUnitMutationResponse> {
  const body = warehouseEquipmentListConfirmUnitRequestSchema.parse(input);
  return apiRequest(
    `/api/private/warehouse/equipment-lists/${listId}/confirm-unit`,
    {
      method: 'POST',
      body,
      schema: warehouseEquipmentListUnitMutationResponseSchema,
    },
  );
}

export async function listWarehouseEquipmentListAvailableItems(
  listId: string,
  itemId: string,
): Promise<WarehouseEquipmentListAvailableItemsResponse> {
  return apiRequest(
    `/api/private/warehouse/equipment-lists/${listId}/items/${itemId}/available-items`,
    { schema: warehouseEquipmentListAvailableItemsResponseSchema },
  );
}

export async function confirmWarehouseEquipmentListSelection(
  listId: string,
  itemId: string,
  input: WarehouseEquipmentListConfirmSelectionRequest,
): Promise<WarehouseEquipmentListConfirmSelectionResponse> {
  const body = warehouseEquipmentListConfirmSelectionRequestSchema.parse(input);
  return apiRequest(
    `/api/private/warehouse/equipment-lists/${listId}/items/${itemId}/confirm-selection`,
    {
      method: 'POST',
      body,
      schema: warehouseEquipmentListConfirmSelectionResponseSchema,
    },
  );
}

export async function removeWarehouseEquipmentListUnit(
  listId: string,
  itemId: string,
  unitRecordId: string,
): Promise<WarehouseEquipmentListUnitMutationResponse> {
  return apiRequest(
    `/api/private/warehouse/equipment-lists/${listId}/items/${itemId}/units/${unitRecordId}`,
    {
      method: 'DELETE',
      schema: warehouseEquipmentListUnitMutationResponseSchema,
    },
  );
}

export async function listWarehouseReturnCheckEvents(
  query: WarehouseReturnCheckEventsQuery,
): Promise<WarehouseReturnCheckEventsResponse> {
  const params = new URLSearchParams();
  params.set('limit', String(query.limit));
  return apiRequest(
    `/api/private/warehouse/return-check/events?${params.toString()}`,
    { schema: warehouseReturnCheckEventsResponseSchema },
  );
}

export async function listWarehouseReturnCheckItems(
  query: WarehouseReturnCheckItemsQuery,
): Promise<WarehouseReturnCheckItemsResponse> {
  const params = new URLSearchParams();
  params.set('mode', query.mode);
  params.set('limit', String(query.limit));
  if (query.mode === 'EVENT' && query.eventId) {
    params.set('eventId', query.eventId);
  }
  if (query.search?.trim()) params.set('search', query.search.trim());
  return apiRequest(
    `/api/private/warehouse/return-check/items?${params.toString()}`,
    { schema: warehouseReturnCheckItemsResponseSchema },
  );
}

export async function lookupWarehouseReturnCheckItem(
  query: WarehouseReturnCheckLookupQuery,
): Promise<WarehouseReturnCheckLookupResponse> {
  const params = new URLSearchParams();
  params.set('mode', query.mode);
  params.set('code', query.code);
  if (query.mode === 'EVENT' && query.eventId) {
    params.set('eventId', query.eventId);
  }
  return apiRequest(
    `/api/private/warehouse/return-check/lookup?${params.toString()}`,
    { schema: warehouseReturnCheckLookupResponseSchema },
  );
}

export async function confirmWarehouseReturnCheck(
  input: WarehouseReturnCheckConfirmRequest,
): Promise<WarehouseReturnCheckConfirmResponse> {
  const body = warehouseReturnCheckConfirmRequestSchema.parse(input);
  return apiRequest('/api/private/warehouse/return-check/confirm', {
    method: 'POST',
    body,
    schema: warehouseReturnCheckConfirmResponseSchema,
  });
}

export async function listWarehouseReturnCheckHistory(
  query: WarehouseReturnCheckHistoryQuery,
): Promise<WarehouseReturnCheckHistoryResponse> {
  const params = new URLSearchParams();
  params.set('limit', String(query.limit));
  if (query.eventId) params.set('eventId', query.eventId);
  if (query.outcome && query.outcome !== 'ALL') {
    params.set('outcome', query.outcome);
  }
  if (query.search?.trim()) params.set('search', query.search.trim());
  return apiRequest(
    `/api/private/warehouse/return-check/history?${params.toString()}`,
    { schema: warehouseReturnCheckHistoryResponseSchema },
  );
}

export async function getEventStatusLogs(
  eventId: string,
): Promise<EventStatusLogsResponse> {
  return apiRequest(`/api/private/events/${eventId}/status-logs`, {
    schema: eventStatusLogsResponseSchema,
  });
}

export async function getMyEvents(
  query: Partial<MyEventsQuery> = {},
): Promise<MyEventsResponse> {
  const params = new URLSearchParams();
  if (query.year !== undefined) params.set('year', String(query.year));
  if (query.month !== undefined) params.set('month', String(query.month));
  const suffix = params.toString();
  return apiRequest(`/api/private/my-events${suffix ? `?${suffix}` : ''}`, {
    schema: myEventsResponseSchema,
  });
}

export async function submitMyEventInvoice(input: {
  eventIds: string[];
  referenceYear: number;
  referenceMonth?: number | null;
  file: File;
}): Promise<MyEventInvoiceResponse> {
  const form = new FormData();
  form.set('file', input.file, input.file.name);
  for (const eventId of input.eventIds) {
    form.append('eventIds', eventId);
  }
  form.set('referenceYear', String(input.referenceYear));
  if (input.referenceMonth != null) {
    form.set('referenceMonth', String(input.referenceMonth));
  }
  return apiUploadFormData(
    '/api/private/my-events/invoices',
    form,
    myEventInvoiceResponseSchema,
  );
}

export async function resubmitMyEventInvoice(
  invoiceId: string,
  input: { file: File },
): Promise<MyEventInvoiceResponse> {
  const form = new FormData();
  form.set('file', input.file, input.file.name);
  return apiUploadFormData(
    `/api/private/my-events/invoices/${invoiceId}/resubmit`,
    form,
    myEventInvoiceResponseSchema,
  );
}

export async function fetchMyEventInvoicePdfBlob(
  invoiceId: string,
): Promise<Blob> {
  return apiFetchBlob(`/api/private/my-events/invoices/${invoiceId}/file`);
}

export async function listFinanceEventInvoices(
  query: Partial<FinanceEventInvoiceListQuery> = {},
): Promise<FinanceEventInvoiceItem[]> {
  const params = new URLSearchParams();
  if (query.status) params.set('status', query.status);
  if (query.year !== undefined) params.set('year', String(query.year));
  if (query.month !== undefined) params.set('month', String(query.month));
  if (query.search?.trim()) params.set('search', query.search.trim());
  const suffix = params.toString();
  const response = await apiRequest(
    `/api/private/finance/event-invoices${suffix ? `?${suffix}` : ''}`,
    { schema: financeEventInvoiceListResponseSchema },
  );
  return response.items;
}

export async function fetchFinanceEventInvoicePdfBlob(
  invoiceId: string,
): Promise<Blob> {
  return apiFetchBlob(
    `/api/private/finance/event-invoices/${invoiceId}/file`,
  );
}

export async function reviewFinanceEventInvoice(
  invoiceId: string,
  input: FinanceEventInvoiceReviewRequest,
): Promise<FinanceEventInvoiceItem> {
  const response = await apiRequest(
    `/api/private/finance/event-invoices/${invoiceId}/review`,
    {
      method: 'PATCH',
      body: input,
      schema: financeEventInvoiceResponseSchema,
    },
  );
  return response.invoice;
}

export async function listCoordinatorEvents(
  query: Partial<CoordinatorEventsQuery> = {},
): Promise<CoordinatorEventsResponse> {
  const params = new URLSearchParams();
  if (query.search?.trim()) params.set('search', query.search.trim());
  if (query.includePast !== undefined) {
    params.set('includePast', query.includePast ? 'true' : 'false');
  }
  if (query.coordinatorUserId) {
    params.set('coordinatorUserId', query.coordinatorUserId);
  }
  const suffix = params.toString();
  return apiRequest(
    `/api/private/coordinator/events${suffix ? `?${suffix}` : ''}`,
    { schema: coordinatorEventsResponseSchema },
  );
}

export async function getCoordinatorEvent(
  eventId: string,
): Promise<CoordinatorEventDetail> {
  return apiRequest(`/api/private/coordinator/events/${eventId}`, {
    schema: coordinatorEventDetailSchema,
  });
}

export async function registerCoordinatorCheckpoint(
  eventId: string,
  dayId: string,
  input: CoordinatorCheckpointRequest,
): Promise<CoordinatorCheckpointResponse> {
  const body = coordinatorCheckpointRequestSchema.parse(input);
  return apiRequest(
    `/api/private/coordinator/events/${eventId}/days/${dayId}/checkpoint`,
    {
      method: 'POST',
      body,
      schema: coordinatorCheckpointResponseSchema,
    },
  );
}

export async function createCoordinatorDay(
  eventId: string,
  input: CoordinatorDayCreateRequest,
): Promise<CoordinatorDayCreateResponse> {
  const body = coordinatorDayCreateRequestSchema.parse(input);
  return apiRequest(`/api/private/coordinator/events/${eventId}/days`, {
    method: 'POST',
    body,
    schema: coordinatorDayCreateResponseSchema,
  });
}

export async function getCoordinatorCandidates(
  eventId: string,
  query: Partial<CoordinatorCandidatesQuery> = {},
): Promise<CoordinatorCandidate[]> {
  const params = new URLSearchParams();
  if (query.workDate) params.set('workDate', query.workDate);
  if (query.search?.trim()) params.set('search', query.search.trim());
  const suffix = params.toString();
  const response = await apiRequest(
    `/api/private/coordinator/events/${eventId}/candidates${suffix ? `?${suffix}` : ''}`,
    { schema: coordinatorCandidatesResponseSchema },
  );
  return response.candidates;
}

export async function createCoordinatorAssignment(
  eventId: string,
  dayId: string,
  input: CoordinatorAssignmentCreateRequest,
): Promise<CoordinatorAssignmentCreateResponse> {
  const body = coordinatorAssignmentCreateRequestSchema.parse(input);
  return apiRequest(
    `/api/private/coordinator/events/${eventId}/days/${dayId}/assignments`,
    {
      method: 'POST',
      body,
      schema: coordinatorAssignmentCreateResponseSchema,
    },
  );
}

export async function updateCoordinatorAttendance(
  eventId: string,
  assignmentId: string,
  input: CoordinatorAttendanceUpdateRequest,
): Promise<CoordinatorAttendanceUpdateResponse> {
  const body = coordinatorAttendanceUpdateRequestSchema.parse(input);
  return apiRequest(
    `/api/private/coordinator/events/${eventId}/assignments/${assignmentId}/attendance`,
    {
      method: 'PATCH',
      body,
      schema: coordinatorAttendanceUpdateResponseSchema,
    },
  );
}

export async function listLogisticsKits(
  query: LogisticsKitsQuery = { q: undefined, isActive: 'true' },
): Promise<LogisticsKit[]> {
  const params = new URLSearchParams();
  if (query.q) params.set('q', query.q);
  if (query.categoryId) params.set('categoryId', query.categoryId);
  if (query.unitId) params.set('unitId', query.unitId);
  if (query.eventId) params.set('eventId', query.eventId);
  if (query.isActive) params.set('isActive', query.isActive);
  if (query.limit) params.set('limit', String(query.limit));
  const suffix = params.toString();
  const response = await apiRequest(
    `/api/private/logistics/kits${suffix ? `?${suffix}` : ''}`,
    { schema: logisticsKitsResponseSchema },
  );
  return response.kits;
}

export async function getLogisticsKit(id: string): Promise<LogisticsKit> {
  const response = await apiRequest(`/api/private/logistics/kits/${id}`, {
    schema: logisticsKitResponseSchema,
  });
  return response.kit;
}

export async function createLogisticsKit(
  input: LogisticsKitCreateRequest,
): Promise<LogisticsKit> {
  const response = await apiRequest('/api/private/logistics/kits', {
    method: 'POST',
    body: input,
    schema: logisticsKitResponseSchema,
  });
  return response.kit;
}

export async function updateLogisticsKit(
  id: string,
  input: LogisticsKitUpdateRequest,
): Promise<LogisticsKit> {
  const response = await apiRequest(`/api/private/logistics/kits/${id}`, {
    method: 'PATCH',
    body: input,
    schema: logisticsKitResponseSchema,
  });
  return response.kit;
}

export async function setLogisticsKitActive(
  id: string,
  isActive: boolean,
): Promise<LogisticsKit> {
  const response = await apiRequest(
    `/api/private/logistics/kits/${id}/archive`,
    {
      method: 'PATCH',
      body: { isActive },
      schema: logisticsKitResponseSchema,
    },
  );
  return response.kit;
}

export async function listLogisticsCatalogModels(
  eventId: string,
  query: LogisticsCatalogModelsQuery,
): Promise<LogisticsCatalogModel[]> {
  const params = new URLSearchParams();
  params.set('targetType', query.targetType);
  if (query.categoryId) params.set('categoryId', query.categoryId);
  if (query.unitId) params.set('unitId', query.unitId);
  if (query.q) params.set('q', query.q);
  params.set('limit', String(query.limit ?? 30));
  const response = await apiRequest(
    `/api/private/logistics/events/${eventId}/catalog-models?${params.toString()}`,
    { schema: logisticsCatalogModelsResponseSchema },
  );
  return response.items;
}

export async function getLogisticsAvailabilityBreakdown(
  eventId: string,
  query: LogisticsAvailabilityBreakdownQuery,
): Promise<LogisticsAvailabilityBreakdownResponse> {
  const params = new URLSearchParams();
  params.set('targetType', query.targetType);
  params.set('targetId', query.targetId);
  return apiRequest(
    `/api/private/logistics/events/${eventId}/availability-breakdown?${params.toString()}`,
    { schema: logisticsAvailabilityBreakdownResponseSchema },
  );
}

export async function getLogisticsModelAvailability(
  eventId: string,
): Promise<LogisticsCatalogModel[]> {
  const response = await apiRequest(
    `/api/private/logistics/events/${eventId}/model-availability`,
    { schema: logisticsModelAvailabilityResponseSchema },
  );
  return response.items;
}

export async function createLogisticsAllocation(
  demandId: string,
  input: LogisticsAllocationCreateRequest,
): Promise<void> {
  await apiRequest(
    `/api/private/warehouse/dispatch/demands/${demandId}/allocations`,
    {
      method: 'POST',
      body: input,
      schema: logisticsActionResponseSchema,
    },
  );
}

export async function autoAllocateWarehouseDispatchEvent(
  eventId: string,
  input: WarehouseAutoAllocateRequest = {},
): Promise<number> {
  const response = await apiRequest(
    `/api/private/warehouse/dispatch/events/${eventId}/auto-allocate`,
    {
      method: 'POST',
      body: input,
      schema: logisticsActionResponseSchema,
    },
  );
  return response.affectedCount ?? 0;
}

export async function deleteLogisticsAllocation(
  allocationId: string,
): Promise<void> {
  await apiRequest(
    `/api/private/warehouse/dispatch/allocations/${allocationId}`,
    {
      method: 'DELETE',
      schema: logisticsActionResponseSchema,
    },
  );
}

export async function checkoutLogisticsAllocation(
  allocationId: string,
): Promise<void> {
  await apiRequest(
    `/api/private/warehouse/dispatch/allocations/${allocationId}/checkout`,
    {
      method: 'POST',
      schema: logisticsActionResponseSchema,
    },
  );
}

export async function checkoutAllLogistics(eventId: string): Promise<void> {
  await apiRequest(
    `/api/private/warehouse/dispatch/events/${eventId}/checkout-all`,
    {
      method: 'POST',
      schema: logisticsActionResponseSchema,
    },
  );
}

export async function checkinLogisticsAllocation(
  allocationId: string,
  input: LogisticsCheckinRequest = { damagedChildren: [] },
): Promise<void> {
  await apiRequest(
    `/api/private/warehouse/dispatch/allocations/${allocationId}/checkin`,
    {
      method: 'POST',
      body: input,
      schema: logisticsActionResponseSchema,
    },
  );
}

export async function checkinAllLogistics(eventId: string): Promise<void> {
  await apiRequest(
    `/api/private/warehouse/dispatch/events/${eventId}/checkin-all`,
    {
      method: 'POST',
      schema: logisticsActionResponseSchema,
    },
  );
}

export async function registerLogisticsDamage(
  allocationId: string,
  input: LogisticsDamageRequest,
): Promise<void> {
  await apiRequest(
    `/api/private/warehouse/dispatch/allocations/${allocationId}/damage`,
    {
      method: 'POST',
      body: input,
      schema: logisticsActionResponseSchema,
    },
  );
}

export async function updateLogisticsWindow(
  eventId: string,
  input: EventLogisticsWindowRequest,
): Promise<void> {
  await apiRequest(`/api/private/logistics/events/${eventId}/window`, {
    method: 'PATCH',
    body: input,
    schema: logisticsActionResponseSchema,
  });
}

// ---------------------------------------------------------------------------
// Warehouse / Armazém
// ---------------------------------------------------------------------------

export async function getWarehouseSummary(): Promise<WarehouseSummary> {
  const response = await apiRequest('/api/private/warehouse/summary', {
    schema: warehouseSummaryResponseSchema,
  });
  return response.summary;
}

export async function listLogisticsCatalogCategories(): Promise<WarehouseCategory[]> {
  const response = await apiRequest('/api/private/logistics/catalog/categories', {
    schema: warehouseCategoriesResponseSchema,
  });
  return response.categories;
}

export async function listLogisticsCatalogItemModels(
  query: WarehouseModelsQuery,
): Promise<WarehouseItemModel[]> {
  const params = new URLSearchParams();
  if (query.categoryId) params.set('categoryId', query.categoryId);
  if (query.unitId) params.set('unitId', query.unitId);
  if (query.q) params.set('q', query.q);
  if (query.isActive) params.set('isActive', query.isActive);
  if (query.itemKind) params.set('itemKind', query.itemKind);
  if (query.equipmentMode) params.set('equipmentMode', query.equipmentMode);
  if (query.trackByAsset !== undefined) {
    params.set('trackByAsset', String(query.trackByAsset));
  }
  if (query.limit) params.set('limit', String(query.limit));
  if (query.pageSize) params.set('pageSize', String(query.pageSize));
  const suffix = params.toString();
  const response = await apiRequest(
    `/api/private/logistics/catalog/item-models${suffix ? `?${suffix}` : ''}`,
    { schema: warehouseItemModelsResponseSchema },
  );
  return response.items;
}

export async function listLogisticsCatalogCaseModels(
  query: WarehouseModelsQuery,
): Promise<WarehouseCaseModel[]> {
  const params = new URLSearchParams();
  if (query.categoryId) params.set('categoryId', query.categoryId);
  if (query.unitId) params.set('unitId', query.unitId);
  if (query.q) params.set('q', query.q);
  if (query.isActive) params.set('isActive', query.isActive);
  if (query.limit) params.set('limit', String(query.limit));
  if (query.pageSize) params.set('pageSize', String(query.pageSize));
  const suffix = params.toString();
  const response = await apiRequest(
    `/api/private/logistics/catalog/case-models${suffix ? `?${suffix}` : ''}`,
    { schema: warehouseCaseModelsResponseSchema },
  );
  return response.items;
}

export async function listWarehouseCategories(): Promise<WarehouseCategory[]> {
  const response = await apiRequest('/api/private/warehouse/categories', {
    schema: warehouseCategoriesResponseSchema,
  });
  return response.categories;
}

export async function createWarehouseCategory(
  input: WarehouseCategoryCreateRequest,
): Promise<WarehouseCategory> {
  const response = await apiRequest('/api/private/warehouse/categories', {
    method: 'POST',
    body: input,
    schema: warehouseCategoryResponseSchema,
  });
  return response.category;
}

export async function updateWarehouseCategory(
  id: string,
  input: WarehouseCategoryUpdateRequest,
): Promise<WarehouseCategory> {
  const response = await apiRequest(`/api/private/warehouse/categories/${id}`, {
    method: 'PATCH',
    body: input,
    schema: warehouseCategoryResponseSchema,
  });
  return response.category;
}

export async function setWarehouseCategoryActive(
  id: string,
  isActive: boolean,
): Promise<WarehouseCategory> {
  const response = await apiRequest(
    `/api/private/warehouse/categories/${id}/archive`,
    {
      method: 'PATCH',
      body: { isActive } satisfies WarehouseArchiveRequest,
      schema: warehouseCategoryResponseSchema,
    },
  );
  return response.category;
}

export async function listWarehouseItemModels(
  query: WarehouseModelsQuery,
): Promise<WarehouseItemModel[]> {
  const params = new URLSearchParams();
  if (query.categoryId) params.set('categoryId', query.categoryId);
  if (query.unitId) params.set('unitId', query.unitId);
  if (query.q) params.set('q', query.q);
  if (query.isActive) params.set('isActive', query.isActive);
  if (query.itemKind) params.set('itemKind', query.itemKind);
  if (query.equipmentMode) params.set('equipmentMode', query.equipmentMode);
  if (query.trackByAsset !== undefined) {
    params.set('trackByAsset', String(query.trackByAsset));
  }
  if (query.limit) params.set('limit', String(query.limit));
  if (query.pageSize) params.set('pageSize', String(query.pageSize));
  const suffix = params.toString();
  const response = await apiRequest(
    `/api/private/warehouse/item-models${suffix ? `?${suffix}` : ''}`,
    { schema: warehouseItemModelsResponseSchema },
  );
  return response.items;
}

export async function getWarehouseItemModel(
  id: string,
): Promise<WarehouseItemModelDetail> {
  const response = await apiRequest(`/api/private/warehouse/item-models/${id}`, {
    schema: warehouseItemModelDetailResponseSchema,
  });
  return response.itemModel;
}

export async function createWarehouseItemModel(
  input: WarehouseItemModelCreateRequest,
): Promise<WarehouseItemModel> {
  const response = await apiRequest('/api/private/warehouse/item-models', {
    method: 'POST',
    body: input,
    schema: warehouseItemModelResponseSchema,
  });
  return response.itemModel;
}

export async function updateWarehouseItemModel(
  id: string,
  input: WarehouseItemModelUpdateRequest,
): Promise<WarehouseItemModel> {
  const response = await apiRequest(`/api/private/warehouse/item-models/${id}`, {
    method: 'PATCH',
    body: input,
    schema: warehouseItemModelResponseSchema,
  });
  return response.itemModel;
}

export async function bulkUpdateWarehouseItemModels(
  input: WarehouseEquipmentModelsBulkUpdateRequest,
): Promise<WarehouseEquipmentModelsBulkUpdateResponse> {
  return apiRequest('/api/private/warehouse/item-models/bulk-update', {
    method: 'POST',
    body: input,
    schema: warehouseEquipmentModelsBulkUpdateResponseSchema,
  });
}

export async function setWarehouseItemModelActive(
  id: string,
  isActive: boolean,
): Promise<WarehouseItemModel> {
  const response = await apiRequest(
    `/api/private/warehouse/item-models/${id}/archive`,
    {
      method: 'PATCH',
      body: { isActive },
      schema: warehouseItemModelResponseSchema,
    },
  );
  return response.itemModel;
}

export async function uploadWarehouseItemModelImage(
  id: string,
  file: File,
): Promise<WarehouseItemModel> {
  const form = new FormData();
  form.append('file', file);
  const response = await apiUploadFormData(
    `/api/private/warehouse/item-models/${id}/image`,
    form,
    warehouseItemModelResponseSchema,
  );
  return response.itemModel;
}

export async function deleteWarehouseItemModelImage(
  id: string,
): Promise<WarehouseItemModel> {
  const response = await apiRequest(
    `/api/private/warehouse/item-models/${id}/image`,
    { method: 'DELETE', schema: warehouseItemModelResponseSchema },
  );
  return response.itemModel;
}

export async function listWarehouseCaseModels(
  query: WarehouseModelsQuery,
): Promise<WarehouseCaseModel[]> {
  const params = new URLSearchParams();
  if (query.categoryId) params.set('categoryId', query.categoryId);
  if (query.unitId) params.set('unitId', query.unitId);
  if (query.q) params.set('q', query.q);
  if (query.isActive) params.set('isActive', query.isActive);
  if (query.limit) params.set('limit', String(query.limit));
  if (query.pageSize) params.set('pageSize', String(query.pageSize));
  const suffix = params.toString();
  const response = await apiRequest(
    `/api/private/warehouse/case-models${suffix ? `?${suffix}` : ''}`,
    { schema: warehouseCaseModelsResponseSchema },
  );
  return response.items;
}

export async function createWarehouseCaseModel(
  input: WarehouseCaseModelCreateRequest,
): Promise<WarehouseCaseModel> {
  const response = await apiRequest('/api/private/warehouse/case-models', {
    method: 'POST',
    body: input,
    schema: warehouseCaseModelResponseSchema,
  });
  return response.caseModel;
}

export async function getWarehouseCaseModel(
  id: string,
): Promise<WarehouseCaseModel> {
  const response = await apiRequest(
    `/api/private/warehouse/case-models/${id}`,
    { schema: warehouseCaseModelResponseSchema },
  );
  return response.caseModel;
}

export async function updateWarehouseCaseModel(
  id: string,
  input: WarehouseCaseModelUpdateRequest,
): Promise<WarehouseCaseModelUpdateResponse> {
  return apiRequest(`/api/private/warehouse/case-models/${id}`, {
    method: 'PATCH',
    body: input,
    schema: warehouseCaseModelUpdateResponseSchema,
  });
}

export async function setWarehouseCaseModelActive(
  id: string,
  isActive: boolean,
): Promise<WarehouseCaseModel> {
  const response = await apiRequest(
    `/api/private/warehouse/case-models/${id}/archive`,
    {
      method: 'PATCH',
      body: { isActive },
      schema: warehouseCaseModelResponseSchema,
    },
  );
  return response.caseModel;
}

export async function uploadWarehouseCaseModelImage(
  id: string,
  file: File,
): Promise<WarehouseCaseModel> {
  const form = new FormData();
  form.append('file', file);
  const response = await apiUploadFormData(
    `/api/private/warehouse/case-models/${id}/image`,
    form,
    warehouseCaseModelResponseSchema,
  );
  return response.caseModel;
}

export async function deleteWarehouseCaseModelImage(
  id: string,
): Promise<WarehouseCaseModel> {
  const response = await apiRequest(
    `/api/private/warehouse/case-models/${id}/image`,
    { method: 'DELETE', schema: warehouseCaseModelResponseSchema },
  );
  return response.caseModel;
}

export async function listWarehouses(
  query: WarehouseLocationQuery,
): Promise<WarehouseLocation[]> {
  const params = new URLSearchParams({ isActive: query.isActive });
  if (query.q) params.set('q', query.q);
  if (query.limit) params.set('limit', String(query.limit));

  const response = await apiRequest(
    `/api/private/settings/warehouses?${params.toString()}`,
    { schema: warehousesResponseSchema },
  );
  return response.warehouses;
}

export async function getWarehouse(id: string): Promise<WarehouseLocation> {
  const response = await apiRequest(
    `/api/private/settings/warehouses/${id}`,
    { schema: warehouseResponseSchema },
  );
  return response.warehouse;
}

export async function listWarehouseContactOptions(
  query: WarehouseContactOptionsQuery,
): Promise<WarehouseContactUser[]> {
  const params = new URLSearchParams({ limit: String(query.limit) });
  if (query.q) params.set('q', query.q);

  const response = await apiRequest(
    `/api/private/settings/warehouses/contact-options?${params.toString()}`,
    { schema: warehouseContactOptionsResponseSchema },
  );
  return response.users;
}

export async function createWarehouse(
  input: WarehouseLocationCreateRequest,
): Promise<WarehouseLocation> {
  const response = await apiRequest('/api/private/settings/warehouses', {
    method: 'POST',
    body: input,
    schema: warehouseResponseSchema,
  });
  return response.warehouse;
}

export async function updateWarehouse(
  id: string,
  input: WarehouseLocationUpdateRequest,
): Promise<WarehouseLocation> {
  const response = await apiRequest(
    `/api/private/settings/warehouses/${id}`,
    {
      method: 'PATCH',
      body: input,
      schema: warehouseResponseSchema,
    },
  );
  return response.warehouse;
}

export async function setWarehouseActive(
  id: string,
  isActive: boolean,
): Promise<WarehouseLocation> {
  const response = await apiRequest(
    `/api/private/settings/warehouses/${id}/archive`,
    {
      method: 'PATCH',
      body: { isActive },
      schema: warehouseResponseSchema,
    },
  );
  return response.warehouse;
}

export async function listWarehouseAssets(
  query: Partial<WarehouseAssetListQuery> & {
    page: number;
    pageSize: number;
  },
): Promise<WarehouseAssetsResponse> {
  const params = new URLSearchParams({
    status: query.status ?? 'ALL',
    inCase: query.inCase ?? 'ALL',
    caseLink: query.caseLink ?? 'ALL',
    equipmentMode: query.equipmentMode ?? 'ALL',
    page: String(query.page),
    pageSize: String(query.pageSize),
  });
  if (query.q) params.set('q', query.q);
  if (query.categoryId) params.set('categoryId', query.categoryId);
  if (query.itemModelId) params.set('itemModelId', query.itemModelId);
  if (query.warehouseId) params.set('warehouseId', query.warehouseId);

  return apiRequest(`/api/private/warehouse/assets?${params.toString()}`, {
    schema: warehouseAssetsResponseSchema,
  });
}

export async function getWarehouseAsset(
  id: string,
): Promise<WarehouseAssetDetail> {
  const response = await apiRequest(`/api/private/warehouse/assets/${id}`, {
    schema: warehouseAssetResponseSchema,
  });
  return response.asset;
}

function companyUnitQueryParams(query: Partial<WarehouseLocationQuery>): string {
  const params = new URLSearchParams();
  if (query.isActive) params.set('isActive', query.isActive);
  if (query.q) params.set('q', query.q);
  if (query.limit) params.set('limit', String(query.limit));
  if (query.unitType) params.set('unitType', query.unitType);
  if (query.hasWarehouse !== undefined) {
    params.set('hasWarehouse', query.hasWarehouse ? 'true' : 'false');
  }
  const value = params.toString();
  return value ? `?${value}` : '';
}

export async function listCompanyUnits(
  query: Partial<WarehouseLocationQuery> & { unitType?: CompanyUnitType } = {},
): Promise<WarehouseLocation[]> {
  const response = await apiRequest(
    `/api/private/company-units${companyUnitQueryParams(query)}`,
    { schema: companyUnitsResponseSchema },
  );
  return response.units;
}

export async function createCompanyUnit(
  input: WarehouseLocationCreateRequest,
): Promise<WarehouseLocation> {
  const response = await apiRequest('/api/private/company-units', {
    method: 'POST',
    body: input,
    schema: companyUnitResponseSchema,
  });
  return response.unit;
}

export async function updateCompanyUnit(
  id: string,
  input: WarehouseLocationUpdateRequest,
): Promise<WarehouseLocation> {
  const response = await apiRequest(`/api/private/company-units/${id}`, {
    method: 'PATCH',
    body: input,
    schema: companyUnitResponseSchema,
  });
  return response.unit;
}

export async function setCompanyUnitActive(
  id: string,
  isActive: boolean,
): Promise<WarehouseLocation> {
  const response = await apiRequest(`/api/private/company-units/${id}/archive`, {
    method: 'PATCH',
    body: { isActive },
    schema: companyUnitResponseSchema,
  });
  return response.unit;
}

export async function deleteCompanyUnit(id: string): Promise<void> {
  await apiRequest(`/api/private/company-units/${id}`, {
    method: 'DELETE',
    schema: successResponseSchema,
  });
}

export async function getCompanyUnitUsers(
  unitId: string,
): Promise<CompanyUnitUsersResponse> {
  return apiRequest(`/api/private/company-units/${unitId}/users`, {
    schema: companyUnitUsersResponseSchema,
  });
}

export async function setCompanyUnitUsers(
  unitId: string,
  input: CompanyUnitUsersUpdateRequest,
): Promise<CompanyUnitUsersResponse> {
  return apiRequest(`/api/private/company-units/${unitId}/users`, {
    method: 'PUT',
    body: input,
    schema: companyUnitUsersResponseSchema,
  });
}

export async function getUserCompanyUnits(
  userId: string,
): Promise<UserCompanyUnitsResponse> {
  return apiRequest(`/api/private/users/${userId}/company-units`, {
    schema: userCompanyUnitsResponseSchema,
  });
}

export async function setUserCompanyUnits(
  userId: string,
  input: UserCompanyUnitsUpdateRequest,
): Promise<UserCompanyUnitsResponse> {
  return apiRequest(`/api/private/users/${userId}/company-units`, {
    method: 'PUT',
    body: input,
    schema: userCompanyUnitsResponseSchema,
  });
}

export async function listMaintenanceOrders(
  query: Partial<MaintenanceOrderListQuery> = {},
): Promise<MaintenanceOrdersResponse> {
  const params = new URLSearchParams();
  if (query.search?.trim()) params.set('search', query.search.trim());
  if (query.status) params.set('status', query.status);
  if (query.maintenanceType) params.set('maintenanceType', query.maintenanceType);
  if (query.origin) params.set('origin', query.origin);
  if (query.unitId) params.set('unitId', query.unitId);
  if (query.costCenterUnitId) params.set('costCenterUnitId', query.costCenterUnitId);
  if (query.limit) params.set('limit', String(query.limit));
  const suffix = params.toString() ? `?${params.toString()}` : '';
  return apiRequest(`/api/private/maintenance/orders${suffix}`, {
    schema: maintenanceOrdersResponseSchema,
  });
}

export async function getMaintenanceOrder(
  orderId: string,
): Promise<MaintenanceOrderDetail> {
  const response = await apiRequest(`/api/private/maintenance/orders/${orderId}`, {
    schema: maintenanceOrderResponseSchema,
  });
  return response.order;
}

export async function createMaintenanceOrder(
  input: MaintenanceOrderCreateRequest,
): Promise<MaintenanceOrderDetail> {
  const response = await apiRequest('/api/private/maintenance/orders', {
    method: 'POST',
    body: input,
    schema: maintenanceOrderResponseSchema,
  });
  return response.order;
}

export async function updateMaintenanceOrder(
  orderId: string,
  input: MaintenanceOrderUpdateRequest,
): Promise<MaintenanceOrderDetail> {
  const response = await apiRequest(
    `/api/private/maintenance/orders/${orderId}`,
    {
      method: 'PATCH',
      body: input,
      schema: maintenanceOrderResponseSchema,
    },
  );
  return response.order;
}

export async function addMaintenanceCost(
  orderId: string,
  input: MaintenanceCostCreateRequest,
): Promise<MaintenanceOrderDetail> {
  const response = await apiRequest(
    `/api/private/maintenance/orders/${orderId}/costs`,
    {
      method: 'POST',
      body: input,
      schema: maintenanceOrderResponseSchema,
    },
  );
  return response.order;
}

export async function updateMaintenanceCost(
  orderId: string,
  costId: string,
  input: MaintenanceCostUpdateRequest,
): Promise<MaintenanceOrderDetail> {
  const response = await apiRequest(
    `/api/private/maintenance/orders/${orderId}/costs/${costId}`,
    {
      method: 'PATCH',
      body: input,
      schema: maintenanceOrderResponseSchema,
    },
  );
  return response.order;
}

export async function deleteMaintenanceCost(
  orderId: string,
  costId: string,
): Promise<MaintenanceOrderDetail> {
  const response = await apiRequest(
    `/api/private/maintenance/orders/${orderId}/costs/${costId}`,
    {
      method: 'DELETE',
      schema: maintenanceOrderResponseSchema,
    },
  );
  return response.order;
}

export async function resolveMaintenanceOrder(
  orderId: string,
  input: MaintenanceResolveRequest,
): Promise<MaintenanceOrderDetail> {
  const response = await apiRequest(
    `/api/private/maintenance/orders/${orderId}/resolve`,
    {
      method: 'POST',
      body: input,
      schema: maintenanceOrderResponseSchema,
    },
  );
  return response.order;
}

export async function discardMaintenanceOrder(
  orderId: string,
  input: MaintenanceDiscardRequest,
): Promise<MaintenanceOrderDetail> {
  const response = await apiRequest(
    `/api/private/maintenance/orders/${orderId}/discard`,
    {
      method: 'POST',
      body: input,
      schema: maintenanceOrderResponseSchema,
    },
  );
  return response.order;
}

export async function listMaintenanceCandidates(query: {
  search?: string;
  targetType?: 'ALL' | 'CASE' | 'ASSET' | 'MODEL_QUANTITY';
  limit?: number;
} = {}): Promise<MaintenanceCandidate[]> {
  const params = new URLSearchParams();
  if (query.search?.trim()) params.set('search', query.search.trim());
  if (query.targetType) params.set('targetType', query.targetType);
  if (query.limit) params.set('limit', String(query.limit));
  const suffix = params.toString() ? `?${params.toString()}` : '';
  const response = await apiRequest(
    `/api/private/maintenance/candidates${suffix}`,
    { schema: maintenanceCandidatesResponseSchema },
  );
  return response.items;
}

export async function lookupMaintenanceItem(
  code: string,
): Promise<MaintenanceCandidate> {
  const response = await apiRequest(
    `/api/private/maintenance/lookup?code=${encodeURIComponent(code)}`,
    { schema: maintenanceLookupResponseSchema },
  );
  return response.item;
}

export async function listMaintenanceProviders(
  query: { q?: string; limit?: number } = {},
): Promise<MaintenancePersonSummary[]> {
  const params = new URLSearchParams();
  if (query.q?.trim()) params.set('q', query.q.trim());
  if (query.limit) params.set('limit', String(query.limit));
  const suffix = params.toString() ? `?${params.toString()}` : '';
  const response = await apiRequest(
    `/api/private/maintenance/providers${suffix}`,
    { schema: maintenanceProvidersResponseSchema },
  );
  return response.items;
}

export async function getMaintenanceOptions(): Promise<MaintenanceOptionsResponse> {
  return apiRequest('/api/private/maintenance/options', {
    schema: maintenanceOptionsResponseSchema,
  });
}

export async function fetchMaintenanceMediaBlob(filename: string): Promise<Blob> {
  return apiFetchBlob(
    `/api/private/maintenance/media/${encodeURIComponent(filename)}`,
  );
}

export async function listWarehouseMyUnits(): Promise<WarehouseMyUnitsResponse> {
  return apiRequest('/api/private/warehouse/my-units', {
    schema: warehouseMyUnitsResponseSchema,
  });
}

export async function createWarehouseAssetsBatch(
  input: WarehouseAssetBatchCreateRequest,
): Promise<WarehouseAsset[]> {
  const response = await apiRequest('/api/private/warehouse/assets/batch', {
    method: 'POST',
    body: input,
    schema: warehouseAssetsBatchResponseSchema,
  });
  return response.assets;
}

export async function updateWarehouseAsset(
  id: string,
  input: WarehouseAssetUpdateRequest,
): Promise<WarehouseAssetDetail> {
  const response = await apiRequest(`/api/private/warehouse/assets/${id}`, {
    method: 'PATCH',
    body: input,
    schema: warehouseAssetResponseSchema,
  });
  return response.asset;
}

export async function changeWarehouseAssetStatus(
  id: string,
  input: WarehouseStatusChangeRequest,
): Promise<WarehouseAssetDetail> {
  const response = await apiRequest(`/api/private/warehouse/assets/${id}/status`, {
    method: 'POST',
    body: input,
    schema: warehouseAssetResponseSchema,
  });
  return response.asset;
}

export async function listWarehouseCases(
  query: WarehouseCaseListQuery,
): Promise<WarehouseCasesResponse> {
  const params = new URLSearchParams({
    status: query.status,
    integrityStatus: query.integrityStatus,
    page: String(query.page),
    pageSize: String(query.pageSize),
  });
  if (query.q) params.set('q', query.q);
  if (query.categoryId) params.set('categoryId', query.categoryId);
  if (query.caseModelId) params.set('caseModelId', query.caseModelId);
  if (query.warehouseId) params.set('warehouseId', query.warehouseId);

  return apiRequest(`/api/private/warehouse/cases?${params.toString()}`, {
    schema: warehouseCasesResponseSchema,
  });
}

export async function getWarehouseCase(id: string): Promise<WarehouseCaseDetail> {
  const response = await apiRequest(`/api/private/warehouse/cases/${id}`, {
    schema: warehouseCaseResponseSchema,
  });
  return response.case;
}

export async function createWarehouseCasesBatch(
  input: WarehouseCaseBatchCreateRequest,
): Promise<WarehouseCase[]> {
  const response = await apiRequest('/api/private/warehouse/cases/batch', {
    method: 'POST',
    body: input,
    schema: warehouseCasesBatchResponseSchema,
  });
  return response.cases;
}

export async function listWarehouseCaseAvailableAssets(
  id: string,
  query: WarehouseAvailableAssetsQuery,
): Promise<WarehouseAvailableAssetsResponse> {
  const params = new URLSearchParams({ limit: String(query.limit) });
  if (query.q) params.set('q', query.q);
  if (query.itemModelId) params.set('itemModelId', query.itemModelId);
  return apiRequest(
    `/api/private/warehouse/cases/${id}/available-assets?${params.toString()}`,
    { schema: warehouseAvailableAssetsResponseSchema },
  );
}

export async function updateWarehouseCase(
  id: string,
  input: WarehouseCaseUpdateRequest,
): Promise<WarehouseCaseDetail> {
  const response = await apiRequest(`/api/private/warehouse/cases/${id}`, {
    method: 'PATCH',
    body: input,
    schema: warehouseCaseResponseSchema,
  });
  return response.case;
}

export async function changeWarehouseCaseStatus(
  id: string,
  input: WarehouseStatusChangeRequest,
): Promise<WarehouseCaseDetail> {
  const response = await apiRequest(`/api/private/warehouse/cases/${id}/status`, {
    method: 'POST',
    body: input,
    schema: warehouseCaseResponseSchema,
  });
  return response.case;
}

export async function linkWarehouseCaseAssets(
  id: string,
  input: WarehouseCaseLinkAssetsRequest,
): Promise<WarehouseCaseDetail> {
  const response = await apiRequest(`/api/private/warehouse/cases/${id}/assets`, {
    method: 'POST',
    body: input,
    schema: warehouseCaseResponseSchema,
  });
  return response.case;
}

export async function unlinkWarehouseCaseAsset(
  id: string,
  assetId: string,
): Promise<WarehouseCaseDetail> {
  const response = await apiRequest(
    `/api/private/warehouse/cases/${id}/assets/${assetId}`,
    { method: 'DELETE', schema: warehouseCaseResponseSchema },
  );
  return response.case;
}

export async function setWarehouseCaseQuantityItem(
  id: string,
  input: WarehouseCaseQuantityItemSetRequest,
): Promise<WarehouseCaseDetail> {
  warehouseCaseQuantityItemSetRequestSchema.parse(input);
  const response = await apiRequest(
    `/api/private/warehouse/cases/${id}/quantity-items`,
    {
      method: 'PUT',
      body: input,
      schema: warehouseCaseResponseSchema,
    },
  );
  return response.case;
}

export async function deleteWarehouseCaseQuantityItem(
  id: string,
  equipmentModelId: string,
): Promise<WarehouseCaseDetail> {
  const response = await apiRequest(
    `/api/private/warehouse/cases/${id}/quantity-items/${equipmentModelId}`,
    { method: 'DELETE', schema: warehouseCaseResponseSchema },
  );
  return response.case;
}

export async function bulkCheckoutDemand(
  demandId: string,
  input: WarehouseBulkCheckoutRequest,
): Promise<WarehouseBulkCheckoutResponse> {
  return apiRequest(
    `/api/private/warehouse/dispatch/demands/${demandId}/bulk-checkout`,
    {
      method: 'POST',
      body: input,
      schema: warehouseBulkCheckoutResponseSchema,
    },
  );
}

export async function bulkCheckinDemand(
  demandId: string,
  input: WarehouseBulkCheckinRequest,
): Promise<WarehouseBulkCheckoutResponse> {
  return apiRequest(
    `/api/private/warehouse/dispatch/demands/${demandId}/bulk-checkin`,
    {
      method: 'POST',
      body: input,
      schema: warehouseBulkCheckoutResponseSchema,
    },
  );
}

export async function scanWarehouseEvent(
  eventId: string,
  input: WarehouseScanRequest,
): Promise<WarehouseScanResponse> {
  return apiRequest(
    `/api/private/warehouse/dispatch/events/${eventId}/scan`,
    {
      method: 'POST',
      body: input,
      schema: warehouseScanResponseSchema,
    },
  );
}

export async function listWarehouseScanOptions(
  eventId: string,
  query: WarehouseScanOptionsQuery,
): Promise<WarehouseScanOptionsResponse> {
  const params = new URLSearchParams();
  params.set('mode', query.mode);
  if (query.q) params.set('q', query.q);
  params.set('limit', String(query.limit ?? 30));
  return apiRequest(
    `/api/private/warehouse/dispatch/events/${eventId}/scan-options?${params.toString()}`,
    { schema: warehouseScanOptionsResponseSchema },
  );
}

export async function fetchWarehouseMediaBlob(filename: string): Promise<Blob> {
  return apiFetchBlob(
    `/api/private/warehouse/media/${encodeURIComponent(filename)}`,
  );
}

export async function fetchWarehouseImportTemplateBlob(
  format: WarehouseImportFileFormat,
): Promise<Blob> {
  return apiFetchBlob(
    `/api/private/settings/imports/warehouse/template?format=${format}`,
  );
}

export async function fetchWarehouseExportBlob(
  format: WarehouseImportFileFormat,
): Promise<Blob> {
  return apiFetchBlob(
    `/api/private/settings/imports/warehouse/export?format=${format}`,
  );
}

export async function previewWarehouseImport(
  file: File,
  duplicateStrategy: WarehouseImportDuplicateStrategy,
): Promise<WarehouseImportPreviewResponse> {
  const form = new FormData();
  form.set('file', file, file.name);
  form.set('duplicateStrategy', duplicateStrategy);
  return apiUploadFormData(
    '/api/private/settings/imports/warehouse/preview',
    form,
    warehouseImportPreviewResponseSchema,
  );
}

export async function executeWarehouseImport(input: {
  file: File;
  duplicateStrategy: WarehouseImportDuplicateStrategy;
  ignoreInvalidRows: boolean;
}): Promise<WarehouseImportExecuteResponse> {
  const form = new FormData();
  form.set('file', input.file, input.file.name);
  form.set('duplicateStrategy', input.duplicateStrategy);
  form.set('ignoreInvalidRows', input.ignoreInvalidRows ? 'true' : 'false');
  return apiUploadFormData(
    '/api/private/settings/imports/warehouse/execute',
    form,
    warehouseImportExecuteResponseSchema,
  );
}

export async function getWarehouseImportStats(): Promise<WarehouseImportStats> {
  return apiRequest('/api/private/settings/imports/warehouse/stats', {
    schema: warehouseImportStatsSchema,
  });
}

export async function purgeWarehouseDatabase(
  confirmationText: string,
): Promise<WarehouseImportPurgeResponse> {
  return apiRequest('/api/private/settings/imports/warehouse/purge', {
    method: 'POST',
    body: { confirmationText },
    schema: warehouseImportPurgeResponseSchema,
  });
}

// ---------------------------------------------------------------------------
// Permanent record deletions (governed by `records:delete`)
// ---------------------------------------------------------------------------

export async function deleteUser(id: string): Promise<void> {
  await apiRequest(`/api/private/users/${id}`, {
    method: 'DELETE',
    schema: successResponseSchema,
  });
}

export async function deletePerson(id: string): Promise<void> {
  await apiRequest(`/api/private/people/${id}`, {
    method: 'DELETE',
    schema: successResponseSchema,
  });
}

export async function deleteVenue(id: string): Promise<void> {
  await apiRequest(`/api/private/venues/${id}`, {
    method: 'DELETE',
    schema: successResponseSchema,
  });
}

export async function deleteWarehouseLocation(id: string): Promise<void> {
  await apiRequest(`/api/private/settings/warehouses/${id}`, {
    method: 'DELETE',
    schema: successResponseSchema,
  });
}

export async function deleteCrmLead(id: string): Promise<void> {
  await apiRequest(`/api/private/crm/leads/${id}`, {
    method: 'DELETE',
    schema: successResponseSchema,
  });
}

export async function deleteEvent(id: string): Promise<void> {
  await apiRequest(`/api/private/events/${id}`, {
    method: 'DELETE',
    schema: successResponseSchema,
  });
}

export async function deleteContract(id: string): Promise<void> {
  await apiRequest(`/api/private/contracts/${id}`, {
    method: 'DELETE',
    schema: successResponseSchema,
  });
}

export async function deleteWarehouseCategory(id: string): Promise<void> {
  await apiRequest(`/api/private/warehouse/categories/${id}`, {
    method: 'DELETE',
    schema: successResponseSchema,
  });
}

export async function deleteWarehouseItemModel(id: string): Promise<void> {
  await apiRequest(`/api/private/warehouse/item-models/${id}`, {
    method: 'DELETE',
    schema: successResponseSchema,
  });
}

export async function deleteWarehouseCaseModel(id: string): Promise<void> {
  await apiRequest(`/api/private/warehouse/case-models/${id}`, {
    method: 'DELETE',
    schema: successResponseSchema,
  });
}

export async function deleteWarehouseAsset(id: string): Promise<void> {
  await apiRequest(`/api/private/warehouse/assets/${id}`, {
    method: 'DELETE',
    schema: successResponseSchema,
  });
}

export async function deleteWarehouseCase(id: string): Promise<void> {
  await apiRequest(`/api/private/warehouse/cases/${id}`, {
    method: 'DELETE',
    schema: successResponseSchema,
  });
}

export async function deleteLogisticsKit(id: string): Promise<void> {
  await apiRequest(`/api/private/logistics/kits/${id}`, {
    method: 'DELETE',
    schema: successResponseSchema,
  });
}

// ---------------------------------------------------------------------------
// Agenda de Eventos e bloqueios de agenda
// ---------------------------------------------------------------------------

export async function listAgendaEvents(
  query: Partial<AgendaEventsQuery> = {},
): Promise<AgendaRow[]> {
  const params = new URLSearchParams();
  if (query.search) params.set('search', query.search);
  if (query.dateFrom) params.set('dateFrom', query.dateFrom);
  if (query.dateTo) params.set('dateTo', query.dateTo);
  if (query.line && query.line !== 'ALL') params.set('line', query.line);
  if (query.complexityId) params.set('complexityId', query.complexityId);
  if (query.includeUnscheduled) params.set('includeUnscheduled', 'true');
  const suffix = params.toString() ? `?${params.toString()}` : '';
  const response = await apiRequest(`/api/private/agenda/events${suffix}`, {
    schema: agendaEventsResponseSchema,
  });
  return response.rows;
}

export async function getAgendaEvent(id: string): Promise<EventDetail> {
  const response = await apiRequest(`/api/private/agenda/events/${id}`, {
    schema: eventResponseSchema,
  });
  return response.event;
}

export async function updateAgendaEvent(
  id: string,
  input: EventUpdateRequest,
): Promise<EventDetail> {
  const response = await apiRequest(`/api/private/agenda/events/${id}`, {
    method: 'PATCH',
    body: input,
    schema: eventResponseSchema,
  });
  return response.event;
}

export async function getAgendaLead(id: string): Promise<CrmLead> {
  const response = await apiRequest(`/api/private/agenda/leads/${id}`, {
    schema: crmLeadResponseSchema,
  });
  return response.lead;
}

export async function updateAgendaLead(
  id: string,
  input: CrmLeadUpdateRequest,
): Promise<CrmLead> {
  const response = await apiRequest(`/api/private/agenda/leads/${id}`, {
    method: 'PATCH',
    body: input,
    schema: crmLeadResponseSchema,
  });
  return response.lead;
}

export async function listMyScheduleBlocks(): Promise<UserScheduleBlock[]> {
  const response = await apiRequest('/api/private/my-events/schedule-blocks', {
    schema: scheduleBlocksResponseSchema,
  });
  return response.blocks;
}

export async function createMyScheduleBlock(
  input: ScheduleBlockCreateRequest,
): Promise<UserScheduleBlock> {
  const response = await apiRequest('/api/private/my-events/schedule-blocks', {
    method: 'POST',
    body: input,
    schema: scheduleBlockResponseSchema,
  });
  return response.block;
}

export async function deleteMyScheduleBlock(blockId: string): Promise<void> {
  await apiRequest(`/api/private/my-events/schedule-blocks/${blockId}`, {
    method: 'DELETE',
    schema: successResponseSchema,
  });
}
