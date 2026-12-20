import React from 'react';
import { Trophy, CheckCircle2, CloudOff } from 'lucide-react';
import { Button } from '../../../shared/ui/button.tsx';
import { Modal } from '../../../shared/ui/modal.tsx';
import { Badge } from '../../../shared/ui/card.tsx';
import { formatDuration } from '../../../shared/lib/dates.ts';
import { formatWeight } from '../../../shared/lib/units.ts';
import { useAuthStore } from '../../../entities/user/model/authStore.ts';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';

export interface FinishedWorkoutSummary {
  id: string;
  name: string;
  durationSeconds: number;
  totalVolumeKg: number;
  totalDistanceKm?: number;
  totalCardioSeconds?: number;
  completedSetsCount: number;
  exerciseCount: number;
  syncedOnServer?: boolean;
  preservedProgramRanges?: boolean;
  nextProgramDay?: {
    dayNumber: number;
    name: string;
  } | null;
  exercises?: {
    exerciseName: string;
    measurementType?: string;
    setsCount: number;
    volumeKg: number;
    distanceKm?: number;
    durationSeconds?: number;
  }[];
  prs?: {
    exerciseName: string;
    prType: string;
    value: string;
  }[];
}

interface WorkoutSummaryModalProps {
  summary: FinishedWorkoutSummary | null;
  onClose: () => void;
  onViewHistory?: () => void;
}

