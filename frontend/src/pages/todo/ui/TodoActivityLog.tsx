import React from 'react';
import { History, CheckCircle2, Trash2, Timer } from 'lucide-react';
import { Card } from '../../../shared/ui/card.tsx';
import { ActivityLogItem, TodoCategory } from '../../../entities/todo/model/types.ts';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';

interface TodoActivityLogProps {
  logs: ActivityLogItem[];
  selectedDate: string;
  onDeleteLog: (id: string) => void;
}

export const TodoActivityLog: React.FC<TodoActivityLogProps> = ({
  logs,
  selectedDate,
  onDeleteLog,
}) => {
  const { t } = useTranslation();

  // Only actual focus logs contribute to focus minutes
  const focusLogs = logs.filter((l) => l.session_type !== 'task_completed');
  const totalMinutes = focusLogs.reduce((acc, l) => acc + (l.duration_minutes || 0), 0);

  const getCategoryLabel = (cat: TodoCategory) =>
    t(`todo.cat.${cat}` as Parameters<typeof t>[0]) || cat;

  return (
    <Card className="p-4 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap border-b border-[var(--border-subtle)] pb-2.5">
        <h2 className="text-xs font-bold text-[var(--text-primary)] flex items-center gap-1.5">
          <History className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
          <span>{t('todo.sessionsLog', { date: selectedDate })}</span>
        </h2>
        <span className="text-xs text-[var(--text-secondary)] tabular-nums">
          {t('todo.focusSpentSummary', { minutes: totalMinutes })}
        </span>
      </div>

      {logs.length === 0 ? (
        <div className="py-5 text-center text-xs text-[var(--text-secondary)]">
          {t('todo.noActivity')}
        </div>
      ) : (
        <div className="divide-y divide-[var(--border-subtle)]">
          {logs.map((log) => {
            const startTime = new Date(log.started_at).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            });
            const isFocus = log.session_type !== 'task_completed';

            return (
              <div
                key={log.id}
                className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div
                    className={`w-8 h-8 rounded-[9px] border flex items-center justify-center shrink-0 ${
                      isFocus
                        ? 'bg-[var(--accent-muted)] border-[var(--accent-primary)]/30 text-[var(--accent-primary)]'
                        : 'bg-[var(--status-ok-bg)] border-[var(--status-ok)]/30 text-[var(--status-ok)]'
                    }`}
                  >
                    {isFocus ? (
                      <Timer className="w-3.5 h-3.5" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                      {log.task_title}
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)] tabular-nums truncate">
                      {startTime} · {getCategoryLabel(log.category)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isFocus && log.duration_minutes > 0 && (
                    <span className="text-xs font-bold text-[var(--accent-primary)] tabular-nums">
                      +{log.duration_minutes} {t('common.min')}
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => onDeleteLog(log.id)}
                    className="w-9 h-9 rounded-[8px] hover:bg-[var(--status-err-bg)] text-[var(--text-muted)] hover:text-[var(--status-err)] flex items-center justify-center transition-colors cursor-pointer"
                    title={t('common.delete')}
                    aria-label={t('common.delete')}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
};
