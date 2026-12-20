import React from 'react';
import { GoogleSignInButton } from '../../../features/auth-google/ui/AuthButtons.tsx';
import { LanguageSwitchToggle } from '../../../features/switch-language/ui/LanguageSwitchToggle.tsx';
import { ThemeToggle } from '../../../features/switch-theme/ui/ThemeToggle.tsx';
import { Card } from '../../../shared/ui/card.tsx';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';
import { usePageSEO } from '../../../shared/lib/seo/usePageSEO.ts';

export const LoginPage: React.FC = () => {
  usePageSEO({ pageKey: 'login', canonicalPath: '/login' });
  const { t } = useTranslation();

  return (
    <div className="min-h-[100dvh] w-full bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      {/* Compact Top Bar (fits cleanly on 320px without clipping!) */}
      <header className="w-full max-w-[960px] mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="text-[var(--accent-primary)] text-base leading-none"
            aria-hidden="true"
          >
            ◆
          </span>
          <span className="text-lg font-extrabold tracking-tight text-[var(--text-primary)] truncate">
            duda.uz
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <LanguageSwitchToggle variant="dropdown" />
          <ThemeToggle variant="icon" />
        </div>
      </header>

      {/* Centered Minimalist Auth Card */}
      <main className="flex-1 flex items-center justify-center px-4 pb-12">
        <div className="w-full max-w-[400px] space-y-6">
          <div className="space-y-2 text-center">
            <h1 className="text-[26px] sm:text-[30px] font-extrabold leading-[1.15] tracking-tight text-[var(--text-primary)]">
              {t('auth.headline')}
            </h1>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              {t('auth.signInSubtitle')}
            </p>
          </div>

          <Card className="p-5 sm:p-6">
            <GoogleSignInButton />
          </Card>
        </div>
      </main>
    </div>
  );
};

export default LoginPage;
