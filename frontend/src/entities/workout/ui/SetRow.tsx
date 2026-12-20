import React, { useState } from 'react';
import { Check, Trash2 } from 'lucide-react';
import { ActiveSet, SetType } from '../model/types.ts';
import { formatWeight, kgToLb, LB_TO_KG } from '../../../shared/lib/units.ts';
import { useAuthStore } from '../../user/model/authStore.ts';
import { HistoricalSetRecord } from '../model/setHistory.ts';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';

export interface PreviousSetData {
  weightKg?: number;
  weight_kg?: number;
  reps?: number;
  durationSeconds?: number;
  duration_seconds?: number;
  distanceKm?: number;
  distance_km?: number;
}

export interface PlateBreakdown {
  perSideKg: number;
  plates: number[];
  remainderKg: number;
}

const STANDARD_PLATES_KG = [25, 20, 15, 10, 5, 2.5, 1.25];

/**
 * Computes real standard gym plates per side for a barbell / Smith machine load.
 */
export function calculatePlatesPerSide(
  totalWeightKg: number,
  barWeightKg = 20
): PlateBreakdown {
  const safeTotal = Number(totalWeightKg) || 0;
  const safeBar = Number(barWeightKg) > 0 ? Number(barWeightKg) : 20;
  if (safeTotal <= safeBar) {
    return { perSideKg: 0, plates: [], remainderKg: 0 };
  }

  const perSideKg = (safeTotal - safeBar) / 2;
  let remainingHundredths = Math.round(perSideKg * 100);
  const plates: number[] = [];

  for (const plate of STANDARD_PLATES_KG) {
    const plateHundredths = Math.round(plate * 100);
    while (remainingHundredths >= plateHundredths) {
      plates.push(plate);
      remainingHundredths -= plateHundredths;
    }
  }

  return {
    perSideKg: Number(perSideKg.toFixed(2)),
    plates,
    remainderKg: Number((remainingHundredths / 100).toFixed(2)),
  };
}

/**
 * Resolves set values when the athlete taps the Complete (✓) button.
 * If a set was not manually edited and has a previous session reference,
 * copies previous values BEFORE marking completed so tapping ✓ never logs 0 kg.
 */
export function resolveSetValuesOnComplete(
  set: ActiveSet,
  previousSet?: PreviousSetData | null,
  measurementType = 'weight_reps'
): Partial<ActiveSet> {
  if (set.completed) {
    return { completed: false };
  }

  const updates: Partial<ActiveSet> = { completed: true };
  const prevWeight = Number(previousSet?.weightKg ?? previousSet?.weight_kg ?? 0);
  const prevReps = Number(previousSet?.reps ?? 0);
  const prevDuration = Number(
    previousSet?.durationSeconds ?? previousSet?.duration_seconds ?? 0
  );
  const prevDistance = Number(
    previousSet?.distanceKm ??
      previousSet?.distance_km ??
      previousSet?.weightKg ??
      previousSet?.weight_kg ??
      0
  );

  if (measurementType === 'duration') {
    const currentSec = Number(set.durationSeconds ?? set.reps ?? 0);
    if (!set.repsTouched && currentSec <= 0 && prevDuration > 0) {
      updates.durationSeconds = prevDuration;
      updates.reps = prevDuration;
      updates.repsTouched = true;
    } else if (currentSec <= 0) {
      updates.durationSeconds = 60;
      updates.reps = 60;
      updates.repsTouched = true;
    } else if (set.durationSeconds === undefined) {
      updates.durationSeconds = currentSec;
    }
    return updates;
  }

  if (measurementType === 'distance_duration') {
    const currentDist = Number(set.distanceKm ?? set.weightKg ?? 0);
    const currentDur = Number(set.durationSeconds ?? 0);
    if (!set.weightTouched && currentDist <= 0 && prevDistance > 0) {
      updates.distanceKm = prevDistance;
      updates.weightKg = prevDistance;
      updates.weightTouched = true;
    }
    if (!set.repsTouched && currentDur <= 0 && prevDuration > 0) {
      updates.durationSeconds = prevDuration;
      updates.reps = Math.max(1, Math.round(prevDuration / 60));
      updates.repsTouched = true;
    }
    return updates;
  }

  // Strength modes: weight_reps & bodyweight_reps
  const hasPrev =
    Boolean(previousSet) &&
    (prevWeight > 0 ||
      prevReps > 0 ||
      (measurementType === 'bodyweight_reps' && prevReps > 0));

  if (hasPrev) {
    if (!set.weightTouched && set.weightKg === 0) {
      updates.weightKg = prevWeight;
      updates.weightTouched = true;
    }
    if (!set.repsTouched) {
      updates.reps = prevReps > 0 ? prevReps : set.reps > 0 ? set.reps : 10;
      updates.repsTouched = true;
    }
  } else {
    if (measurementType === 'bodyweight_reps' && !set.weightTouched && set.weightKg === 0) {
      updates.weightKg = 0;
      updates.weightTouched = true;
    }
    if (!set.repsTouched) {
      updates.reps = set.reps > 0 ? set.reps : 10;
      updates.repsTouched = true;
    }
  }

  return updates;
}

