import {
  TodoItem,
  DailyScheduleResponse,
  ActivityLogItem,
  TodoCategory,
  TodoPriority,
  TodoEventType,
} from '../model/types.ts';
import { generateUUID } from '../../../shared/lib/uuid.ts';
import { apiClient } from '../../../shared/api/client.ts';
import { toLocalDateKey } from '../../../shared/lib/dates.ts';
import { useAuthStore } from '../../user/model/authStore.ts';

const TODOS_STORAGE_KEY = 'neverpaid_todos_v2';
const TODOS_SEEDED_KEY = 'neverpaid_todos_seeded_v2';
const LOGS_STORAGE_KEY = 'neverpaid_activity_logs_v2';
const PROGRESS_STORAGE_KEY = 'neverpaid_todo_progress_v2';

interface DayProgressRecord {
  [todoIdAndDate: string]: {
    completed: boolean;
    completed_at?: string;
  };
}

export interface CreateTodoPayload {
  title: string;
  description?: string;
  category?: TodoCategory;
  priority?: TodoPriority;
  event_type?: TodoEventType;
  target_duration_minutes?: number;
  start_date?: string;
  end_date?: string;
  start_time?: string;
  end_time?: string;
  meeting_url?: string;
}

const DEFAULT_TODOS_RU: Array<Omit<TodoItem, 'id' | 'created_at' | 'updated_at'>> = [
  {
    user_id: 'local-user',
    title: 'Выпить 500 мл воды с утра',
    description: 'Утренняя гидратация перед завтраком',
    category: 'health',
    priority: 'high',
    event_type: 'habit',
    start_date: '',
    end_date: '',
    start_time: '08:00',
    target_duration_minutes: 5,
    total_spent_minutes: 0,
    status: 'pending',
  },
  {
    user_id: 'local-user',
    title: 'Силовая тренировка по программе',
    description: 'Выполнить рабочие подходы с контролем техники',
    category: 'workout',
    priority: 'high',
    event_type: 'habit',
    start_date: '',
    end_date: '',
    start_time: '18:00',
    target_duration_minutes: 60,
    total_spent_minutes: 0,
    status: 'pending',
  },
  {
    user_id: 'local-user',
    title: 'Белковый приём пищи (40г+ белка)',
    description: 'Восстановление после нагрузки',
    category: 'health',
    priority: 'medium',
    event_type: 'habit',
    start_date: '',
    end_date: '',
    start_time: '19:30',
    target_duration_minutes: 20,
    total_spent_minutes: 0,
    status: 'pending',
  },
  {
    user_id: 'local-user',
    title: 'Прогулка 8 000 шагов',
    description: 'Спокойная дневная активность',
    category: 'health',
    priority: 'medium',
    event_type: 'habit',
    start_date: '',
    end_date: '',
    start_time: '20:30',
    target_duration_minutes: 45,
    total_spent_minutes: 0,
    status: 'pending',
  },
];

const DEFAULT_TODOS_UZ: Array<Omit<TodoItem, 'id' | 'created_at' | 'updated_at'>> = [
  {
    user_id: 'local-user',
    title: 'Ertalab 500 ml suv ichish',
    description: 'Nonushtadan oldin ertalabki odat',
    category: 'health',
    priority: 'high',
    event_type: 'habit',
    start_date: '',
    end_date: '',
    start_time: '08:00',
    target_duration_minutes: 5,
    total_spent_minutes: 0,
    status: 'pending',
  },
  {
    user_id: 'local-user',
    title: 'Dastur bo‘yicha kuch mashg‘uloti',
    description: 'Barcha ishchi yondashuvlarni bajarish',
    category: 'workout',
    priority: 'high',
    event_type: 'habit',
    start_date: '',
    end_date: '',
    start_time: '18:00',
    target_duration_minutes: 60,
    total_spent_minutes: 0,
    status: 'pending',
  },
  {
    user_id: 'local-user',
    title: 'Oqsilga boy taom (40g+ oqsil)',
    description: 'Mashg‘ulotdan keyin tiklanish',
    category: 'health',
    priority: 'medium',
    event_type: 'habit',
    start_date: '',
    end_date: '',
    start_time: '19:30',
    target_duration_minutes: 20,
    total_spent_minutes: 0,
    status: 'pending',
  },
  {
    user_id: 'local-user',
    title: '8 000 qadam piyoda yurish',
    description: 'Kunlik yengil faollik',
    category: 'health',
    priority: 'medium',
    event_type: 'habit',
    start_date: '',
    end_date: '',
    start_time: '20:30',
    target_duration_minutes: 45,
    total_spent_minutes: 0,
    status: 'pending',
  },
];

