import { WorkoutHistoryItem } from '../model/types.ts';

const STORAGE_KEY = 'neverpaid_finished_workouts_v4';
const SYNC_QUEUE_KEY = 'neverpaid_workout_sync_queue_v1';

export interface PendingWorkoutSyncItem {
  workoutId: string;
  queuedAt: string;
  payload: {
    duration_seconds: number;
    exercises: unknown[];
  };
}

export const workoutHistoryStorage = {
  getAll(): WorkoutHistoryItem[] {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(
        (item): item is WorkoutHistoryItem =>
          Boolean(item && typeof item.id === 'string' && !/^seed-w-\d+$/.test(item.id))
      );
    } catch {
      return [];
    }
  },

  addWorkout(item: WorkoutHistoryItem) {
    if (typeof window === 'undefined') return;
    try {
      const current = this.getAll();
      const updated = [item, ...current.filter((w) => w.id !== item.id)];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // ignore
    }
  },

  removeWorkout(id: string) {
    if (typeof window === 'undefined') return;
    try {
      const current = this.getAll();
      const updated = current.filter((w) => w.id !== id);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // ignore
    }
  },

  getPendingQueue(): PendingWorkoutSyncItem[] {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(SYNC_QUEUE_KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? (parsed as PendingWorkoutSyncItem[]) : [];
    } catch {
      return [];
    }
  },

  enqueuePendingFinish(item: PendingWorkoutSyncItem) {
    if (typeof window === 'undefined') return;
    try {
      const queue = this.getPendingQueue().filter((q) => q.workoutId !== item.workoutId);
      queue.push(item);
      localStorage.setItem(SYNC_QUEUE_KEY, JSON.stringify(queue));
    } catch {
      // ignore
    }
  },

  markWorkoutSynced(workoutId: string) {
    if (typeof window === 'undefined') return;
    try {
      const queue = this.getPendingQueue().filter((q) => q.workoutId !== workoutId);
      localStorage.setItem(SYNC_QUEUE_KEY, JSON.stringify(queue));

      const current = this.getAll().map((w) =>
        w.id === workoutId ? { ...w, synced_offline: false } : w
      );
      localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
    } catch {
      // ignore
    }
  },

  async flushPendingQueue(
    postFn: (url: string, body: unknown) => Promise<unknown>
  ): Promise<number> {
    const queue = this.getPendingQueue();
    if (queue.length === 0) return 0;

    let syncedCount = 0;
    for (const entry of queue) {
      try {
        await postFn(`/workouts/${entry.workoutId}/finish`, entry.payload);
        this.markWorkoutSynced(entry.workoutId);
        syncedCount += 1;
      } catch {
        // Still offline or server error; keep in queue for next retry
      }
    }
    return syncedCount;
  },
};
