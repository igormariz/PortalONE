import type { ComponentType } from 'react';
import {
  Activity,
  CircleAlert,
  Database,
  RefreshCw,
  Server,
  ShieldCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useHealth, type HealthViewState } from '@/hooks/use-health';
import { apiConfig } from '@/lib/env';
import { formatTime } from '@/lib/format';
import { cn } from '@/lib/utils';

type Tone = 'online' | 'warning' | 'offline' | 'checking' | 'unknown';

const badgeStyles: Record<Tone, string> = {
  online: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  warning: 'border-amber-200 bg-amber-50 text-amber-700',
  offline: 'border-red-200 bg-red-50 text-red-700',
  checking: 'border-border bg-muted text-muted-foreground',
  unknown: 'border-border bg-muted text-muted-foreground',
};

const dotStyles: Record<Tone, string> = {
  online: 'bg-emerald-500',
  warning: 'bg-amber-500',
  offline: 'bg-red-500',
  checking: 'bg-muted-foreground',
  unknown: 'bg-muted-foreground',
};

const iconStyles: Record<Tone, string> = {
  online: 'border-emerald-200/80 bg-emerald-50 text-emerald-600',
  warning: 'border-amber-200/80 bg-amber-50 text-amber-600',
  offline: 'border-red-200/80 bg-red-50 text-red-600',
  checking: 'border-border bg-muted/60 text-muted-foreground',
  unknown: 'border-border bg-muted/60 text-muted-foreground',
};

type StatusRowProps = {
  icon: ComponentType<{ className?: string }>;
  title: string;
  description: string;
  tone: Tone;
  statusLabel: string;
  detail: string;
};

function StatusRow({
  icon: Icon,
  title,
  description,
  tone,
  statusLabel,
  detail,
}: StatusRowProps) {
  return (
    <div className="flex min-w-0 gap-4 border-b border-border/70 p-5 last:border-b-0 sm:border-b-0 sm:border-l sm:p-6 sm:first:border-l-0">
      <div
        className={cn(
          'flex size-11 shrink-0 items-center justify-center rounded-xl border',
          iconStyles[tone],
        )}
      >
        <Icon className="size-5" />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="font-medium">{title}</p>
            <p className="text-sm text-muted-foreground">{description}</p>
          </div>

          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium',
              badgeStyles[tone],
            )}
          >
            <span
              className={cn(
                'size-1.5 rounded-full',
                dotStyles[tone],
                tone === 'checking' && 'animate-pulse',
              )}
            />
            {statusLabel}
          </span>
        </div>

        <p className="mt-3 truncate font-mono text-xs text-muted-foreground">{detail}</p>
      </div>
    </div>
  );
}

function getOverall(phase: HealthViewState['phase']): { label: string; tone: Tone } {
  switch (phase) {
    case 'online':
      return { label: 'Infraestrutura operacional', tone: 'online' };
    case 'degraded':
      return { label: 'Banco indisponível', tone: 'warning' };
    case 'offline':
      return { label: 'API indisponível', tone: 'offline' };
    case 'unconfigured':
      return { label: 'Configuração pendente', tone: 'warning' };
    case 'loading':
      return { label: 'Verificando serviços', tone: 'checking' };
  }
}

