import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  TrendingUp,
  ChevronRight,
  Calculator,
  Activity,
  Trophy,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../../shared/api/client.ts';
import { Button } from '../../../shared/ui/button.tsx';
import { Card } from '../../../shared/ui/card.tsx';
import { Input } from '../../../shared/ui/input.tsx';
import { Modal } from '../../../shared/ui/modal.tsx';
import { Tabs } from '../../../shared/ui/tabs.tsx';
import { formatWeight, LB_TO_KG } from '../../../shared/lib/units.ts';
import { calculateSimpleWorkoutSummary } from '../../../shared/lib/calculations.ts';
import { formatDate } from '../../../shared/lib/dates.ts';
import { useAuthStore } from '../../../entities/user/model/authStore.ts';
import { Exercise } from '../../../entities/exercise/model/types.ts';
import { WorkoutHistoryItem } from '../../../entities/workout/model/types.ts';
import { workoutHistoryStorage } from '../../../entities/workout/api/workoutHistoryStorage.ts';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';
import { usePageSEO } from '../../../shared/lib/seo/usePageSEO.ts';
import {
  ExerciseProgressionChart,
  TonnageVolumeHistoryChart,
  MuscleBalanceRadarChart,
} from '../../../features/progress-charts/index.ts';

interface PersonalRecord {
  pr_type: 'heaviest_weight' | 'best_e1rm' | 'max_volume_set' | 'max_reps';
  value: number;
  achieved_at: string;
  workout_id: string;
}

interface ExerciseRecordGroup {
  exercise_id: string;
  exercise_name: string;
  best_weight_kg?: number;
  best_e1rm_kg?: number;
  max_volume_set_kg?: number;
  max_reps?: number;
  records: PersonalRecord[];
}

interface HistoryDataPoint {
  workout_id: string;
  date: string;
  best_weight_kg: number;
  best_e1rm_kg?: number | null;
  total_exercise_volume_kg: number;
}

interface ExerciseHistoryResponse {
  exercise_id: string;
  exercise_name: string;
  data_points: HistoryDataPoint[];
}

type ProgressTab = 'volume' | 'records' | 'muscles' | 'cardio';