export interface SetRowProps {
  set: ActiveSet;
  previousSet?: PreviousSetData | null;
  measurementType?: string;
  allExerciseHistory?: HistoricalSetRecord[];
  isSelected?: boolean;
  canDelete?: boolean;
  onSelectSet?: () => void;
  onOpenHistoryMenu?: (setNumber: number) => void;
  onUpdate: (updates: Partial<ActiveSet>) => void;
  onDelete: () => void;
  onCompleteToggle: () => void;
}

function formatNumericDisplay(val: number): string {
  if (!Number.isFinite(val)) return '';
  return Number.isInteger(val) ? String(val) : String(Number(val.toFixed(2)));
}

export const SetRow: React.FC<SetRowProps> = ({
  set,
  previousSet,
  measurementType = 'weight_reps',
  isSelected = false,
  canDelete = true,
  onSelectSet,
  onUpdate,
  onDelete,
  onCompleteToggle,
}) => {
  const { t } = useTranslation();
  const unit = useAuthStore((s) => s.unitPreference);
  const usesPounds =
    unit === 'lb' &&
    measurementType !== 'distance_duration' &&
    measurementType !== 'duration';

  const [isPrimaryFocused, setIsPrimaryFocused] = useState(false);
  const [primaryDraft, setPrimaryDraft] = useState('');
  const [isSecondaryFocused, setIsSecondaryFocused] = useState(false);
  const [secondaryDraft, setSecondaryDraft] = useState('');

  const setTypeLabels: Record<SetType, string> = {
    normal: `${set.setNumber}`,
    warmup: t('activeWorkout.badgeWarmup', undefined, 'W'),
    drop: t('activeWorkout.badgeDrop', undefined, 'D'),
    failure: t('activeWorkout.badgeFailure', undefined, 'F'),
  };

  const cycleSetType = () => {
    const sequence: SetType[] = ['normal', 'warmup', 'drop', 'failure'];
    const nextIdx = (sequence.indexOf(set.setType) + 1) % sequence.length;
    onUpdate({ setType: sequence[nextIdx] });
  };

  const prevWeight = Number(previousSet?.weightKg ?? previousSet?.weight_kg ?? 0);
  const prevReps = Number(previousSet?.reps ?? 0);
  const prevDuration = Number(
    previousSet?.durationSeconds ?? previousSet?.duration_seconds ?? 0
  );
  const prevDistance = Number(
    previousSet?.distanceKm ??
      previousSet?.distance_km ??
      previousSet?.weightKg ??
      previousSet?.weight_kg ??
      0
  );

  // Compute formatted values when inputs are NOT focused
  const getPrimaryCommittedString = (): string => {
    if (measurementType === 'distance_duration') {
      const dist = Number(set.distanceKm ?? set.weightKg ?? 0);
      if (!set.completed && !set.weightTouched && dist === 0) return '';
      return formatNumericDisplay(dist);
    }

    // weight_reps or bodyweight_reps
    if (!set.completed && !set.weightTouched && set.weightKg === 0) {
      return '';
    }
    if (set.weightKg === 0) {
      return '0';
    }
    const shown = usesPounds ? kgToLb(set.weightKg) : set.weightKg;
    return formatNumericDisplay(shown);
  };

  const getSecondaryCommittedString = (): string => {
    if (measurementType === 'duration') {
      const sec = Number(set.durationSeconds ?? set.reps ?? 0);
      if (!set.completed && !set.repsTouched && sec <= 0) return '';
      if (!set.completed && !set.repsTouched && prevDuration > 0) return '';
      return sec > 0 ? String(Math.round(sec)) : '';
    }

    if (measurementType === 'distance_duration') {
      const durSec = Number(set.durationSeconds ?? 0);
      if (!set.completed && !set.repsTouched && durSec <= 0) return '';
      const mins = durSec / 60;
      return mins > 0 ? formatNumericDisplay(Number(mins.toFixed(1))) : '';
    }

    // weight_reps / bodyweight_reps
    if (!set.completed && !set.repsTouched) {
      return '';
    }
    return set.reps > 0 ? String(set.reps) : set.completed ? '0' : '';
  };

  const primaryPlaceholder = (() => {
    if (measurementType === 'distance_duration') {
      return prevDistance > 0 ? formatNumericDisplay(prevDistance) : '0';
    }
    if (measurementType === 'bodyweight_reps') {
      if (prevWeight > 0) {
        return formatNumericDisplay(usesPounds ? kgToLb(prevWeight) : prevWeight);
      }
      return '0';
    }
    if (prevWeight > 0) {
      return formatNumericDisplay(usesPounds ? kgToLb(prevWeight) : prevWeight);
    }
    return '0';
  })();

  const secondaryPlaceholder = (() => {
    if (measurementType === 'duration') {
      if (prevDuration > 0) return String(Math.round(prevDuration));
      const fallback = Number(set.durationSeconds ?? set.reps ?? 60);
      return String(fallback > 0 ? fallback : 60);
    }
    if (measurementType === 'distance_duration') {
      if (prevDuration > 0) {
        return formatNumericDisplay(Number((prevDuration / 60).toFixed(1)));
      }
      return '20';
    }
    if (prevReps > 0) return String(prevReps);
    return String(set.reps > 0 ? set.reps : 10);
  })();

  const handlePrimaryChange = (raw: string) => {
    // Allow digits, single dot or comma
    const cleaned = raw.replace(/[^0-9.,]/g, '');
    setPrimaryDraft(cleaned);

    if (cleaned.trim() === '') {
      if (measurementType === 'distance_duration') {
        onUpdate({ distanceKm: 0, weightKg: 0, weightTouched: false });
      } else {
        onUpdate({ weightKg: 0, weightTouched: false });
      }
      return;
    }

    const normalized = cleaned.replace(',', '.');
    const parsed = Number(normalized);
    if (Number.isNaN(parsed)) return;

    const clamped = Math.max(0, Math.min(2000, parsed));
    if (measurementType === 'distance_duration') {
      onUpdate({ distanceKm: clamped, weightKg: clamped, weightTouched: true });
    } else {
      onUpdate({
        weightKg: usesPounds ? clamped * LB_TO_KG : clamped,
        weightTouched: true,
      });
    }
  };

  const handleSecondaryChange = (raw: string) => {
    if (measurementType === 'distance_duration') {
      const cleaned = raw.replace(/[^0-9.,]/g, '');
      setSecondaryDraft(cleaned);
      if (cleaned.trim() === '') {
        onUpdate({ durationSeconds: 0, reps: 0, repsTouched: false });
        return;
      }
      const parsed = Number(cleaned.replace(',', '.'));
      if (Number.isNaN(parsed)) return;
      const mins = Math.max(0, Math.min(1440, parsed));
      const secs = Math.round(mins * 60);
      onUpdate({
        durationSeconds: secs,
        reps: Math.round(mins),
        repsTouched: true,
      });
      return;
    }

    const cleaned = raw.replace(/[^0-9]/g, '');
    setSecondaryDraft(cleaned);
    if (cleaned.trim() === '') {
      if (measurementType === 'duration') {
        onUpdate({ durationSeconds: 0, reps: 0, repsTouched: false });
      } else {
        onUpdate({ reps: 0, repsTouched: false });
      }
      return;
    }

    const parsed = parseInt(cleaned, 10);
    if (Number.isNaN(parsed)) return;
    if (measurementType === 'duration') {
      const secs = Math.max(0, Math.min(7200, parsed));
      onUpdate({ durationSeconds: secs, reps: secs, repsTouched: true });
    } else {
      const reps = Math.max(0, Math.min(500, parsed));
      onUpdate({ reps, repsTouched: true });
    }
  };

  const handleCompleteTap = (e: React.MouseEvent) => {
    e.stopPropagation();
    onSelectSet?.();
    const resolved = resolveSetValuesOnComplete(set, previousSet, measurementType);
    const { completed: _ignored, ...fieldUpdates } = resolved;
    if (Object.keys(fieldUpdates).length > 0) {
      onUpdate(fieldUpdates);
    }
    onCompleteToggle();
  };

  const inputBaseClass = `w-full h-11 rounded-[10px] border px-2.5 text-center text-[15px] font-bold tabular-nums transition-colors focus:outline-none ${
    set.completed
      ? 'bg-[var(--status-ok-bg)] border-[var(--status-ok)]/40 text-[var(--status-ok)] focus:border-[var(--status-ok)]'
      : 'bg-[var(--bg-well)] border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] placeholder:font-medium focus:border-[var(--accent-primary)] focus:bg-[var(--bg-elevated)]'
  }`;

  const badgeClass = (() => {
    if (set.setType === 'warmup') {
      return 'bg-[var(--status-warn-bg)] text-[var(--status-warn)] border-[var(--status-warn)]/35';
    }
    if (set.setType === 'drop') {
      return 'bg-[var(--accent-muted)] text-[var(--accent-primary)] border-[var(--accent-primary)]/35';
    }
    if (set.setType === 'failure') {
      return 'bg-[var(--status-err-bg)] text-[var(--status-err)] border-[var(--status-err)]/35';
    }
    if (set.completed) {
      return 'bg-[var(--status-ok-bg)] text-[var(--status-ok)] border-[var(--status-ok)]/35';
    }
    if (isSelected) {
      return 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border-[var(--border-strong)]';
    }
    return 'bg-[var(--bg-well)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]';
  })();

  const isDurationOnly = measurementType === 'duration';

  return (
    <div
      onClick={() => onSelectSet?.()}
      className={`py-1.5 transition-colors ${
        isSelected ? 'rounded-[10px]' : ''
      }`}
    >
      <div
        className={`grid items-center gap-2 ${
          isDurationOnly
            ? canDelete
              ? 'grid-cols-[36px_1fr_46px_32px]'
              : 'grid-cols-[36px_1fr_46px]'
            : canDelete
            ? 'grid-cols-[36px_1fr_1fr_46px_32px]'
            : 'grid-cols-[36px_1fr_1fr_46px]'
        }`}
      >
        {/* 1. Set Number / Type Toggle */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelectSet?.();
            cycleSetType();
          }}
          className={`h-11 w-9 rounded-[10px] font-bold text-xs tabular-nums flex items-center justify-center transition-colors shrink-0 cursor-pointer border ${badgeClass}`}
          title={`${t('activeWorkout.typeNormal')} / ${t('activeWorkout.typeWarmup')} / ${t('activeWorkout.typeDrop')} / ${t('activeWorkout.typeFailure')}`}
          aria-label={`Set ${set.setNumber}`}
        >
          {setTypeLabels[set.setType]}
        </button>

        {/* 2. Weight / Distance Input (hidden for duration-only exercises) */}
        {!isDurationOnly && (
          <input
            type="text"
            inputMode="decimal"
            value={isPrimaryFocused ? primaryDraft : getPrimaryCommittedString()}
            placeholder={primaryPlaceholder}
            aria-label={
              measurementType === 'distance_duration'
                ? t('activeWorkout.distanceKmCol')
                : measurementType === 'bodyweight_reps'
                ? t('activeWorkout.extraWeightCol', {
                    unit: usesPounds ? t('common.lb') : t('common.kg'),
                  })
                : t('activeWorkout.weightKgCol', {
                    unit: usesPounds ? t('common.lb') : t('common.kg'),
                  })
            }
            onFocus={(e) => {
              onSelectSet?.();
              setPrimaryDraft(getPrimaryCommittedString());
              setIsPrimaryFocused(true);
              const target = e.currentTarget;
              requestAnimationFrame(() => target.select());
            }}
            onBlur={() => setIsPrimaryFocused(false)}
            onChange={(e) => handlePrimaryChange(e.target.value)}
            className={inputBaseClass}
          />
        )}

        {/* 3. Reps / Duration / Minutes Input */}
        <input
          type="text"
          inputMode={measurementType === 'distance_duration' ? 'decimal' : 'numeric'}
          value={isSecondaryFocused ? secondaryDraft : getSecondaryCommittedString()}
          placeholder={secondaryPlaceholder}
          aria-label={
            measurementType === 'duration'
              ? t('activeWorkout.durationSecCol')
              : measurementType === 'distance_duration'
              ? t('activeWorkout.timeMinCol')
              : t('activeWorkout.repsCol')
          }
          onFocus={(e) => {
            onSelectSet?.();
            setSecondaryDraft(getSecondaryCommittedString());
            setIsSecondaryFocused(true);
            const target = e.currentTarget;
            requestAnimationFrame(() => target.select());
          }}
          onBlur={() => setIsSecondaryFocused(false)}
          onChange={(e) => handleSecondaryChange(e.target.value)}
          className={inputBaseClass}
        />

        {/* 4. Complete Toggle (46x44 touch target) */}
        <button
          type="button"
          onClick={handleCompleteTap}
          className={`w-[46px] h-11 rounded-[10px] border flex items-center justify-center cursor-pointer transition-colors ${
            set.completed
              ? 'bg-[var(--status-ok)] border-[var(--status-ok)] text-[#082019]'
              : 'bg-[var(--bg-well)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
          }`}
          aria-label={set.completed ? 'Unmark set' : 'Complete set'}
          aria-pressed={set.completed}
        >
          <Check className="w-4 h-4 stroke-[2.75]" />
        </button>

        {/* 5. Compact Delete Set */}
        {canDelete && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            className="w-8 h-11 rounded-[8px] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--status-err)] hover:bg-[var(--status-err-bg)] transition-colors cursor-pointer"
            title={t('common.delete')}
            aria-label={t('common.delete')}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};

// Re-export formatWeight helper reference if needed by callers
export { formatWeight };
