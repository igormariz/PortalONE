import { useEffect, useState, type FormEvent } from 'react';
import type {
  WarehouseAssetDetail,
  WarehouseLocation,
  WarehouseStatus,
} from '@portalone/shared';
import { History, Loader2, Save, ShieldAlert } from 'lucide-react';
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
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { useFormValidation } from '@/hooks/use-form-validation';
import { collectFormIssues } from '@/lib/form-validation';
import { formatDateTime, getErrorMessage } from '@/lib/format';
import {
  changeWarehouseAssetStatus,
  createWarehouseAssetsBatch,
  getWarehouseAsset,
  listWarehouseItemModels,
  updateWarehouseAsset,
} from '@/lib/resources';
import {
  STATUS_LABELS,
  WarehouseModelImage,
  WarehouseStatusBadge,
} from './warehouse-common';
import { WarehouseQrCode } from './warehouse-qr-code';
import {
  itemModelOption,
  renderItemModelOption,
  renderWarehouseLocationOption,
  warehouseLocationOption,
} from './warehouse-search-options';

export function WarehouseAssetCreateDialog({
  open,
  onOpenChange,
  warehouses,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  warehouses: WarehouseLocation[];
  onSaved: (message: string) => void;
}) {
  const validation = useFormValidation();
  const [itemModelId, setItemModelId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [serialNumber, setSerialNumber] = useState('');
  const [locationLabel, setLocationLabel] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setItemModelId('');
    setWarehouseId('');
    setQuantity('1');
    setSerialNumber('');
    setLocationLabel('');
    setNotes('');
    setAttempted(false);
    setError(null);
  }, [open]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const issues = collectFormIssues(form, {
      fieldLabels: {
        'warehouse-asset-model-select': 'Modelo de item',
        'warehouse-asset-quantity': 'Quantidade',
      },
    });
    if (!itemModelId) {
      issues.push({
        fieldId: 'warehouse-asset-model-select',
        message: 'Selecione o modelo de item.',
      });
    }
    const numericQuantity = Number(quantity);
    if (!Number.isInteger(numericQuantity) || numericQuantity < 1 || numericQuantity > 200) {
      issues.push({
        fieldId: 'warehouse-asset-quantity',
        message: 'Informe uma quantidade inteira entre 1 e 200.',
      });
    }
    setAttempted(true);
    if (validation.showIssues(issues, { form, title: 'Revise o novo patrimônio' })) return;

    setSubmitting(true);
    setError(null);
    try {
      const assets = await createWarehouseAssetsBatch({
        itemModelId,
        quantity: numericQuantity,
        warehouseId: warehouseId || null,
        serialNumbers:
          numericQuantity === 1 && serialNumber.trim() ? [serialNumber.trim()] : undefined,
        locationLabel: locationLabel.trim() || null,
        notes: notes.trim() || null,
      });
      onSaved(
        assets.length === 1
          ? `Patrimônio ${assets[0]?.assetCode ?? ''} criado.`
          : `${assets.length} patrimônios criados em lote.`,
      );
      onOpenChange(false);
    } catch (caught) {
      const shown = validation.showApiValidationError(caught, {
        form,
        title: 'Não foi possível criar o patrimônio',
      });
      if (!shown) setError(getErrorMessage(caught));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={handleSubmit} noValidate className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle>Novo patrimônio / lote</DialogTitle>
            <DialogDescription>
              Os códigos são gerados automaticamente pelo prefixo da categoria.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            {error ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {error}
              </div>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="warehouse-asset-model-select">Modelo de item *</Label>
              <SearchableSelect
                id="warehouse-asset-model-select"
                value={itemModelId || null}
                onChange={(value) => setItemModelId(value ?? '')}
                placeholder="Buscar modelo por nome, marca ou código..."
                searchPlaceholder="Digite nome, marca, código ou categoria..."
                loadOptions={async (query) => {
                  const models = await listWarehouseItemModels({
                    q: query || undefined,
                    isActive: 'true',
                    trackByAsset: true,
                    limit: 30,
                  });
                  return {
                    options: models.map(itemModelOption),
                    hasMore: models.length >= 30,
                  };
                }}
                renderOption={renderItemModelOption}
                aria-label="Modelo de item"
                invalid={attempted && !itemModelId}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="warehouse-asset-warehouse-select">Armazém</Label>
              <SearchableSelect
                id="warehouse-asset-warehouse-select"
                value={warehouseId || null}
                onChange={(value) => setWarehouseId(value ?? '')}
                options={warehouses
                  .filter((warehouse) => warehouse.isActive)
                  .map(warehouseLocationOption)}
                renderOption={renderWarehouseLocationOption}
                placeholder="Sem armazém definido"
                searchPlaceholder="Buscar armazém por nome ou cidade..."
                allowClear
                clearAriaLabel="Limpar armazém selecionado"
                emptyMessage="Nenhum armazém ativo cadastrado."
                aria-label="Armazém do patrimônio"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="warehouse-asset-quantity">Quantidade *</Label>
              <Input
                id="warehouse-asset-quantity"
                type="number"
                min="1"
                max="200"
                step="1"
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
                required
              />
              <p className="text-[11px] text-muted-foreground">
                Até 200 unidades do mesmo modelo em uma única operação.
              </p>
            </div>
            {Number(quantity) === 1 ? (
              <div className="space-y-1.5">
                <Label htmlFor="warehouse-asset-serial">Número de série</Label>
                <Input
                  id="warehouse-asset-serial"
                  value={serialNumber}
                  onChange={(event) => setSerialNumber(event.target.value)}
                  maxLength={200}
                />
              </div>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="warehouse-asset-location">Localização</Label>
              <Input
                id="warehouse-asset-location"
                value={locationLabel}
                onChange={(event) => setLocationLabel(event.target.value)}
                placeholder="Ex.: Prateleira A3 / Galpão 1"
                maxLength={200}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="warehouse-asset-notes">Observações</Label>
              <Textarea
                id="warehouse-asset-notes"
                rows={3}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                maxLength={3000}
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
              {submitting ? 'Criando...' : 'Criar patrimônio'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function WarehouseAssetDetailDialog({
  assetId,
  open,
  onOpenChange,
  warehouses,
  canManage,
  onSaved,
}: {
  assetId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  warehouses: WarehouseLocation[];
  canManage: boolean;
  onSaved: (message: string) => void;
}) {
  const validation = useFormValidation();
  const [asset, setAsset] = useState<WarehouseAssetDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warehouseId, setWarehouseId] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [locationLabel, setLocationLabel] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [nextStatus, setNextStatus] = useState<WarehouseStatus>('DISPONIVEL');
  const [reason, setReason] = useState('');
  const [statusBusy, setStatusBusy] = useState(false);

  async function load() {
    if (!assetId) return;
    setLoading(true);
    setError(null);
    try {
      const detail = await getWarehouseAsset(assetId);
      setAsset(detail);
      setWarehouseId(detail.warehouseId ?? '');
      setSerialNumber(detail.serialNumber ?? '');
      setLocationLabel(detail.locationLabel ?? '');
      setNotes(detail.notes ?? '');
      setNextStatus(detail.status);
      setReason('');
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (open && assetId) void load();
    if (!open) setAsset(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, assetId]);

  const terminal = asset?.status === 'BAIXADO';

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!asset || !canManage || terminal) return;
    const form = event.currentTarget;
    const issues = collectFormIssues(form);
    if (validation.showIssues(issues, { form, title: 'Revise os dados do patrimônio' })) return;

    setSaving(true);
    setError(null);
    try {
      const updated = await updateWarehouseAsset(asset.id, {
        warehouseId: warehouseId || null,
        serialNumber: serialNumber.trim() || null,
        locationLabel: locationLabel.trim() || null,
        notes: notes.trim() || null,
      });
      setAsset(updated);
      onSaved('Patrimônio atualizado.');
    } catch (caught) {
      const shown = validation.showApiValidationError(caught, {
        form,
        title: 'Não foi possível salvar o patrimônio',
      });
      if (!shown) setError(getErrorMessage(caught));
    } finally {
      setSaving(false);
    }
  }

  async function handleStatus() {
    if (!asset || !canManage) return;
    if (
      (nextStatus === 'MANUTENCAO' ||
        nextStatus === 'AVARIADO' ||
        nextStatus === 'BAIXADO') &&
      !reason.trim()
    ) {
      validation.showIssues(
        [{ fieldId: 'warehouse-asset-reason', message: 'Informe o motivo da alteração de status.' }],
        { title: 'Motivo obrigatório' },
      );
      return;
    }

    setStatusBusy(true);
    setError(null);
    try {
      const updated = await changeWarehouseAssetStatus(asset.id, {
        status: nextStatus,
        reason: reason.trim() || null,
      });
      setAsset(updated);
      setReason('');
      onSaved(`Status alterado para ${STATUS_LABELS[nextStatus]}.`);
    } catch (caught) {
      const shown = validation.showApiValidationError(caught, {
        title: 'Não foi possível alterar o status',
      });
      if (!shown) setError(getErrorMessage(caught));
    } finally {
      setStatusBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2">
            {asset?.assetCode ?? 'Patrimônio'}
            {asset ? <WarehouseStatusBadge status={asset.status} /> : null}
          </DialogTitle>
          <DialogDescription>
            {asset
              ? `${asset.itemModelName} · ${asset.categoryName} · ${asset.caseCode ? `Case ${asset.caseCode}` : 'Avulso'}`
              : 'Carregando patrimônio...'}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          {loading ? (
            <div className="flex min-h-40 items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Carregando...
            </div>
          ) : error && !asset ? (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {error}
            </div>
          ) : asset ? (
            <>
              {error ? (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </div>
              ) : null}
              <div className="flex items-start gap-3 rounded-xl border border-border/70 p-3">
                <WarehouseModelImage
                  path={asset.thumbPath}
                  alt={asset.itemModelName}
                  className="size-16"
                />
                <div className="min-w-0 space-y-1 text-xs text-muted-foreground">
                  <p><strong className="text-foreground">Modelo:</strong> {asset.itemModelName}</p>
                  <p><strong className="text-foreground">Categoria:</strong> {asset.categoryName}</p>
                  <p><strong className="text-foreground">Case:</strong> {asset.caseCode ?? 'Avulso'}</p>
                  <p><strong className="text-foreground">Armazém:</strong> {asset.warehouse?.name ?? 'Sem armazém'}</p>
                  {asset.warehouse ? (
                    <p>
                      {asset.warehouse.addressSummary}
                      {asset.warehouse.contacts.length > 0
                        ? ` · Contatos: ${asset.warehouse.contacts.map((contact) => contact.name).join(', ')}`
                        : ''}
                    </p>
                  ) : null}
                  <p><strong className="text-foreground">Criado em:</strong> {formatDateTime(asset.createdAt)}</p>
                </div>
              </div>

              <WarehouseQrCode code={asset.assetCode} modelName={asset.itemModelName} />

              <form onSubmit={handleSave} noValidate className="space-y-3 rounded-xl border border-border/70 p-3">
                <p className="text-sm font-semibold">Dados cadastrais</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="warehouse-asset-warehouse-edit">Armazém</Label>
                    <SearchableSelect
                      id="warehouse-asset-warehouse-edit"
                      value={warehouseId || null}
                      onChange={(value) => setWarehouseId(value ?? '')}
                      options={[
                        ...warehouses
                          .filter(
                            (warehouse) =>
                              warehouse.isActive || warehouse.id === asset.warehouseId,
                          )
                          .map((warehouse) => {
                            const option = warehouseLocationOption(warehouse);
                            return warehouse.isActive
                              ? option
                              : {
                                  ...option,
                                  label: `${warehouse.name} (arquivado)`,
                                };
                          }),
                      ]}
                      renderOption={renderWarehouseLocationOption}
                      placeholder="Sem armazém definido"
                      searchPlaceholder="Buscar armazém por nome ou cidade..."
                      allowClear
                      clearAriaLabel="Limpar armazém selecionado"
                      emptyMessage="Nenhum armazém ativo cadastrado."
                      aria-label="Armazém do patrimônio"
                      disabled={!canManage || terminal}
                    />
                    <p className="text-[11px] text-muted-foreground">
                      A localização interna continua sendo prateleira, corredor ou
                      setor dentro do armazém.
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="warehouse-asset-serial-edit">Número de série</Label>
                    <Input
                      id="warehouse-asset-serial-edit"
                      value={serialNumber}
                      onChange={(event) => setSerialNumber(event.target.value)}
                      disabled={!canManage || terminal}
                      maxLength={200}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="warehouse-asset-location-edit">Localização</Label>
                    <Input
                      id="warehouse-asset-location-edit"
                      value={locationLabel}
                      onChange={(event) => setLocationLabel(event.target.value)}
                      disabled={!canManage || terminal}
                      maxLength={200}
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="warehouse-asset-notes-edit">Observações</Label>
                    <Textarea
                      id="warehouse-asset-notes-edit"
                      rows={3}
                      value={notes}
                      onChange={(event) => setNotes(event.target.value)}
                      disabled={!canManage || terminal}
                      maxLength={3000}
                    />
                  </div>
                </div>
                {canManage && !terminal ? (
                  <div className="flex justify-end">
                    <Button type="submit" size="sm" disabled={saving}>
                      {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                      Salvar dados
                    </Button>
                  </div>
                ) : null}
              </form>

              <section className="space-y-3 rounded-xl border border-border/70 p-3">
                <p className="flex items-center gap-2 text-sm font-semibold">
                  <ShieldAlert className="size-4" />
                  Alterar status
                </p>
                {terminal ? (
                  <p className="text-xs text-muted-foreground">
                    Patrimônio baixado. O histórico permanece disponível para consulta.
                  </p>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-[180px_1fr_auto] sm:items-end">
                    <div className="space-y-1.5">
                      <Label htmlFor="warehouse-asset-status">Novo status</Label>
                      <Select
                        id="warehouse-asset-status"
                        value={nextStatus}
                        onChange={(event) => setNextStatus(event.target.value as WarehouseStatus)}
                        disabled={!canManage || statusBusy}
                      >
                        {Object.entries(STATUS_LABELS).map(([value, label]) => (
                          <option key={value} value={value} disabled={value === asset.status}>
                            {label}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="warehouse-asset-reason">
                        Motivo {nextStatus !== 'DISPONIVEL' ? '*' : ''}
                      </Label>
                      <Input
                        id="warehouse-asset-reason"
                        value={reason}
                        onChange={(event) => setReason(event.target.value)}
                        disabled={!canManage || statusBusy}
                        maxLength={2000}
                      />
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => void handleStatus()}
                      disabled={!canManage || statusBusy || nextStatus === asset.status}
                    >
                      {statusBusy ? <Loader2 className="size-4 animate-spin" /> : null}
                      Aplicar status
                    </Button>
                  </div>
                )}
              </section>

              <section className="space-y-2 rounded-xl border border-border/70 p-3">
                <p className="flex items-center gap-2 text-sm font-semibold">
                  <History className="size-4" />
                  Histórico imutável
                </p>
                {asset.history.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Nenhum histórico registrado.</p>
                ) : (
                  <div className="space-y-2">
                    {asset.history.map((entry) => (
                      <div key={entry.id} className="rounded-lg border border-border/60 p-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline">#{entry.seq}</Badge>
                          <span className="font-medium">{entry.action}</span>
                          {entry.relatedEventCode ? (
                            <Badge variant="muted">{entry.relatedEventCode}</Badge>
                          ) : null}
                          {entry.fromStatus || entry.toStatus ? (
                            <span className="text-muted-foreground">
                              {entry.fromStatus ?? '—'} → {entry.toStatus ?? '—'}
                            </span>
                          ) : null}
                          <span className="ml-auto text-muted-foreground">
                            {formatDateTime(entry.createdAt)}
                          </span>
                        </div>
                        {entry.notes ? <p className="mt-1 text-muted-foreground">{entry.notes}</p> : null}
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          {entry.actor?.name ?? 'Sistema'}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
