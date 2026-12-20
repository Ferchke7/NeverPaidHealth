import { t, useI18nStore } from './i18n/i18n.ts';

export function formatDate(dateString: string, locale?: string): string {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(dateString)
    ? new Date(`${dateString}T12:00:00`)
    : new Date(dateString);
  if (isNaN(d.getTime())) return dateString;
  const resolved = locale || useI18nStore.getState().language || 'ru';
  const loc =
    resolved === 'uz'
      ? 'uz-UZ'
      : resolved === 'en'
        ? 'en-US'
        : 'ru-RU';
  return d.toLocaleDateString(loc, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function toLocalDateKey(date: Date | string | number): string {
  if (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)) return date;
  const d = date instanceof Date ? date : new Date(date);
  if (isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatTimeAgo(dateString: string): string {
  const now = new Date().getTime();
  const past = new Date(dateString).getTime();
  if (isNaN(past)) return '';
  const diffHours = Math.max(0, Math.round((now - past) / (1000 * 60 * 60)));

  if (diffHours < 1) return t('dates.justNow');
  if (diffHours < 24) return t('dates.hoursAgo', { count: diffHours });
  const diffDays = Math.round(diffHours / 24);
  return t('dates.daysAgo', { count: diffDays });
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    return `${hrs}${t('common.hours')} ${remMins}${t('common.minutes')}`;
  }
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
