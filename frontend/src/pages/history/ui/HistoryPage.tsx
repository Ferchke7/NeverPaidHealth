import React, { useState, useMemo } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Trash2,
  Calendar as CalendarIcon,
  CloudOff,
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../../shared/api/client.ts';
import { Button } from '../../../shared/ui/button.tsx';
import { Badge, Card } from '../../../shared/ui/card.tsx';
import { Modal } from '../../../shared/ui/modal.tsx';
import { formatDate, formatDuration, toLocalDateKey } from '../../../shared/lib/dates.ts';
import { formatWeight } from '../../../shared/lib/units.ts';
import { calculateSimpleWorkoutSummary, isCardioExercise } from '../../../shared/lib/calculations.ts';
import { useAuthStore } from '../../../entities/user/model/authStore.ts';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';
import { usePageSEO } from '../../../shared/lib/seo/usePageSEO.ts';
import { useStartWorkout } from '../../../features/start-workout/model/useStartWorkout.ts';
import { WorkoutHistoryItem } from '../../../entities/workout/model/types.ts';
import { workoutHistoryStorage } from '../../../entities/workout/api/workoutHistoryStorage.ts';
import { generateUUID } from '../../../shared/lib/uuid.ts';

interface HistoryResponse {
  items: WorkoutHistoryItem[];
  next_cursor?: string | null;
}

