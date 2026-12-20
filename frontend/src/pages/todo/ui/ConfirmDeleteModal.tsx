import React from 'react';
import { Trash2 } from 'lucide-react';
import { Modal } from '../../../shared/ui/modal.tsx';
import { Button } from '../../../shared/ui/button.tsx';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';

interface ConfirmDeleteModalProps {
  isOpen: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  onConfirm: () => void;
  isLoading?: boolean;
}

export const ConfirmDeleteModal: React.FC<ConfirmDeleteModalProps> = ({
  isOpen,
  title,
  description,
  onClose,
  onConfirm,
  isLoading = false,
}) => {
  const { t } = useTranslation();

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="sm"
      headerIcon={
        <div className="w-9 h-9 rounded-[10px] bg-[var(--status-err-bg)] border border-[var(--status-err)]/30 flex items-center justify-center text-[var(--status-err)]">
          <Trash2 className="w-4 h-4" />
        </div>
      }
      title={title}
      footer={
        <>
          <Button variant="outline" size="md" onClick={onClose} disabled={isLoading}>
            {t('common.cancel')}
          </Button>
          <Button variant="danger" size="md" onClick={onConfirm} isLoading={isLoading}>
            {t('common.delete')}
          </Button>
        </>
      }
    >
      <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
        {description || t('common.deleteConfirm')}
      </p>
    </Modal>
  );
};
