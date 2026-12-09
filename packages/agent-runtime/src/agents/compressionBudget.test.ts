import { describe, expect, it } from 'vitest';

import { getCompressionBudget, getCompressionThresholdRatio } from './compressionBudget';

const summary = { content: 'Summary', role: 'compressedGroup' };

describe('getCompressionBudget', () => {
  it('returns undefined when compression is disabled', () => {
    expect(getCompressionBudget({ cacheTtlMs: 300_000, enabled: false }, [])).toBeUndefined();
  });

  it('adds the default cold-cache threshold with a known cache TTL', () => {
    expect(getCompressionBudget({ cacheTtlMs: 300_000, maxWindowToken: 200_000 }, [])).toEqual({
      cacheTtlMs: 300_000,
      coldCacheThresholdTokens: 80_000,
      maxWindowToken: 200_000,
    });
  });

  it('omits the cold-cache threshold without a TTL or when set to 0', () => {
    expect(getCompressionBudget({ maxWindowToken: 200_000 }, [])).toEqual({
      maxWindowToken: 200_000,
    });
    expect(getCompressionBudget({ cacheTtlMs: 300_000, coldCacheThresholdTokens: 0 }, [])).toEqual(
      {},
    );
  });

  it('carries the existing summary and the recompression ratio', () => {
    expect(getCompressionBudget({ thresholdRatio: 0.5 }, [summary])).toEqual({
      existingSummary: 'Summary',
      thresholdRatio: 0.65,
    });
  });
});

describe('getCompressionThresholdRatio', () => {
  it('keeps the initial ratio before any compression', () => {
    expect(getCompressionThresholdRatio({ thresholdRatio: 0.5 }, [])).toBe(0.5);
  });

  it('prefers a configured recompression ratio after a compression', () => {
    expect(
      getCompressionThresholdRatio({ recompressionThresholdRatio: 0.7, thresholdRatio: 0.5 }, [
        summary,
      ]),
    ).toBe(0.7);
  });
});
