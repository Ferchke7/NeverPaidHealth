import React, { useMemo, useState } from 'react';
import { Search, Plus, HelpCircle, ArrowLeftRight } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../../shared/api/client.ts';
import { Exercise } from '../../../entities/exercise/model/types.ts';
import {
  matchesExerciseFilter,
  getMeasurementBadgeKey,
  getLocalizedMuscleLabel,
  getLocalizedEquipmentLabel,
} from '../../../entities/exercise/model/exerciseSearch.ts';
import { Button } from '../../../shared/ui/button.tsx';
import { Badge } from '../../../shared/ui/card.tsx';
import { Input } from '../../../shared/ui/input.tsx';
import { Modal } from '../../../shared/ui/modal.tsx';
import { Skeleton } from '../../../shared/ui/skeleton.tsx';
import { ExerciseThumbnail } from '../../../entities/exercise/ui/ExerciseThumbnail.tsx';
import { ExerciseInfoModal } from '../../exercise-detail/ui/ExerciseInfoModal.tsx';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';

interface ExercisePickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectExercise: (exercise: Exercise) => void;
}

const MUSCLE_GROUPS = [
  'all',
  'chest',
  'back',
  'quads',
  'hamstrings',
  'glutes',
  'shoulders',
  'biceps',
  'triceps',
  'core',
  'calves',
  'cardio',
  'full_body',
];

const EQUIPMENTS = [
  'all',
  'barbell',
  'dumbbell',
  'cable',
  'machine',
  'bodyweight',
  'kettlebell',
  'smith_machine',
  'band',
];

