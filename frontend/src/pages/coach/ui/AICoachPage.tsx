import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Sparkles,
  Send,
  Trash2,
  Camera,
  X,
  Activity,
  Copy,
  Check,
  ArrowDown,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { apiClient } from '../../../shared/api/client.ts';
import { useAuthStore } from '../../../entities/user/model/authStore.ts';
import { getLocalizedMuscleLabel } from '../../../entities/exercise/model/exerciseSearch.ts';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';
import { usePageSEO } from '../../../shared/lib/seo/usePageSEO.ts';
import {
  SmartPhotoPickerModal,
  CompressedPhoto,
} from '../../../shared/ui/photo-picker/SmartPhotoPickerModal.tsx';
import { Modal } from '../../../shared/ui/modal.tsx';
import { Button } from '../../../shared/ui/button.tsx';
import { Card } from '../../../shared/ui/card.tsx';
import { FormattedChatMessage } from './FormattedChatMessage.tsx';
import { CoachWorkoutCard, SuggestedWorkoutAction } from './CoachWorkoutCard.tsx';

interface ChatMessage {
  id: string;
  role: 'user' | 'coach';
  content: string;
  imageUrl?: string;
  suggestedWorkout?: SuggestedWorkoutAction;
  timestamp: string;
}

interface CNSMetrics {
  readiness_score: number;
  recovery_status: string;
  acute_load_7d_kg: number;
  chronic_load_28d_avg_kg: number;
  acwr: number;
  acwr_zone: string;
}

interface MuscleRecoveryStatus {
  muscle_group: string;
  recovery_percent: number;
  weekly_sets_7d: number;
  mav: number;
}

interface CoachInsights {
  readiness_score: number;
  recovery_status: string;
  weekly_workouts_count: number;
  weekly_volume_kg: number;
  suggested_split: string;
  cns_metrics?: CNSMetrics;
  muscle_recovery?: MuscleRecoveryStatus[];
  recommended_workout?: SuggestedWorkoutAction;
}

