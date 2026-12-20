import React, { useState } from 'react';
import { Plus, SlidersHorizontal } from 'lucide-react';
import { Button } from '../../../shared/ui/button.tsx';
import { TodoCategory } from '../../../entities/todo/model/types.ts';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';

interface TodoQuickAddProps {
  onAdd: (title: string, category: TodoCategory) => void;
  onOpenDetailed?: () => void;
  isLoading?: boolean;
}

export const TodoQuickAdd: React.FC<TodoQuickAddProps> = ({
  onAdd,
  onOpenDetailed,
  isLoading = false,
}) => {
  const { t } = useTranslation();
  const [title, setTitle] = useState('');

  const handleSubmit = (e?: React.SyntheticEvent) => {
    if (e && typeof e.preventDefault === 'function') {
      e.preventDefault();
    }
    const trimmed = title.trim();
    if (!trimmed || isLoading) return;
    onAdd(trimmed, 'work');
    setTitle('');
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="flex items-center gap-2 bg-[var(--bg-surface)] border border-[var(--border-subtle)] focus-within:border-[var(--accent-primary)] rounded-[14px] px-3 py-1.5 transition-colors"
    >
      <input
        type="text"
        placeholder={t('todo.quickAddPlaceholder')}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        disabled={isLoading}
        className="bg-transparent flex-1 min-w-0 h-10 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
      />

      {onOpenDetailed && (
        <button
          type="button"
          onClick={onOpenDetailed}
          className="w-10 h-10 rounded-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-well)] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          title={t('todo.modalTitleNew')}
          aria-label={t('todo.modalTitleNew')}
        >
          <SlidersHorizontal className="w-4 h-4" />
        </button>
      )}

      <Button
        size="sm"
        variant="primary"
        type="submit"
        disabled={!title.trim() || isLoading}
        isLoading={isLoading}
        className="shrink-0"
      >
        <Plus className="w-4 h-4" />
        <span className="hidden sm:inline">{t('common.add')}</span>
      </Button>
    </form>
  );
};
