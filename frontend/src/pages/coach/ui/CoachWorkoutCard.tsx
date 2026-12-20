import React, { useState } from 'react';
import { Play, BookmarkPlus, Check, Clock, Zap, Dumbbell } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../../shared/api/client.ts';
import { Button } from '../../../shared/ui/button.tsx';
import { Badge } from '../../../shared/ui/card.tsx';
import { useStartWorkout } from '../../../features/start-workout/model/useStartWorkout.ts';
import { formatWeight } from '../../../shared/lib/units.ts';
import { useAuthStore } from '../../../entities/user/model/authStore.ts';
import { generateUUID } from '../../../shared/lib/uuid.ts';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';

export interface SuggestedExercise {
  exercise_id?: string;
  exercise_name: string;
  muscle_group?: string;
  target_sets: number;
  target_reps: number;
  target_weight_kg?: number;
  rest_seconds?: number;
  note?: string;
}

export interface SuggestedWorkoutAction {
  title: string;
  subtitle?: string;
  estimated_minutes: number;
  target_rir: string;
  exercises: SuggestedExercise[];
}

interface CoachWorkoutCardProps {
  workout: SuggestedWorkoutAction;
}

export const CoachWorkoutCard: React.FC<CoachWorkoutCardProps> = ({ workout }) => {
  const { t } = useTranslation();
  const unitPref = useAuthStore((s) => s.unitPreference);
  const startWorkout = useStartWorkout();
  const queryClient = useQueryClient();
  const [isSaving, setIsSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(false);

  if (!workout || !workout.exercises || workout.exercises.length === 0) {
    return null;
  }

  const handleStart = async () => {
    await startWorkout({
      name: workout.title,
      exercises: workout.exercises.map((ex) => ({
        exercise_id: ex.exercise_id || generateUUID(),
        exercise_name: ex.exercise_name,
        target_sets: ex.target_sets || 3,
        target_reps: ex.target_reps || 10,
        target_weight_kg: ex.target_weight_kg || 0,
      })),
    });
  };

  const handleSaveRoutine = async () => {
    if (isSaving || isSaved) return;
    setIsSaving(true);
    try {
      await apiClient('/routines', {
        method: 'POST',
        body: JSON.stringify({
          name: workout.title,
          notes: workout.subtitle
            ? `${workout.subtitle} (${workout.target_rir})`
            : workout.target_rir,
          exercises: workout.exercises.map((ex, idx) => ({
            exercise_id:
              ex.exercise_id &&
              ex.exercise_id !== '00000000-0000-0000-0000-000000000000'
                ? ex.exercise_id
                : generateUUID(),
            exercise_name: ex.exercise_name,
            order_index: idx,
            target_sets: ex.target_sets || 3,
            target_reps_min: Math.max(1, (ex.target_reps || 10) - 2),
            target_reps_max: ex.target_reps || 10,
          })),
        }),
      });
      setIsSaved(true);
      void queryClient.invalidateQueries({ queryKey: ['routines'] });
    } catch {
      // Ignore save error
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="w-full max-w-full min-w-0 overflow-hidden rounded-[14px] bg-[var(--bg-well)] border border-[var(--border-subtle)] p-3.5 space-y-3">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2 min-w-0">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <Dumbbell className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
            <h4 className="text-sm font-bold text-[var(--text-primary)] truncate">
              {workout.title}
            </h4>
          </div>
          {workout.subtitle && (
            <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
              {workout.subtitle}
            </p>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {workout.target_rir && (
            <Badge variant="brand" size="sm">
              <Zap className="w-2.5 h-2.5" />
              <span>{workout.target_rir}</span>
            </Badge>
          )}
          {workout.estimated_minutes > 0 && (
            <Badge variant="neutral" size="sm">
              <Clock className="w-2.5 h-2.5" />
              <span>
                {workout.estimated_minutes} {t('common.min')}
              </span>
            </Badge>
          )}
        </div>
      </div>

      {/* Full Exercise Preview List before starting */}
      <div className="divide-y divide-[var(--border-subtle)] rounded-[10px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 py-1">
        {workout.exercises.map((ex, i) => (
          <div
            key={i}
            className="py-2 flex items-center justify-between gap-2 text-xs"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[11px] font-bold tabular-nums text-[var(--accent-primary)] shrink-0">
                {i + 1}.
              </span>
              <span className="text-[var(--text-primary)] font-semibold truncate">
                {ex.exercise_name}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
              <span className="text-[var(--text-secondary)] font-semibold">
                {ex.target_sets} × {ex.target_reps}
              </span>
              {ex.target_weight_kg && ex.target_weight_kg > 0 ? (
                <span className="text-[var(--accent-primary)] font-bold">
                  · {formatWeight(ex.target_weight_kg, unitPref)}
                </span>
              ) : null}
            </div>
          </div>
        ))}
      </div>

      {/* Actions */}
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="primary"
          size="sm"
          className="flex-1"
          onClick={() => void handleStart()}
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>{t('coach.startCardWorkout')}</span>
        </Button>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isSaving || isSaved}
          onClick={() => void handleSaveRoutine()}
        >
          {isSaved ? (
            <>
              <Check className="w-3.5 h-3.5 text-[var(--status-ok)]" />
              <span>{t('coach.savedToRoutines')}</span>
            </>
          ) : (
            <>
              <BookmarkPlus className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
              <span>{t('coach.saveToRoutines')}</span>
            </>
          )}
        </Button>
      </div>
    </div>
  );
};
