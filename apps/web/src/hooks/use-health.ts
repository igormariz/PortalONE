import { useCallback, useEffect, useState } from 'react';
import type { HealthErrorResponse, HealthResponse } from '@portalone/shared';
import { fetchHealth } from '@/lib/api';
import { apiConfig } from '@/lib/env';

const REQUEST_TIMEOUT_MS = 8_000;

export type HealthViewState =
  | { phase: 'loading'; checkedAt: null; latencyMs: null }
  | { phase: 'online'; data: HealthResponse; checkedAt: Date; latencyMs: number }
  | { phase: 'degraded'; data: HealthErrorResponse; checkedAt: Date; latencyMs: number }
  | { phase: 'offline'; error: string; checkedAt: Date; latencyMs: number }
  | { phase: 'unconfigured'; error: string; checkedAt: null; latencyMs: null };

function toFriendlyError(error: unknown): string {
  if (error instanceof DOMException && error.name === 'AbortError') {
    return 'A API não respondeu dentro de 8 segundos.';
  }

  if (error instanceof TypeError) {
    return 'Não foi possível conectar à API. Verifique se ela está em execução e se CORS_ORIGIN permite esta origem.';
  }

  if (error instanceof Error) {
    return error.message;
  }

  return 'Erro inesperado ao consultar a saúde da API.';
}

export function useHealth() {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<HealthViewState>(() =>
    apiConfig.ok
      ? { phase: 'loading', checkedAt: null, latencyMs: null }
      : { phase: 'unconfigured', error: apiConfig.message, checkedAt: null, latencyMs: null },
  );

  const refresh = useCallback(() => {
    setAttempt((current) => current + 1);
  }, []);

  useEffect(() => {
    if (!apiConfig.ok) {
      return;
    }

    const baseUrl = apiConfig.baseUrl;
    let active = true;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    const startedAt = performance.now();

    setState({ phase: 'loading', checkedAt: null, latencyMs: null });

    fetchHealth(baseUrl, controller.signal)
      .then((result) => {
        if (!active) {
          return;
        }

        const latencyMs = Math.round(performance.now() - startedAt);
        const checkedAt = new Date();

        setState(
          result.status === 'ok'
            ? { phase: 'online', data: result, checkedAt, latencyMs }
            : { phase: 'degraded', data: result, checkedAt, latencyMs },
        );
      })
      .catch((error: unknown) => {
        if (!active) {
          return;
        }

        setState({
          phase: 'offline',
          error: toFriendlyError(error),
          checkedAt: new Date(),
          latencyMs: Math.round(performance.now() - startedAt),
        });
      })
      .finally(() => {
        window.clearTimeout(timeout);
      });

    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [attempt]);

  return { state, refresh };
}
