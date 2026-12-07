import { useEffect, useMemo, useState } from 'react';
import type {
  ContractTemplateListItem,
  ContractTemplateMetaResponse,
} from '@portalone/shared';
import {
  CheckCircle2,
  FileText,
  Filter,
  Loader2,
  LockKeyhole,
  Sparkles,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
  getContractTemplateMeta,
  listContractTemplates,
} from '@/lib/resources';
import { getErrorMessage } from '@/lib/format';
import { useFormValidation } from '@/hooks/use-form-validation';
import { cn } from '@/lib/utils';

export type ContractTemplatePickerLead = {
  partyType: 'PF' | 'PJ' | null;
  eventLineIds: string[];
  eventTypeId: string | null;
};

type ContractTemplatePickerDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lead: ContractTemplatePickerLead;
  onConfirm: (templateId: string) => Promise<void> | void;
  title?: string;
  description?: string;
  confirmLabel?: string;
  busy?: boolean;
  externalError?: string | null;
};

function templateName(template: ContractTemplateListItem): string {
  return template.isOtherUsersPrivate && template.owner
    ? `[${template.owner.name}] ${template.name}`
    : template.name;
}

function TemplateCard({
  template,
  selected,
  recommended,
  onSelect,
}: {
  template: ContractTemplateListItem;
  selected: boolean;
  recommended: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        'w-full rounded-xl border p-4 text-left transition-colors',
        template.isOtherUsersPrivate
          ? 'border-amber-300 bg-amber-50/70'
          : 'border-border/70 bg-card',
        selected && 'ring-2 ring-primary ring-offset-2',
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold">{templateName(template)}</p>
          {template.description ? (
            <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
              {template.description}
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-1">
          {recommended ? (
            <Badge variant="success" className="gap-1">
              <Sparkles className="size-3" />
              Recomendado
            </Badge>
          ) : null}
          {selected ? (
            <Badge variant="default" className="gap-1">
              <CheckCircle2 className="size-3" />
              Selecionado
            </Badge>
          ) : null}
        </div>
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
          <span className="text-[11px] text-muted-foreground">
            Sem linha/tipo específico
          </span>
        ) : null}
      </div>

      <p className="mt-2 text-[11px] text-muted-foreground">
        Criado por {template.owner?.name ?? 'Sistema'}
      </p>
    </button>
  );
}

