import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  MaintenanceCandidate,
  MaintenanceOptionsResponse,
  MaintenanceOrderDetail,
  MaintenancePersonSummary,
  MaintenanceType,
} from '@portalone/shared';
import {
  AlertTriangle,
  Camera,
  Loader2,
  Plus,
  Search,
  Wrench,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { MaintenanceItemImage } from '@/components/maintenance/maintenance-shared';
import { EquipmentListQrScannerDialog } from '@/components/warehouse/equipment-list-qr-scanner-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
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
import { Label } from '@/components/ui/label';
import {
  SearchableSelect,
  type SearchableSelectOption,
} from '@/components/ui/searchable-select';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { getErrorMessage } from '@/lib/format';
import {
  createMaintenanceOrder,
  listMaintenanceCandidates,
  listMaintenanceProviders,
  lookupMaintenanceItem,
} from '@/lib/resources';

function personOption(person: MaintenancePersonSummary): SearchableSelectOption {
  const document = person.isPj && person.cnpj
    ? `CNPJ ${person.cnpj}`
    : person.cpf
      ? `CPF ${person.cpf}`
      : person.cnpj
        ? `CNPJ ${person.cnpj}`
        : '';
  const profile = [person.isPf ? 'PF' : null, person.isPj ? 'PJ' : null]
    .filter(Boolean)
    .join('/');
  return {
    value: person.id,
    label: person.displayName,
    searchText: `${document} ${person.email ?? ''} ${profile}`,
    meta: person,
  };
}

export function CreateMaintenanceOrderDialog({
  open,
  onOpenChange,
  options,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  options: MaintenanceOptionsResponse | null;
  onCreated: (order: MaintenanceOrderDetail) => void;
}) {
  const [targetTypeFilter, setTargetTypeFilter] = useState<
    'ALL' | 'CASE' | 'ASSET' | 'MODEL_QUANTITY'
  >('ALL');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const [candidates, setCandidates] = useState<MaintenanceCandidate[]>([]);
  const [candidatesLoading, setCandidatesLoading] = useState(false);
  const [selectedTarget, setSelectedTarget] = useState<MaintenanceCandidate | null>(null);
  const [quantity, setQuantity] = useState('1');
  const [code, setCode] = useState('');
  const [codeLookupLoading, setCodeLookupLoading] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [maintenanceType, setMaintenanceType] = useState<MaintenanceType>('INTERNAL');
  const [provider, setProvider] = useState<MaintenancePersonSummary | null>(null);
  const [costCenterId, setCostCenterId] = useState('');
  const [technicianName, setTechnicianName] = useState('');
  const [sentToExternalAt, setSentToExternalAt] = useState('');
  const [expectedReturnDate, setExpectedReturnDate] = useState('');
  const [reportedNotes, setReportedNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resetForm = useCallback(() => {
    setTargetTypeFilter('ALL');
    setSearch('');
    setCandidates([]);
    setSelectedTarget(null);
    setQuantity('1');
    setCode('');
    setScannerOpen(false);
    setMaintenanceType('INTERNAL');
    setProvider(null);
    setCostCenterId('');
    setTechnicianName('');
    setSentToExternalAt('');
    setExpectedReturnDate('');
    setReportedNotes('');
    setSubmitting(false);
    setError(null);
  }, []);

  useEffect(() => {
    if (!open) return;
    resetForm();
  }, [open, resetForm]);

  useEffect(() => {
    if (!open || selectedTarget) return;
    let active = true;
    setCandidatesLoading(true);
    void listMaintenanceCandidates({
      search: debouncedSearch.trim() || undefined,
      targetType: targetTypeFilter,
      limit: 30,
    })
      .then((items) => {
        if (active) setCandidates(items);
      })
      .catch((caught) => {
        if (active) setError(getErrorMessage(caught));
      })
      .finally(() => {
        if (active) setCandidatesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, selectedTarget, debouncedSearch, targetTypeFilter]);

  const providerOption = useMemo(
    () => (provider ? personOption(provider) : null),
    [provider],
  );

  function selectTarget(item: MaintenanceCandidate) {
    setSelectedTarget(item);
    setQuantity('1');
    setError(null);
  }

  async function lookupCode(rawCode: string) {
    const trimmed = rawCode.trim();
    if (!trimmed) return;
    setCodeLookupLoading(true);
    setError(null);
    try {
      const item = await lookupMaintenanceItem(trimmed);
      selectTarget(item);
      setScannerOpen(false);
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setCodeLookupLoading(false);
    }
  }

  async function handleSubmit() {
    if (!selectedTarget) {
      setError('Selecione um equipamento, case ou equipamento por quantidade para abrir a O.S.');
      return;
    }
    let quantityValue: number | undefined;
    if (selectedTarget.targetType === 'MODEL_QUANTITY') {
      const available = selectedTarget.availableStockQuantity ?? 0;
      const parsed = Number(quantity.trim());
      if (
        !/^\d+$/.test(quantity.trim()) ||
        !Number.isInteger(parsed) ||
        parsed < 1 ||
        parsed > available
      ) {
        setError(
          `Informe a quantidade inteira entre 1 e ${available} unidade(s) disponível(is).`,
        );
        return;
      }
      quantityValue = parsed;
    }
    if (maintenanceType === 'EXTERNAL' && !provider) {
      setError('Selecione a pessoa PF ou PJ responsável pela assistência externa.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const order = await createMaintenanceOrder({
        targetType: selectedTarget.targetType,
        targetId: selectedTarget.id,
        quantity: quantityValue,
        maintenanceType,
        externalProviderPersonId:
          maintenanceType === 'EXTERNAL' ? provider?.id ?? null : null,
        costCenterUnitId: costCenterId || null,
        assignedTechnicianName:
          maintenanceType === 'INTERNAL' && technicianName.trim()
            ? technicianName.trim()
            : null,
        sentToExternalAt:
          maintenanceType === 'EXTERNAL' && sentToExternalAt
            ? sentToExternalAt
            : null,
        expectedReturnDate:
          maintenanceType === 'EXTERNAL' && expectedReturnDate
            ? expectedReturnDate
            : null,
        reportedNotes: reportedNotes.trim() || null,
        status: 'OPEN',
      });
      onCreated(order);
      onOpenChange(false);
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="h-[92dvh] max-w-3xl sm:h-auto sm:max-h-[90dvh]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Wrench className="size-4 text-amber-600" />
              Nova O.S. manual
            </DialogTitle>
            <DialogDescription>
              Localize o equipamento, case ou equipamento por quantidade por
              código, QR Code, nome ou pesquisa e registre a abertura da ordem
              de serviço.
            </DialogDescription>
          </DialogHeader>

          <DialogBody className="min-h-0 space-y-5 overflow-y-auto">
            {error ? (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                <span>{error}</span>
              </div>
            ) : null}

            {selectedTarget ? (
              <section className="space-y-3 rounded-2xl border border-amber-200/80 bg-amber-50/60 p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold tracking-wide text-amber-800 uppercase">
                    Item selecionado
                  </p>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setSelectedTarget(null);
                      setError(null);
                    }}
                  >
                    <X className="size-4" />
                    Trocar item
                  </Button>
                </div>
                <div className="flex min-w-0 items-start gap-3">
                  <MaintenanceItemImage
                    path={selectedTarget.photoPath}
                    alt={selectedTarget.name}
                    kind={selectedTarget.targetType}
                    className="size-16"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-zinc-950">
                      <span className="font-mono">{selectedTarget.code}</span>
                      <span className="truncate">{selectedTarget.name}</span>
                    </p>
                    <p className="mt-1 text-xs text-zinc-600">
                      {selectedTarget.targetType === 'CASE'
                        ? 'Case'
                        : selectedTarget.targetType === 'MODEL_QUANTITY'
                          ? 'Equipamento por quantidade'
                          : 'Equipamento'}
                      {selectedTarget.categoryName
                        ? ` · ${selectedTarget.categoryName}`
                        : ''}
                      {selectedTarget.unit
                        ? ` · ${selectedTarget.unit.name}`
                        : ''}
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <Badge variant="outline">
                        {selectedTarget.currentStatus}
                      </Badge>
                      {selectedTarget.targetType === 'MODEL_QUANTITY' ? (
                        <Badge
                          variant="secondary"
                          data-maintenance-target-available={
                            selectedTarget.availableStockQuantity ?? 0
                          }
                        >
                          Disponível: {selectedTarget.availableStockQuantity ?? 0}{' '}
                          un.
                        </Badge>
                      ) : null}
                    </div>
                  </div>
                </div>
              </section>
            ) : (
              <section className="space-y-3">
                <div className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
                  <div className="min-w-0 space-y-1.5">
                    <Label htmlFor="maintenance-lookup-code">Código seco ou QR Code</Label>
                    <Input
                      id="maintenance-lookup-code"
                      value={code}
                      onChange={(event) => setCode(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                          event.preventDefault();
                          void lookupCode(code);
                        }
                      }}
                      placeholder="Ex.: 1 ou 00001"
                    />
                  </div>
                  <div className="min-w-0 space-y-1.5">
                    <Label htmlFor="maintenance-lookup-type">Tipo de item</Label>
                    <Select
                      id="maintenance-lookup-type"
                      value={targetTypeFilter}
                      onChange={(event) =>
                        setTargetTypeFilter(
                          event.target.value as
                            | 'ALL'
                            | 'CASE'
                            | 'ASSET'
                            | 'MODEL_QUANTITY',
                        )
                      }
                    >
                      <option value="ALL">Equipamentos e Cases</option>
                      <option value="ASSET">Somente equipamentos</option>
                      <option value="CASE">Somente cases</option>
                      <option value="MODEL_QUANTITY">
                        Equipamentos por quantidade
                      </option>
                    </Select>
                  </div>
                  <div className="flex items-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => void lookupCode(code)}
                      disabled={codeLookupLoading || !code.trim()}
                    >
                      {codeLookupLoading ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Search className="size-4" />
                      )}
                      Buscar
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setScannerOpen(true)}
                      aria-label="Ler QR Code"
                    >
                      <Camera className="size-4" />
                      QR Code
                    </Button>
                  </div>
                </div>

                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
                  <Input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Pesquisar por nome ou código do equipamento ou case..."
                    className="pl-9"
                    aria-label="Pesquisar equipamentos e cases"
                  />
                </div>

                {candidatesLoading ? (
                  <div className="flex min-h-24 items-center justify-center gap-2 text-sm text-zinc-500">
                    <Loader2 className="size-4 animate-spin text-amber-600" />
                    Buscando itens...
                  </div>
                ) : candidates.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-zinc-200 p-4 text-sm text-muted-foreground">
                    Nenhum item disponível para abertura manual com esses filtros.
                  </p>
                ) : (
                  <div className="grid max-h-72 min-w-0 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                    {candidates.map((item) => (
                      <button
                        key={`${item.targetType}-${item.id}`}
                        type="button"
                        onClick={() => selectTarget(item)}
                        data-maintenance-candidate={item.code}
                        className="flex min-w-0 items-start gap-2.5 rounded-2xl border border-zinc-200/80 bg-white p-3 text-left transition hover:border-amber-300 hover:bg-amber-50/40"
                      >
                        <MaintenanceItemImage
                          path={item.photoPath}
                          alt={item.name}
                          kind={item.targetType}
                          className="size-10"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-zinc-950">
                            <span className="font-mono">{item.code}</span> ·{' '}
                            {item.name}
                          </span>
                          <span className="mt-0.5 block truncate text-xs text-zinc-500">
                            {item.targetType === 'CASE'
                              ? 'Case'
                              : item.targetType === 'MODEL_QUANTITY'
                                ? 'Equipamento por quantidade'
                                : 'Equipamento'}
                            {item.unit ? ` · ${item.unit.name}` : ''}
                          </span>
                          <span className="mt-1 block text-[11px] text-zinc-500">
                            {item.categoryName ?? 'Sem categoria'} ·{' '}
                            {item.targetType === 'MODEL_QUANTITY'
                              ? `${item.availableStockQuantity ?? 0} un. disponíveis`
                              : item.currentStatus}
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </section>
            )}

            {selectedTarget?.targetType === 'MODEL_QUANTITY' ? (
              <section
                data-maintenance-quantity-panel="true"
                className="space-y-1.5 rounded-2xl border border-amber-200/80 bg-amber-50/60 p-3"
              >
                <Label htmlFor="maintenance-quantity">
                  Quantidade para manutenção *
                </Label>
                <Input
                  id="maintenance-quantity"
                  type="number"
                  min={1}
                  max={selectedTarget.availableStockQuantity ?? 0}
                  step={1}
                  inputMode="numeric"
                  value={quantity}
                  onChange={(event) => {
                    setQuantity(event.target.value);
                    setError(null);
                  }}
                  data-maintenance-quantity-input="true"
                  data-maintenance-quantity-max={
                    selectedTarget.availableStockQuantity ?? 0
                  }
                  className="max-w-36 bg-white"
                />
                <p className="text-[11px] leading-4 text-amber-900/80">
                  Mínimo 1 e máximo{' '}
                  {selectedTarget.availableStockQuantity ?? 0} unidade(s)
                  disponível(is) no Armazém.
                </p>
              </section>
            ) : null}

            <section className="grid min-w-0 gap-4 border-t border-border/70 pt-4 sm:grid-cols-2">
              <div className="min-w-0 space-y-1.5 sm:col-span-2">
                <Label htmlFor="maintenance-type">Tipo de atendimento</Label>
                <Select
                  id="maintenance-type"
                  value={maintenanceType}
                  onChange={(event) =>
                    setMaintenanceType(event.target.value as MaintenanceType)
                  }
                >
                  <option value="INTERNAL">Manutenção interna</option>
                  <option value="EXTERNAL">Assistência externa</option>
                </Select>
              </div>

              {maintenanceType === 'EXTERNAL' ? (
                <>
                  <div className="min-w-0 space-y-1.5 sm:col-span-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Label htmlFor="maintenance-provider">
                        Assistência externa (Pessoa PF ou PJ){' '}
                        <span className="text-destructive">*</span>
                      </Label>
                      <Link
                        to="/pessoas"
                        className="text-xs font-medium text-amber-700 underline"
                      >
                        Cadastrar em Pessoas
                      </Link>
                    </div>
                    <SearchableSelect
                      id="maintenance-provider"
                      value={provider?.id ?? null}
                      selectedOption={providerOption}
                      onChange={(_value, option) => {
                        const selected =
                          (option?.meta as MaintenancePersonSummary | undefined) ?? null;
                        setProvider(selected);
                      }}
                      placeholder="Buscar pessoa por nome, CPF ou CNPJ..."
                      searchPlaceholder="Digite nome, CPF, CNPJ ou e-mail..."
                      loadOptions={async (query) => {
                        const people = await listMaintenanceProviders({
                          q: query || undefined,
                          limit: 30,
                        });
                        return {
                          options: people.map(personOption),
                          hasMore: people.length >= 30,
                        };
                      }}
                      renderOption={(option) => {
                        const person = option.meta as MaintenancePersonSummary;
                        return (
                          <span className="flex min-w-0 items-center justify-between gap-2">
                            <span className="min-w-0 truncate">
                              {person.displayName}
                            </span>
                            <Badge variant="outline" className="shrink-0">
                              {person.isPf ? 'PF' : ''}
                              {person.isPf && person.isPj ? '/' : ''}
                              {person.isPj ? 'PJ' : ''}
                            </Badge>
                          </span>
                        );
                      }}
                      emptyMessage="Nenhuma pessoa encontrada. Cadastre a assistência em Pessoas."
                      aria-label="Selecionar assistência externa"
                    />
                    <p className="text-xs text-muted-foreground">
                      A assistência externa precisa estar cadastrada em Pessoas
                      como pessoa física (PF) ou pessoa jurídica (PJ).
                    </p>
                  </div>
                  <div className="min-w-0 space-y-1.5">
                    <Label htmlFor="maintenance-sent-date">Data de envio</Label>
                    <DatePicker
                      id="maintenance-sent-date"
                      value={sentToExternalAt}
                      onChange={setSentToExternalAt}
                      placeholder="Selecione a data"
                      allowClear
                    />
                  </div>
                  <div className="min-w-0 space-y-1.5">
                    <Label htmlFor="maintenance-expected-date">
                      Previsão de retorno
                    </Label>
                    <DatePicker
                      id="maintenance-expected-date"
                      value={expectedReturnDate}
                      onChange={setExpectedReturnDate}
                      placeholder="Selecione a data"
                      allowClear
                    />
                  </div>
                </>
              ) : (
                <div className="min-w-0 space-y-1.5 sm:col-span-2">
                  <Label htmlFor="maintenance-technician">
                    Responsável técnico (opcional)
                  </Label>
                  <Input
                    id="maintenance-technician"
                    value={technicianName}
                    onChange={(event) => setTechnicianName(event.target.value)}
                    maxLength={160}
                    placeholder="Nome do técnico responsável"
                  />
                </div>
              )}

              <div className="min-w-0 space-y-1.5 sm:col-span-2">
                <Label htmlFor="maintenance-cost-center">
                  Central de Custos (opcional)
                </Label>
                <Select
                  id="maintenance-cost-center"
                  value={costCenterId}
                  onChange={(event) => setCostCenterId(event.target.value)}
                >
                  <option value="">Nenhuma central de custos definida</option>
                  {(options?.costCenters ?? []).map((unit) => (
                    <option key={unit.id} value={unit.id}>
                      {unit.name}
                      {unit.costCenterCode ? ` — ${unit.costCenterCode}` : ''}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="min-w-0 space-y-1.5 sm:col-span-2">
                <Label htmlFor="maintenance-reported-notes">
                  Descrição do defeito / observação
                </Label>
                <Textarea
                  id="maintenance-reported-notes"
                  rows={3}
                  value={reportedNotes}
                  onChange={(event) => setReportedNotes(event.target.value)}
                  maxLength={2000}
                  placeholder="Descreva o problema relatado ou observação da abertura..."
                />
              </div>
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
            <Button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={submitting || !selectedTarget || codeLookupLoading}
            >
              {submitting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Plus className="size-4" />
              )}
              {submitting ? 'Abrindo O.S....' : 'Abrir O.S.'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <EquipmentListQrScannerDialog
        open={scannerOpen}
        onOpenChange={setScannerOpen}
        onDecoded={(decoded) => {
          setCode(decoded);
          setScannerOpen(false);
          void lookupCode(decoded);
        }}
      />
    </>
  );
}
