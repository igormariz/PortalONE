export const DATE_RECENTLY_CHANGED_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

const SAO_PAULO_DATE_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function toSaoPauloDateKey(value: Date | string): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return '';
  const parts = SAO_PAULO_DATE_FORMATTER.formatToParts(date);
  const year = parts.find((part) => part.type === 'year')?.value ?? '';
  const month = parts.find((part) => part.type === 'month')?.value ?? '';
  const day = parts.find((part) => part.type === 'day')?.value ?? '';
  return `${year}-${month}-${day}`;
}

export function isDateRecentlyChanged(
  dateChangedAt: Date | string | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!dateChangedAt) return false;
  const changedAt =
    typeof dateChangedAt === 'string' ? new Date(dateChangedAt) : dateChangedAt;
  if (Number.isNaN(changedAt.getTime())) return false;
  const elapsed = now.getTime() - changedAt.getTime();
  return elapsed >= 0 && elapsed <= DATE_RECENTLY_CHANGED_WINDOW_MS;
}
