import React from 'react';
import { Loader2 } from 'lucide-react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  loading?: boolean;
  fullWidth?: boolean;
  icon?: React.ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'font-semibold bg-[var(--accent)] text-[var(--accent-foreground,#ffffff)] hover:bg-[var(--accent-hover)] border border-transparent',
  secondary:
    'font-medium bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] border border-[var(--border-strong)]',
  ghost:
    'font-medium bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] border border-transparent',
  danger:
    'font-semibold bg-red-600/10 text-red-600 dark:text-red-400 hover:bg-red-600/20 border border-red-500/30',
};

export const Button: React.FC<ButtonProps> = ({
  variant = 'secondary',
  loading = false,
  fullWidth = false,
  icon,
  disabled,
  className = '',
  children,
  type = 'button',
  ...rest
}) => {
  const isDisabled = disabled || loading;
  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={`min-h-[48px] min-w-[48px] px-4 py-2 rounded-[var(--ds-radius-control)] text-[0.875rem] sm:text-[0.9375rem] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed select-none ${
        VARIANT_CLASSES[variant]
      } ${fullWidth ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {loading ? <Loader2 size={18} className="animate-spin shrink-0" aria-hidden="true" /> : icon}
      {children}
    </button>
  );
};

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  active?: boolean;
  variant?: 'ghost' | 'secondary' | 'primary';
}

export const IconButton: React.FC<IconButtonProps> = ({
  label,
  active = false,
  variant = 'ghost',
  className = '',
  children,
  type = 'button',
  ...rest
}) => {
  const variantCls =
    variant === 'primary'
      ? 'bg-[var(--accent)] text-[var(--accent-foreground,#ffffff)] hover:bg-[var(--accent-hover)]'
      : variant === 'secondary'
        ? 'bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
        : active
          ? 'bg-[var(--accent-soft)] text-[var(--text-active)]'
          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]';

  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={`min-h-[48px] min-w-[48px] rounded-[var(--ds-radius-control)] inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0 ${variantCls} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
};
