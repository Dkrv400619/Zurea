import React, { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Power,
  RefreshCw,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import {
  AI_PROVIDER_PRESETS,
  AiConfig,
  AiProviderId,
  AiTestResult,
  isAiConfigured,
  loadAiConfig,
  saveAiConfig,
  testAiConnection,
} from '../core/ai/aiClient';
import { CardHelpTip } from './CardHelpTip';

export const AiSettingsCard: React.FC = () => {
  const [config, setConfig] = useState<AiConfig>(() => loadAiConfig());
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<AiTestResult | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const preset = AI_PROVIDER_PRESETS[config.provider];
  const isEnabled = config.enabled !== false;
  const isActiveAndReady = isAiConfigured(config);

  const handleToggleEnabled = () => {
    const next: AiConfig = { ...config, enabled: !isEnabled };
    setConfig(next);
    saveAiConfig(next);
    setTestResult(null);
  };

  const handleProviderChange = (provider: AiProviderId) => {
    const nextPreset = AI_PROVIDER_PRESETS[provider];
    const next: AiConfig = {
      ...config,
      provider,
      model: nextPreset.defaultModel,
      proModel: nextPreset.defaultProModel,
      baseUrl: nextPreset.defaultBaseUrl,
    };
    setConfig(next);
    saveAiConfig(next);
    setTestResult(null);
  };

  const handleSave = () => {
    saveAiConfig(config);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2200);
  };

  const handleTest = async () => {
    saveAiConfig(config);
    setTesting(true);
    setTestResult(null);
    try {
      const res = await testAiConnection(config);
      setTestResult(res);
    } finally {
      setTesting(false);
    }
  };

  return (
    <section
      className="p-4 sm:p-5 rounded-2xl border space-y-4"
      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          <Sparkles size={16} className="shrink-0" style={{ color: 'var(--accent)' }} />
          <h3 className="text-[14px] font-bold text-[var(--text-primary)] truncate">
            Inteligência Artificial (BYOK &amp; Ollama)
          </h3>
          <span
            className={`inline-flex items-center gap-1.5 text-[10.5px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
              !isEnabled
                ? 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                : isActiveAndReady
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                !isEnabled
                  ? 'bg-zinc-400'
                  : isActiveAndReady
                    ? 'bg-emerald-500'
                    : 'bg-amber-500'
              }`}
            />
            {!isEnabled
              ? 'Desligada'
              : isActiveAndReady
                ? `Ativa (${preset.label})`
                : 'Aguardando chave'}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleToggleEnabled}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11.5px] font-semibold transition-colors cursor-pointer ${
              isEnabled
                ? 'text-red-600 dark:text-red-400 border-red-500/30 hover:bg-red-500/10'
                : 'text-emerald-600 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/10'
            }`}
            title={isEnabled ? 'Desligar conexão de IA sem apagar sua chave' : 'Religar conexão de IA'}
          >
            <Power size={12} />
            <span>{isEnabled ? 'Desligar IA' : 'Ligar IA'}</span>
          </button>
          <CardHelpTip text="Use sua própria chave (Google Gemini, OpenAI, Groq) ou rode 100% offline com Ollama. A chave fica salva apenas neste dispositivo e nunca é enviada ao servidor. Atalho global: Alt+I." />
        </div>
      </div>

      {!isEnabled && (
        <div
          className="p-3 rounded-xl border text-[12px] text-[var(--text-secondary)] flex items-center justify-between gap-2"
          style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
        >
          <span>
            A conexão de IA está <strong>desligada</strong>. Suas chaves e modelos continuam salvos — clique em <strong>Ligar IA</strong> quando quiser reativar.
          </span>
        </div>
      )}

      {/* Provider selector */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {(Object.keys(AI_PROVIDER_PRESETS) as AiProviderId[]).map((pid) => {
          const active = config.provider === pid;
          return (
            <button
              key={pid}
              type="button"
              onClick={() => handleProviderChange(pid)}
              className={`px-3 py-2 rounded-xl border text-[12px] font-semibold transition-colors cursor-pointer ${
                active
                  ? 'text-white'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
              }`}
              style={
                active
                  ? { background: 'var(--accent)', borderColor: 'var(--accent)' }
                  : { background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }
              }
            >
              {AI_PROVIDER_PRESETS[pid].label}
            </button>
          );
        })}
      </div>

      {/* Models (Fast vs Pro routing) & Base URL */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1">
          <label className="text-[12px] font-medium text-[var(--text-secondary)]">
            Modelo rápido (Editor, tags, resumos)
          </label>
          <input
            type="text"
            value={config.model}
            onChange={(e) => setConfig({ ...config, model: e.target.value })}
            placeholder={preset.defaultModel}
            className="w-full px-3 py-2 rounded-xl border text-[13px] bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
            style={{ borderColor: 'var(--border-strong)' }}
          />
          <div className="flex flex-wrap gap-1 pt-0.5">
            {preset.suggestedModels.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setConfig({ ...config, model: m })}
                className="px-2 py-0.5 rounded-md text-[10.5px] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-[12px] font-medium text-[var(--text-secondary)]">
            Modelo avançado / Pro (RAG e síntese profunda)
          </label>
          <input
            type="text"
            value={config.proModel || ''}
            onChange={(e) => setConfig({ ...config, proModel: e.target.value })}
            placeholder={preset.defaultProModel}
            className="w-full px-3 py-2 rounded-xl border text-[13px] bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
            style={{ borderColor: 'var(--border-strong)' }}
          />
          <p className="text-[10.5px] text-[var(--text-muted)]">
            Usado automaticamente em chat RAG, síntese de múltiplas notas e análises profundas.
          </p>
        </div>
      </div>

      <div className="space-y-1">
        <label className="text-[12px] font-medium text-[var(--text-secondary)]">
          Endpoint da API (URL)
        </label>
        <input
          type="url"
          value={config.baseUrl || ''}
          onChange={(e) => setConfig({ ...config, baseUrl: e.target.value })}
          placeholder={preset.defaultBaseUrl}
          className="w-full px-3 py-2 rounded-xl border text-[13px] bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
          style={{ borderColor: 'var(--border-strong)' }}
        />
        {config.provider === 'ollama' && (
          <p className="text-[11px] text-[var(--text-muted)]">
            Inicie o Ollama com <code>OLLAMA_ORIGINS="*" ollama serve</code>.
          </p>
        )}
      </div>

      {/* API Key */}
      {preset.requiresKey && (
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <label className="text-[12px] font-medium text-[var(--text-secondary)]">
              Chave de API ({preset.label})
            </label>
            <a
              href={preset.docsUrl}
              target="_blank"
              rel="noreferrer"
              className="text-[11.5px] hover:underline"
              style={{ color: 'var(--accent)' }}
            >
              Obter chave →
            </a>
          </div>
          <div
            className="flex items-center gap-2 px-3 py-2 rounded-xl border"
            style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
          >
            <input
              type={showKey ? 'text' : 'password'}
              value={config.apiKey}
              onChange={(e) => setConfig({ ...config, apiKey: e.target.value })}
              placeholder={preset.keyHint}
              className="flex-1 min-w-0 bg-transparent outline-none text-[13px] font-mono text-[var(--text-primary)]"
            />
            <button
              type="button"
              onClick={() => setShowKey((s) => !s)}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
              aria-label="Mostrar ou ocultar chave"
            >
              {showKey ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>
        </div>
      )}

      {testResult && (
        <div
          className={`p-3 rounded-xl border text-[12px] flex items-start gap-2 ${
            testResult.ok
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400'
          }`}
        >
          {testResult.ok ? (
            <CheckCircle2 size={15} className="shrink-0 mt-0.5" />
          ) : (
            <WifiOff size={15} className="shrink-0 mt-0.5" />
          )}
          <div>
            {testResult.ok
              ? `Conexão OK (${testResult.latencyMs} ms) — resposta: "${testResult.reply}"`
              : testResult.error}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          onClick={handleSave}
          className="px-4 py-2 rounded-xl text-[12.5px] font-semibold text-white cursor-pointer"
          style={{ background: 'var(--accent)' }}
        >
          {savedNotice ? 'Salvo!' : 'Salvar configuração'}
        </button>
        <button
          type="button"
          disabled={testing || !isEnabled}
          onClick={() => void handleTest()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-[12.5px] font-medium hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer disabled:opacity-50"
          style={{ borderColor: 'var(--border-strong)' }}
        >
          {testing ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
          Testar conexão
        </button>
      </div>
    </section>
  );
};
