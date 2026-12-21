import { describe, expect, it } from 'vitest';
import {
  audioToStructuredNoteWithAi,
  generateGeminiMultimodal,
  MAX_MULTIMODAL_BYTES,
  summarizePdfBlobWithAi,
} from './multimodalService';

describe('Phase 5 Multimodal AI Service', () => {
  it('blocks multimodal calls when privacyBlocked is true', async () => {
    const tiny = new Blob(['test'], { type: 'audio/webm' });
    await expect(audioToStructuredNoteWithAi(tiny, 'audio/webm', true)).rejects.toMatchObject({
      code: 'PRIVACY_BLOCKED',
    });
    await expect(summarizePdfBlobWithAi(tiny, 'doc.pdf', true)).rejects.toMatchObject({
      code: 'PRIVACY_BLOCKED',
    });
  });

  it('rejects files larger than 18 MB cleanly', async () => {
    const fakeLargeBlob = { size: MAX_MULTIMODAL_BYTES + 1024, type: 'application/pdf' } as Blob;
    await expect(
      generateGeminiMultimodal({
        blob: fakeLargeBlob,
        mimeType: 'application/pdf',
        systemPrompt: 's',
        userPrompt: 'u',
      })
    ).rejects.toMatchObject({ code: 'PROVIDER_ERROR' });
  });

  it('requires Gemini provider and API key with clear error codes', async () => {
    const tiny = new Blob(['hello'], { type: 'image/png' });
    await expect(
      generateGeminiMultimodal({
        blob: tiny,
        mimeType: 'image/png',
        systemPrompt: 's',
        userPrompt: 'u',
        configOverride: { provider: 'openai', apiKey: 'sk-test', model: 'gpt-4o-mini' },
      })
    ).rejects.toMatchObject({ code: 'PROVIDER_ERROR' });

    await expect(
      generateGeminiMultimodal({
        blob: tiny,
        mimeType: 'image/png',
        systemPrompt: 's',
        userPrompt: 'u',
        configOverride: { provider: 'gemini', apiKey: '', model: 'gemini-2.5-flash' },
      })
    ).rejects.toMatchObject({ code: 'MISSING_KEY' });
  });
});
