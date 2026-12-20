import React, { useState, useEffect } from 'react';
import {
  Plus,
  Trash2,
  ChevronUp,
  ChevronDown,
  ArrowLeftRight,
  Globe,
  Lock,
} from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../../shared/api/client.ts';
import { Button } from '../../../shared/ui/button.tsx';
import { Input, Textarea } from '../../../shared/ui/input.tsx';
import { Modal } from '../../../shared/ui/modal.tsx';
import { ExercisePickerModal } from '../../exercise-picker/ui/ExercisePickerModal.tsx';
import { Exercise } from '../../../entities/exercise/model/types.ts';
import { ExerciseThumbnail } from '../../../entities/exercise/ui/ExerciseThumbnail.tsx';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';
import {
  Program,
  SplitType,
  ProgramLevel,
} from '../../../entities/program/model/types.ts';

interface EditableDayExercise {
  exercise_id: string;
  exercise_name: string;
  target_sets: string;
  target_reps_min: string;
  target_reps_max: string;
}

interface EditableProgramDay {
  day_number: number;
  name: string;
  notes: string;
  exercises: EditableDayExercise[];
}

interface ProgramEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved?: (programId: string) => void;
  initialProgram?: Program | null;
}

export const ProgramEditorModal: React.FC<ProgramEditorModalProps> = ({
  isOpen,
  onClose,
  onSaved,
  initialProgram,
}) => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [splitType, setSplitType] = useState<SplitType>('ppl');
  const [level, setLevel] = useState<ProgramLevel>('intermediate');
  const [isPublic, setIsPublic] = useState(false);
  const [days, setDays] = useState<EditableProgramDay[]>([]);
  const [activeDayIndex, setActiveDayIndex] = useState(0);

  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [replacingExerciseIndex, setReplacingExerciseIndex] = useState<number | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (initialProgram) {
      setName(initialProgram.name || '');
      setDescription(initialProgram.description || '');
      setSplitType(initialProgram.split_type || 'ppl');
      setLevel(initialProgram.level || 'intermediate');
      setIsPublic(Boolean(initialProgram.is_public));

      if (initialProgram.days && initialProgram.days.length > 0) {
        setDays(
          initialProgram.days.map((d, idx) => ({
            day_number: idx + 1,
            name: d.name || `${t('programs.day')} ${idx + 1}`,
            notes: d.notes || '',
            exercises: (d.exercises || []).map((e) => ({
              exercise_id: e.exercise_id,
              exercise_name: e.exercise_name,
              target_sets: String(e.target_sets || 3),
              target_reps_min: String(e.target_reps_min || 8),
              target_reps_max: String(e.target_reps_max || 12),
            })),
          }))
        );
      } else {
        setDays([
          {
            day_number: 1,
            name: `${t('programs.day')} 1`,
            notes: '',
            exercises: [],
          },
        ]);
      }
      setActiveDayIndex(0);
    } else {
      setName('');
      setDescription('');
      setSplitType('ppl');
      setLevel('intermediate');
      setIsPublic(false);
      setDays([
        {
          day_number: 1,
          name: `${t('programs.day')} 1: Push`,
          notes: '',
          exercises: [],
        },
        {
          day_number: 2,
          name: `${t('programs.day')} 2: Pull`,
          notes: '',
          exercises: [],
        },
        {
          day_number: 3,
          name: `${t('programs.day')} 3: Legs`,
          notes: '',
          exercises: [],
        },
      ]);
      setActiveDayIndex(0);
    }
  }, [isOpen, initialProgram, t]);

  const currentDay = days[activeDayIndex] || days[0];

  const handleAddDay = () => {
    const nextNum = days.length + 1;
    setDays((prev) => [
      ...prev,
      {
        day_number: nextNum,
        name: `${t('programs.day')} ${nextNum}`,
        notes: '',
        exercises: [],
      },
    ]);
    setActiveDayIndex(days.length);
  };

  const handleRemoveDay = (dayIndex: number) => {
    if (days.length <= 1) return;
    const updated = days
      .filter((_, idx) => idx !== dayIndex)
      .map((d, idx) => ({
        ...d,
        day_number: idx + 1,
      }));
    setDays(updated);
    if (activeDayIndex >= updated.length) {
      setActiveDayIndex(updated.length - 1);
    }
  };

  const updateCurrentDay = (updates: Partial<EditableProgramDay>) => {
    setDays((prev) =>
      prev.map((d, idx) => (idx === activeDayIndex ? { ...d, ...updates } : d))
    );
  };

  const handleSelectExercise = (exercise: Exercise) => {
    if (!currentDay) return;

    if (replacingExerciseIndex !== null) {
      const updatedExercises = currentDay.exercises.map((item, i) =>
        i === replacingExerciseIndex
          ? {
              ...item,
              exercise_id: exercise.id,
              exercise_name: exercise.name,
            }
          : item
      );
      updateCurrentDay({ exercises: updatedExercises });
      setReplacingExerciseIndex(null);
      return;
    }

    if (currentDay.exercises.some((e) => e.exercise_id === exercise.id)) {
      return;
    }

    updateCurrentDay({
      exercises: [
        ...currentDay.exercises,
        {
          exercise_id: exercise.id,
          exercise_name: exercise.name,
          target_sets: '3',
          target_reps_min: '8',
          target_reps_max: '12',
        },
      ],
    });
  };

  const updateExercise = (
    exerciseIndex: number,
    updates: Partial<EditableDayExercise>
  ) => {
    if (!currentDay) return;
    const updatedExercises = currentDay.exercises.map((item, i) =>
      i === exerciseIndex ? { ...item, ...updates } : item
    );
    updateCurrentDay({ exercises: updatedExercises });
  };

  const removeExercise = (exerciseIndex: number) => {
    if (!currentDay) return;
    updateCurrentDay({
      exercises: currentDay.exercises.filter((_, i) => i !== exerciseIndex),
    });
  };

  const moveExercise = (exerciseIndex: number, direction: 'up' | 'down') => {
    if (!currentDay) return;
    const targetIndex = direction === 'up' ? exerciseIndex - 1 : exerciseIndex + 1;
    if (targetIndex < 0 || targetIndex >= currentDay.exercises.length) return;

    const copy = [...currentDay.exercises];
    const temp = copy[exerciseIndex];
    copy[exerciseIndex] = copy[targetIndex];
    copy[targetIndex] = temp;
    updateCurrentDay({ exercises: copy });
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!name.trim()) {
        throw new Error(t('programs.nameRequired'));
      }
      if (days.length === 0) {
        throw new Error(t('programs.addAtLeastOneDay'));
      }
      for (const day of days) {
        if (day.exercises.length === 0) {
          throw new Error(
            t('programs.dayNeedsExercise', {
              day: day.name || `${day.day_number}`,
            })
          );
        }
      }

      const payload = {
        name: name.trim(),
        description: description.trim() || undefined,
        split_type: splitType,
        days_per_week: days.length,
        level,
        is_public: isPublic,
        days: days.map((d, dIdx) => ({
          day_number: dIdx + 1,
          name: d.name.trim() || `${t('programs.day')} ${dIdx + 1}`,
          notes: d.notes?.trim() || undefined,
          exercises: d.exercises.map((ex, eIdx) => {
            const sets = Math.max(1, Math.min(30, parseInt(ex.target_sets, 10) || 3));
            const minReps = Math.max(
              1,
              Math.min(200, parseInt(ex.target_reps_min, 10) || 8)
            );
            const maxReps = Math.max(
              minReps,
              Math.min(200, parseInt(ex.target_reps_max, 10) || minReps)
            );
            return {
              exercise_id: ex.exercise_id,
              exercise_name: ex.exercise_name,
              order_index: eIdx,
              target_sets: sets,
              target_reps_min: minReps,
              target_reps_max: maxReps,
            };
          }),
        })),
      };

      if (initialProgram?.id) {
        return apiClient<Program>(`/programs/${initialProgram.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      }

      return apiClient<Program>('/programs', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: (data) => {
      void queryClient.invalidateQueries({ queryKey: ['programs'] });
      void queryClient.invalidateQueries({ queryKey: ['programs', 'user'] });
      void queryClient.invalidateQueries({ queryKey: ['programs', 'active'] });
      setError(null);
      onClose();
      if (onSaved && data?.id) {
        onSaved(data.id);
      }
    },
    onError: (err: any) => {
      setError(err.message || t('programs.saveError'));
    },
  });

  const selectClass =
    'w-full h-11 bg-[var(--bg-well)] border border-[var(--border-subtle)] rounded-[12px] px-3 text-xs font-semibold text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]';

  const numInputClass =
    'w-full h-10 bg-[var(--bg-well)] border border-[var(--border-subtle)] rounded-[10px] px-2 text-center font-bold tabular-nums text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-primary)]';

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        size="xl"
        title={initialProgram ? t('programs.editProgram') : t('programs.createProgram')}
        subtitle={t('programs.editorSubtitle')}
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
              disabled={!name.trim() || days.length === 0}
            >
              {initialProgram ? t('programs.saveChanges') : t('common.save')}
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
              label={t('programs.nameLabel')}
              placeholder={t('programs.namePlaceholder')}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />

            <Textarea
              label={t('programs.descLabel')}
              placeholder={t('programs.descPlaceholder')}
              value={description}
              rows={2}
              onChange={(e) => setDescription(e.target.value)}
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1.5">
                  {t('programs.splitType')}
                </label>
                <select
                  value={splitType}
                  onChange={(e) => setSplitType(e.target.value as SplitType)}
                  className={selectClass}
                >
                  <option value="ppl">{t('programs.splitPpl')}</option>
                  <option value="upper_lower">{t('programs.splitUpperLower')}</option>
                  <option value="full_body">{t('programs.splitFullBody')}</option>
                  <option value="bro_split">{t('programs.splitBroSplit')}</option>
                  <option value="custom">{t('programs.splitCustom')}</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1.5">
                  {t('programs.level')}
                </label>
                <select
                  value={level}
                  onChange={(e) => setLevel(e.target.value as ProgramLevel)}
                  className={selectClass}
                >
                  <option value="beginner">{t('programs.levelBeginner')}</option>
                  <option value="intermediate">{t('programs.levelIntermediate')}</option>
                  <option value="advanced">{t('programs.levelAdvanced')}</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1.5">
                  {t('programs.sharing')}
                </label>
                <button
                  type="button"
                  onClick={() => setIsPublic(!isPublic)}
                  className={`w-full h-11 flex items-center justify-between px-3 rounded-[12px] border text-xs font-semibold transition-colors cursor-pointer ${
                    isPublic
                      ? 'bg-[var(--accent-muted)] border-[var(--accent-primary)]/40 text-[var(--accent-primary)]'
                      : 'bg-[var(--bg-well)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span className="flex items-center gap-1.5 truncate">
                    {isPublic ? (
                      <Globe className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>
                      {isPublic
                        ? t('programs.publicCommunity')
                        : t('programs.privatePersonal')}
                    </span>
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Multi-Day Split Section */}
          <div className="pt-3 border-t border-[var(--border-subtle)] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[var(--text-secondary)]">
                {t('programs.trainingDays', { count: days.length })}
              </span>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={handleAddDay}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('programs.addDay')}</span>
              </Button>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
              {days.map((d, idx) => {
                const isActive = idx === activeDayIndex;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveDayIndex(idx)}
                    className={`h-10 px-3.5 rounded-[10px] text-xs font-semibold transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer border ${
                      isActive
                        ? 'bg-[var(--cta-bg)] text-[var(--cta-fg)] border-[var(--cta-bg)]'
                        : 'bg-[var(--bg-well)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span>
                      {t('programs.dayShort')} {idx + 1}
                    </span>
                    <span className="text-[11px] opacity-75 tabular-nums">
                      ({d.exercises.length})
                    </span>
                  </button>
                );
              })}
            </div>

            {currentDay && (
              <div className="bg-[var(--bg-well)] border border-[var(--border-subtle)] p-4 rounded-[14px] space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={currentDay.name}
                      onChange={(e) => updateCurrentDay({ name: e.target.value })}
                      placeholder={t('programs.dayNamePlaceholder')}
                      className="h-11 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[10px] px-3 text-xs text-[var(--text-primary)] font-semibold focus:outline-none focus:border-[var(--accent-primary)]"
                    />
                    <input
                      type="text"
                      value={currentDay.notes || ''}
                      onChange={(e) => updateCurrentDay({ notes: e.target.value })}
                      placeholder={t('programs.dayNotesPlaceholder')}
                      className="h-11 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[10px] px-3 text-xs text-[var(--text-secondary)] focus:outline-none focus:border-[var(--accent-primary)]"
                    />
                  </div>

                  {days.length > 1 && (
                    <Button
                      variant="danger"
                      size="xs"
                      onClick={() => handleRemoveDay(activeDayIndex)}
                      title={t('programs.deleteDay')}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{t('programs.deleteDay')}</span>
                    </Button>
                  )}
                </div>

                <div className="space-y-2.5 pt-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[var(--text-secondary)]">
                      {t('programs.exercisesForDay', {
                        count: currentDay.exercises.length,
                      })}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={() => {
                        setReplacingExerciseIndex(null);
                        setIsPickerOpen(true);
                      }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{t('routines.addExercise')}</span>
                    </Button>
                  </div>

                  {currentDay.exercises.length === 0 ? (
                    <div className="text-center py-6 border border-[var(--border-subtle)] rounded-[12px] p-4 bg-[var(--bg-surface)]">
                      <p className="text-xs font-bold text-[var(--text-primary)]">
                        {t('programs.noExercisesInDay')}
                      </p>
                      <p className="text-xs text-[var(--text-secondary)] mt-1 mb-3">
                        {t('programs.noExercisesInDayDesc')}
                      </p>
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={() => {
                          setReplacingExerciseIndex(null);
                          setIsPickerOpen(true);
                        }}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{t('routines.selectExercise')}</span>
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {currentDay.exercises.map((item, exIdx) => (
                        <div
                          key={`${item.exercise_id}-${exIdx}`}
                          className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-3 rounded-[12px] space-y-2.5"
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
                                    #{exIdx + 1}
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
                                  setReplacingExerciseIndex(exIdx);
                                  setIsPickerOpen(true);
                                }}
                                className="w-8 h-8 inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--accent-primary)] rounded-[8px] hover:bg-[var(--bg-well)] transition-colors cursor-pointer"
                                title={t('routines.replaceExercise')}
                              >
                                <ArrowLeftRight className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={exIdx === 0}
                                onClick={() => moveExercise(exIdx, 'up')}
                                className="w-8 h-8 inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-30 rounded-[8px] hover:bg-[var(--bg-well)] transition-colors cursor-pointer"
                                title={t('routines.moveUp')}
                              >
                                <ChevronUp className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                disabled={exIdx === currentDay.exercises.length - 1}
                                onClick={() => moveExercise(exIdx, 'down')}
                                className="w-8 h-8 inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-30 rounded-[8px] hover:bg-[var(--bg-well)] transition-colors cursor-pointer"
                                title={t('routines.moveDown')}
                              >
                                <ChevronDown className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => removeExercise(exIdx)}
                                className="w-8 h-8 inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--status-err)] rounded-[8px] hover:bg-[var(--status-err-bg)] transition-colors cursor-pointer"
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
                                  updateExercise(exIdx, {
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
                                  updateExercise(exIdx, {
                                    target_reps_min: e.target.value.replace(
                                      /[^0-9]/g,
                                      ''
                                    ),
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
                                  updateExercise(exIdx, {
                                    target_reps_max: e.target.value.replace(
                                      /[^0-9]/g,
                                      ''
                                    ),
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
            )}
          </div>
        </div>
      </Modal>

      <ExercisePickerModal
        isOpen={isPickerOpen}
        onClose={() => {
          setIsPickerOpen(false);
          setReplacingExerciseIndex(null);
        }}
        onSelectExercise={handleSelectExercise}
      />
    </>
  );
};
