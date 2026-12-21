import { extname } from 'node:path';
import {
  isValidCnpj,
  onlyDigits,
  type NfeAutoCheckStatus,
  type NfeCheckResult,
  type NfeChecks,
} from '@portalone/shared';
import { extractText, getDocumentProxy } from 'unpdf';
import { HttpError } from '../../lib/http-error.js';

export const NFE_PDF_MAX_BYTES = 10 * 1024 * 1024;
const PDF_MAGIC = Buffer.from('%PDF-', 'ascii');

export const NFE_UNREADABLE_MESSAGE =
  'Não foi possível extrair texto deste PDF (possível arquivo escaneado ou imagem). Enviado para conferência manual do Adm/Financeiro.';

export type NfePdfValidationExpected = {
  issuerNames: string[];
  expectedIssuerName: string | null;
  issuerCnpj: string | null;
  takerCnpj: string | null;
  expectedTotalCents: number;
};

export type NfePdfValidationResult = {
  autoCheckStatus: NfeAutoCheckStatus;
  checks: NfeChecks;
  extractedIssuerName: string | null;
  extractedIssuerCnpj: string | null;
  extractedTakerCnpj: string | null;
  extractedTotalCents: number | null;
};

function fold(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
}

function formatCnpjDisplay(digits: string | null): string | null {
  if (!digits) return null;
  const value = onlyDigits(digits);
  if (value.length !== 14) return value;
  return value.replace(
    /^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/,
    '$1.$2.$3/$4-$5',
  );
}

function formatBrlCents(cents: number | null): string | null {
  if (cents === null) return null;
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  })
    .format(cents / 100)
    .replace(/\u00a0/g, ' ');
}

function normalizeCompanyName(value: string): string {
  let normalized = fold(value);
  normalized = normalized.replace(/\bS\s*\/\s*A\b/g, ' ');
  normalized = normalized.replace(/[^A-Z0-9]+/g, ' ');
  normalized = normalized.replace(/^\d{8,14}\s+/, '');
  const tokens = normalized
    .split(/\s+/)
    .filter(Boolean)
    .filter(
      (token) =>
        !['MEI', 'ME', 'EPP', 'LTDA', 'EIRELI', 'SA'].includes(token),
    );
  return tokens.join(' ').trim();
}

function significantNameTokens(value: string): string[] {
  const stopWords = new Set([
    'DE',
    'DA',
    'DO',
    'DAS',
    'DOS',
    'E',
    'EM',
    'A',
    'O',
    'LTDA',
    'MEI',
    'ME',
    'EPP',
    'EIRELI',
    'SA',
  ]);
  return normalizeCompanyName(value)
    .split(' ')
    .filter((token) => token.length >= 2 && !stopWords.has(token));
}

function findValidCnpjStrings(text: string): string[] {
  const occurrences: string[] = [];
  const regex = /(?<!\d)(\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2})(?!\d)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const digits = onlyDigits(match[1] ?? '');
    if (digits.length === 14 && isValidCnpj(digits)) {
      occurrences.push(digits);
    }
  }
  return occurrences;
}

const ISSUER_HEADINGS = [
  'PRESTADOR DE SERVICOS',
  'PRESTADOR',
  'EMITENTE',
  'FORNECEDOR',
];
const TAKER_HEADINGS = [
  'TOMADOR DE SERVICOS',
  'TOMADOR',
  'DESTINATARIO DOS SERVICOS',
  'DESTINATARIO',
];
const SECTION_BOUNDARIES = [
  ...ISSUER_HEADINGS,
  ...TAKER_HEADINGS,
  'CLIENTE',
  'DISCRIMINACAO DOS SERVICOS',
  'VALOR TOTAL DA NOTA',
  'VALOR TOTAL DA NFS-E',
  'VALOR TOTAL DOS SERVICOS',
  'VALOR LIQUIDO',
  'VALOR DOS SERVICOS',
  'TOTAL DA NOTA',
  'VALOR TOTAL',
  'OBSERVACOES',
  'INFORMACOES COMPLEMENTARES',
];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

