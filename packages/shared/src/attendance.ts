/**
 * Utilitários puros para a lista de presença de etapas.
 * O atraso é sempre calculado entre o início real da etapa (`startedAt`) e o
 * instante da marcação de presença (`attendanceMarkedAt`), ambos timestamps
 * absolutos com fuso, sem depender do fuso local do servidor/navegador.
 */
export function computeAttendanceLateMinutes(
  stageStartedAt: Date | string | null | undefined,
  attendanceMarkedAt: Date | string | null | undefined,
): number {
  if (!stageStartedAt || !attendanceMarkedAt) return 0;
  const startedAtMs =
    stageStartedAt instanceof Date
      ? stageStartedAt.getTime()
      : Date.parse(stageStartedAt);
  const markedAtMs =
    attendanceMarkedAt instanceof Date
      ? attendanceMarkedAt.getTime()
      : Date.parse(attendanceMarkedAt);
  if (!Number.isFinite(startedAtMs) || !Number.isFinite(markedAtMs)) return 0;
  if (markedAtMs <= startedAtMs) return 0;
  return Math.max(0, Math.floor((markedAtMs - startedAtMs) / 60_000));
}

export function computeAttendanceLateInfo(
  stageStartedAt: Date | string | null | undefined,
  attendanceMarkedAt: Date | string | null | undefined,
  attendanceStatus: string | null | undefined,
): { isLate: boolean; lateMinutes: number } {
  if (attendanceStatus !== 'PRESENT') {
    return { isLate: false, lateMinutes: 0 };
  }
  const lateMinutes = computeAttendanceLateMinutes(
    stageStartedAt,
    attendanceMarkedAt,
  );
  return { isLate: lateMinutes >= 1, lateMinutes };
}

export function formatAttendanceLateDuration(lateMinutes: number): string {
  const totalMinutes = Math.max(0, Math.floor(lateMinutes));
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return minutes === 0 ? `${hours}h` : `${hours}h ${minutes}min`;
}

export function formatAttendanceLateLabel(lateMinutes: number): string {
  return `Atrasou ${formatAttendanceLateDuration(lateMinutes)}`;
}

export function isAttendanceStatusAbsent(
  attendanceStatus: string | null | undefined,
): boolean {
  return attendanceStatus === 'ABSENT';
}
