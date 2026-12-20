import React, { useState, useMemo } from 'react';
import {
  Plus,
  Search,
  SlidersHorizontal,
  Pencil,
  Trash2,
  BookOpen,
  ArrowLeftRight,
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../../shared/api/client.ts';
import {
  Exercise,
  MuscleGroup,
  Equipment,
  MeasurementType,
} from '../../../entities/exercise/model/types.ts';
import {
  matchesExerciseFilter,
  getMeasurementBadgeKey,
  getLocalizedMuscleLabel,
  getLocalizedEquipmentLabel,
} from '../../../entities/exercise/model/exerciseSearch.ts';
import { Button } from '../../../shared/ui/button.tsx';
import { Input } from '../../../shared/ui/input.tsx';
import { Badge, Card } from '../../../shared/ui/card.tsx';
import { Modal } from '../../../shared/ui/modal.tsx';
import { Tabs } from '../../../shared/ui/tabs.tsx';
import { EmptyStateCard, LoadingStateCard } from '../../../shared/ui/SystemState.tsx';
import { useActiveWorkoutStore } from '../../../entities/workout/model/activeWorkoutStore.ts';
import { ExerciseInfoModal } from '../../../features/exercise-detail/ui/ExerciseInfoModal.tsx';
import { ExerciseThumbnail } from '../../../entities/exercise/ui/ExerciseThumbnail.tsx';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';
import { usePageSEO } from '../../../shared/lib/seo/usePageSEO.ts';

const MUSCLE_VALUES: Array<MuscleGroup | 'all'> = [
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

const EQUIPMENT_VALUES: Array<Equipment | 'all'> = [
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

export const ExercisesPage: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  usePageSEO({ pageKey: 'exercises', canonicalPath: '/exercises' });
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [selectedMuscle, setSelectedMuscle] = useState<MuscleGroup | 'all'>('all');
  const [selectedEquipment, setSelectedEquipment] = useState<Equipment | 'all'>('all');
  const [scopeTab, setScopeTab] = useState<'all' | 'custom'>('all');
  const [isLiveMotion, setIsLiveMotion] = useState(false);
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [selectedExerciseDetail, setSelectedExerciseDetail] = useState<Exercise | null>(
    null
  );
  const [exercisePendingDelete, setExercisePendingDelete] = useState<Exercise | null>(
    null
  );

  const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);
  const [editingExercise, setEditingExercise] = useState<Exercise | null>(null);

  const activeWorkout = useActiveWorkoutStore((s) => s.workout);
  const addExerciseToActive = useActiveWorkoutStore((s) => s.addExercise);
  const openSheet = useActiveWorkoutStore((s) => s.openSheet);

  const [customName, setCustomName] = useState('');
  const [customMuscle, setCustomMuscle] = useState<MuscleGroup>('chest');
  const [customEquipment, setCustomEquipment] = useState<Equipment>('barbell');
  const [customType, setCustomType] = useState<MeasurementType>('weight_reps');
  const [formError, setFormError] = useState<string | null>(null);

  const { data: rawExercises = [], isLoading } = useQuery<
    Exercise[] | { items?: Exercise[] }
  >({
    queryKey: ['exercises'],
    queryFn: () => apiClient<Exercise[] | { items?: Exercise[] }>('/exercises?limit=500'),
  });

  const exercises = useMemo(
    () =>
      Array.isArray(rawExercises)
        ? rawExercises
        : Array.isArray(rawExercises?.items)
        ? rawExercises.items
        : [],
    [rawExercises]
  );

  const openCreateModal = () => {
    setEditingExercise(null);
    setCustomName('');
    setCustomMuscle('chest');
    setCustomEquipment('barbell');
    setCustomType('weight_reps');
    setFormError(null);
    setIsCustomModalOpen(true);
  };

  const openEditModal = (ex: Exercise) => {
    setEditingExercise(ex);
    setCustomName(ex.name);
    setCustomMuscle(
      (ex.primary_muscle || ex.primary_muscle_group || 'chest') as MuscleGroup
    );
    setCustomEquipment(
      (ex.equipment === 'bands' ? 'band' : ex.equipment || 'barbell') as Equipment
    );
    setCustomType(
      (typeof ex.measurement_type === 'string'
        ? ex.measurement_type
        : 'weight_reps') as MeasurementType
    );
    setFormError(null);
    setIsCustomModalOpen(true);
  };

  const saveExerciseMutation = useMutation({
    mutationFn: async () => {
      if (!customName.trim()) {
        throw new Error(t('exercises.nameRequired'));
      }

      const payload = {
        name: customName.trim(),
        primary_muscle_group: customMuscle,
        equipment: customEquipment,
        measurement_type: customType,
      };

      if (editingExercise) {
        return apiClient(`/exercises/${editingExercise.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      }

      return apiClient('/exercises', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['exercises'] });
      setCustomName('');
      setFormError(null);
      setIsCustomModalOpen(false);
      setEditingExercise(null);
    },
    onError: (err: any) => {
      setFormError(err.message || t('exercises.saveError'));
    },
  });

  const deleteExerciseMutation = useMutation({
    mutationFn: async (exerciseId: string) => {
      return apiClient(`/exercises/${exerciseId}`, { method: 'DELETE' });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['exercises'] });
      setExercisePendingDelete(null);
      setIsCustomModalOpen(false);
      setEditingExercise(null);
    },
    onError: (err: any) => {
      setFormError(err.message || t('exercises.deleteError'));
    },
  });

  const filteredExercises = useMemo(
    () =>
      exercises.filter((ex) =>
        matchesExerciseFilter(ex, {
          search,
          muscle: selectedMuscle,
          equipment: selectedEquipment,
          onlyCustom: scopeTab === 'custom',
        })
      ),
    [exercises, search, selectedMuscle, selectedEquipment, scopeTab]
  );

  const customCount = useMemo(
    () => exercises.filter((e) => e.is_custom).length,
    [exercises]
  );

  const handleAddToActiveWorkout = (exercise: Exercise) => {
    addExerciseToActive(
      exercise.id,
      exercise.name,
      typeof exercise.measurement_type === 'string'
        ? exercise.measurement_type
        : 'weight_reps',
      exercise.equipment
    );
    openSheet();
  };

  const hasActiveFilters =
    selectedMuscle !== 'all' || selectedEquipment !== 'all';

  const selectClass =
    'w-full h-11 bg-[var(--bg-well)] border border-[var(--border-subtle)] rounded-[12px] px-3 text-xs font-semibold text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]';

  return (
    <div className="space-y-4">
      {/* Compact Header */}
      {!embedded && (
        <header className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-[22px] sm:text-2xl font-extrabold tracking-tight text-[var(--text-primary)] truncate">
              {t('exercises.title')}
            </h1>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5 tabular-nums">
              {t('exercises.movements', { count: filteredExercises.length })}
            </p>
          </div>

          <Button variant="primary" size="sm" onClick={openCreateModal}>
            <Plus className="w-4 h-4" />
            <span>{t('exercises.createCustom')}</span>
          </Button>
        </header>
      )}

      {/* Instant Trilingual Search + Filter Modal Trigger right at top */}
      <div className="flex items-center gap-2">
        <div className="flex-1 min-w-0">
          <Input
            placeholder={t('exercises.searchPlaceholder')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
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

        <Button
          variant={hasActiveFilters ? 'secondary' : 'outline'}
          size="sm"
          onClick={() => setIsFilterModalOpen(true)}
          className="shrink-0"
        >
          <SlidersHorizontal className="w-4 h-4" />
          <span>{t('programs.filtersBtn')}</span>
        </Button>
      </div>

      {/* All vs Custom Segmented Tabs */}
      <Tabs
        size="sm"
        selectedKey={scopeTab}
        onSelectionChange={(k) => setScopeTab(k as 'all' | 'custom')}
        items={[
          {
            key: 'all',
            label: t('exercises.allExercises', { count: exercises.length }),
          },
          {
            key: 'custom',
            label: t('exercises.myExercises', { count: customCount }),
          },
        ]}
      />

      {/* Clean Exercise Rows with Measurement Badge */}
      {isLoading ? (
        <LoadingStateCard title={t('common.loading')} />
      ) : filteredExercises.length === 0 ? (
        <EmptyStateCard
          title={t('exercises.notFound')}
          description={t('exercises.notFoundDesc')}
          actionLabel={t('exercises.createCustom')}
          onAction={openCreateModal}
          secondaryActionLabel={hasActiveFilters ? t('common.clearFilters') : undefined}
          onSecondaryAction={
            hasActiveFilters
              ? () => {
                  setSelectedMuscle('all');
                  setSelectedEquipment('all');
                  setSearch('');
                }
              : undefined
          }
        />
      ) : (
        <Card className="divide-y divide-[var(--border-subtle)] overflow-hidden">
          {filteredExercises.map((exercise) => {
            const muscle = String(
              exercise.primary_muscle || exercise.primary_muscle_group || 'full_body'
            );
            const badgeKey = getMeasurementBadgeKey(
              typeof exercise.measurement_type === 'string'
                ? exercise.measurement_type
                : 'weight_reps'
            );

            return (
              <div
                key={exercise.id}
                className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--bg-well)]/50 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => setSelectedExerciseDetail(exercise)}
                  className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer group"
                >
                  <ExerciseThumbnail
                    exerciseName={exercise.name}
                    exerciseId={exercise.id}
                    fallbackMuscle={muscle}
                    animate={isLiveMotion}
                    size="sm"
                    className="shrink-0"
                  />

                  <div className="min-w-0 flex-1">
                    <div className="text-[14px] font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-primary)] transition-colors truncate">
                      {exercise.name}
                    </div>
                    <div className="flex items-center gap-1.5 mt-0.5 text-xs text-[var(--text-secondary)] flex-wrap">
                      <span>{getLocalizedMuscleLabel(muscle, t)}</span>
                      <span>·</span>
                      <span>{getLocalizedEquipmentLabel(exercise.equipment, t)}</span>
                      <span>·</span>
                      <Badge variant="neutral" size="sm">
                        {t(badgeKey)}
                      </Badge>
                      {exercise.is_custom && (
                        <Badge variant="brand" size="sm">
                          {t('exercises.customBadge')}
                        </Badge>
                      )}
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() => setSelectedExerciseDetail(exercise)}
                    title={t('exercises.techniqueBtn')}
                  >
                    <BookOpen className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                    <span className="hidden sm:inline">
                      {t('exercises.techniqueBtn')}
                    </span>
                  </Button>

                  {(activeWorkout || embedded) && (
                    <Button
                      variant="primary"
                      size="xs"
                      onClick={() => handleAddToActiveWorkout(exercise)}
                      aria-label={t('exercises.addShort')}
                      title={t('exercises.addShort')}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{t('exercises.addShort')}</span>
                    </Button>
                  )}

                  {exercise.is_custom && (
                    <>
                      <button
                        type="button"
                        onClick={() => openEditModal(exercise)}
                        className="w-9 h-9 rounded-[8px] hover:bg-[var(--bg-well)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center cursor-pointer"
                        title={t('common.edit')}
                        aria-label={t('common.edit')}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setExercisePendingDelete(exercise)}
                        className="w-9 h-9 rounded-[8px] hover:bg-[var(--status-err-bg)] text-[var(--text-muted)] hover:text-[var(--status-err)] flex items-center justify-center cursor-pointer"
                        title={t('common.delete')}
                        aria-label={t('common.delete')}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </Card>
      )}

      {/* Filter Modal */}
      <Modal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        size="sm"
        title={t('programs.filtersBtn')}
        footer={
          <>
            {hasActiveFilters && (
              <Button
                variant="outline"
                size="md"
                onClick={() => {
                  setSelectedMuscle('all');
                  setSelectedEquipment('all');
                }}
              >
                {t('common.clearFilters')}
              </Button>
            )}
            <Button
              variant="primary"
              size="md"
              className="flex-1"
              onClick={() => setIsFilterModalOpen(false)}
            >
              {t('summary.done')}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              {t('exercises.targetMuscle')}
            </label>
            <select
              value={selectedMuscle}
              onChange={(e) =>
                setSelectedMuscle(e.target.value as MuscleGroup | 'all')
              }
              className={selectClass}
            >
              {MUSCLE_VALUES.map((m) => (
                <option key={m} value={m}>
                  {m === 'all'
                    ? t('exercises.allMuscles')
                    : getLocalizedMuscleLabel(m, t)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              {t('exercises.equipmentLabel')}
            </label>
            <select
              value={selectedEquipment}
              onChange={(e) =>
                setSelectedEquipment(e.target.value as Equipment | 'all')
              }
              className={selectClass}
            >
              {EQUIPMENT_VALUES.map((eq) => (
                <option key={eq} value={eq}>
                  {eq === 'all'
                    ? t('exercises.allEquipment')
                    : getLocalizedEquipmentLabel(eq, t)}
                </option>
              ))}
            </select>
          </div>
        </div>
      </Modal>

      {/* Technique Modal (Honest — zero "3D" claim!) */}
      {selectedExerciseDetail && (
        <ExerciseInfoModal
          isOpen={true}
          onClose={() => setSelectedExerciseDetail(null)}
          exerciseName={selectedExerciseDetail.name}
          exerciseId={selectedExerciseDetail.id}
          fallbackMuscle={String(
            selectedExerciseDetail.primary_muscle ||
              selectedExerciseDetail.primary_muscle_group ||
              ''
          )}
          canAddToWorkout={Boolean(activeWorkout)}
          onAddToWorkout={() => {
            handleAddToActiveWorkout(selectedExerciseDetail);
            setSelectedExerciseDetail(null);
          }}
        />
      )}

      {/* Custom Exercise Create / Edit Modal */}
      <Modal
        isOpen={isCustomModalOpen}
        onClose={() => {
          setIsCustomModalOpen(false);
          setEditingExercise(null);
        }}
        title={
          editingExercise
            ? t('exercises.editModalTitle')
            : t('exercises.createModalTitle')
        }
        subtitle={
          editingExercise
            ? t('exercises.editModalSubtitle')
            : t('exercises.createModalSubtitle')
        }
        size="md"
        footer={
          <div className="w-full flex items-center justify-between gap-2">
            <div>
              {editingExercise && (
                <Button
                  variant="danger"
                  size="md"
                  onClick={() => setExercisePendingDelete(editingExercise)}
                >
                  {t('common.delete')}
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="md"
                onClick={() => {
                  setIsCustomModalOpen(false);
                  setEditingExercise(null);
                }}
              >
                {t('common.cancel')}
              </Button>
              <Button
                variant="primary"
                size="md"
                isLoading={saveExerciseMutation.isPending}
                onClick={() => saveExerciseMutation.mutate()}
                disabled={!customName.trim()}
              >
                {editingExercise ? t('common.save') : t('exercises.createCustom')}
              </Button>
            </div>
          </div>
        }
      >
        <div className="space-y-4">
          {formError && (
            <div className="p-3 bg-[var(--status-err-bg)] border border-[var(--status-err)]/30 rounded-[12px] text-[var(--status-err)] text-xs font-medium">
              {formError}
            </div>
          )}

          <Input
            label={t('exercises.nameLabel')}
            placeholder={t('exercises.namePlaceholder')}
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
          />

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                {t('exercises.targetMuscle')}
              </label>
              <select
                value={customMuscle}
                onChange={(e) => setCustomMuscle(e.target.value as MuscleGroup)}
                className={selectClass}
              >
                {MUSCLE_VALUES.filter((m) => m !== 'all').map((m) => (
                  <option key={m} value={m}>
                    {getLocalizedMuscleLabel(m, t)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                {t('exercises.equipmentLabel')}
              </label>
              <select
                value={customEquipment}
                onChange={(e) => setCustomEquipment(e.target.value as Equipment)}
                className={selectClass}
              >
                {EQUIPMENT_VALUES.filter((eq) => eq !== 'all').map((eq) => (
                  <option key={eq} value={eq}>
                    {getLocalizedEquipmentLabel(eq, t)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              {t('exercises.trackingType')}
            </label>
            <select
              value={customType}
              onChange={(e) => setCustomType(e.target.value as MeasurementType)}
              className={selectClass}
            >
              <option value="weight_reps">{t('exercises.weightReps')}</option>
              <option value="bodyweight_reps">{t('exercises.bodyweightReps')}</option>
              <option value="duration">{t('exercises.durationOnly')}</option>
              <option value="distance_duration">{t('exercises.distDuration')}</option>
            </select>
          </div>
        </div>
      </Modal>

      {/* Safe Delete Exercise Confirmation Modal */}
      <Modal
        isOpen={Boolean(exercisePendingDelete)}
        onClose={() => setExercisePendingDelete(null)}
        size="sm"
        title={t('common.delete')}
        footer={
          <>
            <Button
              variant="outline"
              size="md"
              onClick={() => setExercisePendingDelete(null)}
            >
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              size="md"
              isLoading={deleteExerciseMutation.isPending}
              onClick={() => {
                if (exercisePendingDelete) {
                  deleteExerciseMutation.mutate(exercisePendingDelete.id);
                }
              }}
            >
              {t('common.delete')}
            </Button>
          </>
        }
      >
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
          {t('exercises.deleteConfirm', { name: exercisePendingDelete?.name || '' })}
        </p>
      </Modal>
    </div>
  );
};

export default ExercisesPage;
