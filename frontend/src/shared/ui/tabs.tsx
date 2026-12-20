import React from 'react';
import { Tabs as HeroTabs } from '@heroui/react';

export interface TabItem {
  id?: string;
  key?: string;
  label: string;
  icon?: React.ReactNode;
  badge?: string | number;
}

export interface TabsProps {
  tabs?: TabItem[];
  items?: TabItem[];
  selectedKey: string;
  onSelectionChange: (key: string) => void;
  variant?: 'solid' | 'bordered' | 'light' | 'underlined';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const Tabs: React.FC<TabsProps> = ({
  tabs,
  items,
  selectedKey,
  onSelectionChange,
  variant = 'solid',
  size = 'md',
  className = '',
}) => {
  const resolvedTabs = tabs || items || [];

  const sizeClass = {
    sm: 'text-[12.5px] min-h-[44px] py-1.5 px-2.5',
    md: 'text-[13px] min-h-[44px] py-2 px-3',
    lg: 'text-[14px] min-h-[46px] py-2 px-4',
  }[size];

  return (
    <HeroTabs.Root
      selectedKey={selectedKey}
      onSelectionChange={(key) => onSelectionChange(String(key))}
      variant={variant === 'underlined' ? 'secondary' : 'primary'}
      className={`w-full ${className}`}
    >
      <HeroTabs.ListContainer className="overflow-x-auto no-scrollbar max-w-full w-full">
        <HeroTabs.List
          aria-label="Navigation Tabs"
          className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-1 rounded-[12px] gap-1 shadow-none flex w-full"
        >
          {resolvedTabs.map((tab) => {
            const tabId = String(tab.id ?? tab.key ?? '');
            const isSelected = selectedKey === tabId;
            return (
              <HeroTabs.Tab
                key={tabId}
                id={tabId}
                className={`flex-1 flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[9px] font-semibold cursor-pointer transition-colors tracking-[-0.01em] ${sizeClass} ${
                  isSelected
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.icon && <span className="shrink-0 relative z-10">{tab.icon}</span>}
                <span className="relative z-10 truncate">{tab.label}</span>
                {tab.badge !== undefined && (
                  <span
                    className={`relative z-10 text-[11px] px-1.5 py-0.5 rounded-[6px] tabular-nums ${
                      isSelected
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                        : 'bg-[var(--bg-well)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
                <HeroTabs.Indicator className="bg-[var(--bg-well)] border border-[var(--border-subtle)] rounded-[9px] shadow-none" />
              </HeroTabs.Tab>
            );
          })}
        </HeroTabs.List>
      </HeroTabs.ListContainer>
    </HeroTabs.Root>
  );
};
