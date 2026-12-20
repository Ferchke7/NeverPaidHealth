import React from 'react';
import { Download, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../model/usePWAInstall.ts';
import { PWAInstallModal } from './PWAInstallModal.tsx';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';
import { Button } from '../../../shared/ui/button.tsx';
import { Card } from '../../../shared/ui/card.tsx';

interface PWAInstallButtonProps {
  variant?: 'button' | 'card' | 'compact';
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'button',
  className = '',
}) => {
  const {
    canInstall,
    isIOS,
    isIOSModalOpen,
    promptInstall,
    closeGuide,
  } = usePWAInstall();

  const { t } = useTranslation();

  // Strictly render ONLY when browser/OS actually supports installation (`canInstall === true`)
  if (!canInstall) {
    return null;
  }

  if (variant === 'card') {
    return (
      <>
        <Card className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${className}`}>
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-[12px] bg-[var(--accent-soft)] text-[var(--accent-primary)] flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[14.5px] font-semibold text-[var(--text-primary)]">
                {t('pwa.installApp')}
              </div>
              <div className="text-[12.5px] text-[var(--text-secondary)] line-clamp-2">
                {t('pwa.installDesc')}
              </div>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={promptInstall}
            className="w-full sm:w-auto shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>{t('pwa.installBtn')}</span>
          </Button>
        </Card>

        <PWAInstallModal
          isOpen={isIOSModalOpen}
          onClose={closeGuide}
          isIOS={isIOS}
        />
      </>
    );
  }

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={promptInstall}
        className={className}
        title={t('pwa.installApp')}
      >
        <Download className="w-4 h-4" />
        <span>{t('pwa.installBtn')}</span>
      </Button>

      <PWAInstallModal
        isOpen={isIOSModalOpen}
        onClose={closeGuide}
        isIOS={isIOS}
      />
    </>
  );
};
