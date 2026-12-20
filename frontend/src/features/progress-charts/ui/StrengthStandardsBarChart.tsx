import React, { useMemo } from 'react';
import * as echarts from 'echarts';
import { Shield } from 'lucide-react';
import { EChartsReact } from '../../../shared/ui/EChartsReact.tsx';
import { Card } from '../../../shared/ui/card.tsx';
import { kgToLb } from '../../../shared/lib/units.ts';
import { useThemeStore } from '../../../shared/lib/theme/themeStore.ts';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';

interface StrengthStandardItem {
  name: string;
  best1RM: number;
  level: string;
  progressPct: number;
  badgeColor: string;
  beginner: number;
  intermediate: number;
  advanced: number;
  elite: number;
}

interface StrengthStandardsBarChartProps {
  standards: StrengthStandardItem[];
  unitPref: 'kg' | 'lb';
  className?: string;
}

export const StrengthStandardsBarChart: React.FC<StrengthStandardsBarChartProps> = ({
  standards,
  unitPref,
  className = '',
}) => {
  const theme = useThemeStore((s) => s.theme);
  const { t } = useTranslation();
  const isDark = theme === 'dark';

  const option = useMemo<echarts.EChartsOption>(() => {
    const toUnit = (valKg: number) =>
      unitPref === 'lb' ? Math.round(kgToLb(valKg)) : valKg;

    const surface = isDark ? '#181A20' : '#FFFFFF';
    const well = isDark ? '#22252D' : '#F0F1F6';
    const border = isDark ? '#2C2F38' : '#E2E4EC';
    const ink = isDark ? '#F5F6FA' : '#15161B';
    const sec = isDark ? '#9CA0AE' : '#5B6072';
    const accent = isDark ? '#B59AFF' : '#6D39CD';

    const liftNames = standards.map((s) => s.name);
    const athleteValues = standards.map((s) => toUnit(s.best1RM));
    const eliteValues = standards.map((s) => toUnit(s.elite));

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
          const std = standards[idx];

          return `
            <div style="min-width: 170px;">
              <div style="font-size: 13px; font-weight: 700; color: ${ink}; margin-bottom: 6px;">
                ${std.name}
              </div>
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
                <span style="font-size: 11px; color: ${sec};">1RM:</span>
                <span style="font-size: 13px; font-weight: 700; color: ${accent};">
                  ${std.best1RM > 0 ? `${toUnit(std.best1RM)} ${unitPref}` : '—'}
                </span>
              </div>
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                <span style="font-size: 11px; color: ${sec};">${t('progress.levelLabel')}:</span>
                <span style="font-size: 11px; font-weight: 600; color: ${ink}; text-transform: uppercase;">
                  ${std.level}
                </span>
              </div>
              <div style="border-top: 1px solid ${border}; padding-top: 4px; font-size: 10px; color: ${sec};">
                ${toUnit(std.beginner)} · ${toUnit(std.advanced)} · ${toUnit(std.elite)} ${unitPref}
              </div>
            </div>
          `;
        },
      },
      grid: {
        left: '3%',
        right: '6%',
        bottom: '4%',
        top: '6%',
        containLabel: true,
      },
      xAxis: {
        type: 'value',
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          color: sec,
          fontSize: 10,
          formatter: `{value} ${unitPref}`,
        },
        splitLine: {
          lineStyle: {
            color: border,
            type: 'solid',
          },
        },
      },
      yAxis: {
        type: 'category',
        data: liftNames,
        axisLine: { lineStyle: { color: border } },
        axisTick: { show: false },
        axisLabel: {
          color: ink,
          fontSize: 11,
          fontWeight: 'bold',
          width: 140,
          overflow: 'truncate',
        },
      },
      series: [
        {
          name: t('charts.eliteBenchmark'),
          type: 'bar',
          data: eliteValues,
          barMaxWidth: 18,
          barGap: '-100%',
          itemStyle: {
            color: well,
            borderRadius: [0, 6, 6, 0],
          },
          tooltip: { show: false },
        },
        {
          name: '1RM',
          type: 'bar',
          data: athleteValues,
          barMaxWidth: 18,
          itemStyle: {
            borderRadius: [0, 6, 6, 0],
            color: accent,
          },
          label: {
            show: true,
            position: 'right',
            formatter: (p: any) => (p.value > 0 ? `${p.value} ${unitPref}` : ''),
            color: ink,
            fontSize: 10,
            fontWeight: 'bold',
          },
        },
      ],
    };
  }, [standards, unitPref, isDark, t]);

  return (
    <div className={`space-y-4 ${className}`}>
      <Card className="p-5 space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-[var(--accent-primary)]" />
            <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
              {t('progress.standardsTitle')}
            </h4>
          </div>
          <span className="text-[11px] font-medium text-[var(--text-secondary)]">
            {t('progress.standardsScale')}
          </span>
        </div>

        <EChartsReact
          option={option}
          style={{ height: '260px', width: '100%' }}
        />
      </Card>
    </div>
  );
};
