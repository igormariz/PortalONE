import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  REALTIME_EVENT_NAME,
  realtimeEventEnvelopeSchema,
  type RealtimeDomain,
  type RealtimeEventEnvelope,
} from '@portalone/shared';
import { useAuth } from '@/auth/auth-context';
import { getAccessToken, refreshSession } from '@/lib/api';
import { apiConfig } from '@/lib/env';

type RealtimeSignal =
  | { type: 'event'; envelope: RealtimeEventEnvelope }
  | { type: 'resync' };

type RealtimeContextValue = {
  subscribe: (listener: (signal: RealtimeSignal) => void) => () => void;
  connected: boolean;
};

const RealtimeContext = createContext<RealtimeContextValue | null>(null);

function buildStreamUrl(): string | null {
  if (!apiConfig.ok) return null;
  const token = getAccessToken();
  const params = new URLSearchParams();
  if (token) params.set('access_token', token);
  const suffix = params.toString();
  return `${apiConfig.baseUrl}/api/private/realtime/stream${
    suffix ? `?${suffix}` : ''
  }`;
}

export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { status, user } = useAuth();
  const listenersRef = useRef(new Set<(signal: RealtimeSignal) => void>());
  const [connected, setConnected] = useState(false);

  const emit = useCallback((signal: RealtimeSignal) => {
    for (const listener of [...listenersRef.current]) {
      try {
        listener(signal);
      } catch {
        // a broken subscriber must not break the realtime stream
      }
    }
  }, []);

  const subscribe = useCallback(
    (listener: (signal: RealtimeSignal) => void) => {
      listenersRef.current.add(listener);
      return () => {
        listenersRef.current.delete(listener);
      };
    },
    [],
  );

  useEffect(() => {
    if (status !== 'authenticated' || !user) {
      setConnected(false);
      return;
    }

    let disposed = false;
    let source: EventSource | null = null;
    let reconnectTimer: number | null = null;
    let attempt = 0;
    let hasConnected = false;

    const clearReconnectTimer = () => {
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    };

    const emitResync = () => {
      emit({ type: 'resync' });
    };

    const scheduleReconnect = () => {
      if (disposed || reconnectTimer !== null) return;
      const delay = Math.min(30_000, 1_000 * 2 ** attempt);
      attempt += 1;
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null;
        if (disposed) return;
        void refreshSession()
          .catch(() => null)
          .finally(() => {
            if (!disposed) connect();
          });
      }, delay);
    };

    const connect = () => {
      if (disposed) return;
      const url = buildStreamUrl();
      if (!url) {
        scheduleReconnect();
        return;
      }

      try {
        source = new EventSource(url, { withCredentials: true });
      } catch {
        scheduleReconnect();
        return;
      }

      source.addEventListener('connected', () => {
        if (disposed) return;
        attempt = 0;
        setConnected(true);
        if (hasConnected) emitResync();
        hasConnected = true;
      });

      source.addEventListener(REALTIME_EVENT_NAME, (event) => {
        if (disposed) return;
        try {
          const parsed = realtimeEventEnvelopeSchema.safeParse(
            JSON.parse((event as MessageEvent).data),
          );
          if (parsed.success) {
            emit({ type: 'event', envelope: parsed.data });
          }
        } catch {
          // ignore malformed SSE payloads
        }
      });

      source.onerror = () => {
        if (disposed) return;
        setConnected(false);
        source?.close();
        source = null;
        scheduleReconnect();
      };
    };

    connect();

    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      emitResync();
      if (!source || source.readyState === EventSource.CLOSED) {
        clearReconnectTimer();
        void refreshSession()
          .catch(() => null)
          .finally(() => {
            if (!disposed) connect();
          });
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      disposed = true;
      clearReconnectTimer();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      source?.close();
      source = null;
      setConnected(false);
    };
  }, [status, user, emit]);

  const value = useMemo<RealtimeContextValue>(
    () => ({ subscribe, connected }),
    [subscribe, connected],
  );

  return (
    <RealtimeContext.Provider value={value}>
      {children}
    </RealtimeContext.Provider>
  );
}

export function useRealtimeSubscription({
  domains,
  eventId = null,
  entityId = null,
  debounceMs = 180,
  enabled = true,
  onEvent,
}: {
  domains: RealtimeDomain[];
  eventId?: string | null;
  entityId?: string | null;
  debounceMs?: number;
  enabled?: boolean;
  onEvent: (event: RealtimeEventEnvelope) => void;
}): void {
  const context = useContext(RealtimeContext);
  const subscribe = context?.subscribe;
  const callbackRef = useRef(onEvent);
  const domainsRef = useRef(domains);
  const eventIdRef = useRef(eventId);
  const entityIdRef = useRef(entityId);

  useEffect(() => {
    callbackRef.current = onEvent;
    domainsRef.current = domains;
    eventIdRef.current = eventId;
    entityIdRef.current = entityId;
  });

  useEffect(() => {
    if (!subscribe || !enabled) return;
    let timer: number | null = null;
    let latest: RealtimeEventEnvelope | null = null;

    const listener = (signal: RealtimeSignal) => {
      if (signal.type === 'resync') {
        latest = {
          id: 'resync',
          domain: domainsRef.current[0] ?? 'events',
          action: 'resync',
          entityId: entityIdRef.current,
          eventId: eventIdRef.current,
          occurredAt: new Date().toISOString(),
        };
      } else {
        const envelope = signal.envelope;
        if (!domainsRef.current.includes(envelope.domain)) return;
        const expectedEventId = eventIdRef.current;
        const expectedEntityId = entityIdRef.current;
        if (expectedEventId && envelope.eventId !== expectedEventId) return;
        if (expectedEntityId && envelope.entityId !== expectedEntityId) return;
        latest = envelope;
      }

      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        timer = null;
        const pending = latest;
        latest = null;
        if (pending) callbackRef.current(pending);
      }, debounceMs);
    };

    const unsubscribe = subscribe(listener);
    return () => {
      unsubscribe();
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [subscribe, debounceMs, enabled]);
}
