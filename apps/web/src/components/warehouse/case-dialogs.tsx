import { useEffect, useState, type FormEvent } from 'react';
import type {
  WarehouseCaseDetail,
  WarehouseCaseModel,
  WarehouseLocation,
  WarehouseStatus,
} from '@portalone/shared';
import { History, Link2, Loader2, Save, ShieldAlert, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
  changeWarehouseCaseStatus,
  createWarehouseCasesBatch,
  getWarehouseCase,
  linkWarehouseCaseAssets,
  listWarehouseCaseAvailableAssets,
  listWarehouseCaseModels,
  unlinkWarehouseCaseAsset,
  updateWarehouseCase,
} from '@/lib/resources';
import {
  STATUS_LABELS,
  WarehouseIntegrityBadge,
  WarehouseModelImage,
  WarehouseStatusBadge,
  caseItemSummary,
} from './warehouse-common';
import { WarehouseQrCode } from './warehouse-qr-code';
import {
  assetOption,
  caseModelOption,
  renderAssetOption,
  renderCaseModelOption,
  renderWarehouseLocationOption,
  warehouseLocationOption,
} from './warehouse-search-options';

export function WarehouseCaseCreateDialog({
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
  const [caseModelId, setCaseModelId] = useState('');
  const [selectedCaseModel, setSelectedCaseModel] = useState<WarehouseCaseModel | null>(null);
  const [warehouseId, setWarehouseId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [serialNumber, setSerialNumber] = useState('');
  const [locationLabel, setLocationLabel] = useState('');
  const [notes, setNotes] = useState('');
  const [autoCreateAssets, setAutoCreateAssets] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setCaseModelId('');
    setSelectedCaseModel(null);
    setWarehouseId('');
    setQuantity('1');
    setSerialNumber('');
    setLocationLabel('');
    setNotes('');
    setAutoCreateAssets(false);
    setAttempted(false);
    setError(null);
  }, [open]);

  const selectedModel = selectedCaseModel;
  const expectedCount =
    selectedModel?.items.reduce((sum, item) => sum + item.expectedQuantity, 0) ?? 0;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const issues = collectFormIssues(form, {
      fieldLabels: {
        'warehouse-case-model-select': 'Modelo de case',
        'warehouse-case-quantity': 'Quantidade',
      },
    });
    if (!caseModelId) {
      issues.push({
        fieldId: 'warehouse-case-model-select',
        message: 'Selecione o modelo de case.',
      });
    }
    const numericQuantity = Number(quantity);
    if (!Number.isInteger(numericQuantity) || numericQuantity < 1 || numericQuantity > 50) {
      issues.push({
        fieldId: 'warehouse-case-quantity',
        message: 'Informe uma quantidade inteira entre 1 e 50.',
      });
    }
    setAttempted(true);
    if (validation.showIssues(issues, { form, title: 'Revise o novo case' })) return;

    setSubmitting(true);
    setError(null);
    try {
      const created = await createWarehouseCasesBatch({
        caseModelId,
        quantity: numericQuantity,
        warehouseId: warehouseId || null,
        serialNumbers:
          numericQuantity === 1 && serialNumber.trim() ? [serialNumber.trim()] : undefined,
        locationLabel: locationLabel.trim() || null,
        notes: notes.trim() || null,
        autoCreateAssets,
      });
      onSaved(
        created.length === 1
          ? `Case ${created[0]?.caseCode ?? ''} criado.`
          : `${created.length} cases criados em lote.`,
      );
      onOpenChange(false);
    } catch (caught) {
      const shown = validation.showApiValidationError(caught, {
        form,
        title: 'Não foi possível criar o case',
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
            <DialogTitle>Novo case / lote</DialogTitle>
            <DialogDescription>
              Cases físicos recebem código próprio e podem já nascer com os patrimônios da composição.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            {error ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {error}
              </div>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="warehouse-case-model-select">Modelo de case *</Label>
              <SearchableSelect
                id="warehouse-case-model-select"
                value={caseModelId || null}
                onChange={(value, option) => {
                  setCaseModelId(value ?? '');
                  setSelectedCaseModel(
                    option
                      ? ((option.meta as WarehouseCaseModel | undefined) ?? null)
                      : null,
                  );
                }}
                placeholder="Buscar modelo de case por nome ou categoria..."
                searchPlaceholder="Digite nome ou categoria do case..."
                loadOptions={async (query) => {
                  const models = await listWarehouseCaseModels({
                    q: query || undefined,
                    isActive: 'true',
                    limit: 30,
                  });
                  return {
                    options: models.map(caseModelOption),
                    hasMore: models.length >= 30,
                  };
                }}
                renderOption={renderCaseModelOption}
                aria-label="Modelo de case"
                invalid={attempted && !caseModelId}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="warehouse-case-warehouse-select">Armazém</Label>
              <SearchableSelect
                id="warehouse-case-warehouse-select"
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
                aria-label="Armazém do case"
              />
              <p className="text-[11px] text-muted-foreground">
                Os patrimônios gerados automaticamente herdam este armazém.
              </p>
            </div>
            {selectedModel ? (
              <div className="rounded-xl border border-border/70 bg-muted/10 p-3 text-xs text-muted-foreground">
                <p className="font-medium text-foreground">Composição esperada</p>
                {selectedModel.items.length === 0 ? (
                  <p className="mt-1">Sem composição: o case nascerá incompleto.</p>
                ) : (
                  <p className="mt-1">
                    {selectedModel.items
                      .map((item) => `${item.expectedQuantity}× ${item.itemModelName}`)
                      .join(' · ')}
                  </p>
                )}
              </div>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="warehouse-case-quantity">Quantidade *</Label>
              <Input
                id="warehouse-case-quantity"
                type="number"
                min="1"
                max="50"
                step="1"
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
                required
              />
              <p className="text-[11px] text-muted-foreground">
                Até 50 cases do mesmo modelo em uma única operação.
              </p>
            </div>
            {Number(quantity) === 1 ? (
              <div className="space-y-1.5">
                <Label htmlFor="warehouse-case-serial">Número de série</Label>
                <Input
                  id="warehouse-case-serial"
                  value={serialNumber}
                  onChange={(event) => setSerialNumber(event.target.value)}
                  maxLength={200}
                />
              </div>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="warehouse-case-location">Localização</Label>
              <Input
                id="warehouse-case-location"
                value={locationLabel}
                onChange={(event) => setLocationLabel(event.target.value)}
                placeholder="Ex.: Corredor B / Prateleira 2"
                maxLength={200}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="warehouse-case-notes">Observações</Label>
              <Textarea
                id="warehouse-case-notes"
                rows={3}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                maxLength={3000}
              />
            </div>
            <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
              <Checkbox
                checked={autoCreateAssets}
                onCheckedChange={(checked) => setAutoCreateAssets(checked === true)}
                aria-label="Já gerar e vincular os patrimônios da composição do modelo"
              />
              <span className="space-y-0.5 text-sm">
                <span className="block font-medium">
                  Já gerar e vincular os patrimônios da composição
                </span>
                <span className="block text-xs text-muted-foreground">
                  Cria {expectedCount || 0} patrimônio(s) por case com os códigos da categoria de
                  cada modelo.
                </span>
              </span>
            </label>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
              {submitting ? 'Criando...' : 'Criar case'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function WarehouseCaseDetailDialog({
  caseId,
  open,
  onOpenChange,
  warehouses,
  canManage,
  onSaved,
}: {
  caseId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  warehouses: WarehouseLocation[];
  canManage: boolean;
  onSaved: (message: string) => void;
}) {
  const validation = useFormValidation();
  const [caseItem, setCaseItem] = useState<WarehouseCaseDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warehouseId, setWarehouseId] = useState('');
  const [syncLinkedAssetsWarehouse, setSyncLinkedAssetsWarehouse] = useState(false);
  const [serialNumber, setSerialNumber] = useState('');
  const [locationLabel, setLocationLabel] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [nextStatus, setNextStatus] = useState<WarehouseStatus>('DISPONIVEL');
  const [reason, setReason] = useState('');
  const [statusBusy, setStatusBusy] = useState(false);
  const [assetToLink, setAssetToLink] = useState('');
  const [linkBusy, setLinkBusy] = useState(false);
  const [unlinkingId, setUnlinkingId] = useState<string | null>(null);

  async function load() {
    if (!caseId) return;
    setLoading(true);
    setError(null);
    try {
      const detail = await getWarehouseCase(caseId);
      setCaseItem(detail);
      setWarehouseId(detail.warehouseId ?? '');
      setSyncLinkedAssetsWarehouse(false);
      setSerialNumber(detail.serialNumber ?? '');
      setLocationLabel(detail.locationLabel ?? '');
      setNotes(detail.notes ?? '');
      setNextStatus(detail.status);
      setReason('');
      setAssetToLink('');
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (open && caseId) void load();
    if (!open) setCaseItem(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, caseId]);

  const terminal = caseItem?.status === 'BAIXADO';

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!caseItem || !canManage || terminal) return;
    const form = event.currentTarget;
    const issues = collectFormIssues(form);
    if (validation.showIssues(issues, { form, title: 'Revise os dados do case' })) return;

    setSaving(true);
    setError(null);
    try {
      const updated = await updateWarehouseCase(caseItem.id, {
        warehouseId: warehouseId || null,
        syncLinkedAssetsWarehouse,
        serialNumber: serialNumber.trim() || null,
        locationLabel: locationLabel.trim() || null,
        notes: notes.trim() || null,
      });
      setCaseItem(updated);
      onSaved('Case atualizado.');
    } catch (caught) {
      const shown = validation.showApiValidationError(caught, {
        form,
        title: 'Não foi possível salvar o case',
      });
      if (!shown) setError(getErrorMessage(caught));
    } finally {
      setSaving(false);
    }
  }

  async function handleStatus() {
    if (!caseItem || !canManage) return;
    if (
      (nextStatus === 'MANUTENCAO' ||
        nextStatus === 'AVARIADO' ||
        nextStatus === 'BAIXADO') &&
      !reason.trim()
    ) {
      validation.showIssues(
        [{ fieldId: 'warehouse-case-reason', message: 'Informe o motivo da alteração de status.' }],
        { title: 'Motivo obrigatório' },
      );
      return;
    }

    setStatusBusy(true);
    setError(null);
    try {
      const updated = await changeWarehouseCaseStatus(caseItem.id, {
        status: nextStatus,
        reason: reason.trim() || null,
      });
      setCaseItem(updated);
      setReason('');
      onSaved(`Status do case alterado para ${STATUS_LABELS[nextStatus]}.`);
    } catch (caught) {
      const shown = validation.showApiValidationError(caught, {
        title: 'Não foi possível alterar o status do case',
      });
      if (!shown) setError(getErrorMessage(caught));
    } finally {
      setStatusBusy(false);
    }
  }

  async function handleLink() {
    if (!caseItem || !canManage || !assetToLink) return;
    setLinkBusy(true);
    setError(null);
    try {
      const updated = await linkWarehouseCaseAssets(caseItem.id, { assetIds: [assetToLink] });
      setCaseItem(updated);
      setAssetToLink('');
      onSaved('Patrimônio vinculado ao case.');
    } catch (caught) {
      const shown = validation.showApiValidationError(caught, {
        title: 'Não foi possível vincular o patrimônio',
      });
      if (!shown) setError(getErrorMessage(caught));
    } finally {
      setLinkBusy(false);
    }
  }

  async function handleUnlink(assetId: string) {
    if (!caseItem || !canManage) return;
    setUnlinkingId(assetId);
    setError(null);
    try {
      const updated = await unlinkWarehouseCaseAsset(caseItem.id, assetId);
      setCaseItem(updated);
      onSaved('Patrimônio desvinculado do case.');
    } catch (caught) {
      const shown = validation.showApiValidationError(caught, {
        title: 'Não foi possível desvincular o patrimônio',
      });
      if (!shown) setError(getErrorMessage(caught));
    } finally {
      setUnlinkingId(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2">
            {caseItem?.caseCode ?? 'Case'}
            {caseItem ? <WarehouseStatusBadge status={caseItem.status} /> : null}
            {caseItem ? <WarehouseIntegrityBadge status={caseItem.integrityStatus} /> : null}
          </DialogTitle>
          <DialogDescription>
            {caseItem
              ? `${caseItem.caseModelName} · ${caseItem.categoryName} · ${caseItemSummary(caseItem)}`
              : 'Carregando case...'}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          {loading ? (
            <div className="flex min-h-40 items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Carregando...
            </div>
          ) : error && !caseItem ? (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {error}
            </div>
          ) : caseItem ? (
            <>
              {error ? (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </div>
              ) : null}
              <div className="flex items-start gap-3 rounded-xl border border-border/70 p-3">
                <WarehouseModelImage
                  path={caseItem.thumbPath}
                  alt={caseItem.caseModelName}
                  className="size-16"
                  icon="case"
                />
                <div className="min-w-0 space-y-1 text-xs text-muted-foreground">
                  <p><strong className="text-foreground">Modelo:</strong> {caseItem.caseModelName}</p>
                  <p><strong className="text-foreground">Categoria:</strong> {caseItem.categoryName}</p>
                  <p><strong className="text-foreground">Itens:</strong> {caseItemSummary(caseItem)}</p>
                  <p><strong className="text-foreground">Armazém:</strong> {caseItem.warehouse?.name ?? 'Sem armazém'}</p>
                  {caseItem.warehouse ? (
                    <p>
                      {caseItem.warehouse.addressSummary}
                      {caseItem.warehouse.contacts.length > 0
                        ? ` · Contatos: ${caseItem.warehouse.contacts.map((contact) => contact.name).join(', ')}`
                        : ''}
                    </p>
                  ) : null}
                  <p><strong className="text-foreground">Local:</strong> {caseItem.locationLabel ?? '-'}</p>
                </div>
              </div>

              <WarehouseQrCode code={caseItem.caseCode} modelName={caseItem.caseModelName} />

              <form onSubmit={handleSave} noValidate className="space-y-3 rounded-xl border border-border/70 p-3">
                <p className="text-sm font-semibold">Dados cadastrais</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="warehouse-case-warehouse-edit">Armazém</Label>
                    <SearchableSelect
                      id="warehouse-case-warehouse-edit"
                      value={warehouseId || null}
                      onChange={(value) => setWarehouseId(value ?? '')}
                      options={warehouses
                        .filter(
                          (warehouse) =>
                            warehouse.isActive || warehouse.id === caseItem.warehouseId,
                        )
                        .map((warehouse) => {
                          const option = warehouseLocationOption(warehouse);
                          return warehouse.isActive
                            ? option
                            : {
                                ...option,
                                label: `${warehouse.name} (arquivado)`,
                              };
                        })}
                      renderOption={renderWarehouseLocationOption}
                      placeholder="Sem armazém definido"
                      searchPlaceholder="Buscar armazém por nome ou cidade..."
                      allowClear
                      clearAriaLabel="Limpar armazém selecionado"
                      emptyMessage="Nenhum armazém ativo cadastrado."
                      aria-label="Armazém do case"
                      disabled={!canManage || terminal}
                    />
                  </div>
                  <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-border/70 p-3 sm:col-span-2">
                    <Checkbox
                      checked={syncLinkedAssetsWarehouse}
                      onCheckedChange={(checked) =>
                        setSyncLinkedAssetsWarehouse(checked === true)
                      }
                      disabled={!canManage || terminal}
                      aria-label="Sincronizar o armazém dos patrimônios vinculados"
                    />
                    <span className="space-y-0.5 text-sm">
                      <span className="block font-medium">
                        Sincronizar o armazém dos patrimônios vinculados
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        Aplica o armazém deste case a todos os patrimônios
                        vinculados que ainda não estão nele.
                      </span>
                    </span>
                  </label>
                  <div className="space-y-1.5">
                    <Label htmlFor="warehouse-case-serial-edit">Número de série</Label>
                    <Input
                      id="warehouse-case-serial-edit"
                      value={serialNumber}
                      onChange={(event) => setSerialNumber(event.target.value)}
                      disabled={!canManage || terminal}
                      maxLength={200}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="warehouse-case-location-edit">Localização</Label>
                    <Input
                      id="warehouse-case-location-edit"
                      value={locationLabel}
                      onChange={(event) => setLocationLabel(event.target.value)}
                      disabled={!canManage || terminal}
                      maxLength={200}
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="warehouse-case-notes-edit">Observações</Label>
                    <Textarea
                      id="warehouse-case-notes-edit"
                      rows={2}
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
                <p className="text-sm font-semibold">Composição esperada × vinculados</p>
                {caseItem.expectedComposition.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Modelo sem composição definida.</p>
                ) : (
                  <div className="space-y-2">
                    {caseItem.expectedComposition.map((line) => (
                      <div key={line.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/60 p-2 text-xs">
                        <span className="min-w-0 truncate font-medium">{line.itemModelName}</span>
                        <Badge variant={line.linkedQuantity === line.expectedQuantity ? 'success' : 'warning'}>
                          {line.linkedQuantity}/{line.expectedQuantity}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}

                {caseItem.linkedAssets.length > 0 ? (
                  <div className="space-y-2 border-t border-border/60 pt-2">
                    <p className="text-xs font-medium">Itens vinculados</p>
                    {caseItem.linkedAssets.map((asset) => (
                      <div key={asset.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-border/60 p-2 text-xs">
                        <Badge variant="outline" className="font-mono">{asset.assetCode}</Badge>
                        <span className="min-w-0 flex-1 truncate">{asset.itemModelName}</span>
                        <WarehouseStatusBadge status={asset.status} />
                        {canManage && !terminal ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => void handleUnlink(asset.id)}
                            disabled={unlinkingId === asset.id}
                            aria-label={`Desvincular ${asset.assetCode}`}
                          >
                            {unlinkingId === asset.id ? (
                              <Loader2 className="size-4 animate-spin" />
                            ) : (
                              <Trash2 className="size-4" />
                            )}
                          </Button>
                        ) : null}
                      </div>
                    ))}
                  </div>
                ) : null}

                {canManage && !terminal ? (
                  <div className="space-y-2 border-t border-border/60 pt-2">
                    <p className="text-xs font-medium">Vincular patrimônio avulso compatível</p>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <SearchableSelect
                        id="warehouse-case-available-asset"
                        value={assetToLink || null}
                        onChange={(value) => setAssetToLink(value ?? '')}
                        placeholder="Buscar patrimônio por código ou nº de série..."
                        searchPlaceholder="Digite código, serial, modelo ou local..."
                        loadOptions={async (query) => {
                          const result = await listWarehouseCaseAvailableAssets(
                            caseItem.id,
                            {
                              q: query || undefined,
                              limit: 30,
                            },
                          );
                          return {
                            options: result.assets.map(assetOption),
                            hasMore: result.assets.length >= 30,
                          };
                        }}
                        renderOption={renderAssetOption}
                        aria-label="Patrimônio disponível"
                        className="min-w-0 flex-1"
                        allowClear
                        clearAriaLabel="Limpar patrimônio selecionado"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => void handleLink()}
                        disabled={!assetToLink || linkBusy}
                      >
                        {linkBusy ? <Loader2 className="size-4 animate-spin" /> : <Link2 className="size-4" />}
                        Vincular
                      </Button>
                    </div>
                  </div>
                ) : null}
              </section>

              <section className="space-y-3 rounded-xl border border-border/70 p-3">
                <p className="flex items-center gap-2 text-sm font-semibold">
                  <ShieldAlert className="size-4" />
                  Alterar status
                </p>
                {terminal ? (
                  <p className="text-xs text-muted-foreground">Case baixado. Histórico disponível para consulta.</p>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-[180px_1fr_auto] sm:items-end">
                    <div className="space-y-1.5">
                      <Label htmlFor="warehouse-case-status">Novo status</Label>
                      <Select
                        id="warehouse-case-status"
                        value={nextStatus}
                        onChange={(event) => setNextStatus(event.target.value as WarehouseStatus)}
                        disabled={!canManage || statusBusy}
                      >
                        {Object.entries(STATUS_LABELS).map(([value, label]) => (
                          <option key={value} value={value} disabled={value === caseItem.status}>
                            {label}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="warehouse-case-reason">
                        Motivo {nextStatus !== 'DISPONIVEL' ? '*' : ''}
                      </Label>
                      <Input
                        id="warehouse-case-reason"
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
                      disabled={!canManage || statusBusy || nextStatus === caseItem.status}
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
                {caseItem.history.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Nenhum histórico registrado.</p>
                ) : (
                  <div className="space-y-2">
                    {caseItem.history.map((entry) => (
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
