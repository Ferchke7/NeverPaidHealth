import React from 'react';
import {
  Card as HeroCard,
  Chip as HeroChip,
} from '@heroui/react';
import { X } from 'lucide-react';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'flat' | 'bordered' | 'glow';
  isHoverable?: boolean;
}

export const Card: React.FC<CardProps> = ({
  className = '',
  variant = 'default',
  isHoverable = false,
  children,
  ...props
}) => {
  const heroVariantMap: Record<
    NonNullable<CardProps['variant']>,
    'default' | 'secondary' | 'tertiary' | 'transparent'
  > = {
    default: 'default',
    flat: 'secondary',
    bordered: 'transparent',
    glow: 'default',
  };

  const surfaceStyles: Record<NonNullable<CardProps['variant']>, string> = {
    default: 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[20px] shadow-none',
    flat: 'bg-[var(--bg-well)] border border-[var(--border-subtle)] rounded-[16px] shadow-none',
    bordered: 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[20px] shadow-none',
    glow: 'bg-[var(--bg-surface)] border border-[var(--accent-primary)] rounded-[20px] shadow-none',
  };

  const extraStyles = [
    surfaceStyles[variant],
    isHoverable ? 'hover:border-[var(--border-strong)] transition-colors cursor-pointer' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <HeroCard.Root variant={heroVariantMap[variant]} className={extraStyles} {...props}>
      {children}
    </HeroCard.Root>
  );
};

export const CardHeader: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className = '',
  children,
  ...props
}) => (
  <HeroCard.Header
    className={`flex-row items-center justify-between pb-3 border-b border-[var(--border-subtle)] gap-2 ${className}`}
    {...props}
  >
    {children}
  </HeroCard.Header>
);

export const CardTitle: React.FC<React.HTMLAttributes<HTMLHeadingElement>> = ({
  className = '',
  children,
  ...props
}) => (
  <HeroCard.Title className={`font-bold text-[var(--text-primary)] flex items-center gap-2 ${className}`} {...props}>
    {children}
  </HeroCard.Title>
);

export const CardDescription: React.FC<React.HTMLAttributes<HTMLParagraphElement>> = ({
  className = '',
  children,
  ...props
}) => (
  <HeroCard.Description className={`text-[13px] text-[var(--text-secondary)] mt-0.5 ${className}`} {...props}>
    {children}
  </HeroCard.Description>
);

export const CardContent: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className = '',
  children,
  ...props
}) => (
  <HeroCard.Content className={`py-2 ${className}`} {...props}>
    {children}
  </HeroCard.Content>
);

export const CardFooter: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className = '',
  children,
  ...props
}) => (
  <HeroCard.Footer
    className={`justify-between pt-3 border-t border-[var(--border-subtle)] gap-2 ${className}`}
    {...props}
  >
    {children}
  </HeroCard.Footer>
);

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'brand' | 'neutral' | 'accent' | 'warning' | 'danger' | 'success' | 'info';
  size?: 'sm' | 'md' | 'lg';
}

export const Badge: React.FC<BadgeProps> = ({
  className = '',
  variant = 'neutral',
  size = 'md',
  children,
  ...props
}) => {
  const colorMap: Record<
    NonNullable<BadgeProps['variant']>,
    'accent' | 'default' | 'warning' | 'danger' | 'success'
  > = {
    brand: 'accent',
    neutral: 'default',
    accent: 'accent',
    warning: 'warning',
    danger: 'danger',
    success: 'success',
    info: 'accent',
  };

  const badgeStyles: Record<NonNullable<BadgeProps['variant']>, string> = {
    brand: 'bg-[var(--accent-soft)] text-[var(--accent-primary)] border border-transparent',
    neutral: 'bg-[var(--bg-well)] text-[var(--text-secondary)] border border-[var(--border-subtle)]',
    accent: 'bg-[var(--accent-soft)] text-[var(--accent-primary)] border border-transparent',
    warning: 'bg-[var(--status-warn-bg)] text-[var(--status-warn)] border border-transparent',
    danger: 'bg-[var(--status-err-bg)] text-[var(--status-err)] border border-transparent',
    success: 'bg-[var(--status-ok-bg)] text-[var(--status-ok)] border border-transparent',
    info: 'bg-[var(--accent-soft)] text-[var(--accent-primary)] border border-transparent',
  };

  return (
    <HeroChip.Root
      {...props}
      variant="soft"
      color={colorMap[variant]}
      size={size}
      className={`font-semibold whitespace-nowrap rounded-[9px] ${badgeStyles[variant]} ${className}`}
    >
      <HeroChip.Label>{children}</HeroChip.Label>
    </HeroChip.Root>
  );
};

export interface ChipProps extends Omit<React.HTMLAttributes<HTMLSpanElement>, 'color'> {
  variant?: 'solid' | 'bordered' | 'flat' | 'dot';
  color?: 'default' | 'primary' | 'success' | 'warning' | 'danger' | 'secondary';
  size?: 'sm' | 'md' | 'lg';
  onClose?: () => void;
}

export const Chip: React.FC<ChipProps> = ({
  className = '',
  variant = 'flat',
  color = 'primary',
  size = 'sm',
  onClose,
  children,
  ...props
}) => {
  const heroColorMap: Record<
    NonNullable<ChipProps['color']>,
    'default' | 'accent' | 'success' | 'warning' | 'danger'
  > = {
    default: 'default',
    primary: 'accent',
    success: 'success',
    warning: 'warning',
    danger: 'danger',
    secondary: 'accent',
  };

  const heroVariantMap: Record<
    NonNullable<ChipProps['variant']>,
    'primary' | 'secondary' | 'soft' | 'tertiary'
  > = {
    solid: 'primary',
    bordered: 'tertiary',
    flat: 'soft',
    dot: 'secondary',
  };

  const chipColorClass =
    color === 'primary' || color === 'secondary'
      ? variant === 'solid'
        ? 'bg-[var(--cta-bg)] text-[var(--cta-fg)] border border-transparent'
        : 'bg-[var(--accent-soft)] text-[var(--accent-primary)] border border-transparent'
      : color === 'success'
        ? variant === 'solid'
          ? 'bg-[var(--status-ok)] text-[var(--bg-canvas)] border border-transparent'
          : 'bg-[var(--status-ok-bg)] text-[var(--status-ok)] border border-transparent'
        : color === 'danger'
          ? 'bg-[var(--status-err-bg)] text-[var(--status-err)] border border-transparent'
          : color === 'warning'
            ? 'bg-[var(--status-warn-bg)] text-[var(--status-warn)] border border-transparent'
            : 'bg-[var(--bg-well)] text-[var(--text-secondary)] border border-[var(--border-subtle)]';

  return (
    <HeroChip.Root
      {...props}
      variant={heroVariantMap[variant]}
      color={heroColorMap[color]}
      size={size}
      className={`gap-1 rounded-[9px] font-semibold ${chipColorClass} ${className}`}
    >
      <HeroChip.Label>{children}</HeroChip.Label>
      {onClose && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          className="ml-1 hover:opacity-75 transition-opacity cursor-pointer"
        >
          <X className="w-3 h-3" />
        </button>
      )}
    </HeroChip.Root>
  );
};
