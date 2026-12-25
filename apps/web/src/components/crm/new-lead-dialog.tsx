import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type {
  CrmLead,
  CrmOptionsResponse,
  CrmPersonSummary,
  Person,
  PersonCategory,
  PersonListItem,
} from '@portalone/shared';
import {
  Building2,
  CircleHelp,
  Loader2,
  Plus,
  Search,
  UserRound,
} from 'lucide-react';
import { CrmPersonPicker } from '@/components/crm/pickers';
import { EventLineSelector } from '@/components/crm/event-line-selector';
import { UserMultiSelect } from '@/components/crm/user-multi-select';
import { PersonFormModal } from '@/components/people/person-form-modal';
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
import { DateTimePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { getErrorMessage } from '@/lib/format';
import {
  collectFormIssues,
  isValidEmail,
  isValidPhone,
} from '@/lib/form-validation';
import { useFormValidation } from '@/hooks/use-form-validation';
import { getPerson, createCrmLead } from '@/lib/resources';
import { isoFromDateTimeInput } from '@/lib/masks';
import { cn } from '@/lib/utils';

type NewLeadDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  options: CrmOptionsResponse;
  categories: PersonCategory[];
  currentUserId: string;
  lockOwnerToCurrentUser?: boolean;
  onCreated: (lead: CrmLead) => void;
};

type ClientMode = 'EXISTING' | 'TEMP' | 'NEW';

const CLIENT_MODES: Array<{
  id: ClientMode;
  label: string;
  description: string;
  icon: typeof UserRound;
}> = [
  {
    id: 'EXISTING',
    label: 'Selecionar cliente cadastrado',
    description: 'Busque por nome, CPF/CNPJ ou e-mail.',
    icon: Search,
  },
  {
    id: 'TEMP',
    label: 'Dados básicos temporários',
    description: 'Nome + telefone/e-mail. Complete o cadastro depois.',
    icon: CircleHelp,
  },
  {
    id: 'NEW',
    label: 'Cadastrar cliente completo',
    description: 'Abre o cadastro PF/PJ com validação de CPF/CNPJ.',
    icon: Plus,
  },
];

