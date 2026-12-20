import React from 'react';
import { Card } from './card.tsx';
import { Button } from './button.tsx';
import { Skeleton } from './skeleton.tsx';
import { useTranslation } from '../lib/i18n/i18n.ts';

export interface SystemStateCardProps {
  eyebrow?: string;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  children?: React.ReactNode;
  className?: string;
}

export const SystemStateCard: React.FC<SystemStateCardProps> = ({
  eyebrow,
  title,
  description,
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
  children,
  className = '',
}) => {
  return (
    <Card className={`p-5 ${className}`}>
      <div className="space-y-2.5">
        {eyebrow && (
          <div className="text-[12px] font-semibold text-[var(--accent-primary)]">{eyebrow}</div>
        )}
        <div className="text-[18px] font-bold text-[var(--text-primary)] tracking-[-0.02em]">
          {title}
        </div>
        {children}
        {description && (
          <p className="text-[13.5px] text-[var(--text-secondary)] leading-relaxed">{description}</p>
        )}
        {(actionLabel || secondaryActionLabel) && (
          <div className="flex flex-wrap items-center gap-2 pt-1.5">
            {actionLabel && onAction && (
              <Button variant="primary" size="md" onClick={onAction}>
                {actionLabel}
              </Button>
            )}
            {secondaryActionLabel && onSecondaryAction && (
              <Button variant="outline" size="md" onClick={onSecondaryAction}>
                {secondaryActionLabel}
              </Button>
            )}
          </div>
        )}
      </div>
    </Card>
  );
};

export const LoadingStateCard: React.FC<{
  title?: string;
  subtitle?: string;
  eyebrow?: string;
  className?: string;
}> = ({
  eyebrow,
  title,
  subtitle,
  className = '',
}) => {
  const { t } = useTranslation();
  return (
    <SystemStateCard
      eyebrow={eyebrow}
      title={title || t('state.loadingTitle')}
      description={subtitle || t('state.loadingSubtitle')}
      className={className}
    >
      <div className="space-y-2.5 pt-1">
        <Skeleton className="h-3 w-36 rounded-full" />
        <Skeleton className="h-9 w-full rounded-[12px]" />
        <Skeleton className="h-9 w-full rounded-[12px]" />
      </div>
    </SystemStateCard>
  );
};

export const EmptyStateCard: React.FC<{
  eyebrow?: string;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  className?: string;
}> = (props) => <SystemStateCard {...props} />;

export const ErrorStateCard: React.FC<{
  eyebrow?: string;
  title?: string;
  description?: string;
  retryLabel?: string;
  onRetry?: () => void;
  className?: string;
}> = ({
  eyebrow,
  title,
  description,
  retryLabel,
  onRetry,
  className = '',
}) => {
  const { t } = useTranslation();
  return (
    <Card className={`p-5 ${className}`}>
      <div className="space-y-2.5">
        {eyebrow && (
          <div className="text-[12px] font-semibold text-[var(--status-err)]">{eyebrow}</div>
        )}
        <div className="text-[18px] font-bold text-[var(--text-primary)] tracking-[-0.02em]">
          {title || t('state.errorTitle')}
        </div>
        <p className="text-[13.5px] text-[var(--text-secondary)] leading-relaxed">
          {description || t('state.errorDesc')}
        </p>
        {onRetry && (
          <div className="pt-1">
            <Button variant="outline" size="md" onClick={onRetry}>
              {retryLabel || t('state.retryBtn')}
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
};

export const ValidationHint: React.FC<{
  message: string;
  className?: string;
}> = ({ message, className = '' }) => (
  <p className={`text-[12px] font-medium text-[var(--status-err)] ${className}`}>{message}</p>
);
