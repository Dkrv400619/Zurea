import React from 'react';
import { AlertTriangle, Check, ChevronDown, Copy, RefreshCw } from 'lucide-react';
import { reportFailure, sanitizeForLog } from '../core/errors/globalErrorHandler';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallbackTitle?: string;
  /** Automatically resets error state when this key changes (e.g. active route) */
  resetKey?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  userMessage: string;
  technicalDetail: string;
  showDetails: boolean;
  copied: boolean;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      userMessage: 'Algo deu errado ao renderizar esta tela.',
      technicalDetail: '',
      showDetails: false,
      copied: false,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return {
      hasError: true,
      userMessage: 'Ocorreu uma falha inesperada nesta tela. Seus dados locais continuam protegidos.',
      technicalDetail: sanitizeForLog(error?.stack || error?.message || String(error)),
      showDetails: false,
      copied: false,
    };
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({
        hasError: false,
        userMessage: '',
        technicalDetail: '',
        showDetails: false,
        copied: false,
      });
    }
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    reportFailure(error, `ErrorBoundary:${info.componentStack?.slice(0, 120) ?? ''}`, false);
  }

  handleRetry = () => {
    this.setState({
      hasError: false,
      userMessage: '',
      technicalDetail: '',
      showDetails: false,
      copied: false,
    });
  };

  handleCopy = async () => {
    try {
      await navigator.clipboard?.writeText(this.state.technicalDetail);
      this.setState({ copied: true });
      window.setTimeout(() => this.setState({ copied: false }), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="h-full w-full flex items-center justify-center p-6 bg-[var(--bg-canvas)] text-[var(--text-primary)]">
          <div
            className="zurea-modal-enter max-w-md w-full rounded-2xl border p-6 text-center space-y-4"
            style={{
              background: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
              boxShadow: 'var(--shadow-float)',
            }}
          >
            <div className="w-12 h-12 mx-auto rounded-2xl bg-red-500/10 text-red-500 flex items-center justify-center">
              <AlertTriangle size={24} />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-[16px] font-bold">
                {this.props.fallbackTitle ?? 'Ops! Algo saiu do esperado'}
              </h2>
              <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed">
                {this.state.userMessage}
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={this.handleRetry}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[13px] font-semibold text-white cursor-pointer transition-opacity hover:opacity-90"
                style={{ background: 'var(--accent)', color: 'var(--accent-foreground, #ffffff)' }}
              >
                <RefreshCw size={14} />
                Tentar novamente
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 rounded-xl border text-[13px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                Recarregar app
              </button>
            </div>

            {this.state.technicalDetail && (
              <div className="pt-2 border-t text-left" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => this.setState((s) => ({ showDetails: !s.showDetails }))}
                    className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
                  >
                    <ChevronDown
                      size={13}
                      className={`transition-transform duration-150 ${
                        this.state.showDetails ? 'rotate-180' : ''
                      }`}
                    />
                    Detalhes técnicos
                  </button>
                  <button
                    type="button"
                    onClick={this.handleCopy}
                    className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
                  >
                    {this.state.copied ? (
                      <>
                        <Check size={12} className="text-emerald-500" />
                        Copiado
                      </>
                    ) : (
                      <>
                        <Copy size={12} />
                        Copiar erro
                      </>
                    )}
                  </button>
                </div>
                {this.state.showDetails && (
                  <pre
                    className="mt-2 p-2.5 rounded-xl text-[11px] font-mono overflow-x-auto max-h-36 text-[var(--text-secondary)] whitespace-pre-wrap break-all"
                    style={{ background: 'var(--bg-subtle)' }}
                  >
                    {this.state.technicalDetail}
                  </pre>
                )}
              </div>
            )}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
