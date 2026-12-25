import { SINGLE_EVENT_LINE_MESSAGE } from '@portalone/shared';
import { HttpError } from './http-error.js';

/**
 * Event line selection is exclusive in Lead and Event writes.
 * Validate in services as well as Zod so internal callers and legacy payloads
 * cannot persist more than one line (even after deduplicating repeated IDs).
 */
export function assertSingleEventLineSelection(
  ids: readonly string[] | null | undefined,
): void {
  if (!ids || ids.length === 0) {
    return;
  }

  const uniqueIds = new Set(ids);
  if (ids.length > 1 || uniqueIds.size > 1) {
    throw new HttpError(
      400,
      'INVALID_EVENT_LINES',
      SINGLE_EVENT_LINE_MESSAGE,
    );
  }
}
