import React, { useEffect, useState, useId } from 'react';
import { sanitizeSvg } from '../core/security/sanitize';
import mermaid from 'mermaid';
import { Code2, Eye, Download, X, Workflow, Trash2 } from 'lucide-react';
import { useWorkspace } from '../store/WorkspaceContext';

const PRESETS: { label: string; code: string }[] = [
  {
    label: 'Flowchart',
    code: `flowchart LR
  A[Ideia no Whiteboard] --> B{Prioridade?}
  B -->|Alta| C[Task no Kanban]
  B -->|Estudo| D[Nota no Second Brain]
  C --> E[Concluído]`,
  },
  {
    label: 'Sequence',
    code: `sequenceDiagram
  Usuario->>Zurea: Cria Task no Board
  Zurea->>Automacao: Status = Concluido
  Automacao-->>Zurea: Marca Feito + Notifica Inbox`,
  },
  {
    label: 'ER Diagram',
    code: `erDiagram
  SPACE ||--o{ DATABASE : contem
  DATABASE ||--o{ ENTITY : armazena
  ENTITY }o--o{ ENTITY : relations`,
  },
  {
    label: 'Mindmap',
    code: `mindmap
  root((Zurea))
    Fibery
      Databases
      Formulas
      Automations
    Obsidian
      Wiki-links
      Grafo
      Vault ZIP
    Notion
      Editor
      Templates`,
  },
];

interface MermaidPanelProps {
  code: string;
  onChange: (code: string) => void;
  onDelete?: () => void;
  onClose?: () => void;
}

export const MermaidPanel: React.FC<MermaidPanelProps> = ({ code, onChange, onDelete, onClose }) => {
  const { state } = useWorkspace();
  const [svg, setSvg] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [showCode, setShowCode] = useState(true);
  const reactId = useId().replace(/:/g, '');
  const theme = state?.theme ?? 'light';

  useEffect(() => {
    let cancelled = false;
    const render = async () => {
      if (!code.trim()) {
        setSvg('');
        setError(null);
        return;
      }
      try {
        mermaid.initialize({
          startOnLoad: false,
          theme: theme === 'dark' ? 'dark' : 'default',
          securityLevel: 'loose',
        });
        const uniqueId = `mmd-${reactId}-${Date.now()}`;
        const { svg: rendered } = await mermaid.render(uniqueId, code);
        if (!cancelled) {
          setSvg(rendered);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Erro de sintaxe Mermaid');
        }
      }
    };
    const timer = window.setTimeout(render, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [code, theme, reactId]);

  const downloadSvg = () => {
    if (!svg) return;
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'diagrama-mermaid.svg';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="mb-7 rounded-xl border overflow-hidden"
      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
    >
      {/* Toolbar */}
      <div
        className="px-3 py-2 border-b flex flex-wrap items-center justify-between gap-2 text-[12px]"
        style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
          <Workflow size={14} style={{ color: 'var(--accent)' }} />
          <span>Diagrama Mermaid</span>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => onChange(p.code)}
              className="px-2 py-0.5 rounded text-[11px] bg-[var(--bg-elevated)] border text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--accent)] cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              {p.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setShowCode((s) => !s)}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
          >
            {showCode ? <Eye size={13} /> : <Code2 size={13} />}
            <span>{showCode ? 'Só Preview' : 'Editar Código'}</span>
          </button>
          {svg && (
            <button
              type="button"
              onClick={downloadSvg}
              title="Baixar SVG"
              className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
            >
              <Download size={13} />
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              onClick={onDelete}
              title="Apagar diagrama Mermaid"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-red-500 hover:bg-red-500/10 cursor-pointer"
            >
              <Trash2 size={12} />
              <span>Apagar</span>
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="Fechar painel Mermaid"
              className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
            >
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      {/* Editor + Live Preview */}
      <div className={`grid ${showCode ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'}`}>
        {showCode && (
          <textarea
            value={code}
            onChange={(e) => onChange(e.target.value)}
            rows={7}
            spellCheck={false}
            placeholder="Digite seu diagrama Mermaid (ex: flowchart LR ...)"
            className="w-full p-3 font-mono text-[12.5px] bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none resize-y border-b lg:border-b-0 lg:border-r"
            style={{ borderColor: 'var(--border-subtle)' }}
          />
        )}
        <div className="p-4 flex items-center justify-center overflow-x-auto min-h-[160px]">
          {error ? (
            <div className="text-[12px] text-red-500 font-mono whitespace-pre-wrap">{error}</div>
          ) : svg ? (
            <div
              className="max-w-full [&>svg]:max-w-full [&>svg]:h-auto"
              dangerouslySetInnerHTML={{ __html: sanitizeSvg(svg) }}
            />
          ) : (
            <div className="text-[12.5px] text-[var(--text-muted)]">
              Escolha um preset acima ou escreva código Mermaid à esquerda.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
