import React from 'react';
import { Switch as HeroSwitch } from '@heroui/react';

export interface SwitchProps {
  isSelected: boolean;
  onValueChange: (selected: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
  size?: 'sm' | 'md' | 'lg';
  color?: 'primary' | 'success' | 'warning' | 'danger';
  className?: string;
}

export const Switch: React.FC<SwitchProps> = ({
  isSelected,
  onValueChange,
  label,
  description,
  disabled = false,
  size = 'md',
  className = '',
}) => {
  return (
    <HeroSwitch.Root
      isSelected={isSelected}
      onChange={onValueChange}
      isDisabled={disabled}
      size={size}
      className={`min-h-[44px] flex items-center justify-between gap-3 cursor-pointer ${className}`}
    >
      {(label || description) && (
        <div className="flex flex-col">
          {label && <span className="text-[14px] font-semibold text-[var(--text-primary)]">{label}</span>}
          {description && <span className="text-[12px] text-[var(--text-secondary)]">{description}</span>}
        </div>
      )}
      <HeroSwitch.Control
        className={`transition-colors ${
          isSelected
            ? 'bg-[var(--cta-bg)] border border-transparent'
            : 'bg-[var(--bg-well)] border border-[var(--border-strong)]'
        }`}
      >
        <HeroSwitch.Thumb
          className={isSelected ? 'bg-[var(--cta-fg)] shadow-xs' : 'bg-[var(--text-primary)] shadow-xs'}
        />
      </HeroSwitch.Control>
    </HeroSwitch.Root>
  );
};
