import React, { useState } from 'react';
import { Plus, Check, ChevronDown } from 'lucide-react';
import { getExerciseVisual } from '../../../shared/lib/exerciseImages.ts';
import {
  getLocalizedEquipmentLabel,
  getLocalizedMuscleLabel,
} from '../../../entities/exercise/model/exerciseSearch.ts';
import { ExerciseMotionPreview } from '../../../entities/exercise/ui/ExerciseMotionPreview.tsx';
import { Button } from '../../../shared/ui/button.tsx';
import { Badge } from '../../../shared/ui/card.tsx';
import { Modal } from '../../../shared/ui/modal.tsx';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';

interface ExerciseInfoModalProps {
  isOpen: boolean;
  onClose: () => void;
  exerciseName: string;
  exerciseId?: string;
  fallbackMuscle?: string;
  onAddToWorkout?: () => void;
  canAddToWorkout?: boolean;
}

export const ExerciseInfoModal: React.FC<ExerciseInfoModalProps> = ({
  isOpen,
  onClose,
  exerciseName,
  exerciseId,
  fallbackMuscle,
  onAddToWorkout,
  canAddToWorkout = false,
}) => {
  const { t, language } = useTranslation();
  const [added, setAdded] = useState(false);
  const [showRawEnglishSteps, setShowRawEnglishSteps] = useState(false);

  const meta = getExerciseVisual(exerciseName, fallbackMuscle, exerciseId);

  const primaryLabel = getLocalizedMuscleLabel(
    meta.primaryMuscles[0] || fallbackMuscle,
    t
  );
  const equipmentLabel =
    meta.equipment && meta.equipment !== 'other'
      ? getLocalizedEquipmentLabel(meta.equipment, t)
      : '';

  const rawSteps = meta.instructions ?? [];
  const hasEnglishSteps = rawSteps.length > 0;
  const useLocalizedCuesFirst = language !== 'en' || !hasEnglishSteps;

  const localizedCues = [
    t('exercises.cueStep1'),
    t('exercises.cueStep2'),
    t('exercises.cueStep3', { muscle: primaryLabel.toLowerCase() }),
  ];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      title={exerciseName || meta.name}
      subtitle={
        equipmentLabel ? `${primaryLabel} · ${equipmentLabel}` : primaryLabel
      }
      footer={
        <>
          <Button variant="outline" size="md" onClick={onClose}>
            {t('common.close')}
          </Button>

          {canAddToWorkout && onAddToWorkout && (
            <Button
              variant="primary"
              size="md"
              onClick={() => {
                onAddToWorkout();
                setAdded(true);
                setTimeout(() => setAdded(false), 1500);
              }}
            >
              {added ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>{t('common.saved')}</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  <span>{t('exercises.addToWorkout')}</span>
                </>
              )}
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-4">
        <ExerciseMotionPreview
          exerciseName={exerciseName}
          exerciseId={exerciseId}
          fallbackMuscle={fallbackMuscle}
        />

        {/* Target Anatomy */}
        <div className="space-y-2">
          <span className="text-xs font-bold text-[var(--text-secondary)]">
            {t('exercises.targetMuscleGroups')}
          </span>
          <div className="bg-[var(--bg-well)] p-3.5 rounded-[12px] border border-[var(--border-subtle)] space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-[var(--text-secondary)]">
                {t('exercises.mainFocus')}
              </span>
              <div className="flex flex-wrap gap-1.5 justify-end">
                {meta.primaryMuscles.map((m, i) => (
                  <Badge key={i} variant="brand" size="sm">
                    {getLocalizedMuscleLabel(m, t)}
                  </Badge>
                ))}
              </div>
            </div>

            {meta.secondaryMuscles && meta.secondaryMuscles.length > 0 && (
              <div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]">
                <span className="text-xs text-[var(--text-secondary)]">
                  {t('exercises.synergists')}
                </span>
                <div className="flex flex-wrap gap-1.5 justify-end">
                  {meta.secondaryMuscles.map((m, i) => (
                    <Badge key={i} variant="neutral" size="sm">
                      {getLocalizedMuscleLabel(m, t)}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Execution Instructions (Localized first in RU/UZ, full English steps expandable) */}
        <div className="space-y-2">
          <span className="text-xs font-bold text-[var(--text-secondary)]">
            {t('exercises.executionTechnique')}
          </span>
          <ol className="space-y-2 text-xs text-[var(--text-primary)] leading-relaxed">
            {(useLocalizedCuesFirst ? localizedCues : rawSteps).map(
              (step, idx) => (
                <li
                  key={idx}
                  className="flex gap-2.5 bg-[var(--bg-well)] p-3 rounded-[10px] border border-[var(--border-subtle)]"
                >
                  <span className="font-bold text-[var(--accent-primary)] shrink-0 tabular-nums">
                    {idx + 1}.
                  </span>
                  <span>{step}</span>
                </li>
              )
            )}
          </ol>

          {useLocalizedCuesFirst && hasEnglishSteps && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowRawEnglishSteps((prev) => !prev)}
                className="text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--accent-primary)] inline-flex items-center gap-1 cursor-pointer"
              >
                <span>
                  {showRawEnglishSteps
                    ? t('exercises.hideDetailedSteps')
                    : t('exercises.showDetailedSteps')}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${
                    showRawEnglishSteps ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {showRawEnglishSteps && (
                <ol className="mt-2 space-y-1.5 text-xs text-[var(--text-secondary)] leading-relaxed">
                  {rawSteps.map((step, idx) => (
                    <li
                      key={idx}
                      className="flex gap-2 bg-[var(--bg-well)]/60 p-2.5 rounded-[10px] border border-[var(--border-subtle)]"
                    >
                      <span className="font-semibold text-[var(--text-muted)] shrink-0 tabular-nums">
                        {idx + 1}.
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};
