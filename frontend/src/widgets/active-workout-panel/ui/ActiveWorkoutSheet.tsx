import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  ChevronRight,
  Plus,
  Dumbbell,
  HelpCircle,
  MessageSquare,
  MoreHorizontal,
  RefreshCw,
  Trash2,
  Clock,
  Disc,
  Flame,
  ArrowLeftRight,
} from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  useActiveWorkoutStore,
  calculateWorkoutVolumeKg,
  calculateWorkoutCardioTotals,
  isStrengthMeasurementType,
} from '../../../entities/workout/model/activeWorkoutStore.ts';
import {
  syncProgramAndRoutineFromWorkout,
  serializeWorkoutExercisesForApi,
  applyProgramOverride,
} from '../../../entities/program/model/programWorkoutSync.ts';
import { useRestTimerStore } from '../../../entities/workout/model/restTimerStore.ts';
import { useExerciseNotesStore } from '../../../entities/workout/model/exerciseNotesStore.ts';
import {
  ActiveExercise,
  PreviousExerciseNote,
  WorkoutHistoryItem,
} from '../../../entities/workout/model/types.ts';
import {
  SetRow,
  PreviousSetData,
  calculatePlatesPerSide,
} from '../../../entities/workout/ui/SetRow.tsx';
import { ExerciseSetHistoryModal } from '../../../entities/workout/ui/ExerciseSetHistoryModal.tsx';
import {
  extractExerciseHistory,
  normalizeExerciseName,
  HistoricalSetRecord,
} from '../../../entities/workout/model/setHistory.ts';
import { ExercisePickerModal } from '../../../features/exercise-picker/ui/ExercisePickerModal.tsx';
import { Exercise } from '../../../entities/exercise/model/types.ts';
import { ActiveProgramResponse } from '../../../entities/program/model/types.ts';
import { Button } from '../../../shared/ui/button.tsx';
import { Card } from '../../../shared/ui/card.tsx';
import { Modal } from '../../../shared/ui/modal.tsx';
import { formatDate, formatDuration } from '../../../shared/lib/dates.ts';
import { formatWeight, kgToLb, LB_TO_KG } from '../../../shared/lib/units.ts';
import { workoutHistoryStorage } from '../../../entities/workout/api/workoutHistoryStorage.ts';
import { useAuthStore } from '../../../entities/user/model/authStore.ts';
import { apiClient } from '../../../shared/api/client.ts';
import {
  WorkoutSummaryModal,
  FinishedWorkoutSummary,
} from '../../workout-summary-modal/ui/WorkoutSummaryModal.tsx';
import { ExerciseInfoModal } from '../../../features/exercise-detail/ui/ExerciseInfoModal.tsx';
import { ExerciseThumbnail } from '../../../entities/exercise/ui/ExerciseThumbnail.tsx';
import { ExerciseMotionPreview } from '../../../entities/exercise/ui/ExerciseMotionPreview.tsx';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';
import { FloatingActiveWorkoutPill } from './FloatingActiveWorkoutPill.tsx';
import {
  playSetCompleteSound,
  playTaskUncheckSound,
} from '../../../shared/lib/audio/soundEffects.ts';

const BAR_WEIGHT_STORAGE_KEY = 'np_user_bar_weight_kg';

function readPreferredBarWeight(): number {
  if (typeof window === 'undefined') return 20;
  const parsed = Number(localStorage.getItem(BAR_WEIGHT_STORAGE_KEY));
  return parsed === 15 || parsed === 10 ? parsed : 20;
}

function buildWarmupRamp(targetWeightKg: number, barWeightKg: number): Array<{ weightKg: number; reps: number }> {
  const safeBar = barWeightKg > 0 ? barWeightKg : 20;
  if (targetWeightKg <= safeBar + 5) {
    return [{ weightKg: safeBar, reps: 10 }];
  }
  const roundTo25 = (v: number) => Math.max(safeBar, Math.round(v / 2.5) * 2.5);
  const w55 = roundTo25(targetWeightKg * 0.55);
  const w78 = roundTo25(targetWeightKg * 0.78);
  const ramp: Array<{ weightKg: number; reps: number }> = [{ weightKg: safeBar, reps: 10 }];
  if (w55 > safeBar) ramp.push({ weightKg: w55, reps: 6 });
  if (w78 > w55 && w78 < targetWeightKg) ramp.push({ weightKg: w78, reps: 3 });
  return ramp;
}

