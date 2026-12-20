import React, { useState, useMemo } from 'react';
import * as echarts from 'echarts';
import { EChartsReact } from '../../../shared/ui/EChartsReact.tsx';
import { Card } from '../../../shared/ui/card.tsx';
import { Tabs } from '../../../shared/ui/tabs.tsx';
import { WorkoutHistoryItem } from '../../../entities/workout/model/types.ts';
import { calculateWorkoutVolumeKg } from '../../../entities/workout/model/activeWorkoutStore.ts';
import { kgToLb } from '../../../shared/lib/units.ts';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';
import { useThemeStore } from '../../../shared/lib/theme/themeStore.ts';

interface TonnageVolumeHistoryChartProps {
  workouts: WorkoutHistoryItem[];
  unitPref: 'kg' | 'lb';
  className?: string;
}

export const TonnageVolumeHistoryChart: React.FC<TonnageVolumeHistoryChartProps> = ({
  workouts,
  unitPref,
  className = '',
}) => {
  const { language, t } = useTranslation();
  const theme = useThemeStore((s) => s.theme);
  const isDark = theme === 'dark';
  const [viewMode, setViewMode] = useState<'sessions' | 'weekly'>('weekly');

  const lbl = useMemo(
    () => ({
      title: t('charts.tonnageTitle'),
      byWeeks: t('charts.byWeeks'),
      bySessions: t('charts.bySessions'),
      total: t('charts.total'),
      avg: t('charts.avg'),
      peak: t('charts.peak'),
      noData: t('charts.noVolumeData'),
      tonsUnit: t('charts.tonsUnit'),
      setsShort: t('charts.setsShort'),
    }),
    [t]
  );

  const getSafeVolumeKg = (w: WorkoutHistoryItem): number => {
    if (Array.isArray(w.exercises) && w.exercises.length > 0) {
      const hasSets = w.exercises.some((ex) => Array.isArray(ex.sets) && ex.sets.length > 0);
      if (hasSets) {
        return calculateWorkoutVolumeKg(w.exercises);
      }
    }
    return Math.max(0, Number(w.total_volume_kg) || 0);
  };

  const processedData = useMemo(() => {
    if (!workouts || workouts.length === 0) return [];

    const valid = workouts
      .map((w) => ({ w, volKg: getSafeVolumeKg(w) }))
      .filter((item) => item.w.started_at && item.volKg > 0)
      .sort((a, b) => new Date(a.w.started_at).getTime() - new Date(b.w.started_at).getTime());

    if (viewMode === 'sessions') {
      return valid.map(({ w, volKg }) => {
        const d = new Date(w.started_at);
        const label = `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`;
        const volume = unitPref === 'lb' ? kgToLb(volKg) : volKg;
        return {
          label,
          fullDate: w.started_at,
          name: w.name,
          volumeKg: Math.round(volume),
          sets: w.completed_sets_count || 0,
        };
      });
    }

    const weekMap = new Map<string, { volume: number; sets: number; count: number }>();
    for (const { w, volKg } of valid) {
      const d = new Date(w.started_at);
      const day = d.getDay();
      const diff = d.getDate() - day + (day === 0 ? -6 : 1);
      const monday = new Date(d.getFullYear(), d.getMonth(), diff);
      const key = `${String(monday.getDate()).padStart(2, '0')}.${String(monday.getMonth() + 1).padStart(2, '0')}`;

      const prev = weekMap.get(key) || { volume: 0, sets: 0, count: 0 };
      const v = unitPref === 'lb' ? kgToLb(volKg) : volKg;
      weekMap.set(key, {
        volume: prev.volume + v,
        sets: prev.sets + (w.completed_sets_count || 0),
        count: prev.count + 1,
      });
    }

    return Array.from(weekMap.entries()).map(([key, data]) => ({
      label: key,
      fullDate: key,
      name: `${data.count}`,
      volumeKg: Math.round(data.volume),
      sets: data.sets,
    }));
  }, [workouts, viewMode, unitPref]);

  const summary = useMemo(() => {
    if (processedData.length === 0) return { totalVol: 0, avgVol: 0, maxVol: 0 };
    const vols = processedData.map((d) => d.volumeKg);
    const total = vols.reduce((a, b) => a + b, 0);
    return {
      totalVol: total,
      avgVol: Math.round(total / vols.length),
      maxVol: Math.max(...vols),
    };
  }, [processedData]);

  const unitLabel = unitPref === 'lb' ? 'lb' : t('common.kg');

  const formatCompact = (val: number) =>
    val >= 1000
      ? `${(val / 1000).toFixed(1)} ${lbl.tonsUnit}`
      : `${val} ${unitLabel}`;

  const option = useMemo<echarts.EChartsOption>(() => {
    const surface = isDark ? '#181A20' : '#FFFFFF';
    const border = isDark ? '#2C2F38' : '#E2E4EC';
    const ink = isDark ? '#F5F6FA' : '#15161B';
    const sec = isDark ? '#9CA0AE' : '#5B6072';
    const accent = isDark ? '#B59AFF' : '#6D39CD';
    const accentSoft = isDark ? 'rgba(181,154,255,0.38)' : 'rgba(109,57,205,0.32)';

    if (processedData.length === 0) {
      return {
        backgroundColor: 'transparent',
        title: {
          text: lbl.noData,
          left: 'center',
          top: 'center',
          textStyle: { color: sec, fontSize: 13, fontWeight: 'normal' },
        },
      };
    }

    const maxVal = Math.max(...processedData.map((d) => d.volumeKg));
    const categories = processedData.map((d) => `${d.label}\n${d.sets} ${lbl.setsShort}`);
    const volumes = processedData.map((d) => ({
      value: d.volumeKg,
      itemStyle: {
        color: d.volumeKg === maxVal ? accent : accentSoft,
        borderColor: accent,
        borderWidth: d.volumeKg === maxVal ? 0 : 1,
        borderRadius: [7, 7, 0, 0],
      },
    }));

    return {
      backgroundColor: 'transparent',
      animationDuration: 400,
      tooltip: {
        trigger: 'axis',
        backgroundColor: surface,
        borderColor: border,
        borderWidth: 1,
        borderRadius: 12,
        padding: [10, 12],
        textStyle: { color: ink, fontSize: 12 },
        axisPointer: {
          type: 'shadow',
          shadowStyle: { color: isDark ? 'rgba(181,154,255,0.08)' : 'rgba(109,57,205,0.05)' },
        },
        formatter: (params: any) => {
          if (!Array.isArray(params) || params.length === 0) return '';
          const idx = params[0].dataIndex;
          const item = processedData[idx];
          const locale = language === 'uz' ? 'uz-UZ' : language === 'en' ? 'en-US' : 'ru-RU';
          return `
            <div style="min-width:140px;">
              <div style="font-size:11px;color:${sec};">${item.label}</div>
              <div style="font-size:12px;color:${ink};font-weight:600;margin-bottom:4px;">${item.name}</div>
              <div style="font-size:13px;font-weight:700;color:${accent};">${item.volumeKg.toLocaleString(locale)} ${unitLabel}</div>
            </div>
          `;
        },
      },
      grid: {
        left: '2%',
        right: '2%',
        bottom: '6%',
        top: '16%',
        containLabel: true,
      },
      xAxis: {
        type: 'category',
        data: categories,
        axisLine: { lineStyle: { color: border } },
        axisTick: { show: false },
        axisLabel: {
          color: sec,
          fontSize: 11,
          lineHeight: 16,
        },
      },
      yAxis: {
        type: 'value',
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          color: sec,
          fontSize: 11,
        },
        splitLine: {
          lineStyle: {
            color: border,
            type: 'solid',
          },
        },
      },
      series: [
        {
          name: lbl.title,
          type: 'bar',
          data: volumes,
          barMaxWidth: 40,
          label: {
            show: true,
            position: 'top',
            color: ink,
            fontSize: 11,
            fontWeight: 600,
            formatter: (p: any) =>
              p.value >= 1000
                ? `${(Number(p.value) / 1000).toFixed(1)} ${lbl.tonsUnit}`
                : `${p.value}`,
          },
        },
      ],
    };
  }, [processedData, unitLabel, lbl, isDark, language]);

  return (
    <Card className={`p-5 space-y-4 ${className}`}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h3 className="text-[17px] font-bold text-[var(--text-primary)] tracking-[-0.02em]">
          {lbl.title}
        </h3>

        <div className="w-full sm:w-auto sm:min-w-[240px]">
          <Tabs
            size="sm"
            selectedKey={viewMode}
            onSelectionChange={(k) => setViewMode(k as 'sessions' | 'weekly')}
            tabs={[
              { id: 'weekly', label: lbl.byWeeks },
              { id: 'sessions', label: lbl.bySessions },
            ]}
          />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 pt-1">
        <div className="p-3 rounded-[13px] bg-[var(--bg-well)]">
          <div className="text-[18px] font-bold tabular-nums text-[var(--text-primary)]">
            {formatCompact(summary.totalVol)}
          </div>
          <div className="text-xs text-[var(--text-secondary)] mt-0.5">{lbl.total}</div>
        </div>
        <div className="p-3 rounded-[13px] bg-[var(--bg-well)]">
          <div className="text-[18px] font-bold tabular-nums text-[var(--accent-primary)]">
            {formatCompact(summary.avgVol)}
          </div>
          <div className="text-xs text-[var(--text-secondary)] mt-0.5">{lbl.avg}</div>
        </div>
        <div className="p-3 rounded-[13px] bg-[var(--bg-well)]">
          <div className="text-[18px] font-bold tabular-nums text-[var(--status-ok)]">
            {formatCompact(summary.maxVol)}
          </div>
          <div className="text-xs text-[var(--text-secondary)] mt-0.5">{lbl.peak}</div>
        </div>
      </div>

      <EChartsReact
        option={option}
        style={{ height: '240px', width: '100%' }}
      />
    </Card>
  );
};
