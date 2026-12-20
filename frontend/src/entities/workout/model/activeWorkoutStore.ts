import { create } from 'zustand';
import { ActiveWorkout, ActiveExercise, ActiveSet, SetType } from './types.ts';
import { generateUUID } from '../../../shared/lib/uuid.ts';

const STORAGE_KEY = 'neverpaid_active_workout_v2';
const LEGACY_STORAGE_KEY = 'neverpaid_active_workout_v1';

export interface ReplaceExercisePayload {
  id: string;
  name: string;
  measurementType?: string;
  equipment?: string;
  defaultReps?: number;
}

export function isStrengthMeasurementType(measurementType?: string): boolean {
  const m = (measurementType || 'weight_reps').toLowerCase();
  return m !== 'duration' && m !== 'distance_duration';
}

export function calculateWorkoutVolumeKg(
  exercises: Array<{
    measurementType?: string;
    measurement_type?: string;
    sets: Array<{
      setType?: string;
      set_type?: string;
      weightKg?: number;
      weight_kg?: number;
      reps?: number;
      completed?: boolean;
    }>;
  }>
): number {
  let total = 0;
  for (const ex of exercises || []) {
    const mType = ex.measurementType || ex.measurement_type || 'weight_reps';
    if (!isStrengthMeasurementType(mType)) {
      continue;
    }
    for (const s of ex.sets || []) {
      const sType = s.setType || s.set_type || 'normal';
      if (s.completed && sType !== 'warmup') {
        const w = Math.max(0, Number(s.weightKg ?? s.weight_kg ?? 0) || 0);
        const r = Math.max(0, Number(s.reps ?? 0) || 0);
        total += w * r;
      }
    }
  }
  return Math.round(total * 10) / 10;
}

export function calculateWorkoutCardioTotals(
  exercises: Array<{
    measurementType?: string;
    measurement_type?: string;
    sets: Array<{
      weightKg?: number;
      weight_kg?: number;
      reps?: number;
      durationSeconds?: number;
      duration_seconds?: number;
      distanceKm?: number;
      distance_km?: number;
      completed?: boolean;
    }>;
  }>
): { distanceKm: number; durationSeconds: number } {
  let distanceKm = 0;
  let durationSeconds = 0;

  for (const ex of exercises || []) {
    const mType = (ex.measurementType || ex.measurement_type || 'weight_reps').toLowerCase();
    if (mType !== 'distance_duration' && mType !== 'duration') continue;

    for (const s of ex.sets || []) {
      if (!s.completed) continue;
      if (mType === 'distance_duration') {
        const km = Number(s.distanceKm ?? s.distance_km ?? s.weightKg ?? s.weight_kg ?? 0) || 0;
        const sec =
          Number(s.durationSeconds ?? s.duration_seconds ?? 0) ||
          (Number(s.reps ?? 0) || 0) * 60;
        distanceKm += Math.max(0, km);
        durationSeconds += Math.max(0, sec);
      } else if (mType === 'duration') {
        const sec =
          Number(s.durationSeconds ?? s.duration_seconds ?? 0) ||
          Number(s.reps ?? 0) ||
          0;
        durationSeconds += Math.max(0, sec);
      }
    }
  }

  return {
    distanceKm: Math.round(distanceKm * 100) / 100,
    durationSeconds: Math.round(durationSeconds),
  };
}

interface ActiveWorkoutState {
  workout: ActiveWorkout | null;
  isOpen: boolean;
  startWorkout: (
    id: string,
    name: string,
    routineId?: string,
    initialExercises?: ActiveExercise[],
    programId?: string,
    programDayNumber?: number
  ) => void;
  setWorkoutProgramId: (programId: string) => void;
  setWorkoutRoutineId: (routineId: string) => void;
  hydrateRemoteWorkout: (remote: ActiveWorkout | null) => void;
  openSheet: () => void;
  closeSheet: () => void;
  addExercise: (
    exerciseId: string,
    exerciseName: string,
    measurementType: string,
    equipment?: string
  ) => void;
  replaceExercise: (
    identifier: string,
    newExerciseOrId: ReplaceExercisePayload | string,
    newExerciseName?: string,
    measurementType?: string
  ) => void;
  removeExercise: (identifier: string) => void;
  addSet: (identifier: string, setType?: SetType) => void;
  prependWarmupSets: (
    identifier: string,
    warmups: Array<{ weightKg: number; reps: number }>
  ) => void;
  updateSet: (identifier: string, setId: string, updates: Partial<ActiveSet>) => void;
  removeSet: (identifier: string, setId: string) => void;
  updateExerciseNotes: (identifier: string, notes: string) => void;
  updateWorkoutNotes: (notes: string) => void;
  finishWorkoutLocal: () => void;
  discardWorkout: () => void;
  calculateLiveVolume: () => number;
}