export const ProgressPage: React.FC = () => {
  usePageSEO({ pageKey: 'progress', canonicalPath: '/progress' });
  const navigate = useNavigate();
  const unitPref = useAuthStore((s) => s.unitPreference);
  const { t, language } = useTranslation();

  const [activeTab, setActiveTab] = useState<ProgressTab>('volume');
  const [selectedMuscle, setSelectedMuscle] = useState('all');
  const [selectedExerciseId, setSelectedExerciseId] = useState<string | null>(null);
  const [isCalcOpen, setIsCalcOpen] = useState(false);

  // Honest 1RM Calculator: empty inputs initially (NO fake 80kg / 100kg defaults!)
  const [calcWeightInput, setCalcWeightInput] = useState('');
  const [calcRepsInput, setCalcRepsInput] = useState('');

  const { data: rawRecordGroups } = useQuery<ExerciseRecordGroup[]>({
    queryKey: ['records'],
    queryFn: () => apiClient<ExerciseRecordGroup[]>('/progress/records'),
  });
  const recordGroups = Array.isArray(rawRecordGroups) ? rawRecordGroups : [];

  const { data: workoutsData } = useQuery<{ items: WorkoutHistoryItem[] } | WorkoutHistoryItem[]>({
    queryKey: ['workouts'],
    queryFn: () =>
      apiClient<{ items: WorkoutHistoryItem[] } | WorkoutHistoryItem[]>('/workouts?limit=100'),
  });

  const workouts = useMemo(() => {
    const server = Array.isArray(workoutsData)
      ? workoutsData
      : Array.isArray(workoutsData?.items)
      ? workoutsData.items
      : [];
    const local = workoutHistoryStorage.getAll();
    const map = new Map<string, WorkoutHistoryItem>();
    for (const w of local) map.set(w.id, w);
    for (const w of server) map.set(w.id, w);
    return Array.from(map.values())
      .filter((w) => w.status !== 'in_progress' && w.status !== 'cancelled')
      .sort((a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime());
  }, [workoutsData]);

  const { data: rawExercises } = useQuery<Exercise[] | { items?: Exercise[] }>({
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

  const activeExerciseId =
    selectedExerciseId || (recordGroups[0]?.exercise_id ?? exercises[0]?.id);
  const activeExercise = exercises.find((e) => e.id === activeExerciseId);
  const activeExerciseName = activeExercise?.name || t('progress.exerciseProgression');

  const { data: historyData } = useQuery<ExerciseHistoryResponse>({
    queryKey: ['history', activeExerciseId],
    queryFn: () =>
      apiClient<ExerciseHistoryResponse>(`/progress/history/${activeExerciseId}`),
    enabled: Boolean(activeExerciseId) && activeTab === 'volume',
  });

  // Exercise -> normalized muscle group lookup
  const exerciseMuscleMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const ex of exercises) {
      const m = String(ex.primary_muscle || ex.primary_muscle_group || '').toLowerCase();
      let bucket = m || 'other';
      if (['quads', 'hamstrings', 'glutes', 'calves', 'legs'].includes(m)) bucket = 'legs';
      else if (['biceps', 'triceps', 'forearms', 'arms'].includes(m)) bucket = 'arms';
      if (ex.id) map.set(ex.id.toLowerCase(), bucket);
      if (ex.name) map.set(ex.name.toLowerCase().trim(), bucket);
    }
    return map;
  }, [exercises]);

  // 7-day & session-level honest summaries
  const {
    sevenDayVolumeKg,
    sevenDaySessions,
    sevenDayDistanceKm,
    sevenDayCardioMin,
    cardioSessions,
    hasStrengthVolume,
    muscleSets7d,
  } = useMemo(() => {
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    let vol7d = 0;
    let sess7d = 0;
    let dist7d = 0;
    let cardioMin7d = 0;
    let anyVol = false;
    const cardioList: Array<{
      id: string;
      name: string;
      date: string;
      distanceKm: number;
      minutes: number;
    }> = [];
    const mCounts: Record<string, number> = {
      chest: 0,
      back: 0,
      legs: 0,
      shoulders: 0,
      arms: 0,
      core: 0,
    };

    for (const w of workouts) {
      const summary = calculateSimpleWorkoutSummary(
        w.exercises || [],
        w.duration_seconds || 0
      );
      const ts = new Date(w.started_at).getTime();
      const is7d = !Number.isNaN(ts) && ts >= sevenDaysAgo;

      if (summary.totalVolumeKg > 0) {
        anyVol = true;
      }

      if (summary.cardioMinutes > 0 || summary.cardioDistanceKm > 0) {
        cardioList.push({
          id: w.id,
          name: w.name,
          date: w.started_at,
          distanceKm: summary.cardioDistanceKm,
          minutes: summary.cardioMinutes,
        });
      }

      if (is7d) {
        sess7d += 1;
        vol7d += summary.totalVolumeKg;
        dist7d += summary.cardioDistanceKm;
        cardioMin7d += summary.cardioMinutes;

        for (const ex of w.exercises || []) {
          const bucket =
            (ex.exercise_id && exerciseMuscleMap.get(ex.exercise_id.toLowerCase())) ||
            (ex.exercise_name &&
              exerciseMuscleMap.get(ex.exercise_name.toLowerCase().trim())) ||
            '';
          if (bucket && bucket in mCounts) {
            const workingSets = (ex.sets || []).filter(
              (s) => s.completed !== false && s.set_type !== 'warmup'
            ).length;
            mCounts[bucket] += workingSets;
          }
        }
      }
    }

    return {
      sevenDayVolumeKg: Math.round(vol7d),
      sevenDaySessions: sess7d,
      sevenDayDistanceKm: Number(dist7d.toFixed(1)),
      sevenDayCardioMin: Math.round(cardioMin7d),
      cardioSessions: cardioList.slice(0, 15),
      hasStrengthVolume: anyVol,
      muscleSets7d: mCounts,
    };
  }, [workouts, exerciseMuscleMap]);

  const muscleFilters = useMemo(
    () => [
      { id: 'all', label: t('exercises.allValueShort') },
      { id: 'chest', label: t('exercises.chest') },
      { id: 'back', label: t('exercises.back') },
      { id: 'legs', label: t('exercises.legs') },
      { id: 'shoulders', label: t('exercises.shoulders') },
      { id: 'arms', label: t('exercises.arms') },
      { id: 'core', label: t('exercises.core') },
    ],
    [t]
  );

  const filteredRecords = useMemo(() => {
    if (selectedMuscle === 'all') return recordGroups;
    return recordGroups.filter(
      (g) =>
        exerciseMuscleMap.get(g.exercise_id?.toLowerCase()) === selectedMuscle ||
        exerciseMuscleMap.get(g.exercise_name?.toLowerCase().trim()) === selectedMuscle
    );
  }, [recordGroups, selectedMuscle, exerciseMuscleMap]);

  // Honest 1RM calculation only when both weight > 0 and reps > 0 are entered
  const estimated1RMKg = useMemo(() => {
    const rawW = Number(calcWeightInput.replace(',', '.'));
    const rawR = parseInt(calcRepsInput, 10);
    if (!Number.isFinite(rawW) || rawW <= 0 || !Number.isFinite(rawR) || rawR <= 0) {
      return null;
    }
    const weightKg = unitPref === 'lb' ? rawW * LB_TO_KG : rawW;
    if (rawR === 1) return Math.round(weightKg * 10) / 10;
    return Math.round(weightKg * (1 + Math.min(30, rawR) / 30) * 10) / 10;
  }, [calcWeightInput, calcRepsInput, unitPref]);

  const percentageTable = useMemo(() => {
    if (!estimated1RMKg) return [];
    return [90, 80, 70, 60].map((pct) => ({
      pct,
      kg: Math.round(((estimated1RMKg * pct) / 100) * 10) / 10,
      reps: pct === 90 ? '3–4' : pct === 80 ? '7–8' : pct === 70 ? '10–12' : '15+',
    }));
  }, [estimated1RMKg]);

  return (
    <div className="space-y-4">
      {/* Compact Header */}
      <header className="flex items-center justify-between gap-2">
        <h1 className="text-[22px] sm:text-2xl font-extrabold tracking-tight text-[var(--text-primary)] truncate">
          {t('progress.title')}
        </h1>

        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsCalcOpen(true)}
            title={t('progress.oneRmCalcTitle')}
          >
            <Calculator className="w-4 h-4 text-[var(--accent-primary)]" />
            <span>1RM</span>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate('/history')}
          >
            <span>{t('nav.history')}</span>
            <ChevronRight className="w-4 h-4" />
          </Button>
        </div>
      </header>

      {/* 4-Segment Switcher: Объём · Рекорды · Мышцы · Кардио (One clean view at a time!) */}
      <Tabs
        selectedKey={activeTab}
        onSelectionChange={(k) => setActiveTab(k as ProgressTab)}
        items={[
          { key: 'volume', label: t('progress.segVolume') },
          { key: 'records', label: t('progress.tabRecords') },
          { key: 'muscles', label: t('progress.tabMuscles') },
          { key: 'cardio', label: t('progress.tabCardio') },
        ]}
      />

      {/* VIEW 1: VOLUME & EXERCISE PROGRESSION */}
      {activeTab === 'volume' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Card className="p-4">
              <div className="text-xs font-medium text-[var(--text-secondary)]">
                {t('progress.weeklyVolumeLabel')}
              </div>
              <div className="text-2xl font-extrabold tabular-nums text-[var(--text-primary)] mt-1">
                {unitPref !== 'lb' && sevenDayVolumeKg >= 1000
                  ? `${(sevenDayVolumeKg / 1000).toFixed(1)} ${t('summary.tons')}`
                  : formatWeight(sevenDayVolumeKg, unitPref)}
              </div>
            </Card>

            <Card className="p-4">
              <div className="text-xs font-medium text-[var(--text-secondary)]">
                {t('progress.weeklySessionsLabel')}
              </div>
              <div className="text-2xl font-extrabold tabular-nums text-[var(--text-primary)] mt-1">
                {sevenDaySessions}
              </div>
            </Card>
          </div>

          {hasStrengthVolume ? (
            <TonnageVolumeHistoryChart
              workouts={workouts}
              unitPref={unitPref}
            />
          ) : (
            <Card className="p-4 sm:p-5 space-y-2">
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                {t('progress.tonnageDynamics')}
              </h2>
              <p className="text-xs text-[var(--text-secondary)] py-6 text-center">
                {t('progress.noWorkoutsYet')}
              </p>
            </Card>
          )}

          <Card className="p-4 sm:p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[var(--accent-primary)]" />
                <h2 className="text-sm font-bold text-[var(--text-primary)]">
                  {t('progress.exerciseProgression')}
                </h2>
              </div>

              {exercises.length > 0 && (
                <select
                  value={activeExerciseId || ''}
                  onChange={(e) => setSelectedExerciseId(e.target.value)}
                  className="h-9 rounded-[10px] bg-[var(--bg-well)] border border-[var(--border-subtle)] px-3 text-xs font-semibold text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)] max-w-full sm:max-w-[260px]"
                >
                  {exercises.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {historyData?.data_points && historyData.data_points.length > 0 ? (
              <ExerciseProgressionChart
                dataPoints={historyData.data_points}
                exerciseName={activeExerciseName}
                unitPref={unitPref}
              />
            ) : (
              <p className="text-xs text-[var(--text-secondary)] py-8 text-center">
                {t('progress.noExerciseHistory')}
              </p>
            )}
          </Card>
        </div>
      )}

      {/* VIEW 2: PERSONAL RECORDS */}
      {activeTab === 'records' && (
        <div className="space-y-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
            {muscleFilters.map((f) => {
              const isSelected = selectedMuscle === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSelectedMuscle(f.id)}
                  className={`h-8 px-3 rounded-full text-xs font-semibold shrink-0 transition-colors cursor-pointer border ${
                    isSelected
                      ? 'bg-[var(--cta-bg)] text-[var(--cta-fg)] border-[var(--cta-bg)]'
                      : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          {filteredRecords.length === 0 ? (
            <Card className="p-8 text-center space-y-2">
              <Trophy className="w-6 h-6 text-[var(--text-muted)] mx-auto" />
              <p className="text-xs text-[var(--text-secondary)]">
                {t('progress.noRecordsFilter')}
              </p>
            </Card>
          ) : (
            <Card className="divide-y divide-[var(--border-subtle)] overflow-hidden">
              {filteredRecords.map((group) => (
                <button
                  key={group.exercise_id}
                  type="button"
                  onClick={() => {
                    setSelectedExerciseId(group.exercise_id);
                    setActiveTab('volume');
                  }}
                  className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[var(--bg-well)]/50 transition-colors cursor-pointer"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-[var(--text-primary)] truncate">
                      {group.exercise_name}
                    </div>
                    <div className="text-xs text-[var(--text-secondary)] tabular-nums mt-0.5">
                      {group.max_reps
                        ? `${t('progress.colMaxReps')}: ${group.max_reps}`
                        : ''}
                    </div>
                  </div>

                  <div className="text-right shrink-0 tabular-nums">
                    <div className="text-sm font-extrabold text-[var(--text-primary)]">
                      {group.best_weight_kg
                        ? formatWeight(group.best_weight_kg, unitPref)
                        : '—'}
                    </div>
                    {group.best_e1rm_kg ? (
                      <div className="text-[11px] font-semibold text-[var(--accent-primary)]">
                        e1RM {formatWeight(group.best_e1rm_kg, unitPref)}
                      </div>
                    ) : null}
                  </div>
                </button>
              ))}
            </Card>
          )}
        </div>
      )}

      {/* VIEW 3: MUSCLE BALANCE */}
      {activeTab === 'muscles' && (
        <MuscleBalanceRadarChart muscleSets={muscleSets7d} />
      )}

      {/* VIEW 4: CARDIO */}
      {activeTab === 'cardio' && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2.5">
            <Card className="p-3.5">
              <div className="text-[11px] font-medium text-[var(--text-secondary)] truncate">
                {t('progress.cardioDistanceWeek')}
              </div>
              <div className="text-lg font-extrabold tabular-nums text-[var(--text-primary)] mt-1">
                {sevenDayDistanceKm} {t('common.km')}
              </div>
            </Card>

            <Card className="p-3.5">
              <div className="text-[11px] font-medium text-[var(--text-secondary)] truncate">
                {t('progress.cardioMinutesWeek')}
              </div>
              <div className="text-lg font-extrabold tabular-nums text-[var(--text-primary)] mt-1">
                {sevenDayCardioMin} {t('common.min')}
              </div>
            </Card>

            <Card className="p-3.5">
              <div className="text-[11px] font-medium text-[var(--text-secondary)] truncate">
                {t('progress.cardioSessionsWeek')}
              </div>
              <div className="text-lg font-extrabold tabular-nums text-[var(--text-primary)] mt-1">
                {cardioSessions.length}
              </div>
            </Card>
          </div>

          {cardioSessions.length === 0 ? (
            <Card className="p-8 text-center space-y-2">
              <Activity className="w-6 h-6 text-[var(--text-muted)] mx-auto" />
              <p className="text-xs text-[var(--text-secondary)]">
                {t('progress.noCardioYet')}
              </p>
            </Card>
          ) : (
            <Card className="divide-y divide-[var(--border-subtle)] overflow-hidden">
              {cardioSessions.map((c) => (
                <div
                  key={c.id}
                  className="px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[var(--text-primary)] truncate">
                      {c.name}
                    </div>
                    <div className="text-xs text-[var(--text-secondary)] mt-0.5">
                      {formatDate(c.date, language)}
                    </div>
                  </div>
                  <div className="text-xs font-bold tabular-nums text-[var(--status-ok)] shrink-0">
                    {c.distanceKm > 0 ? `${c.distanceKm} ${t('common.km')} · ` : ''}
                    {c.minutes} {t('common.min')}
                  </div>
                </div>
              ))}
            </Card>
          )}
        </div>
      )}

      {/* Honest 1RM Calculator Modal (empty inputs by default, zero fake numbers) */}
      <Modal
        isOpen={isCalcOpen}
        onClose={() => setIsCalcOpen(false)}
        size="md"
        title={t('progress.oneRmCalcTitle')}
        subtitle={t('progress.oneRmCalcHint')}
        footer={
          <Button
            variant="outline"
            size="md"
            className="w-full"
            onClick={() => setIsCalcOpen(false)}
          >
            {t('common.close')}
          </Button>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Input
              label={`${t('progress.colMaxWeight')} (${
                unitPref === 'lb' ? t('common.lb') : t('common.kg')
              })`}
              type="text"
              inputMode="decimal"
              placeholder="60"
              value={calcWeightInput}
              onChange={(e) =>
                setCalcWeightInput(e.target.value.replace(/[^0-9.,]/g, ''))
              }
            />
            <Input
              label={t('activeWorkout.repsCol')}
              type="text"
              inputMode="numeric"
              placeholder="8"
              value={calcRepsInput}
              onChange={(e) =>
                setCalcRepsInput(e.target.value.replace(/[^0-9]/g, ''))
              }
            />
          </div>

          <div className="p-4 rounded-[12px] bg-[var(--bg-well)] border border-[var(--border-subtle)] flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">
              {t('progress.colBest1RM')}
            </span>
            <span className="text-xl font-extrabold tabular-nums text-[var(--accent-primary)]">
              {estimated1RMKg ? formatWeight(estimated1RMKg, unitPref) : '—'}
            </span>
          </div>

          {percentageTable.length > 0 && (
            <div className="rounded-[12px] border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] overflow-hidden">
              {percentageTable.map((row) => (
                <div
                  key={row.pct}
                  className="px-3.5 py-2.5 flex items-center justify-between text-xs tabular-nums bg-[var(--bg-surface)]"
                >
                  <span className="font-bold text-[var(--text-primary)]">{row.pct}%</span>
                  <span className="font-semibold text-[var(--text-primary)]">
                    {formatWeight(row.kg, unitPref)}
                  </span>
                  <span className="text-[var(--text-secondary)]">
                    {row.reps} {t('common.reps')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
};

export default ProgressPage;