export function NewLeadDialog({
  open,
  onOpenChange,
  options,
  categories,
  currentUserId,
  lockOwnerToCurrentUser = false,
  onCreated,
}: NewLeadDialogProps) {
  const validation = useFormValidation();
  const [eventName, setEventName] = useState('');
  const [ownerUserId, setOwnerUserId] = useState('');
  const [leadSourceId, setLeadSourceId] = useState('');
  const [eventTypeId, setEventTypeId] = useState('');
  const [eventComplexityId, setEventComplexityId] = useState('');
  const [eventLineId, setEventLineId] = useState<string | null>(null);
  const [expectedEventAt, setExpectedEventAt] = useState('');
  const [collaboratorIds, setCollaboratorIds] = useState<string[]>([]);
  const [clientMode, setClientMode] = useState<ClientMode>('EXISTING');
  const [clientSelected, setClientSelected] = useState<
    PersonListItem | CrmPersonSummary | null
  >(null);
  const [agencySelected, setAgencySelected] = useState<
    PersonListItem | CrmPersonSummary | null
  >(null);
  const [pendingViaAgency, setPendingViaAgency] = useState(false);
  const [tempClientName, setTempClientName] = useState('');
  const [tempClientPhone, setTempClientPhone] = useState('');
  const [tempClientEmail, setTempClientEmail] = useState('');
  const [personModalKind, setPersonModalKind] = useState<'client' | 'agency' | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const owners = useMemo(() => options.owners, [options.owners]);
  const agencyCategoryId = categories.find(
    (category) => category.slug === 'assessoria',
  )?.id;
  const clientCategoryId = categories.find(
    (category) => category.slug === 'cliente',
  )?.id;

  useEffect(() => {
    if (!open) return;

    setEventName('');
    setOwnerUserId(
      lockOwnerToCurrentUser
        ? currentUserId
        : owners.some((owner) => owner.id === currentUserId)
          ? currentUserId
          : '',
    );
    setLeadSourceId('');
    setEventTypeId('');
    setEventComplexityId('');
    setEventLineId(null);
    setExpectedEventAt('');
    setCollaboratorIds([]);
    setClientMode('EXISTING');
    setClientSelected(null);
    setAgencySelected(null);
    setPendingViaAgency(false);
    setTempClientName('');
    setTempClientPhone('');
    setTempClientEmail('');
    setPersonModalKind(null);
    setError(null);
    setSubmitting(false);
  }, [open, owners, currentUserId, lockOwnerToCurrentUser]);

  async function handlePersonSaved(_message: string, person: Person) {
    const kind = personModalKind;
    setPersonModalKind(null);

    if (kind === 'agency') {
      setAgencySelected(person);
      return;
    }

    setClientSelected(person);
    setClientMode('EXISTING');
  }

  async function useExistingPerson(personId: string) {
    try {
      const person = await getPerson(personId);
      setClientSelected(person);
      setClientMode('EXISTING');
      setPersonModalKind(null);
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const custom = [];

    if (pendingViaAgency) {
      if (!agencySelected) {
        custom.push({
          message:
            'Selecione a assessoria quando o lead não possuir dados do cliente.',
        });
      }
    } else if (clientMode === 'EXISTING' && !clientSelected) {
      custom.push({
        message: 'Selecione um cliente cadastrado.',
      });
    } else if (clientMode === 'TEMP') {
      if (!tempClientName.trim()) {
        custom.push({
          fieldId: 'crm-temp-name',
          message: 'Preencha o campo obrigatório: Nome do cliente.',
        });
      }
      if (!tempClientPhone.trim() && !tempClientEmail.trim()) {
        custom.push({
          fieldId: 'crm-temp-phone',
          message: 'Informe pelo menos telefone ou e-mail do cliente.',
        });
      }
      if (tempClientPhone.trim() && !isValidPhone(tempClientPhone)) {
        custom.push({
          fieldId: 'crm-temp-phone',
          message: 'Telefone do cliente inválido. Informe DDD e 10 ou 11 dígitos.',
        });
      }
      if (tempClientEmail.trim() && !isValidEmail(tempClientEmail)) {
        custom.push({
          fieldId: 'crm-temp-email',
          message: 'E-mail do cliente inválido. Confira o endereço digitado.',
        });
      }
    } else if (clientMode === 'NEW' && !clientSelected) {
      custom.push({
        message: 'Cadastre o cliente completo para continuar.',
      });
    }

    const issues = collectFormIssues(formElement, {
      fieldLabels: {
        'crm-new-event': 'Nome do evento',
        'crm-new-type': 'Tipo do evento',
        'crm-temp-name': 'Nome do cliente',
        'crm-temp-phone': 'Telefone do cliente',
        'crm-temp-email': 'E-mail do cliente',
      },
      custom,
    });

    if (validation.showIssues(issues, { form: formElement })) {
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      const lead = await createCrmLead({
        ownerUserId: ownerUserId || null,
        eventName: eventName.trim(),
        leadSourceId: leadSourceId || null,
        eventTypeId,
        eventComplexityId: eventComplexityId || null,
        agencyPersonId: pendingViaAgency
          ? (agencySelected?.id ?? null)
          : (agencySelected?.id ?? null),
        clientPersonId: pendingViaAgency ? null : (clientSelected?.id ?? null),
        clientPendingViaAgency: pendingViaAgency,
        tempClientName: pendingViaAgency || clientMode !== 'TEMP' ? null : tempClientName.trim() || null,
        tempClientPhone: pendingViaAgency || clientMode !== 'TEMP' ? null : tempClientPhone.trim() || null,
        tempClientEmail: pendingViaAgency || clientMode !== 'TEMP' ? null : tempClientEmail.trim() || null,
        clientBudgetCents: null,
        contractPartyType: null,
        venueId: null,
        expectedEventAt: isoFromDateTimeInput(expectedEventAt),
        eventDurationMinutes: null,
        notes: null,
        collaboratorUserIds: collaboratorIds,
        eventLineIds: eventLineId ? [eventLineId] : [],
      });

      onCreated(lead);
      onOpenChange(false);
    } catch (caughtError) {
      const validationShown = validation.showApiValidationError(caughtError, {
        form: formElement,
        fieldLabels: {
          eventName: 'Nome do evento',
          eventTypeId: 'Tipo do evento',
          eventComplexityId: 'Complexidade do evento',
          agencyPersonId: 'Assessoria',
          clientPersonId: 'Cliente',
          tempClientName: 'Nome do cliente',
          tempClientPhone: 'Telefone do cliente',
          tempClientEmail: 'E-mail do cliente',
        },
      });
      setError(validationShown ? null : getErrorMessage(caughtError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="h-[92dvh] max-h-[92dvh] max-w-2xl">
          <DialogHeader>
            <DialogTitle>Novo Lead</DialogTitle>
            <DialogDescription>
              Criação enxuta: o Raio-X completo será feito na próxima etapa. Sem produtor,
              o lead entra na Triagem.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={handleSubmit}
            className="flex min-h-0 flex-1 flex-col overflow-hidden"
            noValidate
          >
            <DialogBody className="space-y-5">
              {error ? (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </div>
              ) : null}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="crm-new-event">Nome do evento *</Label>
                  <Input
                    id="crm-new-event"
                    value={eventName}
                    onChange={(event) => setEventName(event.target.value)}
                    placeholder="Ex.: Convenção anual da empresa"
                    required
                    autoFocus
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="crm-new-type">Tipo do evento *</Label>
                  <Select
                    id="crm-new-type"
                    value={eventTypeId}
                    onChange={(event) => setEventTypeId(event.target.value)}
                    required
                  >
                    <option value="">Selecione</option>
                    {options.eventTypes
                      .filter((eventType) => eventType.isActive)
                      .map((eventType) => (
                        <option key={eventType.id} value={eventType.id}>
                          {eventType.name}
                        </option>
                      ))}
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="crm-new-complexity">
                    Complexidade do evento
                  </Label>
                  <Select
                    id="crm-new-complexity"
                    value={eventComplexityId}
                    onChange={(event) =>
                      setEventComplexityId(event.target.value)
                    }
                  >
                    <option value="">Não informada</option>
                    {options.eventComplexities
                      .filter((complexity) => complexity.isActive)
                      .map((complexity) => (
                        <option key={complexity.id} value={complexity.id}>
                          {complexity.name}
                        </option>
                      ))}
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="crm-new-expected-at">
                    Data e hora prevista
                  </Label>
                  <DateTimePicker
                    id="crm-new-expected-at"
                    value={expectedEventAt}
                    onChange={setExpectedEventAt}
                    placeholder="Selecione data e hora"
                  />
                </div>

                <div className="sm:col-span-2">
                  <EventLineSelector
                    idPrefix="crm-new-line"
                    options={options.eventLines.filter(
                      (line) => line.isActive,
                    )}
                    value={eventLineId}
                    onChange={setEventLineId}
                    disabled={submitting}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="crm-new-owner">Produtor responsável</Label>
                  <SearchableSelect
                    id="crm-new-owner"
                    value={ownerUserId || null}
                    onChange={(value) => setOwnerUserId(value ?? '')}
                    disabled={lockOwnerToCurrentUser}
                    allowClear={!lockOwnerToCurrentUser}
                    placeholder="Sem produtor (enviar para Triagem / Etapa 0)"
                    searchPlaceholder="Buscar produtor..."
                    options={owners.map((owner) => ({
                      value: owner.id,
                      label: owner.name,
                    }))}
                  />
                  {!ownerUserId ? (
                    <p className="text-xs text-muted-foreground">
                      O lead ficará em Triagem e avançará automaticamente quando um
                      produtor for atribuído.
                    </p>
                  ) : lockOwnerToCurrentUser ? (
                    <p className="text-xs text-muted-foreground">
                      Você será o produtor responsável. A permissão para criar leads
                      para outras pessoas exige “Ver leads e eventos de outras pessoas”.
                    </p>
                  ) : null}
                </div>

                <div className="space-y-2 sm:col-span-2">
                  <Label>Colaboradores (Colab)</Label>
                  <UserMultiSelect
                    users={owners}
                    selectedIds={collaboratorIds}
                    onChange={setCollaboratorIds}
                  />
                </div>

                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="crm-new-source">Origem do lead</Label>
                  <Select
                    id="crm-new-source"
                    value={leadSourceId}
                    onChange={(event) => setLeadSourceId(event.target.value)}
                  >
                    <option value="">Não informada</option>
                    {options.leadSources
                      .filter((source) => source.isActive)
                      .map((source) => (
                        <option key={source.id} value={source.id}>
                          {source.name}
                        </option>
                      ))}
                  </Select>
                </div>
              </div>

              <section className="space-y-3 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="flex items-center gap-2 text-sm font-semibold">
                      <Building2 className="size-4 text-muted-foreground" />
                      Cliente
                    </h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Escolha como identificar o contratante neste primeiro momento.
                    </p>
                  </div>
                  <label className="flex min-h-11 items-center gap-2 rounded-lg border border-border/70 px-3 text-sm">
                    <Switch
                      checked={pendingViaAgency}
                      onCheckedChange={setPendingViaAgency}
                      aria-label="Lead vindo de assessoria sem dados de cliente"
                    />
                    Via assessoria sem cliente
                  </label>
                </div>

                {pendingViaAgency ? (
                  <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3">
                    <Label>Assessoria *</Label>
                    <CrmPersonPicker
                      selected={agencySelected}
                      onSelect={setAgencySelected}
                      categorySlug="assessoria"
                      placeholder="Buscar assessoria por nome, CNPJ ou e-mail..."
                      createLabel="Nova assessoria"
                      onCreateNew={() => setPersonModalKind('agency')}
                    />
                  </div>
                ) : (
                  <>
                    <div className="grid gap-2 sm:grid-cols-3">
                      {CLIENT_MODES.map((mode) => {
                        const Icon = mode.icon;
                        const selected = clientMode === mode.id;
                        return (
                          <button
                            key={mode.id}
                            type="button"
                            onClick={() => {
                              setClientMode(mode.id);
                              if (mode.id === 'NEW') {
                                setPersonModalKind('client');
                              }
                            }}
                            className={cn(
                              'min-h-24 rounded-xl border p-3 text-left transition-colors',
                              selected
                                ? 'border-primary bg-primary/5 ring-1 ring-primary/20'
                                : 'border-border/70 hover:bg-muted/40',
                            )}
                          >
                            <Icon className="size-4 text-muted-foreground" />
                            <p className="mt-2 text-xs font-semibold">{mode.label}</p>
                            <p className="mt-1 text-[11px] text-muted-foreground">
                              {mode.description}
                            </p>
                          </button>
                        );
                      })}
                    </div>

                    {clientMode === 'EXISTING' ? (
                      <CrmPersonPicker
                        selected={clientSelected}
                        onSelect={setClientSelected}
                        categorySlug="cliente"
                        placeholder="Buscar cliente por nome, CPF/CNPJ ou e-mail..."
                        createLabel="Cadastrar novo cliente"
                        onCreateNew={() => {
                          setClientMode('NEW');
                          setPersonModalKind('client');
                        }}
                      />
                    ) : null}

                    {clientMode === 'TEMP' ? (
                      <div className="grid gap-3 rounded-lg border border-amber-200 bg-amber-50/60 p-3 sm:grid-cols-2">
                        <div className="space-y-2 sm:col-span-2">
                          <Label htmlFor="crm-temp-name">Nome do cliente *</Label>
                          <Input
                            id="crm-temp-name"
                            value={tempClientName}
                            onChange={(event) => setTempClientName(event.target.value)}
                            placeholder="Nome ou empresa"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="crm-temp-phone">Telefone</Label>
                          <Input
                            id="crm-temp-phone"
                            value={tempClientPhone}
                            onChange={(event) => setTempClientPhone(event.target.value)}
                            placeholder="(11) 99999-9999"
                            inputMode="tel"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="crm-temp-email">E-mail</Label>
                          <Input
                            id="crm-temp-email"
                            value={tempClientEmail}
                            onChange={(event) => setTempClientEmail(event.target.value)}
                            placeholder="cliente@empresa.com"
                            type="email"
                          />
                        </div>
                        <p className="text-[11px] text-amber-800 sm:col-span-2">
                          Informe nome e pelo menos telefone ou e-mail. O cadastro
                          definitivo poderá ser concluído no Raio-X.
                        </p>
                      </div>
                    ) : null}

                    {clientMode === 'NEW' ? (
                      <div className="rounded-lg border border-border/70 bg-muted/20 p-4 text-sm">
                        <p className="font-medium">Cadastro completo do cliente</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          O formulário valida CPF/CNPJ duplicado e permite usar um cadastro
                          existente neste lead.
                        </p>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="mt-3"
                          onClick={() => setPersonModalKind('client')}
                        >
                          <Plus className="size-4" />
                          {clientSelected ? 'Editar cadastro criado' : 'Abrir cadastro completo'}
                        </Button>
                        {clientSelected ? (
                          <Badge variant="success" className="ml-2">
                            {clientSelected.displayName}
                          </Badge>
                        ) : null}
                      </div>
                    ) : null}
                  </>
                )}
              </section>
            </DialogBody>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={submitting}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Plus className="size-4" />
                )}
                {submitting ? 'Criando...' : 'Criar Lead'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <PersonFormModal
        open={Boolean(personModalKind)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setPersonModalKind(null);
        }}
        person={null}
        categories={categories}
        suggestedCategoryId={
          personModalKind === 'agency' ? agencyCategoryId : clientCategoryId
        }
        onSaved={handlePersonSaved}
        onUseExistingPerson={
          personModalKind === 'client' ? useExistingPerson : undefined
        }
      />
    </>
  );
}
