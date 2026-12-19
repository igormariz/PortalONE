import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  EQUIPMENT_LIST_STATUS_LABELS,
  type EquipmentListActionType,
  type EquipmentListStatus,
} from '@portalone/shared';
import { formatDateTime } from '@/lib/format';

export type EventEquipmentListPrintItem = {
  id: string;
  actionType: EquipmentListActionType;
  equipmentName: string;
  targetType?: 'ITEM_MODEL' | 'CASE_MODEL' | null;
  quantity: number;
  processedQuantity: number;
  isChecked: boolean;
  processedAt: string | null;
  processedBy?: { name: string } | null;
  unitCodes?: string[];
  laterRemovedLabels?: string[];
  laterRemovedTotalQty?: number;
};

export type EventEquipmentListPrintList = {
  id: string;
  listLabel: string;
  status: EquipmentListStatus;
  isDelta: boolean;
  summaryText: string;
  progressText: string;
  sentAt: string | null;
  sentBy?: { name: string } | null;
  separationStartedAt: string | null;
  separationStartedBy?: { name: string } | null;
  separationCompletedAt: string | null;
  separationCompletedBy?: { name: string } | null;
  addedTotalQty: number;
  removedTotalQty: number;
  items: EventEquipmentListPrintItem[];
};

export type EventEquipmentListPrintViewProps = {
  eventCode: string;
  eventName: string;
  clientName?: string | null;
  venueName: string;
  venueCityUf?: string | null;
  eventStartAt?: string | null;
  eventEndAt?: string | null;
  departureAt: string | null;
  returnAt: string | null;
  list: EventEquipmentListPrintList;
  generatedAt?: string;
};

