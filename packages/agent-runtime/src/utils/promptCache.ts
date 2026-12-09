const toEpochMs = (value: unknown): number | undefined => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'string') {
    const time = Date.parse(value);
    return Number.isFinite(time) ? time : undefined;
  }
  return undefined;
};

const LLM_RESPONSE_ROLES = new Set(['assistant', 'assistantGroup']);

/**
 * Milliseconds the conversation sat idle before the current turn, measured only on the turn's
 * first LLM call.
 *
 * Use when:
 * - Deciding whether a turn starts on an expired prompt cache, by comparing the gap with the
 *   model's cache TTL.
 *
 * Expects:
 * - `messages` carry `createdAt` / `updatedAt` as epoch ms, `Date` or ISO strings on persisted
 *   rows. Assistant rows the runtime appends in memory during a run carry no timestamps.
 *
 * Returns:
 * - `undefined` once the turn has an assistant reply after its latest user message: the run's
 *   own LLM calls keep the cache warm, and their in-memory rows have no timestamps to measure.
 * - Otherwise `now` minus the latest `createdAt` / `updatedAt` of any earlier assistant message.
 *   Each one is an LLM request that refreshed the cache TTL; taking the later stamp biases toward
 *   a warm verdict, so a stale reading only skips an early compression.
 * - `undefined` when no earlier assistant message has a timestamp (first turn, legacy rows).
 */
export const getTurnStartCacheGapMs = (
  messages: ReadonlyArray<{ createdAt?: unknown; role?: string; updatedAt?: unknown }>,
  now: number,
): number | undefined => {
  let lastUserIndex = -1;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i]?.role === 'user') {
      lastUserIndex = i;
      break;
    }
  }
  if (lastUserIndex < 0) return;

  for (let i = lastUserIndex + 1; i < messages.length; i++) {
    if (LLM_RESPONSE_ROLES.has(messages[i]?.role ?? '')) return;
  }

  let lastActivityAt: number | undefined;
  for (let i = 0; i < lastUserIndex; i++) {
    const message = messages[i];
    if (!LLM_RESPONSE_ROLES.has(message?.role ?? '')) continue;

    for (const stamp of [toEpochMs(message.createdAt), toEpochMs(message.updatedAt)]) {
      if (stamp !== undefined && (lastActivityAt === undefined || stamp > lastActivityAt)) {
        lastActivityAt = stamp;
      }
    }
  }

  return lastActivityAt === undefined ? undefined : Math.max(0, now - lastActivityAt);
};

/** Whether the prompt cache has expired: a measured gap strictly longer than the TTL. */
export const isPromptCacheCold = (gapMs: number | undefined, cacheTtlMs: number): boolean =>
  gapMs !== undefined && gapMs > cacheTtlMs;