export const WorkoutSummaryModal: React.FC<WorkoutSummaryModalProps> = ({
  summary,
  onClose,
  onViewHistory,
}) => {
  const { t } = useTranslation();
  const unitPref = useAuthStore((s) => s.unitPreference);

  if (!summary) return null;

  const isSynced = summary.syncedOnServer !== false;
  const hasDistance = (summary.totalDistanceKm ?? 0) > 0;
  const isCardioOnly = summary.totalVolumeKg === 0 && hasDistance;

  const formattedCompactVolume =
    unitPref !== 'lb' && summary.totalVolumeKg >= 1000
      ? `${(summary.totalVolumeKg / 1000).toFixed(2).replace('.', ',')} ${t('summary.tons')}`
      : formatWeight(summary.totalVolumeKg, unitPref);

  const subtitleLabel = `${summary.exerciseCount} ${t('summary.exercisesShort')} · ${summary.completedSetsCount} ${t('summary.setsShort')}`;

  return (
    <Modal
      isOpen={Boolean(summary)}
      onClose={onClose}
      size="md"
      title={summary.name}
      subtitle={subtitleLabel}
      footer={
        <div className="flex items-center gap-2.5 w-full">
          {onViewHistory && (
            <Button variant="outline" size="md" className="flex-1" onClick={onViewHistory}>
              {t('summary.viewHistory')}
            </Button>
          )}
          <Button variant="primary" size="md" className="flex-1" onClick={onClose}>
            {t('summary.done')}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Honest Server vs Offline Sync Status */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {isSynced ? (
            <Badge variant="success" size="md">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{t('summary.syncedServer')}</span>
            </Badge>
          ) : (
            <Badge variant="warning" size="md">
              <CloudOff className="w-3.5 h-3.5" />
              <span>{t('summary.savedOfflinePending')}</span>
            </Badge>
          )}

          {summary.prs && summary.prs.length > 0 && (
            <Badge variant="brand" size="md">
              <Trophy className="w-3.5 h-3.5" />
              <span>{t('summary.newPRs', { count: summary.prs.length })}</span>
            </Badge>
          )}
        </div>

        {/* Next Program Day Callout */}
        {summary.nextProgramDay && (
          <div className="px-3.5 py-2.5 rounded-[12px] bg-[var(--bg-well)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
            {t('summary.nextProgramDay', {
              day: summary.nextProgramDay.dayNumber,
              name: summary.nextProgramDay.name,
            })}
          </div>
        )}

        {/* 3 Clean KPI Wells */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="p-3 rounded-[12px] bg-[var(--bg-well)] border border-[var(--border-subtle)]">
            <span className="text-[11px] font-medium text-[var(--text-secondary)] block">
              {t('summary.time')}
            </span>
            <span className="text-lg font-bold tabular-nums text-[var(--text-primary)] block mt-0.5">
              {formatDuration(summary.durationSeconds)}
            </span>
          </div>

          <div className="p-3 rounded-[12px] bg-[var(--bg-well)] border border-[var(--border-subtle)]">
            <span className="text-[11px] font-medium text-[var(--text-secondary)] block">
              {isCardioOnly ? t('activeWorkout.distanceLabel') : t('summary.totalVolume')}
            </span>
            <span className="text-lg font-bold tabular-nums text-[var(--text-primary)] block mt-0.5 truncate">
              {isCardioOnly
                ? `${Number((summary.totalDistanceKm || 0).toFixed(2))} ${t('common.km')}`
                : formattedCompactVolume}
            </span>
          </div>

          <div className="p-3 rounded-[12px] bg-[var(--bg-well)] border border-[var(--border-subtle)]">
            <span className="text-[11px] font-medium text-[var(--text-secondary)] block">
              {t('summary.sets')}
            </span>
            <span className="text-lg font-bold tabular-nums text-[var(--text-primary)] block mt-0.5">
              {summary.completedSetsCount}
            </span>
          </div>
        </div>

        {/* Separate Cardio Telemetry when mixed workout */}
        {!isCardioOnly && (hasDistance || (summary.totalCardioSeconds ?? 0) > 0) && (
          <div className="px-3.5 py-2.5 rounded-[12px] bg-[var(--bg-well)] border border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--text-secondary)] tabular-nums">
            <span>{t('exercises.cardio')}</span>
            <span className="font-semibold text-[var(--text-primary)]">
              {hasDistance
                ? `${Number((summary.totalDistanceKm || 0).toFixed(2))} ${t('common.km')}`
                : ''}
              {hasDistance && (summary.totalCardioSeconds ?? 0) > 0 ? ' · ' : ''}
              {(summary.totalCardioSeconds ?? 0) > 0
                ? `${Math.max(1, Math.round((summary.totalCardioSeconds || 0) / 60))} ${t('common.min')}`
                : ''}
            </span>
          </div>
        )}

        {/* Exercise Breakdown Rows */}
        {summary.exercises && summary.exercises.length > 0 && (
          <div className="rounded-[12px] bg-[var(--bg-well)] border border-[var(--border-subtle)] px-3.5 py-1 divide-y divide-[var(--border-subtle)]">
            {summary.exercises.map((ex, idx) => {
              const mType = ex.measurementType || 'weight_reps';
              let metricText = formatWeight(ex.volumeKg, unitPref);
              if (mType === 'distance_duration') {
                const km = Number((ex.distanceKm || 0).toFixed(2));
                const mins = Math.max(1, Math.round((ex.durationSeconds || 0) / 60));
                metricText = `${km} ${t('common.km')} · ${mins} ${t('common.min')}`;
              } else if (mType === 'duration') {
                metricText = `${Math.round(ex.durationSeconds || 0)} ${t('common.sec')}`;
              }

              return (
                <div key={idx} className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-[13px] font-semibold text-[var(--text-primary)] truncate">
                    {ex.exerciseName}
                  </span>
                  <span className="text-xs font-medium text-[var(--text-secondary)] tabular-nums shrink-0">
                    {ex.setsCount} × · {metricText}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {/* PRs Section */}
        {summary.prs && summary.prs.length > 0 && (
          <div className="rounded-[12px] bg-[var(--status-ok-bg)] border border-[var(--status-ok)]/30 p-3 space-y-2">
            <div className="flex items-center gap-1.5 text-[var(--status-ok)] font-bold text-xs">
              <Trophy className="w-3.5 h-3.5" />
              <span>{t('summary.newPRs', { count: summary.prs.length })}</span>
            </div>
            <div className="space-y-1.5">
              {summary.prs.map((pr, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between text-xs bg-[var(--bg-surface)] px-3 py-2 rounded-[10px] border border-[var(--border-subtle)]"
                >
                  <span className="text-[var(--text-primary)] font-semibold truncate">
                    {pr.exerciseName}
                  </span>
                  <span className="text-[var(--status-ok)] font-bold tabular-nums shrink-0">
                    {pr.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {summary.preservedProgramRanges && (
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            {t('summary.programRangesPreserved')}
          </p>
        )}
      </div>
    </Modal>
  );
};
