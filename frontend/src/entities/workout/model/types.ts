export type SetType = 'normal' | 'warmup' | 'drop' | 'failure';

export interface ActiveSet {
  id: string;
  setNumber: number;
  setType: SetType;
  weightKg: number;
  reps: number;
  rpe?: number;
  durationSeconds?: number;
  distanceKm?: number;
  weightTouched?: boolean;
  repsTouched?: boolean;
  completed: boolean;
}

export interface PreviousExerciseNote {
  note: string;
  workout_id?: string;
  workout_name?: string;
  started_at?: string;
}

export interface ActiveExercise {
  instanceId: string;
  exerciseId: string;
  exerciseName: string;
  measurementType: string;
  equipment?: string;
  notes?: string;
  targetRepsMin?: number;
  targetRepsMax?: number;
  sets: ActiveSet[];
}

export interface ActiveWorkout {
  id: string;
  name: string;
  routineId?: string;
  programId?: string;
  programDayNumber?: number;
  startedAt: string;
  workoutNotes?: string;
  exercises: ActiveExercise[];
}

export interface WorkoutHistoryItem {
  id: string;
  user_id?: string;
  name: string;
  status: string;
  started_at: string;
  ended_at?: string;
  finished_at?: string;
  total_volume_kg?: number;
  completed_sets_count?: number;
  duration_seconds?: number;
  synced_offline?: boolean;
  exercises: {
    exercise_id: string;
    exercise_name: string;
    measurement_type?: string;
    notes?: string;
    order_index?: number;
    sets: {
      id?: string;
      set_number: number;
      set_type: SetType;
      weight_kg: number;
      reps: number;
      duration_seconds?: number;
      distance_km?: number;
      completed: boolean;
    }[];
  }[];
}