export const ExercisePickerModal: React.FC<ExercisePickerModalProps> = ({
  isOpen,
  onClose,
  onSelectExercise,
}) => {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const [selectedMuscle, setSelectedMuscle] = useState('all');
  const [selectedEquipment, setSelectedEquipment] = useState('all');
  const [visibleCount, setVisibleCount] = useState(50);
  const [isLiveMotion, setIsLiveMotion] = useState(false);
  const [inspectingExercise, setInspectingExercise] = useState<Exercise | null>(null);

  // Fetch full catalog once so RU / UZ / EN synonym search runs in 0ms client-side
  const { data: rawCatalog = [], isLoading } = useQuery<
    Exercise[] | { items?: Exercise[] }
  >({
    queryKey: ['exercises', 'catalog-meta'],
    queryFn: () => apiClient<Exercise[] | { items?: Exercise[] }>('/exercises?limit=500'),
    enabled: isOpen,
    staleTime: 5 * 60_000,
  });

  const catalog = useMemo(
    () =>
      Array.isArray(rawCatalog)
        ? rawCatalog
        : Array.isArray(rawCatalog?.items)
        ? rawCatalog.items
        : [],
    [rawCatalog]
  );

  const filteredExercises = useMemo(
    () =>
      catalog.filter((ex) =>
        matchesExerciseFilter(ex, {
          search,
          muscle: selectedMuscle,
          equipment: selectedEquipment,
        })
      ),
    [catalog, search, selectedMuscle, selectedEquipment]
  );

  const visibleExercises = filteredExercises.slice(0, visibleCount);

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        size="lg"
        title={t('exercises.exercisePickerTitle')}
        subtitle={`${t('exercises.exercisePickerSubtitle')} (${filteredExercises.length})`}
      >
        <div className="space-y-3">
          {/* Instant Trilingual Search Bar + Live Motion Toggle */}
          <div className="flex items-center gap-2">
            <div className="flex-1 min-w-0">
              <Input
                placeholder={t('exercises.searchPlaceholder')}
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setVisibleCount(50);
                }}
                startContent={<Search className="w-4 h-4 text-[var(--text-muted)]" />}
                size="sm"
              />
            </div>
            <Button
              variant={isLiveMotion ? 'secondary' : 'outline'}
              size="sm"
              onClick={() => setIsLiveMotion((prev) => !prev)}
              className="shrink-0"
              title={t('exercises.liveMotionOn')}
            >
              <ArrowLeftRight className="w-4 h-4" />
              <span className="hidden sm:inline">{t('exercises.liveMotionOn')}</span>
            </Button>
          </div>

          {/* Muscle Groups Filter Chips */}
          <div className="flex gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
            {MUSCLE_GROUPS.map((mg) => {
              const isSelected = selectedMuscle === mg;
              return (
                <button
                  key={mg}
                  type="button"
                  onClick={() => {
                    setSelectedMuscle(mg);
                    setVisibleCount(50);
                  }}
                  className={`h-8 px-3 rounded-full text-xs font-semibold shrink-0 transition-colors cursor-pointer border ${
                    isSelected
                      ? 'bg-[var(--cta-bg)] text-[var(--cta-fg)] border-[var(--cta-bg)]'
                      : 'bg-[var(--bg-well)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border-[var(--border-subtle)]'
                  }`}
                >
                  {mg === 'all'
                    ? t('exercises.allMuscles')
                    : getLocalizedMuscleLabel(mg, t)}
                </button>
              );
            })}
          </div>

          {/* Equipment Filter Chips */}
          <div className="flex gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
            {EQUIPMENTS.map((eq) => {
              const isSelected = selectedEquipment === eq;
              return (
                <button
                  key={eq}
                  type="button"
                  onClick={() => {
                    setSelectedEquipment(eq);
                    setVisibleCount(50);
                  }}
                  className={`h-8 px-2.5 rounded-[8px] text-xs font-medium shrink-0 transition-colors cursor-pointer border ${
                    isSelected
                      ? 'bg-[var(--accent-muted)] text-[var(--accent-primary)] border-[var(--accent-primary)]/40'
                      : 'bg-[var(--bg-well)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border-[var(--border-subtle)]'
                  }`}
                >
                  {eq === 'all'
                    ? t('exercises.allEquipment')
                    : getLocalizedEquipmentLabel(eq, t)}
                </button>
              );
            })}
          </div>

          {/* Exercises List */}
          <div className="space-y-2 pt-1 max-h-[55vh] overflow-y-auto pr-0.5">
            {isLoading ? (
              <div className="space-y-2">
                {[1, 2, 3, 4].map((i) => (
                  <Skeleton key={i} className="h-14 w-full" />
                ))}
              </div>
            ) : visibleExercises.length === 0 ? (
              <div className="text-center py-8 text-xs text-[var(--text-secondary)]">
                {t('exercises.notFound')}
              </div>
            ) : (
              <>
                {visibleExercises.map((ex) => {
                  const muscle = String(
                    ex.primary_muscle || ex.primary_muscle_group || 'full_body'
                  );
                  const badgeKey = getMeasurementBadgeKey(
                    typeof ex.measurement_type === 'string'
                      ? ex.measurement_type
                      : 'weight_reps'
                  );

                  return (
                    <div
                      key={ex.id}
                      onClick={() => {
                        onSelectExercise(ex);
                        onClose();
                      }}
                      className="p-2.5 rounded-[12px] bg-[var(--bg-well)] border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] flex items-center justify-between gap-2.5 cursor-pointer transition-colors group"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <ExerciseThumbnail
                          exerciseName={ex.name}
                          exerciseId={ex.id}
                          fallbackMuscle={muscle}
                          animate={isLiveMotion}
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            setInspectingExercise(ex);
                          }}
                        />
                        <div className="min-w-0">
                          <div className="font-bold text-sm text-[var(--text-primary)] truncate group-hover:text-[var(--accent-primary)] transition-colors">
                            {ex.name}
                          </div>
                          <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-[var(--text-secondary)] flex-wrap">
                            <span>{getLocalizedMuscleLabel(muscle, t)}</span>
                            <span>·</span>
                            <span>{getLocalizedEquipmentLabel(ex.equipment, t)}</span>
                            <span>·</span>
                            <Badge variant="neutral" size="sm">
                              {t(badgeKey)}
                            </Badge>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setInspectingExercise(ex);
                          }}
                          className="w-10 h-10 flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--accent-primary)] rounded-[10px] hover:bg-[var(--bg-surface)] transition-colors cursor-pointer"
                          title={t('exercises.viewTechnique')}
                          aria-label={t('exercises.viewTechnique')}
                        >
                          <HelpCircle className="w-4 h-4" />
                        </button>
                        <Button
                          size="sm"
                          variant="primary"
                          isIconOnly
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectExercise(ex);
                            onClose();
                          }}
                          aria-label={`${t('exercises.addShort')} ${ex.name}`}
                        >
                          <Plus className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  );
                })}

                {filteredExercises.length > visibleCount && (
                  <div className="pt-2 pb-1 text-center">
                    <Button
                      size="md"
                      variant="outline"
                      onClick={() => setVisibleCount((prev) => prev + 50)}
                      className="w-full"
                    >
                      {t('common.loading')} ({visibleCount} / {filteredExercises.length})
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </Modal>

      {inspectingExercise && (
        <ExerciseInfoModal
          isOpen={Boolean(inspectingExercise)}
          onClose={() => setInspectingExercise(null)}
          exerciseName={inspectingExercise.name}
          exerciseId={inspectingExercise.id}
          fallbackMuscle={String(
            inspectingExercise.primary_muscle ||
              inspectingExercise.primary_muscle_group ||
              ''
          )}
          canAddToWorkout
          onAddToWorkout={() => {
            onSelectExercise(inspectingExercise);
            setInspectingExercise(null);
            onClose();
          }}
        />
      )}
    </>
  );
};
