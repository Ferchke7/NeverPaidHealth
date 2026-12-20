import React, { useState, useEffect, useMemo } from 'react';
import {
  Scale,
  Trash2,
  Calculator,
  Plus,
  TrendingUp,
  TrendingDown,
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toLocalDateKey, formatDate } from '@/shared/lib/dates.ts';
import { apiClient } from '../../../shared/api/client.ts';
import { Card } from '../../../shared/ui/card.tsx';
import { Button } from '../../../shared/ui/button.tsx';
import { Input } from '../../../shared/ui/input.tsx';
import { Modal } from '../../../shared/ui/modal.tsx';
import { formatWeight, lbToKg, kgToLb } from '../../../shared/lib/units.ts';
import {
  calculateBMI,
  getBMICategory,
  calculateBMR,
  calculateTDEE,
  calculateMacroSplit,
} from '../../../shared/lib/calculations.ts';
import { useAuthStore } from '../../../entities/user/model/authStore.ts';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';
import { usePageSEO } from '../../../shared/lib/seo/usePageSEO.ts';
import {
  BodyWeightTrendChart,
  BodyChartMode,
} from '../../../features/progress-charts/ui/BodyWeightTrendChart.tsx';

interface BodyLog {
  id: string;
  log_date: string;
  weight_kg: number;
  body_fat_percentage?: number | null;
  waist_cm?: number | null;
  chest_cm?: number | null;
  arms_cm?: number | null;
  thighs_cm?: number | null;
  calves_cm?: number | null;
  neck_cm?: number | null;
  calculated_bmi?: number | null;
}

interface BodyTrendPoint {
  date: string;
  weight_kg: number;
  sma_7day_kg: number;
}

interface BodyTrendResponse {
  current_weight_kg: number;
  current_7day_sma_kg: number;
  delta_7day_kg?: number | null;
  delta_30day_kg?: number | null;
  delta_90day_kg?: number | null;
  trend_points: BodyTrendPoint[];
}

