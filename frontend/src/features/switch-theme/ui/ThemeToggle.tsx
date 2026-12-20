import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useThemeStore } from '../../../shared/lib/theme/themeStore.ts';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';
import { Button } from '../../../shared/ui/button.tsx';

interface ThemeToggleProps {
  variant?: 'icon' | 'pill' | 'segmented';
  className?: string;
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({
  variant = 'icon',
  className = '',
}) => {
  const { theme, setTheme, toggleTheme } = useThemeStore();
  const { t } = useTranslation();

  const lightLabel = t('theme.light');
  const darkLabel = t('theme.dark');

  if (variant === 'segmented') {
    return (
      <div
        className={`grid grid-cols-2 gap-1 p-1 rounded-[12px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] ${className}`}
        role="group"
        aria-label={t('theme.label')}
      >
        <Button
          variant={theme === 'light' ? 'secondary' : 'ghost'}
          size="sm"
          onClick={() => setTheme('light')}
          className="rounded-[9px] h-11 min-h-[44px]"
        >
          <Sun className="w-4 h-4" />
          <span>{lightLabel}</span>
        </Button>
        <Button
          variant={theme === 'dark' ? 'secondary' : 'ghost'}
          size="sm"
          onClick={() => setTheme('dark')}
          className="rounded-[9px] h-11 min-h-[44px]"
        >
          <Moon className="w-4 h-4" />
          <span>{darkLabel}</span>
        </Button>
      </div>
    );
  }

  if (variant === 'pill') {
    return (
      <Button
        variant="outline"
        size="sm"
        onClick={toggleTheme}
        aria-label={theme === 'dark' ? lightLabel : darkLabel}
        className={className}
      >
        {theme === 'dark' ? (
          <>
            <Sun className="w-4 h-4 text-[var(--accent-primary)]" />
            <span>{lightLabel}</span>
          </>
        ) : (
          <>
            <Moon className="w-4 h-4 text-[var(--accent-primary)]" />
            <span>{darkLabel}</span>
          </>
        )}
      </Button>
    );
  }

  return (
    <Button
      variant="outline"
      size="sm"
      isIconOnly
      onClick={toggleTheme}
      title={theme === 'dark' ? lightLabel : darkLabel}
      aria-label={theme === 'dark' ? lightLabel : darkLabel}
      className={className}
    >
      {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
    </Button>
  );
};
