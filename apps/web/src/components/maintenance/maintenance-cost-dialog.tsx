import { useEffect, useMemo, useState } from 'react';
import type {
  MaintenanceCostCategory,
  MaintenanceOrderCost,
  MaintenanceOrderDetail,
  MaintenanceOptionsResponse,
  MaintenancePersonSummary,
} from '@portalone/shared';
import { Loader2, Save } from 'lucide-react';
import { PersonProfileBadges } from '@/components/maintenance/maintenance-shared';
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
import { getErrorMessage } from '@/lib/format';
import {
  addMaintenanceCost,
  listMaintenanceProviders,
  updateMaintenanceCost,
} from '@/lib/resources';

const CATEGORY_OPTIONS: Array<{ value: MaintenanceCostCategory; label: string }> = [
  { value: 'PECA', label: 'Peça' },
  { value: 'MAO_DE_OBRA', label: 'Mão de obra' },
  { value: 'FRETE', label: 'Frete' },
  { value: 'DIAGNOSTICO', label: 'Diagnóstico' },
  { value: 'OUTRO', label: 'Outro' },
];

function todayDateInput(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2).replace('.', ',');
}

function parseAmountToCents(raw: string): number | null {
  const cleaned = raw.replace(/[^\d.,-]/g, '').trim();
  if (!cleaned) return null;
  const normalized = cleaned.includes(',')
    ? cleaned.replace(/\./g, '').replace(',', '.')
    : cleaned;
  const value = Number(normalized);
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.round(value * 100);
}

function personOption(person: MaintenancePersonSummary): SearchableSelectOption {
  const document = person.cnpj
    ? `CNPJ ${person.cnpj}`
    : person.cpf
      ? `CPF ${person.cpf}`
      : '';
  return {
    value: person.id,
    label: person.displayName,
    searchText: `${document} ${person.email ?? ''}`,
    meta: person,
  };
}

