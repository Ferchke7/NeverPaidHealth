/**
 * Pure calculation functions adhering strictly to NeverPaidHealth calculation contracts.
 * Matches backend training/internal/domain/calc and calculation-vectors.json exactly.
 */
import { t } from './i18n/i18n.ts';


/**
 * Calculates Estimated 1RM using the Epley formula:
 * E1RM = weight * (1 + reps / 30)
 *
 * Rules:
 * - reps === 1: returns weightKg
 * - reps > 12: returns null (unreliable)
 * - reps <= 0 or weight <= 0: returns null
 * - Rounded to 1 decimal place.
 */
export function calculateE1RM(weightKg: number, reps: number): number | null {
  if (weightKg <= 0 || reps <= 0) return null;
  if (reps === 1) return Math.round(weightKg * 10) / 10;
  if (reps > 12) return null;

  const raw = weightKg * (1 + reps / 30);
  return Math.round(raw * 10) / 10;
}

export interface SetForVolume {
  weight_kg: number;
  reps: number;
  type?: string;
  set_type?: string;
  completed: boolean;
}

/**
 * Calculates total volume for a collection of sets.
 * Rules:
 * - Only includes completed sets.
 * - Warmup sets ('warmup') are excluded from total volume.
 */
export function calculateVolume(sets: SetForVolume[]): number {
  let total = 0;
  for (const s of sets) {
    const setType = s.type || s.set_type || 'normal';
    if (s.completed && setType !== 'warmup') {
      total += s.weight_kg * s.reps;
    }
  }
  return Math.round(total * 10) / 10;
}

/**
 * Calculates Body Mass Index:
 * BMI = weightKg / (heightMeters ^ 2)
 * Rounded to 1 decimal place.
 */
export function calculateBMI(weightKg: number, heightCm: number): number {
  if (weightKg <= 0 || heightCm <= 0) return 0;
  const heightM = heightCm / 100;
  const raw = weightKg / (heightM * heightM);
  return Math.round(raw * 10) / 10;
}

/**
 * Calculates 7-day Simple Moving Average from an array of recent weights (up to 7).
 * Rounded to 1 decimal place.
 */
export function calculate7DaySMA(weightsKg: number[]): number {
  if (!weightsKg || weightsKg.length === 0) return 0;
  const slice = weightsKg.slice(0, 7);
  const sum = slice.reduce((acc, w) => acc + w, 0);
  const raw = sum / slice.length;
  return Math.round(raw * 10) / 10;
}

export interface BMICategory {
  category: 'underweight' | 'normal' | 'overweight' | 'obese_1' | 'obese_2';
  label: string;
  color: string;
  textColor: string;
  bgColor: string;
  borderColor: string;
  minBMI: number;
  maxBMI: number;
  advice: string;
}

/**
 * Returns WHO classification category and metadata for a given BMI value.
 */
export function getBMICategory(bmi: number): BMICategory {
  if (bmi <= 0) {
    return {
      category: 'normal',
      label: t('bmi.unspecified'),
      color: '#6B7280',
      textColor: 'text-[#6B7280]',
      bgColor: 'bg-[#F3F4F6]',
      borderColor: 'border-[#E5E7EB]',
      minBMI: 0,
      maxBMI: 0,
      advice: t('bmi.adviceUnspecified'),
    };
  }
  if (bmi < 18.5) {
    return {
      category: 'underweight',
      label: t('bmi.underweight'),
      color: '#0284c7',
      textColor: 'text-sky-700',
      bgColor: 'bg-sky-50',
      borderColor: 'border-sky-200',
      minBMI: 0,
      maxBMI: 18.4,
      advice: t('bmi.adviceUnderweight'),
    };
  }
  if (bmi < 25.0) {
    return {
      category: 'normal',
      label: t('bmi.normal'),
      color: '#059669',
      textColor: 'text-emerald-700',
      bgColor: 'bg-emerald-50',
      borderColor: 'border-emerald-200',
      minBMI: 18.5,
      maxBMI: 24.9,
      advice: t('bmi.adviceNormal'),
    };
  }
  if (bmi < 30.0) {
    return {
      category: 'overweight',
      label: t('bmi.overweight'),
      color: '#d97706',
      textColor: 'text-amber-700',
      bgColor: 'bg-amber-50',
      borderColor: 'border-amber-200',
      minBMI: 25.0,
      maxBMI: 29.9,
      advice: t('bmi.adviceOverweight'),
    };
  }
  if (bmi < 35.0) {
    return {
      category: 'obese_1',
      label: t('bmi.obese1'),
      color: '#ea580c',
      textColor: 'text-orange-700',
      bgColor: 'bg-orange-50',
      borderColor: 'border-orange-200',
      minBMI: 30.0,
      maxBMI: 34.9,
      advice: t('bmi.adviceObese1'),
    };
  }
  return {
    category: 'obese_2',
    label: t('bmi.obese2'),
    color: '#dc2626',
    textColor: 'text-rose-700',
    bgColor: 'bg-rose-50',
    borderColor: 'border-rose-200',
    minBMI: 35.0,
    maxBMI: 60.0,
    advice: t('bmi.adviceObese2'),
  };
}


