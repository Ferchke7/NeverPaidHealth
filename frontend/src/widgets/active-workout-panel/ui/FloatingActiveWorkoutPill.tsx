import React from 'react';
import { formatDuration } from '../../../shared/lib/dates.ts';
import { formatWeight } from '../../../shared/lib/units.ts';
import { ActiveWorkout } from '../../../entities/workout/model/types.ts';
import { Button } from '../../../shared/ui/button.tsx';

interface FloatingActiveWorkoutPillProps {
  workout: ActiveWorkout;
  elapsedSeconds: number;
  liveVolume: number;
  unitPref: 'kg' | 'lb' | 'metric' | 'imperial';
  isRestTimerActive: boolean;
  restRemaining: number;
  onOpen: () => void;
  t: (key: string, params?: any) => string;
}

export const FloatingActiveWorkoutPill: React.FC<FloatingActiveWorkoutPillProps> = ({
  workout,
  elapsedSeconds,
  liveVolume,
  unitPref,
  isRestTimerActive,
  restRemaining,
  onOpen,
  t,
}) => {
  const normalizedUnit = unitPref === 'imperial' || unitPref === 'lb' ? 'lb' : 'kg';
  const totalSets = workout.exercises.reduce((acc, ex) => acc + ex.sets.length, 0);
  const doneSets = workout.exercises.reduce(
    (acc, ex) => acc + ex.sets.filter((s) => s.completed).length,
    0
  );

  const currentEx =
    workout.exercises.find((ex) => ex.sets.some((s) => !s.completed)) ||
    workout.exercises[0];

  return (
    <div
      className="fixed left-2.5 right-2.5 bottom-[calc(4.65rem+env(safe-area-inset-bottom,0px))] lg:left-[calc(248px+1.5rem)] lg:right-6 lg:bottom-4 z-40 pointer-events-none"
      role="region"
      aria-label={t('workouts.liveSessionBadge')}
    >
      <div
        onClick={onOpen}
        className="pointer-events-auto max-w-[740px] mx-auto min-h-[54px] px-3 py-2 rounded-[14px] bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-[0_10px_26px_rgba(0,0,0,0.32)] flex items-center gap-2.5 cursor-pointer"
      >
        <span className="w-2 h-2 rounded-full bg-[var(--status-ok)] shrink-0" />

        <div className="flex-1 min-w-0">
          <div className="text-[13.5px] font-semibold text-[var(--text-primary)] truncate">
            {workout.name}
            {currentEx ? ` · ${currentEx.exerciseName}` : ''}
          </div>
          <div className="flex items-center gap-1.5 text-[12px] text-[var(--text-secondary)] tabular-nums truncate">
            <span>{formatDuration(elapsedSeconds)}</span>
            <span>·</span>
            <span>
              {doneSets}/{totalSets} {t('common.sets')}
            </span>
            {liveVolume > 0 && (
              <>
                <span>·</span>
                <span>{formatWeight(liveVolume, normalizedUnit)}</span>
              </>
            )}
            {isRestTimerActive && (
              <>
                <span>·</span>
                <span className="text-[var(--status-ok)] font-semibold">
                  {t('workouts.restingBadge', { time: formatDuration(restRemaining) })}
                </span>
              </>
            )}
          </div>
        </div>

        <Button
          variant="primary"
          size="xs"
          onClick={(e) => {
            e.stopPropagation();
            onOpen();
          }}
          className="shrink-0 h-11 min-h-[44px] px-3.5 text-[12.5px] rounded-[10px]"
        >
          {t('nav.continue')}
        </Button>
      </div>
    </div>
  );
};