type SectionMatch = { heading: string; index: number; end: number };

function findHeadingEvents(text: string): SectionMatch[] {
  const headings = [...new Set(SECTION_BOUNDARIES)].sort(
    (left, right) => right.length - left.length,
  );
  const regex = new RegExp(
    `\\b(?:${headings.map(escapeRegex).join('|')})\\b`,
    'g',
  );
  const events: SectionMatch[] = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const heading = match[0];
    events.push({
      heading,
      index: match.index,
      end: match.index + heading.length,
    });
  }
  return events;
}

type ExtractedSection = { heading: string; start: number; end: number };

function findSections(
  foldedText: string,
  targetHeadings: readonly string[],
  events: SectionMatch[],
): ExtractedSection[] {
  const sections: ExtractedSection[] = [];
  for (const target of targetHeadings) {
    for (const event of events) {
      if (event.heading !== target) continue;
      const next = events.find(
        (candidate) =>
          candidate.index >= event.end && candidate.heading !== event.heading,
      );
      const end = Math.min(next?.index ?? foldedText.length, event.end + 1_200);
      sections.push({ heading: target, start: event.index, end });
    }
  }
  return sections;
}

function sectionText(
  foldedText: string,
  sections: ExtractedSection[],
): string {
  return sections
    .map((section) => foldedText.slice(section.start, section.end))
    .join('\n');
}

function removeSections(
  foldedText: string,
  sections: ExtractedSection[],
): string {
  if (sections.length === 0) return foldedText;
  let result = foldedText;
  const sorted = [...sections].sort((left, right) => right.start - left.start);
  for (const section of sorted) {
    result =
      result.slice(0, section.start) +
      ' '.repeat(section.end - section.start) +
      result.slice(section.end);
  }
  return result;
}

function parseBrlCents(raw: string): number {
  const [integerPart = '0', decimalPart = '00'] = raw.split(',');
  const integer = Number(integerPart.replace(/\./g, ''));
  const decimals = Number(decimalPart.padEnd(2, '0').slice(0, 2));
  return integer * 100 + decimals;
}

type MonetaryMatch = { raw: string; cents: number; index: number };

function findMonetaryValues(text: string): MonetaryMatch[] {
  const values: MonetaryMatch[] = [];
  const regex = /\d{1,3}(?:\.\d{3})*,\d{2}/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    values.push({
      raw: match[0],
      cents: parseBrlCents(match[0]),
      index: match.index,
    });
  }
  return values;
}

function findLabeledTotalCents(foldedText: string): number | null {
  const labels = [
    'VALOR TOTAL DA NOTA',
    'VALOR TOTAL DA NFS-E',
    'VALOR DOS SERVICOS',
    'VALOR LIQUIDO',
    'VALOR TOTAL DOS SERVICOS',
    'TOTAL DA NOTA',
    'VALOR TOTAL',
  ];
  for (const label of labels) {
    let searchFrom = 0;
    while (searchFrom < foldedText.length) {
      const index = foldedText.indexOf(label, searchFrom);
      if (index < 0) break;
      const window = foldedText.slice(
        index + label.length,
        index + label.length + 140,
      );
      const values = findMonetaryValues(window);
      if (values[0]) return values[0].cents;
      searchFrom = index + label.length;
    }
  }
  return null;
}

