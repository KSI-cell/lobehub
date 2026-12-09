import { describe, expect, it } from 'vitest';

import { getTurnStartCacheGapMs, isPromptCacheCold } from './promptCache';

const NOW = 1_000_000_000;
const MINUTE = 60_000;

describe('getTurnStartCacheGapMs', () => {
  it('measures the idle gap from the latest earlier assistant activity', () => {
    const messages = [
      { createdAt: NOW - 30 * MINUTE, role: 'user' },
      { createdAt: NOW - 29 * MINUTE, role: 'assistant', updatedAt: NOW - 20 * MINUTE },
      { createdAt: NOW - 19 * MINUTE, role: 'tool' },
      { createdAt: NOW - 18 * MINUTE, role: 'assistant', updatedAt: NOW - 12 * MINUTE },
      { createdAt: NOW, role: 'user' },
    ];

    expect(getTurnStartCacheGapMs(messages, NOW)).toBe(12 * MINUTE);
  });

  it('ignores user and tool timestamps, which do not touch the cache', () => {
    const messages = [
      { createdAt: NOW - 10 * MINUTE, role: 'assistant' },
      { createdAt: NOW - MINUTE, role: 'tool' },
      { createdAt: NOW, role: 'user' },
    ];

    expect(getTurnStartCacheGapMs(messages, NOW)).toBe(10 * MINUTE);
  });

  it('skips steps after the turn has its first reply', () => {
    // Mid-run: the runtime appends assistant rows without timestamps, and its own calls keep
    // the cache warm, so the gap since the previous turn must not count.
    const messages = [
      { createdAt: NOW - 30 * MINUTE, role: 'assistant' },
      { createdAt: NOW - 20 * MINUTE, role: 'user' },
      { role: 'assistant' },
      { role: 'tool' },
    ];

    expect(getTurnStartCacheGapMs(messages, NOW)).toBeUndefined();
  });

  it('reads Date and ISO timestamps, and assistant groups', () => {
    expect(
      getTurnStartCacheGapMs(
        [{ createdAt: new Date(NOW - 7 * MINUTE), role: 'assistantGroup' }, { role: 'user' }],
        NOW,
      ),
    ).toBe(7 * MINUTE);
    expect(
      getTurnStartCacheGapMs(
        [
          { createdAt: new Date(NOW - 3 * MINUTE).toISOString(), role: 'assistant' },
          { role: 'user' },
        ],
        NOW,
      ),
    ).toBe(3 * MINUTE);
  });

  it('returns undefined without a user message or a timestamped earlier reply', () => {
    expect(getTurnStartCacheGapMs([{ createdAt: NOW, role: 'user' }], NOW)).toBeUndefined();
    expect(getTurnStartCacheGapMs([{ role: 'assistant' }, { role: 'user' }], NOW)).toBeUndefined();
    expect(
      getTurnStartCacheGapMs([{ createdAt: NOW - 10 * MINUTE, role: 'assistant' }], NOW),
    ).toBeUndefined();
  });

  it('clamps clock skew to zero', () => {
    expect(
      getTurnStartCacheGapMs(
        [{ createdAt: NOW + MINUTE, role: 'assistant' }, { role: 'user' }],
        NOW,
      ),
    ).toBe(0);
  });
});

describe('isPromptCacheCold', () => {
  it('is cold only for a gap strictly longer than the TTL', () => {
    expect(isPromptCacheCold(5 * MINUTE + 1, 5 * MINUTE)).toBe(true);
    expect(isPromptCacheCold(5 * MINUTE, 5 * MINUTE)).toBe(false);
    expect(isPromptCacheCold(undefined, 5 * MINUTE)).toBe(false);
  });
});
