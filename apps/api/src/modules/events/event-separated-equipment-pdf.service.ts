import PDFDocument from 'pdfkit';
import { pool } from '../../db/client.js';
import { HttpError } from '../../lib/http-error.js';
import { formatEventCode } from './event-lookup.service.js';

export type SeparatedEquipmentGroup = {
  key: string;
  itemName: string;
  itemType: 'Case' | 'Equip.';
  categoryName: string;
  quantity: number;
  codes: string[];
  isBulk: boolean;
};

export type SeparatedEquipmentSummary = {
  groups: SeparatedEquipmentGroup[];
  totalLines: number;
  totalSeparated: number;
};

type EventHeaderRow = {
  id: string;
  event_number: number;
  name: string;
  event_start_at: Date;
  event_end_at: Date;
  logistics_departure_at: Date | null;
  logistics_return_at: Date | null;
  venue_name: string;
  city_name: string | null;
  state_uf: string | null;
  producer_name: string | null;
  coordinator_name: string | null;
};

type UnitActivityRow = {
  id: string;
  unit_code: string;
  action_type: string;
  physical_case_id: string | null;
  equipment_unit_id: string | null;
  resolved_type: 'CASE' | 'ITEM';
  resolved_model_id: string | null;
  model_name: string;
  category_name: string;
};

type BulkItemRow = {
  equipment_id: string;
  model_name: string;
  category_name: string | null;
  net_quantity: number;
};

type UnitAggregate = {
  net: number;
  code: string;
  itemType: 'Case' | 'Equip.';
  groupKey: string;
  itemName: string;
  categoryName: string;
};

const collator = new Intl.Collator('pt-BR', { sensitivity: 'base' });
const numericCollator = new Intl.Collator('pt-BR', {
  numeric: true,
  sensitivity: 'base',
});
const brDateFormatter = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});
const brDateTimeFormatter = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

function formatBrDate(value: Date | string | null): string {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return brDateFormatter.format(date);
}

function formatBrDateTime(value: Date | string | null): string {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return brDateTimeFormatter.format(date).replace(',', '');
}

function sortGroups(
  groups: SeparatedEquipmentGroup[],
): SeparatedEquipmentGroup[] {
  return [...groups].sort(
    (left, right) =>
      collator.compare(left.categoryName, right.categoryName) ||
      collator.compare(left.itemName, right.itemName) ||
      collator.compare(left.itemType, right.itemType) ||
      collator.compare(left.key, right.key),
  );
}