/**
 * Calculates healthy/normal weight range (BMI 18.5 - 24.9) for a given height in cm.
 */
export function getIdealWeightRange(heightCm: number): { minKg: number; maxKg: number } {
  if (heightCm <= 0) return { minKg: 0, maxKg: 0 };
  const hM = heightCm / 100;
  const minKg = Math.round(18.5 * hM * hM * 10) / 10;
  const maxKg = Math.round(24.9 * hM * hM * 10) / 10;
  return { minKg, maxKg };
}

/**
 * Calculates Basal Metabolic Rate using Mifflin-St Jeor formula.
 */
export function calculateBMR(
  weightKg: number,
  heightCm: number,
  ageYears: number = 25,
  gender: 'male' | 'female' = 'male'
): number {
  if (weightKg <= 0 || heightCm <= 0 || ageYears <= 0) return 0;
  if (gender === 'female') {
    return Math.round(10 * weightKg + 6.25 * heightCm - 5 * ageYears - 161);
  }
  return Math.round(10 * weightKg + 6.25 * heightCm - 5 * ageYears + 5);
}

/**
 * Calculates Total Daily Energy Expenditure (TDEE) based on BMR and activity multiplier.
 */
export function calculateTDEE(bmr: number, activityMultiplier: number = 1.375): number {
  if (bmr <= 0) return 0;
  return Math.round(bmr * activityMultiplier);
}

/**
 * Estimates body fat percentage using Deurenberg formula based on BMI, age, and sex.
 * Adult BF% = (1.20 × BMI) + (0.23 × Age) − (10.8 × sex) − 5.4 (sex: male = 1, female = 0)
 */
export function estimateBodyFatPercentage(
  bmi: number,
  ageYears: number = 25,
  gender: 'male' | 'female' = 'male'
): number {
  if (bmi <= 0 || ageYears <= 0) return 0;
  const sexFactor = gender === 'male' ? 1 : 0;
  const raw = (1.20 * bmi) + (0.23 * ageYears) - (10.8 * sexFactor) - 5.4;
  return Math.max(3, Math.min(60, Math.round(raw * 10) / 10));
}

/**
 * US Navy Body Fat formula estimation for males and females (circumferences in cm).
 */
export function calculateNavyBodyFat(
  heightCm: number,
  neckCm: number,
  waistCm: number,
  hipsCm?: number,
  gender: 'male' | 'female' = 'male'
): number | null {
  if (heightCm <= 0 || neckCm <= 0 || waistCm <= 0) return null;

  if (gender === 'male') {
    const diff = waistCm - neckCm;
    if (diff <= 0) return null;
    // 495 / (1.0324 - 0.19077 * log10(waist - neck) + 0.15456 * log10(height)) - 450
    const val = 495 / (1.0324 - 0.19077 * Math.log10(diff) + 0.15456 * Math.log10(heightCm)) - 450;
    return Math.round(Math.max(2, Math.min(60, val)) * 10) / 10;
  } else {
    if (!hipsCm || hipsCm <= 0) return null;
    const diff = waistCm + hipsCm - neckCm;
    if (diff <= 0) return null;
    // 495 / (1.29579 - 0.35004 * log10(waist + hip - neck) + 0.22100 * log10(height)) - 450
    const val = 495 / (1.29579 - 0.35004 * Math.log10(diff) + 0.22100 * Math.log10(heightCm)) - 450;
    return Math.round(Math.max(5, Math.min(60, val)) * 10) / 10;
  }
}

/**
 * Calculates optimal bodybuilding macro split based on bodyweight, calories, and diet goal.
 */
export function calculateMacroSplit(
  weightKg: number,
  calories: number,
  goal: 'cut' | 'maintain' | 'bulk' = 'maintain'
): { proteinG: number; fatG: number; carbG: number } {
  if (weightKg <= 0 || calories <= 0) {
    return { proteinG: 0, fatG: 0, carbG: 0 };
  }

  // Protein target: Cut -> 2.2 g/kg, Maintain -> 2.0 g/kg, Bulk -> 2.0 g/kg
  const proteinMultiplier = goal === 'cut' ? 2.2 : 2.0;
  const proteinG = Math.round(weightKg * proteinMultiplier);

  // Fat target: ~0.9 g/kg (minimum 20% of calories)
  const fatG = Math.max(30, Math.round(weightKg * 0.9));

  // Carbs from remaining calories (4 kcal/g)
  const proteinCal = proteinG * 4;
  const fatCal = fatG * 9;
  const remainingCal = Math.max(0, calories - (proteinCal + fatCal));
  const carbG = Math.round(remainingCal / 4);

  return { proteinG, fatG, carbG };
}

