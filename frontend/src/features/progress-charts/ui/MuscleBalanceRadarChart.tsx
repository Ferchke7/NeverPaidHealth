import React, { useState, useMemo } from 'react';
import * as echarts from 'echarts';
import { EChartsReact } from '../../../shared/ui/EChartsReact.tsx';
import { Card } from '../../../shared/ui/card.tsx';
import { Tabs } from '../../../shared/ui/tabs.tsx';
import { ProgressBar } from '../../../shared/ui/progress.tsx';
import { getLocalizedMuscleLabel } from '../../../entities/exercise/model/exerciseSearch.ts';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';
import { useThemeStore } from '../../../shared/lib/theme/themeStore.ts';

interface MuscleBalanceRadarChartProps {
  muscleSets: Record<string, number>;
  targetSets?: number;
  className?: string;
}

export const MuscleBalanceRadarChart: React.FC<MuscleBalanceRadarChartProps> = ({
  muscleSets,
  targetSets = 16,
  className = '',
}) => {
  const { t } = useTranslation();
  const theme = useThemeStore((s) => s.theme);
  const isDark = theme === 'dark';
  const [viewMode, setViewMode] = useState<'bars' | 'radar'>('bars');

  const lbl = useMemo(
    () => ({
      title: t('charts.muscleBalanceTitle'),
      targetNote: t('charts.muscleTargetNote'),
      opt: t('charts.statusOptimal'),
      high: t('charts.statusHigh'),
      maint: t('charts.statusMaintenance'),
      untrained: t('charts.statusUntrained'),
      setsSuffix: t('charts.setsSuffix'),
    }),
    [t]
  );

  const entries = useMemo(() => {
    return Object.entries(muscleSets).map(([muscleKey, sets]) => {
      const isOpt = sets >= 12 && sets <= 20;
      const isHigh = sets > 20;
      return {
        muscle: getLocalizedMuscleLabel(muscleKey, t),
        sets,
        pct: Math.min(100, Math.round((sets / targetSets) * 100)),
        isOptimal: isOpt || isHigh,
        statusLabel: isOpt
          ? lbl.opt
          : isHigh
            ? lbl.high
            : sets > 0
              ? lbl.maint
              : lbl.untrained,
      };
    });
  }, [muscleSets, targetSets, lbl, t]);

  const maxSetsFound = useMemo(() => {
    const vals = Object.values(muscleSets);
    return Math.max(20, ...vals);
  }, [muscleSets]);

  const option = useMemo<echarts.EChartsOption>(() => {
    const surface = isDark ? '#181A20' : '#FFFFFF';
    const border = isDark ? '#2C2F38' : '#E2E4EC';
    const ink = isDark ? '#F5F6FA' : '#15161B';
    const sec = isDark ? '#9CA0AE' : '#5B6072';
    const accent = isDark ? '#B59AFF' : '#6D39CD';

    const indicatorList = entries.map((e) => ({
      name: e.muscle,
      max: maxSetsFound,
    }));

    const actualValues = entries.map((e) => e.sets);
    const benchmarkValues = entries.map(() => targetSets);

    return {
      backgroundColor: 'transparent',
      animationDuration: 400,
      tooltip: {
        trigger: 'item',
        backgroundColor: surface,
        borderColor: border,
        borderWidth: 1,
        borderRadius: 12,
        padding: [10, 12],
        textStyle: { color: ink, fontSize: 12 },
      },
      radar: {
        indicator: indicatorList,
        shape: 'polygon',
        splitNumber: 4,
        center: ['50%', '50%'],
        radius: '68%',
        axisName: {
          color: ink,
          fontSize: 11,
          fontWeight: 'bold',
        },
        splitLine: { lineStyle: { color: border } },
        splitArea: { show: false },
        axisLine: { lineStyle: { color: border } },
      },
      series: [
        {
          name: lbl.title,
          type: 'radar',
          data: [
            {
              value: benchmarkValues,
              name: `${targetSets}`,
              symbol: 'none',
              lineStyle: { width: 1.5, color: sec, type: 'dashed' },
            },
            {
              value: actualValues,
              name: lbl.title,
              symbol: 'circle',
              symbolSize: 5,
              itemStyle: { color: accent },
              lineStyle: { width: 2.5, color: accent },
              areaStyle: { color: isDark ? 'rgba(181,154,255,0.16)' : 'rgba(109,57,205,0.14)' },
            },
          ],
        },
      ],
    };
  }, [entries, maxSetsFound, targetSets, lbl, isDark]);

  return (
    <Card className={`p-5 space-y-4 ${className}`}>
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="space-y-0.5">
          <h3 className="text-[17px] font-bold text-[var(--text-primary)] tracking-[-0.02em]">
            {lbl.title}
          </h3>
          <p className="text-xs text-[var(--text-secondary)]">{lbl.targetNote}</p>
        </div>

        <div className="w-full sm:w-auto sm:min-w-[180px]">
          <Tabs
            size="sm"
            selectedKey={viewMode}
            onSelectionChange={(k) => setViewMode(k as 'bars' | 'radar')}
            tabs={[
              { id: 'bars', label: t('progress.barsToggle') },
              { id: 'radar', label: t('progress.radarToggle') },
            ]}
          />
        </div>
      </div>

      {viewMode === 'bars' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
          {entries.map((item) => (
            <div key={item.muscle} className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[13.5px]">
                <span className="font-semibold text-[var(--text-primary)]">{item.muscle}</span>
                <span
                  className={`tabular-nums font-semibold ${
                    item.isOptimal ? 'text-[var(--status-ok)]' : 'text-[var(--accent-primary)]'
                  }`}
                >
                  {item.sets} / 12–16 {lbl.setsSuffix}
                </span>
              </div>
              <ProgressBar
                value={item.pct}
                size="sm"
                color={item.isOptimal ? 'success' : 'primary'}
              />
              <div className="text-[11.5px] text-[var(--text-secondary)]">{item.statusLabel}</div>
            </div>
          ))}
        </div>
      ) : (
        <EChartsReact
          option={option}
          style={{ height: '290px', width: '100%' }}
        />
      )}
    </Card>
  );
};
