import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  EQUIPMENT_LIST_ACTION_LABELS,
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

      <table className="sv-print-table">
        <thead>
          <tr>
            <th>Tipo</th>
            <th>Equipamento / Modelo</th>
            <th>Qtd.</th>
            <th>Processado</th>
            <th>Conferido</th>
            <th>Processado em</th>
            <th>Responsável</th>
          </tr>
        </thead>
        <tbody>
          {list.items.map((item) => (
            <tr key={item.id}>
              <td>
                {item.actionType === 'REMOVED'
                  ? 'Retirar (devolver)'
                  : 'Adicionar (separar)'}
              </td>
              <td>
                <strong>{item.equipmentName}</strong>
                <span className="sv-print-muted">
                  {' '}
                  ·{' '}
                  {EQUIPMENT_LIST_ACTION_LABELS[item.actionType]}
                  {item.targetType === 'CASE_MODEL' ? ' · Case' : ''}
                </span>
              </td>
              <td>{item.quantity}</td>
              <td>
                {item.processedQuantity}/{item.quantity}
              </td>
              <td>{item.isChecked ? 'Sim' : 'Não'}</td>
              <td>{formatDateTime(item.processedAt)}</td>
              <td>{item.processedBy?.name ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>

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
