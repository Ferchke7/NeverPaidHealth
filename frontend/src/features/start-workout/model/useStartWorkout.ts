import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';
import { useActiveWorkoutStore, hasProgress } from '../../../entities/workout/model/activeWorkoutStore.ts';
import { ActiveExercise, ActiveSet } from '../../../entities/workout/model/types.ts';
import { generateUUID } from '../../../shared/lib/uuid.ts';
import { apiClient } from '../../../shared/api/client.ts';
import { serializeWorkoutExercisesForApi } from '../../../entities/program/model/programWorkoutSync.ts';

export interface ExerciseDraft {
  exercise_id?: string;
  exerciseId?: string;
  id?: string;
  exercise_name?: string;
  exerciseName?: string;
  name?: string;
  measurement_type?: string;
  measurementType?: string;
  equipment?: string;
  target_sets?: number;
  targetSets?: number;
  target_reps?: number;
  targetReps?: number;
  target_reps_min?: number;
  targetRepsMin?: number;
  target_reps_max?: number;
  targetRepsMax?: number;
  target_weight_kg?: number;
  targetWeightKg?: number;
  sets?: number | ActiveSet[];
}

export interface WorkoutDraft {
  name: string;
  routineId?: string;
  programId?: string;
  programDayNumber?: number;
  exercises?: ExerciseDraft[];
}

export function useStartWorkout() {
  const { t } = useTranslation();
  const activeWorkout = useActiveWorkoutStore((s) => s.workout);
  const startWorkout = useActiveWorkoutStore((s) => s.startWorkout);
  const openSheet = useActiveWorkoutStore((s) => s.openSheet);

  return async (draft: WorkoutDraft) => {
    if (activeWorkout && hasProgress(activeWorkout)) {
      const confirmed = window.confirm(
        t('workouts.discardActiveConfirm', {
          name: activeWorkout.name,
          routine: draft.name,
        })
      );
      if (!confirmed) {
        openSheet();
        return;
      }
    }

    const initialExercises: ActiveExercise[] = (draft.exercises || []).map((ex, idx) => {
      const exerciseId =
        ex.exercise_id && ex.exercise_id !== '00000000-0000-0000-0000-000000000000'
          ? ex.exercise_id
          : ex.exerciseId || ex.id || generateUUID();
      const mType = ex.measurement_type || ex.measurementType || 'weight_reps';
      const existingSets = Array.isArray(ex.sets) ? ex.sets : undefined;
      const numericSets = typeof ex.sets === 'number' && ex.sets > 0 ? ex.sets : undefined;
      const setsCount = Math.max(
        1,
        ex.target_sets || ex.targetSets || numericSets || (existingSets ? existingSets.length : 3)
      );
      const defaultReps = ex.target_reps || ex.targetReps || ex.target_reps_min || ex.targetRepsMin || 10;
      const defaultWeight = ex.target_weight_kg || ex.targetWeightKg || 0;

      const sets: ActiveSet[] =
        existingSets && existingSets.length > 0
          ? existingSets.map((s, i) => ({
              ...s,
              id: generateUUID(),
              setNumber: i + 1,
              weightTouched: s.weightKg > 0 || mType === 'distance_duration',
              repsTouched: false,
              completed: false,
            }))
          : Array.from({ length: setsCount }, (_, i) => ({
              id: generateUUID(),
              setNumber: i + 1,
              setType: 'normal',
              weightKg: mType === 'duration' || mType === 'distance_duration' ? 0 : defaultWeight,
              reps: mType === 'duration' || mType === 'distance_duration' ? 0 : defaultReps,
              durationSeconds: mType === 'duration' ? 60 : undefined,
              distanceKm: mType === 'distance_duration' ? 0 : undefined,
              weightTouched: defaultWeight > 0,
              repsTouched: false,
              completed: false,
            }));

      return {
        instanceId: generateUUID(),
        exerciseId,
        exerciseName: ex.exercise_name || ex.exerciseName || ex.name || `Exercise ${idx + 1}`,
        measurementType: mType,
        equipment: ex.equipment,
        targetRepsMin: ex.target_reps_min || ex.targetRepsMin || ex.target_reps || ex.targetReps,
        targetRepsMax: ex.target_reps_max || ex.targetRepsMax || ex.target_reps || ex.targetReps,
        sets,
      };
    });

    const workoutId = generateUUID();
    startWorkout(
      workoutId,
      draft.name,
      draft.routineId,
      initialExercises,
      draft.programId,
      draft.programDayNumber
    );
    openSheet();

    try {
      await apiClient<{ id: string; name: string }>('/workouts', {
        method: 'POST',
        body: JSON.stringify({
          id: workoutId,
          routine_id: draft.routineId,
          name: draft.name,
          replace_active: true,
          exercises: serializeWorkoutExercisesForApi(initialExercises),
        }),
      });
    } catch (err) {
      console.warn('Backend start workout sync error (workout kept locally):', err);
    }
  };
}
