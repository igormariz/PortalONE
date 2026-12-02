import {
  healthErrorResponseSchema,
  healthResponseSchema,
  type HealthStatus,
} from '@portalone/shared';

/** Calls the public health endpoint and validates its JSON with the shared Zod schema. */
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