export function ContractTemplatePickerDialog({
  open,
  onOpenChange,
  lead,
  onConfirm,
  title = 'Escolher modelo de contrato',
  description = 'Selecione o modelo que servirá de base para a versão inicial do contrato.',
  confirmLabel = 'Criar contrato',
  busy = false,
  externalError = null,
}: ContractTemplatePickerDialogProps) {
  const validation = useFormValidation();
  const [meta, setMeta] = useState<ContractTemplateMetaResponse | null>(null);
  const [templates, setTemplates] = useState<ContractTemplateListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [visibility, setVisibility] = useState<'ALL' | 'PUBLIC' | 'PRIVATE'>('ALL');
  const [eventLineId, setEventLineId] = useState('');
  const [eventTypeId, setEventTypeId] = useState('');

  useEffect(() => {
    if (!open) {
      setSelectedId(null);
      setSearch('');
      setVisibility('ALL');
      setEventLineId('');
      setEventTypeId('');
      setError(null);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);

    void Promise.all([
      getContractTemplateMeta(),
      listContractTemplates({ q: undefined, visibility: 'ALL', isActive: true }),
    ])
      .then(([loadedMeta, loadedTemplates]) => {
        if (!active) return;
        setMeta(loadedMeta);
        setTemplates(loadedTemplates);
      })
      .catch((caughtError) => {
        if (active) setError(getErrorMessage(caughtError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open]);

  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('pt-BR');

    return templates.filter((template) => {
      if (lead.partyType && template.partyType !== lead.partyType) {
        return false;
      }

      if (visibility !== 'ALL' && template.visibility !== visibility) {
        return false;
      }

      if (eventLineId && !template.eventLines.some((line) => line.id === eventLineId)) {
        return false;
      }

      if (eventTypeId && !template.eventTypes.some((type) => type.id === eventTypeId)) {
        return false;
      }

      if (
        term &&
        !`${template.name} ${template.description ?? ''} ${template.owner?.name ?? ''}`
          .toLocaleLowerCase('pt-BR')
          .includes(term)
      ) {
        return false;
      }

      return true;
    });
  }, [templates, visibility, eventLineId, eventTypeId, search, lead.partyType]);

  function isRecommended(template: ContractTemplateListItem): boolean {
    const partyMatch =
      !lead.partyType || template.partyType === lead.partyType;
    const sharedLine = template.eventLines.some((line) =>
      lead.eventLineIds.includes(line.id),
    );
    const sharedType = Boolean(
      lead.eventTypeId &&
        template.eventTypes.some((type) => type.id === lead.eventTypeId),
    );

    return partyMatch && (sharedLine || sharedType);
  }

  const recommended = filtered
    .filter(isRecommended)
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  const others = filtered
    .filter((template) => !isRecommended(template))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  const allOrdered = [...recommended, ...others];

  async function handleConfirm() {
    if (!selectedId) {
      validation.showIssues(
        [
          {
            message: 'Selecione um modelo de contrato para continuar.',
          },
        ],
        { title: 'Selecione um modelo' },
      );
      return;
    }
    await onConfirm(selectedId);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="h-[92dvh] max-h-[92dvh] max-w-3xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4">
          {externalError ? (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {externalError}
            </div>
          ) : null}

          {error ? (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {error}
            </div>
          ) : null}

          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative sm:col-span-2 lg:col-span-1">
              <Filter className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar modelo..."
                className="pl-9"
                aria-label="Buscar modelo de contrato"
              />
            </div>
            <Select
              value={visibility}
              onChange={(event) =>
                setVisibility(event.target.value as 'ALL' | 'PUBLIC' | 'PRIVATE')
              }
              aria-label="Filtrar por visibilidade"
            >
              <option value="ALL">Todas as visibilidades</option>
              <option value="PUBLIC">Públicos</option>
              <option value="PRIVATE">Privados</option>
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
          </div>

          {loading ? (
            <div className="flex min-h-48 items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Carregando modelos...
            </div>
          ) : allOrdered.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-muted/10 p-8 text-center">
              <FileText className="mx-auto size-8 text-muted-foreground" />
              <p className="mt-2 text-sm font-medium">Nenhum modelo encontrado</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Ajuste os filtros ou cadastre um novo modelo na biblioteca.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {recommended.length > 0 ? (
                <section className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="size-4 text-emerald-600" />
                    <h3 className="text-sm font-semibold">Recomendados para este lead</h3>
                    <Badge variant="success">{recommended.length}</Badge>
                  </div>
                  <div className="grid gap-2">
                    {recommended.map((template) => (
                      <TemplateCard
                        key={template.id}
                        template={template}
                        selected={selectedId === template.id}
                        recommended
                        onSelect={() => setSelectedId(template.id)}
                      />
                    ))}
                  </div>
                </section>
              ) : null}

              {others.length > 0 ? (
                <section className="space-y-2">
                  <div className="flex items-center gap-2">
                    <FileText className="size-4 text-muted-foreground" />
                    <h3 className="text-sm font-semibold">
                      {recommended.length > 0 ? 'Outros modelos visíveis' : 'Modelos disponíveis'}
                    </h3>
                    <Badge variant="muted">{others.length}</Badge>
                  </div>
                  <div className="grid gap-2">
                    {others.map((template) => (
                      <TemplateCard
                        key={template.id}
                        template={template}
                        selected={selectedId === template.id}
                        recommended={false}
                        onSelect={() => setSelectedId(template.id)}
                      />
                    ))}
                  </div>
                </section>
              ) : null}
            </div>
          )}
        </DialogBody>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={busy}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={() => void handleConfirm()}
            disabled={busy || loading}
          >
            {busy ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <FileText className="size-4" />
            )}
            {busy ? 'Processando...' : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
