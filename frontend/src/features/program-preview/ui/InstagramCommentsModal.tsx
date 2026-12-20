import React, { useState, useMemo, useRef } from 'react';
import { X, Trash2, Shield, MessageCircle, AlertCircle } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../../shared/api/client.ts';
import { Modal } from '../../../shared/ui/modal.tsx';
import { useAuthStore } from '../../../entities/user/model/authStore.ts';
import { ProgramComment } from '../../../entities/program/model/types.ts';
import { AthleteAvatar } from '../../../entities/user/ui/AthleteAvatar.tsx';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';
import { formatDate } from '../../../shared/lib/dates.ts';

interface CommentNode extends ProgramComment {
  children: CommentNode[];
}

interface InstagramCommentsModalProps {
  isOpen: boolean;
  onClose: () => void;
  programId: string;
  sourceProgramId?: string | null;
  programTitle: string;
  programAuthorId?: string;
  onOpenAthlete?: (athleteId: string, name?: string, avatarUrl?: string) => void;
}

const QUICK_EMOJIS = ['🔥', '👏', '💪', '⚡', '💯', '🏋️', '✅'];

export const InstagramCommentsModal: React.FC<InstagramCommentsModalProps> = ({
  isOpen,
  onClose,
  programId,
  sourceProgramId,
  programTitle,
  programAuthorId,
  onOpenAthlete,
}) => {
  const { t, language } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);

  // Bind discussion thread to original canonical program ID when viewing a forked personal copy
  const canonicalProgramId = sourceProgramId || programId;

  const [commentText, setCommentText] = useState('');
  const [replyingTo, setReplyingTo] = useState<{
    id: string;
    author_name: string;
  } | null>(null);
  const [expandedReplies, setExpandedReplies] = useState<Record<string, boolean>>({});
  const [networkError, setNetworkError] = useState<string | null>(null);

  const { data: rawComments, isLoading } = useQuery<ProgramComment[]>({
    queryKey: ['program-comments', canonicalProgramId],
    queryFn: () =>
      apiClient<ProgramComment[]>(`/programs/${canonicalProgramId}/comments`),
    enabled: isOpen && Boolean(canonicalProgramId),
  });

  const comments = useMemo(
    () => (Array.isArray(rawComments) ? rawComments : []),
    [rawComments]
  );

  // Honest POST: never insert fake local-only comments when offline/failed!
  const postCommentMutation = useMutation({
    mutationFn: async () => {
      const trimmed = commentText.trim();
      if (!trimmed) return;
      setNetworkError(null);
      return apiClient<ProgramComment>(`/programs/${canonicalProgramId}/comments`, {
        method: 'POST',
        body: JSON.stringify({
          content: trimmed,
          parent_id: replyingTo?.id || null,
          author_name: user?.display_name || t('profile.athleteFallback'),
          avatar_url: user?.avatar_url || '',
        }),
      });
    },
    onSuccess: () => {
      setCommentText('');
      setReplyingTo(null);
      setNetworkError(null);
      void queryClient.invalidateQueries({
        queryKey: ['program-comments', canonicalProgramId],
      });
      void queryClient.invalidateQueries({ queryKey: ['programs'] });
    },
    onError: () => {
      setNetworkError(t('programs.commentNetworkError'));
    },
  });

  const deleteCommentMutation = useMutation({
    mutationFn: async (commentId: string) => {
      setNetworkError(null);
      return apiClient(
        `/programs/${canonicalProgramId}/comments/${commentId}`,
        { method: 'DELETE' }
      );
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['program-comments', canonicalProgramId],
      });
      void queryClient.invalidateQueries({ queryKey: ['programs'] });
    },
    onError: () => {
      setNetworkError(t('programs.commentNetworkError'));
    },
  });

  const commentTree = useMemo(() => {
    const map = new Map<string, CommentNode>();
    const roots: CommentNode[] = [];

    for (const c of comments) {
      map.set(c.id, { ...c, children: [] });
    }

    for (const c of comments) {
      const node = map.get(c.id);
      if (!node) continue;

      if (c.parent_id && map.has(c.parent_id)) {
        map.get(c.parent_id)!.children.push(node);
      } else {
        roots.push(node);
      }
    }

    roots.sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    );
    return roots;
  }, [comments]);

  const toggleExpand = (id: string) => {
    setExpandedReplies((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const handleStartReply = (id: string, authorName: string) => {
    setReplyingTo({ id, author_name: authorName });
    inputRef.current?.focus();
  };

  const handleAddEmoji = (emoji: string) => {
    setCommentText((prev) => prev + emoji);
    inputRef.current?.focus();
  };

  const formatShortTime = (iso: string) => {
    const date = new Date(iso);
    const diffSecs = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));

    if (diffSecs < 60) return t('programs.justNow');
    if (diffSecs < 3600) {
      return `${Math.floor(diffSecs / 60)} ${t('common.min')}`;
    }
    if (diffSecs < 86400) {
      return `${Math.floor(diffSecs / 3600)} ${t('todo.hourShort')}`;
    }
    if (diffSecs < 604800) {
      return `${Math.floor(diffSecs / 86400)} ${t('programs.daysShort')}`;
    }
    return formatDate(iso, language);
  };

  const renderCommentItem = (item: CommentNode, depth = 0) => {
    const isProgramAuthor = programAuthorId && item.user_id === programAuthorId;
    const isOwn = user?.id && item.user_id === user.id;
    const hasReplies = item.children && item.children.length > 0;
    const isExpanded = expandedReplies[item.id];
    const authorDisplay = item.author_name || t('profile.athleteFallback');

    return (
      <div key={item.id} className="space-y-2">
        <div className="flex items-start justify-between gap-2.5">
          <AthleteAvatar
            name={authorDisplay}
            avatarUrl={item.avatar_url}
            size="sm"
            onClick={
              onOpenAthlete
                ? () => {
                    onClose();
                    onOpenAthlete(item.user_id, authorDisplay, item.avatar_url);
                  }
                : undefined
            }
          />

          <div className="flex-1 min-w-0 text-xs space-y-1">
            <div className="leading-relaxed">
              <span
                onClick={
                  onOpenAthlete
                    ? () => {
                        onClose();
                        onOpenAthlete(item.user_id, authorDisplay, item.avatar_url);
                      }
                    : undefined
                }
                className="font-bold text-[var(--text-primary)] mr-1.5 hover:text-[var(--accent-primary)] hover:underline cursor-pointer"
              >
                {authorDisplay}
              </span>
              {isProgramAuthor && (
                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold bg-[var(--accent-muted)] text-[var(--accent-primary)] border border-[var(--accent-primary)]/30 px-1.5 py-0.5 rounded-full mr-1.5 align-middle">
                  <Shield className="w-2.5 h-2.5" />
                  <span>{t('programs.authorBadge')}</span>
                </span>
              )}
              <span
                className={`break-words ${
                  item.is_deleted
                    ? 'italic text-[var(--text-muted)]'
                    : 'text-[var(--text-primary)]'
                }`}
              >
                {item.is_deleted ? t('programs.commentDeletedText') : item.content}
              </span>
            </div>

            <div className="flex items-center gap-3 text-[11px] text-[var(--text-secondary)] font-medium">
              <span className="tabular-nums">{formatShortTime(item.created_at)}</span>

              {!item.is_deleted && (
                <button
                  type="button"
                  onClick={() => handleStartReply(item.id, authorDisplay)}
                  className="font-bold text-[var(--accent-primary)] hover:underline cursor-pointer"
                >
                  {t('programs.replyBtn')}
                </button>
              )}

              {isOwn && !item.is_deleted && (
                <button
                  type="button"
                  onClick={() => deleteCommentMutation.mutate(item.id)}
                  className="text-[var(--text-muted)] hover:text-[var(--status-err)] transition-colors p-0.5 cursor-pointer"
                  title={t('common.delete')}
                  aria-label={t('common.delete')}
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>

            {hasReplies && (
              <button
                type="button"
                onClick={() => toggleExpand(item.id)}
                className="flex items-center gap-2 pt-1 text-[11px] font-semibold text-[var(--accent-primary)] hover:underline cursor-pointer"
              >
                <div className="w-5 h-px bg-[var(--border-strong)]" />
                <span>
                  {isExpanded
                    ? t('programs.hideReplies')
                    : t('programs.viewReplies', { count: item.children.length })}
                </span>
              </button>
            )}
          </div>
        </div>

        {hasReplies && isExpanded && (
          <div className="ml-7 pl-3 border-l border-[var(--border-subtle)] space-y-3 pt-1">
            {item.children.map((child) => renderCommentItem(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  if (!isOpen) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      title={`${t('programs.commentsCount')} (${comments.length})`}
      subtitle={programTitle}
    >
      <div className="flex flex-col h-[60vh] max-h-[540px] -mx-4 -mb-4">
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4">
          {isLoading ? (
            <div className="space-y-3 py-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="flex items-center gap-3 animate-pulse">
                  <div className="w-8 h-8 rounded-full bg-[var(--bg-well)]" />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-3 bg-[var(--bg-well)] rounded w-1/4" />
                    <div className="h-3 bg-[var(--bg-well)] rounded w-3/4" />
                  </div>
                </div>
              ))}
            </div>
          ) : commentTree.length === 0 ? (
            <div className="text-center py-12 space-y-2 text-[var(--text-secondary)]">
              <MessageCircle className="w-8 h-8 mx-auto text-[var(--text-muted)]" />
              <div className="text-xs font-semibold text-[var(--text-primary)]">
                {t('programs.noCommentsYet')}
              </div>
            </div>
          ) : (
            commentTree.map((item) => renderCommentItem(item, 0))
          )}
        </div>

        {/* Sticky Comment Input Bar */}
        <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-2">
          {networkError && (
            <div className="p-2.5 rounded-[10px] bg-[var(--status-err-bg)] border border-[var(--status-err)]/30 text-xs text-[var(--status-err)] flex items-center gap-2">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{networkError}</span>
            </div>
          )}

          <div className="flex items-center gap-2 overflow-x-auto scrollbar-none py-0.5">
            {QUICK_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => handleAddEmoji(emoji)}
                className="text-base hover:scale-110 transition-transform cursor-pointer px-1"
              >
                {emoji}
              </button>
            ))}
          </div>

          {replyingTo && (
            <div className="flex items-center justify-between bg-[var(--bg-well)] px-3 py-1.5 rounded-[8px] text-xs text-[var(--text-primary)] border border-[var(--border-subtle)]">
              <span className="truncate">
                → <strong className="text-[var(--accent-primary)]">@{replyingTo.author_name}</strong>
              </span>
              <button
                type="button"
                onClick={() => setReplyingTo(null)}
                className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] p-0.5 cursor-pointer"
                title={t('common.cancel')}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              postCommentMutation.mutate();
            }}
            className="flex items-center gap-2"
          >
            <AthleteAvatar
              name={user?.display_name || t('profile.athleteFallback')}
              avatarUrl={user?.avatar_url}
              size="xs"
              className="w-8 h-8 shrink-0"
            />

            <input
              ref={inputRef}
              type="text"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder={
                replyingTo
                  ? `@${replyingTo.author_name}...`
                  : t('programs.commentPlaceholder')
              }
              className="flex-1 h-10 bg-[var(--bg-well)] border border-[var(--border-subtle)] rounded-full px-3.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-primary)] transition-colors"
            />

            <button
              type="submit"
              disabled={!commentText.trim() || postCommentMutation.isPending}
              className="h-10 px-3.5 rounded-full bg-[var(--cta-bg)] text-[var(--cta-fg)] disabled:opacity-40 text-xs font-bold transition-opacity cursor-pointer"
            >
              {t('programs.sendComment')}
            </button>
          </form>
        </div>
      </div>
    </Modal>
  );
};