export interface SimpleSetInput {
  weight_kg?: number;
  weightKg?: number;
  reps?: number;
  duration_seconds?: number;
  durationSeconds?: number;
  distance_km?: number;
  distanceKm?: number;
  type?: string;
  set_type?: string;
  setType?: string;
  completed?: boolean;
}

export interface SimpleExerciseInput {
  exercise_name?: string;
  exerciseName?: string;
  measurement_type?: string;
  measurementType?: string;
  sets: SimpleSetInput[];
}

export interface SimpleWorkoutSummary {
  completedSets: number;
  totalReps: number;
  totalVolumeKg: number;
  cardioMinutes: number;
  cardioDistanceKm: number;
  estimatedCalories: number;
  workoutCategory: 'strength' | 'cardio' | 'mixed';
}

const CARDIO_KEYWORDS = [
  'run', 'treadmill', 'jog', 'sprint', 'cycl', 'bike', 'row', 'swim',
  'jump rope', 'hiit', 'cardio', 'stair', 'elliptical', 'walk', 'stretch',
  'mobility', 'yoga', 'box', 'бег', 'вело', 'кардио', 'скакалк', 'плаван',
  'гребл', 'ходьб', 'растяжк', 'эллипс', 'бокс',
];

export function isCardioExercise(name?: string, measurementType?: string): boolean {
  if (
    measurementType === 'time' ||
    measurementType === 'cardio' ||
    measurementType === 'distance_time' ||
    measurementType === 'duration' ||
    measurementType === 'distance_duration'
  ) {
    return true;
  }
  if (!name) return false;
  const lower = name.toLowerCase();
  return CARDIO_KEYWORDS.some((kw) => lower.includes(kw));
}

/**
 * Straightforward, transparent workout math covering both strength and cardio/other workouts.
 */
export function calculateSimpleWorkoutSummary(
  exercises: SimpleExerciseInput[],
  fallbackDurationSeconds: number = 0
): SimpleWorkoutSummary {
  let completedSets = 0;
  let totalReps = 0;
  let totalVolumeKg = 0;
  let cardioSeconds = 0;
  let cardioDistanceKm = 0;
  let hasStrength = false;
  let hasCardio = false;

  for (const ex of exercises) {
    const mType = ex.measurement_type ?? ex.measurementType;
    const cardio = isCardioExercise(ex.exercise_name ?? ex.exerciseName, mType);
    for (const s of ex.sets || []) {
      if (s.completed === false) continue;
      const setType = s.type || s.set_type || s.setType || 'normal';
      if (setType === 'warmup') continue;

      const weight = Number(s.weight_kg ?? s.weightKg ?? 0);
      const reps = Number(s.reps ?? 0);
      const dur = Number(s.duration_seconds ?? s.durationSeconds ?? 0);
      const dist = Number(s.distance_km ?? s.distanceKm ?? 0);

      completedSets += 1;
      if (mType === 'duration') {
        hasCardio = true;
        cardioSeconds += dur > 0 ? dur : reps;
      } else if (mType === 'distance_duration' || cardio || dur > 0 || dist > 0) {
        hasCardio = true;
        cardioSeconds += dur > 0 ? dur : cardio && reps > 0 ? reps * 60 : 0;
        cardioDistanceKm += dist > 0 ? dist : cardio && weight > 0 ? weight : 0;
      } else {
        hasStrength = true;
        totalReps += reps;
        totalVolumeKg += weight * reps;
      }
    }
  }

  const cardioMinutes = Math.round((cardioSeconds / 60) * 10) / 10;
  const totalMinutes = fallbackDurationSeconds > 0 ? fallbackDurationSeconds / 60 : cardioMinutes + completedSets * 2;
  const strengthMinutes = Math.max(0, totalMinutes - cardioMinutes);
  // Simple, transparent calorie estimate: ~5 kcal/min strength + ~9 kcal/min cardio
  const estimatedCalories = Math.round(strengthMinutes * 5 + cardioMinutes * 9);

  const workoutCategory: 'strength' | 'cardio' | 'mixed' =
    hasCardio && hasStrength ? 'mixed' : hasCardio ? 'cardio' : 'strength';

  return {
    completedSets,
    totalReps,
    totalVolumeKg: Math.round(totalVolumeKg * 10) / 10,
    cardioMinutes,
    cardioDistanceKm: Math.round(cardioDistanceKm * 10) / 10,
    estimatedCalories,
    workoutCategory,
  };
}
