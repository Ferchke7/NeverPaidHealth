import { useActiveWorkoutStore, hasProgress } from '../entities/workout/model/activeWorkoutStore.ts';
import { apiClient } from '../shared/api/client.ts';
import { generateUUID } from '../shared/lib/uuid.ts';
import { useRestTimerStore } from '@/entities/workout/model/restTimerStore.ts';
import { useExerciseNotesStore } from '@/entities/workout/model/exerciseNotesStore.ts';
import { useFocusTimerStore } from '@/features/focus-timer/model/focusTimerStore.ts';
import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../entities/user/model/authStore.ts';
import { DashboardLayout } from '../pages/dashboard/ui/DashboardLayout.tsx';
import { MorePage } from '../pages/dashboard/ui/MorePage.tsx';
import { ActiveWorkoutSheet } from '../widgets/active-workout-panel/ui/ActiveWorkoutSheet.tsx';
import { FloatingFocusTimer } from '../features/focus-timer/ui/FloatingFocusTimer.tsx';
import { ErrorBoundary } from '../shared/ui/ErrorBoundary.tsx';

// Lazy-loaded routes for instant initial page loads and zero navigation lag
const LoginPage = lazy(() => import('../pages/login/ui/LoginPage.tsx').then((m) => ({ default: m.LoginPage })));
const WorkoutsPage = lazy(() => import('../pages/workouts/ui/WorkoutsPage.tsx').then((m) => ({ default: m.WorkoutsPage })));
const ProgramsPage = lazy(() => import('../pages/programs/ui/ProgramsPage.tsx').then((m) => ({ default: m.ProgramsPage })));
const HistoryPage = lazy(() => import('../pages/history/ui/HistoryPage.tsx').then((m) => ({ default: m.HistoryPage })));
const ExercisesPage = lazy(() => import('../pages/exercises/ui/ExercisesPage.tsx').then((m) => ({ default: m.ExercisesPage })));
const ProgressPage = lazy(() => import('../pages/progress/ui/ProgressPage.tsx').then((m) => ({ default: m.ProgressPage })));
const BodyPage = lazy(() => import('../pages/body/ui/BodyPage.tsx').then((m) => ({ default: m.BodyPage })));
const AICoachPage = lazy(() => import('../pages/coach/ui/AICoachPage.tsx').then((m) => ({ default: m.AICoachPage })));
const NutritionPage = lazy(() => import('../pages/nutrition/ui/NutritionPage.tsx').then((m) => ({ default: m.NutritionPage })));
const TodoCalendarPage = lazy(() => import('../pages/todo/ui/TodoCalendarPage.tsx').then((m) => ({ default: m.TodoCalendarPage })));
const ProfilePage = lazy(() => import('../pages/profile/ui/ProfilePage.tsx'));

const USER_SCOPED_STORAGE_KEYS = [
  'neverpaid_finished_workouts_v4',
  'neverpaid_finished_workouts_v3',
  'neverpaid_workout_sync_queue_v1',
  'neverpaid_todos_v2',
  'neverpaid_todos_seeded_v2',
  'neverpaid_activity_logs_v2',
  'neverpaid_todo_progress_v2',
  'np_user_program_overrides_v1',
  'np_exercise_notes_v1',
  'neverpaid_auth_v1',
  'neverpaid_active_workout_v2',
  'neverpaid_active_workout_v1',
  'np_focus_timer_state_v4',
];

const USER_SCOPED_STORAGE_PREFIXES = [
  'np_nutrition_target_',
  'np_user_',
  'np_water_',
  'np_athlete_',
];

export function clearUserScopedStorage() {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    for (const key of USER_SCOPED_STORAGE_KEYS) {
      localStorage.removeItem(key);
    }
    const allKeys: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k) allKeys.push(k);
    }
    for (const key of allKeys) {
      if (USER_SCOPED_STORAGE_PREFIXES.some((prefix) => key.startsWith(prefix))) {
        localStorage.removeItem(key);
      }
    }
  } catch {
    // Ignore storage access errors
  }
}

const PageFallback: React.FC = () => (
  <div className="flex items-center justify-center min-h-[50vh]">
    <div className="w-7 h-7 rounded-full border-2 border-[var(--accent-primary)] border-t-transparent animate-spin" />
  </div>
);