export function HealthCard() {
  const { state, refresh } = useHealth();
  const phase = state.phase;
  const isChecking = phase === 'loading';
  const overall = getOverall(phase);

  const apiTone: Tone =
    phase === 'online' || phase === 'degraded'
      ? 'online'
      : phase === 'offline'
        ? 'offline'
        : phase === 'loading'
          ? 'checking'
          : 'unknown';

  const dbTone: Tone =
    phase === 'online'
      ? 'online'
      : phase === 'degraded'
        ? 'offline'
        : phase === 'loading'
          ? 'checking'
          : 'unknown';

  const apiStatusLabel =
    apiTone === 'online'
      ? 'Online'
      : apiTone === 'offline'
        ? 'Offline'
        : apiTone === 'checking'
          ? 'Verificando'
          : 'Aguardando';

  const dbStatusLabel =
    dbTone === 'online'
      ? 'Conectado'
      : dbTone === 'offline'
        ? 'Desconectado'
        : dbTone === 'checking'
          ? 'Verificando'
          : 'Aguardando';

  const apiBaseUrl = apiConfig.ok ? apiConfig.baseUrl : 'VITE_API_URL ausente';
  const latency = state.latencyMs === null ? '' : ` · ${state.latencyMs} ms`;
  const databaseTimestamp =
    phase === 'online' || phase === 'degraded' ? state.data.timestamp : null;

  const problem =
    phase === 'offline'
      ? {
          tone: 'offline' as const,
          title: 'Não foi possível alcançar a API.',
          message: state.error,
        }
      : phase === 'degraded'
        ? {
            tone: 'warning' as const,
            title: 'A API está online, mas o PostgreSQL não respondeu.',
            message:
              'Verifique DATABASE_URL, se o serviço de banco está em execução e se as migrations conseguiram rodar.',
          }
        : phase === 'unconfigured'
          ? {
              tone: 'warning' as const,
              title: 'A URL da API não foi configurada.',
              message: state.error,
            }
          : null;

  return (
    <div>
      <section
        aria-live="polite"
        aria-busy={isChecking}
        className="overflow-hidden rounded-xl border border-border/70 bg-card shadow-sm"
      >
        <div className="flex flex-col gap-4 border-b border-border/70 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex size-9 items-center justify-center rounded-lg border border-border/70 bg-muted/50 text-muted-foreground">
              <Activity className="size-4" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold">Verificação de saúde</h2>
                <span
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium',
                    badgeStyles[overall.tone],
                  )}
                >
                  <span
                    className={cn(
                      'size-1.5 rounded-full',
                      dotStyles[overall.tone],
                      overall.tone === 'checking' && 'animate-pulse',
                    )}
                  />
                  {overall.label}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                API → PostgreSQL 18 · consulta real com SELECT 1
              </p>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={refresh}
            disabled={isChecking || phase === 'unconfigured'}
          >
            <RefreshCw className={cn('size-4', isChecking && 'animate-spin')} />
            {isChecking ? 'Verificando...' : 'Verificar novamente'}
          </Button>
        </div>

        <div className="grid sm:grid-cols-2">
          <StatusRow
            icon={Server}
            title="API"
            description="Fastify + Zod"
            tone={apiTone}
            statusLabel={apiStatusLabel}
            detail={`${apiBaseUrl}/api/public/health${latency}`}
          />

          <StatusRow
            icon={Database}
            title="Banco de dados"
            description="PostgreSQL 18 via Drizzle ORM"
            tone={dbTone}
            statusLabel={dbStatusLabel}
            detail={
              databaseTimestamp
                ? `SELECT 1 · PostgreSQL 18 · ${formatTime(databaseTimestamp)}`
                : 'SELECT 1 · PostgreSQL 18'
            }
          />
        </div>

        <div className="flex flex-col gap-2 border-t border-border/70 bg-muted/30 px-5 py-3 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="size-3.5 text-emerald-600" />
            Resposta validada com schema Zod compartilhado
          </span>
          <span>Última verificação: {formatTime(state.checkedAt)}</span>
        </div>
      </section>

      {problem ? (
        <div
          className={cn(
            'mt-4 flex gap-3 rounded-xl border p-4 text-sm',
            problem.tone === 'offline'
              ? 'border-red-200 bg-red-50/70'
              : 'border-amber-200 bg-amber-50/70',
          )}
        >
          <CircleAlert
            className={cn(
              'mt-0.5 size-4 shrink-0',
              problem.tone === 'offline' ? 'text-red-600' : 'text-amber-600',
            )}
          />
          <div>
            <p className="font-medium text-foreground">{problem.title}</p>
            <p className="mt-1 text-muted-foreground">{problem.message}</p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
