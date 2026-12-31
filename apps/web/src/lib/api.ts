import {
  apiErrorSchema,
  authSessionSchema,
  healthErrorResponseSchema,
  healthResponseSchema,
  type AuthSession,
  type HealthStatus,
  type LoginRequest,
  type PersonDocumentLookup,
} from '@portalone/shared';
import type { z } from 'zod';
import { apiConfig } from '@/lib/env';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly field?: string;
  readonly existingPerson?: PersonDocumentLookup;
  readonly payload?: unknown;

  constructor(
    status: number,
    code: string,
    message: string,
    options?: {
      field?: string;
      existingPerson?: PersonDocumentLookup;
      payload?: unknown;
    },
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.field = options?.field;
    this.existingPerson = options?.existingPerson;
    this.payload = options?.payload;
  }
}

type SessionListener = (session: AuthSession | null) => void;

let accessToken: string | null = null;
let sessionListener: SessionListener | null = null;
let refreshPromise: Promise<AuthSession | null> | null = null;
let activeWarehouseUnitId: string | null = null;

export function setActiveWarehouseUnitId(unitId: string | null): void {
  activeWarehouseUnitId = unitId;
}

export function getActiveWarehouseUnitId(): string | null {
  return activeWarehouseUnitId;
}

function applyWarehouseUnitHeader(path: string, headers: Headers): void {
  if (
    activeWarehouseUnitId &&
    path.startsWith('/api/private/warehouse/') &&
    !path.startsWith('/api/private/warehouse/my-units') &&
    !headers.has('x-warehouse-unit-id')
  ) {
    headers.set('x-warehouse-unit-id', activeWarehouseUnitId);
  }
}

export function setSessionListener(listener: SessionListener): () => void {
  sessionListener = listener;

  return () => {
    if (sessionListener === listener) {
      sessionListener = null;
    }
  };
}

/** In-memory access token getter used by the native EventSource connection. */
export function getAccessToken(): string | null {
  return accessToken;
}

function notifySession(session: AuthSession | null): void {
  sessionListener?.(session);
}

function clearLocalSession(): void {
  accessToken = null;
  notifySession(null);
}

function getBaseUrl(): string {
  if (!apiConfig.ok) {
    throw new ApiError(0, 'CONFIG_ERROR', apiConfig.message);
  }

  return apiConfig.baseUrl;
}

type SendInit = Omit<RequestInit, 'body'> & {
  body?: unknown;
};

async function send(
  path: string,
  init: SendInit,
  token: string | null = null,
): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  applyWarehouseUnitHeader(path, headers);

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let body = init.body;

  if (body !== undefined) {
    headers.set('Content-Type', 'application/json');
    body = JSON.stringify(body);
  }

  try {
    const requestInit: RequestInit = {
      ...init,
      headers,
      body: body as BodyInit | null | undefined,
      credentials: 'include',
    };

    return await fetch(`${getBaseUrl()}${path}`, requestInit);
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    throw new ApiError(
      0,
      'NETWORK_ERROR',
      'Não foi possível conectar à API. Verifique sua conexão e tente novamente.',
    );
  }
}

async function toApiError(response: Response): Promise<ApiError> {
  let payload: unknown;

  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  const parsed = apiErrorSchema.safeParse(payload);

  if (parsed.success) {
    return new ApiError(response.status, parsed.data.error.code, parsed.data.error.message, {
      field: parsed.data.error.field,
      existingPerson: parsed.data.error.existingPerson,
      payload,
    });
  }

  return new ApiError(
    response.status,
    'HTTP_ERROR',
    `A API respondeu com HTTP ${response.status}.`,
    { payload },
  );
}

async function parseResponse<T>(response: Response, schema: z.ZodType<T>): Promise<T> {
  let payload: unknown;

  try {
    payload = await response.json();
  } catch {
    throw new ApiError(500, 'INVALID_RESPONSE', 'A API retornou uma resposta inválida.');
  }

  const parsed = schema.safeParse(payload);

  if (!parsed.success) {
    throw new ApiError(500, 'INVALID_RESPONSE', 'A API retornou um formato inesperado.');
  }

  return parsed.data;
}

