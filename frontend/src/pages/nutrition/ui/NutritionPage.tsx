import React, { useMemo, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Camera,
  Trash2,
  Sparkles,
  CheckCircle2,
  Upload,
  Utensils,
  AlertTriangle,
  RefreshCw,
  Droplets,
  Pencil,
  Copy,
  RotateCcw,
  Plus,
  Calendar,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { readNutritionNumber } from '@/entities/nutrition';
import { toLocalDateKey, formatDate } from '@/shared/lib/dates.ts';
import { apiClient } from '../../../shared/api/client.ts';
import {
  Card,
  Badge,
  Button,
  Input,
  Textarea,
  Modal,
  Tabs,
  ProgressBar,
} from '../../../shared/ui/index.ts';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';
import { usePageSEO } from '../../../shared/lib/seo/usePageSEO.ts';
import { useAuthStore } from '../../../entities/user/model/authStore.ts';
import {
  SmartPhotoPickerModal,
  CompressedPhoto,
} from '../../../shared/ui/photo-picker/SmartPhotoPickerModal.tsx';

interface MealItem {
  name: string;
  portion: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

interface MealAnalysisResult {
  meal_name: string;
  visual_description?: string;
  items: MealItem[];
  total_calories: number;
  total_protein_g: number;
  total_carbs_g: number;
  total_fat_g: number;
  confidence: string;
  health_score: number;
  advice: string;
}

interface MealLog {
  id: string;
  user_id: string;
  meal_type: string;
  name: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  photo_url?: string;
  items?: MealItem[];
  logged_at: string;
}

interface WaterLogResponse {
  date: string;
  water_ml: number;
  goal_ml: number;
}

interface DailyNutritionSummary {
  date: string;
  total_calories: number;
  total_protein_g: number;
  total_carbs_g: number;
  total_fat_g: number;
  target_calories: number;
  target_protein_g: number;
  target_carbs_g: number;
  target_fat_g: number;
  water_ml?: number;
  water_goal_ml?: number;
  meals: MealLog[];
}

function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (y && m && d) return new Date(y, m - 1, d);
  return new Date();
}

function formatGramOneDecimal(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, value) : 0;
  const rounded = Math.round(safe * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export const NutritionPage: React.FC = () => {
  usePageSEO({ pageKey: 'nutrition', canonicalPath: '/nutrition' });
  const { t, language } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  const todayKey = toLocalDateKey(new Date());
  const [selectedDate, setSelectedDate] = useState(() => todayKey);
  const [isDateModalOpen, setIsDateModalOpen] = useState(false);
  const [isLogModalOpen, setIsLogModalOpen] = useState(false);
  const [isPhotoPickerOpen, setIsPhotoPickerOpen] = useState(false);
  const [isWaterResetConfirmOpen, setIsWaterResetConfirmOpen] = useState(false);
  const [mealPendingDelete, setMealPendingDelete] = useState<MealLog | null>(null);
  const [openMenuMealId, setOpenMenuMealId] = useState<string | null>(null);

  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const waterStorageKey = user?.id
    ? `np_water_${user.id}_${selectedDate}`
    : `np_water_${selectedDate}`;

  const readLocalWater = (key: string): number => {
    try {
      const stored = Number(localStorage.getItem(key) || '0');
      return Number.isFinite(stored) ? Math.max(0, stored) : 0;
    } catch {
      return 0;
    }
  };

  const [waterMl, setWaterMl] = useState<number>(() => readLocalWater(waterStorageKey));

  // Modal Log / Edit Draft State
  const [activeLogTab, setActiveLogTab] = useState<'photo' | 'text' | 'manual'>('photo');
  const [selectedMealType, setSelectedMealType] = useState<string>('lunch');

  const [textDescription, setTextDescription] = useState('');
  const [textResult, setTextResult] = useState<MealAnalysisResult | null>(null);

  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [scanNotes, setScanNotes] = useState('');
  const [scanResult, setScanResult] = useState<MealAnalysisResult | null>(null);

  const [editingMealId, setEditingMealId] = useState<string | null>(null);
  const [editingMealLoggedAt, setEditingMealLoggedAt] = useState<string | null>(null);
  const [isAiDraftEstimate, setIsAiDraftEstimate] = useState(false);
  const [draftItems, setDraftItems] = useState<MealItem[]>([]);
  const [editMealName, setEditMealName] = useState('');
  const [editCalories, setEditCalories] = useState('');
  const [editProtein, setEditProtein] = useState('');
  const [editCarbs, setEditCarbs] = useState('');
  const [editFat, setEditFat] = useState('');

  // Format selectedDate accurately (never hardcoded to new Date()!)
  const formattedSelectedDate = useMemo(
    () => formatDate(selectedDate, language),
    [selectedDate, language]
  );

  // Fetch day's nutrition summary
  const { data: summary, isLoading } = useQuery<DailyNutritionSummary>({
    queryKey: ['nutrition', 'day', user?.id, selectedDate, timezone],
    queryFn: () =>
      apiClient.get(
        `/nutrition/today?${new URLSearchParams({ date: selectedDate, timezone })}`
      ),
  });

  // Fetch day's water from backend + sync local fallback
  const { data: remoteWater } = useQuery<WaterLogResponse>({
    queryKey: ['nutrition', 'water', user?.id, selectedDate],
    queryFn: () =>
      apiClient.get<WaterLogResponse>(
        `/nutrition/water?${new URLSearchParams({ date: selectedDate })}`
      ),
    enabled: isAuthenticated,
  });

  useEffect(() => {
    if (typeof remoteWater?.water_ml === 'number') {
      setWaterMl(Math.max(0, remoteWater.water_ml));
      try {
        localStorage.setItem(waterStorageKey, String(Math.max(0, remoteWater.water_ml)));
      } catch {
        // ignore
      }
    } else if (typeof summary?.water_ml === 'number') {
      setWaterMl(Math.max(0, summary.water_ml));
    } else {
      setWaterMl(readLocalWater(waterStorageKey));
    }
  }, [remoteWater?.water_ml, summary?.water_ml, waterStorageKey]);

  const targetWaterMl =
    user?.water_goal_ml ||
    remoteWater?.goal_ml ||
    summary?.water_goal_ml ||
    Number(localStorage.getItem('np_nutrition_target_water_ml')) ||
    2500;

  const waterMutation = useMutation({
    mutationFn: (nextWaterMl: number) =>
      apiClient.put<WaterLogResponse>('/nutrition/water', {
        date: selectedDate,
        water_ml: nextWaterMl,
        goal_ml: targetWaterMl,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['nutrition', 'water', user?.id, selectedDate],
      });
    },
  });

  const updateWater = (nextWaterMl: number) => {
    const clamped = Math.max(0, Math.round(nextWaterMl));
    setWaterMl(clamped);
    try {
      localStorage.setItem(waterStorageKey, String(clamped));
    } catch {
      // ignore
    }
    if (isAuthenticated) {
      waterMutation.mutate(clamped);
    }
  };

  // Clear stale draft macro fields before starting a fresh AI run (preserving user's input text/notes!)
  const clearDraftFieldsBeforeAI = () => {
    setScanResult(null);
    setTextResult(null);
    setDraftItems([]);
    setEditMealName('');
    setEditCalories('');
    setEditProtein('');
    setEditCarbs('');
    setEditFat('');
    setIsAiDraftEstimate(false);
  };

  const resetAllDraft = () => {
    setEditingMealId(null);
    setEditingMealLoggedAt(null);
    setSelectedImage(null);
    setScanNotes('');
    setTextDescription('');
    clearDraftFieldsBeforeAI();
    analyzeMutation.reset();
    analyzeTextMutation.reset();
    saveMealMutation.reset();
  };

  // Analyze Photo Mutation
  const analyzeMutation = useMutation({
    mutationFn: (data: { image_base64: string; notes?: string; language?: string }) =>
      apiClient.post<MealAnalysisResult>('/nutrition/analyze-photo', {
        ...data,
        language,
      }),
    onSuccess: (data) => {
      setScanResult(data);
      setIsAiDraftEstimate(true);
      setDraftItems(data.items || []);
      setEditMealName(data.meal_name || '');
      setEditCalories(String(Math.round(data.total_calories || 0)));
      setEditProtein(formatGramOneDecimal(data.total_protein_g || 0));
      setEditCarbs(formatGramOneDecimal(data.total_carbs_g || 0));
      setEditFat(formatGramOneDecimal(data.total_fat_g || 0));
    },
  });

  // Analyze Text Mutation
  const analyzeTextMutation = useMutation({
    mutationFn: (data: { description: string; language?: string }) =>
      apiClient.post<MealAnalysisResult>('/nutrition/estimate-text', {
        ...data,
        language,
      }),
    onSuccess: (data) => {
      setTextResult(data);
      setIsAiDraftEstimate(true);
      setDraftItems(data.items || []);
      setEditMealName(data.meal_name || '');
      setEditCalories(String(Math.round(data.total_calories || 0)));
      setEditProtein(formatGramOneDecimal(data.total_protein_g || 0));
      setEditCarbs(formatGramOneDecimal(data.total_carbs_g || 0));
      setEditFat(formatGramOneDecimal(data.total_fat_g || 0));
    },
  });

  // Save / Update Meal Mutation (uses PUT /nutrition/meals/{id} when editing!)
  const saveMealMutation = useMutation({
    mutationFn: async (params: { id?: string | null; payload: Partial<MealLog> }) => {
      if (params.id) {
        try {
          return await apiClient.put<MealLog>(
            `/nutrition/meals/${params.id}`,
            params.payload
          );
        } catch {
          // Safe fallback if backend instance lacks PUT
          const created = await apiClient.post<MealLog>(
            '/nutrition/meals',
            params.payload
          );
          await apiClient.delete(`/nutrition/meals/${params.id}`);
          return created;
        }
      }
      return apiClient.post<MealLog>('/nutrition/meals', params.payload);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['nutrition'] });
      void queryClient.invalidateQueries({ queryKey: ['coach-insights'] });
      setIsLogModalOpen(false);
      resetAllDraft();
    },
  });

  // Delete Meal Mutation
  const deleteMealMutation = useMutation({
    mutationFn: (mealId: string) => apiClient.delete(`/nutrition/meals/${mealId}`),
    onSuccess: () => {
      setMealPendingDelete(null);
      void queryClient.invalidateQueries({ queryKey: ['nutrition'] });
      void queryClient.invalidateQueries({ queryKey: ['coach-insights'] });
    },
  });

  const handlePhotoCaptured = (photo: CompressedPhoto) => {
    setEditingMealId(null);
    setEditingMealLoggedAt(null);
    setSelectedImage(photo.dataUrl);
    clearDraftFieldsBeforeAI();
    setActiveLogTab('photo');
    setIsLogModalOpen(true);

    analyzeMutation.mutate({
      image_base64: photo.dataUrl,
      notes: scanNotes,
      language,
    });
  };

  const handleOpenAddModal = (initialTab: 'photo' | 'text' | 'manual' = 'photo') => {
    resetAllDraft();
    setActiveLogTab(initialTab);
    setIsLogModalOpen(true);
  };

  const handleEditMeal = (meal: MealLog) => {
    resetAllDraft();
    setEditingMealId(meal.id);
    setEditingMealLoggedAt(meal.logged_at || null);
    setSelectedMealType(meal.meal_type || 'lunch');
    setSelectedImage(meal.photo_url || null);
    setDraftItems(meal.items || []);
    setEditMealName(meal.name);
    setEditCalories(String(meal.calories));
    setEditProtein(formatGramOneDecimal(meal.protein_g));
    setEditCarbs(formatGramOneDecimal(meal.carbs_g));
    setEditFat(formatGramOneDecimal(meal.fat_g));
    setActiveLogTab('manual');
    setIsLogModalOpen(true);
  };

  const buildLoggedAtForSelectedDate = (): string => {
    if (selectedDate === todayKey) {
      return new Date().toISOString();
    }
    const now = new Date();
    const d = parseLocalDate(selectedDate);
    d.setHours(now.getHours(), now.getMinutes(), 0, 0);
    return d.toISOString();
  };

  const handleSaveMeal = () => {
    const manual = activeLogTab === 'manual';
    const result = manual ? null : activeLogTab === 'photo' ? scanResult : textResult;
    const mealName = editMealName.trim() || result?.meal_name || t('nutrition.logMeal');
    const cals = Math.round(
      readNutritionNumber(editCalories, manual ? 0 : result?.total_calories)
    );
    const protein = Number(
      readNutritionNumber(editProtein, manual ? 0 : result?.total_protein_g).toFixed(1)
    );
    const carbs = Number(
      readNutritionNumber(editCarbs, manual ? 0 : result?.total_carbs_g).toFixed(1)
    );
    const fat = Number(
      readNutritionNumber(editFat, manual ? 0 : result?.total_fat_g).toFixed(1)
    );

    const itemsToSave =
      draftItems.length > 0
        ? draftItems
        : activeLogTab === 'photo'
        ? scanResult?.items || []
        : activeLogTab === 'text'
        ? textResult?.items || []
        : [];

    saveMealMutation.mutate({
      id: editingMealId,
      payload: {
        logged_at: editingMealLoggedAt || buildLoggedAtForSelectedDate(),
        meal_type: selectedMealType,
        name: mealName,
        calories: cals,
        protein_g: protein,
        carbs_g: carbs,
        fat_g: fat,
        photo_url: selectedImage || undefined,
        items: itemsToSave,
      },
    });
  };

  // Nutrition Targets & Custom Goal Detection
  const customStoredCals = Number(localStorage.getItem('np_nutrition_target_calories')) || 0;
  const hasCustomGoal = Boolean(
    (user?.calorie_target && user.calorie_target > 0) ||
      (user?.target_calories && user.target_calories > 0) ||
      customStoredCals > 0
  );

  const targetCals =
    user?.calorie_target ||
    user?.target_calories ||
    customStoredCals ||
    summary?.target_calories ||
    2500;

  const targetProtein =
    user?.protein_target_g ||
    user?.target_protein_g ||
    Number(localStorage.getItem('np_nutrition_target_protein_g')) ||
    summary?.target_protein_g ||
    170;

  const targetCarbs =
    user?.carbs_target_g ||
    user?.target_carbs_g ||
    Number(localStorage.getItem('np_nutrition_target_carbs_g')) ||
    summary?.target_carbs_g ||
    280;

  const targetFat =
    user?.fat_target_g ||
    user?.target_fat_g ||
    Number(localStorage.getItem('np_nutrition_target_fat_g')) ||
    summary?.target_fat_g ||
    70;

  const totalCals = Math.round(summary?.total_calories || 0);
  const remCals = targetCals - totalCals;
  const isOverCals = remCals < 0;
  const calsBarPct =
    targetCals > 0 ? Math.min(100, Math.round((totalCals / targetCals) * 100)) : 0;

  const totalProtein = Number((summary?.total_protein_g || 0).toFixed(1));
  const proteinBarPct =
    targetProtein > 0
      ? Math.min(100, Math.round((totalProtein / targetProtein) * 100))
      : 0;

  const totalCarbs = Number((summary?.total_carbs_g || 0).toFixed(1));
  const carbsBarPct =
    targetCarbs > 0 ? Math.min(100, Math.round((totalCarbs / targetCarbs) * 100)) : 0;

  const totalFat = Number((summary?.total_fat_g || 0).toFixed(1));
  const fatBarPct =
    targetFat > 0 ? Math.min(100, Math.round((totalFat / targetFat) * 100)) : 0;

  const waterPct =
    targetWaterMl > 0 ? Math.min(100, Math.round((waterMl / targetWaterMl) * 100)) : 0;

  const foodPresets = [
    { label: t('nutrition.presetPlov'), val: t('nutrition.presetPlovVal') },
    { label: t('nutrition.presetChicken'), val: t('nutrition.presetChickenVal') },
    { label: t('nutrition.presetEggs'), val: t('nutrition.presetEggsVal') },
    { label: t('nutrition.presetOatmeal'), val: t('nutrition.presetOatmealVal') },
    { label: t('nutrition.presetCottage'), val: t('nutrition.presetCottageVal') },
  ];

  const activeResult =
    activeLogTab === 'photo'
      ? scanResult
      : activeLogTab === 'text'
      ? textResult
      : null;

  // Explicit 0 kcal or 0 g is valid!
  const hasDraftValues =
    editMealName.trim().length > 0 ||
    editCalories.trim() !== '' ||
    editProtein.trim() !== '' ||
    editCarbs.trim() !== '' ||
    editFat.trim() !== '' ||
    Boolean(activeResult);

  // Chronological meals list
  const mealsList = useMemo(() => {
    const raw = Array.isArray(summary?.meals) ? summary.meals : [];
    return [...raw].sort(
      (a, b) => new Date(a.logged_at).getTime() - new Date(b.logged_at).getTime()
    );
  }, [summary?.meals]);

  const shiftDate = (days: number) => {
    const d = parseLocalDate(selectedDate);
    d.setDate(d.getDate() + days);
    setSelectedDate(toLocalDateKey(d));
  };

  return (
    <div className="space-y-4">
      {/* Shared Compact Date Header */}
      <header className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-[22px] sm:text-2xl font-extrabold tracking-tight text-[var(--text-primary)] truncate">
            {t('nutrition.title')}
          </h1>
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)] mt-0.5">
            <button
              type="button"
              onClick={() => shiftDate(-1)}
              className="w-6 h-6 -ml-1 rounded-[6px] hover:bg-[var(--bg-well)] flex items-center justify-center cursor-pointer"
              aria-label={t('todo.prevDay')}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setIsDateModalOpen(true)}
              className="font-semibold hover:text-[var(--accent-primary)] cursor-pointer"
            >
              {selectedDate === todayKey
                ? `${t('todo.today')} · ${formattedSelectedDate}`
                : formattedSelectedDate}
            </button>
            <button
              type="button"
              onClick={() => shiftDate(1)}
              className="w-6 h-6 rounded-[6px] hover:bg-[var(--bg-well)] flex items-center justify-center cursor-pointer"
              aria-label={t('todo.nextDay')}
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            variant="outline"
            size="sm"
            isIconOnly
            onClick={() => setIsDateModalOpen(true)}
            title={t('nutrition.selectedDate')}
            aria-label={t('nutrition.selectedDate')}
          >
            <Calendar className="w-4 h-4" />
          </Button>
        </div>
      </header>

      {/* ONE Unified Calorie & Macro Summary Card (no duplicate 4-tile grid!) */}
      <Card className="p-4 sm:p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div
              className={`text-xs font-semibold ${
                isOverCals ? 'text-[var(--status-err)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              {isOverCals
                ? t('nutrition.overTargetBy', { kcal: Math.abs(remCals) })
                : t('nutrition.remainingForDay')}
            </div>

            <div
              className={`text-3xl font-extrabold tracking-tight tabular-nums leading-none mt-1 ${
                isOverCals ? 'text-[var(--status-err)]' : 'text-[var(--text-primary)]'
              }`}
            >
              {isOverCals ? `+${Math.abs(remCals)}` : remCals}{' '}
              <span className="text-sm font-semibold text-[var(--text-secondary)]">
                {t('nutrition.kcalUnit')}
              </span>
            </div>
          </div>

          <div className="text-right tabular-nums">
            <div className="text-xs text-[var(--text-secondary)]">
              {t('nutrition.consumed')}
            </div>
            <div className="text-sm font-bold text-[var(--text-primary)] mt-0.5">
              {totalCals} / {targetCals} {t('nutrition.kcalUnit')}
            </div>
          </div>
        </div>

        <ProgressBar
          value={calsBarPct}
          color={isOverCals ? 'danger' : 'brand'}
        />

        {/* 3 Clean Macro Bars with 0.1g Precision */}
        <div className="grid grid-cols-3 gap-3 pt-1">
          {[
            {
              key: 'protein',
              label: t('nutrition.protein'),
              current: formatGramOneDecimal(totalProtein),
              target: formatGramOneDecimal(targetProtein),
              pct: proteinBarPct,
              over: false,
            },
            {
              key: 'carbs',
              label: t('nutrition.carbs'),
              current: formatGramOneDecimal(totalCarbs),
              target: formatGramOneDecimal(targetCarbs),
              pct: carbsBarPct,
              over: totalCarbs > targetCarbs,
            },
            {
              key: 'fat',
              label: t('nutrition.fat'),
              current: formatGramOneDecimal(totalFat),
              target: formatGramOneDecimal(targetFat),
              pct: fatBarPct,
              over: totalFat > targetFat,
            },
          ].map((m) => (
            <div key={m.key} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--text-secondary)] truncate">
                  {m.label}
                </span>
              </div>
              <div className="text-xs font-bold tabular-nums text-[var(--text-primary)]">
                {m.current}
                <span className="font-normal text-[var(--text-muted)]">
                  /{m.target} {t('nutrition.gramUnit')}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[var(--bg-well)] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    m.over ? 'bg-[var(--status-warn)]' : 'bg-[var(--accent-primary)]'
                  }`}
                  style={{ width: `${m.pct}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        {!hasCustomGoal && (
          <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
            <span className="text-xs text-[var(--text-muted)]">
              {t('nutrition.target')}: {targetCals} {t('nutrition.kcalUnit')}
            </span>
            <button
              type="button"
              onClick={() => navigate('/profile')}
              className="text-xs font-semibold text-[var(--accent-primary)] hover:underline cursor-pointer"
            >
              {t('nutrition.setupGoalLink')} ›
            </button>
          </div>
        )}
      </Card>

      {/* Primary Action Row: Add Meal + Quick Camera */}
      <div className="grid grid-cols-[1fr_auto] gap-2.5">
        <Button
          variant="primary"
          size="md"
          onClick={() => handleOpenAddModal('manual')}
        >
          <Plus className="w-4 h-4" />
          <span>{t('nutrition.addMealSheetTitle')}</span>
        </Button>

        <Button
          variant="outline"
          size="md"
          onClick={() => {
            resetAllDraft();
            setIsPhotoPickerOpen(true);
          }}
        >
          <Camera className="w-4 h-4 text-[var(--accent-primary)]" />
          <span>{t('nutrition.byPhoto')}</span>
        </Button>
      </div>

      {/* Chronological Meals List */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-[var(--text-secondary)]">
            {t('nutrition.mealsToday')}
          </h2>
          {mealsList.length > 0 && (
            <span className="text-xs font-semibold tabular-nums text-[var(--text-muted)]">
              {mealsList.length}
            </span>
          )}
        </div>

        {isLoading ? (
          <div className="space-y-2">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="h-16 bg-[var(--bg-surface)] rounded-[14px] animate-pulse border border-[var(--border-subtle)]"
              />
            ))}
          </div>
        ) : mealsList.length === 0 ? (
          <Card className="p-6 text-center space-y-2.5">
            <div className="w-10 h-10 rounded-[12px] bg-[var(--bg-well)] border border-[var(--border-subtle)] flex items-center justify-center mx-auto text-[var(--accent-primary)]">
              <Utensils className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              {t('nutrition.noMeals')}
            </h3>
            <p className="text-xs text-[var(--text-secondary)] max-w-sm mx-auto leading-relaxed">
              {t('nutrition.noMealsDesc')}
            </p>
          </Card>
        ) : (
          <Card className="divide-y divide-[var(--border-subtle)] overflow-visible">
            {mealsList.map((meal) => {
              const mealTime = meal.logged_at
                ? new Date(meal.logged_at).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : '';

              return (
                <div
                  key={meal.id}
                  className="px-4 py-3 flex items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() => handleEditMeal(meal)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer group"
                  >
                    {meal.photo_url ? (
                      <img
                        src={meal.photo_url}
                        alt={meal.name}
                        className="w-11 h-11 rounded-[10px] object-cover border border-[var(--border-subtle)] shrink-0"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-[10px] bg-[var(--bg-well)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)] shrink-0">
                        <Utensils className="w-4 h-4" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                        <span className="font-semibold text-[var(--accent-primary)]">
                          {t(`nutrition.${meal.meal_type}` as Parameters<typeof t>[0]) ||
                            meal.meal_type}
                        </span>
                        {mealTime && (
                          <>
                            <span>·</span>
                            <span className="tabular-nums">{mealTime}</span>
                          </>
                        )}
                      </div>

                      <div className="text-[14px] font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-primary)] transition-colors truncate mt-0.5">
                        {meal.name}
                      </div>

                      <div className="text-xs text-[var(--text-secondary)] tabular-nums mt-0.5">
                        <strong className="text-[var(--text-primary)]">
                          {meal.calories} {t('nutrition.kcalUnit')}
                        </strong>
                        {' · '}
                        {t('nutrition.protein').slice(0, 1)}{' '}
                        {formatGramOneDecimal(meal.protein_g)}
                        {t('nutrition.gramUnit')} ·{' '}
                        {t('nutrition.carbs').slice(0, 1)}{' '}
                        {formatGramOneDecimal(meal.carbs_g)}
                        {t('nutrition.gramUnit')} ·{' '}
                        {t('nutrition.fat').slice(0, 1)}{' '}
                        {formatGramOneDecimal(meal.fat_g)}
                        {t('nutrition.gramUnit')}
                      </div>
                    </div>
                  </button>

                  <div className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenMenuMealId((prev) => (prev === meal.id ? null : meal.id))
                      }
                      className="w-10 h-10 rounded-[10px] hover:bg-[var(--bg-well)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center cursor-pointer"
                      aria-label={t('nav.more')}
                    >
                      <MoreHorizontal className="w-4 h-4" />
                    </button>

                    {openMenuMealId === meal.id && (
                      <>
                        <div
                          className="fixed inset-0 z-20"
                          onClick={() => setOpenMenuMealId(null)}
                        />
                        <div className="absolute right-0 top-11 z-30 w-48 p-1.5 rounded-[14px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shadow-xl space-y-0.5 text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuMealId(null);
                              handleEditMeal(meal);
                            }}
                            className="w-full min-h-[38px] px-2.5 rounded-[10px] hover:bg-[var(--bg-well)] text-[var(--text-primary)] flex items-center gap-2 text-left font-medium cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                            <span>{t('nutrition.editBtn')}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuMealId(null);
                              saveMealMutation.mutate({
                                payload: {
                                  logged_at: buildLoggedAtForSelectedDate(),
                                  meal_type: meal.meal_type,
                                  name: meal.name,
                                  calories: meal.calories,
                                  protein_g: meal.protein_g,
                                  carbs_g: meal.carbs_g,
                                  fat_g: meal.fat_g,
                                  photo_url: meal.photo_url,
                                  items: meal.items || [],
                                },
                              });
                            }}
                            className="w-full min-h-[38px] px-2.5 rounded-[10px] hover:bg-[var(--bg-well)] text-[var(--text-primary)] flex items-center gap-2 text-left font-medium cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                            <span>{t('nutrition.repeatBtn')}</span>
                          </button>

                          <div className="my-1 border-t border-[var(--border-subtle)]" />

                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuMealId(null);
                              setMealPendingDelete(meal);
                            }}
                            className="w-full min-h-[38px] px-2.5 rounded-[10px] hover:bg-[var(--status-err-bg)] text-[var(--status-err)] flex items-center gap-2 text-left font-semibold cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>{t('common.delete')}</span>
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </Card>
        )}
      </section>

      {/* Compact Water Tracker Card */}
      <Card className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-[10px] bg-[var(--bg-well)] border border-[var(--border-subtle)] text-[var(--accent-primary)] flex items-center justify-center shrink-0">
              <Droplets className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                {t('nutrition.waterTitle')}
              </h3>
              <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                {waterMl} / {targetWaterMl} {t('nutrition.mlUnit')} ({waterPct}%)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              variant="outline"
              size="xs"
              onClick={() => updateWater(waterMl + 250)}
            >
              {t('nutrition.waterAdd250')}
            </Button>
            {waterMl > 0 && (
              <>
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => updateWater(waterMl - 250)}
                >
                  {t('nutrition.waterSub250')}
                </Button>
                <button
                  type="button"
                  onClick={() => setIsWaterResetConfirmOpen(true)}
                  className="w-8 h-8 rounded-[8px] hover:bg-[var(--bg-well)] text-[var(--text-muted)] hover:text-[var(--text-primary)] flex items-center justify-center cursor-pointer"
                  title={t('nutrition.waterReset')}
                  aria-label={t('nutrition.waterReset')}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        </div>

        <ProgressBar value={waterPct} color="success" />
      </Card>

      {/* Unified Add / Edit Meal Modal */}
      <Modal
        isOpen={isLogModalOpen}
        onClose={() => setIsLogModalOpen(false)}
        size="lg"
        title={
          editingMealId
            ? t('nutrition.editMealSheetTitle')
            : t('nutrition.addMealSheetTitle')
        }
        subtitle={formattedSelectedDate}
        footer={
          <>
            <Button
              variant="outline"
              size="md"
              onClick={() => setIsLogModalOpen(false)}
              disabled={saveMealMutation.isPending}
            >
              {t('common.cancel')}
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={handleSaveMeal}
              isLoading={saveMealMutation.isPending}
              disabled={!hasDraftValues}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{editingMealId ? t('common.save') : t('nutrition.confirmBtn')}</span>
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {/* Method Tabs */}
          {!editingMealId && (
            <Tabs
              selectedKey={activeLogTab}
              onSelectionChange={(k) =>
                setActiveLogTab(k as 'photo' | 'text' | 'manual')
              }
              items={[
                { key: 'photo', label: t('nutrition.byPhoto') },
                { key: 'text', label: t('nutrition.byText') },
                { key: 'manual', label: t('nutrition.byManual') },
              ]}
            />
          )}

          {/* Meal Type Selector */}
          <div className="grid grid-cols-4 gap-1.5">
            {(['breakfast', 'lunch', 'dinner', 'snack'] as const).map((type) => {
              const isSelected = selectedMealType === type;
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => setSelectedMealType(type)}
                  className={`min-h-[40px] px-2 rounded-[10px] text-xs font-semibold border transition-colors cursor-pointer truncate ${
                    isSelected
                      ? 'bg-[var(--accent-muted)] text-[var(--accent-primary)] border-[var(--accent-primary)]/40'
                      : 'bg-[var(--bg-well)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {t(`nutrition.${type}`)}
                </button>
              );
            })}
          </div>

          {/* Photo Tab */}
          {activeLogTab === 'photo' && !editingMealId && (
            <div className="space-y-3">
              {selectedImage ? (
                <div className="rounded-[12px] overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-well)]">
                  <img
                    src={selectedImage}
                    alt={t('nutrition.mealName')}
                    className="w-full h-40 object-cover"
                  />
                  <div className="p-2.5 bg-[var(--bg-surface)] border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                    <Button
                      variant="outline"
                      size="xs"
                      onClick={() => setIsPhotoPickerOpen(true)}
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>{t('nutrition.changePhoto')}</span>
                    </Button>

                    <Button
                      variant="secondary"
                      size="xs"
                      disabled={analyzeMutation.isPending}
                      onClick={() => {
                        clearDraftFieldsBeforeAI();
                        analyzeMutation.mutate({
                          image_base64: selectedImage,
                          notes: scanNotes,
                          language,
                        });
                      }}
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${
                          analyzeMutation.isPending ? 'animate-spin' : ''
                        }`}
                      />
                      <span>{t('nutrition.recalculate')}</span>
                    </Button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsPhotoPickerOpen(true)}
                  className="w-full min-h-[116px] border border-dashed border-[var(--border-strong)] hover:border-[var(--accent-primary)] rounded-[12px] p-4 text-center cursor-pointer bg-[var(--bg-well)] transition-colors flex flex-col items-center justify-center gap-1.5"
                >
                  <Upload className="w-5 h-5 text-[var(--accent-primary)]" />
                  <span className="text-xs font-bold text-[var(--text-primary)]">
                    {t('nutrition.photoUploadHint')}
                  </span>
                  <span className="text-[11px] text-[var(--text-secondary)]">
                    {t('nutrition.photoHintShort')}
                  </span>
                </button>
              )}

              <Input
                label={t('nutrition.notesLabel')}
                placeholder={t('nutrition.notesPlaceholder')}
                value={scanNotes}
                onChange={(e) => setScanNotes(e.target.value)}
              />

              {analyzeMutation.isPending && (
                <div className="p-3 rounded-[10px] bg-[var(--accent-muted)] border border-[var(--accent-primary)]/30 flex items-center gap-2 text-xs font-medium text-[var(--accent-primary)]">
                  <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                  <span>{t('nutrition.analyzing')}</span>
                </div>
              )}

              {analyzeMutation.isError && (
                <div className="p-3 rounded-[10px] bg-[var(--status-err-bg)] border border-[var(--status-err)]/30 text-xs text-[var(--status-err)] flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{t('nutrition.analyzePhotoError')}</span>
                  </span>
                  {selectedImage && (
                    <Button
                      variant="outline"
                      size="xs"
                      onClick={() => {
                        clearDraftFieldsBeforeAI();
                        analyzeMutation.mutate({
                          image_base64: selectedImage,
                          notes: scanNotes,
                          language,
                        });
                      }}
                    >
                      {t('common.retry')}
                    </Button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Text AI Tab */}
          {activeLogTab === 'text' && !editingMealId && (
            <div className="space-y-3">
              <Textarea
                rows={3}
                placeholder={t('nutrition.textPlaceholder')}
                value={textDescription}
                onChange={(e) => setTextDescription(e.target.value)}
              />

              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
                {foodPresets.map((chip, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setTextDescription(chip.val);
                      clearDraftFieldsBeforeAI();
                      analyzeTextMutation.mutate({
                        description: chip.val,
                        language,
                      });
                    }}
                    className="h-8 px-2.5 rounded-full text-xs font-medium bg-[var(--bg-well)] hover:border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>

              <Button
                variant="secondary"
                size="md"
                className="w-full"
                disabled={!textDescription.trim() || analyzeTextMutation.isPending}
                onClick={() => {
                  clearDraftFieldsBeforeAI();
                  analyzeTextMutation.mutate({
                    description: textDescription.trim(),
                    language,
                  });
                }}
              >
                {analyzeTextMutation.isPending ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>{t('nutrition.analyzingText')}</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-[var(--accent-primary)]" />
                    <span>{t('nutrition.estimateBtn')}</span>
                  </>
                )}
              </Button>

              {analyzeTextMutation.isError && (
                <div className="p-3 rounded-[10px] bg-[var(--status-err-bg)] border border-[var(--status-err)]/30 text-xs text-[var(--status-err)] flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{t('nutrition.analyzeTextError')}</span>
                  </span>
                  <Button
                    variant="outline"
                    size="xs"
                    onClick={() => {
                      clearDraftFieldsBeforeAI();
                      analyzeTextMutation.mutate({
                        description: textDescription.trim(),
                        language,
                      });
                    }}
                  >
                    {t('common.retry')}
                  </Button>
                </div>
              )}
            </div>
          )}

          {/* Editable Nutrition Fields (Always shown so user can verify/override AI or type manually) */}
          <div className="pt-2 border-t border-[var(--border-subtle)] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[var(--text-secondary)]">
                {editingMealId ? t('nutrition.editDraftTitle') : t('nutrition.draftTitle')}
              </span>
              {isAiDraftEstimate && (
                <Badge variant="brand" size="sm">
                  <Sparkles className="w-3 h-3" />
                  <span>{t('nutrition.aiEstimateBadge')}</span>
                </Badge>
              )}
            </div>

            <Input
              label={t('nutrition.mealName')}
              placeholder={t('nutrition.mealPlaceholder')}
              value={editMealName}
              onChange={(e) => setEditMealName(e.target.value)}
            />

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <Input
                label={`${t('nutrition.calories')} (${t('nutrition.kcalUnit')})`}
                type="text"
                inputMode="numeric"
                placeholder="0"
                value={editCalories}
                onChange={(e) =>
                  setEditCalories(e.target.value.replace(/[^0-9]/g, ''))
                }
              />

              <Input
                label={`${t('nutrition.protein')} (${t('nutrition.gramUnit')})`}
                type="text"
                inputMode="decimal"
                placeholder="0"
                value={editProtein}
                onChange={(e) =>
                  setEditProtein(e.target.value.replace(/[^0-9.,]/g, ''))
                }
              />

              <Input
                label={`${t('nutrition.carbs')} (${t('nutrition.gramUnit')})`}
                type="text"
                inputMode="decimal"
                placeholder="0"
                value={editCarbs}
                onChange={(e) =>
                  setEditCarbs(e.target.value.replace(/[^0-9.,]/g, ''))
                }
              />

              <Input
                label={`${t('nutrition.fat')} (${t('nutrition.gramUnit')})`}
                type="text"
                inputMode="decimal"
                placeholder="0"
                value={editFat}
                onChange={(e) =>
                  setEditFat(e.target.value.replace(/[^0-9.,]/g, ''))
                }
              />
            </div>

            {draftItems.length > 0 && (
              <div className="p-3 rounded-[10px] bg-[var(--bg-well)] border border-[var(--border-subtle)] space-y-1.5">
                <div className="text-[11px] font-semibold text-[var(--text-secondary)]">
                  {t('nutrition.detectedItems')}
                </div>
                {draftItems.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-2 text-xs py-1 border-b border-[var(--border-subtle)] last:border-b-0"
                  >
                    <span className="text-[var(--text-primary)] truncate">
                      {item.name}
                      {item.portion ? ` (${item.portion})` : ''}
                    </span>
                    <span className="tabular-nums text-[var(--text-secondary)] shrink-0">
                      {item.calories} {t('nutrition.kcalUnit')}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {activeResult?.advice && (
              <div className="p-3 rounded-[10px] bg-[var(--bg-well)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] leading-relaxed">
                <strong className="text-[var(--text-primary)] mr-1">
                  {t('nutrition.aiAdvice')}:
                </strong>
                {activeResult.advice}
              </div>
            )}

            {saveMealMutation.isError && (
              <div className="p-3 rounded-[10px] bg-[var(--status-err-bg)] border border-[var(--status-err)]/30 text-xs text-[var(--status-err)] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{t('nutrition.saveError')}</span>
              </div>
            )}
          </div>
        </div>
      </Modal>

      {/* Date Picker Modal */}
      <Modal
        isOpen={isDateModalOpen}
        onClose={() => setIsDateModalOpen(false)}
        size="sm"
        title={t('nutrition.selectedDate')}
        footer={
          <Button
            variant="primary"
            size="md"
            className="w-full"
            onClick={() => setIsDateModalOpen(false)}
          >
            {t('summary.done')}
          </Button>
        }
      >
        <div className="space-y-3">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => {
              if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) {
                setSelectedDate(e.target.value);
              }
            }}
            className="w-full h-11 rounded-[10px] bg-[var(--bg-well)] border border-[var(--border-subtle)] px-3 text-sm font-semibold tabular-nums text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
          />
          {selectedDate !== todayKey && (
            <Button
              variant="outline"
              size="sm"
              className="w-full"
              onClick={() => {
                setSelectedDate(todayKey);
                setIsDateModalOpen(false);
              }}
            >
              {t('todo.today')}
            </Button>
          )}
        </div>
      </Modal>

      {/* Water Reset Confirmation Modal */}
      <Modal
        isOpen={isWaterResetConfirmOpen}
        onClose={() => setIsWaterResetConfirmOpen(false)}
        size="sm"
        title={t('nutrition.waterResetConfirmTitle')}
        footer={
          <>
            <Button
              variant="outline"
              size="md"
              onClick={() => setIsWaterResetConfirmOpen(false)}
            >
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              size="md"
              onClick={() => {
                updateWater(0);
                setIsWaterResetConfirmOpen(false);
              }}
            >
              {t('nutrition.waterReset')}
            </Button>
          </>
        }
      >
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
          {t('nutrition.waterResetConfirmDesc')}
        </p>
      </Modal>

      {/* Delete Meal Confirmation Modal */}
      <Modal
        isOpen={Boolean(mealPendingDelete)}
        onClose={() => setMealPendingDelete(null)}
        size="sm"
        title={t('common.delete')}
        footer={
          <>
            <Button
              variant="outline"
              size="md"
              onClick={() => setMealPendingDelete(null)}
            >
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              size="md"
              isLoading={deleteMealMutation.isPending}
              onClick={() => {
                if (mealPendingDelete) {
                  deleteMealMutation.mutate(mealPendingDelete.id);
                }
              }}
            >
              {t('common.delete')}
            </Button>
          </>
        }
      >
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
          {mealPendingDelete ? mealPendingDelete.name : t('common.deleteConfirm')}
        </p>
      </Modal>

      {/* Smart Low-Memory Photo Picker Modal */}
      <SmartPhotoPickerModal
        isOpen={isPhotoPickerOpen}
        onClose={() => setIsPhotoPickerOpen(false)}
        onPhotoSelected={handlePhotoCaptured}
      />
    </div>
  );
};

export default NutritionPage;
