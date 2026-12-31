import { randomUUID } from 'node:crypto';
import {
  REALTIME_EVENT_NAME,
  type RealtimeDomain,
  type RealtimeEventEnvelope,
  type RealtimePublishInput,
} from '@portalone/shared';

const DOMAIN_REQUIRED_PERMISSIONS: Record<RealtimeDomain, readonly string[]> = {
  equipment_lists: [
    'equipment:read',
    'equipment:manage',
    'logistics:read',
    'logistics:manage',
    'events:read',
    'events:manage',
    'coordinator:read',
    'coordinator:manage',
    'coordinator:view_all',
  ],
  warehouse: [
    'equipment:read',
    'equipment:manage',
    'logistics:read',
    'logistics:manage',
    'events:read',
    'events:manage',
  ],
  warehouse_inventory: ['equipment:read', 'equipment:manage'],
  logistics_team: [
    'logistics:read',
    'logistics:manage',
    'events:read',
    'events:manage',
    'equipment:read',
    'equipment:manage',
    'coordinator:read',
    'coordinator:manage',
    'coordinator:view_all',
  ],
  logistics_events: [
    'logistics:read',
    'logistics:manage',
    'events:read',
    'events:manage',
    'equipment:read',
    'equipment:manage',
  ],
  events: [
    'events:read',
    'events:manage',
    'logistics:read',
    'logistics:manage',
    'equipment:read',
    'equipment:manage',
    'coordinator:read',
    'coordinator:manage',
    'coordinator:view_all',
  ],
  coordinator: [
    'coordinator:read',
    'coordinator:manage',
    'coordinator:view_all',
  ],
  contracts: [
    'contracts:read',
    'contracts:manage',
    'contracts:view_all',
    'events:read',
    'events:manage',
    'logistics:read',
    'logistics:manage',
  ],
  crm: ['crm:read', 'crm:manage', 'crm:view_all'],
  settings: [
    'settings:read',
    'settings:manage',
    'crm:read',
    'crm:manage',
    'crm:view_all',
  ],
  finance: ['finance:read', 'finance:manage'],
  users: ['users:read', 'users:update', 'settings:read', 'settings:manage'],
  maintenance: [
    'maintenance:read',
    'maintenance:manage',
    'equipment:read',
    'equipment:manage',
    'logistics:read',
    'logistics:manage',
  ],
  // Todo usuário autenticado pode acompanhar os próprios eventos; a entrega é
  // sempre direcionada por `targetUserIds` no broker.
  my_events: [],
};

const HEARTBEAT_INTERVAL_MS = 25_000;

export type RealtimeClient = {
  id: string;
  userId: string;
  permissions: Set<string>;
  write: (chunk: string) => void;
  close: () => void;
};

function canReceiveDomain(
  client: RealtimeClient,
  domain: RealtimeDomain,
): boolean {
  if (domain === 'my_events') return true;
  return DOMAIN_REQUIRED_PERMISSIONS[domain].some((permission) =>
    client.permissions.has(permission),
  );
}

function formatSseEvent(envelope: RealtimeEventEnvelope): string {
  return `id: ${envelope.id}\nevent: ${REALTIME_EVENT_NAME}\ndata: ${JSON.stringify(envelope)}\n\n`;
}

export class RealtimeBroker {
  private readonly clients = new Map<string, RealtimeClient>();
  private heartbeatTimer: NodeJS.Timeout | null = null;

  private ensureHeartbeat(): void {
    if (this.heartbeatTimer) return;
    this.heartbeatTimer = setInterval(() => {
      this.broadcastHeartbeat();
    }, HEARTBEAT_INTERVAL_MS);
    this.heartbeatTimer.unref?.();
  }

  private broadcastHeartbeat(): void {
    for (const [clientId, client] of this.clients) {
      try {
        client.write(': ping\n\n');
      } catch {
        this.removeClient(clientId);
        try {
          client.close();
        } catch {
          // ignore broken connections while pinging
        }
      }
    }
  }

  addClient(client: RealtimeClient): void {
    this.clients.set(client.id, client);
    this.ensureHeartbeat();
  }

  removeClient(clientId: string): void {
    this.clients.delete(clientId);
    if (this.clients.size === 0 && this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  get clientCount(): number {
    return this.clients.size;
  }

  publish(input: RealtimePublishInput): RealtimeEventEnvelope {
    const envelope: RealtimeEventEnvelope = {
      id: randomUUID(),
      domain: input.domain,
      action: input.action,
      entityId: input.entityId ?? null,
      eventId: input.eventId ?? null,
      actorUserId: input.actorUserId ?? null,
      occurredAt: new Date().toISOString(),
    };
    const payload = formatSseEvent(envelope);
    const targetUsers = input.targetUserIds
      ? new Set(input.targetUserIds)
      : null;

    for (const [clientId, client] of this.clients) {
      if (input.domain === 'my_events') {
        // Dados pessoais nunca são transmitidos em broadcast: o cliente só
        // recebe quando seu usuário está explicitamente entre os afetados.
        if (!targetUsers || !targetUsers.has(client.userId)) continue;
      } else {
        if (targetUsers && !targetUsers.has(client.userId)) continue;
        if (!canReceiveDomain(client, envelope.domain)) continue;
      }
      try {
        client.write(payload);
      } catch {
        this.removeClient(clientId);
        try {
          client.close();
        } catch {
          // ignore broken connections
        }
      }
    }

    return envelope;
  }

  /**
   * Ends every active SSE stream. Called on Fastify `onClose` so graceful
   * shutdown and automated tests never hang on long-lived connections.
   */
  closeAll(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    const activeClients = [...this.clients.values()];
    this.clients.clear();
    for (const client of activeClients) {
      try {
        client.close();
      } catch {
        // ignore already closed sockets
      }
    }
  }
}

export const realtimeBroker = new RealtimeBroker();

export function publishRealtime(input: RealtimePublishInput): void {
  realtimeBroker.publish(input);
}

export function closeAllRealtimeClients(): void {
  realtimeBroker.closeAll();
}