export async function getSeparatedEquipmentSummary(
  eventId: string,
): Promise<SeparatedEquipmentSummary> {
  const [unitRowsResult, bulkRowsResult] = await Promise.all([
    pool.query<UnitActivityRow>(
      `SELECT u.id,
              u.unit_code,
              u.action_type,
              u.physical_case_id,
              u.equipment_unit_id,
              CASE
                WHEN u.physical_case_id IS NOT NULL OR li.target_type = 'CASE_MODEL'
                  THEN 'CASE'
                ELSE 'ITEM'
              END AS resolved_type,
              CASE
                WHEN u.physical_case_id IS NOT NULL OR li.target_type = 'CASE_MODEL'
                  THEN COALESCE(wc.case_model_id, li.case_model_id)::text
                ELSE COALESCE(wa.item_model_id, li.equipment_id)::text
              END AS resolved_model_id,
              COALESCE(cm.name, im.name, cim.name, cii.name, li.equipment_name) AS model_name,
              COALESCE(cc.name, ic.name, cic.name, cii_cat.name, 'Sem categoria') AS category_name
         FROM event_equipment_list_item_units u
         INNER JOIN event_equipment_list_items li ON li.id = u.list_item_id
         INNER JOIN event_equipment_lists l ON l.id = li.list_id
         LEFT JOIN warehouse_cases wc ON wc.id = u.physical_case_id
         LEFT JOIN warehouse_case_models cm ON cm.id = wc.case_model_id
         LEFT JOIN warehouse_categories cc ON cc.id = cm.category_id
         LEFT JOIN warehouse_assets wa ON wa.id = u.equipment_unit_id
         LEFT JOIN warehouse_item_models im ON im.id = wa.item_model_id
         LEFT JOIN warehouse_categories ic ON ic.id = im.category_id
         LEFT JOIN warehouse_case_models cim ON cim.id = li.case_model_id
         LEFT JOIN warehouse_categories cic ON cic.id = cim.category_id
         LEFT JOIN warehouse_item_models cii ON cii.id = li.equipment_id
         LEFT JOIN warehouse_categories cii_cat ON cii_cat.id = cii.category_id
        WHERE u.event_id = $1
          AND l.status <> 'EDITING'`,
      [eventId],
    ),
    pool.query<BulkItemRow>(
      `SELECT li.equipment_id,
              im.name AS model_name,
              cat.name AS category_name,
              SUM(
                CASE
                  WHEN li.action_type = 'ADDED' THEN li.processed_quantity
                  ELSE -li.processed_quantity
                END
              )::int AS net_quantity
         FROM event_equipment_list_items li
         INNER JOIN event_equipment_lists l ON l.id = li.list_id
         INNER JOIN warehouse_item_models im ON im.id = li.equipment_id
         LEFT JOIN warehouse_categories cat ON cat.id = im.category_id
        WHERE l.event_id = $1
          AND l.status <> 'EDITING'
          AND li.target_type = 'ITEM_MODEL'
          AND im.track_by_asset = false
        GROUP BY li.equipment_id, im.name, cat.name
       HAVING SUM(
         CASE
           WHEN li.action_type = 'ADDED' THEN li.processed_quantity
           ELSE -li.processed_quantity
         END
       ) > 0`,
      [eventId],
    ),
  ]);

  const unitAggregates = new Map<string, UnitAggregate>();
  for (const row of unitRowsResult.rows) {
    const isCase = row.resolved_type === 'CASE';
    const itemType: 'Case' | 'Equip.' = isCase ? 'Case' : 'Equip.';
    const modelKey = row.resolved_model_id ?? row.model_name;
    const physicalKey =
      row.physical_case_id ?? row.equipment_unit_id ?? row.unit_code;
    const unitKey = `${row.resolved_type}:${modelKey}:${physicalKey}`;
    const existing = unitAggregates.get(unitKey);
    const delta = row.action_type === 'ADDED' ? 1 : -1;
    if (existing) {
      existing.net += delta;
    } else {
      unitAggregates.set(unitKey, {
        net: delta,
        code: row.unit_code,
        itemType,
        groupKey: `${row.resolved_type}:${modelKey}`,
        itemName: row.model_name,
        categoryName: row.category_name || 'Sem categoria',
      });
    }
  }

  const groupMap = new Map<
    string,
    {
      itemName: string;
      itemType: 'Case' | 'Equip.';
      categoryName: string;
      codes: Set<string>;
      isBulk: boolean;
      bulkQuantity: number;
    }
  >();

  for (const aggregate of unitAggregates.values()) {
    if (aggregate.net <= 0) continue;
    const existing = groupMap.get(aggregate.groupKey);
    if (existing) {
      existing.codes.add(aggregate.code);
    } else {
      groupMap.set(aggregate.groupKey, {
        itemName: aggregate.itemName,
        itemType: aggregate.itemType,
        categoryName: aggregate.categoryName,
        codes: new Set([aggregate.code]),
        isBulk: false,
        bulkQuantity: 0,
      });
    }
  }

  for (const row of bulkRowsResult.rows) {
    const net = Number(row.net_quantity);
    if (!Number.isFinite(net) || net <= 0) continue;
    const key = `BULK:${row.equipment_id}`;
    groupMap.set(key, {
      itemName: row.model_name,
      itemType: 'Equip.',
      categoryName: row.category_name || 'Sem categoria',
      codes: new Set(),
      isBulk: true,
      bulkQuantity: net,
    });
  }

  const groups: SeparatedEquipmentGroup[] = [];
  for (const [key, group] of groupMap.entries()) {
    const quantity = group.isBulk ? group.bulkQuantity : group.codes.size;
    if (quantity <= 0) continue;
    groups.push({
      key,
      itemName: group.itemName,
      itemType: group.itemType,
      categoryName: group.categoryName,
      quantity,
      codes: group.isBulk
        ? []
        : [...group.codes].sort((left, right) =>
            numericCollator.compare(left, right),
          ),
      isBulk: group.isBulk,
    });
  }

  const sorted = sortGroups(groups);
  const totalSeparated = sorted.reduce(
    (sum, group) => sum + group.quantity,
    0,
  );
  return {
    groups: sorted,
    totalLines: sorted.length,
    totalSeparated,
  };
}

