import React, { useState, useEffect } from 'react';
import { Plus, Trash2, ChevronUp, ChevronDown, ArrowLeftRight } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../../shared/api/client.ts';
import { Button } from '../../../shared/ui/button.tsx';
import { Input, Textarea } from '../../../shared/ui/input.tsx';
import { Modal } from '../../../shared/ui/modal.tsx';
import { ExercisePickerModal } from '../../exercise-picker/ui/ExercisePickerModal.tsx';
import { Exercise } from '../../../entities/exercise/model/types.ts';
import { ExerciseThumbnail } from '../../../entities/exercise/ui/ExerciseThumbnail.tsx';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';

interface RoutineExerciseFormItem {
  exercise_id: string;
  exercise_name: string;
  target_sets: string;
  target_reps_min: string;
  target_reps_max: string;
}

interface RoutineEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved?: (routineId: string) => void;
  initialRoutine?: {
    id?: string;
    name?: string;
    notes?: string;
    user_id?: string;
    exercises?: Array<{
      exercise_id?: string;
      exerciseId?: string;
      id?: string;
      exercise_name?: string;
      exerciseName?: string;
      name?: string;
      target_sets?: number;
      targetSets?: number;
      target_reps_min?: number;
      target_reps_max?: number;
    }>;
  } | null;
}

function normalizeRoutineBaseName(raw?: string): string {
  let s = (raw || '').toLowerCase().trim();
  const suffixes = ['(custom)', '(своя)', '(shaxsiy)'];
  let changed = true;
  while (changed) {
    changed = false;
    for (const suffix of suffixes) {
      if (s.endsWith(suffix)) {
        s = s.slice(0, -suffix.length).trim();
        changed = true;
      }
    }
  }
  return s;
}

