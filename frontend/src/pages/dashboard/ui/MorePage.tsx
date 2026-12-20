import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Sparkles,
  User as UserIcon,
  BookOpen,
  Layers,
  History,
  Scale,
  ChevronRight,
} from 'lucide-react';
import { Card } from '../../../shared/ui/card.tsx';
import { PWAInstallButton } from '../../../features/pwa-install/ui/PWAInstallButton.tsx';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';

export const MorePage: React.FC = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();

  const rows = [
    {
      path: '/programs',
      icon: <BookOpen className="w-4 h-4" />,
      title: t('more.programsTitle'),
      desc: t('more.programsDesc'),
    },
    {
      path: '/exercises',
      icon: <Layers className="w-4 h-4" />,
      title: t('more.exercisesTitle'),
      desc: t('more.exercisesDesc'),
    },
    {
      path: '/history',
      icon: <History className="w-4 h-4" />,
      title: t('more.historyTitle'),
      desc: t('more.historyDesc'),
    },
    {
      path: '/body',
      icon: <Scale className="w-4 h-4" />,
      title: t('more.bodyTitle'),
      desc: t('more.bodyDesc'),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="h-[46px] flex items-center justify-between">
        <h1 className="text-[28px] leading-[33px] font-bold tracking-[-0.035em] text-[var(--text-primary)]">
          {t('more.title')}
        </h1>
      </div>

      {/* Top 2 Quick Cards: AI Coach & Profile */}
      <div className="grid grid-cols-2 gap-2.5">
        <Card
          isHoverable
          onClick={() => navigate('/coach')}
          className="p-4 flex flex-col justify-between gap-2 text-left"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-semibold text-[var(--accent-primary)]">
              {t('more.coachEyebrow')}
            </span>
            <Sparkles className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
          </div>
          <div>
            <div className="text-[16px] font-bold text-[var(--text-primary)] tracking-[-0.02em]">
              {t('more.coachTitle')}
            </div>
            <div className="text-[12.5px] text-[var(--text-secondary)] mt-0.5 line-clamp-1">
              {t('more.coachDesc')}
            </div>
          </div>
        </Card>

        <Card
          isHoverable
          onClick={() => navigate('/profile')}
          className="p-4 flex flex-col justify-between gap-2 text-left"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-semibold text-[var(--accent-primary)]">
              {t('more.profileEyebrow')}
            </span>
            <UserIcon className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
          </div>
          <div>
            <div className="text-[16px] font-bold text-[var(--text-primary)] tracking-[-0.02em]">
              {t('more.profileTitle')}
            </div>
            <div className="text-[12.5px] text-[var(--text-secondary)] mt-0.5 line-clamp-1">
              {t('more.profileDesc')}
            </div>
          </div>
        </Card>
      </div>

      {/* Clean Divider Rows */}
      <div className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
        {rows.map((item) => (
          <button
            key={item.path}
            type="button"
            onClick={() => navigate(item.path)}
            className="w-full min-h-[64px] py-2.5 flex items-center gap-3 text-left hover:bg-[var(--bg-well)]/50 transition-colors cursor-pointer px-1"
          >
            <div className="w-[38px] h-[38px] rounded-[11px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] flex items-center justify-center shrink-0">
              {item.icon}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[15px] font-semibold text-[var(--text-primary)] tracking-[-0.015em] truncate">
                {item.title}
              </div>
              <div className="text-[13px] text-[var(--text-secondary)] mt-0.5 truncate">
                {item.desc}
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
          </button>
        ))}
      </div>

      {/* PWA Install card strictly shown only when browser supports installation */}
      <PWAInstallButton variant="card" />
    </div>
  );
};

export default MorePage;
