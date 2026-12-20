import { describe, expect, it } from 'vitest';
import { parseShareTargetFromSearch } from './smartCapture';

describe('Smart Capture — Share Target Parser', () => {
  it('parses title, text, and url cleanly without duplicating identical fields', () => {
    expect(
      parseShareTargetFromSearch(
        '?share_title=Aula+de+Direito&share_text=Resumo+do+video&share_url=https%3A%2F%2Fyoutu.be%2Fabc123'
      )
    ).toBe('Aula de Direito\nResumo do video\nhttps://youtu.be/abc123');

    // Avoid duplicating URL when Android already embeds URL inside share_text
    expect(
      parseShareTargetFromSearch(
        '?share_text=Confira+https%3A%2F%2Fexample.com&share_url=https%3A%2F%2Fexample.com'
      )
    ).toBe('Confira https://example.com');

    expect(parseShareTargetFromSearch('')).toBeNull();
  });
});
