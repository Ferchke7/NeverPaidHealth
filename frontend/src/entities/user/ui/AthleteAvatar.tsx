import React, { useState } from 'react';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';

export interface AthleteAvatarProps {
  name?: string;
  avatarUrl?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  onClick?: (e: React.MouseEvent) => void;
  title?: string;
}

const SIZE_CLASSES = {
  xs: 'w-6 h-6 text-[10px]',
  sm: 'w-8 h-8 text-xs',
  md: 'w-9 h-9 text-xs',
  lg: 'w-12 h-12 text-sm',
  xl: 'w-16 h-16 text-lg',
};

export const AthleteAvatar: React.FC<AthleteAvatarProps> = ({
  name,
  avatarUrl,
  size = 'md',
  className = '',
  onClick,
  title,
}) => {
  const { t } = useTranslation();
  const [imgError, setImgError] = useState(false);
  const resolvedName = (name && name.trim()) || t('profile.athleteFallback');
  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;
  const initial = (resolvedName.trim()[0] || 'A').toUpperCase();
  const isClickable = !!onClick;
  const cursorClass = isClickable
    ? 'cursor-pointer hover:border-[var(--accent-primary)] transition-colors'
    : '';

  const cleanUrl = avatarUrl && !imgError && avatarUrl.trim() !== '' ? avatarUrl.trim() : null;

  return (
    <div
      onClick={onClick}
      title={title || resolvedName}
      className={`relative shrink-0 rounded-full select-none overflow-hidden flex items-center justify-center font-bold text-[var(--accent-primary)] bg-[var(--bg-well)] border border-[var(--border-subtle)] ${sizeClass} ${cursorClass} ${className}`}
    >
      {cleanUrl ? (
        <img
          src={cleanUrl}
          alt={resolvedName}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover rounded-full"
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center font-bold uppercase tracking-tight">
          {initial}
        </div>
      )}
    </div>
  );
};
