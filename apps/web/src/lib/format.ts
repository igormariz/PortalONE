import { ApiError } from '@/lib/api';

const dateTimeFormatter = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

const timeFormatter = new Intl.DateTimeFormat('pt-BR', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

export const MODULE_LABELS: Record<string, string> = {
  dashboard: 'Dashboard',
  auth: 'Autenticação',
  users: 'Usuários',
  roles: 'Perfis e permissões',
  audit: 'Auditoria',
  people: 'Pessoas',
  venues: 'Locais',
  settings: 'Configurações',
  crm: 'CRM e Eventos',
  contracts: 'Contratos',
  contract_templates: 'Modelos de contrato',
  'contract-templates': 'Modelos de contrato',
  contract_assets: 'Arquivos de contrato',
  equipment: 'Armazém (Equipamentos)',
  logistics: 'Logística',
  coordinator: 'Coordenador',
  events: 'Eventos',
  reservations: 'Reservas',
  security: 'Segurança e exclusão',
  warehouses: 'Armazéns físicos',
  crm_settings: 'Configurações do CRM',
};

export function formatDateTime(value: string | Date | null): string {
  if (!value) {
    return '—';
  }

  return dateTimeFormatter.format(typeof value === 'string' ? new Date(value) : value);
}

export function formatTime(value: string | Date | null): string {
  if (!value) {
    return '—';
  }

  return timeFormatter.format(typeof value === 'string' ? new Date(value) : value);
}

const currencyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

export function formatCurrencyCents(value: number | null | undefined): string {
  if (value === null || value === undefined) {
    return '—';
  }

  return currencyFormatter.format(value / 100);
}

export function formatDateShort(value: string | Date | null): string {
  if (!value) {
    return '—';
  }

  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(typeof value === 'string' ? new Date(value) : value);
}

export function formatDuration(minutes: number | null | undefined): string {
  if (!minutes || minutes <= 0) {
    return '—';
  }

  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;

  if (hours === 0) {
    return `${remaining} min`;
  }

  return remaining === 0 ? `${hours}h` : `${hours}h ${remaining}min`;
}

export function initials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2);

  return parts.map((part) => part[0]?.toUpperCase() ?? '').join('') || '?';
}

export function moduleLabel(module: string): string {
  return MODULE_LABELS[module] ?? module;
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.message;
  }

  if (error instanceof Error) {
    return error.message;
  }

  return 'Ocorreu um erro inesperado. Tente novamente.';
}

export function compareNamesPtBr(
  left: { name: string },
  right: { name: string },
): number {
  const primary = left.name.localeCompare(right.name, 'pt-BR', {
    sensitivity: 'base',
  });

  if (primary !== 0) {
    return primary;
  }

  return left.name.localeCompare(right.name, 'pt-BR');
}

export function sortByPtBrName<T extends { name: string }>(items: T[]): T[] {
  return [...items].sort(compareNamesPtBr);
}

export function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}