export function hasProgress(workout: ActiveWorkout | null): boolean {
  if (!workout) return false;
  if (!workout.exercises || workout.exercises.length === 0) return false;
  for (const ex of workout.exercises) {
    for (const s of ex.sets) {
      if (
        s.completed ||
        s.weightKg > 0 ||
        Boolean(s.weightTouched) ||
        Boolean(s.repsTouched) ||
        (s.distanceKm && s.distanceKm > 0) ||
        (s.reps > 0 && s.reps !== 10 && ex.measurementType !== 'duration') ||
        (s.durationSeconds && s.durationSeconds > 0 && s.durationSeconds !== 60)
      ) {
        return true;
      }
    }
  }
  return false;
}

export function loadInitialState(): ActiveWorkout | null {
  if (typeof window === 'undefined' || !window.localStorage) {
    return null;
  }

  // 1. Check v2 storage
  try {
    const rawV2 = localStorage.getItem(STORAGE_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2);
      if (parsed && typeof parsed === 'object' && Array.isArray(parsed.exercises)) {
        const migratedExercises: ActiveExercise[] = parsed.exercises.map((ex: any) => ({
          ...ex,
          instanceId: ex.instanceId || generateUUID(),
        }));
        return { ...parsed, exercises: migratedExercises };
      }
    }
  } catch {
    localStorage.removeItem(STORAGE_KEY);
  }

  // 2. Check legacy v1 storage
  try {
    const rawV1 = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (rawV1) {
      const parsed = JSON.parse(rawV1);
      if (parsed && typeof parsed === 'object' && Array.isArray(parsed.exercises)) {
        const migratedExercises: ActiveExercise[] = parsed.exercises.map((ex: any) => ({
          ...ex,
          instanceId: ex.instanceId || generateUUID(),
        }));
        const migratedWorkout: ActiveWorkout = { ...parsed, exercises: migratedExercises };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(migratedWorkout));
        return migratedWorkout;
      }
    }
  } catch {
    localStorage.removeItem(LEGACY_STORAGE_KEY);
  }

  return null;
}

function persistState(workout: ActiveWorkout | null) {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    if (workout) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(workout));
    } else {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(LEGACY_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota or permission errors
  }
}

function buildDefaultSet(measurementType: string, setNumber = 1, setType: SetType = 'normal', defaultReps = 10): ActiveSet {
  const m = (measurementType || 'weight_reps').toLowerCase();
  if (m === 'duration') {
    return {
      id: generateUUID(),
      setNumber,
      setType,
      weightKg: 0,
      reps: 0,
      durationSeconds: 60,
      completed: false,
    };
  }
  if (m === 'distance_duration') {
    return {
      id: generateUUID(),
      setNumber,
      setType,
      weightKg: 0,
      reps: 0,
      distanceKm: 0,
      durationSeconds: 0,
      completed: false,
    };
  }
  return {
    id: generateUUID(),
    setNumber,
    setType,
    weightKg: 0,
    reps: defaultReps,
    completed: false,
  };
}

