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

const timeFormatter = new Intl.DateTimeFormat('pt-BR', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

function formatTime(value: Date | string | null): string {
  if (!value) {
    return 'aguardando';
  }

  const date = typeof value === 'string' ? new Date(value) : value;
  return timeFormatter.format(date);
}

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
    <div className="flex gap-4 border-b border-border/70 p-6 last:border-b-0 sm:border-b-0 sm:border-l sm:first:border-l-0">
      <div
        className={cn(
          'flex size-11 shrink-0 items-center justify-center rounded-xl border',
          iconStyles[tone],
        )}
      >
        <Icon className="size-5" />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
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
      return { label: 'Fundação operacional', tone: 'online' };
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

export function App() {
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
    <div className="relative min-h-svh overflow-hidden">
      <div aria-hidden className="app-grid pointer-events-none absolute inset-0 opacity-70" />

      <div className="relative">
        <header className="sticky top-0 z-20 border-b border-border/70 bg-background/80 backdrop-blur-md">
          <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between px-6">
            <div className="flex items-center gap-3">
              <div className="flex size-9 items-center justify-center rounded-xl bg-primary text-sm font-semibold text-primary-foreground shadow-sm">
                P1
              </div>
              <div className="leading-tight">
                <p className="text-sm font-semibold tracking-tight">PortalONE</p>
                <p className="text-xs text-muted-foreground">Fundação do sistema</p>
              </div>
            </div>

            <span className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-card/60 px-3 py-1 text-xs text-muted-foreground">
              <Activity className="size-3.5" />
              v0.1.0
            </span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-5xl px-6 pb-14 pt-12 sm:pt-16">
          <div className="max-w-2xl">
            <span
              className={cn(
                'inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium',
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

            <h1 className="mt-5 text-balance text-4xl font-semibold tracking-tight sm:text-5xl">
              Fundação <span className="text-muted-foreground">operacional.</span>
            </h1>

            <p className="mt-4 max-w-xl text-base leading-7 text-muted-foreground">
              A base do PortalONE está de pé: monorepo TypeScript, API Fastify validada com Zod
              e PostgreSQL 18 monitorado via Drizzle ORM.
            </p>
          </div>

          <section
            aria-live="polite"
            aria-busy={isChecking}
            className="mt-10 overflow-hidden rounded-2xl border border-border/70 bg-card/90 shadow-sm backdrop-blur-sm"
          >
            <div className="flex flex-col gap-4 border-b border-border/70 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <div className="flex size-9 items-center justify-center rounded-lg border border-border/70 bg-muted/50 text-muted-foreground">
                  <Activity className="size-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold">Verificação de saúde</h2>
                  <p className="text-xs text-muted-foreground">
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

            <div className="flex flex-col gap-2 border-t border-border/70 bg-muted/30 px-6 py-3 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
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

          <section className="mt-10 grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-border/70 bg-card/60 px-4 py-3.5 backdrop-blur-sm">
              <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
                API
              </p>
              <p className="mt-1.5 text-sm font-medium">Fastify · Zod · Drizzle</p>
            </div>
            <div className="rounded-xl border border-border/70 bg-card/60 px-4 py-3.5 backdrop-blur-sm">
              <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
                Web
              </p>
              <p className="mt-1.5 text-sm font-medium">React · Vite · Tailwind</p>
            </div>
            <div className="rounded-xl border border-border/70 bg-card/60 px-4 py-3.5 backdrop-blur-sm">
              <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
                Dados
              </p>
              <p className="mt-1.5 text-sm font-medium">PostgreSQL 18 · migrations no boot</p>
            </div>
          </section>
        </main>

        <footer className="mx-auto flex w-full max-w-5xl flex-col gap-2 border-t border-border/70 px-6 py-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>PortalONE · fundação v0.1.0</p>
          <p>Monorepo TypeScript · pnpm workspaces</p>
        </footer>
      </div>
    </div>
  );
}