function createPdfDocument(): PDFKit.PDFDocument {
  const PdfCtor = PDFDocument as unknown as new (
    options: Record<string, unknown>,
  ) => PDFKit.PDFDocument;
  return new PdfCtor({
    size: 'A4',
    margin: 36,
    bufferPages: true,
    info: { Title: 'Lista Consolidada de Equipamentos Separados' },
  });
}

export async function renderSeparatedEquipmentPdf(input: {
  header: EventHeaderRow;
  eventCode: string;
  summary: SeparatedEquipmentSummary;
  generatedAt: Date;
}): Promise<Buffer> {
  const doc = createPdfDocument();
  const chunks: Buffer[] = [];
  const finished = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const pageMargin = 36;
  const pageWidth = doc.page.width;
  const pageHeight = doc.page.height;
  const contentWidth = pageWidth - pageMargin * 2;
  let y = pageMargin;

  const { header, eventCode, summary } = input;
  const venueLine = [header.venue_name, header.city_name, header.state_uf]
    .filter(Boolean)
    .join(' · ')
    .replace(/ · ([A-Z]{2})$/, '/$1');
  const logisticsWindow =
    header.logistics_departure_at && header.logistics_return_at
      ? `Saída ${formatBrDateTime(header.logistics_departure_at)} · Retorno ${formatBrDateTime(header.logistics_return_at)}`
      : 'Não definida';

  doc
    .font('Helvetica-Bold')
    .fontSize(8)
    .fillColor('#b45309')
    .text('PORTALONE', pageMargin, y, { characterSpacing: 1.4 });
  doc
    .font('Helvetica')
    .fontSize(8)
    .fillColor('#71717a')
    .text(`Emitido em ${formatBrDateTime(input.generatedAt)}`, pageMargin, y, {
      width: contentWidth,
      align: 'right',
    });
  y += 16;

  const title = 'Lista Consolidada de Equipamentos Separados';
  doc
    .font('Helvetica-Bold')
    .fontSize(17)
    .fillColor('#18181b')
    .text(title, pageMargin, y, { width: contentWidth });
  y += doc.heightOfString(title, { width: contentWidth }) + 5;

  const eventLine = `${eventCode} · ${header.name}`;
  doc
    .font('Helvetica-Bold')
    .fontSize(11)
    .fillColor('#18181b')
    .text(eventLine, pageMargin, y, { width: contentWidth, lineGap: 1 });
  y += doc.heightOfString(eventLine, { width: contentWidth, lineGap: 1 }) + 8;

  const columnWidth = (contentWidth - 20) / 2;
  function drawMetaColumn(
    x: number,
    startY: number,
    items: Array<[string, string]>,
  ): number {
    let cursor = startY;
    for (const [label, value] of items) {
      const labelText = label.toUpperCase();
      doc
        .font('Helvetica-Bold')
        .fontSize(7.5)
        .fillColor('#71717a')
        .text(labelText, x, cursor, { width: columnWidth, characterSpacing: 0.3 });
      cursor += doc.heightOfString(labelText, { width: columnWidth }) + 1.5;
      doc
        .font('Helvetica')
        .fontSize(9)
        .fillColor('#18181b')
        .text(value, x, cursor, { width: columnWidth, lineGap: 1 });
      cursor +=
        doc.heightOfString(value, { width: columnWidth, lineGap: 1 }) + 6;
    }
    return cursor;
  }

  const leftEnd = drawMetaColumn(pageMargin, y, [
    ['Data do evento', formatBrDate(header.event_start_at)],
    ['Local', venueLine || '—'],
    ['Produtor', header.producer_name || 'Não informado'],
  ]);
  const rightEnd = drawMetaColumn(pageMargin + columnWidth + 20, y, [
    ['Coordenador', header.coordinator_name || 'Não informado'],
    ['Janela logística', logisticsWindow],
    ['Emissão', formatBrDateTime(input.generatedAt)],
  ]);
  y = Math.max(leftEnd, rightEnd) + 2;

  const summaryText = `${summary.totalLines} linha(s) · ${summary.totalSeparated} unidade(s) separada(s)`;
  const summaryHeight = 28;
  doc.save();
  doc
    .roundedRect(pageMargin, y, contentWidth, summaryHeight, 8)
    .fillAndStroke('#fffbeb', '#fcd34d');
  doc.restore();
  doc
    .font('Helvetica-Bold')
    .fontSize(8.5)
    .fillColor('#92400e')
    .text('RESUMO', pageMargin + 10, y + 9);
  doc
    .font('Helvetica')
    .fontSize(9)
    .fillColor('#78350f')
    .text(summaryText, pageMargin + 56, y + 8.5, {
      width: contentWidth - 66,
    });
  y += summaryHeight + 12;

  const columns = [
    { label: 'Item', width: 180, align: 'left' as const },
    { label: 'Tipo', width: 46, align: 'left' as const },
    { label: 'Categoria', width: 105, align: 'left' as const },
    { label: 'Qtd.', width: 40, align: 'right' as const },
    {
      label: 'Códigos separados',
      width: contentWidth - 180 - 46 - 105 - 40,
      align: 'left' as const,
    },
  ];
  const cellPaddingX = 5;
  const headerHeight = 22;

  function drawTableHeader(): void {
    doc.save();
    doc.rect(pageMargin, y, contentWidth, headerHeight).fill('#18181b');
    doc.restore();
    doc.font('Helvetica-Bold').fontSize(8.3).fillColor('#ffffff');
    let x = pageMargin;
    for (const column of columns) {
      doc.text(column.label, x + cellPaddingX, y + 7, {
        width: column.width - cellPaddingX * 2,
        align: column.align,
        lineBreak: false,
      });
      x += column.width;
    }
    y += headerHeight;
  }

  function drawContinuationHeader(): void {
    doc.addPage();
    y = pageMargin;
    doc
      .font('Helvetica-Bold')
      .fontSize(8)
      .fillColor('#b45309')
      .text('PORTALONE', pageMargin, y, { characterSpacing: 1.4 });
    doc
      .font('Helvetica')
      .fontSize(7.5)
      .fillColor('#71717a')
      .text(
        `Lista Consolidada de Equipamentos Separados · ${eventCode}`,
        pageMargin,
        y,
        { width: contentWidth, align: 'right' },
      );
    y += 14;
  }

  drawTableHeader();

  const bottomLimit = pageHeight - 58;
  for (let index = 0; index < summary.groups.length; index += 1) {
    const group = summary.groups[index];
    if (!group) continue;
    const cells = [
      {
        text: group.itemName,
        font: 'Helvetica-Bold',
        size: 8.8,
        align: 'left' as const,
      },
      {
        text: group.itemType,
        font: 'Helvetica',
        size: 8.5,
        align: 'left' as const,
      },
      {
        text: group.categoryName,
        font: 'Helvetica',
        size: 8.2,
        align: 'left' as const,
      },
      {
        text: String(group.quantity),
        font: 'Helvetica-Bold',
        size: 9,
        align: 'right' as const,
      },
      {
        text: group.isBulk ? '—' : group.codes.join(', '),
        font: 'Helvetica',
        size: 8.2,
        align: 'left' as const,
      },
    ];

    let maxCellHeight = 0;
    for (let cellIndex = 0; cellIndex < columns.length; cellIndex += 1) {
      const column = columns[cellIndex];
      const cell = cells[cellIndex];
      if (!column || !cell) continue;
      doc.font(cell.font).fontSize(cell.size);
      const height = doc.heightOfString(cell.text, {
        width: column.width - cellPaddingX * 2,
        lineGap: 1,
      });
      if (height > maxCellHeight) maxCellHeight = height;
    }
    const rowHeight = maxCellHeight + 10;

    if (y + rowHeight > bottomLimit) {
      drawContinuationHeader();
      drawTableHeader();
    }

    if (index % 2 === 1) {
      doc.save();
      doc.rect(pageMargin, y, contentWidth, rowHeight).fill('#fafafa');
      doc.restore();
    }

    let cellX = pageMargin;
    for (let cellIndex = 0; cellIndex < columns.length; cellIndex += 1) {
      const column = columns[cellIndex];
      const cell = cells[cellIndex];
      if (!column || !cell) continue;
      doc
        .font(cell.font)
        .fontSize(cell.size)
        .fillColor('#18181b')
        .text(cell.text, cellX + cellPaddingX, y + 5, {
          width: column.width - cellPaddingX * 2,
          align: cell.align,
          lineGap: 1,
        });
      cellX += column.width;
    }
    y += rowHeight;
    doc.save();
    doc
      .moveTo(pageMargin, y)
      .lineTo(pageMargin + contentWidth, y)
      .lineWidth(0.5)
      .strokeColor('#e4e4e7')
      .stroke();
    doc.restore();
  }

  const range = doc.bufferedPageRange();
  const totalPages = range.count;
  for (let pageIndex = range.start; pageIndex < range.start + range.count; pageIndex += 1) {
    doc.switchToPage(pageIndex);
    doc.page.margins.bottom = 0;
    const footerY = pageHeight - 28;
    doc
      .font('Helvetica')
      .fontSize(7.5)
      .fillColor('#71717a')
      .text(
        `PortalONE · ${eventCode} · Lista Consolidada de Equipamentos Separados`,
        pageMargin,
        footerY,
        { width: contentWidth - 80, lineBreak: false },
      );
    doc.text(
      `Página ${pageIndex - range.start + 1} de ${totalPages}`,
      pageMargin + contentWidth - 80,
      footerY,
      { width: 80, align: 'right', lineBreak: false },
    );
  }

  doc.end();
  return finished;
}

