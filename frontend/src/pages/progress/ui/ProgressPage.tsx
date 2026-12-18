import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  TrendingUp,
  Calendar as CalendarIcon,
  Scale,
  ChevronRight,
  Calculator,
  Activity,
  Dumbbell,
  Trophy,
  Flame,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../../shared/api/client.ts';
import { Input } from '../../../shared/ui/input.tsx';
import { Tabs } from '../../../shared/ui/tabs.tsx';
import { formatWeight, kgToLb } from '../../../shared/lib/units.ts';
import { calculateSimpleWorkoutSummary } from '../../../shared/lib/calculations.ts';
import { useAuthStore } from '../../../entities/user/model/authStore.ts';
import { Exercise } from '../../../entities/exercise/model/types.ts';
import { WorkoutHistoryItem } from '../../../entities/workout/model/types.ts';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';
import { usePageSEO } from '../../../shared/lib/seo/usePageSEO.ts';
import { ExerciseProgressionChart } from '../../../features/progress-charts/index.ts';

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

export const ProgressPage: React.FC = () => {
  usePageSEO({ pageKey: 'progress', canonicalPath: '/progress' });
  const navigate = useNavigate();
  const unitPref = useAuthStore((s) => s.unitPreference);
  const { language } = useTranslation();
  const [activeTab, setActiveTab] = useState<string>('tables');
  const [selectedMuscle, setSelectedMuscle] = useState('all');
  const [selectedExerciseId, setSelectedExerciseId] = useState<string | null>(null);

  // Simple 1RM Calculator state
  const [calcWeight, setCalcWeight] = useState<number>(80);
  const [calcReps, setCalcReps] = useState<number>(8);

  const labels = useMemo(() => {
    if (language === 'ru') {
      return {
        title: 'Прогресс и таблицы',
        subtitle: 'Главные показатели, журнал тренировок и личные рекорды в компактных таблицах',
        tabTables: 'Таблицы & PR',
        tabProgression: 'График & 1RM',
        totalWorkouts: 'Тренировки',
        totalTonnage: 'Тоннаж',
        cardioTotal: 'Кардио',
        personalRecords: 'Рекорды (PR)',
        minUnit: 'мин',
        recentWorkoutsTitle: 'Последние тренировки',
        colDate: 'Дата',
        colWorkout: 'Тренировка',
        colType: 'Тип',
        colSets: 'Сеты',
        colResult: 'Тоннаж / Кардио',
        colKcal: 'Ккал',
        typeStrength: 'Силовая',
        typeCardio: 'Кардио',
        typeMixed: 'Микс',
        prTableTitle: 'Таблица личных рекордов (PR)',
        colExercise: 'Упражнение',
        colMaxWeight: 'Макс. вес',
        colBest1RM: '1RM',
        colMaxReps: 'Макс. повт.',
        allMuscles: 'Все',
        chest: 'Грудь',
        back: 'Спина',
        legs: 'Ноги',
        shoulders: 'Плечи',
        arms: 'Руки',
        core: 'Пресс',
        noWorkouts: 'Пока нет завершённых тренировок.',
        noRecords: 'Пока нет записей для выбранного фильтра.',
        progressionTitle: 'Прогрессия по упражнению',
        noHistoryData: 'Пока нет записей по этому упражнению.',
        calcTitle: 'Калькулятор 1RM',
        weightLifted: 'Вес',
        repsCompleted: 'Повторения',
        estimated1RM: 'Расчётный 1RM',
        historyCardTitle: 'История тренировок',
        bodyCardTitle: 'Замеры тела',
      };
    }
    if (language === 'uz') {
      return {
        title: 'Progress va jadvallar',
        subtitle: 'Asosiy ko‘rsatkichlar, mashg‘ulotlar jurnali va shaxsiy rekordlar',
        tabTables: 'Jadvallar & PR',
        tabProgression: 'Grafik & 1RM',
        totalWorkouts: 'Mashg‘ulotlar',
        totalTonnage: 'Tonnaj',
        cardioTotal: 'Kardio',
        personalRecords: 'Rekordlar (PR)',
        minUnit: 'daq',
        recentWorkoutsTitle: 'So‘nggi mashg‘ulotlar',
        colDate: 'Sana',
        colWorkout: 'Mashg‘ulot',
        colType: 'Tur',
        colSets: 'Setlar',
        colResult: 'Tonnaj / Kardio',
        colKcal: 'Kkal',
        typeStrength: 'Kuch',
        typeCardio: 'Kardio',
        typeMixed: 'Aralash',
        prTableTitle: 'Shaxsiy rekordlar jadvali (PR)',
        colExercise: 'Mashq',
        colMaxWeight: 'Maks. vazn',
        colBest1RM: '1RM',
        colMaxReps: 'Maks. takror',
        allMuscles: 'Barchasi',
        chest: 'Ko‘krak',
        back: 'Orqa',
        legs: 'Oyoq',
        shoulders: 'Yelka',
        arms: 'Qo‘l',
        core: 'Press',
        noWorkouts: 'Hali yakunlangan mashg‘ulotlar yo‘q.',
        noRecords: 'Tanlangan filtr bo‘yicha rekordlar yo‘q.',
        progressionTitle: 'Mashq progressiyasi',
        noHistoryData: 'Ushbu mashq bo‘yicha ma’lumot yo‘q.',
        calcTitle: '1RM kalkulyatori',
        weightLifted: 'Vazn',
        repsCompleted: 'Takrorlar',
        estimated1RM: 'Taxminiy 1RM',
        historyCardTitle: 'Mashg‘ulotlar tarixi',
        bodyCardTitle: 'Tana o‘lchovlari',
      };
    }
    return {
      title: 'Progress & Tables',
      subtitle: 'Essential workout metrics, session log, and personal records in clean tables',
      tabTables: 'Tables & PRs',
      tabProgression: 'Chart & 1RM',
      totalWorkouts: 'Workouts',
      totalTonnage: 'Tonnage',
      cardioTotal: 'Cardio',
      personalRecords: 'Records (PR)',
      minUnit: 'min',
      recentWorkoutsTitle: 'Recent Workouts',
      colDate: 'Date',
      colWorkout: 'Workout',
      colType: 'Type',
      colSets: 'Sets',
      colResult: 'Tonnage / Cardio',
      colKcal: 'Kcal',
      typeStrength: 'Strength',
      typeCardio: 'Cardio',
      typeMixed: 'Mixed',
      prTableTitle: 'Personal Records (PR)',
      colExercise: 'Exercise',
      colMaxWeight: 'Max Weight',
      colBest1RM: '1RM',
      colMaxReps: 'Max Reps',
      allMuscles: 'All',
      chest: 'Chest',
      back: 'Back',
      legs: 'Legs',
      shoulders: 'Shoulders',
      arms: 'Arms',
      core: 'Core',
      noWorkouts: 'No completed workouts yet.',
      noRecords: 'No records for the selected filter.',
      progressionTitle: 'Exercise Progression',
      noHistoryData: 'No history yet for this exercise.',
      calcTitle: '1RM Calculator',
      weightLifted: 'Weight',
      repsCompleted: 'Reps',
      estimated1RM: 'Est. 1RM',
      historyCardTitle: 'Workout History',
      bodyCardTitle: 'Body Metrics',
    };
  }, [language]);

  const muscleFilters = useMemo(
    () => [
      { id: 'all', label: labels.allMuscles },
      { id: 'chest', label: labels.chest },
      { id: 'back', label: labels.back },
      { id: 'legs', label: labels.legs },
      { id: 'shoulders', label: labels.shoulders },
      { id: 'arms', label: labels.arms },
      { id: 'core', label: labels.core },
    ],
    [labels]
  );

  const { data: rawRecordGroups } = useQuery<ExerciseRecordGroup[]>({
    queryKey: ['records'],
    queryFn: () => apiClient<ExerciseRecordGroup[]>('/progress/records'),
  });
  const recordGroups = Array.isArray(rawRecordGroups) ? rawRecordGroups : [];

  const { data: workoutsData } = useQuery<{ items: WorkoutHistoryItem[] }>({
    queryKey: ['workouts'],
    queryFn: () => apiClient<{ items: WorkoutHistoryItem[] }>('/workouts?limit=100'),
  });
  const workouts = Array.isArray(workoutsData?.items) ? workoutsData.items : [];

  const { data: rawExercises } = useQuery<Exercise[]>({
    queryKey: ['exercises'],
    queryFn: () => apiClient<Exercise[]>('/exercises'),
  });
  const exercises = Array.isArray(rawExercises) ? rawExercises : [];

  const activeExerciseId =
    selectedExerciseId || (recordGroups[0]?.exercise_id ?? exercises[0]?.id);
  const activeExercise = exercises.find((e) => e.id === activeExerciseId);
  const activeExerciseName = activeExercise?.name || labels.progressionTitle;

  const { data: historyData } = useQuery<ExerciseHistoryResponse>({
    queryKey: ['history', activeExerciseId],
    queryFn: () => apiClient<ExerciseHistoryResponse>(`/progress/history/${activeExerciseId}`),
    enabled: !!activeExerciseId && activeTab === 'progression',
  });

  // Simple, straightforward totals across strength + cardio
  const workoutRows = useMemo(() => {
    return workouts
      .filter((w) => w.status !== 'in_progress' && w.status !== 'cancelled')
      .slice(0, 20)
      .map((w) => {
        const summary = calculateSimpleWorkoutSummary(w.exercises || [], w.duration_seconds || 0);
        return {
          id: w.id,
          name: w.name || 'Workout',
          date: w.started_at ? new Date(w.started_at).toLocaleDateString() : '—',
          summary,
        };
      });
  }, [workouts]);

  const kpiSummary = useMemo(() => {
    let totalTonnageKg = 0;
    let totalCardioMin = 0;
    for (const row of workoutRows) {
      totalTonnageKg += row.summary.totalVolumeKg;
      totalCardioMin += row.summary.cardioMinutes;
    }
    return {
      count: workouts.filter((w) => w.status !== 'in_progress' && w.status !== 'cancelled').length,
      tonnageKg: Math.round(totalTonnageKg),
      cardioMin: Math.round(totalCardioMin),
      prs: recordGroups.length,
    };
  }, [workoutRows, workouts, recordGroups.length]);

  const exerciseMuscleMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const ex of exercises) {
      const m = (ex.primary_muscle || ex.primary_muscle_group || '').toLowerCase();
      if (['quads', 'hamstrings', 'glutes', 'calves', 'legs'].includes(m)) map.set(ex.id, 'legs');
      else if (['biceps', 'triceps', 'forearms', 'arms'].includes(m)) map.set(ex.id, 'arms');
      else map.set(ex.id, m || 'all');
    }
    return map;
  }, [exercises]);

  const filteredRecords = useMemo(() => {
    if (selectedMuscle === 'all') return recordGroups;
    return recordGroups.filter((g) => exerciseMuscleMap.get(g.exercise_id) === selectedMuscle);
  }, [recordGroups, selectedMuscle, exerciseMuscleMap]);

  const estimated1RM = useMemo(() => {
    if (calcReps <= 1 || calcWeight <= 0) return calcWeight;
    return Math.round(calcWeight * (1 + calcReps / 30) * 10) / 10;
  }, [calcWeight, calcReps]);

  const percentageTable = useMemo(() => {
    return [60, 70, 80, 90, 100].map((pct) => ({
      pct,
      kg: Math.round(((estimated1RM * pct) / 100) * 10) / 10,
      reps: pct === 100 ? '1' : pct === 90 ? '3–4' : pct === 80 ? '7–8' : pct === 70 ? '10–12' : '15+',
    }));
  }, [estimated1RM]);

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 pb-28 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">{labels.title}</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">{labels.subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => navigate('/history')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition"
          >
            <CalendarIcon className="w-3.5 h-3.5" />
            {labels.historyCardTitle}
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => navigate('/body')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition"
          >
            <Scale className="w-3.5 h-3.5" />
            {labels.bodyCardTitle}
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 4 Clean KPI Tiles */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4">
          <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <Dumbbell className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
            {labels.totalWorkouts}
          </div>
          <div className="text-2xl font-bold text-[var(--text-primary)] mt-1">{kpiSummary.count}</div>
        </div>
        <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4">
          <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <Flame className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
            {labels.totalTonnage}
          </div>
          <div className="text-2xl font-bold text-[var(--text-primary)] mt-1">
            {kpiSummary.tonnageKg >= 1000
              ? `${(kpiSummary.tonnageKg / 1000).toFixed(1)}t`
              : formatWeight(kpiSummary.tonnageKg, unitPref)}
          </div>
        </div>
        <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4">
          <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <Activity className="w-3.5 h-3.5 text-emerald-400" />
            {labels.cardioTotal}
          </div>
          <div className="text-2xl font-bold text-[var(--text-primary)] mt-1">
            {kpiSummary.cardioMin} {labels.minUnit}
          </div>
        </div>
        <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4">
          <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <Trophy className="w-3.5 h-3.5 text-amber-400" />
            {labels.personalRecords}
          </div>
          <div className="text-2xl font-bold text-[var(--text-primary)] mt-1">{kpiSummary.prs}</div>
        </div>
      </div>

      {/* Simple 2-Tab Switcher */}
      <Tabs
        selectedKey={activeTab}
        onSelectionChange={setActiveTab}
        tabs={[
          { id: 'tables', label: labels.tabTables },
          { id: 'progression', label: labels.tabProgression },
        ]}
      />

      {activeTab === 'tables' ? (
        <div className="space-y-6">
          {/* Table 1: Recent Workouts (Strength + Cardio) */}
          <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                {labels.recentWorkoutsTitle}
              </h2>
            </div>
            {workoutRows.length === 0 ? (
              <div className="p-6 text-center text-sm text-[var(--text-secondary)]">
                {labels.noWorkouts}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[var(--bg-well)] text-xs uppercase tracking-wider text-[var(--text-secondary)]">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">{labels.colDate}</th>
                      <th className="px-4 py-2.5 font-medium">{labels.colWorkout}</th>
                      <th className="px-4 py-2.5 font-medium">{labels.colType}</th>
                      <th className="px-4 py-2.5 font-medium text-right">{labels.colSets}</th>
                      <th className="px-4 py-2.5 font-medium text-right">{labels.colResult}</th>
                      <th className="px-4 py-2.5 font-medium text-right">{labels.colKcal}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {workoutRows.map((row) => (
                      <tr key={row.id} className="hover:bg-[var(--bg-well)]/60 transition">
                        <td className="px-4 py-2.5 text-xs text-[var(--text-secondary)] whitespace-nowrap">
                          {row.date}
                        </td>
                        <td className="px-4 py-2.5 font-medium text-[var(--text-primary)]">
                          {row.name}
                        </td>
                        <td className="px-4 py-2.5">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium ${
                              row.summary.workoutCategory === 'cardio'
                                ? 'bg-emerald-500/15 text-emerald-400'
                                : row.summary.workoutCategory === 'mixed'
                                ? 'bg-amber-500/15 text-amber-400'
                                : 'bg-violet-500/15 text-violet-300'
                            }`}
                          >
                            {row.summary.workoutCategory === 'cardio'
                              ? labels.typeCardio
                              : row.summary.workoutCategory === 'mixed'
                              ? labels.typeMixed
                              : labels.typeStrength}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-[var(--text-secondary)]">
                          {row.summary.completedSets}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums font-medium text-[var(--text-primary)] whitespace-nowrap">
                          {row.summary.cardioMinutes > 0 && row.summary.totalVolumeKg > 0
                            ? `${formatWeight(row.summary.totalVolumeKg, unitPref)} · ${row.summary.cardioMinutes} ${labels.minUnit}`
                            : row.summary.cardioMinutes > 0
                            ? `${row.summary.cardioMinutes} ${labels.minUnit}${row.summary.cardioDistanceKm > 0 ? ` (${row.summary.cardioDistanceKm} km)` : ''}`
                            : formatWeight(row.summary.totalVolumeKg, unitPref)}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-xs text-[var(--text-secondary)]">
                          ~{row.summary.estimatedCalories}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Table 2: Personal Records */}
          <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                {labels.prTableTitle}
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {muscleFilters.map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setSelectedMuscle(f.id)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition ${
                      selectedMuscle === f.id
                        ? 'bg-[var(--accent-primary)] text-white'
                        : 'bg-[var(--bg-well)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
            {filteredRecords.length === 0 ? (
              <div className="p-6 text-center text-sm text-[var(--text-secondary)]">
                {labels.noRecords}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[var(--bg-well)] text-xs uppercase tracking-wider text-[var(--text-secondary)]">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">{labels.colExercise}</th>
                      <th className="px-4 py-2.5 font-medium text-right">{labels.colMaxWeight}</th>
                      <th className="px-4 py-2.5 font-medium text-right">{labels.colBest1RM}</th>
                      <th className="px-4 py-2.5 font-medium text-right">{labels.colMaxReps}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {filteredRecords.map((group) => (
                      <tr
                        key={group.exercise_id}
                        onClick={() => {
                          setSelectedExerciseId(group.exercise_id);
                          setActiveTab('progression');
                        }}
                        className="hover:bg-[var(--bg-well)]/60 cursor-pointer transition"
                      >
                        <td className="px-4 py-2.5 font-medium text-[var(--text-primary)]">
                          {group.exercise_name}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-[var(--text-primary)]">
                          {group.best_weight_kg ? formatWeight(group.best_weight_kg, unitPref) : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-[var(--accent-soft)] font-semibold">
                          {group.best_e1rm_kg ? formatWeight(group.best_e1rm_kg, unitPref) : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-[var(--text-secondary)]">
                          {group.max_reps ?? '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Exercise Progression Chart */}
          <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[var(--accent-primary)]" />
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  {activeExerciseName}
                </h2>
              </div>
              <select
                value={activeExerciseId || ''}
                onChange={(e) => setSelectedExerciseId(e.target.value)}
                className="rounded-lg bg-[var(--bg-well)] border border-[var(--border-subtle)] px-3 py-1.5 text-sm text-[var(--text-primary)]"
              >
                {exercises.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name}
                  </option>
                ))}
              </select>
            </div>
            {historyData?.data_points && historyData.data_points.length > 0 ? (
              <ExerciseProgressionChart
                dataPoints={historyData.data_points}
                exerciseName={activeExerciseName}
                unitPref={unitPref}
              />
            ) : (
              <p className="text-sm text-[var(--text-secondary)] py-8 text-center">
                {labels.noHistoryData}
              </p>
            )}
          </div>

          {/* Simple 1RM Calculator Table */}
          <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4 space-y-4">
            <div className="flex items-center gap-2">
              <Calculator className="w-4 h-4 text-[var(--accent-primary)]" />
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">{labels.calcTitle}</h2>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">
                  {labels.weightLifted} ({unitPref})
                </label>
                <Input
                  type="number"
                  value={calcWeight}
                  onChange={(e) => setCalcWeight(Number(e.target.value) || 0)}
                />
              </div>
              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">
                  {labels.repsCompleted}
                </label>
                <Input
                  type="number"
                  value={calcReps}
                  onChange={(e) => setCalcReps(Math.max(1, Math.min(30, Number(e.target.value) || 1)))}
                />
              </div>
              <div className="rounded-lg bg-[var(--bg-well)] border border-[var(--border-subtle)] px-3 py-2 flex flex-col justify-center">
                <span className="text-xs text-[var(--text-secondary)]">{labels.estimated1RM}</span>
                <span className="text-lg font-bold text-[var(--accent-soft)]">
                  {unitPref === 'lb' ? `${Math.round(kgToLb(estimated1RM))} lb` : `${estimated1RM} kg`}
                </span>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[var(--bg-well)] text-xs text-[var(--text-secondary)]">
                  <tr>
                    <th className="px-3 py-2 text-left">% 1RM</th>
                    <th className="px-3 py-2 text-right">{labels.weightLifted}</th>
                    <th className="px-3 py-2 text-right">{labels.repsCompleted}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {percentageTable.map((row) => (
                    <tr key={row.pct}>
                      <td className="px-3 py-2 font-medium text-[var(--text-primary)]">{row.pct}%</td>
                      <td className="px-3 py-2 text-right tabular-nums text-[var(--text-primary)]">
                        {formatWeight(row.kg, unitPref)}
                      </td>
                      <td className="px-3 py-2 text-right text-[var(--text-secondary)]">{row.reps}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
