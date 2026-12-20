import React, { useMemo, useState } from 'react';
import {
  ListTodo,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  History,
  AlertCircle,
  X,
  Calendar,
  Timer,
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../../shared/api/client.ts';
import { Button } from '../../../shared/ui/button.tsx';
import { Card } from '../../../shared/ui/card.tsx';
import { Modal } from '../../../shared/ui/modal.tsx';
import { Tabs } from '../../../shared/ui/tabs.tsx';
import { Skeleton } from '../../../shared/ui/skeleton.tsx';
import {
  TodoItem,
  DailyScheduleResponse,
  ActivityLogItem,
  TodoCategory,
} from '../../../entities/todo/model/types.ts';
import { invalidateTodoQueries } from '../../../entities/todo/api/todoQueries.ts';
import { todoStorage, CreateTodoPayload } from '../../../entities/todo/api/todoStorage.ts';
import { useFocusTimerStore } from '../../../features/focus-timer/model/focusTimerStore.ts';
import { useAuthStore } from '../../../entities/user/model/authStore.ts';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';
import { usePageSEO } from '../../../shared/lib/seo/usePageSEO.ts';
import { toLocalDateKey, formatDate } from '../../../shared/lib/dates.ts';
import {
  playTaskCompleteSound,
  playTaskUncheckSound,
} from '../../../shared/lib/audio/soundEffects.ts';
import { CreateTodoModal } from './CreateTodoModal.tsx';
import { TodoDaySummary } from './TodoDaySummary.tsx';
import { TodoQuickAdd } from './TodoQuickAdd.tsx';
import { TodoItemCard } from './TodoItemCard.tsx';
import { TodoActivityLog } from './TodoActivityLog.tsx';
import { ConfirmDeleteModal } from './ConfirmDeleteModal.tsx';

function parseLocalDateKey(dateStr: string): Date {
  const parts = dateStr.split('-').map(Number);
  if (parts.length === 3 && !parts.some(isNaN)) {
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }
  return new Date();
}

export const TodoCalendarPage: React.FC = () => {
  usePageSEO({ pageKey: 'todo', canonicalPath: '/todo' });
  const { t, language } = useTranslation();
  const queryClient = useQueryClient();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const authUserId = useAuthStore((s) => s.user?.id);

  const [selectedDate, setSelectedDate] = useState(() => toLocalDateKey(new Date()));
  const [isDateModalOpen, setIsDateModalOpen] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingTodo, setEditingTodo] = useState<TodoItem | null>(null);
  const [deletingTodo, setDeletingTodo] = useState<TodoItem | null>(null);
  const [deletingLogId, setDeletingLogId] = useState<string | null>(null);
  const [taskFilter, setTaskFilter] = useState<'all' | 'active' | 'completed'>('all');
  const [isActivityLogOpen, setIsActivityLogOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const isTimerActive = useFocusTimerStore((s) => s.isActive);
  const startForTodo = useFocusTimerStore((s) => s.startForTodo);
  const startQuickSession = useFocusTimerStore((s) => s.startQuickSession);
  const openTimerModal = useFocusTimerStore((s) => s.openModal);

  // 1. Fetch Daily Schedule (avoid seed flash when authenticated)
  const { data: schedule, isLoading: isLoadingDay } = useQuery<DailyScheduleResponse>({
    queryKey: ['todos-daily', authUserId || 'guest', selectedDate],
    initialData: () =>
      isAuthenticated ? undefined : todoStorage.getDailySchedule(selectedDate),
    queryFn: async () => {
      const local = todoStorage.getDailySchedule(selectedDate);
      if (!isAuthenticated) {
        return local;
      }
      try {
        const res = await apiClient<DailyScheduleResponse>(`/todos?date=${selectedDate}`);
        if (res && Array.isArray(res.todos)) {
          const backendIds = new Set(res.todos.map((item) => item.id));
          const localOnly = local.todos.filter(
            (item) =>
              item.user_id !== 'local-user' &&
              (!authUserId || item.user_id === authUserId) &&
              !backendIds.has(item.id)
          );
          const mergedTodos = [...localOnly, ...res.todos];
          const recentLogs = Array.isArray(res.recent_logs)
            ? res.recent_logs
            : local.recent_logs || [];
          const focusOnlyMins =
            recentLogs.length > 0
              ? recentLogs
                  .filter((l) => l.session_type !== 'task_completed')
                  .reduce((sum, l) => sum + (l.duration_minutes || 0), 0)
              : res.total_spent_minutes || 0;

          return {
            ...res,
            todos: mergedTodos,
            total_tasks: mergedTodos.length,
            completed_tasks: mergedTodos.filter((item) => item.status === 'completed')
              .length,
            total_spent_minutes: focusOnlyMins,
          };
        }
      } catch {
        // Offline fallback
      }
      return local;
    },
  });

  // 2. Fetch Activity Logs
  const { data: rawActivityLogs } = useQuery<ActivityLogItem[]>({
    queryKey: ['activity-logs', authUserId || 'guest', selectedDate],
    initialData: () =>
      isAuthenticated ? undefined : todoStorage.getActivityLogs(selectedDate),
    queryFn: async () => {
      const localLogs = todoStorage.getActivityLogs(selectedDate);
      if (!isAuthenticated) {
        return localLogs;
      }
      try {
        const res = await apiClient<ActivityLogItem[]>(
          `/todos/activity-logs?date=${selectedDate}`
        );
        if (Array.isArray(res)) return res;
      } catch {
        // Offline fallback
      }
      return localLogs;
    },
  });
  const activityLogs = Array.isArray(rawActivityLogs) ? rawActivityLogs : [];

  // 3. Mutations
  const createTodoMutation = useMutation({
    mutationFn: async (newTodo: CreateTodoPayload) => {
      setActionError(null);
      return todoStorage.createTodoAndSync(newTodo);
    },
    onError: (err: unknown) => {
      setActionError(err instanceof Error ? err.message : t('todo.taskError'));
    },
    onSuccess: () => {
      invalidateTodoQueries(queryClient);
      setIsCreateModalOpen(false);
      setActionError(null);
    },
  });

  const updateTodoMutation = useMutation({
    mutationFn: async ({
      id,
      data,
    }: {
      id: string;
      data: Partial<Omit<TodoItem, 'id' | 'created_at' | 'updated_at'>>;
    }) => {
      setActionError(null);
      return todoStorage.updateTodoAndSync(id, data);
    },
    onError: (err: unknown) => {
      setActionError(err instanceof Error ? err.message : t('todo.taskError'));
    },
    onSuccess: () => {
      invalidateTodoQueries(queryClient);
      setEditingTodo(null);
      setActionError(null);
    },
  });

  const toggleTodoMutation = useMutation({
    mutationFn: async (id: string) => {
      return todoStorage.toggleTodoAndSync(id, selectedDate);
    },
    onSuccess: ({ completed }) => {
      if (completed) {
        playTaskCompleteSound();
      } else {
        playTaskUncheckSound();
      }
      invalidateTodoQueries(queryClient);
    },
  });

  const deleteTodoMutation = useMutation({
    mutationFn: async (id: string) => {
      return todoStorage.deleteTodoAndSync(id);
    },
    onSuccess: (_, id) => {
      if (editingTodo?.id === id) {
        setEditingTodo(null);
      }
      useFocusTimerStore.setState((s) => (s.todoId === id ? { todoId: null } : s));
      invalidateTodoQueries(queryClient);
      setDeletingTodo(null);
    },
  });

  const deleteActivityLogMutation = useMutation({
    mutationFn: async (id: string) => {
      return todoStorage.deleteActivityLogAndSync(id);
    },
    onSuccess: () => {
      invalidateTodoQueries(queryClient);
      setDeletingLogId(null);
    },
  });

  const handleQuickAdd = (title: string, category: TodoCategory) => {
    createTodoMutation.mutate({
      title,
      category,
      priority: 'medium',
      event_type: 'task',
      start_date: selectedDate,
      end_date: selectedDate,
      target_duration_minutes: 25,
    });
  };

  const handleMoveToTomorrow = (item: TodoItem) => {
    const currentStart = item.start_date || selectedDate;
    const d = parseLocalDateKey(currentStart);
    d.setDate(d.getDate() + 1);
    const nextDate = toLocalDateKey(d);
    updateTodoMutation.mutate({
      id: item.id,
      data: {
        title: item.title,
        description: item.description,
        category: item.category,
        priority: item.priority,
        event_type: item.event_type,
        start_date: nextDate,
        end_date: nextDate,
        start_time: item.start_time,
        end_time: item.end_time,
        target_duration_minutes: item.target_duration_minutes,
      },
    });
  };

  const handleShiftWeek = (days: number) => {
    const current = parseLocalDateKey(selectedDate);
    current.setDate(current.getDate() + days);
    setSelectedDate(toLocalDateKey(current));
  };

  const todayStr = toLocalDateKey(new Date());
  const isSelectedToday = selectedDate === todayStr;

  const formattedDate = useMemo(
    () => formatDate(selectedDate, language),
    [selectedDate, language]
  );

  // 7-day Mon..Sun strip
  const weekDays = useMemo(() => {
    const anchor = parseLocalDateKey(selectedDate);
    const dayOfWeek = anchor.getDay();
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(
      anchor.getFullYear(),
      anchor.getMonth(),
      anchor.getDate() + diffToMonday
    );
    const locale =
      language === 'ru' ? 'ru-RU' : language === 'uz' ? 'uz-Latn-UZ' : 'en-US';
    const weekdayFormatter = new Intl.DateTimeFormat(locale, { weekday: 'short' });

    return Array.from({ length: 7 }, (_, i) => {
      const day = new Date(
        monday.getFullYear(),
        monday.getMonth(),
        monday.getDate() + i
      );
      const key = toLocalDateKey(day);
      return {
        key,
        weekday: weekdayFormatter.format(day),
        dayNum: day.getDate(),
        isToday: key === todayStr,
        isSelected: key === selectedDate,
      };
    });
  }, [selectedDate, todayStr, language]);

  const todos = Array.isArray(schedule?.todos) ? schedule.todos : [];
  const completedTasks = schedule?.completed_tasks || 0;
  const totalTasks = schedule?.total_tasks || 0;

  // Prefer activityLogs focus calculation when available so UI updates live
  const computedFocusMinutes = useMemo(() => {
    const fromLogs = activityLogs
      .filter((l) => l.session_type !== 'task_completed')
      .reduce((sum, l) => sum + (l.duration_minutes || 0), 0);
    return Math.max(fromLogs, schedule?.total_spent_minutes || 0);
  }, [activityLogs, schedule?.total_spent_minutes]);

  const filteredTodos = useMemo(() => {
    if (taskFilter === 'active') return todos.filter((item) => item.status !== 'completed');
    if (taskFilter === 'completed') return todos.filter((item) => item.status === 'completed');
    return todos;
  }, [todos, taskFilter]);

  return (
    <div className="space-y-4">
      {/* Error Banner */}
      {actionError && (
        <div className="flex items-center justify-between px-3.5 py-2.5 bg-[var(--status-err-bg)] border border-[var(--status-err)]/30 rounded-[12px] text-[var(--status-err)] text-xs">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span className="font-medium">{actionError}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="w-8 h-8 rounded-[8px] flex items-center justify-center cursor-pointer"
            aria-label={t('common.close')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Compact Header */}
      <header className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-[22px] sm:text-2xl font-extrabold tracking-tight text-[var(--text-primary)] truncate">
            {t('todo.planTitle')}
          </h1>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              if (isTimerActive) {
                openTimerModal();
              } else {
                startQuickSession(t('focusTimer.session'), 'work', 25, '25m', 'pomodoro');
              }
            }}
          >
            <Timer className="w-4 h-4 text-[var(--accent-primary)]" />
            <span className="hidden sm:inline">{t('todo.focus')}</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            isIconOnly
            onClick={() => setIsDateModalOpen(true)}
            title={t('todo.calendar')}
            aria-label={t('todo.calendar')}
          >
            <Calendar className="w-4 h-4" />
          </Button>
        </div>
      </header>

      {/* 7-Day Week Strip */}
      <Card className="p-2.5">
        <div className="flex items-center justify-between gap-1 mb-1.5 px-1">
          <button
            type="button"
            onClick={() => handleShiftWeek(-7)}
            className="w-8 h-8 rounded-[8px] hover:bg-[var(--bg-well)] text-[var(--text-secondary)] flex items-center justify-center cursor-pointer"
            aria-label={t('todo.prevDay')}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          {!isSelectedToday ? (
            <button
              type="button"
              onClick={() => setSelectedDate(todayStr)}
              className="text-xs font-semibold text-[var(--accent-primary)] hover:underline cursor-pointer"
            >
              {t('todo.today')}
            </button>
          ) : (
            <span className="text-xs font-semibold text-[var(--text-secondary)]">
              {formattedDate}
            </span>
          )}

          <button
            type="button"
            onClick={() => handleShiftWeek(7)}
            className="w-8 h-8 rounded-[8px] hover:bg-[var(--bg-well)] text-[var(--text-secondary)] flex items-center justify-center cursor-pointer"
            aria-label={t('todo.nextDay')}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1">
          {weekDays.map((day) => (
            <button
              key={day.key}
              type="button"
              onClick={() => setSelectedDate(day.key)}
              className={`min-h-[52px] rounded-[10px] border flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                day.isSelected
                  ? 'bg-[var(--cta-bg)] border-[var(--cta-bg)] text-[var(--cta-fg)]'
                  : 'bg-[var(--bg-well)] border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-subtle)]'
              }`}
            >
              <span className="text-[10px] uppercase font-semibold tracking-wide opacity-80">
                {day.weekday}
              </span>
              <span className="text-sm font-extrabold tabular-nums flex items-center gap-1">
                {day.dayNum}
                {day.isToday && !day.isSelected && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-primary)]" />
                )}
              </span>
            </button>
          ))}
        </div>
      </Card>

      {/* Single Clean Progress Summary */}
      <TodoDaySummary
        completedTasks={completedTasks}
        totalTasks={totalTasks}
        totalSpentMinutes={computedFocusMinutes}
      />

      {/* Single Inline Quick Add */}
      <TodoQuickAdd
        onAdd={handleQuickAdd}
        onOpenDetailed={() => {
          setEditingTodo(null);
          setIsCreateModalOpen(true);
        }}
        isLoading={createTodoMutation.isPending}
      />

      {/* Filter Tabs (shown when tasks exist) */}
      {todos.length > 0 && (
        <Tabs
          size="sm"
          selectedKey={taskFilter}
          onSelectionChange={(k) => setTaskFilter(k as 'all' | 'active' | 'completed')}
          items={[
            { key: 'all', label: `${t('todo.filterAll')} (${todos.length})` },
            {
              key: 'active',
              label: `${t('todo.filterActive')} (${Math.max(0, todos.length - completedTasks)})`,
            },
            {
              key: 'completed',
              label: `${t('todo.filterCompleted')} (${completedTasks})`,
            },
          ]}
        />
      )}

      {/* Clean Divider Task List */}
      {isLoadingDay && !schedule ? (
        <div className="space-y-2">
          <Skeleton className="h-16 w-full" variant="rounded" />
          <Skeleton className="h-16 w-full" variant="rounded" />
          <Skeleton className="h-16 w-full" variant="rounded" />
        </div>
      ) : todos.length === 0 ? (
        <Card className="p-6 text-center space-y-3">
          <div className="w-10 h-10 rounded-[12px] bg-[var(--bg-well)] border border-[var(--border-subtle)] flex items-center justify-center mx-auto text-[var(--accent-primary)]">
            <ListTodo className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              {t('todo.noTasks', { date: formattedDate })}
            </h2>
            <p className="text-xs text-[var(--text-secondary)] max-w-sm mx-auto">
              {t('todo.noTasksDesc')}
            </p>
          </div>
        </Card>
      ) : filteredTodos.length === 0 ? (
        <Card className="p-5 text-center text-xs text-[var(--text-secondary)]">
          {t('todo.noFilteredTasks', {
            filter:
              taskFilter === 'active'
                ? t('todo.filterActive')
                : taskFilter === 'completed'
                ? t('todo.filterCompleted')
                : t('todo.filterAll'),
          })}
        </Card>
      ) : (
        <Card className="divide-y divide-[var(--border-subtle)] overflow-visible">
          {filteredTodos.map((item) => (
            <TodoItemCard
              key={item.id}
              item={item}
              isToday={isSelectedToday}
              onToggle={(id) => toggleTodoMutation.mutate(id)}
              onStartFocus={(target) =>
                startForTodo({
                  todoId: target.id,
                  title: target.title,
                  category: target.category,
                  targetDurationMinutes: target.target_duration_minutes,
                })
              }
              onMoveToTomorrow={handleMoveToTomorrow}
              onEdit={(target) => setEditingTodo(target)}
              onDelete={(target) => setDeletingTodo(target)}
            />
          ))}
        </Card>
      )}

      {/* Optional Collapsible Activity Log */}
      {activityLogs.length > 0 && (
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setIsActivityLogOpen((prev) => !prev)}
            className="w-full min-h-[44px] flex items-center justify-between px-4 py-2.5 rounded-[12px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-semibold text-[var(--text-secondary)] transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2 text-[var(--text-primary)]">
              <History className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
              <span>{t('todo.activityLogToggle')}</span>
              <span className="text-[var(--text-muted)] tabular-nums">
                ({activityLogs.length})
              </span>
            </span>
            {isActivityLogOpen ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>

          {isActivityLogOpen && (
            <TodoActivityLog
              logs={activityLogs}
              selectedDate={selectedDate}
              onDeleteLog={(id) => setDeletingLogId(id)}
            />
          )}
        </div>
      )}

      {/* Calendar Date Picker Modal */}
      <Modal
        isOpen={isDateModalOpen}
        onClose={() => setIsDateModalOpen(false)}
        size="sm"
        title={t('todo.calendar')}
        footer={
          <Button
            variant="primary"
            size="md"
            className="w-full"
            onClick={() => setIsDateModalOpen(false)}
          >
            {t('summary.done')}
          </Button>
        }
      >
        <div className="space-y-3">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => {
              if (e.target.value) {
                setSelectedDate(e.target.value);
              }
            }}
            className="w-full h-11 rounded-[10px] bg-[var(--bg-well)] border border-[var(--border-subtle)] px-3 text-sm font-semibold tabular-nums text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
          />
          {!isSelectedToday && (
            <Button
              variant="outline"
              size="sm"
              className="w-full"
              onClick={() => {
                setSelectedDate(todayStr);
                setIsDateModalOpen(false);
              }}
            >
              {t('todo.today')}
            </Button>
          )}
        </div>
      </Modal>

      {/* Create / Edit Task & Habit Modal */}
      <CreateTodoModal
        isOpen={isCreateModalOpen || Boolean(editingTodo)}
        onClose={() => {
          setIsCreateModalOpen(false);
          setEditingTodo(null);
        }}
        initialTodo={editingTodo}
        defaultDate={selectedDate}
        existingTodos={todos}
        onSubmit={(payload) => {
          if (editingTodo) {
            updateTodoMutation.mutate({
              id: editingTodo.id,
              data: payload,
            });
          } else {
            createTodoMutation.mutate(payload);
          }
        }}
      />

      {/* Delete Task Confirmation */}
      <ConfirmDeleteModal
        isOpen={Boolean(deletingTodo)}
        title={t('todo.deleteTaskTitle')}
        description={
          deletingTodo
            ? t('todo.deleteTaskDesc', { title: deletingTodo.title })
            : undefined
        }
        isLoading={deleteTodoMutation.isPending}
        onClose={() => setDeletingTodo(null)}
        onConfirm={() => {
          if (deletingTodo) {
            deleteTodoMutation.mutate(deletingTodo.id);
          }
        }}
      />

      {/* Delete Activity Log Confirmation */}
      <ConfirmDeleteModal
        isOpen={Boolean(deletingLogId)}
        title={t('common.delete')}
        description={t('common.deleteConfirm')}
        isLoading={deleteActivityLogMutation.isPending}
        onClose={() => setDeletingLogId(null)}
        onConfirm={() => {
          if (deletingLogId) {
            deleteActivityLogMutation.mutate(deletingLogId);
          }
        }}
      />
    </div>
  );
};

export default TodoCalendarPage;