export function EventEquipmentListPrintView({
  eventCode,
  eventName,
  clientName,
  venueName,
  venueCityUf,
  eventStartAt,
  eventEndAt,
  departureAt,
  returnAt,
  list,
  generatedAt,
}: EventEquipmentListPrintViewProps) {
  useEffect(() => {
    document.body.classList.add('sv-has-print-view');
    return () => {
      document.body.classList.remove('sv-has-print-view');
    };
  }, []);

  return createPortal(
    <div
      className="sv-print-view"
      data-print-list-id={list.id}
      data-print-list-label={list.listLabel}
    >
      <header className="sv-print-header">
        <div className="sv-print-header-top">
          <div>
            <p className="sv-print-eyebrow">
              LISTA DE EQUIPAMENTOS — LOGÍSTICA &amp; ARMAZÉM
            </p>
            <h1 className="sv-print-title">
              {eventCode} — {eventName}
            </h1>
            {clientName ? (
              <p className="sv-print-subtitle">
                Cliente: <strong>{clientName}</strong>
              </p>
            ) : null}
            <p className="sv-print-subtitle">
              Local: {venueName}
              {venueCityUf ? ` (${venueCityUf})` : ''}
            </p>
          </div>
          <div className="sv-print-list-box">
            <p className="sv-print-list-label">{list.listLabel}</p>
            <p className="sv-print-list-status">
              {EQUIPMENT_LIST_STATUS_LABELS[list.status]}
              {list.isDelta ? ' · Delta' : ' · Lista inicial'}
            </p>
            <p className="sv-print-list-summary">{list.summaryText}</p>
            <p className="sv-print-list-progress">{list.progressText}</p>
          </div>
        </div>

        <div className="sv-print-meta-grid">
          <div>
            <span>Evento</span>
            <strong>
              {eventStartAt ? formatDateTime(eventStartAt) : '—'}
              {eventEndAt ? ` até ${formatDateTime(eventEndAt)}` : ''}
            </strong>
          </div>
          <div>
            <span>Saída do armazém</span>
            <strong>{formatDateTime(departureAt)}</strong>
          </div>
          <div>
            <span>Retorno ao armazém</span>
            <strong>{formatDateTime(returnAt)}</strong>
          </div>
          <div>
            <span>Enviada em</span>
            <strong>
              {formatDateTime(list.sentAt)}
              {list.sentBy ? ` · ${list.sentBy.name}` : ''}
            </strong>
          </div>
          <div>
            <span>Separação iniciada</span>
            <strong>
              {formatDateTime(list.separationStartedAt)}
              {list.separationStartedBy
                ? ` · ${list.separationStartedBy.name}`
                : ''}
            </strong>
          </div>
          <div>
            <span>Separação concluída</span>
            <strong>
              {formatDateTime(list.separationCompletedAt)}
              {list.separationCompletedBy
                ? ` · ${list.separationCompletedBy.name}`
                : ''}
            </strong>
          </div>
        </div>
      </header>

      <section
        className="sv-print-items"
        data-print-list-items="true"
        aria-label="Itens da lista de equipamentos"
      >
        {list.items.map((item) => {
          const unitCodes = item.unitCodes ?? [];
          const laterRemovedLabels = item.laterRemovedLabels ?? [];
          const isRemovedLine = item.actionType === 'REMOVED';
          return (
            <div
              key={item.id}
              data-print-item-row="true"
              data-print-item-id={item.id}
              data-print-item-action={item.actionType}
              data-print-later-removed={
                (item.laterRemovedTotalQty ?? 0) > 0 ? 'true' : 'false'
              }
              className="sv-print-item-row"
            >
              <div className="sv-print-item-main">
                <div className="sv-print-item-title-row">
                  <p className="sv-print-item-name" data-print-item-name="true">
                    {item.equipmentName}
                  </p>
                  {isRemovedLine ? (
                    <span
                      className="sv-print-item-removed"
                      data-print-item-action-label="true"
                    >
                      Devolver ao estoque
                    </span>
                  ) : null}
                  {laterRemovedLabels.map((label) => (
                    <span
                      key={label}
                      className="sv-print-item-removed"
                      data-print-later-removed-label="true"
                    >
                      Retirado na {label}
                    </span>
                  ))}
                </div>
                <div
                  className="sv-print-item-units"
                  data-print-unit-codes="true"
                >
                  {unitCodes.length > 0 ? (
                    unitCodes.map((code) => (
                      <span
                        key={code}
                        className="sv-print-unit-pill"
                        data-print-unit-code={code}
                      >
                        {code}
                      </span>
                    ))
                  ) : (
                    <span className="sv-print-muted">
                      {isRemovedLine
                        ? 'Nenhum item devolvido ainda'
                        : 'Nenhum item separado ainda'}
                    </span>
                  )}
                </div>
              </div>
              <div className="sv-print-item-side">
                <div className="sv-print-item-metric">
                  <span>Precisa</span>
                  <strong data-print-needed={item.quantity}>
                    {item.quantity}
                  </strong>
                </div>
                <div className="sv-print-item-metric">
                  <span>{isRemovedLine ? 'Devolvidos' : 'Separados'}</span>
                  <strong data-print-separated={item.processedQuantity}>
                    {item.processedQuantity}
                  </strong>
                </div>
                <span
                  aria-hidden="true"
                  data-print-check-square="true"
                  className="sv-print-check-square inline-block h-8 w-8 shrink-0 rounded-sm border-2 border-neutral-800 bg-white"
                />
              </div>
            </div>
          );
        })}
      </section>

      <footer className="sv-print-footer">
        <div>
          <p>
            <strong>Totais:</strong> {list.addedTotalQty} adicionado(s) ·{' '}
            {list.removedTotalQty} retirado(s) · {list.progressText}
          </p>
          <p>
            <strong>Gerado em:</strong>{' '}
            {formatDateTime(generatedAt ?? new Date().toISOString())}
          </p>
        </div>
        <div className="sv-print-signatures">
          <div>
            <span>Logística</span>
          </div>
          <div>
            <span>Armazém</span>
          </div>
        </div>
      </footer>
    </div>,
    document.body,
  );
}
