import React, { useState } from 'react';
import {
  Clock,
  Play,
  Check,
  Video,
  ExternalLink,
  Trash2,
  Pencil,
  ArrowRight,
  MoreHorizontal,
  Repeat,
} from 'lucide-react';
import { TodoItem, TodoCategory } from '../../../entities/todo/model/types.ts';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';

interface TodoItemCardProps {
  item: TodoItem;
  isToday: boolean;
  isEditing?: boolean;
  onToggle: (id: string) => void;
  onStartFocus: (item: TodoItem) => void;
  onMoveToTomorrow?: (item: TodoItem) => void;
  onEdit: (item: TodoItem) => void;
  onDelete: (item: TodoItem) => void;
}

export const TodoItemCard: React.FC<TodoItemCardProps> = ({
  item,
  onToggle,
  onStartFocus,
  onMoveToTomorrow,
  onEdit,
  onDelete,
}) => {
  const { t } = useTranslation();
  const [menuOpen, setMenuOpen] = useState(false);
  const isDone = item.status === 'completed';

  const getCategoryLabel = (cat: TodoCategory): string =>
    t(`todo.cat.${cat}` as Parameters<typeof t>[0]) || cat;

  const timeString = item.start_time
    ? item.end_time
      ? `${item.start_time}–${item.end_time}`
      : item.start_time
    : null;

  const targetMins = item.target_duration_minutes || 25;
  const spentMins = item.total_spent_minutes || 0;

  return (
    <div
      className={`px-3.5 py-3 flex items-center justify-between gap-2.5 transition-colors ${
        isDone ? 'opacity-65' : ''
      }`}
    >
      {/* Left: Checkbox + Task Details */}
      <div className="flex items-start gap-3 min-w-0 flex-1">
        <button
          type="button"
          onClick={() => onToggle(item.id)}
          className={`w-11 h-11 -ml-1 rounded-[10px] flex items-center justify-center shrink-0 cursor-pointer transition-colors`}
          aria-label={isDone ? t('todo.pendingStatus') : t('todo.doneStatus')}
          aria-pressed={isDone}
        >
          <span
            className={`w-[22px] h-[22px] rounded-[7px] border flex items-center justify-center transition-colors ${
              isDone
                ? 'bg-[var(--status-ok)] border-[var(--status-ok)] text-[#082019]'
                : 'bg-[var(--bg-well)] border-[var(--border-strong)] text-transparent hover:border-[var(--accent-primary)]'
            }`}
          >
            <Check className="w-3.5 h-3.5 stroke-[3]" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onEdit(item)}
          className="min-w-0 flex-1 text-left py-0.5 cursor-pointer group"
        >
          <div className="flex items-center gap-1.5 flex-wrap">
            <span
              className={`text-[14px] font-semibold leading-snug transition-colors ${
                isDone
                  ? 'line-through text-[var(--text-muted)]'
                  : 'text-[var(--text-primary)] group-hover:text-[var(--accent-primary)]'
              }`}
            >
              {item.title}
            </span>

            {item.event_type === 'habit' && (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[5px] bg-[var(--bg-well)] border border-[var(--border-subtle)] text-[10px] font-semibold text-[var(--text-secondary)]">
                <Repeat className="w-2.5 h-2.5 text-[var(--accent-primary)]" />
                {t('todo.habitBadge')}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap mt-1 text-xs text-[var(--text-secondary)] tabular-nums">
            <span>{getCategoryLabel(item.category)}</span>
            {timeString && (
              <>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3 h-3 text-[var(--text-muted)]" />
                  {timeString}
                </span>
              </>
            )}
            <span>·</span>
            <span>
              {spentMins > 0 ? `${spentMins}/` : ''}
              {targetMins} {t('common.min')}
            </span>

            {item.meeting_url && (
              <a
                href={item.meeting_url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center gap-1 text-[var(--accent-primary)] hover:underline font-semibold"
              >
                <Video className="w-3 h-3" />
                <span>{t('todo.joinMeet')}</span>
                <ExternalLink className="w-2.5 h-2.5" />
              </a>
            )}
          </div>
        </button>
      </div>

      {/* Right: 1-Tap Focus Button + Compact Menu */}
      <div className="flex items-center gap-1 shrink-0 relative">
        {!isDone && (
          <button
            type="button"
            onClick={() => onStartFocus(item)}
            className="w-10 h-10 rounded-[10px] bg-[var(--bg-well)] hover:bg-[var(--accent-muted)] border border-[var(--border-subtle)] text-[var(--accent-primary)] flex items-center justify-center transition-colors cursor-pointer"
            title={t('todo.startPomodoro')}
            aria-label={`${t('todo.focus')} ${item.title}`}
          >
            <Play className="w-3.5 h-3.5 fill-current" />
          </button>
        )}

        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          className="w-10 h-10 rounded-[10px] hover:bg-[var(--bg-well)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors cursor-pointer"
          aria-label={t('nav.more')}
        >
          <MoreHorizontal className="w-4 h-4" />
        </button>

        {menuOpen && (
          <>
            <div className="fixed inset-0 z-20" onClick={() => setMenuOpen(false)} />
            <div className="absolute right-0 top-11 z-30 w-48 p-1.5 rounded-[14px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shadow-xl space-y-0.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onEdit(item);
                }}
                className="w-full min-h-[38px] px-2.5 rounded-[10px] hover:bg-[var(--bg-well)] text-[var(--text-primary)] flex items-center gap-2 text-left font-medium cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                <span>{t('common.edit')}</span>
              </button>

              {!isDone && item.event_type !== 'habit' && onMoveToTomorrow && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onMoveToTomorrow(item);
                  }}
                  className="w-full min-h-[38px] px-2.5 rounded-[10px] hover:bg-[var(--bg-well)] text-[var(--text-primary)] flex items-center gap-2 text-left font-medium cursor-pointer"
                >
                  <ArrowRight className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                  <span>{t('todo.moveToTomorrow')}</span>
                </button>
              )}

              <div className="my-1 border-t border-[var(--border-subtle)]" />

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onDelete(item);
                }}
                className="w-full min-h-[38px] px-2.5 rounded-[10px] hover:bg-[var(--status-err-bg)] text-[var(--status-err)] flex items-center gap-2 text-left font-semibold cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{t('common.delete')}</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
