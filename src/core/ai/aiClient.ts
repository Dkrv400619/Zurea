export type AiProviderId = 'gemini' | 'openai' | 'groq' | 'ollama';

export interface AiConfig {
  enabled?: boolean;
  provider: AiProviderId;
  apiKey: string;
  model: string;
  /** Optional heavier/reasoning model used for deep synthesis, multi-note summaries & RAG chat */
  proModel?: string;
  baseUrl?: string;
  temperature?: number;
}

export interface AiMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface AiTestResult {
  ok: boolean;
  latencyMs: number;
  reply?: string;
  error?: string;
}

export const AI_PROVIDER_PRESETS: Record<
  AiProviderId,
  {
    label: string;
    requiresKey: boolean;
    defaultModel: string;
    defaultProModel: string;
    suggestedModels: string[];
    defaultBaseUrl: string;
    keyHint: string;
    docsUrl: string;
  }
> = {
  gemini: {
    label: 'Google Gemini',
    requiresKey: true,
    defaultModel: 'gemini-2.5-flash',
    defaultProModel: 'gemini-2.5-pro',
    suggestedModels: ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-2.5-pro'],
    defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    keyHint: 'AIza...',
    docsUrl: 'https://aistudio.google.com/apikey',
  },
  openai: {
    label: 'OpenAI',
    requiresKey: true,
    defaultModel: 'gpt-4o-mini',
    defaultProModel: 'gpt-4o',
    suggestedModels: ['gpt-4o-mini', 'gpt-4.1-mini', 'gpt-4o'],
    defaultBaseUrl: 'https://api.openai.com/v1',
    keyHint: 'sk-...',
    docsUrl: 'https://platform.openai.com/api-keys',
  },
  groq: {
    label: 'Groq (Ultrarrápido)',
    requiresKey: true,
    defaultModel: 'llama-3.1-8b-instant',
    defaultProModel: 'llama-3.3-70b-versatile',
    suggestedModels: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'mixtral-8x7b-32768'],
    defaultBaseUrl: 'https://api.groq.com/openai/v1',
    keyHint: 'gsk_...',
    docsUrl: 'https://console.groq.com/keys',
  },
  ollama: {
    label: 'Ollama (Local / Privado)',
    requiresKey: false,
    defaultModel: 'llama3.2',
    defaultProModel: 'llama3.2',
    suggestedModels: ['llama3.2', 'qwen2.5:7b', 'gemma2:9b', 'mistral'],
    defaultBaseUrl: 'http://localhost:11434',
    keyHint: '(não precisa de chave)',
    docsUrl: 'https://ollama.com',
  },
};

const STORAGE_AI_CONFIG_KEY = 'zurea_ai_config_v1';

export const DEFAULT_AI_CONFIG: AiConfig = {
  enabled: true,
  provider: 'gemini',
  apiKey: '',
  model: AI_PROVIDER_PRESETS.gemini.defaultModel,
  baseUrl: AI_PROVIDER_PRESETS.gemini.defaultBaseUrl,
  temperature: 0.4,
};

export function loadAiConfig(): AiConfig {
  try {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_AI_CONFIG };
    const raw = localStorage.getItem(STORAGE_AI_CONFIG_KEY);
    if (!raw) return { ...DEFAULT_AI_CONFIG };
    const parsed = JSON.parse(raw) as Partial<AiConfig>;
    const provider: AiProviderId =
      parsed.provider && parsed.provider in AI_PROVIDER_PRESETS ? parsed.provider : 'gemini';
    const preset = AI_PROVIDER_PRESETS[provider];
    return {
      enabled: parsed.enabled !== false,
      provider,
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
      model: typeof parsed.model === 'string' && parsed.model.trim() ? parsed.model.trim() : preset.defaultModel,
      proModel:
        typeof parsed.proModel === 'string' && parsed.proModel.trim()
          ? parsed.proModel.trim()
          : preset.defaultProModel,
      baseUrl:
        typeof parsed.baseUrl === 'string' && parsed.baseUrl.trim()
          ? parsed.baseUrl.trim().replace(/\/+$/, '')
          : preset.defaultBaseUrl,
      temperature: typeof parsed.temperature === 'number' ? parsed.temperature : 0.4,
    };
  } catch {
    return { ...DEFAULT_AI_CONFIG };
  }
}