function extractIssuerName(
  foldedText: string,
  issuerText: string,
  issuerNames: string[],
): string | null {
  const labelRegex =
    /(?:NOME EMPRESARIAL|RAZAO SOCIAL|NOME FANTASIA|NOME)\s*[:\-]\s*([^\n\r]{2,200})/g;
  for (const source of [issuerText, foldedText]) {
    let match: RegExpExecArray | null;
    while ((match = labelRegex.exec(source)) !== null) {
      const raw = match[1] ?? '';
      const cleaned = raw
        .split(
          /\b(?:CNPJ|CPF|INSCRICAO|ENDERECO|MUNICIPIO|TELEFONE|EMAIL|CEP)\b/,
        )[0]
        ?.replace(/^[\s:.\-]+|[\s:;.\-]+$/g, '')
        .trim();
      if (cleaned && cleaned.length >= 2) return cleaned;
    }
  }

  for (const name of issuerNames) {
    const normalized = normalizeCompanyName(name);
    if (normalized && issuerText.includes(normalized)) {
      return name.trim();
    }
  }

  const lines = issuerText
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  for (const line of lines) {
    if (
      /^(PRESTADOR|EMITENTE|FORNECEDOR|CNPJ|CPF|ENDERECO|RUA|AVENIDA|CEP|TELEFONE|EMAIL)/.test(
        line,
      )
    ) {
      continue;
    }
    const letters = line.replace(/[^A-Z]/g, '');
    if (letters.length >= 3 && !/\d{6,}/.test(line)) {
      return line.slice(0, 180).trim();
    }
  }
  return null;
}

function nameMatchesInText(candidate: string, text: string): boolean {
  const normalizedCandidate = normalizeCompanyName(candidate);
  if (!normalizedCandidate) return false;
  const normalizedText = normalizeCompanyName(text);
  if (!normalizedText) return false;
  if (
    normalizedText === normalizedCandidate ||
    normalizedText.includes(` ${normalizedCandidate} `) ||
    ` ${normalizedText} `.includes(` ${normalizedCandidate} `)
  ) {
    return true;
  }

  const expectedTokens = significantNameTokens(candidate);
  if (expectedTokens.length === 0) return false;
  const textTokens = new Set(normalizedText.split(' ').filter(Boolean));
  const matched = expectedTokens.filter((token) => textTokens.has(token));
  if (matched.length === 0) return false;
  const first = expectedTokens[0];
  const last = expectedTokens[expectedTokens.length - 1];
  const firstLastPresent =
    first !== undefined &&
    last !== undefined &&
    textTokens.has(first) &&
    textTokens.has(last);
  return firstLastPresent && matched.length / expectedTokens.length >= 0.8;
}

function unreadableChecks(expected: NfePdfValidationExpected): NfeChecks {
  const make = (expectedValue: string | null): NfeCheckResult => ({
    passed: false,
    expected: expectedValue,
    found: null,
    message: NFE_UNREADABLE_MESSAGE,
  });
  return {
    issuerName: make(expected.expectedIssuerName),
    issuerCnpj: make(expected.issuerCnpj),
    takerCnpj: make(expected.takerCnpj),
    totalValue: make(formatBrlCents(expected.expectedTotalCents)),
  };
}

function unreadableResult(
  expected: NfePdfValidationExpected,
): NfePdfValidationResult {
  return {
    autoCheckStatus: 'UNREADABLE',
    checks: unreadableChecks(expected),
    extractedIssuerName: null,
    extractedIssuerCnpj: null,
    extractedTakerCnpj: null,
    extractedTotalCents: null,
  };
}

export function assertValidNfePdfFile(input: {
  buffer: Buffer;
  filename: string;
  mimeType: string;
}): void {
  if (input.mimeType !== 'application/pdf') {
    throw new HttpError(
      400,
      'INVALID_FILE_TYPE',
      'Envie apenas arquivos PDF (application/pdf).',
    );
  }
  if (extname(input.filename).toLowerCase() !== '.pdf') {
    throw new HttpError(
      400,
      'INVALID_FILE_TYPE',
      'O arquivo deve ter extensão .pdf.',
    );
  }
  if (input.buffer.length === 0) {
    throw new HttpError(400, 'INVALID_FILE_TYPE', 'O arquivo enviado está vazio.');
  }
  if (input.buffer.length > NFE_PDF_MAX_BYTES) {
    throw new HttpError(
      400,
      'INVALID_FILE_TYPE',
      'O PDF deve ter no máximo 10 MB.',
    );
  }
  if (
    input.buffer.length < PDF_MAGIC.length ||
    !input.buffer.subarray(0, PDF_MAGIC.length).equals(PDF_MAGIC)
  ) {
    throw new HttpError(
      400,
      'INVALID_FILE_TYPE',
      'O conteúdo do arquivo não é um PDF válido.',
    );
  }
}

