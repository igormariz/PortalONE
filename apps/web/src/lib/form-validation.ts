import { ApiError } from './api';

export type ValidationIssue = {
  fieldId?: string;
  message: string;
};

export type CustomValidation = {
  fieldId?: string;
  message: string;
};

export type CollectFormIssuesOptions = {
  fieldLabels?: Record<string, string>;
  custom?: CustomValidation[];
};

const DEFAULT_FIELD_LABELS: Record<string, string> = {
  name: 'Nome',
  personId: 'Pessoa vinculada',
  cpf: 'CPF',
  cnpj: 'CNPJ',
  tradeName: 'Nome fantasia',
  legalName: 'Razão social',
  email: 'E-mail',
  phone: 'Telefone',
  phones: 'Telefone',
  legalRepCpf: 'CPF do representante legal',
  legalRepEmail: 'E-mail do representante legal',
  legalRepPhone: 'Telefone do representante legal',
  addressStateId: 'Estado',
  addressCityId: 'Cidade',
  addressZipCode: 'CEP',
  addressStreet: 'Rua',
  addressNeighborhood: 'Bairro',
  addressNumber: 'Número',
  eventName: 'Nome do evento',
  eventStartAt: 'Início do evento',
  eventEndAt: 'Término do evento',
  expectedEventAt: 'Data prevista do evento',
  dateFrom: 'Data inicial',
  dateTo: 'Data final',
  birthDate: 'Data de nascimento',
  logisticsDepartureAt: 'Saída do armazém',
  logisticsReturnAt: 'Retorno ao armazém',
  eventTypeId: 'Tipo do evento',
  leadSourceId: 'Origem do lead',
  ownerUserId: 'Produtor responsável',
  clientPersonId: 'Cliente',
  agencyPersonId: 'Assessoria',
  tempClientName: 'Nome temporário do cliente',
  tempClientPhone: 'Telefone temporário do cliente',
  tempClientEmail: 'E-mail temporário do cliente',
  lossReasonId: 'Motivo da perda',
  title: 'Título',
  description: 'Descrição',
  dueAt: 'Prazo',
  slug: 'Identificador',
  password: 'Senha',
  currentPassword: 'Senha atual',
  newPassword: 'Nova senha',
  confirmPassword: 'Confirmação da nova senha',
  roleIds: 'Perfil de acesso',
  venueTypeId: 'Tipo do local',
  venueName: 'Nome do local',
  amountCents: 'Valor',
  file: 'Arquivo',
  activityTitle: 'Título',
  activityDueAt: 'Prazo',
};

export function digitsOnly(value: string): string {
  return value.replace(/\D/g, '');
}

export function isValidCpf(value: string): boolean {
  const digits = digitsOnly(value);

  if (digits.length !== 11 || /^(\d)\1{10}$/.test(digits)) {
    return false;
  }

  const firstCheck = Array.from({ length: 9 }, (_, index) => index).reduce<number>(
    (sum, index) => sum + Number(digits[index]) * (10 - index),
    0,
  );
  const firstDigit = ((firstCheck * 10) % 11) % 10;

  if (firstDigit !== Number(digits[9])) {
    return false;
  }

  const secondCheck = Array.from(
    { length: 10 },
    (_, index) => index,
  ).reduce<number>(
    (sum, index) => sum + Number(digits[index]) * (11 - index),
    0,
  );
  const secondDigit = ((secondCheck * 10) % 11) % 10;

  return secondDigit === Number(digits[10]);
}

export function isValidCnpj(value: string): boolean {
  const digits = digitsOnly(value);

  if (digits.length !== 14 || /^(\d)\1{13}$/.test(digits)) {
    return false;
  }

  const calculateDigit = (length: number): number => {
    let weight = length - 7;
    let sum = 0;

    for (let index = 0; index < length; index += 1) {
      sum += Number(digits[index]) * weight;
      weight -= 1;
      if (weight < 2) weight = 9;
    }

    const remainder = sum % 11;
    return remainder < 2 ? 0 : 11 - remainder;
  };

  return (
    calculateDigit(12) === Number(digits[12]) &&
    calculateDigit(13) === Number(digits[13])
  );
}

