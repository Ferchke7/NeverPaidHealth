import React from 'react';

export interface InputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label?: string;
  description?: string;
  error?: string;
  errorMessage?: string;
  isInvalid?: boolean;
  size?: 'sm' | 'md' | 'lg';
  variant?: 'flat' | 'bordered' | 'underlined';
  startContent?: React.ReactNode;
  endContent?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    {
      className = '',
      label,
      description,
      error,
      errorMessage,
      isInvalid = false,
      size = 'md',
      variant = 'bordered',
      startContent,
      endContent,
      disabled,
      id,
      ...props
    },
    ref
  ) => {
    const generatedId = React.useId();
    const inputId = id || generatedId;
    const messageId = `${inputId}-message`;
    const isError = isInvalid || !!error || !!errorMessage;
    const activeError = errorMessage || error;

    const sizeStyles = {
      sm: 'h-11 min-h-[44px] px-3 text-[13.5px]',
      md: 'h-11 min-h-[44px] px-3.5 text-[14px]',
      lg: 'h-12 min-h-[48px] px-4 text-[15px]',
    }[size];

    const variantStyles = {
      flat: 'bg-[var(--bg-well)] border border-[var(--border-subtle)] focus-within:border-[var(--accent-primary)] focus-within:bg-[var(--bg-surface)]',
      bordered:
        'bg-[var(--bg-surface)] border border-[var(--border-subtle)] focus-within:border-[var(--accent-primary)]',
      underlined: 'bg-transparent border-b border-[var(--border-subtle)] rounded-none px-0 focus-within:border-[var(--accent-primary)]',
    }[variant];

    return (
      <div className="w-full space-y-1.5">
        {label && (
          <label htmlFor={inputId} className="block text-[12px] font-semibold text-[var(--text-secondary)]">
            {label}
          </label>
        )}

        <div
          className={`flex items-center transition-colors duration-150 ${
            variant !== 'underlined' ? 'rounded-[12px]' : ''
          } ${variantStyles} ${
            isError ? 'border-[var(--status-err)] focus-within:border-[var(--status-err)]' : ''
          } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
        >
          {startContent && (
            <div className="pl-3.5 pr-1 text-[var(--text-muted)] flex items-center shrink-0">
              {startContent}
            </div>
          )}

          <input
            id={inputId}
            aria-invalid={isError || undefined}
            aria-describedby={activeError || description ? messageId : props['aria-describedby']}
            ref={ref}
            disabled={disabled}
            className={`w-full bg-transparent text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none font-medium ${sizeStyles} ${className}`}
            {...props}
          />

          {endContent && (
            <div className="pr-3.5 pl-1 text-[var(--text-secondary)] flex items-center shrink-0 font-normal">
              {endContent}
            </div>
          )}
        </div>

        {description && !activeError && (
          <p id={messageId} className="text-[12px] text-[var(--text-secondary)] leading-tight">{description}</p>
        )}

        {activeError && (
          <p id={messageId} className="text-xs text-[var(--status-err)] font-medium flex items-center gap-1">
            <span>{activeError}</span>
          </p>
        )}
      </div>
    );
  }
);

Input.displayName = 'Input';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  description?: string;
  error?: string;
  errorMessage?: string;
  isInvalid?: boolean;
  variant?: 'flat' | 'bordered';
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  (
    {
      className = '',
      label,
      description,
      error,
      errorMessage,
      isInvalid = false,
      variant = 'bordered',
      disabled,
      id,
      ...props
    },
    ref
  ) => {
    const generatedId = React.useId();
    const inputId = id || generatedId;
    const messageId = `${inputId}-message`;
    const isError = isInvalid || !!error || !!errorMessage;
    const activeError = errorMessage || error;

    const variantStyles = {
      flat: 'bg-[var(--bg-well)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] focus:bg-[var(--bg-surface)]',
      bordered:
        'bg-[var(--bg-surface)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)]',
    }[variant];

    return (
      <div className="w-full space-y-1.5">
        {label && (
          <label htmlFor={inputId} className="block text-[12px] font-semibold text-[var(--text-secondary)]">
            {label}
          </label>
        )}

        <textarea
          id={inputId}
          aria-invalid={isError || undefined}
          aria-describedby={activeError || description ? messageId : props['aria-describedby']}
          ref={ref}
          disabled={disabled}
          className={`w-full rounded-[12px] p-3.5 text-[14px] text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none font-normal transition-colors duration-150 resize-none ${variantStyles} ${
            isError ? 'border-[var(--status-err)] focus:border-[var(--status-err)]' : ''
          } ${disabled ? 'opacity-50 cursor-not-allowed' : ''} ${className}`}
          {...props}
        />

        {description && !activeError && (
          <p id={messageId} className="text-[12px] text-[var(--text-secondary)] leading-tight">{description}</p>
        )}

        {activeError && (
          <p id={messageId} className="text-xs text-[var(--status-err)] font-medium flex items-center gap-1">
            <span>{activeError}</span>
          </p>
        )}
      </div>
    );
  }
);

Textarea.displayName = 'Textarea';
