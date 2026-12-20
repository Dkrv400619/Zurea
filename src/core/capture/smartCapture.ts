import {
  AI_PROVIDER_PRESETS,
  AiConfig,
  callAiChat,
  isAiConfigured,
  loadAiConfig,
} from '../ai/aiClient';

export interface VoiceDictationController {
  start: () => void;
  stop: () => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionInstanceLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstanceLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function isVoiceDictationSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

export function createVoiceDictation(callbacks: {
  onFinalText: (chunk: string) => void;
  onInterimText?: (chunk: string) => void;
  onEnd?: () => void;
  onError?: (message: string) => void;
  lang?: string;
}): VoiceDictationController | null {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) return null;

  const rec = new Ctor();
  rec.lang = callbacks.lang || 'pt-BR';
  rec.continuous = true;
  rec.interimResults = true;

  rec.onresult = (event) => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const res = event.results[i];
      const transcript = res?.[0]?.transcript || '';
      if (res?.isFinal) {
        if (transcript.trim()) callbacks.onFinalText(transcript.trim());
      } else {
        interim += transcript;
      }
    }
    callbacks.onInterimText?.(interim.trim());
  };

  rec.onerror = (ev) => {
    const code = ev?.error || 'unknown';
    if (code === 'not-allowed' || code === 'service-not-allowed') {
      callbacks.onError?.('Permissão de microfone negada. Libere o microfone nas configurações do navegador/app.');
    } else if (code === 'no-speech') {
      callbacks.onError?.('Nenhuma fala detectada. Tente falar mais perto do microfone.');
    } else if (code !== 'aborted') {
      callbacks.onError?.(`Erro no reconhecimento de voz (${code}).`);
    }
  };

  rec.onend = () => {
    callbacks.onInterimText?.('');
    callbacks.onEnd?.();
  };

  return {
    start: () => {
      try {
        rec.start();
      } catch {
        // ignore if already started
      }
    },
    stop: () => {
      try {
        rec.stop();
      } catch {
        // ignore
      }
    },
  };
}

/**
 * Compresses an image File into a JPEG base64 string (max 1600px on longest side)
 * for fast, low-bandwidth OCR via Vision AI.
 */
async function imageFileToBase64Jpeg(file: File, maxDim = 1600): Promise<{ base64: string; mimeType: string }> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Falha ao ler a imagem selecionada.'));
    reader.readAsDataURL(file);
  });

  if (typeof Image === 'undefined' || typeof document === 'undefined') {
    const base64 = dataUrl.split(',')[1] || '';
    return { base64, mimeType: file.type || 'image/jpeg' };
  }

  return await new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const ratio = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const w = Math.max(1, Math.round(img.width * ratio));
      const h = Math.max(1, Math.round(img.height * ratio));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({ base64: dataUrl.split(',')[1] || '', mimeType: file.type || 'image/jpeg' });
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      const compressed = canvas.toDataURL('image/jpeg', 0.85);
      resolve({ base64: compressed.split(',')[1] || '', mimeType: 'image/jpeg' });
    };
    img.onerror = () => {
      resolve({ base64: dataUrl.split(',')[1] || '', mimeType: file.type || 'image/jpeg' });
    };
    img.src = dataUrl;
  });
}

const OCR_PROMPT =
  'Extraia todo o texto legível desta imagem (caderno, quadro, documento, print ou livro) em português do Brasil. Organize o resultado de forma limpa e fiel ao original, usando tópicos ou parágrafos quando fizer sentido. Retorne apenas o texto extraído, sem comentários extras.';

/**
 * Extracts text from a photo/image using the user's configured Vision-capable AI provider
 * (Google Gemini, OpenAI, or Ollama Vision).
 */
export async function extractTextFromImage(
  file: File,
  configOverride?: AiConfig
): Promise<string> {
  const cfg = configOverride ?? loadAiConfig();
  if (!isAiConfigured(cfg)) {
    throw new Error(
      'Configure um provedor de IA (ex.: Google Gemini gratuito ou OpenAI) em Configurações → Inteligência IA para usar OCR de fotos.'
    );
  }

  const preset = AI_PROVIDER_PRESETS[cfg.provider];
  const model = cfg.model.trim() || preset.defaultModel;
  const baseUrl = (cfg.baseUrl || preset.defaultBaseUrl).trim().replace(/\/+$/, '');
  const { base64, mimeType } = await imageFileToBase64Jpeg(file);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 40_000);

  try {
    if (cfg.provider === 'gemini') {
      const url = `${baseUrl}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cfg.apiKey.trim())}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                { text: OCR_PROMPT },
                { inlineData: { mimeType, data: base64 } },
              ],
            },
          ],
          generationConfig: { temperature: 0.1 },
        }),
        signal: controller.signal,
      });
      const data = (await res.json().catch(() => ({}))) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        error?: { message?: string };
      };
      if (!res.ok) throw new Error(data.error?.message || `Erro HTTP ${res.status} no OCR Gemini.`);
      const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim();
      if (!text) throw new Error('Nenhum texto legível foi encontrado na imagem.');
      return text;
    }

    if (cfg.provider === 'ollama') {
      const url = `${baseUrl}/api/chat`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          stream: false,
          messages: [{ role: 'user', content: OCR_PROMPT, images: [base64] }],
        }),
        signal: controller.signal,
      });
      const data = (await res.json().catch(() => ({}))) as {
        message?: { content?: string };
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || `Erro HTTP ${res.status} no Ollama Vision.`);
      const text = data.message?.content?.trim();
      if (!text) throw new Error('Nenhum texto legível foi encontrado na imagem.');
      return text;
    }

    if (cfg.provider === 'groq') {
      throw new Error(
        'O provedor Groq padrão não suporta OCR de imagens. Selecione Google Gemini (gratuito) ou OpenAI em Configurações → Inteligência IA.'
      );
    }

    // OpenAI Vision
    const url = `${baseUrl}/chat/completions`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey.trim()}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.1,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: OCR_PROMPT },
              { type: 'image_url', image_url: { url: `data:${mimeType};base64,${base64}` } },
            ],
          },
        ],
      }),
      signal: controller.signal,
    });
    const data = (await res.json().catch(() => ({}))) as {
      choices?: Array<{ message?: { content?: string } }>;
      error?: { message?: string };
    };
    if (!res.ok) throw new Error(data.error?.message || `Erro HTTP ${res.status} no OCR OpenAI.`);
    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) throw new Error('Nenhum texto legível foi encontrado na imagem.');
    return text;
  } finally {
    clearTimeout(timer);
  }
}

export async function structureCaptureWithAi(rawText: string): Promise<string> {
  return await callAiChat([
    {
      role: 'system',
      content:
        'Organize a captura rápida do usuário em português do Brasil (pt-BR) de forma limpa, concisa e estruturada (título curto na primeira linha e tópicos ou tarefas abaixo). Responda apenas com o texto estruturado.',
    },
    { role: 'user', content: rawText.slice(0, 4000) },
  ]);
}

/**
 * Parses Web Share Target query params (`?share_title=...&share_text=...&share_url=...`)
 * when the PWA is invoked from the Android Share Sheet.
 */
export function parseShareTargetFromSearch(search: string): string | null {
  if (!search) return null;
  const params = new URLSearchParams(search);
  const title = (params.get('share_title') || '').trim();
  const text = (params.get('share_text') || '').trim();
  const url = (params.get('share_url') || '').trim();

  const parts: string[] = [];
  if (title) parts.push(title);
  if (text && text !== title && text !== url) parts.push(text);
  if (url && !text.includes(url)) parts.push(url);

  return parts.length > 0 ? parts.join('\n') : null;
}
