import React, { useState, useMemo } from 'react';
import {
  Plus,
  Search,
  SlidersHorizontal,
  Users,
  MessageCircle,
  Play,
  Check,
  Trash2,
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../../shared/api/client.ts';
import { Button } from '../../../shared/ui/button.tsx';
import { Badge, Card } from '../../../shared/ui/card.tsx';
import { Input } from '../../../shared/ui/input.tsx';
import { Modal } from '../../../shared/ui/modal.tsx';
import { Tabs } from '../../../shared/ui/tabs.tsx';
import { EmptyStateCard, LoadingStateCard } from '../../../shared/ui/SystemState.tsx';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';
import { usePageSEO } from '../../../shared/lib/seo/usePageSEO.ts';
import {
  Program,
  ActiveProgramResponse,
  InstalledProgramItem,
  SplitType,
} from '../../../entities/program/model/types.ts';
import { ProgramEditorModal } from '../../../features/program-builder/ui/ProgramEditorModal.tsx';
import { ProgramDetailModal } from '../../../features/program-preview/ui/ProgramDetailModal.tsx';
import { InstagramCommentsModal } from '../../../features/program-preview/ui/InstagramCommentsModal.tsx';
import { AthleteProfileModal } from '../../../entities/user/ui/AthleteProfileModal.tsx';
import { useStartWorkout } from '../../../features/start-workout/model/useStartWorkout.ts';
import { applyProgramOverride } from '../../../entities/program/model/programWorkoutSync.ts';
import { useAuthStore } from '../../../entities/user/model/authStore.ts';

interface ProgramsPageProps {
  onNavigateToWorkouts?: () => void;
  embedded?: boolean;
}

function isPersonalAutoFork(program: Program): boolean {
  if (program.source_program_id) return true;
  const lower = (program.name || '').toLowerCase().trim();
  return (
    lower.endsWith('(личная)') ||
    lower.endsWith('(personal)') ||
    lower.endsWith('(shaxsiy)')
  );
}

export const ProgramsPage: React.FC<ProgramsPageProps> = ({ embedded = false }) => {
  usePageSEO({ pageKey: 'programs', canonicalPath: '/programs' });
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const startWorkout = useStartWorkout();
  const userId = useAuthStore((s) => s.user?.id);

  const [activeTab, setActiveTab] = useState<'my_splits' | 'library' | 'community'>(
    'library'
  );
  const [selectedSplitType, setSelectedSplitType] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);

  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingProgram, setEditingProgram] = useState<Program | null>(null);
  const [previewingProgram, setPreviewingProgram] = useState<Program | null>(null);
  const [commentingProgram, setCommentingProgram] = useState<Program | null>(null);
  const [programPendingDelete, setProgramPendingDelete] = useState<Program | null>(null);
  const [selectedAthlete, setSelectedAthlete] = useState<{
    id: string;
    name?: string;
    avatar?: string;
  } | null>(null);

  const splitCategories = useMemo(
    () => [
      { id: 'all', label: t('programs.filterAll') },
      { id: 'ppl', label: t('programs.splitPpl') },
      { id: 'upper_lower', label: t('programs.splitUpperLower') },
      { id: 'full_body', label: t('programs.splitFullBody') },
      { id: 'bro_split', label: t('programs.splitBroSplit') },
      { id: 'custom', label: t('programs.splitCustom') },
    ],
    [t]
  );

  const { data: activeProgramData } = useQuery<ActiveProgramResponse>({
    queryKey: ['programs', 'active'],
    queryFn: () => apiClient<ActiveProgramResponse>('/programs/user/active'),
  });

  const { data: rawInstalledPrograms } = useQuery<InstalledProgramItem[]>({
    queryKey: ['programs', 'installed'],
    queryFn: () => apiClient<InstalledProgramItem[]>('/programs/user/installed'),
  });
  const installedPrograms = Array.isArray(rawInstalledPrograms)
    ? rawInstalledPrograms
    : [];

  const { data: rawPrograms, isLoading } = useQuery<Program[]>({
    queryKey: ['programs', activeTab, selectedSplitType, searchQuery],
    queryFn: () => {
      const params = new URLSearchParams();
      params.set('tab', activeTab);
      if (selectedSplitType !== 'all') {
        params.set('split_type', selectedSplitType);
      }
      if (searchQuery.trim()) {
        params.set('search', searchQuery.trim());
      }
      return apiClient<Program[]>(`/programs?${params.toString()}`);
    },
  });

  const activeProgram = useMemo(
    () => applyProgramOverride(activeProgramData?.program),
    [activeProgramData?.program]
  );
  const activeProgramId =
    activeProgram?.id || activeProgramData?.user_program?.program_id;
  const currentDayIdx = activeProgramData?.user_program?.current_day_index ?? 0;

  const installedProgramIds = useMemo(
    () =>
      new Set(
        installedPrograms.map(
          (item) => item.program?.id || item.user_program?.program_id
        )
      ),
    [installedPrograms]
  );

  const installedProgramNames = useMemo(() => {
    const names = new Set<string>();
    if (activeProgram?.name) names.add(activeProgram.name.toLowerCase().trim());
    for (const item of installedPrograms) {
      if (item.program?.name) names.add(item.program.name.toLowerCase().trim());
    }
    return names;
  }, [activeProgram, installedPrograms]);

  const programs = useMemo(() => {
    const serverList = Array.isArray(rawPrograms) ? rawPrograms : [];

    // On "My" tab, include installed programs alongside user's authored splits without duplicates
    let baseList = [...serverList];
    if (activeTab === 'my_splits') {
      const seenIds = new Set(baseList.map((p) => p.id));
      for (const inst of installedPrograms) {
        if (inst.program && !seenIds.has(inst.program.id)) {
          seenIds.add(inst.program.id);
          baseList.unshift(inst.program);
        }
      }
    }

    // Never show auto-saved personal forks in the public Community feed!
    if (activeTab === 'community') {
      baseList = baseList.filter((p) => !isPersonalAutoFork(p));
    }

    const q = searchQuery.toLowerCase().trim();
    return baseList
      .filter((p) => {
        if (selectedSplitType !== 'all' && p.split_type !== selectedSplitType) {
          return false;
        }
        if (
          q &&
          !p.name.toLowerCase().includes(q) &&
          !(p.description || '').toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .map((p) => {
        const isUserInstalled =
          p.id === activeProgramId ||
          installedProgramIds.has(p.id) ||
          Boolean(p.name && installedProgramNames.has(p.name.toLowerCase().trim()));
        return applyProgramOverride(p, isUserInstalled) || p;
      });
  }, [
    rawPrograms,
    activeTab,
    installedPrograms,
    selectedSplitType,
    searchQuery,
    activeProgramId,
    installedProgramIds,
    installedProgramNames,
  ]);

  const installMutation = useMutation({
    mutationFn: async ({
      programId,
      setActive,
    }: {
      programId: string;
      setActive: boolean;
    }) => {
      return apiClient(`/programs/${programId}/install`, {
        method: 'POST',
        body: JSON.stringify({ set_active: setActive }),
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['programs'] });
      void queryClient.invalidateQueries({ queryKey: ['programs', 'active'] });
      void queryClient.invalidateQueries({ queryKey: ['programs', 'installed'] });
    },
  });

  const deactivateMutation = useMutation({
    mutationFn: async () => {
      try {
        return await apiClient('/programs/active', { method: 'DELETE' });
      } catch {
        return apiClient('/programs/user/active', { method: 'DELETE' });
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['programs'] });
      void queryClient.invalidateQueries({ queryKey: ['programs', 'active'] });
      void queryClient.invalidateQueries({ queryKey: ['programs', 'installed'] });
    },
  });

  const togglePublishMutation = useMutation({
    mutationFn: async ({
      programId,
      isPublic,
    }: {
      programId: string;
      isPublic: boolean;
    }) => {
      return apiClient(`/programs/${programId}/publish`, {
        method: 'POST',
        body: JSON.stringify({ is_public: isPublic }),
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['programs'] });
    },
  });

  const deleteProgramMutation = useMutation({
    mutationFn: async (programId: string) => {
      return apiClient(`/programs/${programId}`, { method: 'DELETE' });
    },
    onSuccess: () => {
      setProgramPendingDelete(null);
      void queryClient.invalidateQueries({ queryKey: ['programs'] });
      void queryClient.invalidateQueries({ queryKey: ['programs', 'active'] });
      void queryClient.invalidateQueries({ queryKey: ['programs', 'installed'] });
    },
  });

  const getSplitLabel = (type: SplitType | string) => {
    switch (type) {
      case 'ppl':
        return t('programs.splitPpl');
      case 'upper_lower':
        return t('programs.splitUpperLower');
      case 'full_body':
        return t('programs.splitFullBody');
      case 'bro_split':
        return t('programs.splitBroSplit');
      default:
        return t('programs.splitCustom');
    }
  };

  const getLevelLabel = (lvl: string) => {
    switch (lvl) {
      case 'beginner':
        return t('programs.levelBeginner');
      case 'advanced':
        return t('programs.levelAdvanced');
      default:
        return t('programs.levelIntermediate');
    }
  };

  const activeDayToStart =
    activeProgram?.days?.[
      Math.max(0, Math.min((activeProgram.days?.length || 1) - 1, currentDayIdx))
    ] || activeProgram?.days?.[0];

  return (
    <div className="space-y-4">
      {/* Compact Header */}
      {!embedded && (
        <header className="flex items-center justify-between gap-3">
          <h1 className="text-[22px] sm:text-2xl font-extrabold tracking-tight text-[var(--text-primary)] truncate">
            {t('programs.title')}
          </h1>

          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setEditingProgram(null);
              setIsEditorOpen(true);
            }}
          >
            <Plus className="w-4 h-4" />
            <span>{t('workouts.createRoutineShort')}</span>
          </Button>
        </header>
      )}

      {/* Non-clipping 3-Segment Tabs: Мои | Официальные | Сообщество */}
      <Tabs
        selectedKey={activeTab}
        onSelectionChange={(k) =>
          setActiveTab(k as 'my_splits' | 'library' | 'community')
        }
        items={[
          { key: 'my_splits', label: t('programs.tabMineShort') },
          { key: 'library', label: t('programs.tabOfficialShort') },
          { key: 'community', label: t('programs.tabCommunityShort') },
        ]}
      />

      {/* Search + Compact Filter Button */}
      <div className="flex items-center gap-2">
        <div className="flex-1 min-w-0">
          <Input
            placeholder={t('programs.searchPlaceholder')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            startContent={<Search className="w-4 h-4 text-[var(--text-muted)]" />}
            size="sm"
          />
        </div>

        <Button
          variant={selectedSplitType !== 'all' ? 'secondary' : 'outline'}
          size="sm"
          onClick={() => setIsFilterModalOpen(true)}
          className="shrink-0"
        >
          <SlidersHorizontal className="w-4 h-4" />
          <span>{t('programs.filtersBtn')}</span>
        </Button>
      </div>

      {/* Active Program Calm Highlight Card */}
      {!embedded && activeProgram && (
        <Card className="p-4 sm:p-5 space-y-3 border-[var(--accent-primary)]/40">
          <div className="flex items-center justify-between gap-2">
            <Badge variant="success" size="sm">
              <Check className="w-3 h-3" />
              <span>{t('programs.activeSplit')}</span>
            </Badge>

            <button
              type="button"
              onClick={() => deactivateMutation.mutate()}
              disabled={deactivateMutation.isPending}
              className="text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {t('programs.deactivateBtn')}
            </button>
          </div>

          <div>
            <h2 className="text-lg font-extrabold tracking-tight text-[var(--text-primary)]">
              {activeProgram.name}
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5 tabular-nums">
              {getSplitLabel(activeProgram.split_type)} ·{' '}
              {t('programs.daysPerWeekCount', {
                count: activeProgram.days_per_week || activeProgram.days?.length || 1,
              })}{' '}
              · {getLevelLabel(activeProgram.level)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeDayToStart && (
              <Button
                variant="primary"
                size="sm"
                onClick={() =>
                  void startWorkout({
                    name: `${activeProgram.name} — ${activeDayToStart.name}`,
                    programId: activeProgram.id,
                    programDayNumber: activeDayToStart.day_number || currentDayIdx + 1,
                    exercises: activeDayToStart.exercises,
                  })
                }
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>{t('programs.continueBtn')}</span>
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPreviewingProgram(activeProgram)}
            >
              {t('programs.detailsBtn')}
            </Button>
          </div>
        </Card>
      )}

      {/* Programs List */}
      {isLoading ? (
        <LoadingStateCard title={t('common.loading')} />
      ) : programs.length === 0 ? (
        <EmptyStateCard
          title={
            activeTab === 'my_splits' ? t('programs.noMySplits') : t('programs.noPrograms')
          }
          description={
            activeTab === 'my_splits'
              ? t('programs.noMySplitsDesc')
              : t('programs.noProgramsDesc')
          }
          actionLabel={
            activeTab === 'my_splits'
              ? t('programs.createFirstSplit')
              : t('common.clearFilters')
          }
          onAction={() => {
            if (activeTab === 'my_splits') {
              setEditingProgram(null);
              setIsEditorOpen(true);
            } else {
              setSelectedSplitType('all');
              setSearchQuery('');
            }
          }}
        />
      ) : (
        <div className="space-y-3">
          {programs.map((prog) => {
            const isActive = activeProgramId === prog.id;
            const isInstalled = installedProgramIds.has(prog.id);
            const daysList = prog.days || [];
            const isOwner = Boolean(userId && prog.user_id === userId);
            const isAutoFork = isPersonalAutoFork(prog);

            return (
              <Card
                key={prog.id}
                onClick={() => setPreviewingProgram(prog)}
                className="p-4 sm:p-5 space-y-3 hover:border-[var(--border-strong)] transition-colors cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap text-xs font-semibold text-[var(--accent-primary)] tabular-nums">
                      <span>{getSplitLabel(prog.split_type)}</span>
                      <span>·</span>
                      <span>
                        {t('programs.daysPerWeekCount', {
                          count: prog.days_per_week || daysList.length,
                        })}
                      </span>
                      <span>·</span>
                      <span className="text-[var(--text-secondary)]">
                        {getLevelLabel(prog.level)}
                      </span>
                    </div>

                    <h3 className="text-base font-extrabold text-[var(--text-primary)] leading-snug">
                      {prog.name}
                    </h3>

                    {prog.description && (
                      <p className="text-xs text-[var(--text-secondary)] leading-relaxed line-clamp-2">
                        {prog.description}
                      </p>
                    )}
                  </div>

                  {isActive && (
                    <Badge variant="success" size="sm">
                      {t('programs.active')}
                    </Badge>
                  )}
                </div>

                {daysList.length > 0 && (
                  <div className="text-xs text-[var(--text-secondary)] truncate border-t border-[var(--border-subtle)] pt-2.5">
                    {daysList.map((d) => d.name).join(' · ')}
                  </div>
                )}

                <div
                  className="flex flex-wrap items-center justify-between gap-2 pt-1"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center gap-3 text-xs text-[var(--text-secondary)] tabular-nums">
                    {prog.author_name && (
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedAthlete({
                            id: prog.user_id || '',
                            name: prog.author_name,
                            avatar: prog.author_avatar_url,
                          })
                        }
                        className="font-semibold text-[var(--text-primary)] hover:text-[var(--accent-primary)] cursor-pointer truncate max-w-[120px]"
                      >
                        {prog.author_name}
                      </button>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                      {prog.installs_count || 0}
                    </span>
                    <button
                      type="button"
                      onClick={() => setCommentingProgram(prog)}
                      className="inline-flex items-center gap-1 text-[var(--text-secondary)] hover:text-[var(--accent-primary)] font-semibold cursor-pointer"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>{prog.comments_count || 0}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    {!isActive && (
                      <Button
                        variant={isInstalled ? 'outline' : 'primary'}
                        size="xs"
                        isLoading={installMutation.isPending}
                        onClick={() =>
                          installMutation.mutate({
                            programId: prog.id,
                            setActive: true,
                          })
                        }
                      >
                        {isInstalled
                          ? t('programs.setActive')
                          : t('programs.installShort')}
                      </Button>
                    )}

                    {isOwner && (
                      <>
                        <Button
                          variant="outline"
                          size="xs"
                          onClick={() => {
                            setEditingProgram(prog);
                            setIsEditorOpen(true);
                          }}
                        >
                          {t('workouts.editShort')}
                        </Button>
                        {!isAutoFork && (
                          <Button
                            variant="ghost"
                            size="xs"
                            onClick={() =>
                              togglePublishMutation.mutate({
                                programId: prog.id,
                                isPublic: !prog.is_public,
                              })
                            }
                          >
                            {prog.is_public
                              ? t('programs.unpublish')
                              : t('programs.publish')}
                          </Button>
                        )}
                        <button
                          type="button"
                          onClick={() => setProgramPendingDelete(prog)}
                          className="w-8 h-8 rounded-[8px] hover:bg-[var(--status-err-bg)] text-[var(--text-muted)] hover:text-[var(--status-err)] flex items-center justify-center cursor-pointer"
                          title={t('common.delete')}
                          aria-label={t('common.delete')}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Split Category Filter Modal */}
      <Modal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        size="sm"
        title={t('programs.filtersBtn')}
        footer={
          <Button
            variant="primary"
            size="md"
            className="w-full"
            onClick={() => setIsFilterModalOpen(false)}
          >
            {t('summary.done')}
          </Button>
        }
      >
        <div className="space-y-1.5">
          {splitCategories.map((cat) => {
            const isSelected = selectedSplitType === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setSelectedSplitType(cat.id);
                  setIsFilterModalOpen(false);
                }}
                className={`w-full min-h-[44px] px-3.5 rounded-[10px] border text-xs font-semibold flex items-center justify-between cursor-pointer transition-colors ${
                  isSelected
                    ? 'bg-[var(--accent-muted)] border-[var(--accent-primary)]/40 text-[var(--accent-primary)]'
                    : 'bg-[var(--bg-well)] border-[var(--border-subtle)] text-[var(--text-primary)]'
                }`}
              >
                <span>{cat.label}</span>
                {isSelected && <Check className="w-4 h-4" />}
              </button>
            );
          })}
        </div>
      </Modal>

      {/* Safe Delete Program Confirmation Modal */}
      <Modal
        isOpen={Boolean(programPendingDelete)}
        onClose={() => setProgramPendingDelete(null)}
        size="sm"
        title={t('common.delete')}
        footer={
          <>
            <Button
              variant="outline"
              size="md"
              onClick={() => setProgramPendingDelete(null)}
            >
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              size="md"
              isLoading={deleteProgramMutation.isPending}
              onClick={() => {
                if (programPendingDelete) {
                  deleteProgramMutation.mutate(programPendingDelete.id);
                }
              }}
            >
              {t('common.delete')}
            </Button>
          </>
        }
      >
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
          {t('programs.deleteConfirm', { name: programPendingDelete?.name || '' })}
        </p>
      </Modal>

      <ProgramDetailModal
        isOpen={Boolean(previewingProgram)}
        program={previewingProgram}
        isActiveProgram={activeProgramId === previewingProgram?.id}
        isInstalled={
          previewingProgram ? installedProgramIds.has(previewingProgram.id) : false
        }
        onClose={() => setPreviewingProgram(null)}
        onEditProgram={(p) => {
          setPreviewingProgram(null);
          setEditingProgram(p);
          setIsEditorOpen(true);
        }}
        onSelectProgram={(p) => setPreviewingProgram(p)}
      />

      {commentingProgram && (
        <InstagramCommentsModal
          isOpen={Boolean(commentingProgram)}
          onClose={() => setCommentingProgram(null)}
          programId={commentingProgram.id}
          sourceProgramId={commentingProgram.source_program_id}
          programTitle={commentingProgram.name}
          programAuthorId={commentingProgram.user_id}
          onOpenAthlete={(athleteId, name, avatar) => {
            setCommentingProgram(null);
            setSelectedAthlete({ id: athleteId, name, avatar });
          }}
        />
      )}

      {selectedAthlete && (
        <AthleteProfileModal
          isOpen={Boolean(selectedAthlete)}
          athleteId={selectedAthlete.id}
          fallbackName={selectedAthlete.name}
          fallbackAvatar={selectedAthlete.avatar}
          onClose={() => setSelectedAthlete(null)}
          onSelectProgram={(p) => {
            setSelectedAthlete(null);
            setPreviewingProgram(p);
          }}
        />
      )}

      <ProgramEditorModal
        isOpen={isEditorOpen}
        initialProgram={editingProgram}
        onClose={() => {
          setIsEditorOpen(false);
          setEditingProgram(null);
        }}
      />
    </div>
  );
};

export default ProgramsPage;
