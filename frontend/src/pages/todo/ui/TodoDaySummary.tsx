import React from 'react';
import { Card } from '../../../shared/ui/card.tsx';
import { ProgressBar } from '../../../shared/ui/progress.tsx';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';

interface TodoDaySummaryProps {
  completedTasks: number;
  totalTasks: number;
  totalPlannedMinutes?: number;
  totalSpentMinutes: number;
}

export const TodoDaySummary: React.FC<TodoDaySummaryProps> = ({
  completedTasks,
  totalTasks,
  totalSpentMinutes,
}) => {
  const { t } = useTranslation();

  const taskProgress =
    totalTasks > 0 ? Math.min(100, Math.round((completedTasks / totalTasks) * 100)) : 0;

  return (
    <Card className="p-4 space-y-2.5">
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="font-semibold text-[var(--text-primary)] tabular-nums">
          {t('todo.completedOf', { completed: completedTasks, total: totalTasks })}
        </span>
        <span className="font-semibold text-[var(--text-secondary)] tabular-nums">
          {t('todo.focusSpentSummary', { minutes: totalSpentMinutes })}
        </span>
      </div>

      <ProgressBar
        value={taskProgress}
        color={taskProgress === 100 && totalTasks > 0 ? 'success' : 'brand'}
      />
    </Card>
  );
};
