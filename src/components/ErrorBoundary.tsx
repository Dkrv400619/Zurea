import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { reportFailure } from '../core/errors/globalErrorHandler';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallbackTitle?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  userMessage: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      userMessage: 'Algo deu errado ao renderizar esta tela.',
    };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return {
      hasError: true,
      userMessage: 'Ocorreu uma falha inesperada nesta tela. Seus dados continuam protegidos.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    reportFailure(error, `ErrorBoundary:${info.componentStack?.slice(0, 120) ?? ''}`, false);
  }

  handleRetry = () => {
    this.setState({ hasError: false, userMessage: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="h-full w-full flex items-center justify-center p-6 bg-[var(--bg-canvas)] text-[var(--text-primary)]">
          <div
            className="max-w-md w-full rounded-2xl border p-6 text-center space-y-4"
            style={{
              background: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
              boxShadow: 'var(--shadow-float)',
            }}
          >
            <div className="w-12 h-12 mx-auto rounded-xl bg-red-500/10 text-red-500 flex items-center justify-center">
              <AlertTriangle size={24} />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-[16px] font-bold">
                {this.props.fallbackTitle ?? 'Ops! Algo saiu do esperado'}
              </h2>
              <p className="text-[13px] text-[var(--text-secondary)]">
                {this.state.userMessage}
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={this.handleRetry}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-[13px] font-semibold text-white cursor-pointer"
                style={{ background: 'var(--accent)' }}
              >
                <RefreshCw size={14} />
                Tentar novamente
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 rounded-lg border text-[13px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                Recarregar app
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
