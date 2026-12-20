import React, { useState } from 'react';
import {
  Play,
  HelpCircle,
  Edit3,
  Check,
  Users,
  Award,
  MessageCircle,
  XCircle,
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '../../../shared/ui/button.tsx';
import { Modal } from '../../../shared/ui/modal.tsx';
import { Badge } from '../../../shared/ui/card.tsx';
import { ExerciseThumbnail } from '../../../entities/exercise/ui/ExerciseThumbnail.tsx';
import { ExerciseInfoModal } from '../../exercise-detail/ui/ExerciseInfoModal.tsx';
import { getExerciseVisual } from '../../../shared/lib/exerciseImages.ts';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';
import { Program, ProgramDay } from '../../../entities/program/model/types.ts';
import { apiClient } from '../../../shared/api/client.ts';
import { useStartWorkout } from '../../start-workout/model/useStartWorkout.ts';
import { InstagramCommentsModal } from './InstagramCommentsModal.tsx';
import { AthleteAvatar } from '../../../entities/user/ui/AthleteAvatar.tsx';
import { AthleteProfileModal } from '../../../entities/user/ui/AthleteProfileModal.tsx';
import { applyProgramOverride } from '../../../entities/program/model/programWorkoutSync.ts';

interface ProgramDetailModalProps {
  isOpen: boolean;
  program: Program | null;
  onClose: () => void;
  isActiveProgram?: boolean;
  isInstalled?: boolean;
  onEditProgram?: (program: Program) => void;
  onProgramInstalled?: () => void;
  onSelectProgram?: (program: Program) => void;
}

export const ProgramDetailModal: React.FC<ProgramDetailModalProps> = ({
  isOpen,
  program,
  onClose,
  isActiveProgram = false,
  isInstalled = false,
  onEditProgram,
  onProgramInstalled,
  onSelectProgram,
}) => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [selectedDayIndex, setSelectedDayIndex] = useState(0);
  const [isCommentsOpen, setIsCommentsOpen] = useState(false);
  const [inspectingExercise, setInspectingExercise] = useState<{
    name: string;
    muscle?: string;
  } | null>(null);
  const [selectedAthlete, setSelectedAthlete] = useState<{
    id: string;
    name?: string;
    avatar?: string;
  } | null>(null);

  const startWorkout = useStartWorkout();
  const canonicalCommentsId = program?.source_program_id || program?.id || '';

  const { data: rawComments } = useQuery<any[]>({
    queryKey: ['program-comments', canonicalCommentsId],
    queryFn: () => apiClient<any[]>(`/programs/${canonicalCommentsId}/comments`),
    enabled: isOpen && Boolean(canonicalCommentsId),
  });
  const comments = Array.isArray(rawComments) ? rawComments : [];

  const installMutation = useMutation({
    mutationFn: async ({ setActive }: { setActive: boolean }) => {
      if (!program) return;
      return apiClient(`/programs/${program.id}/install`, {
        method: 'POST',
        body: JSON.stringify({ set_active: setActive }),
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['programs'] });
      void queryClient.invalidateQueries({ queryKey: ['programs', 'active'] });
      void queryClient.invalidateQueries({ queryKey: ['programs', 'installed'] });
      onProgramInstalled?.();
    },
  });

  const deactivateMutation = useMutation({
    mutationFn: async () => {
      try {
        return await apiClient('/programs/active', { method: 'DELETE' });
      } catch {
        return apiClient('/programs/user/active', { method: 'DELETE' });
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['programs'] });
      void queryClient.invalidateQueries({ queryKey: ['programs', 'active'] });
      void queryClient.invalidateQueries({ queryKey: ['programs', 'installed'] });
    },
  });

  if (!isOpen || !program) return null;

  const effectiveProgram = applyProgramOverride(program) || program;
  const days: ProgramDay[] = effectiveProgram.days || [];
  const currentDay: ProgramDay | undefined = days[selectedDayIndex] || days[0];

  const handleStartDayWorkout = async (day: ProgramDay) => {
    onClose();
    await startWorkout({
      name: `${effectiveProgram.name} — ${day.name}`,
      programId: effectiveProgram.id,
      programDayNumber: day.day_number || selectedDayIndex + 1,
      exercises: day.exercises,
    });
  };

  const getSplitLabel = (type: string) => {
    switch (type) {
      case 'ppl':
        return t('programs.splitPpl');
      case 'upper_lower':
        return t('programs.splitUpperLower');
      case 'full_body':
        return t('programs.splitFullBody');
      case 'bro_split':
        return t('programs.splitBroSplit');
      default:
        return t('programs.splitCustom');
    }
  };

  const getLevelLabel = (lvl: string) => {
    switch (lvl) {
      case 'beginner':
        return t('programs.levelBeginner');
      case 'advanced':
        return t('programs.levelAdvanced');
      default:
        return t('programs.levelIntermediate');
    }
  };

  return (
    <>
      <Modal
        isOpen={isOpen && !isCommentsOpen && !inspectingExercise && !selectedAthlete}
        onClose={onClose}
        size="xl"
        title={
          <div className="flex items-center gap-2 flex-wrap">
            <span>{program.name}</span>
            <Badge variant="brand" size="sm">
              {getSplitLabel(program.split_type)}
            </Badge>
            <Badge variant="neutral" size="sm">
              {getLevelLabel(program.level)}
            </Badge>
            {isActiveProgram && (
              <Badge variant="success" size="sm">
                <Check className="w-3 h-3" />
                <span>{t('programs.activeSplit')}</span>
              </Badge>
            )}
          </div>
        }
        subtitle={
          <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)] mt-1 flex-wrap">
            {program.author_name ? (
              <button
                type="button"
                onClick={() =>
                  setSelectedAthlete({
                    id: program.user_id || '',
                    name: program.author_name,
                    avatar: program.author_avatar_url,
                  })
                }
                className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)] hover:text-[var(--accent-primary)] transition-colors cursor-pointer"
              >
                <AthleteAvatar
                  name={program.author_name}
                  avatarUrl={program.author_avatar_url}
                  size="xs"
                />
                <span className="hover:underline">{program.author_name}</span>
              </button>
            ) : (
              <span>{t('programs.officialSplit')}</span>
            )}
            <span>·</span>
            <span className="tabular-nums">
              {t('programs.daysPerWeekCount', {
                count: program.days_per_week || days.length,
              })}
            </span>
            <span>·</span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Users className="w-3 h-3 text-[var(--accent-primary)]" />
              {program.installs_count || 0}
            </span>
          </div>
        }
        footer={
          <div className="w-full flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              {onEditProgram && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    onClose();
                    onEditProgram(program);
                  }}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{t('common.edit')}</span>
                </Button>
              )}

              {isActiveProgram ? (
                <Button
                  variant="outline"
                  size="sm"
                  isLoading={deactivateMutation.isPending}
                  onClick={() => deactivateMutation.mutate()}
                >
                  <XCircle className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                  <span>{t('programs.deactivateBtn')}</span>
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  isLoading={installMutation.isPending}
                  onClick={() => installMutation.mutate({ setActive: true })}
                >
                  <Award className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                  <span>
                    {isInstalled
                      ? t('programs.setActiveProgram')
                      : t('programs.installAndSetActive')}
                  </span>
                </Button>
              )}

              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsCommentsOpen(true)}
              >
                <MessageCircle className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                <span>
                  {comments.length} {t('programs.commentsCount')}
                </span>
              </Button>
            </div>

            {currentDay && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => void handleStartDayWorkout(currentDay)}
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>
                  {t('programs.startDayWorkout', {
                    day:
                      currentDay.name ||
                      `${t('programs.dayShort')} ${selectedDayIndex + 1}`,
                  })}
                </span>
              </Button>
            )}
          </div>
        }
      >
        <div className="space-y-4">
          {program.description && (
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed bg-[var(--bg-well)] border border-[var(--border-subtle)] p-3 rounded-[12px]">
              {program.description}
            </p>
          )}

          {/* Day Selector Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
            {days.map((d, idx) => {
              const isSelected = idx === selectedDayIndex;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSelectedDayIndex(idx)}
                  className={`h-10 px-3.5 rounded-[10px] text-xs font-semibold transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer border ${
                    isSelected
                      ? 'bg-[var(--cta-bg)] text-[var(--cta-fg)] border-[var(--cta-bg)]'
                      : 'bg-[var(--bg-well)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border-[var(--border-subtle)]'
                  }`}
                >
                  <span>#{idx + 1}</span>
                  <span className="truncate max-w-[140px]">{d.name}</span>
                  <span className="text-[11px] opacity-75 tabular-nums">
                    ({d.exercises?.length || 0})
                  </span>
                </button>
              );
            })}
          </div>

          {/* Current Day Exercises */}
          {currentDay && (
            <div className="bg-[var(--bg-well)] border border-[var(--border-subtle)] p-4 rounded-[14px] space-y-3">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
                <div>
                  <h4 className="text-sm font-bold text-[var(--text-primary)]">
                    {t('programs.dayShort')} {selectedDayIndex + 1} · {currentDay.name}
                  </h4>
                  {currentDay.notes && (
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                      {currentDay.notes}
                    </p>
                  )}
                </div>

                <span className="text-xs font-semibold text-[var(--text-secondary)] tabular-nums shrink-0">
                  {currentDay.exercises?.length || 0} {t('programs.exercises')}
                </span>
              </div>

              <div className="divide-y divide-[var(--border-subtle)]">
                {currentDay.exercises && currentDay.exercises.length > 0 ? (
                  currentDay.exercises.map((ex, exIdx) => {
                    const exName = ex.exercise_name || t('routines.defaultName');
                    const targetSets = ex.target_sets || 3;
                    const visual = getExerciseVisual(exName);
                    const primaryMuscle = visual.primaryMuscles[0] || '';

                    return (
                      <div
                        key={ex.exercise_id || exIdx}
                        className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 group"
                      >
                        <button
                          type="button"
                          className="cursor-pointer shrink-0"
                          onClick={() =>
                            setInspectingExercise({
                              name: exName,
                              muscle: primaryMuscle,
                            })
                          }
                        >
                          <ExerciseThumbnail
                            exerciseName={exName}
                            exerciseId={ex.exercise_id}
                            fallbackMuscle={primaryMuscle}
                            size="sm"
                            className="rounded-[10px] border border-[var(--border-subtle)]"
                          />
                        </button>

                        <button
                          type="button"
                          className="flex-1 min-w-0 text-left cursor-pointer"
                          onClick={() =>
                            setInspectingExercise({
                              name: exName,
                              muscle: primaryMuscle,
                            })
                          }
                        >
                          <div className="text-sm font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-primary)] transition-colors truncate">
                            {exName}
                          </div>
                          <div className="text-xs text-[var(--text-secondary)] mt-0.5 tabular-nums">
                            {targetSets} ×{' '}
                            {ex.target_reps_min
                              ? `${ex.target_reps_min}${
                                  ex.target_reps_max &&
                                  ex.target_reps_max !== ex.target_reps_min
                                    ? `–${ex.target_reps_max}`
                                    : ''
                                }`
                              : '8–12'}
                          </div>
                        </button>

                        <Button
                          isIconOnly
                          size="xs"
                          variant="ghost"
                          onClick={() =>
                            setInspectingExercise({
                              name: exName,
                              muscle: primaryMuscle,
                            })
                          }
                          title={t('exercises.viewTechnique')}
                          aria-label={t('exercises.viewTechnique')}
                        >
                          <HelpCircle className="w-4 h-4" />
                        </Button>
                      </div>
                    );
                  })
                ) : (
                  <div className="text-center py-6 text-xs text-[var(--text-secondary)]">
                    {t('programs.noExercisesInDay')}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </Modal>

      <InstagramCommentsModal
        isOpen={isCommentsOpen}
        onClose={() => setIsCommentsOpen(false)}
        programId={program.id}
        sourceProgramId={program.source_program_id}
        programTitle={program.name}
        programAuthorId={program.user_id}
        onOpenAthlete={(athleteId, name, avatar) =>
          setSelectedAthlete({ id: athleteId, name, avatar })
        }
      />

      {inspectingExercise && (
        <ExerciseInfoModal
          isOpen={true}
          onClose={() => setInspectingExercise(null)}
          exerciseName={inspectingExercise.name}
          fallbackMuscle={inspectingExercise.muscle}
        />
      )}

      {selectedAthlete && (
        <AthleteProfileModal
          isOpen={Boolean(selectedAthlete)}
          onClose={() => setSelectedAthlete(null)}
          athleteId={selectedAthlete.id}
          fallbackName={selectedAthlete.name}
          fallbackAvatar={selectedAthlete.avatar}
          onSelectProgram={onSelectProgram}
        />
      )}
    </>
  );
};
