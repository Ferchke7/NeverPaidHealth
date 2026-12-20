import React, { useEffect, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  CheckCircle2,
  FastForward,
  Flame,
  Coffee,
  ChevronDown,
} from 'lucide-react';
import { useFocusTimerStore, SplitStrategy, TimerMode } from '../model/focusTimerStore.ts';
import { FocusAlarmControls, FocusAlarmStopBanner } from './FocusAlarmControls.tsx';
import { useActiveWorkoutStore } from '../../../entities/workout/model/activeWorkoutStore.ts';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';
import { Modal } from '../../../shared/ui/modal.tsx';
import { Button } from '../../../shared/ui/button.tsx';
import { Tabs } from '../../../shared/ui/tabs.tsx';
import { Input } from '../../../shared/ui/input.tsx';
import { ProgressBar } from '../../../shared/ui/progress.tsx';

export const FloatingFocusTimer: React.FC = () => {
  const { t } = useTranslation();
  const hasFloatingWorkoutPill = useActiveWorkoutStore((s) => Boolean(s.workout && !s.isOpen));
  const {
    isActive,
    isRunning,
    taskTitle,
    mode,
    pomodoroPhase,
    pomodoroRound,
    totalPomodoroRounds,
    targetTotalMinutes,
    splitStrategy,
    secondsRemaining,
    secondsElapsedTotal,
    isModalOpen,
    pause,
    resume,
    syncTick,
    skipPhase,
    resetCurrentPhase,
    stopAndLog,
    discard,
    openModal,
    closeModal,
    setMode,
    setSplitStrategy,
  } = useFocusTimerStore();

  const [notes, setNotes] = useState('');
  const [markCompleted, setMarkCompleted] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);

  useEffect(() => {
    if (!isActive || !isRunning) return;

    const interval = setInterval(() => {
      syncTick();
    }, 1000);

    const handleVisibilityOrFocus = () => {
      syncTick();
    };

    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
    };
  }, [isActive, isRunning, syncTick]);

  useEffect(() => {
    if (!isModalOpen) {
      setConfirmingDiscard(false);
    }
  }, [isModalOpen]);

  if (!isActive) return null;

  const formatTime = (secs: number) => {
    const totalSecs = Math.max(0, Math.floor(secs));
    const h = Math.floor(totalSecs / 3600);
    const m = Math.floor((totalSecs % 3600) / 60);
    const s = totalSecs % 60;

    if (h > 0) {
      return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const getPhaseName = () => {
    if (mode === 'stopwatch') return t('focusTimer.stopwatch');
    if (mode === 'target_timer') return t('focusTimer.targetTimer');
    if (pomodoroPhase === 'work') {
      return t('todo.cycleXofY', { current: pomodoroRound, total: totalPomodoroRounds });
    }
    if (pomodoroPhase === 'short_break') return t('focusTimer.shortBreak');
    return t('focusTimer.longBreak');
  };

  const totalTargetSec = targetTotalMinutes * 60;
  const overallPercent =
    totalTargetSec > 0 ? Math.min(100, Math.round((secondsElapsedTotal / totalTargetSec) * 100)) : 0;

  const handleFinishAndSave = async () => {
    setIsSubmitting(true);
    setSaveError(null);
    try {
      await stopAndLog(markCompleted, notes);
      setNotes('');
    } catch (err: unknown) {
      setSaveError(err instanceof Error ? err.message : t('nutrition.saveError'));
    } finally {
      setIsSubmitting(false);
    }
  };

  // 1. Minimized Responsive Docked Bar (Zero horizontal clipping, stacks cleanly above Workout dock!)
  if (!isModalOpen) {
    return (
      <div
        className={`fixed left-2.5 right-2.5 ${
          hasFloatingWorkoutPill
            ? 'bottom-[calc(8.5rem+env(safe-area-inset-bottom,0px))] lg:bottom-[5.25rem]'
            : 'bottom-[calc(4.65rem+env(safe-area-inset-bottom,0px))] lg:bottom-4'
        } lg:left-[calc(248px+1.5rem)] lg:right-6 z-40 pointer-events-none space-y-1.5`}
      >
        <div className="pointer-events-auto max-w-[740px] mx-auto space-y-1.5">
          <FocusAlarmStopBanner compact />
          <div
            onClick={openModal}
            className="min-h-[54px] px-3 py-2 rounded-[14px] bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-[0_10px_26px_rgba(0,0,0,0.32)] flex items-center gap-2.5 cursor-pointer"
          >
            <div className="w-8 h-8 rounded-[10px] bg-[var(--accent-soft)] text-[var(--accent-primary)] flex items-center justify-center shrink-0">
              {pomodoroPhase === 'work' ? (
                <Flame className="w-4 h-4" />
              ) : (
                <Coffee className="w-4 h-4" />
              )}
            </div>

            <div className="flex-1 min-w-0">
              <div className="text-[13.5px] font-semibold text-[var(--text-primary)] truncate">
                {taskTitle || t('focusTimer.session')}
              </div>
              <div className="flex items-center gap-1.5 text-[12px] text-[var(--text-secondary)] tabular-nums truncate">
                <span className="text-[var(--accent-primary)] font-semibold">
                  {mode === 'stopwatch'
                    ? formatTime(secondsElapsedTotal)
                    : formatTime(secondsRemaining)}
                </span>
                <span>·</span>
                <span>{getPhaseName()}</span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <Button
                variant="outline"
                size="xs"
                isIconOnly
                onClick={(e) => {
                  e.stopPropagation();
                  if (isRunning) pause();
                  else resume();
                }}
                aria-label={isRunning ? t('focusTimer.pause') : t('focusTimer.start')}
              >
                {isRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
              </Button>
              <Button
                variant="primary"
                size="xs"
                onClick={(e) => {
                  e.stopPropagation();
                  openModal();
                }}
                className="px-3 text-[12.5px] rounded-[10px]"
              >
                {t('nav.open')}
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 2. Clean Pomodoro / Focus Bottom Sheet Modal (DESIGN.html Screen 6 State 2)
  return (
    <Modal
      isOpen={isModalOpen}
      onClose={closeModal}
      size="md"
      hideCloseButton
    >
      <div className="space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-[12.5px] font-semibold text-[var(--accent-primary)]">
            {t('todo.pomodoroSheetEyebrow')}
          </span>
          <button
            type="button"
            onClick={closeModal}
            className="min-h-[44px] px-2 -mr-2 inline-flex items-center gap-1 text-[13px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <span>{t('activeWorkout.minimizeBtn')}</span>
            <ChevronDown className="w-4 h-4" />
          </button>
        </div>

        <div className="text-[18px] font-bold text-[var(--text-primary)] tracking-[-0.02em]">
          {taskTitle || t('focusTimer.session')}
        </div>

        {/* Mode Switcher */}
        <Tabs
          size="sm"
          selectedKey={mode}
          onSelectionChange={(k) => setMode(k as TimerMode)}
          tabs={[
            { id: 'pomodoro', label: t('todo.focusModePomodoro') },
            { id: 'target_timer', label: t('todo.focusModeTimer') },
            { id: 'stopwatch', label: t('todo.focusModeStopwatch') },
          ]}
        />

        {/* Large Tabular Countdown */}
        <div className="py-5 text-center space-y-1.5">
          <div className="text-[52px] leading-none font-bold tabular-nums tracking-[-0.04em] text-[var(--text-primary)]">
            {mode === 'stopwatch'
              ? formatTime(secondsElapsedTotal)
              : formatTime(secondsRemaining)}
          </div>
          <div className="text-[13px] text-[var(--text-secondary)]">
            {getPhaseName()} · {isRunning ? t('todo.deepWork') : t('focusTimer.onPause')}
          </div>
        </div>

        {/* Progress Bar */}
        <ProgressBar
          value={overallPercent}
          size="sm"
          label={`${t('focusTimer.accumulated')} ${Math.floor(secondsElapsedTotal / 60)} / ${targetTotalMinutes} ${t('common.minutes')}`}
        />

        {/* Pomodoro Block Strategy */}
        {mode === 'pomodoro' && (
          <div className="grid grid-cols-4 gap-1 p-1 rounded-[11px] bg-[var(--bg-well)] border border-[var(--border-subtle)]">
            {(
              [
                { id: '25m', label: '25m' },
                { id: '30m', label: '30m' },
                { id: '50m', label: '50m' },
                { id: 'single', label: '1×' },
              ] as Array<{ id: SplitStrategy; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSplitStrategy(opt.id)}
                className={`min-h-[40px] rounded-[8px] text-[12px] font-semibold transition-colors cursor-pointer ${
                  splitStrategy === opt.id
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}

        {/* 8-Second Alarm Presets (respects mute) */}
        <FocusAlarmControls />

        {/* Notes & Mark Completed */}
        <div className="space-y-2.5 pt-1">
          <label className="flex items-center gap-2.5 min-h-[44px] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={markCompleted}
              onChange={(e) => setMarkCompleted(e.target.checked)}
              className="w-4 h-4 rounded accent-[var(--accent-primary)]"
            />
            <span className="text-[13px] text-[var(--text-primary)] font-medium">
              {t('focusTimer.markCompleted')}
            </span>
          </label>

          <Input
            size="sm"
            placeholder={t('focusTimer.notesPlaceholder')}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        {saveError && (
          <div className="p-2.5 bg-[var(--status-err-bg)] text-[var(--status-err)] text-[12px] rounded-[10px]">
            {saveError}
          </div>
        )}

        {/* Primary Controls */}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <Button
            variant="outline"
            size="md"
            onClick={isRunning ? pause : resume}
          >
            {isRunning ? (
              <>
                <Pause className="w-4 h-4" />
                <span>{t('focusTimer.pause')}</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-current" />
                <span>{t('focusTimer.start')}</span>
              </>
            )}
          </Button>

          <Button
            variant="primary"
            size="md"
            isLoading={isSubmitting}
            onClick={handleFinishAndSave}
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{t('todo.saveAndComplete')}</span>
          </Button>
        </div>

        {/* Secondary Controls: Skip/Reset + Cancel/Discard */}
        {confirmingDiscard ? (
          <div className="p-3 rounded-[12px] bg-[var(--status-err-bg)] flex items-center justify-between gap-2">
            <span className="text-[12.5px] text-[var(--status-err)] font-medium">
              {t('focusTimer.confirmDiscard')}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <Button
                variant="outline"
                size="xs"
                onClick={() => setConfirmingDiscard(false)}
              >
                {t('common.cancel')}
              </Button>
              <Button
                variant="danger"
                size="xs"
                onClick={() => {
                  setConfirmingDiscard(false);
                  discard();
                }}
              >
                {t('focusTimer.confirmDiscardYes')}
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--border-subtle)]">
            {mode === 'pomodoro' ? (
              <Button variant="ghost" size="xs" onClick={skipPhase}>
                <FastForward className="w-3.5 h-3.5" />
                <span>{t('focusTimer.skip')}</span>
              </Button>
            ) : (
              <Button variant="ghost" size="xs" onClick={resetCurrentPhase}>
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t('focusTimer.reset')}</span>
              </Button>
            )}

            <Button
              variant="ghost"
              size="xs"
              onClick={() => setConfirmingDiscard(true)}
              className="text-[var(--status-err)] hover:text-[var(--status-err)]"
            >
              {t('todo.discardSessionBtn')}
            </Button>
          </div>
        )}
      </div>
    </Modal>
  );
};
