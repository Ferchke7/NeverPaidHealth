import { create } from 'zustand';
import { t } from '../../../shared/lib/i18n/i18n.ts';
import {
  playRestCompleteSound,
  playCountdownTickSound,
} from '../../../shared/lib/audio/soundEffects.ts';

interface RestTimerState {
  isActive: boolean;
  targetEndTime: number | null;
  totalDurationSeconds: number;
  lastTickedSecond: number | null;
  startTimer: (seconds?: number) => void;
  stopTimer: () => void;
  addSeconds: (seconds: number) => void;
  getRemainingSeconds: () => number;
}

let activeIntervalId: ReturnType<typeof setInterval> | null = null;

function clearWatcher() {
  if (activeIntervalId !== null) {
    clearInterval(activeIntervalId);
    activeIntervalId = null;
  }
}

function requestNotificationPermissionSafely() {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission === 'default') {
    Notification.requestPermission().catch(() => {});
  }
}

function fireRestCompleteNotification() {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission === 'granted') {
    try {
      new Notification(t('activeWorkout.restCompletedTitle'), {
        body: t('activeWorkout.restCompletedBody'),
        tag: 'duda-rest-timer',
        renotify: true,
      } as NotificationOptions);
    } catch {
      // Ignore environments where Notification constructor is restricted
    }
  }
}

export const useRestTimerStore = create<RestTimerState>((set, get) => {
  const completeTimer = () => {
    clearWatcher();
    if (!get().isActive) return;
    set({ isActive: false, targetEndTime: null, lastTickedSecond: null });
    playRestCompleteSound();
    fireRestCompleteNotification();
  };

  const ensureWatcher = () => {
    clearWatcher();
    if (typeof window === 'undefined') return;
    activeIntervalId = setInterval(() => {
      const state = get();
      if (!state.isActive || !state.targetEndTime) {
        clearWatcher();
        return;
      }
      const diff = Math.ceil((state.targetEndTime - Date.now()) / 1000);
      if (diff <= 0) {
        completeTimer();
      } else if (diff <= 3 && diff >= 1 && state.lastTickedSecond !== diff) {
        set({ lastTickedSecond: diff });
        playCountdownTickSound(diff === 1);
      }
    }, 500);
  };

  return {
    isActive: false,
    targetEndTime: null,
    totalDurationSeconds: 90,
    lastTickedSecond: null,

    startTimer: (seconds = 90) => {
      const safeSeconds = Math.max(5, Math.round(seconds));
      const target = Date.now() + safeSeconds * 1000;
      requestNotificationPermissionSafely();
      set({
        isActive: true,
        targetEndTime: target,
        totalDurationSeconds: safeSeconds,
        lastTickedSecond: null,
      });
      ensureWatcher();
    },

    stopTimer: () => {
      clearWatcher();
      set({ isActive: false, targetEndTime: null, lastTickedSecond: null });
    },

    addSeconds: (seconds) => {
      const state = get();
      if (!state.isActive || !state.targetEndTime) return;
      const newTarget = Math.max(Date.now() + 1000, state.targetEndTime + seconds * 1000);
      const remaining = Math.ceil((newTarget - Date.now()) / 1000);
      set({
        targetEndTime: newTarget,
        totalDurationSeconds: Math.max(state.totalDurationSeconds, remaining),
      });
    },

    getRemainingSeconds: () => {
      const state = get();
      if (!state.isActive || !state.targetEndTime) return 0;
      const diff = Math.ceil((state.targetEndTime - Date.now()) / 1000);

      if (diff <= 0) {
        completeTimer();
        return 0;
      }

      if (diff <= 3 && diff >= 1 && state.lastTickedSecond !== diff) {
        set({ lastTickedSecond: diff });
        playCountdownTickSound(diff === 1);
      }

      return diff;
    },
  };
});
