import React from 'react';
import {
  Dumbbell,
  Award,
  Calendar,
  Layers,
  MessageCircle,
  Users,
  ArrowRight,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../../shared/api/client.ts';
import { Modal } from '../../../shared/ui/modal.tsx';
import { Badge } from '../../../shared/ui/card.tsx';
import { Button } from '../../../shared/ui/button.tsx';
import { AthleteAvatar } from './AthleteAvatar.tsx';
import { AthleteProfile, Program } from '../../program/model/types.ts';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';

interface AthleteProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  athleteId: string | null;
  fallbackName?: string;
  fallbackAvatar?: string;
  onSelectProgram?: (program: Program) => void;
}

export const AthleteProfileModal: React.FC<AthleteProfileModalProps> = ({
  isOpen,
  onClose,
  athleteId,
  fallbackName,
  fallbackAvatar,
  onSelectProgram,
}) => {
  const { t } = useTranslation();
  const isEnabled =
    isOpen && Boolean(athleteId) && athleteId !== '00000000-0000-0000-0000-000000000000';

  const { data: profile } = useQuery<AthleteProfile>({
    queryKey: ['athlete-profile', athleteId],
    queryFn: async () => {
      try {
        return await apiClient<AthleteProfile>(`/athletes/${athleteId}`);
      } catch {
        const userRes = await apiClient<{
          id: string;
          display_name: string;
          avatar_url: string;
          created_at: string;
        }>(`/profile/${athleteId}`);
        return {
          id: userRes.id,
          display_name: userRes.display_name,
          avatar_url: userRes.avatar_url,
          workouts_done: 0,
          total_volume_kg: 0,
          member_since: userRes.created_at,
          public_programs: [],
        };
      }
    },
    enabled: isEnabled,
  });

  if (!isOpen || !athleteId) return null;

  const displayName =
    profile?.display_name || fallbackName || t('profile.athleteFallback');
  const avatarUrl = profile?.avatar_url || fallbackAvatar || '';
  const workoutsDone = profile?.workouts_done ?? 0;
  const totalVolumeKg = profile?.total_volume_kg ?? 0;
  const memberSince = profile?.member_since ? new Date(profile.member_since) : null;
  const publicPrograms = profile?.public_programs ?? [];

  const formatVolume = (kg: number) => {
    if (kg >= 1000) {
      return `${(kg / 1000).toFixed(1)} ${t('summary.tons')}`;
    }
    return `${Math.round(kg)} ${t('common.kg')}`;
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="md" title={displayName}>
      <div className="space-y-4">
        {/* Clean Athlete Identity Card */}
        <div className="p-4 rounded-[14px] bg-[var(--bg-well)] border border-[var(--border-subtle)] flex items-center gap-3.5">
          <AthleteAvatar
            name={displayName}
            avatarUrl={avatarUrl}
            size="lg"
            className="w-14 h-14 shrink-0"
          />

          <div className="flex-1 min-w-0">
            <h3 className="text-base font-extrabold text-[var(--text-primary)] truncate">
              {displayName}
            </h3>
            <p className="text-xs text-[var(--text-secondary)] flex items-center gap-1.5 mt-0.5">
              <Calendar className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
              <span>
                {memberSince
                  ? memberSince.toLocaleDateString([], {
                      month: 'long',
                      year: 'numeric',
                    })
                  : 'duda.uz'}
              </span>
            </p>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-3 gap-2">
          <div className="bg-[var(--bg-well)] border border-[var(--border-subtle)] p-3 rounded-[12px] text-center">
            <div className="text-[11px] font-medium text-[var(--text-secondary)] flex items-center justify-center gap-1">
              <Dumbbell className="w-3 h-3 text-[var(--accent-primary)]" />
              <span>{t('nav.workouts')}</span>
            </div>
            <div className="text-base font-bold tabular-nums text-[var(--text-primary)] mt-0.5">
              {workoutsDone}
            </div>
          </div>

          <div className="bg-[var(--bg-well)] border border-[var(--border-subtle)] p-3 rounded-[12px] text-center">
            <div className="text-[11px] font-medium text-[var(--text-secondary)] flex items-center justify-center gap-1">
              <Award className="w-3 h-3 text-[var(--accent-primary)]" />
              <span>{t('summary.totalVolume')}</span>
            </div>
            <div className="text-base font-bold tabular-nums text-[var(--accent-primary)] truncate mt-0.5">
              {formatVolume(totalVolumeKg)}
            </div>
          </div>

          <div className="bg-[var(--bg-well)] border border-[var(--border-subtle)] p-3 rounded-[12px] text-center">
            <div className="text-[11px] font-medium text-[var(--text-secondary)] flex items-center justify-center gap-1">
              <Layers className="w-3 h-3 text-[var(--accent-primary)]" />
              <span>{t('nav.programs')}</span>
            </div>
            <div className="text-base font-bold tabular-nums text-[var(--text-primary)] mt-0.5">
              {publicPrograms.length}
            </div>
          </div>
        </div>

        {/* Public Programs Section */}
        <div className="space-y-2 pt-1">
          <div className="text-xs font-bold text-[var(--text-secondary)]">
            {t('nav.programs')} ({publicPrograms.length})
          </div>

          <div className="space-y-2 max-h-[240px] overflow-y-auto pr-0.5">
            {publicPrograms.length === 0 ? (
              <div className="text-center py-6 bg-[var(--bg-well)] border border-[var(--border-subtle)] rounded-[12px] text-xs text-[var(--text-secondary)]">
                {t('programs.emptyState')}
              </div>
            ) : (
              publicPrograms.map((prog) => (
                <div
                  key={prog.id}
                  className="bg-[var(--bg-well)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] p-3 rounded-[12px] transition-colors flex items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-bold text-sm text-[var(--text-primary)] truncate">
                        {prog.name}
                      </span>
                      <Badge variant="brand" size="sm">
                        {prog.split_type}
                      </Badge>
                    </div>

                    <div className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)] tabular-nums">
                      <span>
                        {t('programs.daysPerWeek', {
                          days: prog.days_per_week || prog.days?.length || 0,
                        })}
                      </span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3 h-3" />
                        {prog.installs_count || 0}
                      </span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <MessageCircle className="w-3 h-3" />
                        {prog.comments_count || 0}
                      </span>
                    </div>
                  </div>

                  {onSelectProgram && (
                    <Button
                      variant="outline"
                      size="xs"
                      onClick={() => {
                        onClose();
                        onSelectProgram(prog);
                      }}
                    >
                      <span>{t('workouts.openProgram')}</span>
                      <ArrowRight className="w-3 h-3" />
                    </Button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
};
