import { AI_PROVIDER_PRESETS, AiConfig, loadAiConfig } from './aiClient';
import {
  AiModelTier,
  AiServiceError,
  classifyHttpAiError,
  resolveModelForTier,
} from './aiService';

export const MAX_MULTIMODAL_BYTES = 18 * 1024 * 1024; // 18 MB safe limit for Gemini inlineData

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Não foi possível ler o arquivo binário.'));
    reader.readAsDataURL(blob);
  });
}

export async function generateGeminiMultimodal(params: {
  blob: Blob;
  mimeType: string;
  systemPrompt: string;
  userPrompt: string;
  tier?: AiModelTier;
  privacyBlocked?: boolean;
  configOverride?: AiConfig;
}): Promise<string> {
  if (params.privacyBlocked) {
    throw new AiServiceError(
      'PRIVACY_BLOCKED',
      'IA bloqueada por privacidade nesta nota ou espaço protegido.'
    );
  }

  if (params.blob.size > MAX_MULTIMODAL_BYTES) {
    const mb = (params.blob.size / (1024 * 1024)).toFixed(1);
    throw new AiServiceError(
      'PROVIDER_ERROR',
      `Arquivo muito grande (${mb} MB). O limite para análise multimodal direta é 18 MB.`
    );
  }

  const cfg = params.configOverride ?? loadAiConfig();
  if (cfg.provider !== 'gemini') {
    throw new AiServiceError(
      'PROVIDER_ERROR',
      'A multimodalidade nativa (Áudio, Foto/OCR e PDF) usa a API do Google Gemini. Selecione Google Gemini em Configurações → IA & Integrações.'
    );
  }
  if (!cfg.apiKey.trim()) {
    throw new AiServiceError(
      'MISSING_KEY',
      'Chave de API do Google Gemini não configurada. Acesse Configurações → IA & Integrações.'
    );
  }

  const baseUrl = (cfg.baseUrl || AI_PROVIDER_PRESETS.gemini.defaultBaseUrl)
    .trim()
    .replace(/\/+$/, '');
  const model = resolveModelForTier(cfg, params.tier ?? 'fast');
  const base64 = await blobToBase64(params.blob);

  const url = `${baseUrl}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cfg.apiKey.trim())}`;

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 90_000);

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: params.systemPrompt }] },
        contents: [
          {
            role: 'user',
            parts: [
              {
                inlineData: {
                  mimeType: params.mimeType || params.blob.type || 'application/octet-stream',
                  data: base64,
                },
              },
              { text: params.userPrompt },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.25,
          maxOutputTokens: 3000,
        },
      }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      error?: { message?: string };
    };

    if (!res.ok) {
      throw classifyHttpAiError(res.status, 'Google Gemini', data.error?.message);
    }

    const text = data.candidates?.[0]?.content?.parts
      ?.map((p) => p.text || '')
      .join('')
      .trim();

    if (!text) {
      throw new AiServiceError('PROVIDER_ERROR', 'O Gemini não retornou texto para este arquivo.');
    }
    return text;
  } catch (err) {
    if (err instanceof AiServiceError) throw err;
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new AiServiceError(
        'TIMEOUT',
        'A análise multimodal demorou demais (timeout). Tente com um arquivo menor.'
      );
    }
    throw new AiServiceError(
      'NETWORK_ERROR',
      err instanceof Error ? err.message : 'Falha de rede ao enviar arquivo para o Gemini.'
    );
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * 1. Audio -> Structured Note (Topics + Extracted Tasks, NOT raw transcription)
 */
export async function audioToStructuredNoteWithAi(
  audioBlob: Blob,
  mimeType?: string,
  privacyBlocked = false
): Promise<string> {
  return generateGeminiMultimodal({
    blob: audioBlob,
    mimeType: mimeType || audioBlob.type || 'audio/webm',
    tier: 'fast',
    privacyBlocked,
    systemPrompt:
      'Você transforma gravações de áudio em notas limpas e estruturadas em português do Brasil (Markdown). NÃO faça apenas uma transcrição crua: organize o conteúdo com "# Título objetivo", "## Resumo", "## Pontos Principais" (bullets) e "## Tarefas e Próximas Ações" (usando "- [ ] ..." se houver ações citadas).',
    userPrompt:
      'Ouça atentamente este áudio e gere uma nota estruturada, clara e acionável em Markdown.',
  });
}

/**
 * 2. Smart Photo / OCR -> Formatted Markdown (with Markdown table reconstruction)
 */
export async function imageToFormattedMarkdownWithAi(
  imageBlob: Blob,
  mimeType?: string,
  privacyBlocked = false
): Promise<string> {
  return generateGeminiMultimodal({
    blob: imageBlob,
    mimeType: mimeType || imageBlob.type || 'image/jpeg',
    tier: 'fast',
    privacyBlocked,
    systemPrompt:
      'Você é um especialista em OCR inteligente e estruturação de documentos em português do Brasil. Extraia fielmente todo o texto da imagem (caderno, quadro branco, livro ou print) em Markdown limpo. Se houver tabelas, reconstrua-as como tabelas Markdown reais (| Coluna | ... |). Preserve títulos, listas e números. Não adicione comentários fora do conteúdo extraído.',
    userPrompt:
      'Extraia e formate todo o conteúdo desta imagem em Markdown limpo, reconstruindo tabelas se houver.',
  });
}

/**
 * 3. PDF Fichamento -> Structured Study/Executive Summary
 */
export async function summarizePdfBlobWithAi(
  pdfBlob: Blob,
  fileName: string,
  privacyBlocked = false
): Promise<string> {
  return generateGeminiMultimodal({
    blob: pdfBlob,
    mimeType: 'application/pdf',
    tier: 'fast',
    privacyBlocked,
    systemPrompt:
      'Você faz fichamentos completos e objetivos de documentos PDF em português do Brasil em Markdown limpo. Estruture exatamente com: "## Fichamento: <nome>", "### Ideia Central", "### Pontos Principais" (bullets), "### Conceitos, Artigos ou Dados-Chave" e "### Conclusões / Ações".',
    userPrompt: `Faça o fichamento estruturado deste arquivo PDF chamado "${fileName}".`,
  });
}