export function isValidEmail(value: string): boolean {
  const trimmed = value.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}

export function isValidPhone(value: string): boolean {
  const digits = digitsOnly(value);
  return digits.length === 10 || digits.length === 11;
}

export function htmlHasContent(html: string): boolean {
  if (!html.trim()) return false;
  if (/<(img|table|hr|br)\b/i.test(html)) return true;
  const text = html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > 0;
}

export function labelForField(
  field: string | undefined,
  fieldLabels?: Record<string, string>,
): string {
  if (!field) return 'campo obrigatório';

  const normalized = field
    .replace(/^(body|query|params|payload)\./, '')
    .replace(/\[(\d+)\]/g, '.$1');
  const leaf = normalized.split('.').pop() ?? normalized;

  return (
    fieldLabels?.[field] ??
    fieldLabels?.[normalized] ??
    fieldLabels?.[leaf] ??
    DEFAULT_FIELD_LABELS[leaf] ??
    (leaf
      .replace(/([A-Z])/g, ' $1')
      .replace(/[_-]+/g, ' ')
      .trim()
      .toLowerCase() || 'campo obrigatório')
  );
}

function normalizeLabelText(value: string): string {
  return value
    .replace(/\s*\*\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function elementLabel(
  element: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement,
  fieldLabels?: Record<string, string>,
): string {
  const fromMap = fieldLabels?.[element.name] ?? fieldLabels?.[element.id];
  if (fromMap) return normalizeLabelText(fromMap);

  const labels = 'labels' in element ? element.labels : null;
  const labelText = labels?.[0]?.textContent;
  if (labelText?.trim()) return normalizeLabelText(labelText);

  const ariaLabel = element.getAttribute('aria-label');
  if (ariaLabel?.trim()) return normalizeLabelText(ariaLabel);

  const placeholder = element.getAttribute('placeholder');
  if (placeholder?.trim()) return normalizeLabelText(placeholder);

  return labelForField(element.name || element.id, fieldLabels);
}

function nativeIssue(
  element: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement,
  fieldLabels?: Record<string, string>,
): ValidationIssue | null {
  if (!element.willValidate || element.validity.valid) return null;

  const label = elementLabel(element, fieldLabels);
  const validity = element.validity;
  let message = `Preencha o campo obrigatório: ${label}.`;

  if (validity.valueMissing) {
    message = `Preencha o campo obrigatório: ${label}.`;
  } else if (validity.typeMismatch) {
    message =
      element instanceof HTMLInputElement && element.type === 'email'
        ? `Informe um e-mail válido em ${label}.`
        : `Informe um valor válido em ${label}.`;
  } else if (validity.patternMismatch) {
    message = `O valor de ${label} está em formato inválido.`;
  } else if (validity.tooShort) {
    const minLength =
      element instanceof HTMLInputElement ||
      element instanceof HTMLTextAreaElement
        ? element.minLength
        : 0;
    message = `Preencha ${label} com pelo menos ${minLength} caractere${
      minLength === 1 ? '' : 's'
    }.`;
  } else if (validity.tooLong) {
    message = `Reduza o valor de ${label} para o limite permitido.`;
  } else if (validity.rangeUnderflow || validity.rangeOverflow) {
    message = `Informe um valor dentro da faixa permitida em ${label}.`;
  } else if (validity.badInput || validity.stepMismatch) {
    message = `Informe um valor válido em ${label}.`;
  } else if (validity.customError) {
    message = element.validationMessage || message;
  }

  return {
    fieldId: element.id || element.name || undefined,
    message,
  };
}

function isFormField(
  element: Element,
): element is HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement {
  return (
    element instanceof HTMLInputElement ||
    element instanceof HTMLSelectElement ||
    element instanceof HTMLTextAreaElement
  );
}

export function collectFormIssues(
  form: HTMLFormElement,
  options: CollectFormIssuesOptions = {},
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const fields = Array.from(form.elements).filter(isFormField);

  for (const field of fields) {
    if (
      field.disabled ||
      (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement
        ? field.readOnly
        : false) ||
      (field instanceof HTMLInputElement && field.type === 'hidden')
    ) {
      continue;
    }

    const issue = nativeIssue(field, options.fieldLabels);
    if (issue) issues.push(issue);
  }

  for (const custom of options.custom ?? []) {
    if (!custom.message) continue;
    if (
      custom.fieldId &&
      issues.some((issue) => issue.fieldId === custom.fieldId)
    ) {
      continue;
    }
    issues.push(custom);
  }

  const unique = new Map<string, ValidationIssue>();
  for (const issue of issues) {
    const key = `${issue.fieldId ?? ''}|${issue.message}`;
    if (!unique.has(key)) unique.set(key, issue);
  }

  return [...unique.values()];
}

export function focusFirstInvalidField(
  root: ParentNode | null | undefined,
  issues: ValidationIssue[],
): void {
  if (typeof document === 'undefined') return;

  const scope = root ?? document;
  let target: HTMLElement | null = null;
  const firstFieldId = issues.find((issue) => issue.fieldId)?.fieldId;

  if (firstFieldId) {
    try {
      const escaped = CSS.escape(firstFieldId);
      target =
        scope.querySelector<HTMLElement>(`#${escaped}`) ??
        scope.querySelector<HTMLElement>(`[name="${escaped}"]`);
    } catch {
      target = null;
    }
  }

  if (!target && root instanceof HTMLFormElement) {
    target =
      Array.from(root.elements)
        .filter(isFormField)
        .find((field) => field.willValidate && !field.validity.valid) ?? null;
  }

  if (!target) return;

  let scrollContainer: HTMLElement | null = null;
  let ancestor = target.parentElement;

  while (
    ancestor &&
    ancestor !== document.body &&
    ancestor !== document.documentElement
  ) {
    const style = window.getComputedStyle(ancestor);
    const overflowY = style.overflowY;

    if (
      (overflowY === 'auto' || overflowY === 'scroll') &&
      ancestor.scrollHeight > ancestor.clientHeight + 1
    ) {
      scrollContainer = ancestor;
      break;
    }

    ancestor = ancestor.parentElement;
  }

  if (scrollContainer) {
    const containerRect = scrollContainer.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();
    const targetCenter =
      scrollContainer.scrollTop +
      (targetRect.top - containerRect.top) +
      targetRect.height / 2;
    const nextScrollTop = Math.max(
      0,
      Math.min(
        scrollContainer.scrollHeight - scrollContainer.clientHeight,
        targetCenter - scrollContainer.clientHeight / 2,
      ),
    );

    scrollContainer.scrollTo({ top: nextScrollTop, behavior: 'smooth' });
  } else {
    const targetRect = target.getBoundingClientRect();

    if (targetRect.top < 0 || targetRect.bottom > window.innerHeight) {
      const nextScrollTop = Math.max(
        0,
        window.scrollY +
          targetRect.top -
          window.innerHeight / 2 +
          targetRect.height / 2,
      );
      window.scrollTo({ top: nextScrollTop, behavior: 'smooth' });
    }
  }

  window.setTimeout(() => {
    target?.focus({ preventScroll: true });
  }, 120);
}

function translateApiMessage(message: string, label: string): string {
  const trimmed = message.trim();
  const lower = trimmed.toLowerCase();

  if (lower === 'required' || lower.includes('is required')) {
    return `Preencha o campo obrigatório: ${label}.`;
  }
  if (lower.includes('invalid email') || lower.includes('e-mail inválido')) {
    return `Informe um e-mail válido em ${label}.`;
  }
  if (lower.includes('invalid uuid') || lower.includes('uuid')) {
    return `Selecione uma opção válida em ${label}.`;
  }
  if (
    lower.includes('expected') ||
    lower.includes('invalid input') ||
    lower.includes('invalid_type')
  ) {
    return `Informe um valor válido em ${label}.`;
  }
  if (lower.includes('too small') || lower.includes('too_small')) {
    return `Preencha ${label} com o tamanho mínimo exigido.`;
  }
  if (lower.includes('too big') || lower.includes('too_big')) {
    return `Reduza o valor de ${label} para o limite permitido.`;
  }
  if (
    /^(preencha|informe|selecione|escreva|anexe|cpf|cnpj|e-mail|telefone)\b/i.test(
      trimmed,
    )
  ) {
    return trimmed;
  }

  return label === 'campo obrigatório' ? trimmed : `${label}: ${trimmed}`;
}

function issueFromPathAndMessage(
  path: unknown,
  message: unknown,
  fieldLabels?: Record<string, string>,
): ValidationIssue | null {
  if (typeof message !== 'string' || !message.trim()) return null;
  const field = Array.isArray(path)
    ? path.map(String).join('.')
    : typeof path === 'string'
      ? path
      : undefined;
  const label = labelForField(field, fieldLabels);

  return {
    fieldId: field,
    message: translateApiMessage(message, label),
  };
}

function issuesFromObject(
  value: unknown,
  fieldLabels?: Record<string, string>,
): ValidationIssue[] {
  if (!value || typeof value !== 'object') return [];
  const issues: ValidationIssue[] = [];
  const record = value as Record<string, unknown>;

  if (Array.isArray(record.issues)) {
    for (const item of record.issues) {
      if (item && typeof item === 'object') {
        const issue = item as Record<string, unknown>;
        const parsed = issueFromPathAndMessage(
          issue.path ?? issue.field ?? issue.name,
          issue.message,
          fieldLabels,
        );
        if (parsed) issues.push(parsed);
      }
    }
  }

  if (record.fieldErrors && typeof record.fieldErrors === 'object') {
    for (const [field, messages] of Object.entries(record.fieldErrors)) {
      if (Array.isArray(messages)) {
        for (const message of messages) {
          const parsed = issueFromPathAndMessage(field, message, fieldLabels);
          if (parsed) issues.push(parsed);
        }
      } else if (typeof messages === 'string') {
        const parsed = issueFromPathAndMessage(field, messages, fieldLabels);
        if (parsed) issues.push(parsed);
      }
    }
  }

  if (Array.isArray(record.details)) {
    for (const item of record.details) {
      if (item && typeof item === 'object') {
        const entry = item as Record<string, unknown>;
        const parsed = issueFromPathAndMessage(
          entry.path ?? entry.field,
          entry.message,
          fieldLabels,
        );
        if (parsed) issues.push(parsed);
      }
    }
  } else if (typeof record.details === 'string') {
    issues.push({
      message: translateApiMessage(record.details, 'campo obrigatório'),
    });
  } else if (record.details && typeof record.details === 'object') {
    issues.push(...issuesFromObject(record.details, fieldLabels));
  }

  return issues;
}

function issuesFromMessage(
  message: string,
  fieldLabels?: Record<string, string>,
): ValidationIssue[] {
  const normalized = message.trim();
  if (!normalized) return [];

  const segments = normalized
    .split(/;\s+/)
    .map((segment) => segment.trim())
    .filter(Boolean);
  const issues: ValidationIssue[] = [];

  for (const segment of segments) {
    const match = segment.match(/^([\w.$[\]-]+):\s*(.+)$/);
    if (match) {
      const parsed = issueFromPathAndMessage(match[1], match[2], fieldLabels);
      if (parsed) issues.push(parsed);
    } else {
      issues.push({
        message: translateApiMessage(segment, 'campo obrigatório'),
      });
    }
  }

  return issues;
}

export function extractApiValidationMessages(
  error: unknown,
  fieldLabels?: Record<string, string>,
): ValidationIssue[] {
  if (error instanceof ApiError) {
    const issues: ValidationIssue[] = [];
    if (error.payload) {
      issues.push(...issuesFromObject(error.payload, fieldLabels));
    }
    if (issues.length === 0) {
      issues.push(...issuesFromMessage(error.message, fieldLabels));
    }
    return issues;
  }

  if (!error || typeof error !== 'object') return [];
  const issues = issuesFromObject(error, fieldLabels);
  const message = (error as { message?: unknown }).message;
  if (issues.length === 0 && typeof message === 'string') {
    return issuesFromMessage(message, fieldLabels);
  }
  return issues;
}

export function isValidationApiError(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.status === 400 ||
      error.status === 422 ||
      error.code === 'VALIDATION_ERROR')
  );
}
