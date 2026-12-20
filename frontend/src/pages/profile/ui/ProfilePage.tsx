import React, { useState } from 'react';
import {
  Download,
  LogOut,
  CheckCircle2,
  MessageSquare,
  Shield,
  ChevronRight,
  Clock,
  Scale,
  Target,
  Dumbbell,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/entities/user/model/authStore.ts';
import { apiClient } from '@/shared/api/client.ts';
import { Card, Badge, Button, Input, Switch, Modal } from '@/shared/ui';
import { UserAvatar } from '@/entities/user/ui/UserAvatar.tsx';
import { LanguageSwitchToggle } from '@/features/switch-language/ui/LanguageSwitchToggle.tsx';
import { ThemeToggle } from '@/features/switch-theme/ui/ThemeToggle.tsx';
import { PWAInstallButton } from '@/features/pwa-install/ui/PWAInstallButton.tsx';
import { FeedbackModal } from '@/features/feedback/ui/FeedbackModal.tsx';
import { formatDuration } from '@/shared/lib/dates.ts';
import { useTranslation } from '@/shared/lib/i18n/i18n.ts';
import { usePageSEO } from '@/shared/lib/seo/usePageSEO.ts';

interface ProfilePageProps {
  onNavigateToBody?: () => void;
}

const BAR_WEIGHT_STORAGE_KEY = 'np_user_bar_weight_kg';

export const ProfilePage: React.FC<ProfilePageProps> = ({ onNavigateToBody }) => {
  usePageSEO({ pageKey: 'profile', canonicalPath: '/profile' });
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const authProvider = useAuthStore((s) => s.authProvider);
  const logout = useAuthStore((s) => s.logout);
  const setUnitPreference = useAuthStore((s) => s.setUnitPreference);
  const updateUserStats = useAuthStore((s) => s.updateUserStats);
  const { t } = useTranslation();

  // Modal states for clean grouped rows
  const [activeSheet, setActiveSheet] = useState<
    'units' | 'timer' | 'goals' | null
  >(null);
  const [isFeedbackModalOpen, setIsFeedbackModalOpen] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Editable profile & preferences state (NO fake 75kg / 180cm / 26 defaults!)
  const [displayName, setDisplayName] = useState(user?.display_name || '');
  const [unitPref, setUnitPref] = useState<'kg' | 'lb'>(
    user?.unit_preference || 'kg'
  );
  const [barWeightKg, setBarWeightKg] = useState<number>(() => {
    const parsed = Number(localStorage.getItem(BAR_WEIGHT_STORAGE_KEY));
    return parsed === 15 || parsed === 10 ? parsed : 20;
  });
  const [defaultRestSecs, setDefaultRestSecs] = useState<number>(() => {
    return Number(localStorage.getItem('np_default_rest_secs') || '90');
  });
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    return localStorage.getItem('np_sound_enabled') !== 'false';
  });

  const [profileTargetCalories, setProfileTargetCalories] = useState<string>(() => {
    const val =
      user?.calorie_target ||
      user?.target_calories ||
      localStorage.getItem('np_nutrition_target_calories') ||
      '';
    return val ? String(val) : '';
  });
  const [profileTargetProtein, setProfileTargetProtein] = useState<string>(() => {
    const val =
      user?.protein_target_g ||
      user?.target_protein_g ||
      localStorage.getItem('np_nutrition_target_protein_g') ||
      '';
    return val ? String(val) : '';
  });
  const [profileTargetCarbs, setProfileTargetCarbs] = useState<string>(() => {
    const val =
      user?.carbs_target_g ||
      user?.target_carbs_g ||
      localStorage.getItem('np_nutrition_target_carbs_g') ||
      '';
    return val ? String(val) : '';
  });
  const [profileTargetFat, setProfileTargetFat] = useState<string>(() => {
    const val =
      user?.fat_target_g ||
      user?.target_fat_g ||
      localStorage.getItem('np_nutrition_target_fat_g') ||
      '';
    return val ? String(val) : '';
  });
  const [waterGoalInput, setWaterGoalInput] = useState<string>(() => {
    const val =
      user?.water_goal_ml ||
      localStorage.getItem('np_nutrition_target_water_ml') ||
      '2500';
    return String(val);
  });
  const [targetWeightKgInput, setTargetWeightKgInput] = useState<string>(() => {
    const val =
      user?.target_weight_kg || localStorage.getItem('np_target_weight_kg') || '';
    return val ? String(val) : '';
  });
  const [heightCmInput, setHeightCmInput] = useState<string>(() => {
    const val =
      user?.height_cm || localStorage.getItem('np_saved_height_cm') || '';
    return val ? String(val) : '';
  });
  const [ageYearsInput, setAgeYearsInput] = useState<string>(() => {
    if (user?.age && user.age > 0) return String(user.age);
    if (user?.birth_year) {
      return String(Math.max(12, new Date().getFullYear() - user.birth_year));
    }
    return localStorage.getItem('np_age_years') || '';
  });

  const { data: workoutsData } = useQuery<{ items: any[] }>({
    queryKey: ['workouts'],
    queryFn: () => apiClient.get('/workouts?limit=100'),
  });

  const { data: recordsData } = useQuery<any[]>({
    queryKey: ['records'],
    queryFn: () => apiClient.get('/progress/records'),
  });

  const updateUnitMutation = useMutation({
    mutationFn: async (unit: 'kg' | 'lb') => {
      setUnitPreference(unit);
      return apiClient.put('/profile/unit-preference', { unit_preference: unit });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries();
    },
  });

  // Wire PUT /profile/me so athlete metrics & macro goals persist to PostgreSQL!
  const saveProfileMutation = useMutation({
    mutationFn: async () => {
      const parsedCal = parseInt(profileTargetCalories, 10) || undefined;
      const parsedP = parseFloat(profileTargetProtein.replace(',', '.')) || undefined;
      const parsedC = parseFloat(profileTargetCarbs.replace(',', '.')) || undefined;
      const parsedF = parseFloat(profileTargetFat.replace(',', '.')) || undefined;
      const parsedWater = parseInt(waterGoalInput, 10) || 2500;
      const parsedTargetWeight =
        parseFloat(targetWeightKgInput.replace(',', '.')) || undefined;
      const parsedHeight = parseFloat(heightCmInput.replace(',', '.')) || undefined;
      const parsedAge = parseInt(ageYearsInput, 10) || undefined;

      if (parsedCal) {
        localStorage.setItem('np_nutrition_target_calories', String(parsedCal));
      }
      if (parsedP !== undefined) {
        localStorage.setItem('np_nutrition_target_protein_g', String(parsedP));
      }
      if (parsedC !== undefined) {
        localStorage.setItem('np_nutrition_target_carbs_g', String(parsedC));
      }
      if (parsedF !== undefined) {
        localStorage.setItem('np_nutrition_target_fat_g', String(parsedF));
      }
      localStorage.setItem('np_nutrition_target_water_ml', String(parsedWater));

      if (parsedTargetWeight) {
        localStorage.setItem('np_target_weight_kg', String(parsedTargetWeight));
      }
      if (parsedHeight) {
        localStorage.setItem('np_saved_height_cm', String(parsedHeight));
      }
      if (parsedAge) {
        localStorage.setItem('np_age_years', String(parsedAge));
      }

      const payload = {
        display_name: displayName.trim() || user?.display_name || undefined,
        height_cm: parsedHeight,
        age: parsedAge,
        target_weight_kg: parsedTargetWeight,
        calorie_target: parsedCal,
        protein_target_g: parsedP,
        carbs_target_g: parsedC,
        fat_target_g: parsedF,
        water_goal_ml: parsedWater,
      };

      try {
        await apiClient.put('/profile/me', payload);
      } catch {
        // Offline local update still preserved
      }

      updateUserStats({
        display_name: displayName.trim() || user?.display_name || '',
        height_cm: parsedHeight ?? user?.height_cm,
        age: parsedAge ?? user?.age,
        target_weight_kg: parsedTargetWeight ?? user?.target_weight_kg,
        calorie_target: parsedCal ?? user?.calorie_target,
        target_calories: parsedCal ?? user?.target_calories,
        protein_target_g: parsedP ?? user?.protein_target_g,
        target_protein_g: parsedP ?? user?.target_protein_g,
        carbs_target_g: parsedC ?? user?.carbs_target_g,
        target_carbs_g: parsedC ?? user?.target_carbs_g,
        fat_target_g: parsedF ?? user?.fat_target_g,
        target_fat_g: parsedF ?? user?.target_fat_g,
        water_goal_ml: parsedWater,
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['nutrition'] });
      void queryClient.invalidateQueries({ queryKey: ['body-trend'] });
      void queryClient.invalidateQueries({ queryKey: ['coach-insights'] });
      setActiveSheet(null);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2500);
    },
  });

  const handleExportData = () => {
    const exportObject = {
      user,
      export_date: new Date().toISOString(),
      workouts: workoutsData?.items || [],
      records: recordsData || [],
    };
    const dataStr =
      'data:text/json;charset=utf-8,' +
      encodeURIComponent(JSON.stringify(exportObject, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute(
      'download',
      `duda_backup_${new Date().toISOString().slice(0, 10)}.json`
    );
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const macroP = parseFloat(profileTargetProtein.replace(',', '.')) || 0;
  const macroC = parseFloat(profileTargetCarbs.replace(',', '.')) || 0;
  const macroF = parseFloat(profileTargetFat.replace(',', '.')) || 0;
  const formulaKcal = Math.round(macroP * 4 + macroC * 4 + macroF * 9);

  const isGoogleUser =
    authProvider === 'google' || user?.auth_provider === 'google';

  return (
    <div className="space-y-4">
      {/* Page Title */}
      <header className="flex items-center justify-between gap-2">
        <h1 className="text-[22px] sm:text-2xl font-extrabold tracking-tight text-[var(--text-primary)] truncate">
          {t('profile.title')}
        </h1>

        {saveSuccess && (
          <Badge variant="success" size="md">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{t('profile.savedSuccess')}</span>
          </Badge>
        )}
      </header>

      {/* ONE Single Identity Card (zero duplicate identity card!) */}
      <Card className="p-4 sm:p-5 flex items-center justify-between gap-3.5">
        <div className="flex items-center gap-3.5 min-w-0">
          <UserAvatar
            user={user}
            size="lg"
            className="w-14 h-14 text-lg shrink-0"
          />
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-extrabold text-[var(--text-primary)] truncate">
              {displayName || user?.display_name || t('profile.athleteFallback')}
            </h2>
            {user?.email && (
              <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                {user.email}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2 mt-1.5">
              {isGoogleUser && (
                <Badge variant="brand" size="sm">
                  <Shield className="w-3 h-3" />
                  <span>{t('profile.googleAuth')}</span>
                </Badge>
              )}
              {user?.created_at && (
                <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                  {t('profile.joinedSince')}{' '}
                  {new Date(user.created_at).getFullYear()}
                </span>
              )}
            </div>
          </div>
        </div>

        <Button
          variant="outline"
          size="xs"
          onClick={() => setActiveSheet('goals')}
          className="shrink-0"
        >
          {t('common.edit')}
        </Button>
      </Card>

      {/* Group 1: Training & Nutrition Settings Rows */}
      <section className="space-y-2">
        <h3 className="text-xs font-bold text-[var(--text-secondary)] px-1">
          {t('profile.workoutsCard')}
        </h3>

        <Card className="divide-y divide-[var(--border-subtle)] overflow-hidden">
          <button
            type="button"
            onClick={() => setActiveSheet('units')}
            className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[var(--bg-well)]/60 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Dumbbell className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
              <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                {t('profile.unitsAndBarRow')}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] tabular-nums shrink-0">
              <span>
                {unitPref === 'lb' ? t('common.lb') : t('common.kg')} · {barWeightKg}{' '}
                {t('common.kg')}
              </span>
              <ChevronRight className="w-4 h-4 text-[var(--text-muted)]" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveSheet('timer')}
            className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[var(--bg-well)]/60 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Clock className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
              <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                {t('profile.restTimerRow')}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] tabular-nums shrink-0">
              <span>
                {formatDuration(defaultRestSecs)} ·{' '}
                {soundEnabled
                  ? t('profile.soundOnShort')
                  : t('profile.soundOffShort')}
              </span>
              <ChevronRight className="w-4 h-4 text-[var(--text-muted)]" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveSheet('goals')}
            className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[var(--bg-well)]/60 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Target className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
              <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                {t('profile.goalsAndMetricsRow')}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] tabular-nums shrink-0">
              <span>
                {profileTargetCalories
                  ? `${profileTargetCalories} ${t('nutrition.kcalUnit')}`
                  : '—'}
              </span>
              <ChevronRight className="w-4 h-4 text-[var(--text-muted)]" />
            </div>
          </button>

          <button
            type="button"
            onClick={() =>
              onNavigateToBody ? onNavigateToBody() : navigate('/body')
            }
            className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[var(--bg-well)]/60 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Scale className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
              <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                {t('nav.body')}
              </span>
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
          </button>
        </Card>
      </section>

      {/* Group 2: Appearance, Language, Export, Feedback & PWA */}
      <section className="space-y-2">
        <h3 className="text-xs font-bold text-[var(--text-secondary)] px-1">
          {t('profile.dataAndApp')}
        </h3>

        <Card className="divide-y divide-[var(--border-subtle)] overflow-hidden">
          <div className="min-h-[54px] px-4 py-2.5 flex items-center justify-between gap-3">
            <span className="text-sm font-semibold text-[var(--text-primary)]">
              {t('profile.languagePreference')}
            </span>
            <LanguageSwitchToggle variant="dropdown" />
          </div>

          <div className="min-h-[54px] px-4 py-2.5 flex items-center justify-between gap-3">
            <span className="text-sm font-semibold text-[var(--text-primary)]">
              {t('profile.appearanceLabel')}
            </span>
            <div className="w-44">
              <ThemeToggle variant="segmented" />
            </div>
          </div>

          <button
            type="button"
            onClick={handleExportData}
            className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[var(--bg-well)]/60 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Download className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
              <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                {t('profile.exportJsonTitle')}
              </span>
            </div>
            <span className="text-xs font-semibold text-[var(--accent-primary)] shrink-0">
              {t('profile.exportJsonBtn')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setIsFeedbackModalOpen(true)}
            className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[var(--bg-well)]/60 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <MessageSquare className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
              <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                {t('profile.feedbackTitle')}
              </span>
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
          </button>
        </Card>

        {/* Renders strictly ONLY when canInstall === true */}
        <PWAInstallButton variant="card" />
      </section>

      {/* Sign Out Button */}
      <div className="pt-1">
        <Button
          type="button"
          variant="outline"
          size="md"
          className="w-full text-[var(--status-err)] border-[var(--status-err)]/30 hover:bg-[var(--status-err-bg)]"
          onClick={() => setConfirmSignOut(true)}
        >
          <LogOut className="w-4 h-4" />
          <span>{t('profile.signOutTrigger')}</span>
        </Button>
      </div>

      {/* Sheet 1: Units & Bar Weight */}
      <Modal
        isOpen={activeSheet === 'units'}
        onClose={() => setActiveSheet(null)}
        size="sm"
        title={t('profile.unitsAndBarRow')}
        footer={
          <Button
            variant="primary"
            size="md"
            className="w-full"
            onClick={() => setActiveSheet(null)}
          >
            {t('summary.done')}
          </Button>
        }
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[var(--text-secondary)]">
              {t('profile.unitPreference')}
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(['kg', 'lb'] as const).map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => {
                    setUnitPref(u);
                    updateUnitMutation.mutate(u);
                  }}
                  className={`min-h-[44px] px-3 rounded-[10px] border text-xs font-semibold transition-colors cursor-pointer ${
                    unitPref === u
                      ? 'bg-[var(--cta-bg)] border-[var(--cta-bg)] text-[var(--cta-fg)]'
                      : 'bg-[var(--bg-well)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  {u === 'kg' ? t('profile.metricKg') : t('profile.imperialLb')}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[var(--text-secondary)]">
              {t('activeWorkout.barWeightLabel')}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[20, 15, 10].map((bw) => (
                <button
                  key={bw}
                  type="button"
                  onClick={() => {
                    setBarWeightKg(bw);
                    try {
                      localStorage.setItem(BAR_WEIGHT_STORAGE_KEY, String(bw));
                    } catch {
                      // ignore
                    }
                  }}
                  className={`min-h-[44px] rounded-[10px] border text-xs font-bold tabular-nums transition-colors cursor-pointer ${
                    barWeightKg === bw
                      ? 'bg-[var(--accent-muted)] border-[var(--accent-primary)]/40 text-[var(--accent-primary)]'
                      : 'bg-[var(--bg-well)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  {bw} {t('common.kg')}
                </button>
              ))}
            </div>
          </div>
        </div>
      </Modal>

      {/* Sheet 2: Rest Timer & Sound */}
      <Modal
        isOpen={activeSheet === 'timer'}
        onClose={() => setActiveSheet(null)}
        size="sm"
        title={t('profile.restTimerRow')}
        footer={
          <Button
            variant="primary"
            size="md"
            className="w-full"
            onClick={() => {
              localStorage.setItem(
                'np_default_rest_secs',
                String(defaultRestSecs)
              );
              localStorage.setItem('np_sound_enabled', String(soundEnabled));
              setActiveSheet(null);
            }}
          >
            {t('common.save')}
          </Button>
        }
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[var(--text-secondary)]">
              {t('profile.defaultRestTimer')}
            </label>
            <div className="grid grid-cols-5 gap-1.5">
              {[30, 60, 90, 120, 180].map((secs) => (
                <button
                  key={secs}
                  type="button"
                  onClick={() => setDefaultRestSecs(secs)}
                  className={`min-h-[44px] rounded-[10px] text-xs tabular-nums font-bold border transition-colors cursor-pointer ${
                    defaultRestSecs === secs
                      ? 'bg-[var(--cta-bg)] border-[var(--cta-bg)] text-[var(--cta-fg)]'
                      : 'bg-[var(--bg-well)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  {secs}
                  {t('common.sec').slice(0, 1)}
                </button>
              ))}
            </div>
          </div>

          <div className="p-3.5 rounded-[12px] bg-[var(--bg-well)] border border-[var(--border-subtle)] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-bold text-[var(--text-primary)]">
                {t('profile.soundLabel')}
              </div>
              <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                {t('profile.soundDesc')}
              </div>
            </div>
            <Switch isSelected={soundEnabled} onValueChange={setSoundEnabled} />
          </div>
        </div>
      </Modal>

      {/* Sheet 3: Athlete Metrics & Nutrition Goals (Persists to PUT /profile/me!) */}
      <Modal
        isOpen={activeSheet === 'goals'}
        onClose={() => setActiveSheet(null)}
        size="lg"
        title={t('profile.goalsAndMetricsRow')}
        footer={
          <>
            <Button
              variant="outline"
              size="md"
              onClick={() => setActiveSheet(null)}
            >
              {t('common.cancel')}
            </Button>
            <Button
              variant="primary"
              size="md"
              isLoading={saveProfileMutation.isPending}
              onClick={() => saveProfileMutation.mutate()}
            >
              {t('common.save')}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input
            label={t('profile.displayNameLabel')}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder={t('profile.displayNamePlaceholder')}
          />

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <Input
              type="text"
              inputMode="numeric"
              label={t('profile.caloriesKcal')}
              placeholder="2200"
              value={profileTargetCalories}
              onChange={(e) =>
                setProfileTargetCalories(e.target.value.replace(/[^0-9]/g, ''))
              }
            />
            <Input
              type="text"
              inputMode="decimal"
              label={t('profile.proteinG')}
              placeholder="160"
              value={profileTargetProtein}
              onChange={(e) =>
                setProfileTargetProtein(e.target.value.replace(/[^0-9.,]/g, ''))
              }
            />
            <Input
              type="text"
              inputMode="decimal"
              label={t('profile.carbsG')}
              placeholder="240"
              value={profileTargetCarbs}
              onChange={(e) =>
                setProfileTargetCarbs(e.target.value.replace(/[^0-9.,]/g, ''))
              }
            />
            <Input
              type="text"
              inputMode="decimal"
              label={t('profile.fatG')}
              placeholder="70"
              value={profileTargetFat}
              onChange={(e) =>
                setProfileTargetFat(e.target.value.replace(/[^0-9.,]/g, ''))
              }
            />
          </div>

          {formulaKcal > 0 && (
            <div className="px-3 py-2 rounded-[10px] bg-[var(--bg-well)] border border-[var(--border-subtle)] flex items-center justify-between gap-2 text-xs tabular-nums">
              <span className="text-[var(--text-secondary)]">
                {Math.round(macroP)}×4 + {Math.round(macroC)}×4 +{' '}
                {Math.round(macroF)}×9 ={' '}
                <strong className="text-[var(--text-primary)]">
                  {formulaKcal} {t('nutrition.kcalUnit')}
                </strong>
              </span>
              {String(formulaKcal) !== profileTargetCalories && (
                <button
                  type="button"
                  onClick={() => setProfileTargetCalories(String(formulaKcal))}
                  className="text-xs font-semibold text-[var(--accent-primary)] hover:underline cursor-pointer"
                >
                  = {formulaKcal}
                </button>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <Input
              type="text"
              inputMode="decimal"
              label={t('profile.targetWeightKg')}
              placeholder="—"
              value={targetWeightKgInput}
              onChange={(e) =>
                setTargetWeightKgInput(e.target.value.replace(/[^0-9.,]/g, ''))
              }
            />
            <Input
              type="text"
              inputMode="numeric"
              label={t('profile.heightCm')}
              placeholder="—"
              value={heightCmInput}
              onChange={(e) =>
                setHeightCmInput(e.target.value.replace(/[^0-9]/g, ''))
              }
            />
            <Input
              type="text"
              inputMode="numeric"
              label={t('profile.ageYears')}
              placeholder="—"
              value={ageYearsInput}
              onChange={(e) =>
                setAgeYearsInput(e.target.value.replace(/[^0-9]/g, ''))
              }
            />
            <Input
              type="text"
              inputMode="numeric"
              label={`${t('nutrition.waterTitle')} (${t('nutrition.mlUnit')})`}
              placeholder="2500"
              value={waterGoalInput}
              onChange={(e) =>
                setWaterGoalInput(e.target.value.replace(/[^0-9]/g, ''))
              }
            />
          </div>
        </div>
      </Modal>

      {/* Sign Out Confirmation Modal */}
      <Modal
        isOpen={confirmSignOut}
        onClose={() => setConfirmSignOut(false)}
        size="sm"
        title={t('profile.signOutPromptTitle')}
        footer={
          <>
            <Button
              variant="outline"
              size="md"
              onClick={() => setConfirmSignOut(false)}
            >
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              size="md"
              onClick={() => void logout()}
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{t('profile.signOutBtn')}</span>
            </Button>
          </>
        }
      >
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
          {t('profile.signOutPromptDesc')}
        </p>
      </Modal>

      <FeedbackModal
        isOpen={isFeedbackModalOpen}
        onClose={() => setIsFeedbackModalOpen(false)}
      />
    </div>
  );
};

export default ProfilePage;
