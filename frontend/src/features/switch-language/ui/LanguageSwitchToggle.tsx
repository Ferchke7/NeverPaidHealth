import React, { useState, useRef, useEffect } from 'react';
import { Globe, Check, ChevronDown } from 'lucide-react';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';
import { SupportedLanguage } from '../../../shared/lib/i18n/types.ts';
import { Button } from '../../../shared/ui/button.tsx';

interface LanguageSwitchToggleProps {
  variant?: 'header' | 'dropdown' | 'inline';
  className?: string;
}

export const LanguageSwitchToggle: React.FC<LanguageSwitchToggleProps> = ({
  variant = 'header',
  className = '',
}) => {
  const { language, setLanguage, languages, t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const currentOption = languages.find((l) => l.code === language) || languages[0];

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  if (variant === 'inline') {
    return (
      <div className={`grid grid-cols-3 gap-2 ${className}`}>
        {languages.map((l) => {
          const isSelected = l.code === language;
          return (
            <Button
              key={l.code}
              variant={isSelected ? 'flat' : 'outline'}
              size="sm"
              onClick={() => setLanguage(l.code as SupportedLanguage)}
              className="min-h-[46px] h-auto py-2.5 flex-col gap-0.5"
            >
              <span className="text-[13px] font-semibold">{l.nativeName}</span>
              <span className="text-[10.5px] text-[var(--text-secondary)] uppercase tabular-nums">
                {l.code}
              </span>
            </Button>
          );
        })}
      </div>
    );
  }

  return (
    <div className={`relative ${className}`} ref={dropdownRef}>
      <Button
        variant="outline"
        size="sm"
        onClick={() => setIsOpen(!isOpen)}
        aria-label={t('profile.languageRow')}
        title={t('profile.languageRow')}
        className="px-3 gap-1.5"
      >
        <Globe className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
        <span className="font-semibold uppercase text-[12px]">{currentOption.code}</span>
        <ChevronDown className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
      </Button>

      {isOpen && (
        <div className="absolute right-0 mt-1.5 w-44 rounded-[14px] bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-[0_14px_34px_rgba(0,0,0,0.28)] z-50 py-1 overflow-hidden">
          {languages.map((l) => {
            const isSelected = l.code === language;
            return (
              <button
                key={l.code}
                type="button"
                onClick={() => {
                  setLanguage(l.code as SupportedLanguage);
                  setIsOpen(false);
                }}
                className={`w-full min-h-[44px] px-3.5 py-2 text-[13px] flex items-center justify-between transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)] font-semibold'
                    : 'text-[var(--text-primary)] hover:bg-[var(--bg-well)]'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span>{l.flag}</span>
                  <span>{l.nativeName}</span>
                </div>
                {isSelected && <Check className="w-4 h-4 text-[var(--accent-primary)]" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
