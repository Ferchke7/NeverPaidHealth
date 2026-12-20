import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Dumbbell,
  LineChart,
  Sparkles,
  Utensils,
  ListTodo,
  BookOpen,
  Layers,
  History,
  Scale,
  MoreHorizontal,
} from 'lucide-react';
import { useAuthStore } from '../../../entities/user/model/authStore.ts';
import { useActiveWorkoutStore } from '../../../entities/workout/model/activeWorkoutStore.ts';
import { useFocusTimerStore } from '../../../features/focus-timer/model/focusTimerStore.ts';
import { AthleteAvatar } from '../../../entities/user/ui/AthleteAvatar.tsx';
import { LanguageSwitchToggle } from '../../../features/switch-language/ui/LanguageSwitchToggle.tsx';
import { ThemeToggle } from '../../../features/switch-theme/ui/ThemeToggle.tsx';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';

export type NavTab =
  | 'workouts'
  | 'programs'
  | 'exercises'
  | 'todo'
  | 'nutrition'
  | 'coach'
  | 'progress'
  | 'history'
  | 'body'
  | 'profile'
  | 'more';

interface DashboardLayoutProps {
  activeTab?: NavTab;
  onSelectTab?: (tab: NavTab) => void;
  children: React.ReactNode;
}

const MORE_SUBROUTES: NavTab[] = [
  'more',
  'coach',
  'profile',
  'programs',
  'exercises',
  'history',
  'body',
];

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  activeTab: explicitActiveTab,
  onSelectTab,
  children,
}) => {
  const location = useLocation();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const unitPref = useAuthStore((s) => s.unitPreference);
  const activeWorkout = useActiveWorkoutStore((s) => s.workout);
  const isWorkoutOpen = useActiveWorkoutStore((s) => s.isOpen);
  const openWorkoutSheet = useActiveWorkoutStore((s) => s.openSheet);
  const isFocusMinimized = useFocusTimerStore((s) => s.isActive && !s.isModalOpen);
  const { t, language } = useTranslation();

  const pathSegment = location.pathname.replace(/^\//, '').split('/')[0] as NavTab;
  const currentTab: NavTab = explicitActiveTab || pathSegment || 'workouts';
  const isCoachView = currentTab === 'coach';
  const isWideAnalytics = currentTab === 'progress';

  const hasMinimizedWorkout = Boolean(activeWorkout && !isWorkoutOpen);
  const hasAnyDockedBar = hasMinimizedWorkout || isFocusMinimized;

  const handleNavClick = (tabId: NavTab) => {
    useActiveWorkoutStore.getState().closeSheet();
    if (onSelectTab) {
      onSelectTab(tabId);
    }
    navigate(`/${tabId}`);
  };

  const desktopSections: Array<
    Array<{ id: NavTab; label: string; icon: React.ReactNode }>
  > = [
    [
      { id: 'workouts', label: t('nav.workouts'), icon: <Dumbbell className="w-4 h-4 shrink-0" /> },
      { id: 'programs', label: t('nav.programs'), icon: <BookOpen className="w-4 h-4 shrink-0" /> },
      { id: 'exercises', label: t('exercises.pageTitle'), icon: <Layers className="w-4 h-4 shrink-0" /> },
    ],
    [
      { id: 'todo', label: t('nav.planDay'), icon: <ListTodo className="w-4 h-4 shrink-0" /> },
      { id: 'nutrition', label: t('nav.nutrition'), icon: <Utensils className="w-4 h-4 shrink-0" /> },
      { id: 'coach', label: t('nav.coach'), icon: <Sparkles className="w-4 h-4 shrink-0" /> },
    ],
    [
      { id: 'progress', label: t('nav.progress'), icon: <LineChart className="w-4 h-4 shrink-0" /> },
      { id: 'history', label: t('history.title'), icon: <History className="w-4 h-4 shrink-0" /> },
      { id: 'body', label: t('body.pageTitle'), icon: <Scale className="w-4 h-4 shrink-0" /> },
    ],
  ];

  const mobileTabs: Array<{
    id: NavTab;
    label: string;
    icon: React.ReactNode;
    isActive: boolean;
  }> = [
    {
      id: 'workouts',
      label: t('nav.gym'),
      icon: <Dumbbell className="w-5 h-5" />,
      isActive: currentTab === 'workouts',
    },
    {
      id: 'todo',
      label: t('nav.planShort'),
      icon: <ListTodo className="w-5 h-5" />,
      isActive: currentTab === 'todo',
    },
    {
      id: 'nutrition',
      label: t('nav.nutrition'),
      icon: <Utensils className="w-5 h-5" />,
      isActive: currentTab === 'nutrition',
    },
    {
      id: 'progress',
      label: t('nav.progress'),
      icon: <LineChart className="w-5 h-5" />,
      isActive: currentTab === 'progress',
    },
    {
      id: 'more',
      label: t('nav.more'),
      icon: <MoreHorizontal className="w-5 h-5" />,
      isActive: MORE_SUBROUTES.includes(currentTab),
    },
  ];

  const displayName = user?.display_name || user?.email?.split('@')[0] || t('profile.athleteFallback');

  return (
    <div
      className={
        isCoachView
          ? 'h-[100dvh] max-h-[100dvh] w-full flex flex-col lg:flex-row bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-hidden'
          : 'min-h-[100dvh] w-full flex flex-col lg:flex-row bg-[var(--bg-canvas)] text-[var(--text-primary)]'
      }
    >
      {/* Desktop Left Rail: 248px calm surface, zero duplicate top header */}
      <aside className="hidden lg:flex flex-col justify-between w-[248px] shrink-0 bg-[var(--bg-surface)] border-r border-[var(--border-subtle)] px-3.5 py-5 sticky top-0 h-[100dvh] overflow-y-auto">
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => handleNavClick('workouts')}
            className="w-full min-h-[44px] flex items-center gap-2.5 text-left px-2.5 py-1 hover:opacity-85 transition-opacity cursor-pointer"
          >
            <span className="text-[var(--accent-primary)] text-[18px] leading-none">◆</span>
            <span className="text-[18px] font-extrabold tracking-[-0.03em] text-[var(--text-primary)]">
              duda.uz
            </span>
          </button>

          {activeWorkout && (
            <button
              type="button"
              onClick={openWorkoutSheet}
              className="w-full text-left rounded-[14px] p-3 bg-[var(--bg-well)] border border-[var(--accent-primary)] hover:opacity-95 transition-opacity cursor-pointer space-y-0.5"
            >
              <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--status-ok)]">
                <span className="w-2 h-2 rounded-full bg-[var(--status-ok)] shrink-0" />
                <span className="truncate">{t('workouts.liveSessionBadge')}</span>
              </div>
              <div className="text-[13.5px] font-bold text-[var(--text-primary)] truncate">
                {activeWorkout.name}
              </div>
            </button>
          )}

          <nav className="space-y-3" aria-label="Primary Navigation">
            {desktopSections.map((group, gIdx) => (
              <div key={gIdx} className="space-y-0.5">
                {gIdx > 0 && <div className="h-2" />}
                {group.map((item) => {
                  const isActive = currentTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavClick(item.id)}
                      className={`w-full min-h-[44px] px-3 rounded-[11px] flex items-center gap-2.5 text-[14px] transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[var(--bg-well)] text-[var(--text-primary)] font-semibold'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-well)]/50 font-medium'
                      }`}
                    >
                      {item.icon}
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>

        {/* Desktop Rail Bottom: Compact Profile + Theme + Language */}
        <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
          <button
            type="button"
            onClick={() => handleNavClick('profile')}
            className={`w-full min-h-[48px] px-2.5 py-2 rounded-[12px] flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
              currentTab === 'profile'
                ? 'bg-[var(--bg-well)]'
                : 'hover:bg-[var(--bg-well)]/60'
            }`}
          >
            <AthleteAvatar name={displayName} avatarUrl={user?.avatar_url} size="sm" />
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-semibold text-[var(--text-primary)] truncate">
                {displayName}
              </div>
              <div className="text-[11.5px] text-[var(--text-secondary)] truncate">
                {t('nav.profile')} · {language.toUpperCase()} · {unitPref}
              </div>
            </div>
          </button>

          <div className="flex items-center justify-between gap-2 px-1">
            <LanguageSwitchToggle variant="header" className="flex-1 [&>button]:w-full" />
            <ThemeToggle variant="icon" />
          </div>
        </div>
      </aside>

      {/* Main Content Workspace */}
      <div className="flex-1 min-w-0 flex flex-col min-h-0">
        <main
          className={
            isCoachView
              ? `flex-1 min-h-0 w-full max-w-[740px] mx-auto px-[18px] sm:px-6 lg:px-8 pt-[calc(0.65rem+env(safe-area-inset-top,0px))] lg:pt-7 ${
                  hasAnyDockedBar ? 'pb-20 lg:pb-24' : 'pb-2 lg:pb-6'
                } flex flex-col overflow-hidden relative`
              : `flex-1 w-full ${
                  isWideAnalytics ? 'max-w-[1040px]' : 'max-w-[740px]'
                } mx-auto px-[18px] sm:px-6 lg:px-8 pt-[calc(0.65rem+env(safe-area-inset-top,0px))] lg:pt-8 ${
                  hasAnyDockedBar
                    ? 'pb-[calc(9.5rem+env(safe-area-inset-bottom,0px))] lg:pb-28'
                    : 'pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] lg:pb-12'
                }`
          }
        >
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation: 5 Equal Items, Zero Center Circle FAB */}
      <nav
        className={`${
          isCoachView ? 'shrink-0' : 'fixed bottom-0 left-0 right-0'
        } z-30 lg:hidden bg-[var(--bg-canvas)]/95 backdrop-blur-md border-t border-[var(--border-subtle)] grid grid-cols-5 px-1.5 pt-1.5 pb-[calc(0.45rem+env(safe-area-inset-bottom,0px))]`}
        aria-label="Mobile Navigation"
      >
        {mobileTabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => handleNavClick(item.id)}
            className={`min-h-[48px] py-1 flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer min-w-0 px-0.5 ${
              item.isActive
                ? 'text-[var(--accent-primary)] font-semibold'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-medium'
            }`}
          >
            {item.icon}
            <span className="text-[11px] leading-tight tracking-[-0.01em] truncate max-w-full">
              {item.label}
            </span>
          </button>
        ))}
      </nav>
    </div>
  );
};

export default DashboardLayout;