export const ActiveWorkoutSheet: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const workout = useActiveWorkoutStore((s) => s.workout);
  const isOpen = useActiveWorkoutStore((s) => s.isOpen);
  const openSheet = useActiveWorkoutStore((s) => s.openSheet);
  const closeSheet = useActiveWorkoutStore((s) => s.closeSheet);
  const addExercise = useActiveWorkoutStore((s) => s.addExercise);
  const replaceExercise = useActiveWorkoutStore((s) => s.replaceExercise);
  const removeExercise = useActiveWorkoutStore((s) => s.removeExercise);
  const addSet = useActiveWorkoutStore((s) => s.addSet);
  const prependWarmupSets = useActiveWorkoutStore((s) => s.prependWarmupSets);
  const updateSet = useActiveWorkoutStore((s) => s.updateSet);
  const removeSet = useActiveWorkoutStore((s) => s.removeSet);
  const updateExerciseNotes = useActiveWorkoutStore((s) => s.updateExerciseNotes);
  const updateWorkoutNotes = useActiveWorkoutStore((s) => s.updateWorkoutNotes);
  const finishWorkoutLocal = useActiveWorkoutStore((s) => s.finishWorkoutLocal);
  const discardWorkout = useActiveWorkoutStore((s) => s.discardWorkout);
  const liveVolume = useActiveWorkoutStore((s) => s.calculateLiveVolume());

  const savedLocalNotes = useExerciseNotesStore((s) => s.savedNotes);
  const readSignatures = useExerciseNotesStore((s) => s.readSignatures);
  const saveNoteForNextWorkout = useExerciseNotesStore((s) => s.saveNoteForNextWorkout);
  const markNoteAsRead = useExerciseNotesStore((s) => s.markNoteAsRead);

  const userId = useAuthStore((s) => s.user?.id);
  const unitPref = useAuthStore((s) => s.unitPreference);

  const isRestTimerActive = useRestTimerStore((s) => s.isActive);
  const totalRestDuration = useRestTimerStore((s) => s.totalDurationSeconds);
  const startRestTimer = useRestTimerStore((s) => s.startTimer);
  const stopRestTimer = useRestTimerStore((s) => s.stopTimer);
  const addRestSeconds = useRestTimerStore((s) => s.addSeconds);
  const getRemainingSeconds = useRestTimerStore((s) => s.getRemainingSeconds);

  // ALL refs and state hooks MUST stay strictly above any early return!
  const syncTimerRef = useRef<number | null>(null);
  const activeWorkoutSyncTimerRef = useRef<number | null>(null);
  const initializedWorkoutIdRef = useRef<string | null>(null);

  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [restRemaining, setRestRemaining] = useState(0);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [replacingInstanceId, setReplacingInstanceId] = useState<string | null>(null);
  const [isDiscardConfirmOpen, setIsDiscardConfirmOpen] = useState(false);
  const [isUnfinishedModalOpen, setIsUnfinishedModalOpen] = useState(false);
  const [isEmptySetWarningOpen, setIsEmptySetWarningOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [summary, setSummary] = useState<FinishedWorkoutSummary | null>(null);
  const [inspectingExerciseName, setInspectingExerciseName] = useState<string | null>(null);
  const [inspectingExerciseId, setInspectingExerciseId] = useState<string | undefined>(undefined);
  const [expandedMotionIds, setExpandedMotionIds] = useState<Record<string, boolean>>({});
  const [expandedNoteIds, setExpandedNoteIds] = useState<Record<string, boolean>>({});
  const [isWorkoutNoteOpen, setIsWorkoutNoteOpen] = useState(false);
  const [isTopMenuOpen, setIsTopMenuOpen] = useState(false);
  const [selectedSetByInstance, setSelectedSetByInstance] = useState<Record<string, string>>({});
  const [expandedInstances, setExpandedInstances] = useState<Record<string, boolean>>({});
  const [openActionMenuId, setOpenActionMenuId] = useState<string | null>(null);

  const [barWeightKg, setBarWeightKg] = useState<number>(() => readPreferredBarWeight());
  const [plateModalState, setPlateModalState] = useState<{
    instanceId: string;
    exerciseName: string;
    targetWeightInput: string;
  } | null>(null);

  const [historyModalState, setHistoryModalState] = useState<{
    isOpen: boolean;
    exerciseName: string;
    measurementType?: string;
    exerciseId?: string;
    instanceId: string;
    setNumber?: number;
    activeSetId?: string;
    history: HistoricalSetRecord[];
  } | null>(null);

  // Initialize expanded exercise state when a new workout starts (first exercise expanded, all visible)
  useEffect(() => {
    if (!workout) {
      initializedWorkoutIdRef.current = null;
      return;
    }
    if (initializedWorkoutIdRef.current !== workout.id) {
      initializedWorkoutIdRef.current = workout.id;
      const firstUnfinished =
        workout.exercises.find((ex) => ex.sets.some((s) => !s.completed)) ||
        workout.exercises[0];
      if (firstUnfinished) {
        setExpandedInstances({ [firstUnfinished.instanceId]: true });
      }
    }
  }, [workout]);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
      if (activeWorkoutSyncTimerRef.current !== null) {
        window.clearTimeout(activeWorkoutSyncTimerRef.current);
        activeWorkoutSyncTimerRef.current = null;
      }
    };
  }, []);

  // Push live active workout state so Mobile & Web stay synchronized
  useEffect(() => {
    if (!workout?.id) return;
    if (activeWorkoutSyncTimerRef.current !== null) {
      window.clearTimeout(activeWorkoutSyncTimerRef.current);
    }
    activeWorkoutSyncTimerRef.current = window.setTimeout(() => {
      activeWorkoutSyncTimerRef.current = null;
      const latest = useActiveWorkoutStore.getState().workout;
      if (!latest || latest.id !== workout.id) return;
      void apiClient(`/workouts/${latest.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: latest.name,
          routine_id: latest.routineId || undefined,
          exercises: serializeWorkoutExercisesForApi(latest.exercises),
        }),
      }).catch(() => {
        // Offline edits remain safely in localStorage until next sync
      });
    }, 500);
  }, [workout?.id, workout?.name, workout?.routineId, workout?.exercises]);

  // Elapsed workout stopwatch
  useEffect(() => {
    if (!workout) {
      setElapsedSeconds(0);
      return;
    }

    const startTime = new Date(workout.startedAt).getTime();
    const updateElapsed = () => {
      const diff = Math.max(0, Math.floor((Date.now() - startTime) / 1000));
      setElapsedSeconds(diff);
    };

    updateElapsed();
    const interval = setInterval(updateElapsed, 1000);
    return () => clearInterval(interval);
  }, [workout?.startedAt]);

  // Rest timer tick
  useEffect(() => {
    if (!isRestTimerActive) {
      setRestRemaining(0);
      return;
    }

    const updateRest = () => {
      setRestRemaining(getRemainingSeconds());
    };

    updateRest();
    const interval = setInterval(updateRest, 500);
    return () => clearInterval(interval);
  }, [isRestTimerActive, getRemainingSeconds]);

  // Catalog lookup to determine accurate equipment (barbell / smith_machine) and measurement_type
  const { data: catalogData } = useQuery<Exercise[] | { items?: Exercise[] }>({
    queryKey: ['exercises', 'catalog-meta'],
    queryFn: () => apiClient<Exercise[] | { items?: Exercise[] }>('/exercises?limit=500'),
    enabled: Boolean(workout) && isOpen,
    staleTime: 5 * 60_000,
  });

  const exerciseEquipmentMap = useMemo(() => {
    const map = new Map<string, string>();
    const list = Array.isArray(catalogData)
      ? catalogData
      : Array.isArray(catalogData?.items)
      ? catalogData.items
      : [];
    for (const ex of list) {
      if (!ex.equipment) continue;
      if (ex.id) map.set(ex.id.toLowerCase().trim(), ex.equipment);
      if (ex.name) {
        map.set(ex.name.toLowerCase().trim(), ex.equipment);
        map.set(normalizeExerciseName(ex.name), ex.equipment);
      }
    }
    return map;
  }, [catalogData]);

  const exerciseIds = useMemo(() => {
    if (!workout) return [];
    return Array.from(new Set(workout.exercises.map((e) => e.exerciseId).filter(Boolean)));
  }, [workout]);

  const exerciseNames = useMemo(() => {
    if (!workout) return [];
    return Array.from(
      new Set(workout.exercises.map((e) => e.exerciseName?.trim()).filter(Boolean))
    );
  }, [workout]);

  const { data: previousData } = useQuery<{
    items: Record<string, PreviousSetData[]>;
    notes?: Record<string, PreviousExerciseNote>;
  }>({
    queryKey: [
      'workouts',
      'previous',
      [...exerciseIds].sort().join(','),
      [...exerciseNames].sort().join(','),
    ],
    queryFn: () => {
      const params = new URLSearchParams();
      if (exerciseIds.length > 0) params.set('exercise_ids', exerciseIds.join(','));
      if (exerciseNames.length > 0) params.set('exercise_names', exerciseNames.join(','));
      return apiClient<{
        items: Record<string, PreviousSetData[]>;
        notes?: Record<string, PreviousExerciseNote>;
      }>(`/workouts/previous?${params.toString()}`);
    },
    enabled: (exerciseIds.length > 0 || exerciseNames.length > 0) && isOpen,
  });

  const { data: workoutsHistoryData } = useQuery<{ items: WorkoutHistoryItem[] }>({
    queryKey: ['workouts'],
    queryFn: async () => {
      try {
        const res = await apiClient<{ items: WorkoutHistoryItem[] }>('/workouts?limit=100');
        if (res && Array.isArray(res.items)) return res;
      } catch {
        // Fallback to local storage
      }
      return { items: workoutHistoryStorage.getAll() };
    },
    enabled: isOpen,
    staleTime: 60_000,
  });

  const allWorkoutsHistory = useMemo(() => {
    const local = workoutHistoryStorage.getAll();
    const server = Array.isArray(workoutsHistoryData?.items) ? workoutsHistoryData.items : [];
    const map = new Map<string, WorkoutHistoryItem>();
    for (const w of local) map.set(w.id, w);
    for (const w of server) map.set(w.id, w);
    return Array.from(map.values()).sort(
      (a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime()
    );
  }, [workoutsHistoryData]);

  const previousExerciseMap = useMemo(() => {
    const map = new Map<string, PreviousSetData[]>();

    for (const w of allWorkoutsHistory) {
      if (!w.exercises || w.status === 'in_progress' || w.status === 'cancelled') continue;
      for (const ex of w.exercises) {
        const completedSets = (ex.sets || [])
          .filter(
            (s) =>
              s.completed !== false &&
              (Number(s.weight_kg ?? 0) > 0 ||
                Number(s.reps ?? 0) > 0 ||
                Number(s.duration_seconds ?? 0) > 0)
          )
          .sort((a, b) => (a.set_number || 1) - (b.set_number || 1))
          .map((s) => ({
            weightKg: Number(s.weight_kg ?? 0),
            weight_kg: Number(s.weight_kg ?? 0),
            reps: Number(s.reps ?? 0),
            durationSeconds: Number(s.duration_seconds ?? 0) || undefined,
            distanceKm:
              ex.measurement_type === 'distance_duration'
                ? Number(s.distance_km ?? s.weight_kg ?? 0)
                : undefined,
          }));

        if (completedSets.length === 0) continue;

        const candidateKeys = [
          ex.exercise_id?.toLowerCase().trim(),
          ex.exercise_name?.toLowerCase().trim(),
          ex.exercise_name ? normalizeExerciseName(ex.exercise_name) : null,
          ex.exercise_id ? ex.exercise_id.replace(/[^a-z0-9а-яё]/gi, '') : null,
          ex.exercise_name
            ? ex.exercise_name.replace(/[^a-z0-9а-яё]/gi, '').toLowerCase()
            : null,
        ].filter(Boolean) as string[];

        for (const k of candidateKeys) {
          if (!map.has(k)) {
            map.set(k, completedSets);
          }
        }
      }
    }

    if (previousData?.items) {
      for (const [key, sets] of Object.entries(previousData.items)) {
        if (!sets || sets.length === 0) continue;
        const lowerKey = key.toLowerCase().trim();
        map.set(lowerKey, sets);
        const cleanKey = lowerKey.replace(/[^a-z0-9а-яё]/gi, '');
        if (cleanKey) map.set(cleanKey, sets);
        const baseKey = lowerKey
          .replace(/\s*\([^)]*\)/g, '')
          .replace(/[^a-z0-9а-яё]/gi, '')
          .trim();
        if (baseKey) map.set(baseKey, sets);
      }
    }
    return map;
  }, [allWorkoutsHistory, previousData]);

  const previousNotesMap = useMemo(() => {
    const map = new Map<string, PreviousExerciseNote>();
    for (const [key, noteObj] of Object.entries(savedLocalNotes)) {
      if (!noteObj?.note?.trim()) continue;
      map.set(key.toLowerCase().trim(), noteObj);
    }
    if (previousData?.notes) {
      for (const [key, noteObj] of Object.entries(previousData.notes)) {
        if (!noteObj?.note?.trim()) continue;
        const lowerKey = key.toLowerCase().trim();
        map.set(lowerKey, noteObj);
        const cleanKey = lowerKey.replace(/[^a-z0-9а-яё]/gi, '');
        if (cleanKey && !map.has(cleanKey)) map.set(cleanKey, noteObj);
        const baseKey = lowerKey
          .replace(/\s*\([^)]*\)/g, '')
          .replace(/[^a-z0-9а-яё]/gi, '')
          .trim();
        if (baseKey && !map.has(baseKey)) map.set(baseKey, noteObj);
      }
    }
    return map;
  }, [previousData, savedLocalNotes]);

  const checkIsUnread = (
    keys: (string | null | undefined)[],
    noteText?: string
  ): boolean => {
    const trimmed = noteText?.trim();
    if (!trimmed) return false;
    const validKeys = keys.filter((k): k is string => Boolean(k && k.trim()));
    if (validKeys.length === 0) return false;
    for (const k of validKeys) {
      const sig = `${k.toLowerCase().trim()}::${trimmed}`;
      if (readSignatures[sig]) return false;
    }
    return true;
  };

  const workoutNoteKeys = useMemo(() => {
    if (!workout) return [];
    const keys: string[] = [];
    if (workout.routineId) keys.push(`__routine__:${workout.routineId.toLowerCase().trim()}`);
    if (workout.name) keys.push(`__workout__:${workout.name.toLowerCase().trim()}`);
    return keys;
  }, [workout?.routineId, workout?.name]);

  const prevWorkoutNote = useMemo(() => {
    for (const k of workoutNoteKeys) {
      const found = previousNotesMap.get(k);
      if (found?.note?.trim()) return found;
    }
    return null;
  }, [workoutNoteKeys, previousNotesMap]);

  const isWorkoutNoteUnread = useMemo(
    () => checkIsUnread(workoutNoteKeys, prevWorkoutNote?.note),
    [workoutNoteKeys, prevWorkoutNote, readSignatures]
  );

  const cardioTotals = useMemo(
    () =>
      workout
        ? calculateWorkoutCardioTotals(workout.exercises)
        : { distanceKm: 0, durationSeconds: 0 },
    [workout]
  );

  // Early return ONLY AFTER all hooks have executed!
  if (!workout && !summary) return null;

  const resolveExerciseEquipment = (exercise: ActiveExercise): string | undefined => {
    if (exercise.equipment) return exercise.equipment;
    const idKey = exercise.exerciseId?.toLowerCase().trim();
    if (idKey && exerciseEquipmentMap.has(idKey)) {
      return exerciseEquipmentMap.get(idKey);
    }
    const nameKey = exercise.exerciseName?.toLowerCase().trim();
    if (nameKey && exerciseEquipmentMap.has(nameKey)) {
      return exerciseEquipmentMap.get(nameKey);
    }
    const normKey = exercise.exerciseName ? normalizeExerciseName(exercise.exerciseName) : '';
    if (normKey && exerciseEquipmentMap.has(normKey)) {
      return exerciseEquipmentMap.get(normKey);
    }
    // Strict fallback if catalog hasn't loaded yet
    if (exerciseEquipmentMap.size === 0 && nameKey) {
      const hasNonBarbell =
        /dumbbell|гантел|cable|блок|machine|тренажер|kettlebell|гир|bodyweight|gantel/i.test(
          nameKey
        );
      if (!hasNonBarbell && /barbell|штанга|штанги|штангой|smith|смит|shtanga/i.test(nameKey)) {
        return /smith|смит/i.test(nameKey) ? 'smith_machine' : 'barbell';
      }
    }
    return undefined;
  };

  const isBarbellOrSmith = (exercise: ActiveExercise): boolean => {
    if (exercise.measurementType !== 'weight_reps') return false;
    const eq = resolveExerciseEquipment(exercise);
    return eq === 'barbell' || eq === 'smith_machine';
  };

  const triggerProgramSync = () => {
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
    }
    syncTimerRef.current = window.setTimeout(() => {
      syncTimerRef.current = null;
      void syncProgramAndRoutineFromWorkout(useActiveWorkoutStore.getState().workout, queryClient);
    }, 150);
  };

  const handleToggleWorkoutNote = () => {
    const nextOpen = !isWorkoutNoteOpen;
    setIsWorkoutNoteOpen(nextOpen);
    setIsTopMenuOpen(false);
    if (nextOpen && prevWorkoutNote?.note) {
      markNoteAsRead(workoutNoteKeys, prevWorkoutNote.note);
    }
  };

  const handleToggleExerciseNote = (
    instanceId: string,
    keys: (string | null | undefined)[],
    prevNoteText?: string
  ) => {
    const nextOpen = !expandedNoteIds[instanceId];
    setExpandedNoteIds((prev) => ({ ...prev, [instanceId]: nextOpen }));
    if (nextOpen && prevNoteText?.trim()) {
      const validKeys = keys.filter((k): k is string => Boolean(k && k.trim()));
      markNoteAsRead(validKeys, prevNoteText);
    }
  };

  const commitFinishWorkout = async () => {
    if (!workout) return;
    setIsUnfinishedModalOpen(false);

    const completedSetsCount = workout.exercises.reduce(
      (sum, e) => sum + e.sets.filter((s) => s.completed).length,
      0
    );

    setIsSubmitting(true);
    try {
      for (const ex of workout.exercises) {
        if (ex.notes && ex.notes.trim()) {
          const kId = ex.exerciseId?.toLowerCase().trim();
          const kName = ex.exerciseName?.toLowerCase().trim();
          const kClean = kName ? kName.replace(/[^a-z0-9а-яё]/gi, '') : '';
          const kBase = kName
            ? kName.replace(/\s*\([^)]*\)/g, '').replace(/[^a-z0-9а-яё]/gi, '').trim()
            : '';
          saveNoteForNextWorkout(
            [kId, kName, kClean, kBase].filter(Boolean) as string[],
            ex.notes.trim(),
            workout.id,
            workout.name,
            workout.startedAt
          );
        }
      }

      if (workout.workoutNotes && workout.workoutNotes.trim() && workoutNoteKeys.length > 0) {
        saveNoteForNextWorkout(
          workoutNoteKeys,
          workout.workoutNotes.trim(),
          workout.id,
          workout.name,
          workout.startedAt
        );
      }

      const completedExercisesForState = workout.exercises
        .map((ex) => ({
          ...ex,
          sets: ex.sets.filter((s) => s.completed),
        }))
        .filter((ex) => ex.sets.length > 0);

      const payloadExercises = serializeWorkoutExercisesForApi(completedExercisesForState);
      const honestTotalVolumeKg = calculateWorkoutVolumeKg(completedExercisesForState);
      const honestCardio = calculateWorkoutCardioTotals(completedExercisesForState);

      // Save locally first; mark synced_offline until server confirms
      const finishedItem: WorkoutHistoryItem = {
        id: workout.id,
        user_id: userId,
        name: workout.name,
        started_at: new Date(Date.now() - elapsedSeconds * 1000).toISOString(),
        ended_at: new Date().toISOString(),
        status: 'completed',
        synced_offline: true,
        total_volume_kg: honestTotalVolumeKg,
        exercises: completedExercisesForState.map((ex, idx) => ({
          exercise_id: ex.exerciseId,
          exercise_name: ex.exerciseName,
          measurement_type: ex.measurementType,
          notes: ex.notes?.trim() || undefined,
          order_index: idx,
          sets: ex.sets.map((s) => ({
            set_number: s.setNumber,
            set_type: s.setType,
            weight_kg:
              ex.measurementType === 'distance_duration'
                ? Number(s.distanceKm ?? s.weightKg ?? 0)
                : ex.measurementType === 'duration'
                ? 0
                : Number(s.weightKg) || 0,
            reps: Number(s.reps) || 0,
            duration_seconds: s.durationSeconds,
            distance_km: s.distanceKm,
            completed: true,
          })),
        })),
      };
      workoutHistoryStorage.addWorkout(finishedItem);

      let syncedOnServer = false;
      try {
        await apiClient(`/workouts/${workout.id}/finish`, {
          method: 'POST',
          body: JSON.stringify({
            duration_seconds: elapsedSeconds,
            exercises: payloadExercises,
          }),
        });
        syncedOnServer = true;
        workoutHistoryStorage.markWorkoutSynced(workout.id);
      } catch (err) {
        console.warn('Backend finish sync deferred to offline queue:', err);
        workoutHistoryStorage.enqueuePendingFinish({
          workoutId: workout.id,
          queuedAt: new Date().toISOString(),
          payload: {
            duration_seconds: elapsedSeconds,
            exercises: payloadExercises,
          },
        });
      }

      if (activeWorkoutSyncTimerRef.current !== null) {
        window.clearTimeout(activeWorkoutSyncTimerRef.current);
        activeWorkoutSyncTimerRef.current = null;
      }
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }

      await syncProgramAndRoutineFromWorkout(workout, queryClient);

      // Advance active program day when finishing a program workout
      let nextProgramDay: { dayNumber: number; name: string } | null = null;
      const cachedActiveProgram = queryClient.getQueryData<ActiveProgramResponse>([
        'programs',
        'active',
      ]);
      const activeProg = applyProgramOverride(cachedActiveProgram?.program);
      const isProgramWorkout = Boolean(
        workout.programId ||
          (activeProg && workout.name.toLowerCase().startsWith(activeProg.name.toLowerCase()))
      );

      if (isProgramWorkout) {
        try {
          const advRes = await apiClient<{ current_day_index?: number }>(
            '/programs/active/advance',
            { method: 'POST' }
          );
          if (activeProg?.days && activeProg.days.length > 0) {
            const nextIdx =
              typeof advRes?.current_day_index === 'number'
                ? advRes.current_day_index % activeProg.days.length
                : ((workout.programDayNumber || 1) % activeProg.days.length);
            const nd = activeProg.days[nextIdx];
            if (nd) {
              nextProgramDay = {
                dayNumber: nd.day_number || nextIdx + 1,
                name: nd.name,
              };
            }
          }
        } catch {
          if (activeProg?.days && activeProg.days.length > 0) {
            const nextIdx = (workout.programDayNumber || 1) % activeProg.days.length;
            const nd = activeProg.days[nextIdx];
            if (nd) {
              nextProgramDay = {
                dayNumber: nd.day_number || nextIdx + 1,
                name: nd.name,
              };
            }
          }
        }
      }

      setSummary({
        id: workout.id,
        name: workout.name,
        durationSeconds: elapsedSeconds,
        totalVolumeKg: honestTotalVolumeKg,
        totalDistanceKm: honestCardio.distanceKm,
        totalCardioSeconds: honestCardio.durationSeconds,
        completedSetsCount,
        exerciseCount: completedExercisesForState.length,
        syncedOnServer,
        preservedProgramRanges: isProgramWorkout,
        nextProgramDay,
        exercises: completedExercisesForState.map((ex) => {
          const exCardio = calculateWorkoutCardioTotals([ex]);
          return {
            exerciseName: ex.exerciseName,
            measurementType: ex.measurementType,
            setsCount: ex.sets.length,
            volumeKg: calculateWorkoutVolumeKg([ex]),
            distanceKm: exCardio.distanceKm,
            durationSeconds: exCardio.durationSeconds,
          };
        }),
      });

      stopRestTimer();
      finishWorkoutLocal();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['workouts'] }),
        queryClient.invalidateQueries({ queryKey: ['programs', 'active'] }),
        queryClient.invalidateQueries({ queryKey: ['records'] }),
        queryClient.invalidateQueries({ queryKey: ['history'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
      ]);
    } catch (err) {
      console.error('Finish workout error:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleFinishWorkout = async () => {
    if (!workout) return;

    const totalSets = workout.exercises.reduce((sum, e) => sum + e.sets.length, 0);
    const completedSets = workout.exercises.reduce(
      (sum, e) => sum + e.sets.filter((s) => s.completed).length,
      0
    );

    if (completedSets === 0) {
      setIsEmptySetWarningOpen(true);
      return;
    }

    if (completedSets < totalSets) {
      setIsUnfinishedModalOpen(true);
      return;
    }

    await commitFinishWorkout();
  };

  const handleDiscard = async () => {
    if (!workout) return;
    if (activeWorkoutSyncTimerRef.current !== null) {
      window.clearTimeout(activeWorkoutSyncTimerRef.current);
      activeWorkoutSyncTimerRef.current = null;
    }
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    try {
      await apiClient(`/workouts/${workout.id}/cancel`, { method: 'POST' });
    } catch {
      // Ignore network failure on cancel
    }
    stopRestTimer();
    discardWorkout();
    setIsDiscardConfirmOpen(false);
  };

  const handleSelectExercise = (exercise: Exercise) => {
    const measType =
      typeof exercise.measurement_type === 'string'
        ? exercise.measurement_type
        : 'weight_reps';

    if (replacingInstanceId) {
      replaceExercise(replacingInstanceId, {
        id: exercise.id,
        name: exercise.name,
        measurementType: measType,
        equipment: exercise.equipment,
      });
      setReplacingInstanceId(null);
    } else {
      addExercise(exercise.id, exercise.name, measType, exercise.equipment);
      // Expand the newly added exercise immediately
      setTimeout(() => {
        const latest = useActiveWorkoutStore.getState().workout;
        const last = latest?.exercises[latest.exercises.length - 1];
        if (last) {
          setExpandedInstances((prev) => ({ ...prev, [last.instanceId]: true }));
        }
      }, 0);
    }
    triggerProgramSync();
  };

  const defaultRestSecs =
    typeof window !== 'undefined'
      ? Number(localStorage.getItem('np_default_rest_secs')) || 90
      : 90;

  const restProgressValue =
    totalRestDuration > 0
      ? Math.max(0, Math.min(100, Math.round((restRemaining / totalRestDuration) * 100)))
      : 0;

  const totalSetsCount = workout
    ? workout.exercises.reduce((sum, e) => sum + e.sets.length, 0)
    : 0;
  const completedSetsCount = workout
    ? workout.exercises.reduce(
        (sum, e) => sum + e.sets.filter((s) => s.completed).length,
        0
      )
    : 0;

  const hasAnyStrengthExercise = workout
    ? workout.exercises.some((ex) => isStrengthMeasurementType(ex.measurementType))
    : false;

  const formatPreviousBadgeValue = (
    prev: PreviousSetData,
    mType = 'weight_reps'
  ): string => {
    const w = Number(prev.weightKg ?? prev.weight_kg ?? 0);
    const r = Number(prev.reps ?? 0);
    const dur = Number(prev.durationSeconds ?? prev.duration_seconds ?? 0);
    const dist = Number(prev.distanceKm ?? prev.distance_km ?? w);

    if (mType === 'duration') {
      return `${dur || r} ${t('common.sec')}`;
    }
    if (mType === 'distance_duration') {
      const mins = dur > 0 ? Math.max(1, Math.round(dur / 60)) : r;
      return `${dist} ${t('common.km')} × ${mins} ${t('common.min')}`;
    }
    if (mType === 'bodyweight_reps' && w === 0) {
      return `0 × ${r}`;
    }
    const dispW = unitPref === 'lb' ? kgToLb(w) : Number(w.toFixed(2));
    return `${dispW} × ${r}`;
  };

  return (
    <>
      {/* 1. Minimized Docked Live Bar */}
      {workout && !isOpen && (
        <FloatingActiveWorkoutPill
          workout={workout}
          elapsedSeconds={elapsedSeconds}
          liveVolume={liveVolume}
          unitPref={unitPref}
          isRestTimerActive={isRestTimerActive}
          restRemaining={restRemaining}
          onOpen={openSheet}
          t={t}
        />
      )}

      {/* 2. Full-Screen Active Workout Workspace (independent scroll even over /coach) */}
      {workout && isOpen && (
        <div className="fixed inset-0 z-50 bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col overflow-hidden">
          {/* Top Bar (52px) */}
          <header className="shrink-0 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)] pt-safe">
            <div className="max-w-[780px] mx-auto h-[52px] px-3 sm:px-5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={closeSheet}
                className="min-h-[44px] px-2.5 -ml-1 rounded-[10px] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-well)] inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0"
              >
                <ChevronDown className="w-4 h-4" />
                <span className="hidden xs:inline">{t('activeWorkout.minimizeBtn')}</span>
              </button>

              <h1 className="text-[15px] font-bold tracking-tight text-[var(--text-primary)] truncate text-center flex-1 min-w-0">
                {workout.name}
              </h1>

              <div className="flex items-center gap-1 shrink-0 relative">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleFinishWorkout}
                  className="min-h-[44px] px-3 rounded-[10px] text-sm font-bold text-[var(--accent-primary)] hover:bg-[var(--accent-muted)] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {t('activeWorkout.finishBtn')}
                </button>

                <button
                  type="button"
                  onClick={() => setIsTopMenuOpen((prev) => !prev)}
                  className="w-11 h-11 rounded-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-well)] flex items-center justify-center relative transition-colors cursor-pointer"
                  aria-label={t('nav.more')}
                >
                  <MoreHorizontal className="w-4 h-4" />
                  {isWorkoutNoteUnread && (
                    <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-[var(--status-ok)]" />
                  )}
                </button>

                {isTopMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-20"
                      onClick={() => setIsTopMenuOpen(false)}
                    />
                    <div className="absolute right-0 top-12 z-30 w-56 p-1.5 rounded-[14px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shadow-xl space-y-0.5 text-xs">
                      <button
                        type="button"
                        onClick={handleToggleWorkoutNote}
                        className="w-full min-h-[40px] px-3 rounded-[10px] hover:bg-[var(--bg-well)] text-[var(--text-primary)] flex items-center justify-between gap-2 text-left font-medium cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2">
                          <MessageSquare className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                          <span>{t('activeWorkout.workoutNoteBtn')}</span>
                        </span>
                        {isWorkoutNoteUnread && (
                          <span className="w-2 h-2 rounded-full bg-[var(--status-ok)]" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setIsTopMenuOpen(false);
                          setReplacingInstanceId(null);
                          setIsPickerOpen(true);
                        }}
                        className="w-full min-h-[40px] px-3 rounded-[10px] hover:bg-[var(--bg-well)] text-[var(--text-primary)] flex items-center gap-2 text-left font-medium cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                        <span>{t('activeWorkout.addExercise')}</span>
                      </button>

                      <div className="my-1 border-t border-[var(--border-subtle)]" />

                      <button
                        type="button"
                        onClick={() => {
                          setIsTopMenuOpen(false);
                          setIsDiscardConfirmOpen(true);
                        }}
                        className="w-full min-h-[40px] px-3 rounded-[10px] hover:bg-[var(--status-err-bg)] text-[var(--status-err)] flex items-center gap-2 text-left font-semibold cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{t('activeWorkout.discardMenuItem')}</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Thin Live Telemetry Strip */}
            <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70">
              <div className="max-w-[780px] mx-auto px-3.5 sm:px-5 py-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-secondary)] tabular-nums">
                <span className="font-bold text-[var(--text-primary)] inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                  {formatDuration(elapsedSeconds)}
                </span>
                <span>·</span>
                <span>
                  {t('summary.sets')}{' '}
                  <strong className="text-[var(--text-primary)]">
                    {completedSetsCount}/{totalSetsCount}
                  </strong>
                </span>
                {(hasAnyStrengthExercise ||
                  (cardioTotals.distanceKm === 0 &&
                    cardioTotals.durationSeconds === 0)) && (
                  <>
                    <span>·</span>
                    <span>
                      {t('activeWorkout.volumeLabel')}{' '}
                      <strong className="text-[var(--text-primary)]">
                        {formatWeight(liveVolume, unitPref)}
                      </strong>
                    </span>
                  </>
                )}
                {(cardioTotals.distanceKm > 0 ||
                  cardioTotals.durationSeconds > 0) && (
                  <>
                    <span>·</span>
                    <span className="text-[var(--status-ok)] font-semibold">
                      {cardioTotals.distanceKm > 0
                        ? `${Number(cardioTotals.distanceKm.toFixed(2))} ${t('common.km')}`
                        : ''}
                      {cardioTotals.distanceKm > 0 &&
                      cardioTotals.durationSeconds > 0
                        ? ' / '
                        : ''}
                      {cardioTotals.durationSeconds > 0
                        ? `${Math.max(1, Math.round(cardioTotals.durationSeconds / 60))} ${t('common.min')}`
                        : ''}
                    </span>
                  </>
                )}
              </div>
            </div>
          </header>

          {/* Scrollable Exercise List */}
          <div
            className={`flex-1 overflow-y-auto overscroll-contain ${
              isRestTimerActive ? 'pb-28' : 'pb-12'
            }`}
          >
            <div className="max-w-[780px] mx-auto px-3.5 sm:px-5 py-4 space-y-3">
              {/* Optional Workout Session Note Drawer */}
              {isWorkoutNoteOpen && (
                <Card className="p-4 space-y-3">
                  {prevWorkoutNote?.note && (
                    <div className="p-3 rounded-[10px] bg-[var(--bg-well)] border border-[var(--border-subtle)] space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[var(--accent-primary)]">
                        <span>
                          {t('activeWorkout.noteFromPrev')}
                          {prevWorkoutNote.started_at
                            ? ` · ${formatDate(prevWorkoutNote.started_at)}`
                            : ''}
                        </span>
                        <span className="text-[var(--text-muted)]">
                          {t('activeWorkout.noteReadBadge')}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--text-primary)] leading-relaxed whitespace-pre-wrap">
                        {prevWorkoutNote.note}
                      </p>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[var(--text-secondary)] block">
                      {t('activeWorkout.noteLeaveForNext')}
                    </label>
                    <textarea
                      rows={2}
                      value={workout.workoutNotes || ''}
                      onChange={(e) => updateWorkoutNotes(e.target.value)}
                      placeholder={t('activeWorkout.workoutNotePlaceholder')}
                      className="w-full rounded-[10px] bg-[var(--bg-well)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] focus:outline-none px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] resize-none"
                    />
                  </div>
                </Card>
              )}

              {/* Empty Workout State */}
              {workout.exercises.length === 0 ? (
                <Card className="p-8 text-center space-y-4">
                  <div className="w-12 h-12 rounded-[14px] bg-[var(--bg-well)] border border-[var(--border-subtle)] text-[var(--accent-primary)] flex items-center justify-center mx-auto">
                    <Dumbbell className="w-6 h-6" />
                  </div>
                  <h2 className="text-base font-bold text-[var(--text-primary)]">
                    {t('activeWorkout.emptyWorkoutWarning')}
                  </h2>
                  <Button
                    variant="primary"
                    size="md"
                    onClick={() => {
                      setReplacingInstanceId(null);
                      setIsPickerOpen(true);
                    }}
                  >
                    <Plus className="w-4 h-4" />
                    {t('activeWorkout.addExercise')}
                  </Button>
                </Card>
              ) : (
                workout.exercises.map((exercise, exIndex) => {
                  const keyId = exercise.exerciseId?.toLowerCase().trim();
                  const keyName = exercise.exerciseName?.toLowerCase().trim();
                  const cleanKeyName = keyName
                    ? keyName.replace(/[^a-z0-9а-яё]/gi, '')
                    : null;
                  const baseKeyName = keyName
                    ? keyName
                        .replace(/\s*\([^)]*\)/g, '')
                        .replace(/[^a-z0-9а-яё]/gi, '')
                        .trim()
                    : null;

                  const prevList =
                    (keyId && previousExerciseMap.get(keyId)) ||
                    (keyName && previousExerciseMap.get(keyName)) ||
                    (cleanKeyName && previousExerciseMap.get(cleanKeyName)) ||
                    (baseKeyName && previousExerciseMap.get(baseKeyName));

                  const prevNote =
                    (keyId && previousNotesMap.get(keyId)) ||
                    (keyName && previousNotesMap.get(keyName)) ||
                    (cleanKeyName && previousNotesMap.get(cleanKeyName)) ||
                    (baseKeyName && previousNotesMap.get(baseKeyName)) ||
                    null;

                  const noteLookupKeys = [keyId, keyName, cleanKeyName, baseKeyName];
                  const hasUnreadNote = checkIsUnread(noteLookupKeys, prevNote?.note);
                  const isNoteExpanded = Boolean(expandedNoteIds[exercise.instanceId]);
                  const noteTextareaId = `exercise-note-${exercise.instanceId}`;

                  const exerciseHistory = extractExerciseHistory(
                    allWorkoutsHistory,
                    exercise.exerciseId,
                    exercise.exerciseName
                  );

                  const isExpanded =
                    workout.exercises.length === 1 ||
                    Boolean(expandedInstances[exercise.instanceId]);

                  const completedInEx = exercise.sets.filter((s) => s.completed).length;
                  const firstUnfinishedSet = exercise.sets.find((s) => !s.completed);
                  const activeSetId =
                    selectedSetByInstance[exercise.instanceId] &&
                    exercise.sets.some(
                      (s) => s.id === selectedSetByInstance[exercise.instanceId]
                    )
                      ? selectedSetByInstance[exercise.instanceId]
                      : (firstUnfinishedSet || exercise.sets[0])?.id;
                  const activeSet =
                    exercise.sets.find((s) => s.id === activeSetId) || exercise.sets[0];
                  const activeSetIdx = activeSet
                    ? Math.max(0, exercise.sets.findIndex((s) => s.id === activeSet.id))
                    : 0;

                  const prevForActiveSet =
                    prevList && prevList[activeSetIdx]
                      ? prevList[activeSetIdx]
                      : prevList && prevList.length > 0
                      ? prevList[prevList.length - 1]
                      : null;

                  const showPlatesTool = isBarbellOrSmith(exercise);
                  const mType = exercise.measurementType || 'weight_reps';
                  const isDurationOnly = mType === 'duration';

                  const isMotionOpen = Boolean(expandedMotionIds[exercise.instanceId]);

                  // Collapsed Exercise Row (1-tap jump to any exercise!)
                  if (!isExpanded) {
                    return (
                      <Card
                        key={exercise.instanceId || exIndex}
                        className="px-3.5 py-3 hover:border-[var(--border-strong)] transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedInstances((prev) => ({
                              ...prev,
                              [exercise.instanceId]: true,
                            }))
                          }
                          className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
                        >
                          <ExerciseThumbnail
                            exerciseName={exercise.exerciseName}
                            exerciseId={exercise.exerciseId}
                            size="sm"
                            className="shrink-0"
                          />

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`text-xs font-bold tabular-nums shrink-0 ${
                                  completedInEx === exercise.sets.length &&
                                  exercise.sets.length > 0
                                    ? 'text-[var(--status-ok)]'
                                    : 'text-[var(--text-muted)]'
                                }`}
                              >
                                {exIndex + 1}.
                              </span>
                              <span className="text-[15px] font-bold text-[var(--text-primary)] truncate">
                                {exercise.exerciseName}
                              </span>
                              {hasUnreadNote && (
                                <span className="w-2 h-2 rounded-full bg-[var(--status-ok)] shrink-0" />
                              )}
                            </div>
                            <div className="text-xs text-[var(--text-secondary)] mt-0.5 tabular-nums truncate">
                              {completedInEx}/{exercise.sets.length} {t('summary.setsShort')}
                              {prevForActiveSet
                                ? ` · ${t('activeWorkout.prevPrefix')} ${formatPreviousBadgeValue(
                                    prevForActiveSet,
                                    mType
                                  )}`
                                : ''}
                            </div>
                          </div>

                          <ChevronRight className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                        </button>
                      </Card>
                    );
                  }

                  return (
                    <Card
                      key={exercise.instanceId || exIndex}
                      className="p-4 sm:p-5 space-y-3.5 border-[var(--border-strong)]"
                    >
                      {/* Exercise Header with 1-Tap Thumbnail & Inline Motion Toggle */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <div className="relative shrink-0">
                            <ExerciseThumbnail
                              exerciseName={exercise.exerciseName}
                              exerciseId={exercise.exerciseId}
                              size="sm"
                              animate={isMotionOpen}
                              onClick={() =>
                                setExpandedMotionIds((prev) => ({
                                  ...prev,
                                  [exercise.instanceId]: !prev[exercise.instanceId],
                                }))
                              }
                            />
                            <span
                              onClick={() =>
                                setExpandedMotionIds((prev) => ({
                                  ...prev,
                                  [exercise.instanceId]: !prev[exercise.instanceId],
                                }))
                              }
                              title={t('activeWorkout.motionPreviewBtn')}
                              className={`-bottom-1 -right-1 absolute w-4 h-4 rounded-full border flex items-center justify-center cursor-pointer transition-colors ${
                                isMotionOpen
                                  ? 'bg-[var(--cta-bg)] border-[var(--cta-bg)] text-[var(--cta-fg)]'
                                  : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--accent-primary)]'
                              }`}
                            >
                              <ArrowLeftRight className="w-2.5 h-2.5" />
                            </span>
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  if (workout.exercises.length > 1) {
                                    setExpandedInstances((prev) => ({
                                      ...prev,
                                      [exercise.instanceId]: false,
                                    }));
                                  }
                                }}
                                className="text-xs font-bold tabular-nums text-[var(--accent-primary)] inline-flex items-center gap-1 cursor-pointer"
                              >
                                <span>
                                  {exIndex + 1} / {workout.exercises.length}
                                </span>
                                {workout.exercises.length > 1 && (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                aria-label={t('activeWorkout.motionPreviewBtn')}
                                onClick={() =>
                                  setExpandedMotionIds((prev) => ({
                                    ...prev,
                                    [exercise.instanceId]: !prev[exercise.instanceId],
                                  }))
                                }
                                className={`text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                                  isMotionOpen
                                    ? 'text-[var(--accent-primary)]'
                                    : 'text-[var(--text-secondary)] hover:text-[var(--accent-primary)]'
                                }`}
                              >
                                <span>· {t('activeWorkout.motionPreviewBtn')}</span>
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() => {
                                setInspectingExerciseId(exercise.exerciseId);
                                setInspectingExerciseName(exercise.exerciseName);
                              }}
                              className="mt-0.5 text-left text-[16px] sm:text-[17px] font-bold text-[var(--text-primary)] hover:text-[var(--accent-primary)] transition-colors leading-snug cursor-pointer line-clamp-2"
                            >
                              {exercise.exerciseName}
                            </button>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0 relative">
                          {showPlatesTool && (
                            <button
                              type="button"
                              onClick={() => {
                                const initialW =
                                  (activeSet?.weightKg && activeSet.weightKg > 0
                                    ? activeSet.weightKg
                                    : Number(
                                        prevForActiveSet?.weightKg ??
                                          prevForActiveSet?.weight_kg ??
                                          60
                                      )) || 60;
                                const displayW =
                                  unitPref === 'lb' ? kgToLb(initialW) : initialW;
                                setPlateModalState({
                                  instanceId: exercise.instanceId,
                                  exerciseName: exercise.exerciseName,
                                  targetWeightInput: String(Number(displayW.toFixed(1))),
                                });
                              }}
                              className="h-9 px-2.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-well)] hover:border-[var(--border-strong)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                              title={t('activeWorkout.platesBtn')}
                            >
                              <Disc className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                              <span className="hidden sm:inline">
                                {t('activeWorkout.platesBtn')}
                              </span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              handleToggleExerciseNote(
                                exercise.instanceId,
                                noteLookupKeys,
                                prevNote?.note
                              );
                              setTimeout(
                                () => document.getElementById(noteTextareaId)?.focus(),
                                50
                              );
                            }}
                            className={`relative w-9 h-9 rounded-[10px] border flex items-center justify-center cursor-pointer transition-colors ${
                              hasUnreadNote ||
                              isNoteExpanded ||
                              Boolean(exercise.notes?.trim() || prevNote?.note)
                                ? 'bg-[var(--accent-muted)] border-[var(--accent-primary)]/40 text-[var(--accent-primary)]'
                                : 'bg-[var(--bg-well)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                            title={t('activeWorkout.commentBtn')}
                            aria-label={t('activeWorkout.commentBtn')}
                          >
                            <MessageSquare className="w-4 h-4" />
                            {hasUnreadNote && (
                              <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[var(--status-ok)]" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setOpenActionMenuId((prev) =>
                                prev === exercise.instanceId ? null : exercise.instanceId
                              )
                            }
                            className="w-9 h-9 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-well)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center cursor-pointer transition-colors"
                            aria-label={t('nav.more')}
                          >
                            <MoreHorizontal className="w-4 h-4" />
                          </button>

                          {openActionMenuId === exercise.instanceId && (
                            <>
                              <div
                                className="fixed inset-0 z-20"
                                onClick={() => setOpenActionMenuId(null)}
                              />
                              <div className="absolute right-0 top-10 z-30 w-52 p-1.5 rounded-[14px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shadow-xl space-y-0.5 text-xs">
                                <button
                                  type="button"
                                  onClick={() => {
                                    addSet(exercise.instanceId, 'warmup');
                                    triggerProgramSync();
                                    setOpenActionMenuId(null);
                                  }}
                                  className="w-full min-h-[38px] px-2.5 rounded-[10px] hover:bg-[var(--bg-well)] text-[var(--text-primary)] flex items-center gap-2 text-left font-medium cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                                  <span>{t('activeWorkout.addWarmupSet')}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setInspectingExerciseId(exercise.exerciseId);
                                    setInspectingExerciseName(exercise.exerciseName);
                                    setOpenActionMenuId(null);
                                  }}
                                  className="w-full min-h-[38px] px-2.5 rounded-[10px] hover:bg-[var(--bg-well)] text-[var(--text-primary)] flex items-center gap-2 text-left font-medium cursor-pointer"
                                >
                                  <HelpCircle className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                                  <span>{t('exercises.viewTechnique')}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReplacingInstanceId(exercise.instanceId);
                                    setIsPickerOpen(true);
                                    setOpenActionMenuId(null);
                                  }}
                                  className="w-full min-h-[38px] px-2.5 rounded-[10px] hover:bg-[var(--bg-well)] text-[var(--text-primary)] flex items-center gap-2 text-left font-medium cursor-pointer"
                                >
                                  <RefreshCw className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                                  <span>{t('activeWorkout.replaceShort')}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    removeExercise(exercise.instanceId);
                                    triggerProgramSync();
                                    setOpenActionMenuId(null);
                                  }}
                                  className="w-full min-h-[38px] px-2.5 rounded-[10px] hover:bg-[var(--status-err-bg)] text-[var(--status-err)] flex items-center gap-2 text-left font-semibold cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>{t('activeWorkout.removeShort')}</span>
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Inline 2-Frame ("туда-сюда") Motion Preview right above sets! */}
                      {isMotionOpen && (
                        <ExerciseMotionPreview
                          compact
                          exerciseName={exercise.exerciseName}
                          exerciseId={exercise.exerciseId}
                          onOpenFullDetails={() => {
                            setInspectingExerciseId(exercise.exerciseId);
                            setInspectingExerciseName(exercise.exerciseName);
                          }}
                        />
                      )}

                      {/* Previous Session Reference + 1-Tap Fill + History Sheet Trigger */}
                      {(prevForActiveSet || exerciseHistory.length > 0) && (
                        <div className="min-h-7 flex flex-wrap items-center justify-between gap-2 pt-0.5">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                            {prevForActiveSet && (
                              <>
                                <span className="tabular-nums">
                                  {t('activeWorkout.prevPrefix')}{' '}
                                  <strong className="text-[var(--text-primary)]">
                                    {formatPreviousBadgeValue(prevForActiveSet, mType)}
                                  </strong>
                                </span>
                                {activeSet && !activeSet.completed && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const pw = Number(
                                        prevForActiveSet.weightKg ??
                                          prevForActiveSet.weight_kg ??
                                          0
                                      );
                                      const pr = Number(prevForActiveSet.reps ?? 0);
                                      const pdur = Number(
                                        prevForActiveSet.durationSeconds ??
                                          prevForActiveSet.duration_seconds ??
                                          0
                                      );
                                      const pdist = Number(
                                        prevForActiveSet.distanceKm ??
                                          prevForActiveSet.distance_km ??
                                          pw
                                      );

                                      if (mType === 'duration') {
                                        const sec = pdur || pr || 60;
                                        updateSet(exercise.instanceId, activeSet.id, {
                                          durationSeconds: sec,
                                          reps: sec,
                                          repsTouched: true,
                                        });
                                      } else if (mType === 'distance_duration') {
                                        updateSet(exercise.instanceId, activeSet.id, {
                                          distanceKm: pdist,
                                          weightKg: pdist,
                                          durationSeconds: pdur || pr * 60,
                                          reps: pdur > 0 ? Math.round(pdur / 60) : pr,
                                          weightTouched: true,
                                          repsTouched: true,
                                        });
                                      } else {
                                        updateSet(exercise.instanceId, activeSet.id, {
                                          weightKg: pw,
                                          reps: pr > 0 ? pr : activeSet.reps || 8,
                                          weightTouched: true,
                                          repsTouched: true,
                                        });
                                      }
                                    }}
                                    className="h-7 px-2.5 rounded-full bg-[var(--accent-muted)] hover:bg-[var(--accent-primary)]/20 text-[var(--accent-primary)] border border-[var(--accent-primary)]/30 text-[11px] font-bold tabular-nums transition-colors cursor-pointer"
                                  >
                                    {t('activeWorkout.takePrev', {
                                      value: formatPreviousBadgeValue(prevForActiveSet, mType),
                                    })}
                                  </button>
                                )}
                              </>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              setHistoryModalState({
                                isOpen: true,
                                exerciseName: exercise.exerciseName,
                                measurementType: mType,
                                exerciseId: exercise.exerciseId,
                                instanceId: exercise.instanceId,
                                setNumber: activeSet?.setNumber,
                                activeSetId: activeSet?.id,
                                history: exerciseHistory,
                              })
                            }
                            className="text-xs font-semibold text-[var(--accent-primary)] hover:underline cursor-pointer"
                          >
                            {t('nav.history')} ›
                          </button>
                        </div>
                      )}

                      {/* Unread / Expanded Exercise Note */}
                      {(hasUnreadNote ||
                        isNoteExpanded ||
                        Boolean(exercise.notes?.trim())) && (
                        <div className="p-3 rounded-[12px] bg-[var(--bg-well)] border border-[var(--border-subtle)] space-y-2.5">
                          {hasUnreadNote && !isNoteExpanded && prevNote && (
                            <div className="space-y-2">
                              <div className="text-xs font-semibold text-[var(--accent-primary)]">
                                {t('activeWorkout.noteUnreadCount')}
                              </div>
                              <p className="text-xs text-[var(--text-primary)] leading-relaxed whitespace-pre-wrap">
                                {prevNote.note}
                              </p>
                              <div className="flex items-center gap-2">
                                <Button
                                  variant="outline"
                                  size="xs"
                                  onClick={() => {
                                    const validKeys = noteLookupKeys.filter(
                                      (k): k is string => Boolean(k && k.trim())
                                    );
                                    markNoteAsRead(validKeys, prevNote.note);
                                  }}
                                >
                                  {t('activeWorkout.collapseNote')}
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="xs"
                                  onClick={() => {
                                    handleToggleExerciseNote(
                                      exercise.instanceId,
                                      noteLookupKeys,
                                      prevNote.note
                                    );
                                    setTimeout(
                                      () => document.getElementById(noteTextareaId)?.focus(),
                                      50
                                    );
                                  }}
                                >
                                  {t('activeWorkout.commentBtn')}
                                </Button>
                              </div>
                            </div>
                          )}

                          {!hasUnreadNote &&
                            !isNoteExpanded &&
                            Boolean(exercise.notes?.trim()) && (
                              <button
                                type="button"
                                onClick={() => {
                                  handleToggleExerciseNote(
                                    exercise.instanceId,
                                    noteLookupKeys,
                                    prevNote?.note
                                  );
                                  setTimeout(
                                    () => document.getElementById(noteTextareaId)?.focus(),
                                    50
                                  );
                                }}
                                className="w-full text-left flex items-center justify-between gap-2 text-xs text-[var(--text-primary)] cursor-pointer"
                              >
                                <span className="truncate">{exercise.notes}</span>
                                <span className="text-[var(--accent-primary)] text-[11px] font-semibold shrink-0">
                                  {t('common.edit')}
                                </span>
                              </button>
                            )}

                          {isNoteExpanded && (
                            <div className="space-y-2">
                              {prevNote?.note && (
                                <div className="space-y-1 pb-2 border-b border-[var(--border-subtle)]">
                                  <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--accent-primary)]">
                                    <span>{t('activeWorkout.noteFromPrev')}</span>
                                    <span className="text-[var(--text-muted)]">
                                      {t('activeWorkout.noteReadBadge')}
                                    </span>
                                  </div>
                                  <p className="text-xs text-[var(--text-primary)] whitespace-pre-wrap">
                                    {prevNote.note}
                                  </p>
                                </div>
                              )}
                              <textarea
                                id={noteTextareaId}
                                rows={2}
                                value={exercise.notes || ''}
                                onChange={(e) =>
                                  updateExerciseNotes(exercise.instanceId, e.target.value)
                                }
                                placeholder={t('activeWorkout.notePlaceholder')}
                                className="w-full rounded-[10px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] focus:outline-none px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] resize-none"
                              />
                              <div className="flex justify-end">
                                <Button
                                  variant="ghost"
                                  size="xs"
                                  onClick={() =>
                                    handleToggleExerciseNote(
                                      exercise.instanceId,
                                      noteLookupKeys,
                                      prevNote?.note
                                    )
                                  }
                                >
                                  {t('activeWorkout.collapseNote')}
                                </Button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Honest Measurement Table Header + Set Rows */}
                      <div>
                        <div
                          className={`grid items-center gap-2 text-[11px] font-semibold text-[var(--text-muted)] pb-1.5 border-b border-[var(--border-subtle)] ${
                            isDurationOnly
                              ? exercise.sets.length > 1
                                ? 'grid-cols-[36px_1fr_46px_32px]'
                                : 'grid-cols-[36px_1fr_46px]'
                              : exercise.sets.length > 1
                              ? 'grid-cols-[36px_1fr_1fr_46px_32px]'
                              : 'grid-cols-[36px_1fr_1fr_46px]'
                          }`}
                        >
                          <span className="text-center">№</span>
                          {!isDurationOnly && (
                            <span className="text-center truncate">
                              {mType === 'distance_duration'
                                ? t('activeWorkout.distanceKmCol')
                                : mType === 'bodyweight_reps'
                                ? t('activeWorkout.extraWeightCol', {
                                    unit:
                                      unitPref === 'lb' ? t('common.lb') : t('common.kg'),
                                  })
                                : t('activeWorkout.weightKgCol', {
                                    unit:
                                      unitPref === 'lb' ? t('common.lb') : t('common.kg'),
                                  })}
                            </span>
                          )}
                          <span className="text-center truncate">
                            {mType === 'duration'
                              ? t('activeWorkout.durationSecCol')
                              : mType === 'distance_duration'
                              ? t('activeWorkout.timeMinCol')
                              : t('activeWorkout.repsCol')}
                          </span>
                          <span className="text-center">✓</span>
                          {exercise.sets.length > 1 && <span />}
                        </div>

                        <div className="pt-1 divide-y divide-[var(--border-subtle)]/50">
                          {exercise.sets.map((set, sIdx) => {
                            const prevSet =
                              prevList && prevList[sIdx]
                                ? prevList[sIdx]
                                : prevList && prevList.length > 0
                                ? prevList[prevList.length - 1]
                                : null;

                            return (
                              <SetRow
                                key={set.id || sIdx}
                                set={set}
                                previousSet={prevSet}
                                measurementType={mType}
                                allExerciseHistory={exerciseHistory}
                                isSelected={activeSet?.id === set.id}
                                canDelete={exercise.sets.length > 1}
                                onSelectSet={() =>
                                  setSelectedSetByInstance((prev) => ({
                                    ...prev,
                                    [exercise.instanceId]: set.id,
                                  }))
                                }
                                onOpenHistoryMenu={(setNum) => {
                                  setHistoryModalState({
                                    isOpen: true,
                                    exerciseName: exercise.exerciseName,
                                    measurementType: mType,
                                    exerciseId: exercise.exerciseId,
                                    instanceId: exercise.instanceId,
                                    setNumber: setNum,
                                    activeSetId: set.id,
                                    history: exerciseHistory,
                                  });
                                }}
                                onUpdate={(updates) =>
                                  updateSet(exercise.instanceId, set.id, updates)
                                }
                                onDelete={() => {
                                  removeSet(exercise.instanceId, set.id);
                                  triggerProgramSync();
                                }}
                                onCompleteToggle={() => {
                                  const willBeCompleted = !set.completed;
                                  updateSet(exercise.instanceId, set.id, {
                                    completed: willBeCompleted,
                                  });
                                  if (willBeCompleted) {
                                    playSetCompleteSound();
                                    startRestTimer(defaultRestSecs);
                                  } else {
                                    playTaskUncheckSound();
                                  }
                                }}
                              />
                            );
                          })}
                        </div>
                      </div>

                      {/* Card Footer: + Add Set & Rest Timer */}
                      <div className="flex items-center gap-2 pt-1">
                        <Button
                          variant="outline"
                          size="sm"
                          className="flex-1"
                          onClick={() => {
                            addSet(exercise.instanceId, 'normal');
                            triggerProgramSync();
                          }}
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{t('activeWorkout.addNormalSet')}</span>
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="shrink-0"
                          onClick={() => startRestTimer(defaultRestSecs)}
                        >
                          <Clock className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                          <span>
                            {t('activeWorkout.restBtn', {
                              time: formatDuration(defaultRestSecs),
                            })}
                          </span>
                        </Button>
                      </div>
                    </Card>
                  );
                })
              )}

              {/* Bottom Add Exercise Button */}
              {workout.exercises.length > 0 && (
                <Button
                  variant="outline"
                  size="md"
                  className="w-full"
                  onClick={() => {
                    setReplacingInstanceId(null);
                    setIsPickerOpen(true);
                  }}
                >
                  <Plus className="w-4 h-4 text-[var(--accent-primary)]" />
                  <span>{t('activeWorkout.addExercise')}</span>
                </Button>
              )}
            </div>
          </div>

          {/* Fixed Bottom Docked Rest Timer (0px layout shift!) */}
          {isRestTimerActive && (
            <div className="shrink-0 bg-[var(--bg-elevated)] border-t border-[var(--border-subtle)] pb-safe shadow-2xl">
              <div className="h-[3px] w-full bg-[var(--bg-well)] overflow-hidden">
                <div
                  className="h-full bg-[var(--accent-primary)] transition-[width] duration-300 ease-linear"
                  style={{ width: `${restProgressValue}%` }}
                />
              </div>

              <div className="max-w-[780px] mx-auto min-h-[65px] px-3.5 sm:px-5 py-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Clock className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] leading-none">
                      {t('activeWorkout.restEyebrow')}
                    </div>
                    <div className="text-lg font-extrabold tabular-nums text-[var(--text-primary)] leading-tight mt-0.5">
                      {formatDuration(restRemaining)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => addRestSeconds(-15)}
                    className="h-10 px-2.5 rounded-[10px] bg-[var(--bg-well)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-semibold tabular-nums text-[var(--text-primary)] cursor-pointer"
                  >
                    {t('activeWorkout.minus15s')}
                  </button>
                  <button
                    type="button"
                    onClick={() => addRestSeconds(30)}
                    className="h-10 px-2.5 rounded-[10px] bg-[var(--bg-well)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-semibold tabular-nums text-[var(--text-primary)] cursor-pointer"
                  >
                    {t('activeWorkout.plus30s')}
                  </button>
                  <button
                    type="button"
                    onClick={stopRestTimer}
                    className="h-10 px-3 rounded-[10px] bg-[var(--cta-bg)] text-[var(--cta-fg)] text-xs font-bold cursor-pointer"
                  >
                    {t('activeWorkout.skipRest')}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Plate & Warmup Calculator Modal (strictly Barbell & Smith Machine) */}
      {plateModalState && (
        <Modal
          isOpen={true}
          onClose={() => setPlateModalState(null)}
          size="md"
          title={t('activeWorkout.plateModalTitle')}
          subtitle={plateModalState.exerciseName}
          footer={
            <Button
              variant="outline"
              size="md"
              className="w-full"
              onClick={() => setPlateModalState(null)}
            >
              {t('common.close')}
            </Button>
          }
        >
          {(() => {
            const rawVal = Number(plateModalState.targetWeightInput.replace(',', '.')) || 0;
            const targetKg = unitPref === 'lb' ? rawVal * LB_TO_KG : rawVal;
            const breakdown = calculatePlatesPerSide(targetKg, barWeightKg);
            const warmupRamp = buildWarmupRamp(targetKg, barWeightKg);

            return (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1.5">
                      {t('activeWorkout.weightKgCol', {
                        unit: unitPref === 'lb' ? t('common.lb') : t('common.kg'),
                      })}
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={plateModalState.targetWeightInput}
                      onChange={(e) =>
                        setPlateModalState((prev) =>
                          prev
                            ? {
                                ...prev,
                                targetWeightInput: e.target.value.replace(/[^0-9.,]/g, ''),
                              }
                            : null
                        )
                      }
                      className="w-full h-11 rounded-[10px] bg-[var(--bg-well)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] focus:outline-none px-3 text-base font-bold tabular-nums text-[var(--text-primary)]"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1.5">
                      {t('activeWorkout.barWeightLabel')}
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[20, 15, 10].map((bw) => {
                        const isSel = barWeightKg === bw;
                        return (
                          <button
                            key={bw}
                            type="button"
                            onClick={() => {
                              setBarWeightKg(bw);
                              try {
                                localStorage.setItem(BAR_WEIGHT_STORAGE_KEY, String(bw));
                              } catch {
                                // Ignore
                              }
                            }}
                            className={`h-11 rounded-[10px] border text-xs font-bold tabular-nums cursor-pointer transition-colors ${
                              isSel
                                ? 'bg-[var(--cta-bg)] text-[var(--cta-fg)] border-[var(--cta-bg)]'
                                : 'bg-[var(--bg-well)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                            }`}
                          >
                            {bw} {t('common.kg')}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Per-Side Plate Breakdown */}
                <div className="p-3.5 rounded-[12px] bg-[var(--bg-well)] border border-[var(--border-subtle)] space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[var(--text-secondary)]">
                      {t('activeWorkout.platesPerSide')}
                    </span>
                    <span className="font-bold tabular-nums text-[var(--text-primary)]">
                      {breakdown.perSideKg} {t('common.kg')}
                    </span>
                  </div>

                  {breakdown.plates.length === 0 ? (
                    <div className="text-xs text-[var(--text-muted)]">
                      {t('activeWorkout.emptyBarOnly', { weight: barWeightKg })}
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {breakdown.plates.map((plate, pIdx) => (
                        <span
                          key={`${plate}-${pIdx}`}
                          className="h-9 px-3 rounded-[9px] bg-[var(--bg-surface)] border border-[var(--border-strong)] text-sm font-bold tabular-nums text-[var(--text-primary)] inline-flex items-center justify-center"
                        >
                          {plate}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* 1-Tap Warmup Generator */}
                <div className="p-3.5 rounded-[12px] bg-[var(--bg-well)] border border-[var(--border-subtle)] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                      <Flame className="w-3.5 h-3.5 text-[var(--status-warn)]" />
                      {t('activeWorkout.warmupRampTitle')}
                    </span>
                    <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                      {warmupRamp
                        .map((w) => `${formatWeight(w.weightKg, unitPref)}×${w.reps}`)
                        .join(' → ')}
                    </span>
                  </div>

                  <Button
                    variant="primary"
                    size="sm"
                    className="w-full"
                    onClick={() => {
                      prependWarmupSets(plateModalState.instanceId, warmupRamp);
                      triggerProgramSync();
                      setPlateModalState(null);
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{t('activeWorkout.generateWarmupSets')}</span>
                  </Button>
                </div>
              </div>
            );
          })()}
        </Modal>
      )}

      {/* Unfinished Sets Confirmation Modal */}
      <Modal
        isOpen={isUnfinishedModalOpen}
        onClose={() => setIsUnfinishedModalOpen(false)}
        title={t('activeWorkout.unfinishedTitle')}
        size="sm"
        footer={
          <>
            <Button
              variant="outline"
              size="md"
              isLoading={isSubmitting}
              onClick={commitFinishWorkout}
            >
              {t('activeWorkout.saveCompletedOnly')}
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={() => setIsUnfinishedModalOpen(false)}
            >
              {t('activeWorkout.returnToWorkout')}
            </Button>
          </>
        }
      >
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
          {t('activeWorkout.unfinishedDesc')}
        </p>
      </Modal>

      {/* No Completed Sets Alert Modal */}
      <Modal
        isOpen={isEmptySetWarningOpen}
        onClose={() => setIsEmptySetWarningOpen(false)}
        title={t('activeWorkout.emptyCheckTitle')}
        size="sm"
        footer={
          <Button variant="primary" size="md" onClick={() => setIsEmptySetWarningOpen(false)}>
            OK
          </Button>
        }
      >
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
          {t('activeWorkout.atLeastOneCompletedSet')}
        </p>
      </Modal>

      {/* Discard Confirmation Modal */}
      <Modal
        isOpen={isDiscardConfirmOpen}
        onClose={() => setIsDiscardConfirmOpen(false)}
        title={t('activeWorkout.resetTitle')}
        size="sm"
        footer={
          <>
            <Button
              variant="outline"
              size="md"
              onClick={() => setIsDiscardConfirmOpen(false)}
            >
              {t('common.cancel')}
            </Button>
            <Button variant="danger" size="md" onClick={handleDiscard}>
              {t('activeWorkout.resetConfirmBtn')}
            </Button>
          </>
        }
      >
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
          {t('activeWorkout.resetDesc')}
        </p>
      </Modal>

      {/* Exercise Picker Modal */}
      <ExercisePickerModal
        isOpen={isPickerOpen}
        onClose={() => {
          setIsPickerOpen(false);
          setReplacingInstanceId(null);
        }}
        onSelectExercise={handleSelectExercise}
      />

      {/* Exercise Technique Guide Modal */}
      {inspectingExerciseName && (
        <ExerciseInfoModal
          isOpen={true}
          onClose={() => {
            setInspectingExerciseName(null);
            setInspectingExerciseId(undefined);
          }}
          exerciseName={inspectingExerciseName}
          exerciseId={inspectingExerciseId}
        />
      )}

      {/* Exercise Set History & Records Modal */}
      {historyModalState?.isOpen && (
        <ExerciseSetHistoryModal
          isOpen={true}
          onClose={() => setHistoryModalState(null)}
          exerciseName={historyModalState.exerciseName}
          measurementType={historyModalState.measurementType}
          initialSetNumber={historyModalState.setNumber}
          history={historyModalState.history}
          onApplyValues={(wKg, r, durSec, distKm) => {
            if (historyModalState.instanceId && historyModalState.activeSetId) {
              const mType = historyModalState.measurementType || 'weight_reps';
              if (mType === 'duration') {
                const sec = durSec || r || 60;
                updateSet(historyModalState.instanceId, historyModalState.activeSetId, {
                  durationSeconds: sec,
                  reps: sec,
                  repsTouched: true,
                });
              } else if (mType === 'distance_duration') {
                const d = distKm ?? wKg ?? 0;
                const sec = durSec || r * 60;
                updateSet(historyModalState.instanceId, historyModalState.activeSetId, {
                  distanceKm: d,
                  weightKg: d,
                  durationSeconds: sec,
                  reps: Math.max(1, Math.round(sec / 60)),
                  weightTouched: true,
                  repsTouched: true,
                });
              } else {
                updateSet(historyModalState.instanceId, historyModalState.activeSetId, {
                  weightKg: wKg,
                  reps: r,
                  weightTouched: true,
                  repsTouched: true,
                });
              }
            }
          }}
        />
      )}

      {/* Honest Workout Summary Modal */}
      <WorkoutSummaryModal
        summary={summary}
        onClose={() => setSummary(null)}
        onViewHistory={() => {
          setSummary(null);
          navigate('/history');
        }}
      />
    </>
  );
};