export const useActiveWorkoutStore = create<ActiveWorkoutState>((set, get) => ({
  workout: loadInitialState(),
  isOpen: false,

  startWorkout: (id, name, routineId, initialExercises = [], programId, programDayNumber) => {
    const sanitizedExercises: ActiveExercise[] = initialExercises.map((ex) => ({
      ...ex,
      instanceId: ex.instanceId || generateUUID(),
    }));

    const newWorkout: ActiveWorkout = {
      id,
      name,
      routineId,
      programId,
      programDayNumber,
      startedAt: new Date().toISOString(),
      exercises: sanitizedExercises,
    };
    persistState(newWorkout);
    set({ workout: newWorkout, isOpen: true });
  },

  setWorkoutProgramId: (programId) => {
    set((state) => {
      if (!state.workout) return state;
      const updated: ActiveWorkout = { ...state.workout, programId };
      persistState(updated);
      return { workout: updated };
    });
  },

  setWorkoutRoutineId: (routineId) => {
    set((state) => {
      if (!state.workout) return state;
      const updated: ActiveWorkout = { ...state.workout, routineId };
      persistState(updated);
      return { workout: updated };
    });
  },

  hydrateRemoteWorkout: (remote) => {
    if (!remote) return;
    set((state) => {
      const existing = state.workout;
      const sameWorkout = existing && existing.id === remote.id;
      const sanitized: ActiveWorkout = {
        ...remote,
        programId: remote.programId ?? (sameWorkout ? existing.programId : undefined),
        programDayNumber:
          remote.programDayNumber ?? (sameWorkout ? existing.programDayNumber : undefined),
        routineId: remote.routineId ?? (sameWorkout ? existing.routineId : undefined),
        exercises: (remote.exercises || []).map((ex) => ({
          ...ex,
          instanceId: ex.instanceId || generateUUID(),
        })),
      };
      persistState(sanitized);
      return { workout: sanitized };
    });
  },

  openSheet: () => set({ isOpen: true }),
  closeSheet: () => set({ isOpen: false }),

  addExercise: (exerciseId, exerciseName, measurementType, equipment) => {
    set((state) => {
      if (!state.workout) return state;
      const mType = measurementType || 'weight_reps';

      const newEx: ActiveExercise = {
        instanceId: generateUUID(),
        exerciseId,
        exerciseName,
        measurementType: mType,
        equipment,
        sets: [buildDefaultSet(mType, 1, 'normal', 10)],
      };

      const updated = {
        ...state.workout,
        exercises: [...state.workout.exercises, newEx],
      };
      persistState(updated);
      return { workout: updated };
    });
  },

  replaceExercise: (identifier, newExerciseOrId, newExerciseName, measurementType) => {
    set((state) => {
      if (!state.workout) return state;

      let nextID: string;
      let nextName: string;
      let nextMeas: string;
      let nextEquip: string | undefined;
      let defaultReps = 10;

      if (typeof newExerciseOrId === 'object') {
        nextID = newExerciseOrId.id;
        nextName = newExerciseOrId.name;
        nextMeas = newExerciseOrId.measurementType || 'weight_reps';
        nextEquip = newExerciseOrId.equipment;
        if (newExerciseOrId.defaultReps && newExerciseOrId.defaultReps > 0) {
          defaultReps = newExerciseOrId.defaultReps;
        }
      } else {
        nextID = newExerciseOrId;
        nextName = newExerciseName || 'Exercise';
        nextMeas = measurementType || 'weight_reps';
      }

      const updatedExercises = state.workout.exercises.map((ex) => {
        const matches = ex.instanceId === identifier || ex.exerciseId === identifier;
        if (!matches) return ex;

        const resetSets: ActiveSet[] = ex.sets.map((st, i) =>
          buildDefaultSet(nextMeas, i + 1, st.setType, defaultReps)
        );

        const fallbackSets: ActiveSet[] = [buildDefaultSet(nextMeas, 1, 'normal', defaultReps)];

        return {
          ...ex,
          exerciseId: nextID,
          exerciseName: nextName,
          measurementType: nextMeas,
          equipment: nextEquip,
          sets: resetSets.length > 0 ? resetSets : fallbackSets,
        };
      });

      const updated = { ...state.workout, exercises: updatedExercises };
      persistState(updated);
      return { workout: updated };
    });
  },

  removeExercise: (identifier) => {
    set((state) => {
      if (!state.workout) return state;
      const updated = {
        ...state.workout,
        exercises: state.workout.exercises.filter(
          (ex) => ex.instanceId !== identifier && ex.exerciseId !== identifier
        ),
      };
      persistState(updated);
      return { workout: updated };
    });
  },

  addSet: (identifier, setType = 'normal') => {
    set((state) => {
      if (!state.workout) return state;

      const updatedExercises = state.workout.exercises.map((ex) => {
        if (ex.instanceId !== identifier && ex.exerciseId !== identifier) return ex;

        const lastSet = ex.sets[ex.sets.length - 1];
        const newSet: ActiveSet = lastSet
          ? {
              id: generateUUID(),
              setNumber: ex.sets.length + 1,
              setType,
              weightKg: lastSet.weightKg,
              reps: lastSet.reps,
              distanceKm: lastSet.distanceKm,
              durationSeconds: lastSet.durationSeconds,
              weightTouched: lastSet.weightTouched,
              repsTouched: lastSet.repsTouched,
              completed: false,
            }
          : buildDefaultSet(ex.measurementType, ex.sets.length + 1, setType, 10);

        return { ...ex, sets: [...ex.sets, newSet] };
      });

      const updated = { ...state.workout, exercises: updatedExercises };
      persistState(updated);
      return { workout: updated };
    });
  },

  prependWarmupSets: (identifier, warmups) => {
    set((state) => {
      if (!state.workout || warmups.length === 0) return state;

      const updatedExercises = state.workout.exercises.map((ex) => {
        if (ex.instanceId !== identifier && ex.exerciseId !== identifier) return ex;

        const nonWarmupSets = ex.sets.filter((s) => s.setType !== 'warmup' || s.completed);
        const createdWarmups: ActiveSet[] = warmups.map((w, i) => ({
          id: generateUUID(),
          setNumber: i + 1,
          setType: 'warmup',
          weightKg: w.weightKg,
          reps: w.reps,
          weightTouched: true,
          repsTouched: true,
          completed: false,
        }));

        const merged = [...createdWarmups, ...nonWarmupSets].map((s, idx) => ({
          ...s,
          setNumber: idx + 1,
        }));

        return { ...ex, sets: merged };
      });

      const updated = { ...state.workout, exercises: updatedExercises };
      persistState(updated);
      return { workout: updated };
    });
  },

  updateSet: (identifier, setId, updates) => {
    set((state) => {
      if (!state.workout) return state;

      const updatedExercises = state.workout.exercises.map((ex) => {
        if (ex.instanceId !== identifier && ex.exerciseId !== identifier) return ex;

        const updatedSets = ex.sets.map((s) => (s.id === setId ? { ...s, ...updates } : s));
        return { ...ex, sets: updatedSets };
      });

      const updated = { ...state.workout, exercises: updatedExercises };
      persistState(updated);
      return { workout: updated };
    });
  },

  removeSet: (identifier, setId) => {
    set((state) => {
      if (!state.workout) return state;

      const updatedExercises = state.workout.exercises.map((ex) => {
        if (ex.instanceId !== identifier && ex.exerciseId !== identifier) return ex;
        const filtered = ex.sets.filter((s) => s.id !== setId);
        const renumbered = filtered.map((s, idx) => ({ ...s, setNumber: idx + 1 }));
        return { ...ex, sets: renumbered };
      });

      const updated = { ...state.workout, exercises: updatedExercises };
      persistState(updated);
      return { workout: updated };
    });
  },

  updateExerciseNotes: (identifier, notes) => {
    set((state) => {
      if (!state.workout) return state;

      const updatedExercises = state.workout.exercises.map((ex) => {
        if (ex.instanceId !== identifier && ex.exerciseId !== identifier) return ex;
        return { ...ex, notes };
      });

      const updated = { ...state.workout, exercises: updatedExercises };
      persistState(updated);
      return { workout: updated };
    });
  },

  updateWorkoutNotes: (notes) => {
    set((state) => {
      if (!state.workout) return state;
      const updated = { ...state.workout, workoutNotes: notes };
      persistState(updated);
      return { workout: updated };
    });
  },

  finishWorkoutLocal: () => {
    persistState(null);
    set({ workout: null, isOpen: false });
  },

  discardWorkout: () => {
    persistState(null);
    set({ workout: null, isOpen: false });
  },

  calculateLiveVolume: () => {
    const w = get().workout;
    if (!w) return 0;
    return calculateWorkoutVolumeKg(w.exercises);
  },
}));

// Cross-tab synchronization
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY || e.key === LEGACY_STORAGE_KEY) {
      const nextWorkout = loadInitialState();
      useActiveWorkoutStore.setState({ workout: nextWorkout });
    }
  });
}
