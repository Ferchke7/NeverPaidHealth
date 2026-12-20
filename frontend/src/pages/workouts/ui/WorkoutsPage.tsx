import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronDown,
  Copy,
  Eye,
  FolderKanban,
  GripVertical,
  History,
  MoreHorizontal,
  Pencil,
  Play,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../../shared/api/client.ts';
import { useAuthStore } from '../../../entities/user/model/authStore.ts';
import { useActiveWorkoutStore } from '../../../entities/workout/model/activeWorkoutStore.ts';
import { workoutHistoryStorage } from '../../../entities/workout/api/workoutHistoryStorage.ts';
import { Button } from '../../../shared/ui/button.tsx';
import { Badge, Card } from '../../../shared/ui/card.tsx';
import { Input } from '../../../shared/ui/input.tsx';
import { Modal } from '../../../shared/ui/modal.tsx';
import { LoadingStateCard } from '../../../shared/ui/SystemState.tsx';
import { RoutineEditorModal } from '../../../features/routine-builder/ui/RoutineEditorModal.tsx';
import { RoutineDetailModal } from '../../../features/routine-preview/ui/RoutineDetailModal.tsx';
import { ProgramDetailModal } from '../../../features/program-preview/ui/ProgramDetailModal.tsx';
import { ExerciseInfoModal } from '../../../features/exercise-detail/ui/ExerciseInfoModal.tsx';
import { ExerciseThumbnail } from '../../../entities/exercise/ui/ExerciseThumbnail.tsx';
import { useStartWorkout } from '../../../features/start-workout/model/useStartWorkout.ts';
import { applyProgramOverride } from '../../../entities/program/model/programWorkoutSync.ts';
import { formatWeight } from '../../../shared/lib/units.ts';
import { toLocalDateKey } from '../../../shared/lib/dates.ts';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';
import { usePageSEO } from '../../../shared/lib/seo/usePageSEO.ts';
import {
  ActiveProgramResponse,
  InstalledProgramItem,
  Program,
  ProgramDay,
} from '../../../entities/program/model/types.ts';

interface RoutineExercise {
  exercise_id: string;
  exercise_name: string;
  measurement_type?: string;
  order_index: number;
  target_sets: number;
  target_reps_min?: number;
  target_reps_max?: number;
  primary_muscle_group?: string;
}

interface Routine {
  id: string;
  user_id?: string;
  name: string;
  notes?: string;
  sort_order?: number;
  exercises: RoutineExercise[];
  created_at: string;
}

interface WorkoutHistoryItem {
  id: string;
  name: string;
  started_at?: string;
  finished_at?: string;
  created_at?: string;
}

interface WorkoutsPageProps {
  onNavigateToPrograms?: () => void;
}

function formatRepsPrescription(min?: number, max?: number): string {
  const safeMin = min && min > 0 ? min : 8;
  const safeMax = max && max > 0 ? max : safeMin;
  return safeMax !== safeMin ? `${safeMin}–${safeMax}` : `${safeMin}`;
}

