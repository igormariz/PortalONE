import { useCallback, useEffect, useState } from 'react';
import type { ContractPendingLead } from '@portalone/shared';
import {
  CalendarDays,
  ClipboardCheck,
  FilePlus2,
  Loader2,
  RefreshCw,
  UserRound,
  UsersRound,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/auth/auth-context';
import { ContractTemplatePickerDialog } from '@/components/contracts/contract-template-picker-dialog';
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
import { useFormValidation } from '@/hooks/use-form-validation';
import {
  createContract,
  listPendingContractLeads,
} from '@/lib/resources';
import {
  formatCurrencyCents,
  formatDateShort,
  getErrorMessage,
} from '@/lib/format';

export function PendingContractLeads() {
  const navigate = useNavigate();
  const validation = useFormValidation();
  const { hasPermission } = useAuth();
  const canManage = hasPermission('contracts:manage');
  const [leads, setLeads] = useState<ContractPendingLead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pickerLead, setPickerLead] = useState<ContractPendingLead | null>(null);
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const result = await listPendingContractLeads({ q: undefined });
      setLeads(result.leads);
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleCreate(templateId: string) {
    if (!pickerLead) return;

    setCreateBusy(true);
    setCreateError(null);

    try {
      const created = await createContract({
        leadId: pickerLead.leadId,
        templateId,
      });
      setPickerLead(null);
      await load();
      navigate(`/contratos/${created.id}`);
    } catch (caughtError) {
      const validationShown = validation.showApiValidationError(caughtError);
      setCreateError(
        validationShown ? null : getErrorMessage(caughtError),
      );
    } finally {
      setCreateBusy(false);
    }
  }

  function closePicker(open: boolean) {
    if (!open) {
      setPickerLead(null);
      setCreateError(null);
    }
  }

  return (
    <section className="space-y-3" aria-labelledby="pending-contract-leads-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="sv-eyebrow mb-1 text-zinc-500">
            <span className="size-1.5 rounded-full bg-emerald-500" />
            FILA COMERCIAL → CONTRATOS
          </div>
          <h2
            id="pending-contract-leads-title"
            className="flex flex-wrap items-center gap-2 text-base font-bold tracking-tight text-zinc-950"
          >
            <UsersRound className="size-4 text-amber-600" />
            Leads ganhos aguardando contrato
            <Badge variant={leads.length > 0 ? 'warning' : 'muted'}>
              {leads.length}
            </Badge>
          </h2>
          <p className="mt-0.5 text-xs text-zinc-500">
            Leads concluídos pelo comercial e enviados para Ganho, prontos para
            elaboração do contrato.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void load()}
          disabled={loading}
        >
          {loading ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <RefreshCw className="size-4" />
          )}
          Atualizar
        </Button>
      </div>

      {error ? (
        <div className="flex flex-col gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 sm:flex-row sm:items-center sm:justify-between">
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

      {loading && leads.length === 0 ? (
        <div className="flex min-h-24 items-center justify-center gap-2 rounded-3xl border border-dashed border-zinc-200 bg-white/80 text-sm text-zinc-500">
          <Loader2 className="size-4 animate-spin text-amber-600" />
          Carregando leads ganhos...
        </div>
      ) : leads.length === 0 ? (
        <Card className="flex-row items-center gap-3 rounded-3xl border-dashed border-zinc-200/90 bg-white/85 p-4 text-left shadow-none">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-emerald-200/70 bg-emerald-50 text-emerald-700">
            <ClipboardCheck className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-zinc-900">
              Nenhum lead aguardando contrato
            </p>
            <p className="mt-0.5 text-xs text-zinc-500">
              Quando o comercial concluir um lead para Ganho, ele aparece aqui
              para o Adm/Financeiro elaborar o contrato.
            </p>
          </div>
        </Card>
      ) : (
        <>
          <div className="grid gap-3 md:grid-cols-2 lg:hidden">
            {leads.map((lead) => (
              <article
                key={lead.leadId}
                className="sv-surface sv-surface-interactive min-w-0 rounded-3xl border-emerald-200/80 bg-gradient-to-br from-white via-white to-emerald-50/40 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-xs font-semibold tracking-tight text-muted-foreground">
                      {lead.leadCode}
                    </p>
                    <p className="mt-1 line-clamp-2 text-sm font-semibold">
                      {lead.eventName}
                    </p>
                    <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                      {lead.clientDisplayName}
                    </p>
                  </div>
                  {lead.partyType ? (
                    <Badge variant="outline">{lead.partyType}</Badge>
                  ) : null}
                </div>

                <div className="mt-2 flex flex-wrap gap-1">
                  {lead.eventTypeName ? (
                    <Badge variant="secondary">{lead.eventTypeName}</Badge>
                  ) : null}
                  {lead.eventLines.map((line) => (
                    <Badge key={line.id} variant="muted">
                      {line.name}
                    </Badge>
                  ))}
                </div>

                <div className="mt-3 space-y-1 text-[11px] text-muted-foreground">
                  <p className="text-sm font-semibold text-foreground">
                    {formatCurrencyCents(lead.approvedValueCents)}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <UserRound className="size-3" />
                    {lead.ownerName ?? 'Sem produtor'}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <CalendarDays className="size-3" />
                    {lead.expectedEventAt
                      ? `Evento em ${formatDateShort(lead.expectedEventAt)}`
                      : 'Data do evento não definida'}
                  </p>
                  {lead.wonAt ? (
                    <p>Ganho em {formatDateShort(lead.wonAt)}</p>
                  ) : null}
                </div>

                {!lead.contractReadiness.isReady ? (
                  <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-800">
                    Pendências: {lead.contractReadiness.missingItems.join('; ')}
                  </p>
                ) : null}

                <div className="mt-3 border-t border-emerald-200/70 pt-3">
                  <Button
                    type="button"
                    size="sm"
                    className="w-full"
                    onClick={() => {
                      setCreateError(null);
                      setPickerLead(lead);
                    }}
                    disabled={
                      !canManage || !lead.contractReadiness.isReady || !lead.ownerName
                    }
                  >
                    <FilePlus2 className="size-4" />
                    Criar contrato
                  </Button>
                  {!lead.ownerName ? (
                    <p className="mt-1.5 text-center text-[11px] text-amber-800">
                      Defina um produtor responsável no CRM para criar o contrato.
                    </p>
                  ) : null}
                  {!canManage ? (
                    <p className="mt-1.5 text-center text-[11px] text-muted-foreground">
                      Você não possui permissão para criar contratos.
                    </p>
                  ) : null}
                </div>
              </article>
            ))}
          </div>

          <div className="sv-table-surface hidden lg:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-56 pl-4">Lead</TableHead>
                  <TableHead className="min-w-44">Cliente</TableHead>
                  <TableHead>Evento</TableHead>
                  <TableHead>Valor aprovado</TableHead>
                  <TableHead className="min-w-36">Produtor</TableHead>
                  <TableHead>Ganho em</TableHead>
                  <TableHead className="pr-4 text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {leads.map((lead) => (
                  <TableRow key={lead.leadId}>
                    <TableCell className="pl-4 align-top">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          variant="outline"
                          className="shrink-0 font-mono text-[10px] tracking-tight"
                        >
                          {lead.leadCode}
                        </Badge>
                        <p className="font-semibold">{lead.eventName}</p>
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {lead.eventTypeName ? (
                          <Badge variant="secondary">{lead.eventTypeName}</Badge>
                        ) : null}
                        {lead.eventLines.map((line) => (
                          <Badge key={line.id} variant="muted">
                            {line.name}
                          </Badge>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell className="align-top">
                      <p className="flex flex-wrap items-center gap-1 text-xs">
                        {lead.clientDisplayName}
                        {lead.partyType ? (
                          <Badge variant="outline">{lead.partyType}</Badge>
                        ) : null}
                      </p>
                    </TableCell>
                    <TableCell className="align-top text-xs text-muted-foreground">
                      {lead.expectedEventAt
                        ? formatDateShort(lead.expectedEventAt)
                        : 'Não definida'}
                    </TableCell>
                    <TableCell className="align-top font-medium">
                      {formatCurrencyCents(lead.approvedValueCents)}
                    </TableCell>
                    <TableCell className="align-top text-xs text-muted-foreground">
                      {lead.ownerName ?? 'Sem produtor'}
                    </TableCell>
                    <TableCell className="align-top text-xs text-muted-foreground">
                      {lead.wonAt ? formatDateShort(lead.wonAt) : '—'}
                    </TableCell>
                    <TableCell className="pr-4 text-right align-top">
                      {lead.contractReadiness.isReady && lead.ownerName ? (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => {
                            setCreateError(null);
                            setPickerLead(lead);
                          }}
                          disabled={!canManage}
                        >
                          <FilePlus2 className="size-4" />
                          Criar contrato
                        </Button>
                      ) : (
                        <div className="max-w-52 text-left text-[11px] text-amber-800">
                          <p className="font-medium">
                            {lead.ownerName
                              ? 'Checklist pendente'
                              : 'Sem produtor responsável'}
                          </p>
                          <p>
                            {lead.ownerName
                              ? lead.contractReadiness.missingItems.join('; ')
                              : 'Atribua um produtor no CRM para liberar a criação do contrato.'}
                          </p>
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}

      {pickerLead ? (
        <ContractTemplatePickerDialog
          open
          onOpenChange={closePicker}
          lead={{
            partyType: pickerLead.partyType,
            eventLineIds: pickerLead.eventLines.map((line) => line.id),
            eventTypeId: pickerLead.eventTypeId,
          }}
          title="Escolher modelo de contrato"
          description={`Selecione o modelo que servirá de base para o contrato de ${pickerLead.eventName}.`}
          confirmLabel="Criar contrato"
          busy={createBusy}
          externalError={createError}
          onConfirm={handleCreate}
        />
      ) : null}
    </section>
  );
}