export function saveAiConfig(config: AiConfig): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(STORAGE_AI_CONFIG_KEY, JSON.stringify(config));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('zurea:ai-config-changed'));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function isAiConfigured(config: AiConfig = loadAiConfig()): boolean {
  if (config.enabled === false) return false;
  const preset = AI_PROVIDER_PRESETS[config.provider];
  if (!preset.requiresKey) {
    return Boolean((config.baseUrl || preset.defaultBaseUrl).trim() && config.model.trim());
  }
  return Boolean(config.apiKey.trim() && config.model.trim());
}

export async function callAiChat(
  messages: AiMessage[],
  configOverride?: AiConfig,
  timeoutMs = 35_000
): Promise<string> {
  const cfg = configOverride ?? loadAiConfig();
  if (cfg.enabled === false) {
    throw new Error('A Inteligência Artificial está desligada nas Configurações.');
  }
  const preset = AI_PROVIDER_PRESETS[cfg.provider];
  const model = cfg.model.trim() || preset.defaultModel;
  const baseUrl = (cfg.baseUrl || preset.defaultBaseUrl).trim().replace(/\/+$/, '');
  const temperature = cfg.temperature ?? 0.4;

  if (preset.requiresKey && !cfg.apiKey.trim()) {
    throw new Error(
      `Chave de API não configurada para ${preset.label}. Configure em Configurações → Inteligência IA.`
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    if (cfg.provider === 'gemini') {
      const systemMsg = messages
        .filter((m) => m.role === 'system')
        .map((m) => m.content)
        .join('\n\n');
      const contents = messages
        .filter((m) => m.role !== 'system')
        .map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }],
        }));

      const url = `${baseUrl}/models/${encodeURIComponent(model)}:generateContent`;
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': cfg.apiKey.trim(),
        },
        body: JSON.stringify({
          ...(systemMsg ? { systemInstruction: { parts: [{ text: systemMsg }] } } : {}),
          contents,
          generationConfig: { temperature },
        }),
        signal: controller.signal,
      });

      const data = (await res.json().catch(() => ({}))) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        error?: { message?: string };
      };

      if (!res.ok) {
        throw new Error(data.error?.message || `Erro HTTP ${res.status} na API Gemini.`);
      }

      const text = data.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || '')
        .join('')
        .trim();
      if (!text) throw new Error('A IA retornou uma resposta vazia.');
      return text;
    }

    if (cfg.provider === 'ollama') {
      const url = `${baseUrl}/api/chat`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          messages,
          stream: false,
          options: { temperature },
        }),
        signal: controller.signal,
      });

      const data = (await res.json().catch(() => ({}))) as {
        message?: { content?: string };
        error?: string;
      };

      if (!res.ok) {
        throw new Error(data.error || `Erro HTTP ${res.status} no Ollama.`);
      }
      const text = data.message?.content?.trim();
      if (!text) throw new Error('O Ollama retornou uma resposta vazia.');
      return text;
    }

    // OpenAI & Groq (OpenAI-compatible Chat Completions)
    const url = `${baseUrl}/chat/completions`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey.trim()}`,
      },
      body: JSON.stringify({
        model,
        messages,
        temperature,
      }),
      signal: controller.signal,
    });

    const data = (await res.json().catch(() => ({}))) as {
      choices?: Array<{ message?: { content?: string } }>;
      error?: { message?: string };
    };

    if (!res.ok) {
      throw new Error(data.error?.message || `Erro HTTP ${res.status} na API ${preset.label}.`);
    }

    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) throw new Error('A IA retornou uma resposta vazia.');
    return text;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('A IA demorou muito para responder (timeout). Tente novamente.');
    }
    if (cfg.provider === 'ollama' && err instanceof TypeError) {
      throw new Error(
        `Não foi possível conectar ao Ollama em ${baseUrl}. Verifique se o Ollama está rodando com OLLAMA_ORIGINS="*".`
      );
    }
    if (err instanceof TypeError && /fetch|network|load failed/i.test(err.message)) {
      throw new Error(
        `Não foi possível acessar ${preset.label} (${baseUrl}). Verifique sua internet, se o servidor foi atualizado com a política CSP de IA ou se há bloqueio de firewall/adblocker.`
      );
    }
    throw err instanceof Error ? err : new Error(String(err));
  } finally {
    clearTimeout(timer);
  }
}

export async function testAiConnection(config: AiConfig): Promise<AiTestResult> {
  const started = Date.now();
  try {
    const reply = await callAiChat(
      [{ role: 'user', content: 'Responda apenas com: OK' }],
      config,
      15_000
    );
    return {
      ok: true,
      latencyMs: Math.max(1, Date.now() - started),
      reply: reply.slice(0, 60),
    };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Math.max(1, Date.now() - started),
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
