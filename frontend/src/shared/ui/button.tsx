import React from 'react';
import {
  Button as HeroButton,
  ButtonGroup as HeroButtonGroup,
  Spinner,
} from '@heroui/react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'success' | 'flat';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  isIconOnly?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className = '',
      variant = 'primary',
      size = 'md',
      isLoading = false,
      isIconOnly = false,
      children,
      disabled,
      onClick,
      type = 'button',
      ...props
    },
    ref
  ) => {
    const heroVariantMap: Record<
      NonNullable<ButtonProps['variant']>,
      'primary' | 'secondary' | 'tertiary' | 'outline' | 'ghost' | 'danger' | 'danger-soft'
    > = {
      primary: 'primary',
      secondary: 'secondary',
      outline: 'outline',
      ghost: 'ghost',
      danger: 'danger-soft',
      success: 'secondary',
      flat: 'tertiary',
    };

    const heroSize = size === 'xs' ? 'sm' : size;

    const variantStyles: Record<NonNullable<ButtonProps['variant']>, string> = {
      primary:
        'bg-[var(--cta-bg)] text-[var(--cta-fg)] hover:opacity-92 active:scale-[0.99] border border-transparent font-semibold shadow-none',
      secondary:
        'bg-[var(--bg-well)] hover:bg-[var(--border-subtle)] text-[var(--text-primary)] border border-[var(--border-subtle)] font-semibold shadow-none',
      outline:
        'bg-[var(--bg-surface)] hover:bg-[var(--bg-well)] text-[var(--text-primary)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] font-semibold shadow-none',
      ghost:
        'bg-transparent hover:bg-[var(--bg-well)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent font-semibold shadow-none',
      flat:
        'bg-[var(--accent-soft)] hover:opacity-90 text-[var(--accent-primary)] border border-transparent font-semibold shadow-none',
      success:
        'bg-[var(--status-ok-bg)] hover:opacity-90 text-[var(--status-ok)] border border-transparent font-semibold shadow-none',
      danger:
        'bg-[var(--status-err-bg)] hover:opacity-90 text-[var(--status-err)] border border-transparent font-semibold shadow-none',
    };

    const sizeStyles: Record<NonNullable<ButtonProps['size']>, string> = {
      xs: isIconOnly
        ? 'w-11 h-11 min-w-[44px] min-h-[44px] p-0 text-xs rounded-[11px]'
        : 'h-11 min-h-[44px] px-3 text-xs gap-1.5 rounded-[11px]',
      sm: isIconOnly
        ? 'w-11 h-11 min-w-[44px] min-h-[44px] p-0 text-xs rounded-[12px]'
        : 'h-11 min-h-[44px] px-3.5 text-[13px] gap-1.5 rounded-[12px]',
      md: isIconOnly
        ? 'w-11 h-11 min-w-[44px] min-h-[44px] p-0 text-sm rounded-[14px]'
        : 'h-[46px] min-h-[46px] px-4 text-[14px] gap-2 rounded-[14px]',
      lg: isIconOnly
        ? 'w-12 h-12 min-w-[48px] min-h-[48px] p-0 text-base rounded-[14px]'
        : 'h-[50px] min-h-[50px] px-5 text-[15px] gap-2 rounded-[14px]',
    };

    const extraClasses = [
      'inline-flex items-center justify-center whitespace-nowrap transition-all duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed tracking-[-0.015em]',
      variantStyles[variant],
      sizeStyles[size],
      className,
    ]
      .filter(Boolean)
      .join(' ');

    return (
      <HeroButton
        ref={ref}
        type={type}
        variant={heroVariantMap[variant]}
        size={heroSize}
        isIconOnly={isIconOnly}
        isDisabled={disabled || isLoading}
        onClick={(event) => onClick?.(event as React.MouseEvent<HTMLButtonElement>)}
        className={extraClasses}
        {...(props as Record<string, unknown>)}
      >
        {isLoading && <Spinner size="sm" color="current" className="mr-1.5 shrink-0" />}
        {children}
      </HeroButton>
    );
  }
);

Button.displayName = 'Button';

export interface ButtonGroupProps extends React.HTMLAttributes<HTMLDivElement> {
  attached?: boolean;
}

export const ButtonGroup: React.FC<ButtonGroupProps> = ({
  className = '',
  attached = false,
  children,
  ...props
}) => {
  return (
    <HeroButtonGroup
      className={`${attached ? '' : 'gap-2'} ${className}`}
      {...(props as Record<string, unknown>)}
    >
      {children}
    </HeroButtonGroup>
  );
};