const DEFAULT_TODOS_EN: Array<Omit<TodoItem, 'id' | 'created_at' | 'updated_at'>> = [
  {
    user_id: 'local-user',
    title: 'Drink 500 ml water in the morning',
    description: 'Morning hydration habit before breakfast',
    category: 'health',
    priority: 'high',
    event_type: 'habit',
    start_date: '',
    end_date: '',
    start_time: '08:00',
    target_duration_minutes: 5,
    total_spent_minutes: 0,
    status: 'pending',
  },
  {
    user_id: 'local-user',
    title: 'Strength workout as scheduled',
    description: 'Complete working sets with controlled form',
    category: 'workout',
    priority: 'high',
    event_type: 'habit',
    start_date: '',
    end_date: '',
    start_time: '18:00',
    target_duration_minutes: 60,
    total_spent_minutes: 0,
    status: 'pending',
  },
  {
    user_id: 'local-user',
    title: 'High-protein meal (40g+ protein)',
    description: 'Post-workout recovery nutrition',
    category: 'health',
    priority: 'medium',
    event_type: 'habit',
    start_date: '',
    end_date: '',
    start_time: '19:30',
    target_duration_minutes: 20,
    total_spent_minutes: 0,
    status: 'pending',
  },
  {
    user_id: 'local-user',
    title: 'Walk 8,000 steps',
    description: 'Steady daily movement',
    category: 'health',
    priority: 'medium',
    event_type: 'habit',
    start_date: '',
    end_date: '',
    start_time: '20:30',
    target_duration_minutes: 45,
    total_spent_minutes: 0,
    status: 'pending',
  },
];

function getDefaultTodosForLanguage(): Array<Omit<TodoItem, 'id' | 'created_at' | 'updated_at'>> {
  const lang = typeof window !== 'undefined' ? localStorage.getItem('np_app_lang') : 'ru';
  if (lang === 'uz') return DEFAULT_TODOS_UZ;
  if (lang === 'en') return DEFAULT_TODOS_EN;
  return DEFAULT_TODOS_RU;
}

function loadStoredTodos(): TodoItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(TODOS_STORAGE_KEY);
    const hasSeeded = localStorage.getItem(TODOS_SEEDED_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        if (parsed.length > 0 || hasSeeded) {
          return parsed;
        }
      }
    }
  } catch {
    // fallback
  }

  const nowIso = new Date().toISOString();
  const seedList = getDefaultTodosForLanguage();
  const seeded: TodoItem[] = seedList.map((def) => ({
    ...def,
    id: generateUUID(),
    created_at: nowIso,
    updated_at: nowIso,
  }));
  saveStoredTodos(seeded);
  try {
    localStorage.setItem(TODOS_SEEDED_KEY, 'true');
  } catch {
    // ignore
  }
  return seeded;
}

function saveStoredTodos(todos: TodoItem[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(TODOS_STORAGE_KEY, JSON.stringify(todos));
  } catch {
    // ignore
  }
}

function loadStoredLogs(): ActivityLogItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LOGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // fallback
  }
  return [];
}

function saveStoredLogs(logs: ActivityLogItem[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LOGS_STORAGE_KEY, JSON.stringify(logs));
  } catch {
    // ignore
  }
}

function loadProgressMap(): DayProgressRecord {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // fallback
  }
  return {};
}