export const RoutineEditorModal: React.FC<RoutineEditorModalProps> = ({
  isOpen,
  onClose,
  onSaved,
  initialRoutine,
}) => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [exercises, setExercises] = useState<RoutineExerciseFormItem[]>([]);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [replacingIndex, setReplacingIndex] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isSystemRoutine =
    !initialRoutine?.user_id ||
    initialRoutine?.user_id === '00000000-0000-0000-0000-000000000000';

  const existingPersonalCopy = React.useMemo(() => {
    if (!isOpen || !initialRoutine || !isSystemRoutine) return null;
    const cached = queryClient.getQueryData<any[]>(['routines']);
    if (!Array.isArray(cached)) return null;
    const base = normalizeRoutineBaseName(initialRoutine.name);
    if (!base) return null;
    return (
      cached.find(
        (r) =>
          r?.user_id &&
          r.user_id !== '00000000-0000-0000-0000-000000000000' &&
          normalizeRoutineBaseName(r.name) === base
      ) || null
    );
  }, [isOpen, initialRoutine, isSystemRoutine, queryClient]);

  const effectiveSource = existingPersonalCopy || initialRoutine;

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (effectiveSource) {
      const customSuffix = t('routines.customSuffix');
      const isEditingSystemDirectly = isSystemRoutine && !existingPersonalCopy;
      const defaultName = isEditingSystemDirectly
        ? effectiveSource.name?.includes(customSuffix)
          ? effectiveSource.name
          : `${effectiveSource.name || t('routines.defaultName')} ${customSuffix}`
        : effectiveSource.name || '';

      setName(defaultName);
      setNotes(effectiveSource.notes || '');
      const initialExs = (effectiveSource.exercises || []).map((e: any) => ({
        exercise_id: e.exercise_id || e.exerciseId || e.id || '',
        exercise_name: e.exercise_name || e.exerciseName || e.name || t('routines.defaultName'),
        target_sets: String(e.target_sets || e.targetSets || 3),
        target_reps_min: String(e.target_reps_min || 8),
        target_reps_max: String(e.target_reps_max || 12),
      }));
      setExercises(initialExs);
    } else {
      setName('');
      setNotes('');
      setExercises([]);
    }
  }, [isOpen, initialRoutine, effectiveSource, existingPersonalCopy, isSystemRoutine, t]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!name.trim()) {
        throw new Error(t('routines.nameRequired'));
      }
      if (exercises.length === 0) {
        throw new Error(t('routines.addAtLeastOneExercise'));
      }

      const payload = {
        name: name.trim(),
        notes: notes.trim(),
        exercises: exercises.map((ex, idx) => {
          const sets = Math.max(1, Math.min(30, parseInt(ex.target_sets, 10) || 3));
          const minReps = Math.max(1, Math.min(200, parseInt(ex.target_reps_min, 10) || 8));
          const maxReps = Math.max(minReps, Math.min(200, parseInt(ex.target_reps_max, 10) || minReps));
          return {
            exercise_id: ex.exercise_id,
            exercise_name: ex.exercise_name,
            order_index: idx,
            target_sets: sets,
            target_reps_min: minReps,
            target_reps_max: maxReps,
          };
        }),
      };

      const targetId = existingPersonalCopy?.id || (!isSystemRoutine ? initialRoutine?.id : undefined);
      if (targetId) {
        return apiClient(`/routines/${targetId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      }

      return apiClient('/routines', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: (data: any) => {
      if (data?.id) {
        queryClient.setQueryData<any[] | undefined>(['routines'], (old) => {
          if (!Array.isArray(old)) return old;
          const idx = old.findIndex((r) => r.id === data.id);
          if (idx >= 0) {
            return old.map((r, i) => (i === idx ? data : r));
          }
          return [data, ...old];
        });
      }
      void queryClient.invalidateQueries({ queryKey: ['routines'] });
      setName('');
      setNotes('');
      setExercises([]);
      setError(null);
      onClose();
      if (onSaved && data?.id) {
        onSaved(data.id);
      }
    },
    onError: (err: any) => {
      setError(err.message || t('routines.saveError'));
    },
  });

  const handleSelectExercise = (exercise: Exercise) => {
    if (replacingIndex !== null) {
      setExercises((prev) =>
        prev.map((item, i) =>
          i === replacingIndex
            ? {
                ...item,
                exercise_id: exercise.id,
                exercise_name: exercise.name,
              }
            : item
        )
      );
      setReplacingIndex(null);
      return;
    }

    if (exercises.some((e) => e.exercise_id === exercise.id)) {
      return;
    }

    setExercises((prev) => [
      ...prev,
      {
        exercise_id: exercise.id,
        exercise_name: exercise.name,
        target_sets: '3',
        target_reps_min: '8',
        target_reps_max: '12',
      },
    ]);
  };

  const updateExercise = (index: number, updates: Partial<RoutineExerciseFormItem>) => {
    setExercises((prev) =>
      prev.map((item, i) => (i === index ? { ...item, ...updates } : item))
    );
  };

  const removeExercise = (index: number) => {
    setExercises((prev) => prev.filter((_, i) => i !== index));
  };

  const moveExercise = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= exercises.length) return;
    setExercises((prev) => {
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[targetIndex];
      copy[targetIndex] = temp;
      return copy;
    });
  };

  const numInputClass =
    'w-full h-11 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[10px] px-2 text-center font-bold tabular-nums text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-primary)]';

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        size="lg"
        title={
          initialRoutine
            ? isSystemRoutine
              ? t('routines.editorCustomizing')
              : t('routines.editorEditing')
            : t('routines.editorCreating')
        }
        subtitle={
          isSystemRoutine && initialRoutine
            ? t('routines.basedOn', { name: initialRoutine.name || '' })
            : t('routines.editorSubtitle')
        }
        footer={
          <>
            <Button variant="outline" onClick={onClose} size="md">
              {t('common.cancel')}
            </Button>
            <Button
              variant="primary"
              size="md"
              isLoading={saveMutation.isPending}
              onClick={() => saveMutation.mutate()}
              disabled={!name.trim() || exercises.length === 0}
            >
              {initialRoutine && !isSystemRoutine ? t('routines.saveChanges') : t('routines.saveRoutine')}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {error && (
            <div className="p-3 bg-[var(--status-err-bg)] border border-[var(--status-err)]/30 rounded-[12px] text-[var(--status-err)] text-xs font-medium">
              {error}
            </div>
          )}

          <div className="space-y-3">
            <Input
              label={t('routines.nameLabel')}
              placeholder={t('routines.namePlaceholder')}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />

            <Textarea
              label={t('routines.notesLabel')}
              placeholder={t('routines.notesPlaceholder')}
              value={notes}
              rows={2}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                {t('routines.exercisesCount', { count: exercises.length })}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setReplacingIndex(null);
                  setIsPickerOpen(true);
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                {t('routines.addExercise')}
              </Button>
            </div>

            {exercises.length === 0 ? (
              <div className="text-center py-7 border border-[var(--border-subtle)] rounded-[14px] p-5 bg-[var(--bg-well)]">
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  {t('routines.noExercisesAdded')}
                </p>
                <p className="text-xs text-[var(--text-secondary)] mt-1 mb-4">
                  {t('routines.noExercisesDesc')}
                </p>
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  onClick={() => {
                    setReplacingIndex(null);
                    setIsPickerOpen(true);
                  }}
                >
                  <Plus className="w-4 h-4" />
                  {t('routines.selectExercise')}
                </Button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {exercises.map((item, idx) => (
                  <div
                    key={`${item.exercise_id}-${idx}`}
                    className="bg-[var(--bg-well)] border border-[var(--border-subtle)] p-3.5 rounded-[14px] space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <ExerciseThumbnail
                          exerciseName={item.exercise_name}
                          size="sm"
                          className="shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold tabular-nums text-[var(--accent-primary)] shrink-0">
                              #{idx + 1}
                            </span>
                            <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                              {item.exercise_name}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setReplacingIndex(idx);
                            setIsPickerOpen(true);
                          }}
                          className="w-9 h-9 inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--accent-primary)] rounded-[8px] hover:bg-[var(--bg-surface)] transition-colors cursor-pointer"
                          title={t('routines.replaceExercise')}
                        >
                          <ArrowLeftRight className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveExercise(idx, 'up')}
                          className="w-9 h-9 inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-30 rounded-[8px] hover:bg-[var(--bg-surface)] transition-colors cursor-pointer"
                          title={t('routines.moveUp')}
                        >
                          <ChevronUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === exercises.length - 1}
                          onClick={() => moveExercise(idx, 'down')}
                          className="w-9 h-9 inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-30 rounded-[8px] hover:bg-[var(--bg-surface)] transition-colors cursor-pointer"
                          title={t('routines.moveDown')}
                        >
                          <ChevronDown className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeExercise(idx)}
                          className="w-9 h-9 inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--status-err)] rounded-[8px] hover:bg-[var(--status-err-bg)] transition-colors cursor-pointer"
                          title={t('common.delete')}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--border-subtle)]">
                      <div>
                        <label className="text-[11px] font-medium text-[var(--text-secondary)] block mb-1">
                          {t('routines.sets')}
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          placeholder="3"
                          value={item.target_sets}
                          onChange={(e) =>
                            updateExercise(idx, {
                              target_sets: e.target.value.replace(/[^0-9]/g, ''),
                            })
                          }
                          className={numInputClass}
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-medium text-[var(--text-secondary)] block mb-1">
                          {t('routines.minReps')}
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          placeholder="8"
                          value={item.target_reps_min}
                          onChange={(e) =>
                            updateExercise(idx, {
                              target_reps_min: e.target.value.replace(/[^0-9]/g, ''),
                            })
                          }
                          className={numInputClass}
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-medium text-[var(--text-secondary)] block mb-1">
                          {t('routines.maxReps')}
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          placeholder="12"
                          value={item.target_reps_max}
                          onChange={(e) =>
                            updateExercise(idx, {
                              target_reps_max: e.target.value.replace(/[^0-9]/g, ''),
                            })
                          }
                          className={numInputClass}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </Modal>

      <ExercisePickerModal
        isOpen={isPickerOpen}
        onClose={() => {
          setIsPickerOpen(false);
          setReplacingIndex(null);
        }}
        onSelectExercise={handleSelectExercise}
      />
    </>
  );
};
