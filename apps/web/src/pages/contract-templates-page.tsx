import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  ContractTemplateListItem,
  ContractTemplateMetaResponse,
  ContractTemplatesQuery,
} from '@portalone/shared';
import {
  CalendarDays,
  Copy,
  Eye,
  FileText,
  Filter,
  Loader2,
  LockKeyhole,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  UsersRound,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/auth/auth-context';
import { PageHeader } from '@/components/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import {
  deleteContractTemplate,
  duplicateContractTemplate,
  fetchContractTemplatePreviewBlob,
  getContractTemplateMeta,
  listContractTemplates,
} from '@/lib/resources';
import { formatDateTime, getErrorMessage } from '@/lib/format';

export function ContractTemplatesPage({ embedded = false }: { embedded?: boolean }) {
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const canManage =
    hasPermission('contracts:manage') || hasPermission('settings:manage');

  const [meta, setMeta] = useState<ContractTemplateMetaResponse | null>(null);
  const [templates, setTemplates] = useState<ContractTemplateListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search);
  const [visibility, setVisibility] =
    useState<ContractTemplatesQuery['visibility']>('ALL');
  const [partyType, setPartyType] =
    useState<ContractTemplatesQuery['partyType']>('ALL');
  const [eventLineId, setEventLineId] = useState('');
  const [eventTypeId, setEventTypeId] = useState('');
  const [status, setStatus] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ContractTemplateListItem | null>(
    null,
  );
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const data = await listContractTemplates({
        q: debouncedSearch.trim() || undefined,
        visibility,
        partyType,
        eventLineId: eventLineId || undefined,
        eventTypeId: eventTypeId || undefined,
        isActive:
          status === 'active' ? true : status === 'inactive' ? false : undefined,
      });
      setTemplates(data);
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, visibility, partyType, eventLineId, eventTypeId, status]);

  useEffect(() => {
    void getContractTemplateMeta()
      .then(setMeta)
      .catch((caughtError) => setError(getErrorMessage(caughtError)));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleDuplicate(template: ContractTemplateListItem) {
    setBusyId(template.id);
    setError(null);
    setNotice(null);

    try {
      const duplicated = await duplicateContractTemplate(template.id, {
        visibility: 'PRIVATE',
      });
      setNotice('Modelo duplicado como privado. Ajuste e salve sua versão.');
      navigate(`/modelos-contrato/${duplicated.id}`);
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setBusyId(null);
    }
  }

  async function handlePreview(template: ContractTemplateListItem) {
    setBusyId(template.id);
    setError(null);

    const popup = window.open('', '_blank');

    try {
      const blob = await fetchContractTemplatePreviewBlob(template.id);
      const url = URL.createObjectURL(blob);

      if (popup) {
        popup.location.href = url;
      } else {
        window.open(url, '_blank', 'noopener,noreferrer');
      }

      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (caughtError) {
      popup?.close();
      setError(getErrorMessage(caughtError));
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;

    setDeleting(true);
    setDeleteError(null);

    try {
      await deleteContractTemplate(deleteTarget.id);
      setDeleteTarget(null);
      setNotice('Modelo de contrato excluído.');
      await load();
    } catch (caughtError) {
      setDeleteError(getErrorMessage(caughtError));
    } finally {
      setDeleting(false);
    }
  }

  const ownerPrefix = (template: ContractTemplateListItem) =>
    template.isOtherUsersPrivate && template.owner
      ? `[${template.owner.name}] `
      : '';

  const totalLabel = useMemo(
    () =>
      `${templates.length} modelo${templates.length === 1 ? '' : 's'} encontrado${
        templates.length === 1 ? '' : 's'
      }`,
    [templates.length],
  );

  return (
    <div className="space-y-6">
      {embedded ? (
        canManage ? (
          <div className="flex justify-end">
            <Button onClick={() => navigate('/modelos-contrato/novo')}>
              <Plus className="size-4" />
              Novo Modelo
            </Button>
          </div>
        ) : null
      ) : (
        <PageHeader
          title="Modelos de Contrato"
          description="Biblioteca de modelos públicos e privados, com classificação por parte, linha e tipo de evento."
          actions={
            canManage ? (
              <Button onClick={() => navigate('/modelos-contrato/novo')}>
                <Plus className="size-4" />
                Novo Modelo
              </Button>
            ) : null
          }
        />
      )}

      {error ? (
        <div className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 sm:flex-row sm:items-center sm:justify-between">
          <span>{error}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="border-red-200 bg-white/70"
            onClick={() => void load()}
          >
            <RefreshCw className="size-4" />
            Tentar novamente
          </Button>
        </div>
      ) : null}

      {notice ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {notice}
        </div>
      ) : null}

      <Card className="gap-0 p-3">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-6">
          <div className="relative xl:col-span-2">
            <Filter className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar modelo..."
              className="pl-9"
              aria-label="Buscar modelos de contrato"
            />
          </div>
          <Select
            value={visibility}
            onChange={(event) =>
              setVisibility(event.target.value as ContractTemplatesQuery['visibility'])
            }
            aria-label="Filtrar por visibilidade"
          >
            <option value="ALL">Todas as visibilidades</option>
            <option value="PUBLIC">Públicos</option>
            <option value="PRIVATE">Privados</option>
          </Select>
          <Select
            value={partyType}
            onChange={(event) =>
              setPartyType(event.target.value as ContractTemplatesQuery['partyType'])
            }
            aria-label="Filtrar por tipo de parte"
          >
            <option value="ALL">Ambos (PF e PJ)</option>
            <option value="PF">Pessoa Física (PF)</option>
            <option value="PJ">Pessoa Jurídica (PJ)</option>
          </Select>
          <Select
            value={eventLineId}
            onChange={(event) => setEventLineId(event.target.value)}
            aria-label="Filtrar por linha do evento"
          >
            <option value="">Todas as linhas</option>
            {meta?.eventLines.map((line) => (
              <option key={line.id} value={line.id}>
                {line.name}
              </option>
            ))}
          </Select>
          <Select
            value={eventTypeId}
            onChange={(event) => setEventTypeId(event.target.value)}
            aria-label="Filtrar por tipo de evento"
          >
            <option value="">Todos os tipos</option>
            {meta?.eventTypes.map((type) => (
              <option key={type.id} value={type.id}>
                {type.name}
              </option>
            ))}
          </Select>
          <Select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            aria-label="Filtrar por status"
          >
            <option value="">Ativos e inativos</option>
            <option value="active">Somente ativos</option>
            <option value="inactive">Somente inativos</option>
          </Select>
        </div>
      </Card>

      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{totalLabel}</span>
        {loading ? <Loader2 className="size-4 animate-spin" /> : null}
      </div>

      {loading && templates.length === 0 ? (
        <div className="flex min-h-48 items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Carregando modelos...
        </div>
      ) : templates.length === 0 ? (
        <Card className="items-center justify-center py-12 text-center">
          <FileText className="size-9 text-muted-foreground" />
          <p className="mt-3 text-sm font-medium">Nenhum modelo encontrado</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Ajuste os filtros ou crie um novo modelo de contrato.
          </p>
        </Card>
      ) : (
        <>
          <div className="grid gap-3 md:grid-cols-2 lg:hidden">
            {templates.map((template) => (
            <article
              key={template.id}
              className={`rounded-xl border p-4 shadow-xs ${
                template.isOtherUsersPrivate
                  ? 'border-amber-300 bg-amber-50/70'
                  : 'border-border/70 bg-card'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="line-clamp-2 text-sm font-semibold">
                    {ownerPrefix(template)}
                    {template.name}
                  </p>
                  {template.description ? (
                    <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                      {template.description}
                    </p>
                  ) : null}
                </div>
                {template.isDefault ? <Badge variant="outline">Padrão</Badge> : null}
              </div>

              <div className="mt-2 flex flex-wrap gap-1">
                <Badge
                  variant={template.visibility === 'PRIVATE' ? 'warning' : 'secondary'}
                  className="gap-1"
                >
                  {template.visibility === 'PRIVATE' ? (
                    <LockKeyhole className="size-3" />
                  ) : null}
                  {template.visibility === 'PRIVATE' ? 'Privado' : 'Público'}
                </Badge>
                <Badge variant="outline">{template.partyType}</Badge>
                {!template.isActive ? <Badge variant="muted">Inativo</Badge> : null}
              </div>

              <div className="mt-3 flex flex-wrap gap-1">
                {template.eventLines.map((line) => (
                  <Badge key={`line-${line.id}`} variant="muted">
                    {line.name}
                  </Badge>
                ))}
                {template.eventTypes.map((type) => (
                  <Badge key={`type-${type.id}`} variant="outline">
                    {type.name}
                  </Badge>
                ))}
                {template.eventLines.length === 0 && template.eventTypes.length === 0 ? (
                  <span className="text-xs text-muted-foreground">
                    Sem linha/tipo específico
                  </span>
                ) : null}
              </div>

              <div className="mt-3 space-y-1 text-[11px] text-muted-foreground">
                <p className="flex items-center gap-1.5">
                  <UsersRound className="size-3" />
                  Criado por {template.owner?.name ?? 'Sistema'}
                  {template.updatedByUser
                    ? ` · Alterado por ${template.updatedByUser.name}`
                    : ''}
                </p>
                <p className="flex items-center gap-1.5">
                  <CalendarDays className="size-3" />
                  Criado em {formatDateTime(template.createdAt)} · Atualizado em{' '}
                  {formatDateTime(template.updatedAt)}
                </p>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-1 border-t border-border/60 pt-3">
                {template.canEdit ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => navigate(`/modelos-contrato/${template.id}`)}
                  >
                    <Pencil className="size-4" />
                    Editar
                  </Button>
                ) : null}
                {canManage ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busyId === template.id}
                    onClick={() => void handleDuplicate(template)}
                  >
                    <Copy className="size-4" />
                    Duplicar
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busyId === template.id}
                  onClick={() => void handlePreview(template)}
                >
                  {busyId === template.id ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Eye className="size-4" />
                  )}
                  Testar PDF
                </Button>
                {template.canDelete ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="ml-auto text-muted-foreground hover:text-red-600"
                    aria-label={`Excluir modelo ${template.name}`}
                    onClick={() => {
                      setDeleteError(null);
                      setDeleteTarget(template);
                    }}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                ) : null}
              </div>
            </article>
          ))}
          </div>

          <div className="hidden overflow-x-auto rounded-xl border border-border/70 bg-card lg:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-64 pl-4">Modelo</TableHead>
                  <TableHead className="min-w-48">Classificação</TableHead>
                  <TableHead>Visibilidade</TableHead>
                  <TableHead className="min-w-44">Propriedade</TableHead>
                  <TableHead className="min-w-44">Atualização</TableHead>
                  <TableHead className="pr-4 text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {templates.map((template) => (
                  <TableRow
                    key={template.id}
                    className={
                      template.isOtherUsersPrivate ? 'bg-amber-50/70' : undefined
                    }
                  >
                    <TableCell className="pl-4 align-top">
                      <p className="font-semibold">
                        {ownerPrefix(template)}
                        {template.name}
                      </p>
                      {template.description ? (
                        <p className="mt-0.5 line-clamp-2 max-w-80 text-xs text-muted-foreground">
                          {template.description}
                        </p>
                      ) : null}
                      {template.isDefault ? (
                        <Badge variant="outline" className="mt-1">
                          Padrão
                        </Badge>
                      ) : null}
                    </TableCell>
                    <TableCell className="align-top">
                      <div className="flex max-w-56 flex-wrap gap-1">
                        {template.eventLines.map((line) => (
                          <Badge key={`line-${line.id}`} variant="muted">
                            {line.name}
                          </Badge>
                        ))}
                        {template.eventTypes.map((type) => (
                          <Badge key={`type-${type.id}`} variant="outline">
                            {type.name}
                          </Badge>
                        ))}
                        {template.eventLines.length === 0 &&
                        template.eventTypes.length === 0 ? (
                          <span className="text-xs text-muted-foreground">—</span>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="align-top">
                      <div className="flex flex-wrap gap-1">
                        <Badge
                          variant={
                            template.visibility === 'PRIVATE' ? 'warning' : 'secondary'
                          }
                          className="gap-1"
                        >
                          {template.visibility === 'PRIVATE' ? (
                            <LockKeyhole className="size-3" />
                          ) : null}
                          {template.visibility === 'PRIVATE' ? 'Privado' : 'Público'}
                        </Badge>
                        <Badge variant="outline">{template.partyType}</Badge>
                        {!template.isActive ? (
                          <Badge variant="muted">Inativo</Badge>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="align-top text-xs text-muted-foreground">
                      <p>{template.owner?.name ?? 'Sistema'}</p>
                      <p className="mt-1">
                        {template.updatedByUser
                          ? `Última edição: ${template.updatedByUser.name}`
                          : 'Sem edições posteriores'}
                      </p>
                    </TableCell>
                    <TableCell className="align-top text-xs text-muted-foreground">
                      <p>Criado: {formatDateTime(template.createdAt)}</p>
                      <p className="mt-1">Alterado: {formatDateTime(template.updatedAt)}</p>
                    </TableCell>
                    <TableCell className="pr-4 text-right align-top">
                      <div className="flex justify-end gap-1">
                        {template.canEdit ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Editar modelo ${template.name}`}
                            onClick={() => navigate(`/modelos-contrato/${template.id}`)}
                          >
                            <Pencil className="size-4" />
                          </Button>
                        ) : null}
                        {canManage ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Duplicar modelo ${template.name}`}
                            disabled={busyId === template.id}
                            onClick={() => void handleDuplicate(template)}
                          >
                            <Copy className="size-4" />
                          </Button>
                        ) : null}
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Testar PDF do modelo ${template.name}`}
                          disabled={busyId === template.id}
                          onClick={() => void handlePreview(template)}
                        >
                          {busyId === template.id ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : (
                            <Eye className="size-4" />
                          )}
                        </Button>
                        {template.canDelete ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            className="text-muted-foreground hover:text-red-600"
                            aria-label={`Excluir modelo ${template.name}`}
                            onClick={() => {
                              setDeleteError(null);
                              setDeleteTarget(template);
                            }}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
            setDeleteError(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir modelo de contrato</DialogTitle>
            <DialogDescription>
              Tem certeza que deseja excluir{' '}
              <strong className="text-foreground">{deleteTarget?.name}</strong>? Esta
              ação não pode ser desfeita.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            {deleteError ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {deleteError}
              </div>
            ) : null}
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              disabled={deleting}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void handleDelete()}
              disabled={deleting}
            >
              {deleting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Trash2 className="size-4" />
              )}
              Excluir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