function saveProgressMap(map: DayProgressRecord) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export const todoStorage = {
  getDailySchedule(dateStr: string): DailyScheduleResponse {
    const allTodos = loadStoredTodos();
    const progressMap = loadProgressMap();
    const allLogs = loadStoredLogs();

    const dayLogs = allLogs.filter(
      (l) => l.log_date === dateStr || l.started_at?.startsWith(dateStr)
    );
    // Focus minutes strictly exclude simple checkbox completions (session_type === 'task_completed')!
    const focusLogs = dayLogs.filter((l) => l.session_type !== 'task_completed');

    const dayTodos = allTodos
      .filter((t) => {
        if (t.event_type === 'habit') {
          return !t.start_date || dateStr >= t.start_date;
        }
        const start = t.start_date || dateStr;
        const end = t.end_date || start;
        return dateStr >= start && dateStr <= end;
      })
      .map((t) => {
        const key = `${t.id}_${dateStr}`;
        const record = progressMap[key];
        const isDone = record
          ? record.completed
          : t.start_date === dateStr
          ? t.status === 'completed'
          : false;

        const spentOnDay = focusLogs
          .filter((l) => l.todo_id === t.id)
          .reduce((acc, l) => acc + (l.duration_minutes || 0), 0);

        return {
          ...t,
          total_spent_minutes: spentOnDay,
          status: isDone ? ('completed' as const) : ('pending' as const),
          completed_at: record?.completed_at,
        };
      });

    const completedCount = dayTodos.filter((t) => t.status === 'completed').length;
    const totalPlannedMins = dayTodos.reduce(
      (sum, t) => sum + (t.target_duration_minutes || 0),
      0
    );
    const totalSpentMins = focusLogs.reduce(
      (sum, l) => sum + (l.duration_minutes || 0),
      0
    );

    return {
      date: dateStr,
      total_tasks: dayTodos.length,
      completed_tasks: completedCount,
      total_planned_minutes: totalPlannedMins,
      total_spent_minutes: totalSpentMins,
      todos: dayTodos,
      recent_logs: dayLogs,
    };
  },

  createTodo(payload: CreateTodoPayload): TodoItem {
    const title = (payload.title || '').trim();
    if (!title) {
      throw new Error('Title cannot be empty');
    }

    const allTodos = loadStoredTodos();
    const nowIso = new Date().toISOString();
    const dateStr = payload.start_date || toLocalDateKey(new Date());
    const eventType: TodoEventType = payload.event_type || 'task';

    const newTodo: TodoItem = {
      id: generateUUID(),
      user_id:
        (typeof window !== 'undefined' && useAuthStore.getState().user?.id) ||
        'local-user',
      title,
      description: (payload.description || '').trim(),
      category: payload.category || 'workout',
      priority: payload.priority || 'medium',
      event_type: eventType,
      start_date: dateStr,
      end_date: eventType === 'habit' ? '2099-12-31' : payload.end_date || dateStr,
      start_time: payload.start_time || undefined,
      end_time: payload.end_time || undefined,
      target_duration_minutes: Math.max(
        1,
        Number(payload.target_duration_minutes) || 25
      ),
      total_spent_minutes: 0,
      meeting_url: payload.meeting_url?.trim() || undefined,
      status: 'pending',
      created_at: nowIso,
      updated_at: nowIso,
    };

    allTodos.unshift(newTodo);
    saveStoredTodos(allTodos);

    if (typeof window !== 'undefined' && useAuthStore.getState().isAuthenticated) {
      apiClient
        .post<TodoItem>('/todos', {
          title: newTodo.title,
          description: newTodo.description || undefined,
          category: newTodo.category,
          priority: newTodo.priority,
          event_type: newTodo.event_type,
          start_date: newTodo.start_date,
          end_date: newTodo.end_date,
          start_time: newTodo.start_time || undefined,
          end_time: newTodo.end_time || undefined,
          target_duration_minutes: newTodo.target_duration_minutes,
          meeting_url: newTodo.meeting_url || undefined,
        })
        .then((created) => {
          if (!created?.id) return;
          const mergedCreated: TodoItem = {
            ...created,
            event_type: created.event_type || eventType,
          };
          const current = loadStoredTodos().filter(
            (t) => t.id !== newTodo.id && t.id !== mergedCreated.id
          );
          current.unshift(mergedCreated);
          saveStoredTodos(current);
        })
        .catch((err) => {
          console.warn('Backend sync failed, kept safely in local storage:', err);
        });
    }

    return newTodo;
  },

  async createTodoAndSync(payload: CreateTodoPayload): Promise<TodoItem> {
    const title = (payload.title || '').trim();
    if (!title) {
      throw new Error('Title cannot be empty');
    }

    const eventType: TodoEventType = payload.event_type || 'task';

    if (typeof window !== 'undefined' && useAuthStore.getState().isAuthenticated) {
      const dateStr = payload.start_date || toLocalDateKey(new Date());
      try {
        const created = await apiClient.post<TodoItem>('/todos', {
          title,
          description: (payload.description || '').trim() || undefined,
          category: payload.category || 'workout',
          priority: payload.priority || 'medium',
          event_type: eventType,
          start_date: dateStr,
          end_date:
            eventType === 'habit' ? '2099-12-31' : payload.end_date || dateStr,
          start_time: payload.start_time || undefined,
          end_time: payload.end_time || undefined,
          target_duration_minutes: Math.max(
            1,
            Number(payload.target_duration_minutes) || 25
          ),
          meeting_url: payload.meeting_url?.trim() || undefined,
        });
        if (created?.id) {
          const mergedCreated: TodoItem = {
            ...created,
            event_type: created.event_type || eventType,
          };
          const allTodos = loadStoredTodos().filter((t) => t.id !== mergedCreated.id);
          allTodos.unshift(mergedCreated);
          saveStoredTodos(allTodos);
          return mergedCreated;
        }
      } catch (err) {
        console.warn('Backend create failed, falling back to local storage:', err);
      }
    }

    return this.createTodo(payload);
  },

  toggleTodo(
    id: string,
    dateStr: string,
    syncRemote = true
  ): { completed: boolean; todo: TodoItem | null } {
    const allTodos = loadStoredTodos();
    const target = allTodos.find((t) => t.id === id);
    if (!target) {
      if (syncRemote && typeof window !== 'undefined' && useAuthStore.getState().isAuthenticated) {
        apiClient.post(`/todos/${id}/toggle?date=${dateStr}`).catch(() => {});
      }
      return { completed: false, todo: null };
    }

    const progressMap = loadProgressMap();
    const key = `${id}_${dateStr}`;
    const wasCompleted = progressMap[key]
      ? progressMap[key].completed
      : target.start_date === dateStr
      ? target.status === 'completed'
      : false;
    const nowCompleted = !wasCompleted;

    const nowIso = new Date().toISOString();
    progressMap[key] = {
      completed: nowCompleted,
      completed_at: nowCompleted ? nowIso : undefined,
    };
    saveProgressMap(progressMap);

    // Log task completion WITHOUT adding fake focus duration_minutes (prevents double-counting!)
    const logs = loadStoredLogs();
    if (nowCompleted) {
      logs.unshift({
        id: generateUUID(),
        user_id:
          (typeof window !== 'undefined' && useAuthStore.getState().user?.id) ||
          'local-user',
        todo_id: target.id,
        task_title: target.title,
        category: target.category,
        log_date: dateStr,
        started_at: nowIso,
        ended_at: nowIso,
        duration_minutes: 0,
        session_type: 'task_completed',
        created_at: nowIso,
      });
    } else {
      // ONLY remove 'task_completed' log; NEVER delete real Pomodoro / Stopwatch focus logs!
      const idx = logs.findIndex(
        (l) =>
          l.todo_id === id &&
          l.session_type === 'task_completed' &&
          (l.log_date === dateStr || l.started_at?.startsWith(dateStr))
      );
      if (idx !== -1) logs.splice(idx, 1);
    }
    saveStoredLogs(logs);

    if (syncRemote && typeof window !== 'undefined' && useAuthStore.getState().isAuthenticated) {
      apiClient.post(`/todos/${id}/toggle?date=${dateStr}`).catch(() => {});
    }

    return {
      completed: nowCompleted,
      todo: { ...target, status: nowCompleted ? 'completed' : 'pending' },
    };
  },

  async toggleTodoAndSync(
    id: string,
    dateStr: string
  ): Promise<{ completed: boolean; todo: TodoItem | null }> {
    if (typeof window !== 'undefined' && useAuthStore.getState().isAuthenticated) {
      try {
        const updated = await apiClient.post<TodoItem>(
          `/todos/${id}/toggle?date=${dateStr}`
        );
        this.toggleTodo(id, dateStr, false);
        return {
          completed: updated.status === 'completed',
          todo: updated,
        };
      } catch {
        // Fallback safely to local storage
      }
    }
    return this.toggleTodo(id, dateStr, false);
  },

  recordLocalFocusSession(params: {
    todoId?: string;
    taskTitle: string;
    category?: TodoCategory;
    durationMinutes: number;
    sessionType: string;
    notes?: string;
    markCompleted?: boolean;
    date?: string;
  }): ActivityLogItem {
    const now = Date.now();
    const durationMins = Math.max(1, Math.round(params.durationMinutes || 1));
    const startedAtIso = new Date(now - durationMins * 60_000).toISOString();
    const endedAtIso = new Date(now).toISOString();
    const dateStr = params.date || toLocalDateKey(now);

    const logItem: ActivityLogItem = {
      id: generateUUID(),
      user_id:
        (typeof window !== 'undefined' && useAuthStore.getState().user?.id) ||
        'local-user',
      todo_id: params.todoId,
      task_title: params.taskTitle,
      category: params.category || 'work',
      log_date: dateStr,
      started_at: startedAtIso,
      ended_at: endedAtIso,
      duration_minutes: durationMins,
      session_type: params.sessionType,
      notes: params.notes?.trim() || undefined,
      created_at: endedAtIso,
    };

    const logs = loadStoredLogs();
    logs.unshift(logItem);
    saveStoredLogs(logs);

    if (params.todoId && params.markCompleted) {
      const progressMap = loadProgressMap();
      progressMap[`${params.todoId}_${dateStr}`] = {
        completed: true,
        completed_at: endedAtIso,
      };
      saveProgressMap(progressMap);
    }

    return logItem;
  },

  updateTodo(
    id: string,
    data: Partial<Omit<TodoItem, 'id' | 'created_at' | 'updated_at'>>,
    syncRemote = true
  ): TodoItem | null {
    const allTodos = loadStoredTodos();
    const idx = allTodos.findIndex((t) => t.id === id);
    if (idx === -1) {
      if (syncRemote && typeof window !== 'undefined' && useAuthStore.getState().isAuthenticated) {
        apiClient.put(`/todos/${id}`, data).catch(() => {});
      }
      return null;
    }

    const updated: TodoItem = {
      ...allTodos[idx],
      ...data,
      updated_at: new Date().toISOString(),
    };
    allTodos[idx] = updated;
    saveStoredTodos(allTodos);

    if (syncRemote && typeof window !== 'undefined' && useAuthStore.getState().isAuthenticated) {
      apiClient.put(`/todos/${id}`, data).catch(() => {});
    }

    return updated;
  },

  async updateTodoAndSync(
    id: string,
    data: Partial<Omit<TodoItem, 'id' | 'created_at' | 'updated_at'>>
  ): Promise<TodoItem | null> {
    if (typeof window !== 'undefined' && useAuthStore.getState().isAuthenticated) {
      try {
        const updated = await apiClient.put<TodoItem>(`/todos/${id}`, data);
        this.updateTodo(id, data, false);
        return {
          ...updated,
          event_type: data.event_type || updated.event_type,
        };
      } catch (err) {
        if (!loadStoredTodos().some((t) => t.id === id)) {
          throw err;
        }
      }
    }
    return this.updateTodo(id, data, false);
  },

  deleteTodo(id: string, syncRemote = true): boolean {
    const allTodos = loadStoredTodos();
    const filtered = allTodos.filter((t) => t.id !== id);
    const removedLocal = filtered.length !== allTodos.length;
    if (removedLocal) {
      saveStoredTodos(filtered);
    }

    if (syncRemote && typeof window !== 'undefined' && useAuthStore.getState().isAuthenticated) {
      apiClient.delete(`/todos/${id}`).catch(() => {});
      return true;
    }

    return removedLocal;
  },

  async deleteTodoAndSync(id: string): Promise<boolean> {
    const removedLocal = this.deleteTodo(id, false);
    if (typeof window !== 'undefined' && useAuthStore.getState().isAuthenticated) {
      try {
        await apiClient.delete(`/todos/${id}`);
        return true;
      } catch {
        return removedLocal;
      }
    }
    return removedLocal;
  },

  getActivityLogs(dateStr?: string): ActivityLogItem[] {
    const logs = loadStoredLogs();
    if (!dateStr) return logs;
    return logs.filter(
      (l) => l.log_date === dateStr || l.started_at?.startsWith(dateStr)
    );
  },

  deleteActivityLog(id: string, syncRemote = true): boolean {
    const logs = loadStoredLogs();
    const filtered = logs.filter((l) => l.id !== id);
    saveStoredLogs(filtered);

    if (syncRemote && typeof window !== 'undefined' && useAuthStore.getState().isAuthenticated) {
      apiClient.delete(`/todos/activity-logs/${id}`).catch(() => {});
    }

    return true;
  },

  async deleteActivityLogAndSync(id: string): Promise<boolean> {
    this.deleteActivityLog(id, false);
    if (typeof window !== 'undefined' && useAuthStore.getState().isAuthenticated) {
      try {
        await apiClient.delete(`/todos/activity-logs/${id}`);
      } catch {
        // already removed locally
      }
    }
    return true;
  },
};