export const WorkoutsPage: React.FC<WorkoutsPageProps> = ({ onNavigateToPrograms }) => {
  usePageSEO({ pageKey: 'workouts', canonicalPath: '/workouts' });
  const { t, language } = useTranslation();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const unitPref = useAuthStore((s) => s.unitPreference);
  const queryClient = useQueryClient();

  const activeWorkout = useActiveWorkoutStore((s) => s.workout);
  const openActiveSheet = useActiveWorkoutStore((s) => s.openSheet);
  const liveVolume = useActiveWorkoutStore((s) => s.calculateLiveVolume());

  const [searchQuery, setSearchQuery] = useState('');
  const [isCreateRoutineOpen, setIsCreateRoutineOpen] = useState(false);
  const [editingRoutine, setEditingRoutine] = useState<Routine | null>(null);
  const [selectedRoutinePreview, setSelectedRoutinePreview] = useState<Routine | null>(null);
  const [selectedProgramPreview, setSelectedProgramPreview] = useState<Program | null>(null);
  const [inspectingExercise, setInspectingExercise] = useState<{
    id?: string;
    name: string;
  } | null>(null);
  const [selectedProgramDayIndex, setSelectedProgramDayIndex] = useState(0);
  const [isSplitExpanded, setIsSplitExpanded] = useState(false);
  const [openMenuRoutineId, setOpenMenuRoutineId] = useState<string | null>(null);
  const [routinePendingDelete, setRoutinePendingDelete] = useState<Routine | null>(null);
  const [cloningRoutineId, setCloningRoutineId] = useState<string | null>(null);
  const [deletingRoutineId, setDeletingRoutineId] = useState<string | null>(null);

  const routineOrderKey = user?.id
    ? `np_my_routines_custom_order_${user.id}`
    : 'np_my_routines_custom_order';

  const readStoredOrder = (storageKey: string): string[] => {
    try {
      const stored = localStorage.getItem(storageKey);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  };

  const [customRoutineOrder, setCustomRoutineOrder] = useState<string[]>(() =>
    readStoredOrder(routineOrderKey)
  );
  const [isReorderMode, setIsReorderMode] = useState(false);
  const [draggedRoutineId, setDraggedRoutineId] = useState<string | null>(null);
  const [dragOverRoutineId, setDragOverRoutineId] = useState<string | null>(null);
  const syncedInitialOrderRef = useRef(false);

  useEffect(() => {
    setCustomRoutineOrder(readStoredOrder(routineOrderKey));
    syncedInitialOrderRef.current = false;
  }, [routineOrderKey]);

  // Flush any offline finished workouts when online
  useEffect(() => {
    const flush = async () => {
      const synced = await workoutHistoryStorage.flushPendingQueue((url, body) =>
        apiClient(url, {
          method: 'POST',
          body: JSON.stringify(body),
        })
      );
      if (synced > 0) {
        void queryClient.invalidateQueries({ queryKey: ['workouts'] });
        void queryClient.invalidateQueries({ queryKey: ['history'] });
      }
    };
    void flush();
    window.addEventListener('online', flush);
    return () => window.removeEventListener('online', flush);
  }, [queryClient]);

  const startWorkout = useStartWorkout();

  const handleStartQuickEmptyWorkout = async () => {
    const locale = language === 'ru' ? 'ru-RU' : language === 'uz' ? 'uz-UZ' : 'en-US';
    const today = new Date().toLocaleDateString(locale, { day: 'numeric', month: 'short' });
    await startWorkout({
      name: `${t('workouts.quickWorkoutName')} (${today})`,
      exercises: [],
    });
  };

  const { data: activeProgramData } = useQuery<ActiveProgramResponse>({
    queryKey: ['programs', 'active'],
    queryFn: () => apiClient<ActiveProgramResponse>('/programs/user/active'),
  });

  const { data: rawInstalledPrograms } = useQuery<InstalledProgramItem[]>({
    queryKey: ['programs', 'installed'],
    queryFn: () => apiClient<InstalledProgramItem[]>('/programs/user/installed'),
  });
  const installedPrograms = Array.isArray(rawInstalledPrograms) ? rawInstalledPrograms : [];

  const { data: rawRoutines, isLoading: isRoutinesLoading } = useQuery<Routine[]>({
    queryKey: ['routines'],
    queryFn: () => apiClient<Routine[]>('/routines'),
  });
  const routines = Array.isArray(rawRoutines) ? rawRoutines : [];

  const { data: rawWorkouts } = useQuery<WorkoutHistoryItem[] | { items?: WorkoutHistoryItem[] }>({
    queryKey: ['workouts'],
    queryFn: () =>
      apiClient<WorkoutHistoryItem[] | { items?: WorkoutHistoryItem[] }>('/workouts?limit=40'),
  });
  const workouts = Array.isArray(rawWorkouts)
    ? rawWorkouts
    : Array.isArray(rawWorkouts?.items)
    ? rawWorkouts.items
    : [];

  const activeProgram = useMemo(
    () => applyProgramOverride(activeProgramData?.program),
    [activeProgramData?.program]
  );
  const activeProgramDays = activeProgram?.days || [];

  // Initialize selectedProgramDayIndex from activeProgramData.user_program.current_day_index!
  useEffect(() => {
    const serverIdx = activeProgramData?.user_program?.current_day_index;
    if (typeof serverIdx === 'number' && activeProgramDays.length > 0) {
      const clamped = Math.max(0, Math.min(activeProgramDays.length - 1, serverIdx));
      setSelectedProgramDayIndex(clamped);
    } else {
      setSelectedProgramDayIndex(0);
    }
  }, [activeProgramData?.user_program?.id, activeProgramData?.user_program?.current_day_index, activeProgramDays.length]);

  const currentProgramDay =
    activeProgramDays[selectedProgramDayIndex] || activeProgramDays[0] || null;

  const selectProgramDayMutation = useMutation({
    mutationFn: async (dayIndex: number) => {
      try {
        return await apiClient('/programs/active/day', {
          method: 'PUT',
          body: JSON.stringify({ day_index: dayIndex }),
        });
      } catch {
        return apiClient('/programs/user/active/day', {
          method: 'PUT',
          body: JSON.stringify({ day_index: dayIndex }),
        });
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['programs', 'active'] });
    },
  });

  const setActiveProgramMutation = useMutation({
    mutationFn: async (userProgramId: string) => {
      return apiClient('/programs/user/active', {
        method: 'POST',
        body: JSON.stringify({ user_program_id: userProgramId }),
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['programs', 'active'] });
      void queryClient.invalidateQueries({ queryKey: ['programs', 'installed'] });
    },
  });

  const deleteRoutineMutation = useMutation({
    mutationFn: async (id: string) => {
      setDeletingRoutineId(id);
      return apiClient(`/routines/${id}`, { method: 'DELETE' });
    },
    onSuccess: () => {
      setRoutinePendingDelete(null);
      void queryClient.invalidateQueries({ queryKey: ['routines'] });
    },
    onSettled: () => {
      setDeletingRoutineId(null);
    },
  });

  const cloneRoutineMutation = useMutation({
    mutationFn: async (routine: Routine) => {
      setCloningRoutineId(routine.id);
      return apiClient('/routines', {
        method: 'POST',
        body: JSON.stringify({
          name: `${routine.name} ${t('routines.copySuffix')}`,
          notes: routine.notes,
          exercises: routine.exercises.map((e, idx) => ({
            exercise_id: e.exercise_id,
            exercise_name: e.exercise_name,
            order_index: idx,
            target_sets: e.target_sets || 3,
            target_reps_min: e.target_reps_min || 8,
            target_reps_max: e.target_reps_max || 12,
          })),
        }),
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['routines'] });
    },
    onSettled: () => {
      setCloningRoutineId(null);
    },
  });

  const reorderRoutinesMutation = useMutation({
    mutationFn: async (orderedIds: string[]) => {
      return apiClient<Routine[]>('/routines/reorder', {
        method: 'PUT',
        body: JSON.stringify({ routine_ids: orderedIds }),
      });
    },
    onSuccess: (serverList) => {
      if (Array.isArray(serverList)) {
        queryClient.setQueryData(['routines'], serverList);
      } else {
        void queryClient.invalidateQueries({ queryKey: ['routines'] });
      }
    },
  });

  const isSystemRoutine = (r: Routine) =>
    !r.user_id || r.user_id === '00000000-0000-0000-0000-000000000000';

  useEffect(() => {
    const userOnly = routines.filter((r) => !isSystemRoutine(r));
    if (userOnly.length === 0) return;

    const hasServerOrder = userOnly.some((r) => (r.sort_order ?? 0) > 0);
    if (hasServerOrder) {
      const serverOrderedIds = [...userOnly]
        .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
        .map((r) => r.id);
      setCustomRoutineOrder(serverOrderedIds);
      localStorage.setItem(routineOrderKey, JSON.stringify(serverOrderedIds));
      syncedInitialOrderRef.current = true;
    } else if (!syncedInitialOrderRef.current && userOnly.length > 1) {
      syncedInitialOrderRef.current = true;
      const stored = readStoredOrder(routineOrderKey);
      if (stored.length > 0 && userOnly.some((r) => stored.includes(r.id))) {
        const merged = [
          ...stored.filter((id) => userOnly.some((r) => r.id === id)),
          ...userOnly.filter((r) => !stored.includes(r.id)).map((r) => r.id),
        ];
        reorderRoutinesMutation.mutate(merged);
      }
    }
  }, [routines, routineOrderKey]);

  const userRoutines = useMemo(() => {
    const userOnly = routines.filter((r) => !isSystemRoutine(r));
    const hasServerOrder = userOnly.some((r) => (r.sort_order ?? 0) > 0);
    return [...userOnly].sort((a, b) => {
      const idxA = customRoutineOrder.indexOf(a.id);
      const idxB = customRoutineOrder.indexOf(b.id);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      if (hasServerOrder && (a.sort_order ?? 0) !== (b.sort_order ?? 0)) {
        return (a.sort_order ?? 0) - (b.sort_order ?? 0);
      }
      return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
    });
  }, [routines, customRoutineOrder]);

  const systemRoutines = useMemo(
    () => routines.filter((r) => isSystemRoutine(r)),
    [routines]
  );

  // If user has custom routines, display them; otherwise show starter system routines cleanly
  const baseRoutinesList = userRoutines.length > 0 ? userRoutines : systemRoutines;

  const filteredRoutines = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return baseRoutinesList;
    return baseRoutinesList.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        (r.notes && r.notes.toLowerCase().includes(q)) ||
        r.exercises.some((e) => e.exercise_name.toLowerCase().includes(q))
    );
  }, [baseRoutinesList, searchQuery]);

  const applyNewRoutineOrder = (updatedIds: string[]) => {
    setCustomRoutineOrder(updatedIds);
    localStorage.setItem(routineOrderKey, JSON.stringify(updatedIds));
    queryClient.setQueryData<Routine[] | undefined>(['routines'], (old) => {
      if (!Array.isArray(old)) return old;
      const rank = new Map(updatedIds.map((id, idx) => [id, idx]));
      return old.map((r) => (rank.has(r.id) ? { ...r, sort_order: rank.get(r.id) } : r));
    });
    reorderRoutinesMutation.mutate(updatedIds);
  };

  const handleMoveRoutine = (routineId: string, direction: 'up' | 'down') => {
    const sortedUserIds = userRoutines.map((r) => r.id);
    const index = sortedUserIds.indexOf(routineId);
    if (index === -1) return;

    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= sortedUserIds.length) return;

    const updated = [...sortedUserIds];
    const temp = updated[index];
    updated[index] = updated[targetIndex];
    updated[targetIndex] = temp;
    applyNewRoutineOrder(updated);
  };

  const handleDropRoutineOn = (sourceId: string, targetId: string) => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    const sortedUserIds = userRoutines.map((r) => r.id);
    const fromIdx = sortedUserIds.indexOf(sourceId);
    const toIdx = sortedUserIds.indexOf(targetId);
    if (fromIdx === -1 || toIdx === -1) return;

    const updated = [...sortedUserIds];
    const [moved] = updated.splice(fromIdx, 1);
    updated.splice(toIdx, 0, moved);
    applyNewRoutineOrder(updated);
  };

  const handleStartRoutine = async (routine: Routine) => {
    const preferred = isSystemRoutine(routine)
      ? userRoutines.find(
          (u) => u.name.toLowerCase().trim() === routine.name.toLowerCase().trim()
        ) || routine
      : routine;
    await startWorkout({
      name: preferred.name,
      routineId: isSystemRoutine(preferred) ? undefined : preferred.id,
      exercises: preferred.exercises,
    });
  };

  const handleStartProgramDay = async (program: Program, day: ProgramDay) => {
    await startWorkout({
      name: `${program.name} — ${day.name}`,
      programId: program.id,
      programDayNumber: day.day_number || selectedProgramDayIndex + 1,
      exercises: day.exercises,
    });
  };

  // Accurate local-timezone streak (only displayed if > 0)
  const activeStreakDays = useMemo(() => {
    if (workouts.length === 0) return 0;
    const dayKeys = new Set<string>();
    for (const w of workouts) {
      const rawDate = w.finished_at || w.started_at || w.created_at;
      if (!rawDate) continue;
      const d = new Date(rawDate);
      if (!Number.isNaN(d.getTime())) {
        dayKeys.add(toLocalDateKey(d));
      }
    }
    let streak = 0;
    const today = new Date();
    for (let i = 0; i < 90; i++) {
      const cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
      const key = toLocalDateKey(cursor);
      if (dayKeys.has(key)) {
        streak += 1;
      } else if (i === 0) {
        continue;
      } else {
        break;
      }
    }
    return streak;
  }, [workouts]);

  const goToPrograms = () => {
    if (onNavigateToPrograms) {
      onNavigateToPrograms();
    } else {
      navigate('/programs');
    }
  };

  const featuredRoutine = userRoutines[0] || null;

  return (
    <div className="space-y-4">
      {/* Compact Page Header */}
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-baseline gap-2.5 min-w-0">
          <h1 className="text-[22px] sm:text-2xl font-extrabold tracking-tight text-[var(--text-primary)] truncate">
            {t('workouts.title')}
          </h1>
          {activeStreakDays > 0 && (
            <span className="text-xs font-semibold tabular-nums text-[var(--text-secondary)] shrink-0">
              · {activeStreakDays} {t('workouts.streakDays')}
            </span>
          )}
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => navigate('/history')}
          title={t('nav.history')}
          aria-label={t('nav.history')}
        >
          <History className="w-4 h-4" />
          <span className="hidden sm:inline">{t('nav.history')}</span>
        </Button>
      </header>

      {/* ONE State-Driven Primary Card Above the Fold */}
      {activeWorkout ? (
        /* State 1: Active Workout In Progress */
        <Card className="p-4 sm:p-5 space-y-4 border-[var(--accent-primary)]/45">
          <div className="flex items-center justify-between gap-2">
            <Badge variant="success" size="sm">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--status-ok)] animate-pulse" />
              <span>{t('workouts.activeSessionBanner')}</span>
            </Badge>
            <span className="text-xs font-semibold tabular-nums text-[var(--text-secondary)]">
              {formatWeight(liveVolume, unitPref)}
            </span>
          </div>

          <div>
            <h2 className="text-lg font-extrabold tracking-tight text-[var(--text-primary)]">
              {activeWorkout.name}
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5 tabular-nums">
              {activeWorkout.exercises.reduce(
                (s, e) => s + e.sets.filter((st) => st.completed).length,
                0
              )}{' '}
              / {activeWorkout.exercises.reduce((s, e) => s + e.sets.length, 0)}{' '}
              {t('summary.setsShort')} ·{' '}
              {t('workouts.exercisesCountShort', {
                count: activeWorkout.exercises.length,
              })}
            </p>
          </div>

          <Button
            variant="primary"
            size="lg"
            className="w-full"
            onClick={openActiveSheet}
          >
            <Play className="w-4 h-4 fill-current" />
            <span>{t('workouts.resumeWorkout')}</span>
          </Button>
        </Card>
      ) : activeProgram && currentProgramDay ? (
        /* State 2: Active Program Today's Session */
        <Card className="p-4 sm:p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setSelectedProgramPreview(activeProgram)}
              className="text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--accent-primary)] truncate text-left cursor-pointer"
            >
              {activeProgram.name} ·{' '}
              <span className="tabular-nums">
                {t('workouts.dayOf', {
                  day: selectedProgramDayIndex + 1,
                  total: activeProgramDays.length,
                })}
              </span>
            </button>

            {activeProgramDays.length > 1 && (
              <button
                type="button"
                onClick={() => setIsSplitExpanded((prev) => !prev)}
                className="min-h-[34px] px-2.5 rounded-[8px] text-xs font-semibold text-[var(--accent-primary)] hover:bg-[var(--accent-muted)] inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
              >
                <span>{isSplitExpanded ? t('workouts.hideDays') : t('workouts.changeDay')}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${
                    isSplitExpanded ? 'rotate-180' : ''
                  }`}
                />
              </button>
            )}
          </div>

          {/* Day Switcher Popover/Accordion */}
          {isSplitExpanded && activeProgramDays.length > 1 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-2 rounded-[12px] bg-[var(--bg-well)] border border-[var(--border-subtle)]">
              {activeProgramDays.map((day, idx) => {
                const isSelected = idx === selectedProgramDayIndex;
                return (
                  <button
                    key={day.day_number || idx}
                    type="button"
                    onClick={() => {
                      setSelectedProgramDayIndex(idx);
                      setIsSplitExpanded(false);
                      selectProgramDayMutation.mutate(idx);
                    }}
                    className={`min-h-[42px] px-3 py-2 rounded-[10px] border text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--bg-surface)] border-[var(--accent-primary)] text-[var(--text-primary)]'
                        : 'bg-transparent border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]/60'
                    }`}
                  >
                    <div className="text-xs font-bold truncate">
                      {idx + 1}. {day.name}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
                      {t('workouts.exercisesCountShort', {
                        count: day.exercises?.length || 0,
                      })}
                    </div>
                  </button>
                );
              })}

              {installedPrograms.length > 1 && (
                <div className="sm:col-span-2 pt-1.5 mt-1 border-t border-[var(--border-subtle)] flex flex-wrap items-center gap-1.5">
                  {installedPrograms.map((item) => {
                    if (!item.program) return null;
                    const isAct = item.program.id === activeProgram.id;
                    return (
                      <button
                        key={item.user_program.id}
                        type="button"
                        disabled={setActiveProgramMutation.isPending || isAct}
                        onClick={() => setActiveProgramMutation.mutate(item.user_program.id)}
                        className={`h-8 px-2.5 rounded-[8px] border text-[11px] font-semibold cursor-pointer transition-colors ${
                          isAct
                            ? 'bg-[var(--cta-bg)] border-[var(--cta-bg)] text-[var(--cta-fg)]'
                            : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {item.program.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div>
            <h2 className="text-[19px] font-extrabold tracking-tight text-[var(--text-primary)] leading-snug">
              {currentProgramDay.name}
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5 tabular-nums">
              {(() => {
                const totalSets = (currentProgramDay.exercises || []).reduce(
                  (acc, ex) =>
                    acc +
                    (ex.target_sets ||
                      (typeof (ex as { sets?: number }).sets === 'number'
                        ? (ex as { sets?: number }).sets!
                        : 3)),
                  0
                );
                return t('workouts.workingSetsCount', {
                  count: totalSets,
                  sets: totalSets,
                  mins: Math.max(20, (currentProgramDay.exercises?.length || 0) * 9),
                });
              })()}
            </p>
          </div>

          {/* First 3-4 Exercises Preview with Clickable Thumbnails & Honest Ranges */}
          {currentProgramDay.exercises && currentProgramDay.exercises.length > 0 && (
            <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
              {currentProgramDay.exercises.slice(0, 4).map((ex, idx) => (
                <button
                  key={`${ex.exercise_id}-${idx}`}
                  type="button"
                  onClick={() =>
                    setInspectingExercise({
                      id: ex.exercise_id,
                      name: ex.exercise_name,
                    })
                  }
                  className="w-full py-2 flex items-center justify-between gap-3 text-[13px] text-left group cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ExerciseThumbnail
                      exerciseName={ex.exercise_name}
                      exerciseId={ex.exercise_id}
                      size="xs"
                    />
                    <span className="text-[var(--text-primary)] group-hover:text-[var(--accent-primary)] transition-colors font-medium truncate">
                      {ex.exercise_name}
                    </span>
                  </div>
                  <span className="text-[var(--text-secondary)] font-semibold tabular-nums shrink-0">
                    {ex.target_sets || 3} ×{' '}
                    {formatRepsPrescription(ex.target_reps_min, ex.target_reps_max)}
                  </span>
                </button>
              ))}
              {currentProgramDay.exercises.length > 4 && (
                <button
                  type="button"
                  onClick={() => setSelectedProgramPreview(activeProgram)}
                  className="w-full py-1.5 text-left text-xs font-semibold text-[var(--accent-primary)] hover:underline tabular-nums cursor-pointer"
                >
                  + {currentProgramDay.exercises.length - 4}{' '}
                  {t('programs.exercises')}
                </button>
              )}
            </div>
          )}

          <Button
            variant="primary"
            size="lg"
            className="w-full"
            onClick={() => handleStartProgramDay(activeProgram, currentProgramDay)}
          >
            <Play className="w-4 h-4 fill-current" />
            <span>{t('programs.startWorkout')}</span>
          </Button>
        </Card>
      ) : featuredRoutine ? (
        /* State 3: Featured Custom Routine */
        <Card className="p-4 sm:p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">
              {t('workouts.myRoutines')}
            </span>
            <span className="text-xs text-[var(--text-muted)] tabular-nums">
              {t('workouts.approxMinutes', {
                mins: Math.max(15, featuredRoutine.exercises.length * 8),
              })}
            </span>
          </div>

          <div>
            <h2 className="text-[19px] font-extrabold tracking-tight text-[var(--text-primary)]">
              {featuredRoutine.name}
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5 tabular-nums">
              {t('routines.exercisesCount', { count: featuredRoutine.exercises.length })}
            </p>
          </div>

          {featuredRoutine.exercises.length > 0 && (
            <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
              {featuredRoutine.exercises.slice(0, 3).map((ex, idx) => (
                <button
                  key={`${ex.exercise_id}-${idx}`}
                  type="button"
                  onClick={() =>
                    setInspectingExercise({
                      id: ex.exercise_id,
                      name: ex.exercise_name,
                    })
                  }
                  className="w-full py-2 flex items-center justify-between gap-3 text-[13px] text-left group cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ExerciseThumbnail
                      exerciseName={ex.exercise_name}
                      exerciseId={ex.exercise_id}
                      size="xs"
                    />
                    <span className="text-[var(--text-primary)] group-hover:text-[var(--accent-primary)] transition-colors font-medium truncate">
                      {ex.exercise_name}
                    </span>
                  </div>
                  <span className="text-[var(--text-secondary)] font-semibold tabular-nums shrink-0">
                    {ex.target_sets || 3} ×{' '}
                    {formatRepsPrescription(ex.target_reps_min, ex.target_reps_max)}
                  </span>
                </button>
              ))}
            </div>
          )}

          <Button
            variant="primary"
            size="lg"
            className="w-full"
            onClick={() => handleStartRoutine(featuredRoutine)}
          >
            <Play className="w-4 h-4 fill-current" />
            <span>{t('workouts.startFromRoutine')}</span>
          </Button>
        </Card>
      ) : (
        /* State 4: Calm Welcome Card for New / Empty Profile (zero fake streaks or 0 kg counters!) */
        <Card className="p-5 space-y-4">
          <div className="space-y-1.5">
            <h2 className="text-[19px] font-extrabold tracking-tight text-[var(--text-primary)]">
              {t('workouts.welcomeTitle')}
            </h2>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              {t('workouts.welcomeSubtitle')}
            </p>
          </div>

          <div className="space-y-2">
            <Button variant="primary" size="lg" className="w-full" onClick={goToPrograms}>
              <FolderKanban className="w-4 h-4" />
              <span>{t('workouts.chooseProgramBtn')}</span>
            </Button>
            <Button
              variant="outline"
              size="md"
              className="w-full"
              onClick={handleStartQuickEmptyWorkout}
            >
              <Plus className="w-4 h-4" />
              <span>{t('workouts.startEmptyWorkout')}</span>
            </Button>
          </div>
        </Card>
      )}

      {/* Compact 2-Button Secondary Action Row */}
      {(activeWorkout || activeProgram || featuredRoutine) && (
        <div className="grid grid-cols-2 gap-2.5">
          <Button variant="outline" size="md" onClick={handleStartQuickEmptyWorkout}>
            <Plus className="w-4 h-4" />
            <span>{t('workouts.withoutTemplate')}</span>
          </Button>
          <Button variant="outline" size="md" onClick={goToPrograms}>
            <FolderKanban className="w-4 h-4" />
            <span>{t('nav.programs')}</span>
          </Button>
        </div>
      )}

      {/* My Routines Clean Divider List */}
      <section className="space-y-2.5 pt-1">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-[var(--text-secondary)]">
            {userRoutines.length > 0 ? t('workouts.myRoutines') : t('routines.systemLibrary')}
          </h2>

          <div className="flex items-center gap-1.5">
            {isReorderMode && (
              <Button
                variant="primary"
                size="xs"
                onClick={() => setIsReorderMode(false)}
              >
                <Check className="w-3.5 h-3.5" />
                <span>{t('workouts.reorderDone')}</span>
              </Button>
            )}
            <Button
              variant="ghost"
              size="xs"
              onClick={() => {
                setEditingRoutine(null);
                setIsCreateRoutineOpen(true);
              }}
            >
              <Plus className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
              <span>{t('workouts.createRoutineShort')}</span>
            </Button>
          </div>
        </div>

        {(baseRoutinesList.length > 3 || Boolean(searchQuery)) && (
          <Input
            placeholder={t('workouts.searchTemplatesInput')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            startContent={<Search className="w-4 h-4 text-[var(--text-muted)]" />}
            size="sm"
          />
        )}

        {isRoutinesLoading ? (
          <LoadingStateCard title={t('common.loading')} />
        ) : filteredRoutines.length === 0 ? (
          <Card className="p-5 text-center space-y-3">
            <p className="text-sm text-[var(--text-secondary)]">
              {searchQuery ? t('workouts.searchNoResults') : t('workouts.noRoutinesHint')}
            </p>
            {!searchQuery && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setEditingRoutine(null);
                  setIsCreateRoutineOpen(true);
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('workouts.newRoutineFigma')}</span>
              </Button>
            )}
          </Card>
        ) : (
          <Card className="divide-y divide-[var(--border-subtle)] overflow-visible">
            {filteredRoutines.map((routine) => {
              const estMinutes = Math.max(15, routine.exercises.length * 8);
              const orderIndex = userRoutines.findIndex((r) => r.id === routine.id);
              const totalUserRoutines = userRoutines.length;
              // CRITICAL: HTML5 drag strictly disabled unless isReorderMode is explicitly active!
              const canDrag =
                isReorderMode &&
                !isSystemRoutine(routine) &&
                !searchQuery.trim() &&
                totalUserRoutines > 1;
              const isDragTarget =
                canDrag &&
                dragOverRoutineId === routine.id &&
                draggedRoutineId !== routine.id;
              const isCloningThis = cloningRoutineId === routine.id;

              return (
                <div
                  key={routine.id}
                  draggable={canDrag}
                  onDragStart={(e) => {
                    if (!canDrag) return;
                    setDraggedRoutineId(routine.id);
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', routine.id);
                  }}
                  onDragOver={(e) => {
                    if (!canDrag || !draggedRoutineId || draggedRoutineId === routine.id)
                      return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (dragOverRoutineId !== routine.id) {
                      setDragOverRoutineId(routine.id);
                    }
                  }}
                  onDragLeave={() => {
                    if (dragOverRoutineId === routine.id) {
                      setDragOverRoutineId(null);
                    }
                  }}
                  onDrop={(e) => {
                    if (!canDrag) return;
                    e.preventDefault();
                    const src = draggedRoutineId || e.dataTransfer.getData('text/plain');
                    setDraggedRoutineId(null);
                    setDragOverRoutineId(null);
                    if (src && src !== routine.id) {
                      handleDropRoutineOn(src, routine.id);
                    }
                  }}
                  onDragEnd={() => {
                    setDraggedRoutineId(null);
                    setDragOverRoutineId(null);
                  }}
                  className={`px-4 py-3 flex items-center justify-between gap-2.5 transition-colors ${
                    isDragTarget ? 'bg-[var(--accent-muted)]' : ''
                  } ${draggedRoutineId === routine.id ? 'opacity-50' : ''}`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedRoutinePreview(routine)}
                    className="min-w-0 flex-1 text-left cursor-pointer group py-0.5"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {canDrag && (
                        <GripVertical className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                      )}
                      <span className="text-[15px] font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-primary)] transition-colors truncate">
                        {routine.name}
                      </span>
                    </div>
                    <div className="text-xs text-[var(--text-secondary)] mt-0.5 truncate tabular-nums">
                      {t('routines.exercisesCount', { count: routine.exercises.length })} ·{' '}
                      {t('workouts.approxMinutes', { mins: estMinutes })}
                    </div>
                  </button>

                  {isReorderMode && !isSystemRoutine(routine) && !searchQuery.trim() ? (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={orderIndex <= 0}
                        onClick={() => handleMoveRoutine(routine.id, 'up')}
                        className="w-10 h-10 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-well)] text-[var(--text-primary)] disabled:opacity-30 flex items-center justify-center cursor-pointer"
                        title={t('routines.moveUp')}
                        aria-label={t('routines.moveUp')}
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={orderIndex === totalUserRoutines - 1}
                        onClick={() => handleMoveRoutine(routine.id, 'down')}
                        className="w-10 h-10 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-well)] text-[var(--text-primary)] disabled:opacity-30 flex items-center justify-center cursor-pointer"
                        title={t('routines.moveDown')}
                        aria-label={t('routines.moveDown')}
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1 shrink-0 relative">
                      <button
                        type="button"
                        onClick={() => handleStartRoutine(routine)}
                        className="w-11 h-11 rounded-[10px] bg-[var(--bg-well)] hover:bg-[var(--accent-muted)] border border-[var(--border-subtle)] text-[var(--accent-primary)] flex items-center justify-center transition-colors cursor-pointer"
                        title={t('workouts.startShort')}
                        aria-label={`${t('workouts.startShort')} ${routine.name}`}
                      >
                        <Play className="w-4 h-4 fill-current" />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setOpenMenuRoutineId((prev) =>
                            prev === routine.id ? null : routine.id
                          )
                        }
                        className="w-11 h-11 rounded-[10px] hover:bg-[var(--bg-well)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors cursor-pointer"
                        aria-label={t('nav.more')}
                      >
                        <MoreHorizontal className="w-4 h-4" />
                      </button>

                      {openMenuRoutineId === routine.id && (
                        <>
                          <div
                            className="fixed inset-0 z-20"
                            onClick={() => setOpenMenuRoutineId(null)}
                          />
                          <div className="absolute right-0 top-12 z-30 w-52 p-1.5 rounded-[14px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shadow-xl space-y-0.5 text-xs">
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuRoutineId(null);
                                setSelectedRoutinePreview(routine);
                              }}
                              className="w-full min-h-[38px] px-2.5 rounded-[10px] hover:bg-[var(--bg-well)] text-[var(--text-primary)] flex items-center gap-2 text-left font-medium cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                              <span>{t('workouts.openProgram')}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuRoutineId(null);
                                setEditingRoutine(routine);
                                setIsCreateRoutineOpen(true);
                              }}
                              className="w-full min-h-[38px] px-2.5 rounded-[10px] hover:bg-[var(--bg-well)] text-[var(--text-primary)] flex items-center gap-2 text-left font-medium cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                              <span>
                                {isSystemRoutine(routine)
                                  ? t('routines.customize')
                                  : t('common.edit')}
                              </span>
                            </button>

                            <button
                              type="button"
                              disabled={isCloningThis}
                              onClick={() => {
                                setOpenMenuRoutineId(null);
                                cloneRoutineMutation.mutate(routine);
                              }}
                              className="w-full min-h-[38px] px-2.5 rounded-[10px] hover:bg-[var(--bg-well)] text-[var(--text-primary)] disabled:opacity-50 flex items-center gap-2 text-left font-medium cursor-pointer"
                            >
                              <Copy className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                              <span>{t('workouts.duplicateRoutine')}</span>
                            </button>

                            {!isSystemRoutine(routine) && userRoutines.length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuRoutineId(null);
                                  setIsReorderMode(true);
                                }}
                                className="w-full min-h-[38px] px-2.5 rounded-[10px] hover:bg-[var(--bg-well)] text-[var(--text-primary)] flex items-center gap-2 text-left font-medium cursor-pointer"
                              >
                                <ArrowUpDown className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                                <span>{t('workouts.reorderMy')}</span>
                              </button>
                            )}

                            {!isSystemRoutine(routine) && (
                              <>
                                <div className="my-1 border-t border-[var(--border-subtle)]" />
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuRoutineId(null);
                                    setRoutinePendingDelete(routine);
                                  }}
                                  className="w-full min-h-[38px] px-2.5 rounded-[10px] hover:bg-[var(--status-err-bg)] text-[var(--status-err)] flex items-center gap-2 text-left font-semibold cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>{t('common.delete')}</span>
                                </button>
                              </>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </Card>
        )}
      </section>

      {/* Safe Routine Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(routinePendingDelete)}
        onClose={() => setRoutinePendingDelete(null)}
        size="sm"
        title={t('workouts.deleteRoutineTitle')}
        footer={
          <>
            <Button
              variant="outline"
              size="md"
              onClick={() => setRoutinePendingDelete(null)}
            >
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              size="md"
              isLoading={
                Boolean(routinePendingDelete) &&
                deletingRoutineId === routinePendingDelete?.id
              }
              onClick={() => {
                if (routinePendingDelete) {
                  deleteRoutineMutation.mutate(routinePendingDelete.id);
                }
              }}
            >
              {t('common.delete')}
            </Button>
          </>
        }
      >
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
          {t('workouts.deleteRoutineDesc', {
            name: routinePendingDelete?.name || '',
          })}
        </p>
      </Modal>

      {/* Routine Preview Modal */}
      <RoutineDetailModal
        isOpen={Boolean(selectedRoutinePreview)}
        routine={selectedRoutinePreview}
        onClose={() => setSelectedRoutinePreview(null)}
        onEditRoutine={(r) => {
          setSelectedRoutinePreview(null);
          setEditingRoutine(r as Routine);
          setIsCreateRoutineOpen(true);
        }}
        onCloneToMyRoutines={(r) => {
          setSelectedRoutinePreview(null);
          cloneRoutineMutation.mutate(r as Routine);
        }}
        onStartWorkout={(r) => {
          setSelectedRoutinePreview(null);
          void handleStartRoutine(r as Routine);
        }}
      />

      {/* Routine Editor Modal */}
      <RoutineEditorModal
        isOpen={isCreateRoutineOpen}
        initialRoutine={editingRoutine}
        onClose={() => {
          setIsCreateRoutineOpen(false);
          setEditingRoutine(null);
        }}
      />

      {/* Active Program Detail Modal */}
      <ProgramDetailModal
        isOpen={Boolean(selectedProgramPreview)}
        program={selectedProgramPreview}
        isActiveProgram={activeProgramData?.program?.id === selectedProgramPreview?.id}
        onClose={() => setSelectedProgramPreview(null)}
      />

      {/* Quick 1-Tap Exercise Motion & Technique Modal */}
      {inspectingExercise && (
        <ExerciseInfoModal
          isOpen={true}
          onClose={() => setInspectingExercise(null)}
          exerciseName={inspectingExercise.name}
          exerciseId={inspectingExercise.id}
        />
      )}
    </div>
  );
};

export default WorkoutsPage;
