import React, { useEffect, useState } from 'react';
import { BellRing, Play, Square, Volume2, VolumeX } from 'lucide-react';
import {
  FocusAlarmPreset,
  getFocusAlarmPreset,
  isFocusAlarmRinging,
  isSoundEnabled,
  previewFocusAlarmPreset,
  setFocusAlarmPreset,
  stopFocusAlarm,
  subscribeFocusAlarmRinging,
} from '../../../shared/lib/audio/soundEffects.ts';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';
import { Button } from '../../../shared/ui/button.tsx';

const ALARM_PRESETS: Array<{ id: FocusAlarmPreset; labelKey: string }> = [
  { id: 'radar', labelKey: 'todo.presetRadar' },
  { id: 'bell', labelKey: 'todo.presetBell' },
  { id: 'gong', labelKey: 'todo.presetGong' },
  { id: 'siren', labelKey: 'todo.presetSiren' },
];

export function useFocusAlarmRingingState(): boolean {
  const [ringing, setRinging] = useState<boolean>(() => isFocusAlarmRinging());
  useEffect(() => {
    setRinging(isFocusAlarmRinging());
    return subscribeFocusAlarmRinging(setRinging);
  }, []);
  return ringing;
}

export const FocusAlarmStopBanner: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { t } = useTranslation();
  const ringing = useFocusAlarmRingingState();
  if (!ringing) return null;

  return (
    <Button
      variant="danger"
      size={compact ? 'sm' : 'md'}
      onClick={(e) => {
        e.stopPropagation();
        stopFocusAlarm();
      }}
      className="w-full justify-between px-3.5"
    >
      <span className="flex items-center gap-2 truncate">
        <BellRing className="w-4 h-4 shrink-0" />
        <span className="truncate">{t('todo.alarmRinging')}</span>
      </span>
      <span className="px-2.5 py-1 rounded-[8px] bg-[var(--bg-surface)] text-[var(--status-err)] font-bold text-[11px] shrink-0 flex items-center gap-1">
        <Square className="w-3 h-3 fill-current" />
        {t('todo.stopAlarm')}
      </span>
    </Button>
  );
};

export const FocusAlarmControls: React.FC = () => {
  const { t } = useTranslation();
  const [preset, setPreset] = useState<FocusAlarmPreset>(() => getFocusAlarmPreset());
  const [visualPulse, setVisualPulse] = useState(false);
  const ringing = useFocusAlarmRingingState();
  const soundEnabled = isSoundEnabled();

  const triggerPreview = (targetPreset: FocusAlarmPreset) => {
    if (!isSoundEnabled()) {
      setVisualPulse(true);
      try {
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          navigator.vibrate([40]);
        }
      } catch {}
      window.setTimeout(() => setVisualPulse(false), 900);
      return;
    }
    previewFocusAlarmPreset(targetPreset, { ignoreMute: false });
  };

  const handleSelectPreset = (next: FocusAlarmPreset) => {
    setPreset(next);
    setFocusAlarmPreset(next);
    triggerPreview(next);
  };

  return (
    <div className="w-full space-y-2 text-left">
      <FocusAlarmStopBanner />

      <div className="w-full rounded-[12px] bg-[var(--bg-well)] border border-[var(--border-subtle)] p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[12px] font-medium text-[var(--text-secondary)] flex items-center gap-1.5 min-w-0">
            {soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
            )}
            <span className="truncate">{t('todo.alarmRespectsMute')}</span>
          </span>
          <Button
            variant={ringing ? 'danger' : 'outline'}
            size="xs"
            onClick={() => (ringing ? stopFocusAlarm() : triggerPreview(preset))}
            className="h-9 min-h-[36px] px-2.5 text-[11.5px] shrink-0"
          >
            {ringing ? (
              <>
                <Square className="w-3 h-3 fill-current" />
                <span>{t('todo.stopAlarm')}</span>
              </>
            ) : (
              <>
                <Play className="w-3 h-3 fill-current" />
                <span>{t('todo.testSound')}</span>
              </>
            )}
          </Button>
        </div>

        <div className="grid grid-cols-4 gap-1 p-1 rounded-[11px] bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
          {ALARM_PRESETS.map((item) => {
            const active = preset === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectPreset(item.id)}
                className={`min-h-[44px] px-1.5 rounded-[8px] text-[12px] font-semibold transition-colors truncate cursor-pointer ${
                  active
                    ? 'bg-[var(--bg-well)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {t(item.labelKey)}
              </button>
            );
          })}
        </div>

        {!soundEnabled && (
          <p
            className={`text-[11.5px] transition-colors ${
              visualPulse ? 'text-[var(--accent-primary)] font-semibold' : 'text-[var(--text-muted)]'
            }`}
          >
            {t('todo.mutedVisualHint')}
          </p>
        )}
      </div>
    </div>
  );
};