export async function validateNfePdfContent(
  buffer: Buffer,
  expected: NfePdfValidationExpected,
): Promise<NfePdfValidationResult> {
  let rawText: string | null = null;
  try {
    const document = await getDocumentProxy(new Uint8Array(buffer));
    const parsed = await extractText(document, { mergePages: true });
    rawText = parsed.text ?? '';
  } catch {
    rawText = null;
  }

  if (rawText === null) {
    return unreadableResult(expected);
  }

  const normalizedText = rawText
    .replace(/\u0000/g, ' ')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');
  const alphanumericCount = normalizedText.match(/[\p{L}\p{N}]/gu)?.length ?? 0;
  if (alphanumericCount < 20) {
    return unreadableResult(expected);
  }

  const foldedText = fold(normalizedText);
  const headingEvents = findHeadingEvents(foldedText);
  const issuerSections = findSections(foldedText, ISSUER_HEADINGS, headingEvents);
  const takerSections = findSections(foldedText, TAKER_HEADINGS, headingEvents);
  const issuerText = sectionText(foldedText, issuerSections);
  const takerText = sectionText(foldedText, takerSections);
  const outsideTakerText = removeSections(foldedText, takerSections);

  const validCnpjs = [...new Set(findValidCnpjStrings(foldedText))];
  const issuerSectionCnpjs = [...new Set(findValidCnpjStrings(issuerText))];
  const takerSectionCnpjs = [...new Set(findValidCnpjStrings(takerText))];

  const expectedTakerCnpj =
    expected.takerCnpj && isValidCnpj(expected.takerCnpj)
      ? onlyDigits(expected.takerCnpj)
      : null;
  const expectedIssuerCnpj =
    expected.issuerCnpj && isValidCnpj(expected.issuerCnpj)
      ? onlyDigits(expected.issuerCnpj)
      : null;

  // Check 1: taker CNPJ.
  let foundTakerCnpj: string | null = takerSectionCnpjs[0] ?? null;
  if (!foundTakerCnpj) {
    if (expectedTakerCnpj && validCnpjs.includes(expectedTakerCnpj)) {
      foundTakerCnpj = expectedTakerCnpj;
    } else {
      foundTakerCnpj = validCnpjs[0] ?? null;
    }
  }
  let takerCheck: NfeCheckResult;
  if (!expectedTakerCnpj) {
    takerCheck = {
      passed: false,
      expected: null,
      found: foundTakerCnpj,
      message:
        'CNPJ da empresa (Tomador) não configurado em Configurações → Geral.',
    };
  } else {
    const passed = foundTakerCnpj === expectedTakerCnpj;
    takerCheck = {
      passed,
      expected: expectedTakerCnpj,
      found: foundTakerCnpj,
      message: passed
        ? 'CNPJ do Tomador confere com a empresa configurada.'
        : `CNPJ do Tomador divergente. Esperado: ${formatCnpjDisplay(
            expectedTakerCnpj,
          )} · Encontrado: ${
            foundTakerCnpj
              ? formatCnpjDisplay(foundTakerCnpj)
              : 'não encontrado no PDF'
          }.`,
    };
  }

  // Check 2: issuer CNPJ.
  const excludeTakerCnpj =
    expectedTakerCnpj && expectedTakerCnpj !== expectedIssuerCnpj
      ? expectedTakerCnpj
      : null;
  const issuerCandidates = issuerSectionCnpjs.filter(
    (cnpj) => cnpj !== excludeTakerCnpj,
  );
  let foundIssuerCnpj: string | null = issuerCandidates[0] ?? null;
  if (!foundIssuerCnpj) {
    foundIssuerCnpj =
      validCnpjs.find(
        (cnpj) => cnpj !== excludeTakerCnpj && cnpj !== foundTakerCnpj,
      ) ?? null;
  }
  let issuerCnpjCheck: NfeCheckResult;
  if (!expectedIssuerCnpj) {
    issuerCnpjCheck = {
      passed: false,
      expected: null,
      found: foundIssuerCnpj,
      message: 'Seu cadastro no PortalONE não possui CNPJ informado.',
    };
  } else {
    const passed = foundIssuerCnpj === expectedIssuerCnpj;
    issuerCnpjCheck = {
      passed,
      expected: expectedIssuerCnpj,
      found: foundIssuerCnpj,
      message: passed
        ? 'CNPJ do Emissor confere com seu cadastro.'
        : `CNPJ do Emissor divergente. Esperado: ${formatCnpjDisplay(
            expectedIssuerCnpj,
          )} · Encontrado: ${
            foundIssuerCnpj
              ? formatCnpjDisplay(foundIssuerCnpj)
              : 'não encontrado no PDF'
          }.`,
    };
  }

  // Check 3: issuer name.
  const extractedIssuerName = extractIssuerName(
    foldedText,
    issuerText,
    expected.issuerNames,
  );
  const expectedIssuerName =
    expected.expectedIssuerName?.trim() ||
    expected.issuerNames.find((name) => name.trim())?.trim() ||
    null;
  let issuerNameCheck: NfeCheckResult;
  if (!expectedIssuerName) {
    issuerNameCheck = {
      passed: false,
      expected: null,
      found: extractedIssuerName,
      message: 'Nome do Emissor não informado no seu cadastro no PortalONE.',
    };
  } else {
    const passed = expected.issuerNames.some(
      (candidate) =>
        nameMatchesInText(candidate, issuerText) ||
        nameMatchesInText(candidate, outsideTakerText),
    );
    issuerNameCheck = {
      passed,
      expected: expectedIssuerName,
      found: extractedIssuerName,
      message: passed
        ? 'Nome do Emissor confere com seu cadastro.'
        : `Nome do Emissor divergente. Esperado: ${expectedIssuerName} · Encontrado: ${
            extractedIssuerName ?? 'não encontrado no PDF'
          }.`,
    };
  }

  // Check 4: total value.
  const labeledTotalCents = findLabeledTotalCents(foldedText);
  const monetaryValues = findMonetaryValues(foldedText);
  const fallbackTotalCents =
    monetaryValues.length > 0
      ? Math.max(...monetaryValues.map((value) => value.cents))
      : null;
  const foundTotalCents = labeledTotalCents ?? fallbackTotalCents;
  const totalPassed = foundTotalCents === expected.expectedTotalCents;
  const totalCheck: NfeCheckResult = {
    passed: totalPassed,
    expected: formatBrlCents(expected.expectedTotalCents),
    found: formatBrlCents(foundTotalCents),
    message: totalPassed
      ? 'Valor Total confere com o esperado.'
      : `Valor Total divergente. Esperado: ${formatBrlCents(
          expected.expectedTotalCents,
        )} · Encontrado: ${
          foundTotalCents !== null
            ? formatBrlCents(foundTotalCents)
            : 'não encontrado no PDF'
        }.`,
  };

  const checks: NfeChecks = {
    issuerName: issuerNameCheck,
    issuerCnpj: issuerCnpjCheck,
    takerCnpj: takerCheck,
    totalValue: totalCheck,
  };
  const allPassed = Object.values(checks).every((check) => check.passed);

  return {
    autoCheckStatus: allPassed ? 'MATCHED' : 'DIVERGENT',
    checks,
    extractedIssuerName,
    extractedIssuerCnpj: foundIssuerCnpj,
    extractedTakerCnpj: foundTakerCnpj,
    extractedTotalCents: foundTotalCents,
  };
}