export const HistoryPage: React.FC = () => {
  usePageSEO({ pageKey: 'history', canonicalPath: '/history' });
  const { t, language } = useTranslation();
  const unitPref = useAuthStore((s) => s.unitPreference);
  const queryClient = useQueryClient();

  const [showCalendar, setShowCalendar] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState<Date>(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDateStr, setSelectedDateStr] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState<number>(15);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [deletingWorkout, setDeletingWorkout] = useState<WorkoutHistoryItem | null>(
    null
  );
  const [localVersion, setLocalVersion] = useState(0);

  const startWorkout = useStartWorkout();

  const { data, isLoading } = useQuery<HistoryResponse | WorkoutHistoryItem[]>({
    queryKey: ['workouts'],
    queryFn: () =>
      apiClient<HistoryResponse | WorkoutHistoryItem[]>('/workouts?limit=100'),
  });

  // Merge server workouts + offline workoutHistoryStorage items
  const workouts = useMemo(() => {
    const serverItems = Array.isArray(data)
      ? data
      : Array.isArray(data?.items)
      ? data.items
      : [];
    const localItems = workoutHistoryStorage.getAll();

    const map = new Map<string, WorkoutHistoryItem>();
    for (const lw of localItems) {
      map.set(lw.id, lw);
    }
    for (const sw of serverItems) {
      map.set(sw.id, { ...sw, synced_offline: false });
    }

    return Array.from(map.values())
      .filter((w) => w.status !== 'in_progress' && w.status !== 'cancelled')
      .sort(
        (a, b) =>
          new Date(b.started_at).getTime() - new Date(a.started_at).getTime()
      );
  }, [data, localVersion]);

  const deleteWorkoutMutation = useMutation({
    mutationFn: async (id: string) => {
      workoutHistoryStorage.removeWorkout(id);
      try {
        await apiClient(`/workouts/${id}`, { method: 'DELETE' });
      } catch {
        // Already removed locally if offline-only
      }
    },
    onSuccess: () => {
      setLocalVersion((v) => v + 1);
      void queryClient.invalidateQueries({ queryKey: ['workouts'] });
      void queryClient.invalidateQueries({ queryKey: ['records'] });
      void queryClient.invalidateQueries({ queryKey: ['history'] });
      void queryClient.invalidateQueries({ queryKey: ['coach-insights'] });
      setDeletingWorkout(null);
    },
  });

  // Preserve measurementType, distanceKm, and durationSeconds when repeating a workout!
  const handleRepeatWorkout = async (w: WorkoutHistoryItem) => {
    await startWorkout({
      name: w.name,
      exercises: (w.exercises || []).map((ex) => {
        const mType =
          ex.measurement_type ||
          (isCardioExercise(ex.exercise_name) ? 'distance_duration' : 'weight_reps');
        return {
          exerciseId: ex.exercise_id,
          exerciseName: ex.exercise_name,
          measurementType: mType,
          sets: (ex.sets || []).map((s, idx) => ({
            id: generateUUID(),
            setNumber: s.set_number || idx + 1,
            setType: s.set_type || 'normal',
            weightKg: s.weight_kg || 0,
            weightTouched: false,
            reps: s.reps || 10,
            repsTouched: false,
            durationSeconds: s.duration_seconds,
            distanceKm:
              mType === 'distance_duration'
                ? s.distance_km ?? s.weight_kg ?? 0
                : undefined,
            completed: false,
          })),
        };
      }),
    });
  };

  const localeStr =
    language === 'uz' ? 'uz-Latn-UZ' : language === 'en' ? 'en-US' : 'ru-RU';

  const weekdayNames = useMemo(() => {
    const formatter = new Intl.DateTimeFormat(localeStr, { weekday: 'short' });
    // 2024-01-01 was a Monday
    return Array.from({ length: 7 }, (_, i) =>
      formatter.format(new Date(2024, 0, 1 + i))
    );
  }, [localeStr]);

  const workoutsByDate = useMemo(() => {
    const map: Record<string, WorkoutHistoryItem[]> = {};
    for (const w of workouts) {
      const key = toLocalDateKey(w.started_at);
      if (key) {
        if (!map[key]) map[key] = [];
        map[key].push(w);
      }
    }
    return map;
  }, [workouts]);

  const monthYearLabel = useMemo(
    () =>
      selectedMonth.toLocaleDateString(localeStr, {
        month: 'long',
        year: 'numeric',
      }),
    [selectedMonth, localeStr]
  );

  const filteredWorkouts = useMemo(() => {
    if (selectedDateStr) {
      return workoutsByDate[selectedDateStr] || [];
    }
    return workouts;
  }, [selectedDateStr, workoutsByDate, workouts]);

  const displayedWorkouts = useMemo(
    () => filteredWorkouts.slice(0, visibleCount),
    [filteredWorkouts, visibleCount]
  );

  const calendarCells = useMemo(() => {
    const year = selectedMonth.getFullYear();
    const month = selectedMonth.getMonth();
    const firstDayIndex = new Date(year, month, 1).getDay();
    const startOffset = (firstDayIndex + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    return { year, month, startOffset, daysInMonth };
  }, [selectedMonth]);

  const todayKey = useMemo(() => toLocalDateKey(new Date()), []);

  const handleExportCsv = () => {
    const rows = filteredWorkouts;
    const header = [
      'Date',
      'Name',
      'DurationMin',
      'StrengthVolumeKg',
      'CardioDistanceKm',
      'CardioMin',
      'Sets',
      'Exercises',
    ];
    const csvLines = [
      header.join(','),
      ...rows.map((w) => {
        const calc = calculateSimpleWorkoutSummary(
          w.exercises || [],
          w.duration_seconds || 0
        );
        const durMin = Math.round((w.duration_seconds || 0) / 60);
        const exList = (w.exercises || []).map((e) => e.exercise_name).join(' | ');
        const escape = (val: string | number) =>
          `"${String(val).replace(/"/g, '""')}"`;
        return [
          escape(toLocalDateKey(w.started_at)),
          escape(w.name),
          durMin,
          Math.round(calc.totalVolumeKg),
          calc.cardioDistanceKm,
          calc.cardioMinutes,
          calc.completedSets,
          escape(exList),
        ].join(',');
      }),
    ];
    const blob = new Blob(['\uFEFF' + csvLines.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `duda-history-${toLocalDateKey(new Date())}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Compact Header: History List First, 1-Button Calendar Toggle + Honest Export */}
      <header className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-[22px] sm:text-2xl font-extrabold tracking-tight text-[var(--text-primary)] truncate">
            {t('nav.history')}
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5 tabular-nums">
            {filteredWorkouts.length} {t('history.sessionsCount')}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            variant={showCalendar || selectedDateStr ? 'secondary' : 'outline'}
            size="sm"
            onClick={() => setShowCalendar((prev) => !prev)}
          >
            <CalendarIcon className="w-4 h-4" />
            <span>{t('history.calendarToggle')}</span>
          </Button>

          {filteredWorkouts.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportCsv}
              title={t('history.exportScopeHint', {
                count: filteredWorkouts.length,
              })}
            >
              <Download className="w-4 h-4" />
              <span className="hidden sm:inline">{t('history.exportBtn')}</span>
            </Button>
          )}
        </div>
      </header>

      {/* Collapsible Monthly Calendar Filter */}
      {showCalendar && (
        <Card className="p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[var(--text-primary)] capitalize">
              {monthYearLabel}
            </h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  setSelectedMonth(
                    (prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1)
                  )
                }
                aria-label={t('todo.prevDay')}
                className="w-9 h-9 rounded-[8px] bg-[var(--bg-well)] border border-[var(--border-subtle)] text-[var(--text-primary)] flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const now = new Date();
                  setSelectedMonth(new Date(now.getFullYear(), now.getMonth(), 1));
                  setSelectedDateStr(null);
                }}
                className="h-9 px-2.5 rounded-[8px] bg-[var(--bg-well)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--accent-primary)] cursor-pointer"
              >
                {t('history.todayBtn')}
              </button>
              <button
                type="button"
                onClick={() =>
                  setSelectedMonth(
                    (prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1)
                  )
                }
                aria-label={t('todo.nextDay')}
                className="w-9 h-9 rounded-[8px] bg-[var(--bg-well)] border border-[var(--border-subtle)] text-[var(--text-primary)] flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold uppercase text-[var(--text-muted)]">
            {weekdayNames.map((day, idx) => (
              <div key={idx}>{day}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: calendarCells.startOffset }).map((_, i) => (
              <div key={`empty-${i}`} className="h-10" />
            ))}

            {Array.from({ length: calendarCells.daysInMonth }).map((_, i) => {
              const dayNum = i + 1;
              const dateKey = `${calendarCells.year}-${String(
                calendarCells.month + 1
              ).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
              const dayCount = workoutsByDate[dateKey]?.length || 0;
              const hasWorkout = dayCount > 0;
              const isSelected = selectedDateStr === dateKey;
              const isToday = todayKey === dateKey;

              return (
                <button
                  key={dateKey}
                  type="button"
                  onClick={() =>
                    setSelectedDateStr((prev) => (prev === dateKey ? null : dateKey))
                  }
                  className={`h-10 rounded-[9px] border text-xs font-bold tabular-nums flex flex-col items-center justify-center transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--cta-bg)] border-[var(--cta-bg)] text-[var(--cta-fg)]'
                      : hasWorkout
                      ? 'bg-[var(--accent-muted)] border-[var(--accent-primary)]/40 text-[var(--accent-primary)]'
                      : isToday
                      ? 'bg-[var(--bg-well)] border-[var(--border-strong)] text-[var(--text-primary)]'
                      : 'bg-[var(--bg-well)]/50 border-transparent text-[var(--text-secondary)] hover:border-[var(--border-subtle)]'
                  }`}
                >
                  <span>{dayNum}</span>
                </button>
              );
            })}
          </div>

          {selectedDateStr && (
            <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs">
              <span className="text-[var(--text-secondary)]">
                {formatDate(selectedDateStr, language)}
              </span>
              <button
                type="button"
                onClick={() => setSelectedDateStr(null)}
                className="font-semibold text-[var(--accent-primary)] hover:underline cursor-pointer"
              >
                {t('history.showAllDates')}
              </button>
            </div>
          )}
        </Card>
      )}

      {/* Chronological Workout List */}
      {isLoading && workouts.length === 0 ? (
        <div className="space-y-2.5">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-20 bg-[var(--bg-surface)] rounded-[14px] border border-[var(--border-subtle)] animate-pulse"
            />
          ))}
        </div>
      ) : filteredWorkouts.length === 0 ? (
        <Card className="p-8 text-center space-y-3">
          <CalendarIcon className="w-7 h-7 text-[var(--text-muted)] mx-auto" />
          <div className="text-sm font-bold text-[var(--text-primary)]">
            {t('history.noWorkouts')}
          </div>
          {selectedDateStr && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSelectedDateStr(null)}
            >
              {t('history.showAllDates')}
            </Button>
          )}
        </Card>
      ) : (
        <Card className="divide-y divide-[var(--border-subtle)] overflow-hidden">
          {displayedWorkouts.map((workout) => {
            const isExpanded = expandedId === workout.id;
            const calc = calculateSimpleWorkoutSummary(
              workout.exercises || [],
              workout.duration_seconds || 0
            );

            return (
              <div key={workout.id} className="p-4 space-y-3">
                <button
                  type="button"
                  onClick={() =>
                    setExpandedId((prev) => (prev === workout.id ? null : workout.id))
                  }
                  className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-[15px] font-bold text-[var(--text-primary)] truncate">
                        {workout.name}
                      </h3>
                      {workout.synced_offline && (
                        <Badge variant="warning" size="sm">
                          <CloudOff className="w-3 h-3" />
                          <span>{t('history.offlinePendingBadge')}</span>
                        </Badge>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--text-secondary)] tabular-nums">
                      <span>{formatDate(workout.started_at, language)}</span>
                      {workout.duration_seconds && workout.duration_seconds > 0 ? (
                        <span>· {formatDuration(workout.duration_seconds)}</span>
                      ) : null}
                      {calc.totalVolumeKg > 0 && (
                        <span className="font-semibold text-[var(--text-primary)]">
                          · {formatWeight(calc.totalVolumeKg, unitPref)}
                        </span>
                      )}
                      {calc.cardioDistanceKm > 0 && (
                        <span className="font-semibold text-[var(--status-ok)]">
                          · {calc.cardioDistanceKm} {t('common.km')}
                        </span>
                      )}
                      {calc.cardioMinutes > 0 && calc.cardioDistanceKm === 0 && (
                        <span className="font-semibold text-[var(--status-ok)]">
                          · {calc.cardioMinutes} {t('common.min')}
                        </span>
                      )}
                      <span>
                        · {calc.completedSets || workout.completed_sets_count || 0}{' '}
                        {t('summary.setsShort')}
                      </span>
                    </div>
                  </div>

                  {isExpanded ? (
                    <ChevronUp className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                  )}
                </button>

                {isExpanded && (
                  <div className="pt-3 border-t border-[var(--border-subtle)] space-y-3">
                    {workout.exercises && workout.exercises.length > 0 && (
                      <div className="space-y-2">
                        {workout.exercises.map((ex, i) => {
                          const mType = ex.measurement_type || 'weight_reps';
                          return (
                            <div
                              key={i}
                              className="p-3 rounded-[10px] bg-[var(--bg-well)] border border-[var(--border-subtle)] space-y-2"
                            >
                              <div className="text-xs font-bold text-[var(--text-primary)]">
                                {i + 1}. {ex.exercise_name}
                              </div>

                              {ex.notes && ex.notes.trim() && (
                                <p className="text-xs text-[var(--text-secondary)]">
                                  {ex.notes}
                                </p>
                              )}

                              <div className="flex flex-wrap gap-1.5">
                                {(ex.sets || []).map((set, sIdx) => {
                                  let setLabel = `${formatWeight(
                                    set.weight_kg,
                                    unitPref
                                  )} × ${set.reps}`;
                                  if (mType === 'duration') {
                                    setLabel = `${
                                      set.duration_seconds || set.reps
                                    } ${t('common.sec')}`;
                                  } else if (mType === 'distance_duration') {
                                    const km = set.distance_km ?? set.weight_kg ?? 0;
                                    const mins = set.duration_seconds
                                      ? Math.max(
                                          1,
                                          Math.round(set.duration_seconds / 60)
                                        )
                                      : set.reps;
                                    setLabel = `${km} ${t('common.km')} · ${mins} ${t('common.min')}`;
                                  }

                                  return (
                                    <span
                                      key={sIdx}
                                      className="inline-flex items-center gap-1 bg-[var(--bg-surface)] px-2 py-1 rounded-[7px] text-xs tabular-nums border border-[var(--border-subtle)] text-[var(--text-primary)]"
                                    >
                                      <span className="text-[var(--text-muted)]">
                                        {set.set_number || sIdx + 1}:
                                      </span>
                                      <span className="font-semibold">{setLabel}</span>
                                    </span>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => void handleRepeatWorkout(workout)}
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{t('history.repeatWorkout')}</span>
                      </Button>

                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => setDeletingWorkout(workout)}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{t('common.delete')}</span>
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {filteredWorkouts.length > visibleCount && (
            <div className="p-3">
              <Button
                variant="outline"
                size="md"
                onClick={() => setVisibleCount((prev) => prev + 15)}
                className="w-full"
              >
                {t('history.loadMore')}
              </Button>
            </div>
          )}
        </Card>
      )}

      {/* Clear Delete Workout Confirmation Modal */}
      <Modal
        isOpen={Boolean(deletingWorkout)}
        onClose={() => setDeletingWorkout(null)}
        title={t('history.deleteWorkoutTitle')}
        size="sm"
        footer={
          <>
            <Button
              variant="outline"
              size="md"
              onClick={() => setDeletingWorkout(null)}
            >
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              size="md"
              isLoading={deleteWorkoutMutation.isPending}
              onClick={() =>
                deletingWorkout && deleteWorkoutMutation.mutate(deletingWorkout.id)
              }
            >
              {t('common.delete')}
            </Button>
          </>
        }
      >
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
          {t('history.deleteWorkoutDesc', {
            name: deletingWorkout?.name || '',
          })}
        </p>
      </Modal>
    </div>
  );
};

export default HistoryPage;
