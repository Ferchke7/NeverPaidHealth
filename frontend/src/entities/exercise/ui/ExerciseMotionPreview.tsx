import React, { useEffect, useState } from 'react';
import { Dumbbell, Pause, Play, ChevronRight } from 'lucide-react';
import { getExerciseVisual } from '../../../shared/lib/exerciseImages.ts';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';

interface ExerciseMotionPreviewProps {
  exerciseName: string;
  exerciseId?: string;
  fallbackMuscle?: string;
  compact?: boolean;
  onOpenFullDetails?: () => void;
}

/**
 * Zero-flicker 2-frame ("туда-сюда": Start 0 <-> Peak 1) exercise demonstration player.
 * Preloads both frames and stacks them with smooth opacity crossfade; tapping the image scrubs phases.
 */
export const ExerciseMotionPreview: React.FC<ExerciseMotionPreviewProps> = ({
  exerciseName,
  exerciseId,
  fallbackMuscle,
  compact = false,
  onOpenFullDetails,
}) => {
  const { t } = useTranslation();
  const [activeFrame, setActiveFrame] = useState<0 | 1>(0);
  const [isAutoPlaying, setIsAutoPlaying] = useState<boolean>(true);
  const [err0, setErr0] = useState(false);
  const [err1, setErr1] = useState(false);

  const meta = getExerciseVisual(exerciseName, fallbackMuscle, exerciseId);
  const img0 = meta.images?.[0] || null;
  const img1 = meta.images?.[1] || null;
  const hasTwoFrames = Boolean(img0 && img1 && !err0 && !err1);

  useEffect(() => {
    setErr0(false);
    setErr1(false);
    setActiveFrame(0);
    setIsAutoPlaying(true);
  }, [exerciseName, exerciseId]);

  // Preload both frames so switching 0 <-> 1 never flashes blank
  useEffect(() => {
    if (img0) {
      const i0 = new Image();
      i0.src = img0;
    }
    if (img1) {
      const i1 = new Image();
      i1.src = img1;
    }
  }, [img0, img1]);

  useEffect(() => {
    if (!hasTwoFrames || !isAutoPlaying) return;
    const timer = window.setInterval(() => {
      setActiveFrame((prev) => (prev === 0 ? 1 : 0));
    }, 1150);
    return () => window.clearInterval(timer);
  }, [hasTwoFrames, isAutoPlaying]);

  if (!img0 || err0) {
    return (
      <div className="rounded-[14px] bg-[var(--bg-well)] border border-[var(--border-subtle)] h-32 flex flex-col items-center justify-center text-[var(--text-secondary)] gap-2">
        <Dumbbell className="w-6 h-6 text-[var(--accent-primary)]" />
        <span className="text-xs">{t('exercises.visualComingSoon')}</span>
      </div>
    );
  }

  const handleImageTap = () => {
    if (!hasTwoFrames) return;
    setIsAutoPlaying(false);
    setActiveFrame((prev) => (prev === 0 ? 1 : 0));
  };

  return (
    <div className="space-y-2">
      <div
        onClick={handleImageTap}
        title={hasTwoFrames ? t('exercises.tapToFlipHint') : undefined}
        className={`relative rounded-[14px] overflow-hidden bg-[#F4F5F8] border border-[var(--border-subtle)] flex items-center justify-center select-none ${
          compact ? 'h-44 sm:h-52' : 'aspect-[4/3]'
        } ${hasTwoFrames ? 'cursor-pointer' : ''}`}
      >
        <img
          src={img0}
          alt={`${exerciseName} start`}
          onError={() => setErr0(true)}
          className={`w-full h-full object-contain p-2 transition-opacity duration-200 ${
            activeFrame === 1 && hasTwoFrames ? 'opacity-0' : 'opacity-100'
          }`}
        />

        {img1 && !err1 && (
          <img
            src={img1}
            alt={`${exerciseName} peak`}
            onError={() => setErr1(true)}
            className={`absolute inset-0 w-full h-full object-contain p-2 transition-opacity duration-200 ${
              activeFrame === 1 ? 'opacity-100' : 'opacity-0'
            }`}
          />
        )}

        {/* Top-left subtle frame counter badge */}
        {hasTwoFrames && (
          <div className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-[8px] bg-[#101114]/75 backdrop-blur-sm text-white text-[10px] font-bold tabular-nums pointer-events-none">
            {activeFrame + 1} / 2 ·{' '}
            {activeFrame === 0 ? t('exercises.startPhase') : t('exercises.peakPhase')}
          </div>
        )}

        {/* Bottom-right Play/Pause + Start/Peak Phase Controls */}
        {hasTwoFrames && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5 bg-[var(--bg-elevated)]/95 backdrop-blur-sm px-2.5 py-1 rounded-[10px] border border-[var(--border-subtle)] shadow-sm text-[11px]"
          >
            <button
              type="button"
              onClick={() => setIsAutoPlaying((prev) => !prev)}
              className="text-[var(--text-primary)] hover:text-[var(--accent-primary)] flex items-center gap-1 font-semibold cursor-pointer"
            >
              {isAutoPlaying ? (
                <Pause className="w-3 h-3 text-[var(--accent-primary)]" />
              ) : (
                <Play className="w-3 h-3 text-[var(--accent-primary)]" />
              )}
              <span>
                {isAutoPlaying ? t('exercises.animation') : t('exercises.pause')}
              </span>
            </button>
            <span className="text-[var(--border-subtle)]">|</span>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => {
                  setIsAutoPlaying(false);
                  setActiveFrame(0);
                }}
                className={`px-2 py-0.5 rounded-[6px] text-[10px] font-semibold cursor-pointer transition-colors ${
                  activeFrame === 0
                    ? 'bg-[var(--cta-bg)] text-[var(--cta-fg)]'
                    : 'bg-[var(--bg-well)] text-[var(--text-secondary)]'
                }`}
              >
                {t('exercises.startPhase')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsAutoPlaying(false);
                  setActiveFrame(1);
                }}
                className={`px-2 py-0.5 rounded-[6px] text-[10px] font-semibold cursor-pointer transition-colors ${
                  activeFrame === 1
                    ? 'bg-[var(--cta-bg)] text-[var(--cta-fg)]'
                    : 'bg-[var(--bg-well)] text-[var(--text-secondary)]'
                }`}
              >
                {t('exercises.peakPhase')}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Live Phase Cue + Optional Full Details Trigger */}
      <div className="flex items-center justify-between gap-2 px-0.5 text-xs">
        <span className="text-[var(--text-secondary)] truncate">
          {activeFrame === 0
            ? t('exercises.phaseStartCue')
            : t('exercises.phasePeakCue')}
        </span>

        {onOpenFullDetails && (
          <button
            type="button"
            onClick={onOpenFullDetails}
            className="shrink-0 font-semibold text-[var(--accent-primary)] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
          >
            <span>{t('activeWorkout.openFullTechnique')}</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};
