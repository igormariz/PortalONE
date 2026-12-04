import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import type { ContractPageSettings, ContractTemplate } from '@portalone/shared';
import { chromium, type Browser } from 'playwright-core';
import QRCode from 'qrcode';
import { eq, inArray } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { contractAssets } from '../../db/schema/index.js';
import { env } from '../../env.js';
import { HttpError } from '../../lib/http-error.js';
import { contractAssetAbsolutePath } from './contract-assets.service.js';
import {
  CONTRACT_VARIABLE_SAMPLES,
  resolveContractVariables,
} from './template-variables.js';

const CHROMIUM_CANDIDATES = [
  env.CHROMIUM_EXECUTABLE_PATH,
  '/usr/bin/chromium-browser',
  '/usr/bin/chromium',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
].filter((candidate): candidate is string => Boolean(candidate));

function detectChromiumExecutable(): string | null {
  return CHROMIUM_CANDIDATES.find((candidate) => existsSync(candidate)) ?? null;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function decodeHtmlAttribute(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function getAttribute(tag: string, name: string): string | null {
  const match = tag.match(new RegExp(`${name}\\s*=\\s*"([^"]*)"`, 'i'));
  return match?.[1] ? decodeHtmlAttribute(match[1]) : null;
}

function setImageSource(tag: string, src: string): string {
  const withoutSrc = tag.replace(/\s+src\s*=\s*"[^"]*"/i, '');
  return withoutSrc.replace(/^<img/i, `<img src="${src}"`);
}

function imageLayoutStyle(tag: string): string {
  const widthRaw = Number(getAttribute(tag, 'data-asset-width') ?? '0');
  const width = Number.isFinite(widthRaw) ? Math.min(100, Math.max(10, widthRaw)) : 0;
  const align = getAttribute(tag, 'data-asset-align') ?? 'center';
  const float = getAttribute(tag, 'data-asset-float') ?? 'none';
  const parts: string[] = [];

  if (width > 0) parts.push(`width:${width}%`, 'max-width:100%', 'height:auto');

  if (float === 'left') {
    parts.push('float:left', 'margin:0 10px 8px 0');
  } else if (float === 'right') {
    parts.push('float:right', 'margin:0 0 8px 10px');
  } else if (align === 'center') {
    parts.push('display:block', 'margin-left:auto', 'margin-right:auto');
  } else if (align === 'right') {
    parts.push('display:block', 'margin-left:auto');
  } else {
    parts.push('display:block', 'margin-right:auto');
  }

  return parts.join(';');
}

function applyImageStyle(tag: string): string {
  const style = imageLayoutStyle(tag);
  if (!style) return tag;

  if (/\sstyle\s*=\s*"/i.test(tag)) {
    return tag.replace(/\sstyle\s*=\s*"/i, ` style="${style};`);
  }

  return tag.replace(/^<img/i, `<img style="${style}"`);
}

function captionHtml(tag: string): string {
  const caption = getAttribute(tag, 'data-asset-caption') ?? getAttribute(tag, 'data-qr-caption');
  if (!caption) return '';

  const align = getAttribute(tag, 'data-asset-align') ?? getAttribute(tag, 'data-qr-align') ?? 'center';
  return `<div style="clear:both;text-align:${align};font-size:9pt;color:#64748b;margin:2px 0 8px;">${escapeHtml(caption)}</div>`;
}

async function injectAssets(html: string): Promise<string> {
  const assetIds = new Set<string>();
  const imageTags = html.match(/<img\b[^>]*>/gi) ?? [];

  for (const tag of imageTags) {
    const assetId = getAttribute(tag, 'data-asset-id');
    if (assetId) assetIds.add(assetId);
  }

  const assets = new Map<string, { mimeType: string; base64: string }>();

  for (const assetId of assetIds) {
    const [row] = await db
      .select()
      .from(contractAssets)
      .where(eq(contractAssets.id, assetId))
      .limit(1);

    if (!row) continue;

    try {
      const buffer = await readFile(contractAssetAbsolutePath(row.storagePath));
      assets.set(assetId, {
        mimeType: row.mimeType,
        base64: buffer.toString('base64'),
      });
    } catch {
      // A missing asset must never become an external request. The image is
      // dropped below and the PDF still renders the rest of the document.
    }
  }

  let result = html;

  for (const tag of imageTags) {
    const assetId = getAttribute(tag, 'data-asset-id');
    const qrContent = getAttribute(tag, 'data-qr-content');
    const isQr = getAttribute(tag, 'data-contract-qr') === 'true';

    if (assetId) {
      const asset = assets.get(assetId);

      if (!asset) {
        result = result.replace(tag, '');
        continue;
      }

      result = result.replace(
        tag,
        `${applyImageStyle(
          setImageSource(tag, `data:${asset.mimeType};base64,${asset.base64}`),
        )}${captionHtml(tag)}`,
      );
      continue;
    }

    if (isQr && qrContent !== null) {
      const size = Number(getAttribute(tag, 'data-qr-size') ?? '140');
      const safeSize = Number.isFinite(size) ? Math.min(400, Math.max(60, size)) : 140;
      const dataUrl = await QRCode.toDataURL(qrContent, {
        width: safeSize,
        margin: 1,
        errorCorrectionLevel: 'M',
      });
      result = result.replace(
        tag,
        `${applyImageStyle(setImageSource(tag, dataUrl))}${captionHtml(tag)}`,
      );
    }
  }

  return result;
}

export type ContractPdfPhotoInput = {
  assetId: string;
  caption: string | null;
};

async function buildTechnicalAnnexHtml(input: {
  photos: ContractPdfPhotoInput[];
  technicalSpecs: string;
}): Promise<string> {
  const photos = input.photos;
  const specs = input.technicalSpecs.trim();

  if (photos.length === 0 && !specs) {
    return '';
  }

  const assetIds = [...new Set(photos.map((photo) => photo.assetId))];
  const assetMap = new Map<
    string,
    { mimeType: string; base64: string }
  >();

  if (assetIds.length > 0) {
    const rows = await db
      .select({
        id: contractAssets.id,
        mimeType: contractAssets.mimeType,
        storagePath: contractAssets.storagePath,
      })
      .from(contractAssets)
      .where(inArray(contractAssets.id, assetIds));

    for (const row of rows) {
      try {
        const buffer = await readFile(contractAssetAbsolutePath(row.storagePath));
        assetMap.set(row.id, {
          mimeType: row.mimeType,
          base64: buffer.toString('base64'),
        });
      } catch {
        // Missing project photos are skipped. The annex still renders the
        // technical sheet and never triggers an external request.
      }
    }
  }

  const photoCards = photos
    .map((photo) => {
      const asset = assetMap.get(photo.assetId);
      if (!asset) return '';

      return `<figure class="technical-annex-photo">
        <img src="data:${asset.mimeType};base64,${asset.base64}" alt="${escapeHtml(
          photo.caption ?? 'Foto do projeto',
        )}" />
        ${
          photo.caption
            ? `<figcaption>${escapeHtml(photo.caption)}</figcaption>`
            : ''
        }
      </figure>`;
    })
    .filter(Boolean)
    .join('');

  const photosBlock = photoCards
    ? `<div class="technical-annex-photos">${photoCards}</div>`
    : '';

  const specsBlock = specs
    ? `<section class="technical-annex-specs">
        <h2>FICHA TÉCNICA</h2>
        <div class="technical-annex-specs-text">${escapeHtml(specs)}</div>
      </section>`
    : '';

  return `<section class="technical-annex">
    <h1>ANEXO TÉCNICO — IMAGENS DO PROJETO E FICHA TÉCNICA</h1>
    ${photosBlock}
    ${specsBlock}
  </section>`;
}

function backgroundStyle(
  settings: ContractPageSettings,
  backgroundDataUri: string | null,
): string {
  if (!backgroundDataUri) return '';

  const backgroundSize =
    settings.backgroundFit === 'stretch'
      ? '100% 100%'
      : settings.backgroundFit === 'contain'
        ? 'contain'
        : 'cover';

  return `
    .contract-page-background {
      position: fixed;
      inset: 0;
      z-index: -1;
      pointer-events: none;
      background-image: url('${backgroundDataUri}');
      background-repeat: no-repeat;
      background-position: center center;
      background-size: ${backgroundSize};
      opacity: ${settings.backgroundOpacity};
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
  `;
}

function buildHeaderTemplate(
  html: string,
  settings: ContractPageSettings,
  draft: boolean,
): string {
  const watermark = draft
    ? `<div style="margin-bottom:2mm;text-align:right;font-family:${escapeHtml(
        settings.defaultFontFamily,
      )};font-size:8pt;font-weight:700;letter-spacing:0.08em;color:#b45309;">RASCUNHO — VERSÃO NÃO FINALIZADA</div>`
    : '';

  return `<div style="width:100%;padding:0 10mm;font-family:${escapeHtml(
    settings.defaultFontFamily,
  )};font-size:8pt;color:#444;box-sizing:border-box;">${watermark}${html}</div>`;
}

function buildFooterTemplate(
  html: string,
  settings: ContractPageSettings,
  showPageNumbers: boolean,
): string {
  const pageNumbers = showPageNumbers
    ? `<div style="margin-top:2mm;font-family:${escapeHtml(settings.defaultFontFamily)};font-size:8pt;color:#666;text-align:center;">Página <span class="pageNumber"></span> de <span class="totalPages"></span></div>`
    : '';

  return `<div style="width:100%;padding:0 10mm;font-family:${escapeHtml(settings.defaultFontFamily)};font-size:8pt;color:#444;box-sizing:border-box;">${html}${pageNumbers}</div>`;
}

async function renderHtmlToPdf(
  settings: ContractPageSettings,
  bodyHtml: string,
  headerHtml: string,
  footerHtml: string,
  options: { draft?: boolean } = {},
): Promise<Buffer> {
  const executablePath = detectChromiumExecutable();

  if (!executablePath) {
    throw new HttpError(
      503,
      'CHROMIUM_NOT_AVAILABLE',
      'Chromium não está disponível para gerar o PDF no servidor.',
    );
  }

  let backgroundDataUri: string | null = null;

  if (settings.backgroundAssetId) {
    const [background] = await db
      .select()
      .from(contractAssets)
      .where(eq(contractAssets.id, settings.backgroundAssetId))
      .limit(1);

    if (background) {
      try {
        const buffer = await readFile(contractAssetAbsolutePath(background.storagePath));
        backgroundDataUri = `data:${background.mimeType};base64,${buffer.toString('base64')}`;
      } catch {
        backgroundDataUri = null;
      }
    }
  }

  const processedBody = await injectAssets(bodyHtml);
  const processedHeader = await injectAssets(headerHtml);
  const processedFooter = await injectAssets(footerHtml);
  const draft = options.draft ?? false;
  const showHeader = processedHeader.trim().length > 0 || draft;
  const showFooter = processedFooter.trim().length > 0 || settings.showPageNumbers;

  const documentHtml = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>
  @page { size: A4; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #fff; }
  body {
    font-family: ${escapeHtml(settings.defaultFontFamily)}, Arial, sans-serif;
    font-size: ${settings.defaultFontSizePt}pt;
    color: #111827;
    line-height: 1.5;
  }
  .contract-body { position: relative; z-index: 1; }
  .contract-body h1 { font-size: 1.8em; margin: 0 0 0.6em; }
  .contract-body h2 { font-size: 1.35em; margin: 1.1em 0 0.5em; }
  .contract-body h3 { font-size: 1.15em; margin: 1em 0 0.4em; }
  .contract-body p { margin: 0 0 0.65em; }
  .contract-body table { width: 100%; border-collapse: collapse; margin: 0.8em 0; }
  .contract-body th, .contract-body td { border: 1px solid #cbd5e1; padding: 5px 7px; vertical-align: top; }
  .contract-body th { background: #f1f5f9; text-align: left; }
  .contract-body img { max-width: 100%; height: auto; }
  .contract-body ul, .contract-body ol { margin: 0.4em 0 0.8em 1.4em; padding: 0; }
  .contract-body li { margin: 0.2em 0; }
  .contract-body hr[data-page-break="true"] {
    border: 0;
    height: 0;
    margin: 0;
    page-break-before: always;
    break-before: page;
  }
  .contract-body [data-asset-align="center"] { display: block; margin-left: auto; margin-right: auto; }
  .contract-body [data-asset-align="right"] { display: block; margin-left: auto; margin-right: 0; }
  .contract-body [data-asset-float="left"] { float: left; margin: 0 10px 8px 0; }
  .contract-body [data-asset-float="right"] { float: right; margin: 0 0 8px 10px; }
  .technical-annex {
    page-break-before: always;
    break-before: page;
    padding-top: 2mm;
  }
  .technical-annex h1 {
    font-size: 14pt;
    margin: 0 0 5mm;
    padding-bottom: 2mm;
    border-bottom: 2px solid #0f172a;
    letter-spacing: 0.03em;
  }
  .technical-annex-photos {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 4mm;
    margin: 0 0 6mm;
  }
  .technical-annex-photo {
    margin: 0;
    padding: 2mm;
    border: 1px solid #cbd5e1;
    border-radius: 2mm;
    page-break-inside: avoid;
    break-inside: avoid;
  }
  .technical-annex-photo img {
    display: block;
    width: 100%;
    max-height: 72mm;
    object-fit: contain;
  }
  .technical-annex-photo figcaption {
    margin-top: 2mm;
    font-size: 8.5pt;
    color: #475569;
    text-align: center;
  }
  .technical-annex-specs {
    padding: 4mm;
    border: 1px solid #cbd5e1;
    border-left: 3px solid #0f172a;
    background: #f8fafc;
    page-break-inside: avoid;
    break-inside: avoid;
  }
  .technical-annex-specs h2 {
    margin: 0 0 2mm;
    font-size: 11pt;
    letter-spacing: 0.05em;
  }
  .technical-annex-specs-text {
    white-space: pre-wrap;
    font-size: 9.5pt;
    line-height: 1.55;
  }
  ${backgroundStyle(settings, backgroundDataUri)}
</style>
</head>
<body>
  ${backgroundDataUri ? '<div class="contract-page-background"></div>' : ''}
  <main class="contract-body">${processedBody}</main>
</body>
</html>`;

  let browser: Browser | null = null;

  try {
    browser = await chromium.launch({
      executablePath,
      headless: true,
      args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
    });
    const context = await browser.newContext({ javaScriptEnabled: false });

    await context.route('**/*', async (route) => {
      const url = route.request().url();

      if (!url.startsWith('data:') && !url.startsWith('about:')) {
        await route.abort('blockedbyclient');
        return;
      }

      await route.continue();
    });

    const page = await context.newPage();
    await page.setContent(documentHtml, { waitUntil: 'load' });
    await page.emulateMedia({ media: 'print' });
    await page.waitForFunction('document.fonts.status === "loaded"');

    const pdf = await page.pdf({
      format: 'A4',
      printBackground: true,
      preferCSSPageSize: false,
      displayHeaderFooter: showHeader || showFooter,
      headerTemplate: showHeader
        ? buildHeaderTemplate(processedHeader, settings, draft)
        : '<div></div>',
      footerTemplate: showFooter
        ? buildFooterTemplate(processedFooter, settings, settings.showPageNumbers)
        : '<div></div>',
      margin: {
        top: `${settings.marginTopMm}mm`,
        right: `${settings.marginRightMm}mm`,
        bottom: `${settings.marginBottomMm}mm`,
        left: `${settings.marginLeftMm}mm`,
      },
    });

    return Buffer.from(pdf);
  } finally {
    await browser?.close().catch(() => undefined);
  }
}

export async function renderContractTemplatePreviewPdf(
  template: ContractTemplate,
): Promise<Buffer> {
  const values = CONTRACT_VARIABLE_SAMPLES;
  const body = resolveContractVariables(template.bodyHtml, values);
  const header = resolveContractVariables(template.headerHtml, values);
  const footer = resolveContractVariables(template.footerHtml, values);
  return renderHtmlToPdf(template.pageSettings, body, header, footer);
}

export async function renderContractDocumentPdf(input: {
  template: ContractTemplate;
  values: Record<string, string | null | undefined>;
}): Promise<Buffer> {
  const body = resolveContractVariables(input.template.bodyHtml, input.values);
  const header = resolveContractVariables(input.template.headerHtml, input.values);
  const footer = resolveContractVariables(input.template.footerHtml, input.values);
  return renderHtmlToPdf(input.template.pageSettings, body, header, footer);
}

export async function renderContractVersionPdf(input: {
  pageSettings: ContractPageSettings;
  bodyHtml: string;
  headerHtml: string;
  footerHtml: string;
  technicalSpecs: string;
  appendTechnicalAnnex: boolean;
  photos: ContractPdfPhotoInput[];
  draft: boolean;
  values: Record<string, string | null | undefined>;
}): Promise<Buffer> {
  const body = resolveContractVariables(input.bodyHtml, input.values);
  const header = resolveContractVariables(input.headerHtml, input.values);
  const footer = resolveContractVariables(input.footerHtml, input.values);
  const annexHtml =
    input.appendTechnicalAnnex &&
    (input.photos.length > 0 || input.technicalSpecs.trim().length > 0)
      ? await buildTechnicalAnnexHtml({
          photos: input.photos,
          technicalSpecs: input.technicalSpecs,
        })
      : '';

  return renderHtmlToPdf(
    input.pageSettings,
    `${body}${annexHtml}`,
    header,
    footer,
    { draft: input.draft },
  );
}