export const AICoachPage: React.FC = () => {
  usePageSEO({ pageKey: 'coach', canonicalPath: '/coach' });
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);

  const [showInsightsModal, setShowInsightsModal] = useState(false);
  const [inputMessage, setInputMessage] = useState('');
  const [attachedPhoto, setAttachedPhoto] = useState<CompressedPhoto | null>(null);
  const [previewModalImg, setPreviewModalImg] = useState<string | null>(null);
  const [isPhotoPickerOpen, setIsPhotoPickerOpen] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [sendErrorPayload, setSendErrorPayload] = useState<{
    message: string;
    image_base64?: string;
    mime_type?: string;
  } | null>(null);
  const [isClearModalOpen, setIsClearModalOpen] = useState(false);
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const { data: insights } = useQuery<CoachInsights>({
    queryKey: ['coach-insights'],
    queryFn: () => apiClient<CoachInsights>('/coach/insights'),
    staleTime: 45_000,
    retry: false,
  });

  // Honest telemetry check: NEVER show fake 88% / ACWR 1.00 / Push Day when user has 0 workouts!
  const hasRealTelemetry = Boolean(
    insights &&
      typeof insights.weekly_workouts_count === 'number' &&
      insights.weekly_workouts_count > 0 &&
      typeof insights.readiness_score === 'number'
  );

  const userStorageKey = user?.id
    ? `np_ai_coach_messages_${user.id}`
    : 'np_ai_coach_messages_guest';

  const { data: dbMessages } = useQuery<any[]>({
    queryKey: ['coach-messages', user?.id],
    queryFn: () => apiClient<any[]>('/coach/messages'),
    enabled: Boolean(user?.id),
  });

  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const saved = localStorage.getItem(userStorageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.slice(-30);
        }
      }
    } catch {
      // Ignore storage error
    }
    return [];
  });

  useEffect(() => {
    if (Array.isArray(dbMessages) && dbMessages.length > 0) {
      const formatted: ChatMessage[] = dbMessages.map((m) => {
        let sw: SuggestedWorkoutAction | undefined;
        if (m.suggested_workout) {
          try {
            sw =
              typeof m.suggested_workout === 'string'
                ? JSON.parse(m.suggested_workout)
                : m.suggested_workout;
          } catch {
            // ignore
          }
        }
        return {
          id: m.id,
          role: m.role === 'user' ? 'user' : 'coach',
          content: m.content,
          suggestedWorkout: sw,
          timestamp: new Date(m.created_at).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          }),
        };
      });
      setMessages(formatted);
    }
  }, [dbMessages]);

  useEffect(() => {
    try {
      if (messages.length > 0) {
        localStorage.setItem(userStorageKey, JSON.stringify(messages.slice(-30)));
      }
    } catch {
      // Ignore
    }
  }, [messages, userStorageKey]);

  const handleScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollBottom(distanceFromBottom > 120);
  }, []);

  const scrollToBottom = useCallback((smooth = true) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: smooth ? 'smooth' : 'auto',
    });
  }, []);

  const chatMutation = useMutation({
    mutationFn: (payload: {
      message: string;
      image_base64?: string;
      mime_type?: string;
    }) =>
      apiClient.post<{
        reply: string;
        suggestions?: string[];
        suggested_workout?: SuggestedWorkoutAction;
      }>('/coach/chat', {
        message: payload.message,
        image_base64: payload.image_base64,
        mime_type: payload.mime_type,
        history: messages.map((m) => ({ role: m.role, content: m.content })),
      }),
    onSuccess: (data) => {
      setSendErrorPayload(null);
      const newMsg: ChatMessage = {
        id: String(Date.now()),
        role: 'coach',
        content: data.reply,
        suggestedWorkout: data.suggested_workout,
        timestamp: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        }),
      };
      setMessages((prev) => [...prev, newMsg]);
      setTimeout(() => scrollToBottom(true), 80);
    },
    onError: (_err, variables) => {
      // Preserve draft & failed payload so athlete never loses typed prompt!
      setSendErrorPayload(variables);
      setInputMessage((curr) => curr || variables.message);
    },
  });

  useEffect(() => {
    scrollToBottom(false);
  }, [scrollToBottom]);

  const handlePhotoCaptured = (photo: CompressedPhoto) => {
    const approxBytes = Math.ceil((photo.base64.length * 3) / 4);
    if (approxBytes > 8 * 1024 * 1024) {
      setPhotoError(t('coach.photoSizeError'));
      return;
    }
    setPhotoError(null);
    setAttachedPhoto(photo);
  };

  const handleSendMessage = (textToSend?: string) => {
    const text = (textToSend ?? inputMessage).trim();
    if ((!text && !attachedPhoto) || chatMutation.isPending) return;

    const messageText = text || t('coach.defaultPhotoPrompt');

    const userMsg: ChatMessage = {
      id: String(Date.now()),
      role: 'user',
      content: messageText,
      imageUrl: attachedPhoto?.dataUrl,
      timestamp: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };

    setMessages((prev) => [...prev, userMsg]);
    const photoPayload = attachedPhoto;
    setInputMessage('');
    setAttachedPhoto(null);
    setSendErrorPayload(null);

    chatMutation.mutate({
      message: messageText,
      image_base64: photoPayload?.base64,
      mime_type: photoPayload?.mimeType,
    });

    setTimeout(() => scrollToBottom(true), 50);
  };

  const handleRetryFailed = () => {
    if (!sendErrorPayload || chatMutation.isPending) return;
    const payload = sendErrorPayload;
    setInputMessage('');
    setSendErrorPayload(null);
    chatMutation.mutate(payload);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleCopyMessage = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Ignore clipboard write error
    }
    setCopiedMessageId(id);
    setTimeout(() => setCopiedMessageId(null), 2000);
  };

  const handleClearChatConfirm = async () => {
    try {
      await apiClient.delete('/coach/messages');
    } catch {
      // Ignore network error on delete
    }
    localStorage.removeItem(userStorageKey);
    localStorage.removeItem('np_ai_coach_messages_v4');
    localStorage.removeItem('np_ai_coach_messages_v3');
    setMessages([]);
    setAttachedPhoto(null);
    setSendErrorPayload(null);
    setIsClearModalOpen(false);
  };

  const starterPrompts = [
    t('coach.starter1'),
    t('coach.starter2'),
    t('coach.starter3'),
  ];

  const greetingName = user?.display_name || t('profile.athleteFallback');

  return (
    <div className="flex flex-col h-[calc(100dvh-132px)] lg:h-[calc(100dvh-64px)] min-h-[440px] gap-3 select-text">
      {/* Compact Coach Header */}
      <header className="flex items-center justify-between gap-2 shrink-0">
        <h1 className="text-[22px] sm:text-2xl font-extrabold tracking-tight text-[var(--text-primary)] truncate">
          {t('coach.title')}
        </h1>

        <div className="flex items-center gap-1.5 shrink-0">
          {hasRealTelemetry && insights && (
            <button
              type="button"
              onClick={() => setShowInsightsModal(true)}
              className="h-9 px-3 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-[var(--text-primary)] font-semibold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer tabular-nums"
              title={t('coach.telemetryTitle')}
            >
              <Activity className="w-3.5 h-3.5 text-[var(--status-ok)]" />
              <span>{insights.readiness_score}%</span>
            </button>
          )}

          {messages.length > 0 && (
            <Button
              variant="outline"
              size="xs"
              onClick={() => setIsClearModalOpen(true)}
              title={t('coach.clearHistory')}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{t('coach.clearHistory')}</span>
            </Button>
          )}
        </div>
      </header>

      {/* Clean Single-Column Chat Surface */}
      <Card className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="flex-1 min-h-0 overflow-y-auto px-3.5 sm:px-5 py-4 space-y-3 relative"
        >
          {/* Empty State + 3 Starter Prompts */}
          {messages.length === 0 && (
            <div className="min-h-full flex flex-col justify-center py-6 max-w-md mx-auto space-y-5">
              <div className="text-center space-y-2">
                <div className="w-11 h-11 rounded-[12px] bg-[var(--bg-well)] border border-[var(--border-subtle)] text-[var(--accent-primary)] flex items-center justify-center mx-auto">
                  <Sparkles className="w-5 h-5" />
                </div>
                <p className="text-sm font-semibold text-[var(--text-primary)] leading-relaxed">
                  {t('coach.greeting', { name: greetingName })}
                </p>
              </div>

              <div className="space-y-2">
                {starterPrompts.map((prompt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSendMessage(prompt)}
                    disabled={chatMutation.isPending}
                    className="w-full min-h-[48px] px-4 py-3 rounded-[12px] bg-[var(--bg-well)] hover:bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-left text-xs sm:text-sm font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Chat Thread */}
          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`flex flex-col min-w-0 ${
                  isUser ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`min-w-0 max-w-[88%] sm:max-w-[80%] overflow-hidden flex flex-col text-xs sm:text-sm px-3.5 py-2.5 space-y-2 ${
                    isUser
                      ? 'bg-[var(--cta-bg)] text-[var(--cta-fg)] rounded-[18px] rounded-br-[6px]'
                      : 'bg-[var(--bg-well)] border border-[var(--border-subtle)] text-[var(--text-primary)] rounded-[18px] rounded-bl-[6px]'
                  }`}
                >
                  {msg.imageUrl && (
                    <div className="relative rounded-[10px] overflow-hidden border border-[var(--border-subtle)] max-w-xs">
                      <img
                        src={msg.imageUrl}
                        alt={t('coach.photoAttached')}
                        className="max-h-48 w-full object-cover cursor-pointer"
                        onClick={() => setPreviewModalImg(msg.imageUrl || null)}
                      />
                    </div>
                  )}

                  {isUser ? (
                    <div className="whitespace-pre-wrap leading-snug font-medium break-words">
                      {msg.content}
                    </div>
                  ) : (
                    <FormattedChatMessage content={msg.content} />
                  )}

                  {!isUser && msg.suggestedWorkout && (
                    <div className="pt-1">
                      <CoachWorkoutCard workout={msg.suggestedWorkout} />
                    </div>
                  )}
                </div>

                <div
                  className={`flex items-center gap-2 mt-1 px-1 text-[10px] tabular-nums text-[var(--text-muted)] ${
                    isUser ? 'justify-end' : 'justify-start'
                  }`}
                >
                  <span>{msg.timestamp}</span>
                  {!isUser && (
                    <button
                      type="button"
                      onClick={() => void handleCopyMessage(msg.id, msg.content)}
                      className="h-6 px-1.5 rounded-[6px] hover:bg-[var(--bg-well)] text-[var(--text-muted)] hover:text-[var(--text-primary)] inline-flex items-center gap-1 transition-colors cursor-pointer"
                      title={t('coach.copy')}
                      aria-label={t('coach.copy')}
                    >
                      {copiedMessageId === msg.id ? (
                        <Check className="w-3 h-3 text-[var(--status-ok)]" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {chatMutation.isPending && (
            <div className="flex items-start">
              <div className="px-3.5 py-2.5 rounded-[18px] rounded-bl-[6px] bg-[var(--bg-well)] text-[var(--text-primary)] text-xs border border-[var(--border-subtle)] flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-[var(--accent-primary)] animate-spin" />
                <span className="font-semibold">
                  {attachedPhoto
                    ? t('coach.evaluatingPhoto')
                    : t('coach.generating')}
                </span>
              </div>
            </div>
          )}

          {showScrollBottom && (
            <div className="sticky bottom-2 ml-auto flex justify-end pointer-events-auto z-10">
              <button
                type="button"
                onClick={() => scrollToBottom(true)}
                className="w-9 h-9 rounded-full bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-strong)] shadow-md flex items-center justify-center cursor-pointer"
                aria-label={t('coach.scrollToBottom')}
              >
                <ArrowDown className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Composer Bar */}
        <div className="border-t border-[var(--border-subtle)] px-3 py-2.5 space-y-2 bg-[var(--bg-surface)] shrink-0">
          {sendErrorPayload && (
            <div className="px-3 py-2 rounded-[10px] bg-[var(--status-err-bg)] border border-[var(--status-err)]/30 text-xs text-[var(--status-err)] flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>{t('coach.sendFailedRetry')}</span>
              </span>
              <Button variant="outline" size="xs" onClick={handleRetryFailed}>
                <RefreshCw className="w-3 h-3" />
                <span>{t('common.retry')}</span>
              </Button>
            </div>
          )}

          {photoError && (
            <div className="px-3 py-1.5 rounded-[10px] bg-[var(--status-err-bg)] border border-[var(--status-err)]/30 text-xs text-[var(--status-err)]">
              {photoError}
            </div>
          )}

          {attachedPhoto && (
            <div className="px-2.5 py-1.5 bg-[var(--bg-well)] border border-[var(--border-subtle)] rounded-[10px] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <img
                  src={attachedPhoto.dataUrl}
                  alt={t('coach.photoAttached')}
                  className="w-8 h-8 object-cover rounded-[6px] border border-[var(--border-subtle)] cursor-pointer shrink-0"
                  onClick={() => setPreviewModalImg(attachedPhoto.dataUrl)}
                />
                <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                  {t('coach.photoAttached')}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setAttachedPhoto(null)}
                className="w-7 h-7 rounded-[6px] text-[var(--text-muted)] hover:text-[var(--status-err)] flex items-center justify-center shrink-0 cursor-pointer"
                aria-label={t('coach.photoDelete')}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            className="flex items-end gap-2"
          >
            <button
              type="button"
              onClick={() => setIsPhotoPickerOpen(true)}
              disabled={chatMutation.isPending}
              className="w-11 h-11 rounded-[12px] bg-[var(--bg-well)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:opacity-50"
              title={t('coach.attachPhoto')}
              aria-label={t('coach.attachPhoto')}
            >
              <Camera className="w-4 h-4" />
            </button>

            <textarea
              ref={textareaRef}
              rows={1}
              value={inputMessage}
              onChange={(e) => setInputMessage(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                attachedPhoto
                  ? t('coach.photoQuestionPlaceholder')
                  : t('coach.placeholder')
              }
              className="flex-1 min-w-0 max-h-28 min-h-[44px] px-3.5 py-2.5 rounded-[12px] bg-[var(--bg-well)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] focus:outline-none text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] resize-none leading-snug"
            />

            <button
              type="submit"
              disabled={
                (!inputMessage.trim() && !attachedPhoto) || chatMutation.isPending
              }
              className="w-11 h-11 rounded-[12px] bg-[var(--cta-bg)] text-[var(--cta-fg)] flex items-center justify-center shrink-0 disabled:opacity-40 cursor-pointer transition-opacity"
              aria-label={t('coach.send')}
              title={t('coach.send')}
            >
              {chatMutation.isPending ? (
                <Sparkles className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
            </button>
          </form>
        </div>
      </Card>

      {/* Honest Telemetry Modal (only reachable when real workout data exists) */}
      {hasRealTelemetry && insights && (
        <Modal
          isOpen={showInsightsModal}
          onClose={() => setShowInsightsModal(false)}
          title={t('coach.telemetryTitle')}
          size="md"
          footer={
            <Button
              variant="outline"
              size="md"
              className="w-full"
              onClick={() => setShowInsightsModal(false)}
            >
              {t('common.close')}
            </Button>
          }
        >
          <div className="space-y-3.5">
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="p-3 rounded-[12px] bg-[var(--bg-well)] border border-[var(--border-subtle)]">
                <span className="text-[11px] text-[var(--text-secondary)] block">
                  {t('coach.cnsReadiness')}
                </span>
                <span className="text-lg font-extrabold tabular-nums text-[var(--accent-primary)] mt-0.5 block">
                  {insights.readiness_score}%
                </span>
              </div>

              <div className="p-3 rounded-[12px] bg-[var(--bg-well)] border border-[var(--border-subtle)]">
                <span className="text-[11px] text-[var(--text-secondary)] block">
                  {t('coach.workload7d')}
                </span>
                <span className="text-lg font-extrabold tabular-nums text-[var(--text-primary)] mt-0.5 block">
                  {((insights.weekly_volume_kg || 0) / 1000).toFixed(1)}{' '}
                  {t('summary.tons')} ({insights.weekly_workouts_count})
                </span>
              </div>
            </div>

            {insights.muscle_recovery && insights.muscle_recovery.length > 0 && (
              <div className="grid grid-cols-2 gap-2">
                {insights.muscle_recovery.map((m) => (
                  <div
                    key={m.muscle_group}
                    className="p-2.5 rounded-[10px] bg-[var(--bg-well)] border border-[var(--border-subtle)] flex items-center justify-between text-xs tabular-nums"
                  >
                    <span className="font-semibold text-[var(--text-primary)] truncate">
                      {getLocalizedMuscleLabel(m.muscle_group, t)}
                    </span>
                    <span className="font-bold text-[var(--status-ok)]">
                      {m.recovery_percent}%
                    </span>
                  </div>
                ))}
              </div>
            )}

            {insights.recommended_workout && (
              <CoachWorkoutCard workout={insights.recommended_workout} />
            )}
          </div>
        </Modal>
      )}

      {/* Clear Chat Confirmation Modal */}
      <Modal
        isOpen={isClearModalOpen}
        onClose={() => setIsClearModalOpen(false)}
        title={t('coach.clearModalTitle')}
        size="sm"
        footer={
          <>
            <Button
              variant="outline"
              size="md"
              onClick={() => setIsClearModalOpen(false)}
            >
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              size="md"
              onClick={() => void handleClearChatConfirm()}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{t('coach.clearHistory')}</span>
            </Button>
          </>
        }
      >
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
          {t('coach.clearConfirm')}
        </p>
      </Modal>

      {/* Photo Picker */}
      <SmartPhotoPickerModal
        isOpen={isPhotoPickerOpen}
        onClose={() => setIsPhotoPickerOpen(false)}
        onPhotoSelected={handlePhotoCaptured}
        title={t('coach.photoTitle')}
        subtitle={t('coach.photoSubtitle')}
      />

      {/* Image Lightbox */}
      {previewModalImg && (
        <div
          onClick={() => setPreviewModalImg(null)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="relative max-w-3xl max-h-[90vh] flex flex-col items-center">
            <button
              type="button"
              onClick={() => setPreviewModalImg(null)}
              className="mb-3 ml-auto w-11 h-11 rounded-[12px] bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)] flex items-center justify-center cursor-pointer"
              aria-label={t('common.close')}
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={previewModalImg}
              alt={t('coach.photoAttached')}
              className="max-h-[80vh] max-w-full object-contain rounded-[14px]"
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default AICoachPage;