const ProtectedLayout: React.FC = () => {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const navigate = useNavigate();

  React.useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;

    const pullRemoteActiveWorkout = async () => {
      try {
        const remote = await apiClient<any>('/workouts/active');
        if (cancelled) return;
        const local = useActiveWorkoutStore.getState().workout;
        if (remote && remote.id) {
          if (!local || (local.id !== remote.id && !hasProgress(local))) {
            const sameLocal = local && local.id === remote.id ? local : undefined;
            useActiveWorkoutStore.getState().hydrateRemoteWorkout({
              id: remote.id,
              name: remote.name || sameLocal?.name || 'Workout',
              routineId: remote.routine_id || sameLocal?.routineId || undefined,
              programId: remote.program_id || sameLocal?.programId || undefined,
              programDayNumber:
                remote.program_day_number ?? sameLocal?.programDayNumber ?? undefined,
              startedAt: remote.started_at || sameLocal?.startedAt || new Date().toISOString(),
              exercises: Array.isArray(remote.exercises)
                ? remote.exercises.map((ex: any) => ({
                    instanceId: generateUUID(),
                    exerciseId: ex.exercise_id || ex.exerciseId || generateUUID(),
                    exerciseName: ex.exercise_name || ex.exerciseName || 'Exercise',
                    measurementType: ex.measurement_type || ex.measurementType || 'weight_reps',
                    equipment: ex.equipment || undefined,
                    notes: ex.notes || '',
                    sets: Array.isArray(ex.sets)
                      ? ex.sets.map((s: any, sIdx: number) => ({
                          id: s.id || generateUUID(),
                          setNumber: s.set_number || sIdx + 1,
                          setType: s.set_type || 'normal',
                          weightKg: Number(s.weight_kg) || 0,
                          reps: Number(s.reps) || 0,
                          rpe: s.rpe,
                          durationSeconds: s.duration_seconds,
                          distanceKm: s.distance_km,
                          weightTouched: Boolean(s.completed) || Number(s.weight_kg) > 0,
                          repsTouched: Boolean(s.completed),
                          completed: Boolean(s.completed),
                        }))
                      : [],
                  }))
                : [],
            });
          }
        } else if (local) {
          const historyResp = await apiClient<{ items?: Array<{ id: string; status?: string }> }>(
            '/workouts?limit=15'
          );
          if (cancelled) return;
          const finishedRemotely = Array.isArray(historyResp?.items)
            ? historyResp.items.some(
                (w) => w.id === local.id && (w.status === 'finished' || w.status === 'completed')
              )
            : false;
          if (finishedRemotely) {
            useActiveWorkoutStore.getState().discardWorkout();
          }
        }
      } catch {
        // Offline or network error -> keep local state
      }
    };

    void pullRemoteActiveWorkout();
    const onFocus = () => void pullRemoteActiveWorkout();
    window.addEventListener('focus', onFocus);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', onFocus);
    };
  }, [isAuthenticated]);

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return (
    <ErrorBoundary>
      <DashboardLayout>
        <ErrorBoundary>
          <Suspense fallback={<PageFallback />}>
            <Routes>
              <Route path="/" element={<Navigate to="/workouts" replace />} />
              <Route path="/workouts" element={<WorkoutsPage onNavigateToPrograms={() => navigate('/programs')} />} />
              <Route path="/todo" element={<TodoCalendarPage />} />
              <Route path="/programs" element={<ProgramsPage onNavigateToWorkouts={() => navigate('/workouts')} />} />
              <Route path="/nutrition" element={<NutritionPage />} />
              <Route path="/coach" element={<AICoachPage />} />
              <Route path="/history" element={<HistoryPage />} />
              <Route path="/progress" element={<ProgressPage />} />
              <Route path="/exercises" element={<ExercisesPage />} />
              <Route path="/body" element={<BodyPage />} />
              <Route path="/profile" element={<ProfilePage onNavigateToBody={() => navigate('/body')} />} />
              <Route path="/more" element={<MorePage />} />
              <Route path="*" element={<Navigate to="/workouts" replace />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </DashboardLayout>

      {/* Independent full-screen active workout workspace */}
      <ActiveWorkoutSheet />

      {/* Global Pomodoro & Focus sheet */}
      <FloatingFocusTimer />
    </ErrorBoundary>
  );
};

export const App: React.FC = () => {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isInitializing = useAuthStore((s) => s.isInitializing);
  const checkSession = useAuthStore((s) => s.checkSession);

  React.useEffect(() => {
    void checkSession();
  }, [checkSession]);

  const wasAuthenticated = React.useRef(isAuthenticated);
  React.useEffect(() => {
    if (wasAuthenticated.current && !isInitializing && !isAuthenticated) {
      useActiveWorkoutStore.getState().discardWorkout();
      useRestTimerStore.getState().stopTimer();
      useFocusTimerStore.getState().discard();
      useExerciseNotesStore.setState({ savedNotes: {}, readSignatures: {} });
      clearUserScopedStorage();
    }
    wasAuthenticated.current = isAuthenticated;
  }, [isAuthenticated, isInitializing]);

  if (isInitializing) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] flex items-center justify-center">
        <div className="w-7 h-7 rounded-full border-2 border-[var(--accent-primary)] border-t-transparent animate-spin" />
      </div>
    );
  }

  return (
    <BrowserRouter>
      <Suspense fallback={<PageFallback />}>
        <Routes>
          <Route
            path="/login"
            element={isAuthenticated ? <Navigate to="/workouts" replace /> : <LoginPage />}
          />
          <Route path="/*" element={<ProtectedLayout />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
};

export default App;
