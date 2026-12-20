import React from 'react';
import { Smartphone, Share, PlusSquare, CheckCircle } from 'lucide-react';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';
import { Button } from '../../../shared/ui/button.tsx';
import { Modal } from '../../../shared/ui/modal.tsx';

interface PWAInstallModalProps {
  isOpen: boolean;
  onClose: () => void;
  isIOS?: boolean;
}

export const PWAInstallModal: React.FC<PWAInstallModalProps> = ({
  isOpen,
  onClose,
  isIOS = true,
}) => {
  const { t } = useTranslation();

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      icon={
        <div className="w-10 h-10 rounded-[12px] bg-[var(--accent-soft)] p-1.5 flex items-center justify-center">
          <img src="/icons/icon.svg" alt="duda.uz" className="w-full h-full" />
        </div>
      }
      title={t('pwa.installTitle')}
      subtitle={t('pwa.installDesc')}
      footer={
        <Button variant="primary" className="w-full" onClick={onClose}>
          {t('common.done')}
        </Button>
      }
    >
      <div className="space-y-4">
        {isIOS ? (
          <div className="space-y-3 bg-[var(--bg-well)] p-4 rounded-[14px] border border-[var(--border-subtle)]">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-[10px] bg-[var(--accent-soft)] text-[var(--accent-primary)] flex items-center justify-center shrink-0 mt-0.5">
                <Share className="w-4 h-4" />
              </div>
              <div className="text-xs">
                <div className="font-semibold text-[var(--text-primary)]">{t('pwa.iosStep1')}</div>
                <div className="text-[var(--text-secondary)] mt-0.5">{t('pwa.iosStep1Desc')}</div>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-[10px] bg-[var(--accent-soft)] text-[var(--accent-primary)] flex items-center justify-center shrink-0 mt-0.5">
                <PlusSquare className="w-4 h-4" />
              </div>
              <div className="text-xs">
                <div className="font-semibold text-[var(--text-primary)]">{t('pwa.iosStep2')}</div>
                <div className="text-[var(--text-secondary)] mt-0.5">{t('pwa.iosStep2Desc')}</div>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-[10px] bg-[var(--status-ok-bg)] text-[var(--status-ok)] flex items-center justify-center shrink-0 mt-0.5">
                <CheckCircle className="w-4 h-4" />
              </div>
              <div className="text-xs">
                <div className="font-semibold text-[var(--text-primary)]">{t('pwa.iosStep3')}</div>
                <div className="text-[var(--text-secondary)] mt-0.5">{t('pwa.iosStep3Desc')}</div>
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-[var(--bg-well)] p-4 rounded-[14px] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
            <div className="flex items-center gap-2 mb-2 text-[var(--accent-primary)] font-semibold">
              <Smartphone className="w-4 h-4" />
              <span>Android / Chrome</span>
            </div>
            <p>{t('pwa.androidPrompt')}</p>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2 text-[11.5px] text-[var(--text-secondary)]">
          <div className="bg-[var(--bg-well)] p-2.5 rounded-[10px] flex items-center gap-1.5">
            <span className="text-[var(--status-ok)] font-bold">✓</span> {t('pwa.featureNoAddressBar')}
          </div>
          <div className="bg-[var(--bg-well)] p-2.5 rounded-[10px] flex items-center gap-1.5">
            <span className="text-[var(--status-ok)] font-bold">✓</span> {t('pwa.featureOffline')}
          </div>
          <div className="bg-[var(--bg-well)] p-2.5 rounded-[10px] flex items-center gap-1.5">
            <span className="text-[var(--status-ok)] font-bold">✓</span> {t('pwa.featureInstant')}
          </div>
          <div className="bg-[var(--bg-well)] p-2.5 rounded-[10px] flex items-center gap-1.5">
            <span className="text-[var(--status-ok)] font-bold">✓</span> {t('pwa.featureFullscreen')}
          </div>
        </div>
      </div>
    </Modal>
  );
};
