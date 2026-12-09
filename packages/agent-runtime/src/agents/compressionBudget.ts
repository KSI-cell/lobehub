import type { CompressionBudget, GeneralAgentConfig } from '../types';
import { DEFAULT_COLD_CACHE_THRESHOLD_TOKENS } from '../utils/tokenCounter';

type CompressionConfig = GeneralAgentConfig['compressionConfig'];

// Leave 35% of the model window for server-side context engineering (system
// role, knowledge, memories, skills, etc.) and the model's completion. The
// initial 50% threshold still supplies the lower side of the hysteresis band.
const DEFAULT_RECOMPRESSION_THRESHOLD_RATIO = 0.65;

/**
 * Find existing compression summary from messages
 * Looks for MessageGroup with type 'compression' and extracts its content
 */
export const findExistingSummary = (messages: any[]): string | undefined => {
  const compressedGroupSummaries = messages
    .filter(
      (message) =>
        (message.role === 'compressedGroup' || message.messageGroupType === 'compression') &&
        message.content,
    )
    .map((message) => message.content as string);

  if (compressedGroupSummaries.length > 0) return compressedGroupSummaries.join('\n\n');

  // Keep compatibility with the legacy system-message summary representation.
  for (let index = messages.length - 1; index >= 0; index--) {
    const msg = messages[index];
    if (msg.role === 'system' && msg.metadata?.compressionSummary) {
      return msg.content;
    }
  }
  return undefined;
};

/**
 * Use hysteresis after the first compression. A freshly compressed context can
 * sit just below the ordinary threshold; applying the same threshold again
 * makes one small tool result trigger another compression before the model can
 * act on it. Keep the initial threshold conservative, then allow the compressed
 * context to grow to a higher watermark before compressing it again.
 */
export const getCompressionThresholdRatio = (
  config: CompressionConfig,
  messages: any[],
): number | undefined => {
  const initialRatio = config?.thresholdRatio;
  if (!findExistingSummary(messages)) return initialRatio;

  const configuredRecompressionRatio = config?.recompressionThresholdRatio;
  if (configuredRecompressionRatio !== undefined) return configuredRecompressionRatio;

  return Math.max(initialRatio ?? 0, DEFAULT_RECOMPRESSION_THRESHOLD_RATIO);
};

/**
 * Compression budget forwarded with `call_llm`, which evaluates it against the
 * post-Context-Engine payload. `undefined` when compression is disabled. The
 * cold-cache threshold is included only with a known cache TTL.
 */
export const getCompressionBudget = (
  config: CompressionConfig,
  messages: any[],
): CompressionBudget | undefined => {
  if (config?.enabled === false) return undefined;

  const existingSummary = findExistingSummary(messages);
  const thresholdRatio = getCompressionThresholdRatio(config, messages);
  const cacheTtlMs = config?.cacheTtlMs;
  const coldCacheThresholdTokens =
    config?.coldCacheThresholdTokens ?? DEFAULT_COLD_CACHE_THRESHOLD_TOKENS;

  return {
    ...(cacheTtlMs !== undefined &&
      coldCacheThresholdTokens > 0 && { cacheTtlMs, coldCacheThresholdTokens }),
    ...(existingSummary !== undefined && { existingSummary }),
    ...(config?.maxWindowToken !== undefined && { maxWindowToken: config.maxWindowToken }),
    ...(thresholdRatio !== undefined && { thresholdRatio }),
  };
};
