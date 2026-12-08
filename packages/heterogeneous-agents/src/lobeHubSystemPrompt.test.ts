import { describe, expect, it } from 'vitest';

import {
  buildHeterogeneousSystemPrompt,
  lobeHubIdentityPrompt,
  remoteViewerFilePrompt,
  shareVisitorContextPrompt,
} from './lobeHubSystemPrompt';

describe('buildHeterogeneousSystemPrompt', () => {
  it("tells an ordinary run where it runs and how to show files, then the agent's core instruction", () => {
    expect(
      buildHeterogeneousSystemPrompt('claude-code', { systemRole: '  Answer in Chinese.\n' }),
    ).toBe(`${lobeHubIdentityPrompt}\n\n${remoteViewerFilePrompt}\n\nAnswer in Chinese.`);
  });

  it('keeps the identity line and file rule for an agent without a core instruction', () => {
    const base = `${lobeHubIdentityPrompt}\n\n${remoteViewerFilePrompt}`;
    expect(buildHeterogeneousSystemPrompt('claude-code')).toBe(base);
    expect(buildHeterogeneousSystemPrompt('claude-code', { systemRole: '   ' })).toBe(base);
  });

  it('tells every run to upload files instead of pasting local paths', () => {
    expect(remoteViewerFilePrompt).toContain('lh file upload <path> --json');
    expect(remoteViewerFilePrompt).toContain('![short description](url)');
  });

  it('sends nothing to an agent that runs on its own system prompt alone', () => {
    expect(buildHeterogeneousSystemPrompt('codex', { systemRole: 'Answer.' })).toBeUndefined();
  });
});

describe('shareVisitorContextPrompt', () => {
  it('says the writer is a visitor, not the owner, and how to deliver files', () => {
    expect(shareVisitorContextPrompt).toContain('not the owner of this machine');
    expect(shareVisitorContextPrompt).toContain('lh work create --file <path>');
  });
});