export const BodyPage: React.FC = () => {
  usePageSEO({ pageKey: 'body', canonicalPath: '/body' });
  const { t, language } = useTranslation();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const unitPref = useAuthStore((s) => s.unitPreference);
  const updateUserStats = useAuthStore((s) => s.updateUserStats);

  const [chartMode, setChartMode] = useState<BodyChartMode>('weight');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isGoalsModalOpen, setIsGoalsModalOpen] = useState(false);
  const [logPendingDelete, setLogPendingDelete] = useState<BodyLog | null>(null);

  // Add Log form state (NO fake 180cm / 78kg defaults!)
  const todayStr = toLocalDateKey(new Date());
  const [logDate, setLogDate] = useState(todayStr);
  const [weightInput, setWeightInput] = useState('');
  const [heightCm, setHeightCm] = useState<string>(() => {
    const saved =
      user?.height_cm || Number(localStorage.getItem('np_saved_height_cm') || 0);
    return saved > 0 ? String(saved) : '';
  });
  const [bodyFat, setBodyFat] = useState('');
  const [waistCm, setWaistCm] = useState('');
  const [chestCm, setChestCm] = useState('');
  const [thighsCm, setThighsCm] = useState('');
  const [armsCm, setArmsCm] = useState('');
  const [neckCm, setNeckCm] = useState('');
  const [error, setError] = useState<string | null>(null);

  const { data: trend } = useQuery<BodyTrendResponse>({
    queryKey: ['body-trend'],
    queryFn: () => apiClient<BodyTrendResponse>('/body/trend'),
  });

  const { data: rawLogs, isLoading: isLoadingLogs } = useQuery<BodyLog[]>({
    queryKey: ['body-logs'],
    queryFn: () => apiClient<BodyLog[]>('/body/logs'),
  });
  const logs = Array.isArray(rawLogs) ? rawLogs : [];

  useEffect(() => {
    if (user?.height_cm && user.height_cm > 0 && !heightCm) {
      setHeightCm(String(user.height_cm));
    }
  }, [user?.height_cm, heightCm]);

  // Honest current weight: only non-zero if user actually logged a weight!
  const currentWeightKg =
    (trend?.current_weight_kg && trend.current_weight_kg > 0
      ? trend.current_weight_kg
      : 0) ||
    (logs[0]?.weight_kg && logs[0].weight_kg > 0 ? logs[0].weight_kg : 0) ||
    (user?.weight_kg && user.weight_kg > 0 ? user.weight_kg : 0);

  // Honest target weight: NO fake 75 kg fallback!
  const storedTargetKg =
    (user?.target_weight_kg && user.target_weight_kg > 0
      ? user.target_weight_kg
      : 0) || Number(localStorage.getItem('np_target_weight_kg') || 0);

  // Goals & TDEE Modal state (empty unless user has real saved values!)
  const [goalTargetWeightInput, setGoalTargetWeightInput] = useState<string>(() => {
    if (storedTargetKg <= 0) return '';
    const v = unitPref === 'lb' ? kgToLb(storedTargetKg) : storedTargetKg;
    return String(Number(v.toFixed(1)));
  });
  const [goalHeightInput, setGoalHeightInput] = useState<string>(() => {
    const h =
      user?.height_cm || Number(localStorage.getItem('np_saved_height_cm') || 0);
    return h > 0 ? String(h) : '';
  });
  const [goalAgeInput, setGoalAgeInput] = useState<string>(() => {
    if (user?.age && user.age > 0) return String(user.age);
    if (user?.birth_year) {
      return String(Math.max(12, new Date().getFullYear() - user.birth_year));
    }
    return localStorage.getItem('np_age_years') || '';
  });
  const [goalGender, setGoalGender] = useState<'male' | 'female'>(
    user?.gender === 'female' ? 'female' : 'male'
  );
  const [dietGoal, setDietGoal] = useState<'cut' | 'maintain' | 'bulk'>(() => {
    const saved = user?.diet_goal || localStorage.getItem('np_diet_goal');
    if (saved === 'cut' || saved === 'maintain' || saved === 'bulk') return saved;
    return 'maintain';
  });

  useEffect(() => {
    if (storedTargetKg > 0) {
      const v = unitPref === 'lb' ? kgToLb(storedTargetKg) : storedTargetKg;
      setGoalTargetWeightInput(String(Number(v.toFixed(1))));
    }
  }, [storedTargetKg, unitPref]);

  const parsedTargetRaw = parseFloat(goalTargetWeightInput.replace(',', '.')) || 0;
  const activeTargetWeightKg =
    parsedTargetRaw > 0
      ? unitPref === 'lb'
        ? lbToKg(parsedTargetRaw)
        : parsedTargetRaw
      : storedTargetKg;

  const currentHeightNum =
    parseFloat(heightCm || goalHeightInput) || user?.height_cm || 0;
  const currentBMI =
    currentWeightKg > 0 && currentHeightNum > 0
      ? calculateBMI(currentWeightKg, currentHeightNum)
      : 0;

  // Live TDEE preview inside Goals modal when weight, height, and age are known
  const tdeePreview = useMemo(() => {
    const h = parseFloat(goalHeightInput) || 0;
    const a = parseInt(goalAgeInput, 10) || 0;
    if (currentWeightKg <= 0 || h <= 0 || a <= 0) return null;
    const bmr = calculateBMR(currentWeightKg, h, a, goalGender);
    const tdee = calculateTDEE(bmr, 1.55);
    const targetKcal =
      dietGoal === 'cut'
        ? Math.max(1200, tdee - 400)
        : dietGoal === 'bulk'
        ? tdee + 300
        : tdee;
    const split = calculateMacroSplit(currentWeightKg, targetKcal, dietGoal);
    return { tdee, targetKcal, ...split };
  }, [currentWeightKg, goalHeightInput, goalAgeInput, goalGender, dietGoal]);

  // Add Log Mutation
  const logMutation = useMutation({
    mutationFn: async () => {
      const parsedWeight = parseFloat(weightInput.replace(',', '.'));
      if (isNaN(parsedWeight) || parsedWeight <= 0) {
        throw new Error(t('body.logWeightBtn'));
      }

      const weightKg = unitPref === 'lb' ? lbToKg(parsedWeight) : parsedWeight;
      const heightNum = heightCm ? parseFloat(heightCm) : undefined;

      localStorage.setItem('np_current_weight_kg', weightKg.toString());
      if (heightNum && heightNum > 0) {
        localStorage.setItem('np_saved_height_cm', heightNum.toString());
        updateUserStats({ height_cm: heightNum, weight_kg: weightKg });
      } else {
        updateUserStats({ weight_kg: weightKg });
      }

      return apiClient('/body/logs', {
        method: 'POST',
        body: JSON.stringify({
          log_date: logDate,
          weight_kg: weightKg,
          height_cm: heightNum,
          body_fat_percentage: bodyFat
            ? parseFloat(bodyFat.replace(',', '.'))
            : undefined,
          waist_cm: waistCm ? parseFloat(waistCm.replace(',', '.')) : undefined,
          chest_cm: chestCm ? parseFloat(chestCm.replace(',', '.')) : undefined,
          thighs_cm: thighsCm ? parseFloat(thighsCm.replace(',', '.')) : undefined,
          arms_cm: armsCm ? parseFloat(armsCm.replace(',', '.')) : undefined,
          neck_cm: neckCm ? parseFloat(neckCm.replace(',', '.')) : undefined,
        }),
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['body-trend'] });
      void queryClient.invalidateQueries({ queryKey: ['body-logs'] });
      void queryClient.invalidateQueries({ queryKey: ['coach-insights'] });
      setWeightInput('');
      setBodyFat('');
      setWaistCm('');
      setChestCm('');
      setThighsCm('');
      setArmsCm('');
      setNeckCm('');
      setError(null);
      setIsAddModalOpen(false);
    },
    onError: (err: any) => {
      setError(err.message || t('common.error'));
    },
  });

  // Delete Log Mutation
  const deleteMutation = useMutation({
    mutationFn: (date: string) =>
      apiClient(`/body/logs/${date}`, { method: 'DELETE' }),
    onSuccess: () => {
      setLogPendingDelete(null);
      void queryClient.invalidateQueries({ queryKey: ['body-trend'] });
      void queryClient.invalidateQueries({ queryKey: ['body-logs'] });
      void queryClient.invalidateQueries({ queryKey: ['coach-insights'] });
    },
  });

  // Persist Body Goals & Calculated Macros to Backend via PUT /profile/me!
  const saveGoalsMutation = useMutation({
    mutationFn: async (applyCalculatedMacros: boolean) => {
      const h = parseFloat(goalHeightInput) || undefined;
      const a = parseInt(goalAgeInput, 10) || undefined;
      const twRaw = parseFloat(goalTargetWeightInput.replace(',', '.')) || 0;
      const twKg =
        twRaw > 0 ? (unitPref === 'lb' ? lbToKg(twRaw) : twRaw) : undefined;

      if (twKg) localStorage.setItem('np_target_weight_kg', String(twKg));
      if (h) {
        localStorage.setItem('np_saved_height_cm', String(h));
        setHeightCm(String(h));
      }
      if (a) localStorage.setItem('np_age_years', String(a));
      localStorage.setItem('np_diet_goal', dietGoal);

      const profilePayload: Record<string, unknown> = {
        display_name: user?.display_name || undefined,
        height_cm: h,
        age: a,
        gender: goalGender,
        target_weight_kg: twKg,
      };

      if (applyCalculatedMacros && tdeePreview) {
        profilePayload.calorie_target = tdeePreview.targetKcal;
        profilePayload.protein_target_g = tdeePreview.proteinG;
        profilePayload.carbs_target_g = tdeePreview.carbG;
        profilePayload.fat_target_g = tdeePreview.fatG;

        localStorage.setItem(
          'np_nutrition_target_calories',
          String(tdeePreview.targetKcal)
        );
        localStorage.setItem(
          'np_nutrition_target_protein_g',
          String(tdeePreview.proteinG)
        );
        localStorage.setItem(
          'np_nutrition_target_carbs_g',
          String(tdeePreview.carbG)
        );
        localStorage.setItem('np_nutrition_target_fat_g', String(tdeePreview.fatG));
      }

      try {
        await apiClient.put('/profile/me', profilePayload);
      } catch {
        // Local persistence still succeeds offline
      }

      updateUserStats({
        height_cm: h ?? user?.height_cm,
        age: a ?? user?.age,
        gender: goalGender,
        target_weight_kg: twKg ?? user?.target_weight_kg,
        diet_goal: dietGoal,
        ...(applyCalculatedMacros && tdeePreview
          ? {
              calorie_target: tdeePreview.targetKcal,
              target_calories: tdeePreview.targetKcal,
              protein_target_g: tdeePreview.proteinG,
              target_protein_g: tdeePreview.proteinG,
              carbs_target_g: tdeePreview.carbG,
              target_carbs_g: tdeePreview.carbG,
              fat_target_g: tdeePreview.fatG,
              target_fat_g: tdeePreview.fatG,
            }
          : {}),
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['nutrition'] });
      void queryClient.invalidateQueries({ queryKey: ['body-trend'] });
      void queryClient.invalidateQueries({ queryKey: ['coach-insights'] });
      setIsGoalsModalOpen(false);
    },
  });

  return (
    <div className="space-y-4">
      {/* Compact Header */}
      <header className="flex items-center justify-between gap-2">
        <h1 className="text-[22px] sm:text-2xl font-extrabold tracking-tight text-[var(--text-primary)] truncate">
          {t('body.title')}
        </h1>

        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsGoalsModalOpen(true)}
          >
            <Calculator className="w-4 h-4 text-[var(--accent-primary)]" />
            <span>{t('body.targetWeight')}</span>
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => setIsAddModalOpen(true)}
          >
            <Plus className="w-4 h-4" />
            <span>{t('common.add')}</span>
          </Button>
        </div>
      </header>

      {/* Honest 3-Column KPI Strip (hidden when brand new with 0 logs and 0 target!) */}
      {(logs.length > 0 || activeTargetWeightKg > 0) && (
      <div className="grid grid-cols-3 gap-2.5">
        <Card className="p-3.5">
          <div className="text-[11px] font-medium text-[var(--text-secondary)] truncate">
            {t('body.currentWeight')}
          </div>
          <div className="text-lg sm:text-xl font-extrabold tabular-nums text-[var(--text-primary)] mt-1">
            {currentWeightKg > 0 ? formatWeight(currentWeightKg, unitPref) : '—'}
          </div>
          {trend?.delta_30day_kg != null && currentWeightKg > 0 && (
            <div className="text-[11px] text-[var(--text-secondary)] tabular-nums inline-flex items-center gap-1 mt-0.5">
              {trend.delta_30day_kg < 0 ? (
                <TrendingDown className="w-3 h-3 text-[var(--status-ok)]" />
              ) : trend.delta_30day_kg > 0 ? (
                <TrendingUp className="w-3 h-3 text-[var(--status-warn)]" />
              ) : null}
              <span>
                {trend.delta_30day_kg > 0 ? '+' : ''}
                {formatWeight(trend.delta_30day_kg, unitPref)}
              </span>
            </div>
          )}
        </Card>

        <Card className="p-3.5">
          <div className="text-[11px] font-medium text-[var(--text-secondary)] truncate">
            {t('body.targetWeight')}
          </div>
          <div className="text-lg sm:text-xl font-extrabold tabular-nums text-[var(--accent-primary)] mt-1">
            {activeTargetWeightKg > 0
              ? formatWeight(activeTargetWeightKg, unitPref)
              : '—'}
          </div>
          {currentBMI > 0 && (
            <div className="text-[11px] text-[var(--text-secondary)] tabular-nums mt-0.5 truncate">
              BMI {currentBMI.toFixed(1)} · {getBMICategory(currentBMI).label}
            </div>
          )}
        </Card>

        <Card className="p-3.5">
          <div className="text-[11px] font-medium text-[var(--text-secondary)] truncate">
            {t('body.sma7Label')}
          </div>
          <div className="text-lg sm:text-xl font-extrabold tabular-nums text-[var(--text-primary)] mt-1">
            {trend?.current_7day_sma_kg && trend.current_7day_sma_kg > 0
              ? formatWeight(trend.current_7day_sma_kg, unitPref)
              : '—'}
          </div>
        </Card>
      </div>
      )}

      {/* Chart or Empty State */}
      {logs.length === 0 && !isLoadingLogs ? (
        <Card className="p-8 text-center space-y-3">
          <div className="w-11 h-11 rounded-[12px] bg-[var(--bg-well)] border border-[var(--border-subtle)] flex items-center justify-center mx-auto text-[var(--accent-primary)]">
            <Scale className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              {t('body.noLogsEmptyDesc')}
            </h2>
          </div>
          <Button
            variant="primary"
            size="md"
            onClick={() => setIsAddModalOpen(true)}
          >
            <Plus className="w-4 h-4" />
            <span>{t('body.addLogTitle')}</span>
          </Button>
        </Card>
      ) : (
        <>
          <BodyWeightTrendChart
            trendPoints={trend?.trend_points || []}
            logs={logs}
            targetWeightKg={activeTargetWeightKg > 0 ? activeTargetWeightKg : undefined}
            unitPref={unitPref}
            mode={chartMode}
            onModeChange={setChartMode}
          />

          {/* Recent Logs List */}
          <section className="space-y-2.5">
            <h2 className="text-sm font-bold text-[var(--text-secondary)]">
              {t('body.recentLogs')} ({logs.length})
            </h2>

            <Card className="divide-y divide-[var(--border-subtle)] overflow-hidden">
              {logs.map((log) => (
                <div
                  key={log.id || log.log_date}
                  className="px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-extrabold tabular-nums text-[var(--text-primary)]">
                        {formatWeight(log.weight_kg, unitPref)}
                      </span>
                      <span className="text-xs text-[var(--text-secondary)]">
                        · {formatDate(log.log_date, language)}
                      </span>
                    </div>

                    {(log.body_fat_percentage ||
                      log.waist_cm ||
                      log.chest_cm ||
                      log.arms_cm ||
                      log.thighs_cm) && (
                      <div className="flex flex-wrap gap-x-2.5 gap-y-0.5 text-xs text-[var(--text-secondary)] tabular-nums">
                        {log.body_fat_percentage ? (
                          <span>BF {log.body_fat_percentage}%</span>
                        ) : null}
                        {log.waist_cm ? (
                          <span>
                            {t('body.waistCm').split(',')[0]} {log.waist_cm}
                          </span>
                        ) : null}
                        {log.chest_cm ? (
                          <span>
                            {t('body.chestCm').split(',')[0]} {log.chest_cm}
                          </span>
                        ) : null}
                        {log.arms_cm ? (
                          <span>
                            {t('body.armsCm').split(',')[0]} {log.arms_cm}
                          </span>
                        ) : null}
                        {log.thighs_cm ? (
                          <span>
                            {t('body.hipsCm').split(',')[0]} {log.thighs_cm}
                          </span>
                        ) : null}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setLogPendingDelete(log)}
                    className="w-10 h-10 rounded-[10px] hover:bg-[var(--status-err-bg)] text-[var(--text-muted)] hover:text-[var(--status-err)] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                    aria-label={t('common.delete')}
                    title={t('common.delete')}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </Card>
          </section>
        </>
      )}

      {/* Add Measurement Modal */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        size="md"
        title={t('body.addLogTitle')}
        footer={
          <>
            <Button
              variant="outline"
              size="md"
              onClick={() => setIsAddModalOpen(false)}
            >
              {t('common.cancel')}
            </Button>
            <Button
              variant="primary"
              size="md"
              isLoading={logMutation.isPending}
              disabled={!weightInput.trim()}
              onClick={() => logMutation.mutate()}
            >
              {t('body.saveLog')}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {error && (
            <div className="p-3 rounded-[10px] bg-[var(--status-err-bg)] border border-[var(--status-err)]/30 text-xs text-[var(--status-err)]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              type="date"
              label={t('body.dateLabel')}
              value={logDate}
              onChange={(e) => setLogDate(e.target.value)}
            />
            <Input
              type="text"
              inputMode="decimal"
              label={`${t('bmi.weight')} (${
                unitPref === 'lb' ? t('common.lb') : t('common.kg')
              })`}
              placeholder="0.0"
              value={weightInput}
              onChange={(e) =>
                setWeightInput(e.target.value.replace(/[^0-9.,]/g, ''))
              }
            />
            <Input
              type="text"
              inputMode="numeric"
              label={t('profile.heightCm')}
              placeholder="—"
              value={heightCm}
              onChange={(e) => setHeightCm(e.target.value.replace(/[^0-9]/g, ''))}
            />
          </div>

          <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
            <p className="text-xs font-semibold text-[var(--text-secondary)]">
              {t('body.optionalGirths')}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <Input
                type="text"
                inputMode="decimal"
                label={t('body.waistCm')}
                placeholder="—"
                value={waistCm}
                onChange={(e) =>
                  setWaistCm(e.target.value.replace(/[^0-9.,]/g, ''))
                }
              />
              <Input
                type="text"
                inputMode="decimal"
                label={t('body.chestCm')}
                placeholder="—"
                value={chestCm}
                onChange={(e) =>
                  setChestCm(e.target.value.replace(/[^0-9.,]/g, ''))
                }
              />
              <Input
                type="text"
                inputMode="decimal"
                label={t('body.armsCm')}
                placeholder="—"
                value={armsCm}
                onChange={(e) =>
                  setArmsCm(e.target.value.replace(/[^0-9.,]/g, ''))
                }
              />
              <Input
                type="text"
                inputMode="decimal"
                label={t('body.hipsCm')}
                placeholder="—"
                value={thighsCm}
                onChange={(e) =>
                  setThighsCm(e.target.value.replace(/[^0-9.,]/g, ''))
                }
              />
              <Input
                type="text"
                inputMode="decimal"
                label={t('body.neckCm')}
                placeholder="—"
                value={neckCm}
                onChange={(e) =>
                  setNeckCm(e.target.value.replace(/[^0-9.,]/g, ''))
                }
              />
              <Input
                type="text"
                inputMode="decimal"
                label={t('body.bodyFat')}
                placeholder="—"
                value={bodyFat}
                onChange={(e) =>
                  setBodyFat(e.target.value.replace(/[^0-9.,]/g, ''))
                }
              />
            </div>
          </div>
        </div>
      </Modal>

      {/* Goals & TDEE Modal (Persists to PUT /profile/me!) */}
      <Modal
        isOpen={isGoalsModalOpen}
        onClose={() => setIsGoalsModalOpen(false)}
        size="md"
        title={t('body.targetWeight')}
        footer={
          <div className="w-full flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="md"
              onClick={() => setIsGoalsModalOpen(false)}
            >
              {t('common.cancel')}
            </Button>
            <Button
              variant="primary"
              size="md"
              className="flex-1"
              isLoading={saveGoalsMutation.isPending}
              onClick={() => saveGoalsMutation.mutate(Boolean(tdeePreview))}
            >
              {t('common.save')}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2.5">
            <Input
              type="text"
              inputMode="decimal"
              label={`${t('body.targetWeight')} (${
                unitPref === 'lb' ? t('common.lb') : t('common.kg')
              })`}
              placeholder="—"
              value={goalTargetWeightInput}
              onChange={(e) =>
                setGoalTargetWeightInput(e.target.value.replace(/[^0-9.,]/g, ''))
              }
            />
            <Input
              type="text"
              inputMode="numeric"
              label={t('profile.heightCm')}
              placeholder="—"
              value={goalHeightInput}
              onChange={(e) =>
                setGoalHeightInput(e.target.value.replace(/[^0-9]/g, ''))
              }
            />
            <Input
              type="text"
              inputMode="numeric"
              label={t('profile.ageYears')}
              placeholder="—"
              value={goalAgeInput}
              onChange={(e) =>
                setGoalAgeInput(e.target.value.replace(/[^0-9]/g, ''))
              }
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            {(['male', 'female'] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGoalGender(g)}
                className={`h-10 rounded-[10px] border text-xs font-semibold cursor-pointer transition-colors ${
                  goalGender === g
                    ? 'bg-[var(--accent-muted)] border-[var(--accent-primary)]/40 text-[var(--accent-primary)]'
                    : 'bg-[var(--bg-well)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                {g === 'male' ? t('bmi.male') : t('bmi.female')}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {(['cut', 'maintain', 'bulk'] as const).map((goal) => (
              <button
                key={goal}
                type="button"
                onClick={() => setDietGoal(goal)}
                className={`h-10 px-2 rounded-[10px] border text-xs font-semibold cursor-pointer transition-colors truncate ${
                  dietGoal === goal
                    ? 'bg-[var(--cta-bg)] border-[var(--cta-bg)] text-[var(--cta-fg)]'
                    : 'bg-[var(--bg-well)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                {t(`bmi.goal${goal.charAt(0).toUpperCase() + goal.slice(1)}`)}
              </button>
            ))}
          </div>

          {tdeePreview && (
            <div className="p-3.5 rounded-[12px] bg-[var(--bg-well)] border border-[var(--border-subtle)] space-y-1.5 text-xs tabular-nums">
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-secondary)]">TDEE</span>
                <strong className="text-[var(--text-primary)]">
                  {tdeePreview.tdee} {t('nutrition.kcalUnit')}
                </strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-secondary)]">
                  {t('nutrition.target')}
                </span>
                <strong className="text-[var(--accent-primary)]">
                  {tdeePreview.targetKcal} {t('nutrition.kcalUnit')} ·{' '}
                  {t('nutrition.macroInitialP')} {tdeePreview.proteinG} /{' '}
                  {t('nutrition.macroInitialC')} {tdeePreview.carbG} /{' '}
                  {t('nutrition.macroInitialF')} {tdeePreview.fatG}
                </strong>
              </div>
            </div>
          )}
        </div>
      </Modal>

      {/* Delete Body Log Confirmation Modal */}
      <Modal
        isOpen={Boolean(logPendingDelete)}
        onClose={() => setLogPendingDelete(null)}
        size="sm"
        title={t('body.deleteLogConfirmTitle')}
        footer={
          <>
            <Button
              variant="outline"
              size="md"
              onClick={() => setLogPendingDelete(null)}
            >
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              size="md"
              isLoading={deleteMutation.isPending}
              onClick={() => {
                if (logPendingDelete) {
                  deleteMutation.mutate(logPendingDelete.log_date);
                }
              }}
            >
              {t('common.delete')}
            </Button>
          </>
        }
      >
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
          {t('body.deleteLogConfirmDesc', {
            date: logPendingDelete
              ? formatDate(logPendingDelete.log_date, language)
              : '',
          })}
        </p>
      </Modal>
    </div>
  );
};

export default BodyPage;
