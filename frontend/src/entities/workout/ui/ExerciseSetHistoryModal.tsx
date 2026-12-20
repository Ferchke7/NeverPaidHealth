import React, { useState, useMemo, useEffect } from 'react';
import { Trophy, Calendar, Dumbbell, ArrowDownToLine, Check } from 'lucide-react';
import { Modal } from '../../../shared/ui/modal.tsx';
import { Button } from '../../../shared/ui/button.tsx';
import { Tabs } from '../../../shared/ui/tabs.tsx';
import {
  HistoricalSetRecord,
  getAllTimeExercisePR,
  getTop3BestForSet,
  getLast3RecentForSet,
} from '../model/setHistory.ts';
import { formatWeight } from '../../../shared/lib/units.ts';
import { useAuthStore } from '../../user/model/authStore.ts';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';
import { formatDate } from '../../../shared/lib/dates.ts';

interface ExerciseSetHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  exerciseName: string;
  measurementType?: string;
  initialSetNumber?: number;
  history: HistoricalSetRecord[];
  onApplyValues?: (
    weightKg: number,
    reps: number,
    durationSeconds?: number,
    distanceKm?: number
  ) => void;
}

type HistoryTabKey = 'top3' | 'recent3' | 'all';

export const ExerciseSetHistoryModal: React.FC<ExerciseSetHistoryModalProps> = ({
  isOpen,
  onClose,
  exerciseName,
  measurementType = 'weight_reps',
  initialSetNumber,
  history,
  onApplyValues,
}) => {
  const { t } = useTranslation();
  const unit = useAuthStore((s) => s.unitPreference);

  const [selectedSetFilter, setSelectedSetFilter] = useState<number | null>(
    initialSetNumber !== undefined ? initialSetNumber : null
  );
  const [activeTab, setActiveTab] = useState<HistoryTabKey>('top3');
  const [appliedId, setAppliedId] = useState<string | null>(null);

  useEffect(() => {
    setSelectedSetFilter(initialSetNumber !== undefined ? initialSetNumber : null);
  }, [initialSetNumber, isOpen]);

  const prSummary = useMemo(() => getAllTimeExercisePR(history), [history]);

  const availableSetNumbers = useMemo(() => {
    const setNums = new Set<number>();
    history.forEach((r) => setNums.add(r.setNumber));
    return Array.from(setNums).sort((a, b) => a - b);
  }, [history]);

  const displayRecords = useMemo(() => {
    if (history.length === 0) return [];

    if (activeTab === 'top3') {
      if (selectedSetFilter !== null) {
        return getTop3BestForSet(history, selectedSetFilter).topRecords;
      }
      const working = history.filter((r) => r.setType !== 'warmup');
      const pool = working.length > 0 ? working : history;
      return [...pool]
        .sort((a, b) => {
          if (b.e1rmKg !== a.e1rmKg) return b.e1rmKg - a.e1rmKg;
          if (b.weightKg !== a.weightKg) return b.weightKg - a.weightKg;
          if (b.reps !== a.reps) return b.reps - a.reps;
          return (b.durationSeconds || 0) - (a.durationSeconds || 0);
        })
        .slice(0, 3);
    }

    if (activeTab === 'recent3') {
      if (selectedSetFilter !== null) {
        return getLast3RecentForSet(history, selectedSetFilter).recentRecords;
      }
      return [...history]
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
        .slice(0, 3);
    }

    const filtered =
      selectedSetFilter === null
        ? [...history]
        : history.filter((r) => r.setNumber === selectedSetFilter);
    return filtered.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [history, selectedSetFilter, activeTab]);

  const formatRecordPrimary = (rec: HistoricalSetRecord): string => {
    const mType = rec.measurementType || measurementType;
    if (mType === 'duration') {
      const sec = rec.durationSeconds || rec.reps || 0;
      return `${sec} ${t('common.sec')}`;
    }
    if (mType === 'distance_duration') {
      const dist = rec.distanceKm ?? rec.weightKg ?? 0;
      const mins = Math.round(((rec.durationSeconds || 0) / 60) * 10) / 10;
      return `${dist} ${t('common.km')}${mins > 0 ? ` · ${mins} ${t('common.min')}` : ''}`;
    }
    if (mType === 'bodyweight_reps' && rec.weightKg === 0) {
      return `0 ${unit === 'lb' ? t('common.lb') : t('common.kg')} × ${rec.reps}`;
    }
    return `${formatWeight(rec.weightKg, unit)} × ${rec.reps}`;
  };

  const handleApply = (record: HistoricalSetRecord, uniqueKey: string) => {
    if (!onApplyValues) return;
    onApplyValues(
      record.weightKg,
      record.reps,
      record.durationSeconds,
      record.distanceKm
    );
    setAppliedId(uniqueKey);
    setTimeout(() => {
      setAppliedId(null);
      onClose();
    }, 260);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      title={exerciseName}
      subtitle={t('activeWorkout.historyModalTitle')}
      footer={
        <Button variant="outline" size="md" className="w-full" onClick={onClose}>
          {t('common.close')}
        </Button>
      }
    >
      <div className="space-y-4">
        {/* Summary KPI Strip */}
        {history.length > 0 && (
          <div className="grid grid-cols-3 gap-2">
            <div className="p-2.5 rounded-[12px] bg-[var(--bg-well)] border border-[var(--border-subtle)] text-center">
              <div className="text-[11px] font-medium text-[var(--text-secondary)]">
                {t('activeWorkout.allTimePR')}
              </div>
              <div className="text-sm font-bold tabular-nums text-[var(--accent-primary)] mt-0.5">
                {prSummary.best1RMKg > 0 ? formatWeight(prSummary.best1RMKg, unit) : '—'}
              </div>
            </div>
            <div className="p-2.5 rounded-[12px] bg-[var(--bg-well)] border border-[var(--border-subtle)] text-center">
              <div className="text-[11px] font-medium text-[var(--text-secondary)]">
                {t('activeWorkout.bestWeight')}
              </div>
              <div className="text-sm font-bold tabular-nums text-[var(--text-primary)] mt-0.5 truncate">
                {prSummary.bestRecord ? formatRecordPrimary(prSummary.bestRecord) : '—'}
              </div>
            </div>
            <div className="p-2.5 rounded-[12px] bg-[var(--bg-well)] border border-[var(--border-subtle)] text-center">
              <div className="text-[11px] font-medium text-[var(--text-secondary)]">
                {t('summary.sets')}
              </div>
              <div className="text-sm font-bold tabular-nums text-[var(--text-primary)] mt-0.5">
                {prSummary.totalSets}
              </div>
            </div>
          </div>
        )}

        {/* Segmented Tabs: Top 3 (PR) | Recent 3 | All */}
        <Tabs
          selectedKey={activeTab}
          onSelectionChange={(key) => setActiveTab(key as HistoryTabKey)}
          items={[
            { key: 'top3', label: t('activeWorkout.top3Tab') },
            { key: 'recent3', label: t('activeWorkout.recent3Tab') },
            { key: 'all', label: t('activeWorkout.allSetsTab') },
          ]}
        />

        {/* Set Number Filter Chips */}
        {availableSetNumbers.length > 1 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
            <button
              type="button"
              onClick={() => setSelectedSetFilter(null)}
              className={`h-8 px-3 rounded-full text-xs font-semibold transition-colors shrink-0 cursor-pointer border ${
                selectedSetFilter === null
                  ? 'bg-[var(--accent-muted)] text-[var(--accent-primary)] border-[var(--accent-primary)]/40'
                  : 'bg-[var(--bg-well)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t('activeWorkout.allSetsTab')}
            </button>
            {availableSetNumbers.map((num) => {
              const isSelected = selectedSetFilter === num;
              return (
                <button
                  key={num}
                  type="button"
                  onClick={() => setSelectedSetFilter(num)}
                  className={`h-8 px-3 rounded-full text-xs font-semibold tabular-nums transition-colors shrink-0 cursor-pointer border ${
                    isSelected
                      ? 'bg-[var(--accent-muted)] text-[var(--accent-primary)] border-[var(--accent-primary)]/40'
                      : 'bg-[var(--bg-well)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {t('activeWorkout.setNumberTab', { number: num })}
                </button>
              );
            })}
          </div>
        )}

        {/* Records List */}
        <div className="max-h-[44vh] overflow-y-auto space-y-2 pr-0.5">
          {displayRecords.length === 0 ? (
            <div className="py-8 text-center text-[var(--text-secondary)] text-xs flex flex-col items-center justify-center gap-2 bg-[var(--bg-well)] border border-[var(--border-subtle)] rounded-[14px]">
              <Dumbbell className="w-6 h-6 text-[var(--text-muted)]" />
              <span>{t('activeWorkout.noHistoryFound')}</span>
            </div>
          ) : (
            displayRecords.map((rec, idx) => {
              const uniqueKey = `${rec.workoutId}-${rec.setNumber}-${idx}`;
              const isApplied = appliedId === uniqueKey;
              const isTop1 = activeTab === 'top3' && idx === 0;

              return (
                <div
                  key={uniqueKey}
                  className={`p-3 rounded-[12px] border flex items-center justify-between gap-3 ${
                    isTop1
                      ? 'bg-[var(--accent-muted)] border-[var(--accent-primary)]/35'
                      : 'bg-[var(--bg-well)] border-[var(--border-subtle)]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-7 h-7 rounded-[8px] border flex items-center justify-center font-bold text-xs tabular-nums shrink-0 ${
                        isTop1
                          ? 'bg-[var(--bg-surface)] border-[var(--accent-primary)]/40 text-[var(--accent-primary)]'
                          : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {isTop1 ? <Trophy className="w-3.5 h-3.5" /> : `#${idx + 1}`}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-baseline gap-2 flex-wrap">
                        <span className="text-sm font-bold tabular-nums text-[var(--text-primary)]">
                          {formatRecordPrimary(rec)}
                        </span>
                        {rec.e1rmKg > 0 && (
                          <span className="text-[11px] font-semibold tabular-nums text-[var(--status-ok)] bg-[var(--status-ok-bg)] px-1.5 py-0.5 rounded-[6px]">
                            e1RM {formatWeight(rec.e1rmKg, unit)}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-[var(--text-secondary)] truncate">
                        <span>{t('activeWorkout.setNumberTab', { number: rec.setNumber })}</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-[var(--text-muted)] shrink-0" />
                          {formatDate(rec.date)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {onApplyValues && (
                    <button
                      type="button"
                      onClick={() => handleApply(rec, uniqueKey)}
                      className={`h-9 px-3 rounded-[10px] text-xs font-semibold transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer border ${
                        isApplied
                          ? 'bg-[var(--status-ok)] text-[#082019] border-[var(--status-ok)]'
                          : 'bg-[var(--bg-surface)] hover:border-[var(--border-strong)] text-[var(--text-primary)] border-[var(--border-subtle)]'
                      }`}
                    >
                      {isApplied ? (
                        <>
                          <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                          <span>{t('activeWorkout.applied')}</span>
                        </>
                      ) : (
                        <>
                          <ArrowDownToLine className="w-3.5 h-3.5" />
                          <span>{t('activeWorkout.applyRecord')}</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </Modal>
  );
};
