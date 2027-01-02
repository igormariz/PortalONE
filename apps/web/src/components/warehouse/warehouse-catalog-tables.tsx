import { useState } from 'react';
import type { WarehouseCaseModel, WarehouseItemModel } from '@portalone/shared';
import {
  Archive,
  ArrowRight,
  Boxes,
  Cpu,
  Pencil,
  QrCode,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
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
import { cn } from '@/lib/utils';
import {
  AvailabilityBadge,
  CategoryPill,
} from './studio-primitives';
import { WarehouseModelImage, formatModelDimensions } from './warehouse-common';
import { WarehouseQrCode, WarehouseQrImage } from './warehouse-qr-code';

function catalogDetailPath(
  kind: 'item-model' | 'case-model',
  id: string,
  unitId: string | null | undefined,
): string {
  const base =
    kind === 'item-model' ? `/armazem/modelos/${id}` : `/armazem/cases/${id}`;
  return unitId ? `${base}?unitId=${encodeURIComponent(unitId)}` : base;
}

export function WarehouseItemModelsTable({
  models,
  selectedModels,
  canManage,
  canDeleteRecords,
  unitId,
  onToggleSelected,
  onSelectAllVisible,
  onUnselectAllVisible,
  onEdit,
  onToggleArchive,
  onDelete,
}: {
  models: WarehouseItemModel[];
  selectedModels: Record<string, WarehouseItemModel>;
  canManage: boolean;
  canDeleteRecords: boolean;
  unitId: string | null | undefined;
  onToggleSelected: (model: WarehouseItemModel, checked: boolean) => void;
  onSelectAllVisible: () => void;
  onUnselectAllVisible: () => void;
  onEdit: (model: WarehouseItemModel) => void;
  onToggleArchive: (model: WarehouseItemModel) => void;
  onDelete: (model: WarehouseItemModel) => void;
}) {
  const navigate = useNavigate();
  const [qrModel, setQrModel] = useState<WarehouseItemModel | null>(null);
  const selectedVisibleCount = models.filter(
    (model) => Boolean(selectedModels[model.id]),
  ).length;
  const allVisibleSelected =
    models.length > 0 && selectedVisibleCount === models.length;
  const someVisibleSelected = selectedVisibleCount > 0 && !allVisibleSelected;
  const qrCode = qrModel?.code ?? qrModel?.bulkCode ?? null;

  return (
    <>
      <div className="sv-table-surface min-w-0" data-model-table="true">
        <table className="block w-full min-w-0 border-collapse text-left xl:table xl:table-fixed">
          <colgroup className="hidden xl:table-column-group">
            {canManage ? <col className="w-[44px]" /> : null}
            <col />
            <col className="w-[126px]" />
            <col className="w-[164px]" />
            <col className="w-[156px]" />
            <col className="w-[212px]" />
          </colgroup>
          <thead className="hidden xl:table-header-group">
            <tr className="border-b border-zinc-200/80 bg-[#faf9f6] font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
              {canManage ? (
                <th scope="col" className="px-3 py-2.5 align-middle">
                  <Checkbox
                    checked={
                      allVisibleSelected
                        ? true
                        : someVisibleSelected
                          ? 'indeterminate'
                          : false
                    }
                    disabled={models.length === 0}
                    onCheckedChange={(checked) => {
                      if (checked === true) onSelectAllVisible();
                      else onUnselectAllVisible();
                    }}
                    aria-label={
                      allVisibleSelected
                        ? `Desmarcar visíveis (${models.length})`
                        : `Selecionar todos visíveis (${models.length})`
                    }
                    title={
                      allVisibleSelected
                        ? 'Desmarcar todos os modelos visíveis'
                        : 'Selecionar todos os modelos visíveis'
                    }
                    data-table-select-all="true"
                    className="size-5 rounded-md border-amber-300/80 data-[state=checked]:border-amber-500 data-[state=checked]:bg-amber-500 data-[state=checked]:text-white data-[state=indeterminate]:border-amber-500 data-[state=indeterminate]:bg-amber-500 data-[state=indeterminate]:text-white"
                  />
                </th>
              ) : null}
              <th scope="col" className="px-3 py-2.5 align-middle">
                Equipamento / Modelo
              </th>
              <th scope="col" className="px-3 py-2.5 align-middle">
                Categoria
              </th>
              <th scope="col" className="px-3 py-2.5 align-middle">
                Controle / Código
              </th>
              <th scope="col" className="px-3 py-2.5 align-middle">
                Estoque &amp; Reserva
              </th>
              <th scope="col" className="px-3 py-2.5 text-right align-middle">
                Ações
              </th>
            </tr>
          </thead>
          <tbody className="block min-w-0 divide-y divide-zinc-100 xl:table-row-group">
            {models.map((model) => {
              const isSelected = Boolean(selectedModels[model.id]);
              const dimensions = formatModelDimensions(model);
              const controlCode = model.code ?? model.bulkCode ?? null;
              const detailPath = catalogDetailPath(
                'item-model',
                model.id,
                unitId,
              );
              const handleRowClick = (
                event: React.MouseEvent<HTMLTableRowElement>,
              ) => {
                const target = event.target as HTMLElement | null;
                if (
                  target?.closest(
                    'button, a, input, [role="checkbox"], [data-ignore-row-click="true"]',
                  )
                ) {
                  return;
                }
                navigate(detailPath);
              };

              return (
                <tr
                  key={model.id}
                  data-model-table-row={model.id}
                  data-model-row-selected={isSelected ? 'true' : 'false'}
                  onClick={handleRowClick}
                  className={cn(
                    'group grid min-w-0 cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2.5 p-3.5 transition-colors xl:table-row xl:p-0',
                    !model.isActive && !isSelected && 'opacity-75',
                    isSelected
                      ? 'bg-amber-50/60 shadow-[inset_3px_0_0_0_#f59e0b]'
                      : 'hover:bg-[#faf9f6]/80',
                  )}
                >
                  {canManage ? (
                    <td className="col-start-2 row-start-1 block justify-self-end xl:table-cell xl:px-3 xl:py-3 xl:align-middle">
                      <Checkbox
                        checked={isSelected}
                        onCheckedChange={(checked) =>
                          onToggleSelected(model, checked === true)
                        }
                        aria-label={`Selecionar modelo ${model.name}`}
                        title="Selecionar para edição em lote"
                        data-model-select-checkbox={model.id}
                        className="size-11 rounded-2xl border-amber-300/80 bg-white/95 shadow-[0_4px_14px_-8px_rgba(217,119,6,0.55)] data-[state=checked]:border-amber-500 data-[state=checked]:bg-amber-500 data-[state=checked]:text-white data-[state=checked]:shadow-[0_0_0_4px_rgba(245,158,11,0.16)] xl:size-5 xl:rounded-md xl:shadow-none"
                      />
                    </td>
                  ) : null}

                  <td
                    className={cn(
                      'col-start-1 row-start-1 block min-w-0 xl:table-cell xl:px-3 xl:py-3 xl:align-middle',
                      !canManage && 'col-span-2',
                    )}
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      <WarehouseModelImage
                        path={model.thumbPath}
                        alt={model.name}
                        className="size-10 shrink-0 rounded-xl xl:size-9"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                          <p
                            title={model.name}
                            className="min-w-0 text-sm leading-5 font-bold break-words text-zinc-900"
                          >
                            {model.name}
                          </p>
                          {!model.isActive ? (
                            <Badge variant="muted" className="text-[10px]">
                              Arquivado
                            </Badge>
                          ) : null}
                        </div>
                        {model.brand || model.modelCode ? (
                          <p className="mt-0.5 text-[11px] leading-4 break-words text-zinc-500">
                            {[model.brand, model.modelCode]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        ) : null}
                        {dimensions ? (
                          <p className="sv-stencil mt-0.5 text-[10px] text-zinc-400">
                            {dimensions}
                          </p>
                        ) : null}
                        {model.description ? (
                          <p
                            title={model.description}
                            className="mt-0.5 line-clamp-1 text-[10px] leading-4 break-words text-zinc-500"
                          >
                            {model.description}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  </td>

                  <td className="col-span-2 row-start-2 block min-w-0 xl:col-auto xl:row-auto xl:table-cell xl:px-3 xl:py-3 xl:align-middle">
                    <span className="mb-1 block font-mono text-[9px] font-semibold tracking-wider text-zinc-400 uppercase xl:hidden">
                      Categoria
                    </span>
                    <CategoryPill
                      name={model.categoryName}
                      prefix={model.categoryPrefix}
                      color={model.categoryColor}
                      className="max-w-full"
                    />
                  </td>

                  <td className="col-span-2 row-start-3 block min-w-0 xl:col-auto xl:row-auto xl:table-cell xl:px-3 xl:py-3 xl:align-middle">
                    <span className="mb-1 block font-mono text-[9px] font-semibold tracking-wider text-zinc-400 uppercase xl:hidden">
                      Controle / Código
                    </span>
                    {model.trackByAsset ? (
                      <Badge
                        variant="secondary"
                        className="max-w-full items-start gap-1.5 py-1 whitespace-normal"
                      >
                        <QrCode className="size-3.5 shrink-0 text-amber-600" />
                        <span>Código individual</span>
                      </Badge>
                    ) : (
                      <div className="flex min-w-0 flex-col items-start gap-1.5">
                        <Badge
                          variant="secondary"
                          className="max-w-full py-1 whitespace-normal break-words"
                        >
                          <Boxes className="size-3.5 shrink-0 text-amber-600" />
                          <span>
                            Quantidade
                            {controlCode ? ` · Cód. ${controlCode}` : ''}
                          </span>
                        </Badge>
                        {controlCode ? (
                          <button
                            type="button"
                            data-model-table-qr={model.id}
                            onClick={(event) => {
                              event.stopPropagation();
                              setQrModel(model);
                            }}
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-amber-200/80 bg-white px-2.5 py-0.5 text-[10px] font-semibold text-amber-900 transition-colors hover:bg-amber-50 sm:min-h-8 xl:min-h-7"
                            aria-label={`Abrir QR Code de ${model.name}`}
                            title="Ver QR Code do estoque"
                          >
                            <WarehouseQrImage
                              code={controlCode}
                              alt={model.name}
                              className="size-5 shrink-0 overflow-hidden rounded bg-white"
                            />
                            QR Code
                          </button>
                        ) : null}
                      </div>
                    )}
                  </td>

                  <td className="col-span-2 row-start-4 block min-w-0 xl:col-auto xl:row-auto xl:table-cell xl:px-3 xl:py-3 xl:align-middle">
                    <span className="mb-1 block font-mono text-[9px] font-semibold tracking-wider text-zinc-400 uppercase xl:hidden">
                      Estoque &amp; Reserva
                    </span>
                    <div className="min-w-0 space-y-1">
                      <p
                        className={cn(
                          'sv-stencil text-xs font-bold',
                          model.availableForReservationCount > 0
                            ? 'text-zinc-900'
                            : 'text-rose-700',
                        )}
                      >
                        {model.availableForReservationCount} disp. p/ reserva
                      </p>
                      <div className="flex flex-wrap items-center gap-1 text-[10px] text-zinc-500">
                        <span className="sv-stencil font-semibold text-zinc-600">
                          {model.totalCount} un.
                        </span>
                        {model.inCasesCount > 0 ? (
                          <span
                            data-model-in-cases={model.inCasesCount}
                            className="inline-flex items-center rounded-full border border-amber-200/80 bg-amber-50/70 px-2 py-0.5 font-semibold text-amber-900"
                          >
                            {model.inCasesCount} em Cases
                          </span>
                        ) : null}
                        {model.inMaintenanceCount > 0 ? (
                          <span className="inline-flex items-center rounded-full border border-amber-200/80 bg-amber-50/60 px-2 py-0.5 font-medium text-amber-900">
                            {model.inMaintenanceCount} em manutenção
                          </span>
                        ) : null}
                        {model.allocatedStandaloneCount > 0 ? (
                          <span className="sv-stencil">
                            {model.allocatedStandaloneCount} alocado(s)
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </td>

                  <td className="col-span-2 row-start-5 block min-w-0 xl:col-auto xl:row-auto xl:table-cell xl:px-3 xl:py-3 xl:align-middle">
                    <span className="mb-1 block font-mono text-[9px] font-semibold tracking-wider text-zinc-400 uppercase xl:hidden">
                      Ações
                    </span>
                    <div
                      className="flex flex-wrap items-center gap-1.5 xl:justify-end"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <Button
                        asChild
                        variant="outline"
                        size="sm"
                        className="rounded-full border-amber-300/80 bg-amber-50/50 text-amber-950 hover:bg-amber-50 xl:h-8 xl:px-2.5 xl:text-[11px]"
                      >
                        <Link
                          to={detailPath}
                          title="Gerenciar equipamentos"
                          onClick={(event) => event.stopPropagation()}
                        >
                          Gerenciar
                          <ArrowRight className="size-3.5" />
                        </Link>
                      </Button>
                      {canManage ? (
                        <>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="rounded-full xl:h-8 xl:px-2.5 xl:text-[11px]"
                            onClick={(event) => {
                              event.stopPropagation();
                              onEdit(model);
                            }}
                          >
                            <Pencil className="size-3.5" />
                            Editar
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="rounded-full xl:h-8 xl:px-2.5 xl:text-[11px]"
                            onClick={(event) => {
                              event.stopPropagation();
                              onToggleArchive(model);
                            }}
                          >
                            {model.isActive ? (
                              <>
                                <Archive className="size-3.5" />
                                Arquivar
                              </>
                            ) : (
                              <>
                                <RotateCcw className="size-3.5" />
                                Reativar
                              </>
                            )}
                          </Button>
                        </>
                      ) : null}
                      {canDeleteRecords ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="rounded-full text-red-600 hover:bg-red-50 hover:text-red-700 xl:h-8 xl:px-2.5 xl:text-[11px]"
                          data-delete-record-button="true"
                          aria-label={`Excluir modelo ${model.name}`}
                          title={`Excluir ${model.name}`}
                          onClick={(event) => {
                            event.stopPropagation();
                            onDelete(model);
                          }}
                        >
                          <Trash2 className="size-3.5" />
                          Excluir
                        </Button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Dialog
        open={Boolean(qrModel)}
        onOpenChange={(open) => {
          if (!open) setQrModel(null);
        }}
      >
        <DialogContent
          className="max-w-lg"
          data-model-qr-dialog="true"
          showCloseButton
        >
          {qrModel && qrCode ? (
            <>
              <DialogHeader>
                <DialogTitle>QR Code do estoque</DialogTitle>
                <DialogDescription>
                  {qrModel.name} · Código único {qrCode}
                </DialogDescription>
              </DialogHeader>
              <DialogBody className="space-y-4">
                <WarehouseQrCode code={qrCode} modelName={qrModel.name} />
              </DialogBody>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setQrModel(null)}
                >
                  Fechar
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

export function WarehouseCaseModelsTable({
  models,
  canManage,
  canDeleteRecords,
  unitId,
  onEdit,
  onToggleArchive,
  onDelete,
}: {
  models: WarehouseCaseModel[];
  canManage: boolean;
  canDeleteRecords: boolean;
  unitId: string | null | undefined;
  onEdit: (model: WarehouseCaseModel) => void;
  onToggleArchive: (model: WarehouseCaseModel) => void;
  onDelete: (model: WarehouseCaseModel) => void;
}) {
  const navigate = useNavigate();

  return (
    <div className="sv-table-surface min-w-0" data-case-model-table="true">
      <table className="block w-full min-w-0 border-collapse text-left xl:table xl:table-fixed">
        <colgroup className="hidden xl:table-column-group">
          <col className="w-[30%]" />
          <col className="w-[132px]" />
          <col />
          <col className="w-[212px]" />
        </colgroup>
        <thead className="hidden xl:table-header-group">
          <tr className="border-b border-zinc-200/80 bg-[#faf9f6] font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
            <th scope="col" className="px-3 py-2.5 align-middle">
              Case / Modelo
            </th>
            <th scope="col" className="px-3 py-2.5 align-middle">
              Categoria
            </th>
            <th scope="col" className="px-3 py-2.5 align-middle">
              Composição &amp; Disponibilidade
            </th>
            <th scope="col" className="px-3 py-2.5 text-right align-middle">
              Ações
            </th>
          </tr>
        </thead>
        <tbody className="block min-w-0 divide-y divide-zinc-100 xl:table-row-group">
          {models.map((model) => {
            const dimensions = formatModelDimensions(model);
            const detailPath = catalogDetailPath(
              'case-model',
              model.id,
              unitId,
            );
            const emCampo =
              model.summary.allocatedCases + model.summary.checkedOutCases;
            const handleRowClick = (
              event: React.MouseEvent<HTMLTableRowElement>,
            ) => {
              const target = event.target as HTMLElement | null;
              if (
                target?.closest(
                  'button, a, input, [role="checkbox"], [data-ignore-row-click="true"]',
                )
              ) {
                return;
              }
              navigate(detailPath);
            };

            return (
              <tr
                key={model.id}
                data-case-model-table-row={model.id}
                onClick={handleRowClick}
                className={cn(
                  'block min-w-0 cursor-pointer p-3.5 transition-colors hover:bg-[#faf9f6]/80 xl:table-row xl:p-0',
                  !model.isActive && 'opacity-75',
                )}
              >
                <td className="block min-w-0 xl:table-cell xl:px-3 xl:py-3 xl:align-top">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <WarehouseModelImage
                      path={model.thumbPath}
                      alt={model.name}
                      className="size-10 shrink-0 rounded-xl xl:size-9"
                      icon="case"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <p
                          title={model.name}
                          className="min-w-0 text-sm leading-5 font-bold break-words text-zinc-900"
                        >
                          {model.name}
                        </p>
                        {!model.isActive ? (
                          <Badge variant="muted" className="text-[10px]">
                            Arquivado
                          </Badge>
                        ) : null}
                      </div>
                      {model.codePrefix ? (
                        <p className="sv-stencil mt-0.5 text-[10px] text-zinc-500">
                          Sigla: {model.codePrefix}
                        </p>
                      ) : null}
                      {model.description ? (
                        <p
                          title={model.description}
                          className="mt-0.5 line-clamp-2 text-[10px] leading-4 break-words text-zinc-500"
                        >
                          {model.description}
                        </p>
                      ) : null}
                      {dimensions ? (
                        <span className="sv-stencil mt-1 inline-flex rounded-full border border-zinc-200 bg-[#faf9f6] px-2 py-0.5 text-[9px] font-semibold text-zinc-600">
                          {dimensions}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </td>

                <td className="mt-2.5 block min-w-0 xl:mt-0 xl:table-cell xl:px-3 xl:py-3 xl:align-top">
                  <span className="mb-1 block font-mono text-[9px] font-semibold tracking-wider text-zinc-400 uppercase xl:hidden">
                    Categoria
                  </span>
                  <CategoryPill
                    name={model.categoryName}
                    prefix={model.categoryPrefix}
                    color={model.categoryColor}
                    className="max-w-full"
                  />
                </td>

                <td className="mt-2.5 block min-w-0 xl:mt-0 xl:table-cell xl:px-3 xl:py-3 xl:align-top">
                  <span className="mb-1 block font-mono text-[9px] font-semibold tracking-wider text-zinc-400 uppercase xl:hidden">
                    Composição &amp; Disponibilidade
                  </span>
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <AvailabilityBadge
                        available={model.caseCounts.available}
                        total={model.caseCounts.total}
                        label="cases"
                      />
                      {model.maxCreatableCases !== null ? (
                        <span
                          className={cn(
                            'sv-stencil rounded-full border px-2 py-0.5 text-[10px] font-bold',
                            model.maxCreatableCases > 0
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : 'border-amber-200 bg-amber-50 text-amber-800',
                          )}
                        >
                          Máx. novos: {model.maxCreatableCases} case(s)
                        </span>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-zinc-600">
                      <span className="sv-stencil">
                        Total {model.caseCounts.total}
                      </span>
                      <span className="sv-stencil">
                        Disponíveis {model.caseCounts.available}
                      </span>
                      <span className="sv-stencil">Em campo {emCampo}</span>
                      <span className="sv-stencil">
                        Manutenção {model.caseCounts.maintenance}
                      </span>
                      <span>
                        {model.caseCounts.complete} completo(s) ·{' '}
                        {model.caseCounts.incomplete} incompleto(s)
                      </span>
                    </div>
                    {model.items.length === 0 ? (
                      <p className="text-[11px] text-zinc-400">
                        Receita ainda não configurada.
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {model.items.map((item) => (
                          <span
                            key={item.id}
                            className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-0.5 text-[10px] font-medium text-zinc-800"
                          >
                            <Cpu className="size-3 shrink-0 text-amber-600" />
                            <strong className="sv-stencil shrink-0">
                              {item.expectedQuantity}x
                            </strong>
                            <span className="min-w-0 break-words">
                              {item.itemModelName}
                            </span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </td>

                <td className="mt-3 block min-w-0 xl:mt-0 xl:table-cell xl:px-3 xl:py-3 xl:align-middle">
                  <span className="mb-1 block font-mono text-[9px] font-semibold tracking-wider text-zinc-400 uppercase xl:hidden">
                    Ações
                  </span>
                  <div
                    className="flex flex-wrap items-center gap-1.5 xl:justify-end"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <Button
                      asChild
                      variant="outline"
                      size="sm"
                      className="rounded-full border-amber-300/80 bg-amber-50/50 text-amber-950 hover:bg-amber-50 xl:h-8 xl:px-2.5 xl:text-[11px]"
                    >
                      <Link
                        to={detailPath}
                        title="Gerenciar cases"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <Boxes className="size-3.5" />
                        Gerenciar cases
                        <ArrowRight className="size-3.5" />
                      </Link>
                    </Button>
                    {canManage ? (
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="rounded-full xl:h-8 xl:px-2.5 xl:text-[11px]"
                          onClick={(event) => {
                            event.stopPropagation();
                            onEdit(model);
                          }}
                        >
                          <Pencil className="size-3.5" />
                          Editar
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="rounded-full xl:h-8 xl:px-2.5 xl:text-[11px]"
                          onClick={(event) => {
                            event.stopPropagation();
                            onToggleArchive(model);
                          }}
                        >
                          {model.isActive ? (
                            <>
                              <Archive className="size-3.5" />
                              Arquivar
                            </>
                          ) : (
                            <>
                              <RotateCcw className="size-3.5" />
                              Reativar
                            </>
                          )}
                        </Button>
                      </>
                    ) : null}
                    {canDeleteRecords ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="rounded-full text-red-600 hover:bg-red-50 hover:text-red-700 xl:h-8 xl:px-2.5 xl:text-[11px]"
                        data-delete-record-button="true"
                        aria-label={`Excluir modelo de case ${model.name}`}
                        title={`Excluir ${model.name}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          onDelete(model);
                        }}
                      >
                        <Trash2 className="size-3.5" />
                        Excluir
                      </Button>
                    ) : null}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
