import React, { useState, useMemo } from 'react';
import * as echarts from 'echarts';
import { EChartsReact } from '../../../shared/ui/EChartsReact.tsx';
import { Tabs } from '../../../shared/ui/tabs.tsx';
import { formatWeight, kgToLb } from '../../../shared/lib/units.ts';
import { formatDate } from '../../../shared/lib/dates.ts';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';
import { useThemeStore } from '../../../shared/lib/theme/themeStore.ts';

export interface HistoryDataPoint {
  workout_id: string;
  date: string;
  best_weight_kg: number;
  best_e1rm_kg?: number | null;
  total_exercise_volume_kg: number;
}

interface ExerciseProgressionChartProps {
  dataPoints: HistoryDataPoint[];
  exerciseName: string;
  unitPref: 'kg' | 'lb';
  className?: string;
}

type MetricMode = 'weight' | 'e1rm' | 'volume';
type TimeRange = '1m' | '3m' | 'all';

export const ExerciseProgressionChart: React.FC<ExerciseProgressionChartProps> = ({
  dataPoints,
  unitPref,
  className = '',
}) => {
  const { language, t } = useTranslation();
  const theme = useThemeStore((s) => s.theme);
  const isDark = theme === 'dark';

  const [metricMode, setMetricMode] = useState<MetricMode>('weight');
  const [timeRange, setTimeRange] = useState<TimeRange>('all');

  const lbl = useMemo(
    () => ({
      weight: t('charts.metricWeight'),
      e1rm: t('charts.metricE1rm'),
      volume: t('charts.metricVolume'),
      m1: t('charts.range1m'),
      m3: t('charts.range3m'),
      all: t('charts.rangeAll'),
      noData: t('charts.noRecordsChart'),
      currentPR: t('charts.currentPr'),
      growth: t('charts.growth'),
      startWeight: t('charts.startWeight'),
    }),
    [t]
  );

  const filteredPoints = useMemo(() => {
    if (!dataPoints || dataPoints.length === 0) return [];

    const sorted = [...dataPoints].sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
    );

    if (timeRange === 'all') return sorted;

    const now = new Date();
    const daysBack = timeRange === '1m' ? 30 : 90;
    const cutoff = new Date(now.getTime() - daysBack * 86400 * 1000);

    const filtered = sorted.filter((p) => new Date(p.date) >= cutoff);
    return filtered.length > 0 ? filtered : sorted.slice(-5);
  }, [dataPoints, timeRange]);

  const stats = useMemo(() => {
    if (filteredPoints.length === 0) {
      return { pr: 0, initial: 0, growthPct: 0, count: 0 };
    }

    const values = filteredPoints.map((p) => {
      if (metricMode === 'e1rm') return p.best_e1rm_kg || p.best_weight_kg;
      if (metricMode === 'volume') return p.total_exercise_volume_kg;
      return p.best_weight_kg;
    });

    const pr = Math.max(...values);
    const initial = values[0];
    const growth = initial > 0 ? ((values[values.length - 1] - initial) / initial) * 100 : 0;

    return {
      pr,
      initial,
      growthPct: Math.round(growth * 10) / 10,
      count: filteredPoints.length,
    };
  }, [filteredPoints, metricMode]);

  const option = useMemo<echarts.EChartsOption>(() => {
    const surface = isDark ? '#181A20' : '#FFFFFF';
    const border = isDark ? '#2C2F38' : '#E2E4EC';
    const ink = isDark ? '#F5F6FA' : '#15161B';
    const sec = isDark ? '#9CA0AE' : '#5B6072';
    const accent = isDark ? '#B59AFF' : '#6D39CD';

    if (filteredPoints.length === 0) {
      return {
        backgroundColor: 'transparent',
        title: {
          text: lbl.noData,
          left: 'center',
          top: 'center',
          textStyle: { color: sec, fontSize: 12 },
        },
      };
    }

    const dates = filteredPoints.map((p) => {
      const d = new Date(p.date);
      return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`;
    });

    const values = filteredPoints.map((p) => {
      let raw = p.best_weight_kg;
      if (metricMode === 'e1rm') raw = p.best_e1rm_kg || p.best_weight_kg;
      if (metricMode === 'volume') raw = p.total_exercise_volume_kg;
      const converted = unitPref === 'lb' ? kgToLb(raw) : raw;
      return Math.round(converted * 10) / 10;
    });

    const unitLabel = unitPref === 'lb' ? 'lb' : t('common.kg');
    const metricTitle =
      metricMode === 'weight' ? lbl.weight : metricMode === 'e1rm' ? lbl.e1rm : lbl.volume;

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
          type: 'line',
          lineStyle: { color: border, width: 1, type: 'dashed' },
        },
        formatter: (params: any) => {
          if (!Array.isArray(params) || params.length === 0) return '';
          const item = params[0];
          const rawPoint = filteredPoints[item.dataIndex];
          const curVal = item.value;
          return `
            <div style="min-width:130px;">
              <div style="font-size:11px;color:${sec};margin-bottom:4px;">${formatDate(rawPoint.date, language)}</div>
              <div style="display:flex;justify-content:space-between;gap:12px;">
                <span style="font-size:12px;color:${sec};">${metricTitle}:</span>
                <span style="font-size:13px;font-weight:700;color:${accent};">${curVal} ${unitLabel}</span>
              </div>
            </div>
          `;
        },
      },
      grid: {
        left: '2%',
        right: '3%',
        bottom: '6%',
        top: '14%',
        containLabel: true,
      },
      xAxis: {
        type: 'category',
        data: dates,
        boundaryGap: false,
        axisLine: { lineStyle: { color: border } },
        axisTick: { show: false },
        axisLabel: {
          color: sec,
          fontSize: 11,
          margin: 10,
        },
      },
      yAxis: {
        type: 'value',
        scale: true,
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
          name: metricTitle,
          type: 'line',
          data: values,
          smooth: 0.25,
          showSymbol: true,
          symbol: 'circle',
          symbolSize: 6,
          itemStyle: {
            color: accent,
            borderWidth: 2,
            borderColor: surface,
          },
          lineStyle: {
            width: 2.5,
            color: accent,
          },
          areaStyle: {
            color: isDark ? 'rgba(181,154,255,0.12)' : 'rgba(109,57,205,0.10)',
          },
          label: {
            show: true,
            position: 'top',
            color: ink,
            fontSize: 11,
            fontWeight: 600,
          },
        },
      ],
    };
  }, [filteredPoints, metricMode, unitPref, lbl, isDark, language, t]);

  return (
    <div className={`space-y-4 ${className}`}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="w-full sm:w-auto sm:min-w-[230px]">
          <Tabs
            size="sm"
            selectedKey={metricMode}
            onSelectionChange={(k) => setMetricMode(k as MetricMode)}
            tabs={[
              { id: 'weight', label: lbl.weight },
              { id: 'e1rm', label: lbl.e1rm },
              { id: 'volume', label: lbl.volume },
            ]}
          />
        </div>

        <div className="w-full sm:w-auto sm:min-w-[180px]">
          <Tabs
            size="sm"
            selectedKey={timeRange}
            onSelectionChange={(k) => setTimeRange(k as TimeRange)}
            tabs={[
              { id: '1m', label: lbl.m1 },
              { id: '3m', label: lbl.m3 },
              { id: 'all', label: lbl.all },
            ]}
          />
        </div>
      </div>

      <div className="w-full pt-1">
        <EChartsReact
          option={option}
          style={{ height: '240px', width: '100%' }}
        />
      </div>

      <div className="grid grid-cols-3 gap-3 pt-3 border-t border-[var(--border-subtle)]">
        <div>
          <div className="text-[18px] font-bold tabular-nums text-[var(--text-primary)]">
            {stats.pr > 0 ? formatWeight(stats.pr, unitPref) : '—'}
          </div>
          <div className="text-xs text-[var(--text-secondary)] mt-0.5">{lbl.currentPR}</div>
        </div>
        <div>
          <div
            className={`text-[18px] font-bold tabular-nums ${
              stats.growthPct >= 0 ? 'text-[var(--status-ok)]' : 'text-[var(--status-err)]'
            }`}
          >
            {stats.growthPct >= 0 ? `+${stats.growthPct}%` : `${stats.growthPct}%`}
          </div>
          <div className="text-xs text-[var(--text-secondary)] mt-0.5">{lbl.growth}</div>
        </div>
        <div>
          <div className="text-[18px] font-bold tabular-nums text-[var(--text-primary)]">
            {stats.initial > 0 ? formatWeight(stats.initial, unitPref) : '—'}
          </div>
          <div className="text-xs text-[var(--text-secondary)] mt-0.5">{lbl.startWeight}</div>
        </div>
      </div>
    </div>
  );
};
