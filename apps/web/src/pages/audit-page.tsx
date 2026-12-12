import { useCallback, useEffect, useState } from 'react';
import type { AuditLog, AuditLogsResponse } from '@portalone/shared';
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  RefreshCw,
  ScrollText,
} from 'lucide-react';
import { PageHeader } from '@/components/page-header';
import { HealthCard } from '@/components/audit/health-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatDateTime, getErrorMessage, initials, moduleLabel } from '@/lib/format';
import { listAuditLogs } from '@/lib/resources';

const PAGE_SIZE = 25;

function actionVariant(action: string): 'success' | 'warning' | 'destructive' | 'muted' {
  if (action === 'auth.login') return 'success';
  if (action === 'auth.login_failed' || action === 'DELETE' || action.endsWith('.delete')) {
    return 'destructive';
  }
  if (action.startsWith('role.') || action.startsWith('user.')) return 'warning';
  return 'muted';
}

export function AuditPage() {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<AuditLogsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      setData(await listAuditLogs(page, PAGE_SIZE));
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="RASTREABILIDADE & SEGURANÇA"
        title="Auditoria"
        description="Registro das ações relevantes de autenticação e administração do sistema."
        actions={
          <Button type="button" variant="outline" size="sm" onClick={() => void load()}>
            <RefreshCw className="size-4" />
            Atualizar
          </Button>
        }
      />

      <HealthCard />

      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      <Card className="gap-0 overflow-hidden rounded-3xl py-0">
        {loading && !data ? (
          <div className="flex min-h-64 items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            Carregando auditoria...
          </div>
        ) : !data || data.items.length === 0 ? (
          <div className="flex min-h-64 flex-col items-center justify-center px-6 text-center">
            <div className="flex size-11 items-center justify-center rounded-full border border-border bg-muted/40 text-muted-foreground">
              <ScrollText className="size-5" />
            </div>
            <p className="mt-3 text-sm font-medium">Nenhum registro encontrado</p>
            <p className="mt-1 max-w-sm text-xs text-muted-foreground">
              As ações de login e administração aparecerão aqui conforme forem realizadas.
            </p>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between border-b border-zinc-200/75 bg-[#faf9f6] px-4 py-3">
              <p className="sv-stencil text-xs text-zinc-500">
                {data.total} registro{data.total === 1 ? '' : 's'} · página {data.page} de{' '}
                {Math.max(data.totalPages, 1)}
              </p>
              {loading ? <Loader2 className="size-4 animate-spin text-amber-600" /> : null}
            </div>

            <div className="space-y-3 p-3 md:hidden">
              {data.items.map((log: AuditLog) => (
                <article
                  key={log.id}
                  className="sv-surface sv-surface-interactive rounded-2xl p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs text-muted-foreground">
                        {formatDateTime(log.createdAt)}
                      </p>
                      <p className="mt-1 text-sm font-medium">
                        {log.actor?.name ?? 'Sistema'}
                      </p>
                      {log.actor ? (
                        <p className="truncate text-[11px] text-muted-foreground">
                          {log.actor.email}
                        </p>
                      ) : null}
                    </div>
                    <Badge variant={actionVariant(log.action)}>{log.action}</Badge>
                  </div>
                  <div className="mt-3 grid grid-cols-[1fr_auto] gap-2 border-t border-border/60 pt-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium">{moduleLabel(log.resource)}</p>
                      {log.resourceId ? (
                        <p className="truncate font-mono text-[10px] text-muted-foreground">
                          {log.resourceId}
                        </p>
                      ) : null}
                    </div>
                    <span className="font-mono text-muted-foreground">
                      {log.ipAddress ?? '—'}
                    </span>
                  </div>
                </article>
              ))}
            </div>

            <div className="hidden md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-4">Data / hora</TableHead>
                  <TableHead>Ator</TableHead>
                  <TableHead>Ação</TableHead>
                  <TableHead>Recurso</TableHead>
                  <TableHead className="pr-4">IP</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.items.map((log: AuditLog) => (
                  <TableRow key={log.id}>
                    <TableCell className="pl-4 text-xs whitespace-nowrap text-muted-foreground">
                      {formatDateTime(log.createdAt)}
                    </TableCell>

                    <TableCell>
                      {log.actor ? (
                        <div className="flex items-center gap-2.5">
                          <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-zinc-900 font-mono text-[10px] font-bold text-amber-400">
                            {initials(log.actor.name)}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">{log.actor.name}</p>
                            <p className="truncate text-[11px] text-muted-foreground">
                              {log.actor.email}
                            </p>
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">Sistema</span>
                      )}
                    </TableCell>

                    <TableCell>
                      <Badge variant={actionVariant(log.action)}>{log.action}</Badge>
                    </TableCell>

                    <TableCell>
                      <div className="max-w-52">
                        <p className="text-xs font-medium">{moduleLabel(log.resource)}</p>
                        {log.resourceId ? (
                          <p
                            className="truncate font-mono text-[10px] text-muted-foreground"
                            title={log.resourceId}
                          >
                            {log.resourceId}
                          </p>
                        ) : null}
                      </div>
                    </TableCell>

                    <TableCell className="pr-4 font-mono text-xs text-muted-foreground">
                      {log.ipAddress ?? '—'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            </div>

            <div className="flex items-center justify-between border-t border-zinc-200/75 bg-[#faf9f6] px-4 py-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={page <= 1 || loading}
              >
                <ChevronLeft className="size-4" />
                Anterior
              </Button>

              <span className="text-xs text-muted-foreground">
                Página {data.page} de {Math.max(data.totalPages, 1)}
              </span>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPage((current) => current + 1)}
                disabled={page >= data.totalPages || loading}
              >
                Próxima
                <ChevronRight className="size-4" />
              </Button>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