export async function generateSeparatedEquipmentPdf(eventId: string): Promise<{
  buffer: Buffer;
  filename: string;
  summary: SeparatedEquipmentSummary;
}> {
  const headerResult = await pool.query<EventHeaderRow>(
    `SELECT e.id,
            e.event_number,
            e.name,
            e.event_start_at,
            e.event_end_at,
            e.logistics_departure_at,
            e.logistics_return_at,
            v.name AS venue_name,
            c.name AS city_name,
            s.uf AS state_uf,
            COALESCE(NULLIF(ou_p.name, ''), NULLIF(ou_p.trade_name, ''), NULLIF(ou_p.legal_name, '')) AS producer_name,
            COALESCE(NULLIF(co_p.name, ''), NULLIF(co_p.trade_name, ''), NULLIF(co_p.legal_name, '')) AS coordinator_name
       FROM events e
       INNER JOIN venues v ON v.id = e.venue_id
       LEFT JOIN cities c ON c.id = v.address_city_id
       LEFT JOIN states s ON s.id = v.address_state_id
       LEFT JOIN users ou ON ou.id = e.owner_user_id
       LEFT JOIN people ou_p ON ou_p.id = ou.person_id
       LEFT JOIN users co ON co.id = e.coordinator_user_id
       LEFT JOIN people co_p ON co_p.id = co.person_id
      WHERE e.id = $1
      LIMIT 1`,
    [eventId],
  );
  const header = headerResult.rows[0];
  if (!header) {
    throw new HttpError(404, 'EVENT_NOT_FOUND', 'Evento não encontrado.');
  }

  const summary = await getSeparatedEquipmentSummary(eventId);
  if (summary.totalSeparated === 0) {
    throw new HttpError(
      400,
      'NO_SEPARATED_EQUIPMENT',
      'Nenhum equipamento separado para este evento até o momento.',
    );
  }

  const eventCode = formatEventCode(header.event_number);
  const buffer = await renderSeparatedEquipmentPdf({
    header,
    eventCode,
    summary,
    generatedAt: new Date(),
  });
  return {
    buffer,
    filename: `${eventCode}-lista-equipamentos-separados.pdf`,
    summary,
  };
}