export async function loginRequest(input: LoginRequest): Promise<AuthSession> {
  const response = await send('/api/public/auth/login', {
    method: 'POST',
    body: input,
  });

  if (!response.ok) {
    throw await toApiError(response);
  }

  const session = await parseResponse(response, authSessionSchema);
  accessToken = session.accessToken;
  return session;
}

async function performRefresh(): Promise<AuthSession | null> {
  const response = await send('/api/public/auth/refresh', {
    method: 'POST',
  });

  if (response.status === 401) {
    clearLocalSession();
    return null;
  }

  if (!response.ok) {
    throw await toApiError(response);
  }

  const session = await parseResponse(response, authSessionSchema);
  accessToken = session.accessToken;
  notifySession(session);
  return session;
}

export function refreshSession(): Promise<AuthSession | null> {
  refreshPromise ??= performRefresh().finally(() => {
    refreshPromise = null;
  });

  return refreshPromise;
}

export async function logoutRequest(): Promise<void> {
  try {
    await send('/api/public/auth/logout', {
      method: 'POST',
    });
  } finally {
    clearLocalSession();
  }
}

type ApiRequestOptions<T> = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  schema: z.ZodType<T>;
};

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions<T>,
): Promise<T> {
  const init: SendInit = {
    method: options.method ?? 'GET',
    body: options.body,
  };

  let response = await send(path, init, accessToken);

  if (response.status === 401) {
    const refreshed = await refreshSession();

    if (refreshed) {
      response = await send(path, init, accessToken);
    }
  }

  if (!response.ok) {
    if (response.status === 401) {
      clearLocalSession();
    }

    throw await toApiError(response);
  }

  return parseResponse(response, options.schema);
}

async function sendFormData(
  path: string,
  formData: FormData,
  token: string | null,
): Promise<Response> {
  const headers = new Headers();
  headers.set('Accept', 'application/json');
  applyWarehouseUnitHeader(path, headers);

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  try {
    return await fetch(`${getBaseUrl()}${path}`, {
      method: 'POST',
      headers,
      body: formData,
      credentials: 'include',
    });
  } catch {
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      'Não foi possível conectar à API. Verifique sua conexão e tente novamente.',
    );
  }
}

export async function apiUploadFormData<T>(
  path: string,
  formData: FormData,
  schema: z.ZodType<T>,
): Promise<T> {
  let response = await sendFormData(path, formData, accessToken);

  if (response.status === 401) {
    const refreshed = await refreshSession();

    if (refreshed) {
      response = await sendFormData(path, formData, accessToken);
    }
  }

  if (!response.ok) {
    if (response.status === 401) {
      clearLocalSession();
    }

    throw await toApiError(response);
  }

  return parseResponse(response, schema);
}

export async function apiFetchBlob(
  path: string,
  options: { method?: 'GET' | 'POST' } = {},
): Promise<Blob> {
  const method = options.method ?? 'GET';
  const request = () => {
    const headers = new Headers();
    applyWarehouseUnitHeader(path, headers);
    if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
    return fetch(`${getBaseUrl()}${path}`, {
      method,
      headers,
      credentials: 'include',
      cache: 'no-store',
    });
  };

  let response = await request();

  if (response.status === 401) {
    const refreshed = await refreshSession();

    if (refreshed) {
      response = await request();
    }
  }

  if (!response.ok) {
    if (response.status === 401) {
      clearLocalSession();
    }

    throw await toApiError(response);
  }

  return response.blob();
}

/**
 * Public health probe used by the dashboard. Kept separate from apiRequest so
 * it can be aborted and show a 503 database state instead of throwing.
 */
export async function fetchHealth(
  baseUrl: string,
  signal: AbortSignal,
): Promise<HealthStatus> {
  const response = await fetch(`${baseUrl}/api/public/health`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    cache: 'no-store',
    signal,
  });

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error('A API respondeu com um corpo que não é JSON válido.');
  }

  if (response.status === 503) {
    const degraded = healthErrorResponseSchema.safeParse(payload);
    if (degraded.success) {
      return degraded.data;
    }
  }

  if (!response.ok) {
    throw new Error(`A API respondeu com HTTP ${response.status}.`);
  }

  const healthy = healthResponseSchema.safeParse(payload);
  if (!healthy.success) {
    throw new Error('A API respondeu em um formato inesperado.');
  }

  return healthy.data;
}