export function MaintenanceCostDialog({
  open,
  onOpenChange,
  order,
  cost,
  options,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: MaintenanceOrderDetail;
  cost: MaintenanceOrderCost | null;
  options: MaintenanceOptionsResponse | null;
  onSaved: (order: MaintenanceOrderDetail) => void;
}) {
  const [category, setCategory] = useState<MaintenanceCostCategory>('PECA');
  const [description, setDescription] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [costDate, setCostDate] = useState('');
  const [supplier, setSupplier] = useState<MaintenancePersonSummary | null>(null);
  const [costCenterUnitId, setCostCenterUnitId] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setCategory(cost?.category ?? 'PECA');
    setDescription(cost?.description ?? '');
    setAmountInput(cost ? centsToInput(cost.amountCents) : '');
    setCostDate(cost?.costDate ?? todayDateInput());
    setSupplier(
      cost?.supplier ??
        (order.externalProvider && !cost ? order.externalProvider : null),
    );
    setCostCenterUnitId(
      cost?.costCenter?.id ?? order.costCenter?.id ?? '',
    );
    setInvoiceNumber(cost?.invoiceNumber ?? '');
    setNotes(cost?.notes ?? '');
    setSubmitting(false);
    setError(null);
  }, [open, cost, order.externalProvider, order.costCenter]);

  const supplierOption = useMemo(
    () => (supplier ? personOption(supplier) : null),
    [supplier],
  );

  async function handleSubmit() {
    const amountCents = parseAmountToCents(amountInput);
    if (description.trim().length < 2) {
      setError('Informe a descrição do custo.');
      return;
    }
    if (!amountCents) {
      setError('Informe um valor maior que zero.');
      return;
    }
    if (!costDate) {
      setError('Informe a data do custo.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const payload = {
        category,
        description: description.trim(),
        amountCents,
        costDate,
        supplierPersonId: supplier?.id ?? null,
        costCenterUnitId: costCenterUnitId || null,
        invoiceNumber: invoiceNumber.trim() || null,
        notes: notes.trim() || null,
      };
      const updated = cost
        ? await updateMaintenanceCost(order.id, cost.id, payload)
        : await addMaintenanceCost(order.id, payload);
      onSaved(updated);
      onOpenChange(false);
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="h-[92dvh] max-w-2xl sm:h-auto sm:max-h-[90dvh]">
        <DialogHeader>
          <DialogTitle>
            {cost ? 'Editar custo da O.S.' : 'Adicionar custo à O.S.'}
          </DialogTitle>
          <DialogDescription>
            {order.orderCode} · {order.itemCode} {order.itemName}. O total da
            O.S. é recalculado automaticamente.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="min-h-0 space-y-4 overflow-y-auto">
          {error ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
              {error}
            </div>
          ) : null}

          <div className="grid min-w-0 gap-3 sm:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="cost-category">Categoria</Label>
              <Select
                id="cost-category"
                value={category}
                onChange={(event) =>
                  setCategory(event.target.value as MaintenanceCostCategory)
                }
              >
                {CATEGORY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="cost-date">Data do custo</Label>
              <DatePicker
                id="cost-date"
                value={costDate}
                onChange={setCostDate}
                placeholder="Selecione a data"
              />
            </div>
            <div className="min-w-0 space-y-1.5 sm:col-span-2">
              <Label htmlFor="cost-description">Descrição *</Label>
              <Input
                id="cost-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                maxLength={500}
                placeholder="Ex.: Troca de fonte de alimentação"
              />
            </div>
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="cost-amount">Valor (R$) *</Label>
              <Input
                id="cost-amount"
                value={amountInput}
                onChange={(event) => setAmountInput(event.target.value)}
                inputMode="decimal"
                placeholder="0,00"
              />
            </div>
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="cost-invoice">Número da nota / recibo</Label>
              <Input
                id="cost-invoice"
                value={invoiceNumber}
                onChange={(event) => setInvoiceNumber(event.target.value)}
                maxLength={120}
                placeholder="Ex.: NF 12345"
              />
            </div>
            <div className="min-w-0 space-y-1.5 sm:col-span-2">
              <Label htmlFor="cost-supplier">Fornecedor / prestador (opcional)</Label>
              <SearchableSelect
                id="cost-supplier"
                value={supplier?.id ?? null}
                selectedOption={supplierOption}
                onChange={(_value, option) => {
                  setSupplier(
                    (option?.meta as MaintenancePersonSummary | undefined) ?? null,
                  );
                }}
                allowClear
                clearAriaLabel="Limpar fornecedor"
                placeholder="Buscar pessoa PF ou PJ..."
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
                      <span className="min-w-0 truncate">{person.displayName}</span>
                      <Badge variant="outline" className="shrink-0">
                        {person.isPf ? 'PF' : ''}
                        {person.isPf && person.isPj ? '/' : ''}
                        {person.isPj ? 'PJ' : ''}
                      </Badge>
                    </span>
                  );
                }}
                emptyMessage="Nenhuma pessoa encontrada."
                aria-label="Selecionar fornecedor do custo"
              />
              {supplier ? (
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <PersonProfileBadges person={supplier} />
                  {supplier.cpf ? `CPF ${supplier.cpf}` : null}
                  {supplier.cnpj ? `CNPJ ${supplier.cnpj}` : null}
                </p>
              ) : null}
            </div>
            <div className="min-w-0 space-y-1.5 sm:col-span-2">
              <Label htmlFor="cost-center">Central de custos (opcional)</Label>
              <Select
                id="cost-center"
                value={costCenterUnitId}
                onChange={(event) => setCostCenterUnitId(event.target.value)}
              >
                <option value="">Nenhuma central de custos</option>
                {(options?.costCenters ?? []).map((unit) => (
                  <option key={unit.id} value={unit.id}>
                    {unit.name}
                    {unit.costCenterCode ? ` — ${unit.costCenterCode}` : ''}
                  </option>
                ))}
              </Select>
            </div>
            <div className="min-w-0 space-y-1.5 sm:col-span-2">
              <Label htmlFor="cost-notes">Observações</Label>
              <Textarea
                id="cost-notes"
                rows={2}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                maxLength={2000}
                placeholder="Detalhes do serviço, condições de pagamento..."
              />
            </div>
          </div>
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
          <Button type="button" onClick={() => void handleSubmit()} disabled={submitting}>
            {submitting ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Save className="size-4" />
            )}
            {submitting ? 'Salvando...' : cost ? 'Salvar custo' : 'Adicionar custo'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
