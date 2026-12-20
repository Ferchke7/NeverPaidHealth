import React, { useState } from 'react';
import { Bug, Sparkles, Zap, MessageSquarePlus, CheckCircle2 } from 'lucide-react';
import { Modal } from '../../../shared/ui/modal.tsx';
import { Button } from '../../../shared/ui/button.tsx';
import { Input, Textarea } from '../../../shared/ui/input.tsx';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../../shared/api/client.ts';
import { useAuthStore } from '../../../entities/user/model/authStore.ts';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';

interface FeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const FeedbackModal: React.FC<FeedbackModalProps> = ({ isOpen, onClose }) => {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();

  const [category, setCategory] = useState<'bug' | 'feature' | 'improvement'>('bug');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);

  const submitMutation = useMutation({
    mutationFn: async () => {
      return apiClient('/feedback', {
        method: 'POST',
        body: JSON.stringify({
          category,
          title,
          description,
          author_name: user?.display_name || t('profile.athleteFallback'),
        }),
      });
    },
    onSuccess: () => {
      setIsSuccess(true);
      void queryClient.invalidateQueries({ queryKey: ['feedback'] });
      void queryClient.invalidateQueries({ queryKey: ['platform', 'stats'] });
      setTimeout(() => {
        setIsSuccess(false);
        setTitle('');
        setDescription('');
        onClose();
      }, 1500);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) return;
    submitMutation.mutate();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      icon={<MessageSquarePlus className="w-5 h-5 text-[var(--accent-primary)]" />}
      title={t('feedback.title')}
    >
      {isSuccess ? (
        <div className="py-8 text-center space-y-2">
          <div className="w-12 h-12 rounded-full bg-[var(--status-ok-bg)] text-[var(--status-ok)] mx-auto flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h4 className="text-sm font-bold text-[var(--text-primary)]">{t('feedback.thanksTitle')}</h4>
          <p className="text-xs text-[var(--text-secondary)]">{t('feedback.thanksDesc')}</p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[var(--text-secondary)]">
              {t('feedback.typeLabel')}
            </label>
            <div className="grid grid-cols-3 gap-2">
              <Button
                variant={category === 'bug' ? 'danger' : 'outline'}
                size="sm"
                onClick={() => setCategory('bug')}
              >
                <Bug className="w-3.5 h-3.5" />
                <span>{t('feedback.typeBug')}</span>
              </Button>

              <Button
                variant={category === 'feature' ? 'flat' : 'outline'}
                size="sm"
                onClick={() => setCategory('feature')}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{t('feedback.typeFeature')}</span>
              </Button>

              <Button
                variant={category === 'improvement' ? 'flat' : 'outline'}
                size="sm"
                onClick={() => setCategory('improvement')}
              >
                <Zap className="w-3.5 h-3.5" />
                <span>{t('feedback.typeUx')}</span>
              </Button>
            </div>
          </div>

          <Input
            label={t('feedback.summaryLabel')}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t('feedback.summaryPlaceholder')}
            required
          />

          <Textarea
            label={t('feedback.detailsLabel')}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t('feedback.detailsPlaceholder')}
            rows={4}
            required
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" size="sm" type="button" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="primary"
              size="sm"
              type="submit"
              isLoading={submitMutation.isPending}
              disabled={!title.trim() || !description.trim()}
            >
              {t('coach.send')}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
};
