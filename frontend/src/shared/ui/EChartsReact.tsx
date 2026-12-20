import React, { useEffect, useRef } from 'react';
import * as echarts from 'echarts';
import { useThemeStore } from '../lib/theme/themeStore.ts';

export interface EChartsReactProps {
  option: echarts.EChartsOption;
  style?: React.CSSProperties;
  className?: string;
  loading?: boolean;
  onEvents?: Record<string, (params: any) => void>;
}

export const EChartsReact: React.FC<EChartsReactProps> = ({
  option,
  style = { height: '320px', width: '100%' },
  className = '',
  loading = false,
  onEvents,
}) => {
  const chartRef = useRef<HTMLDivElement>(null);
  const chartInstance = useRef<echarts.ECharts | null>(null);
  const theme = useThemeStore((s) => s.theme);

  useEffect(() => {
    if (!chartRef.current) return;

    if (!chartInstance.current) {
      chartInstance.current = echarts.init(chartRef.current, undefined, {
        renderer: 'canvas',
      });
    }

    const chart = chartInstance.current;

    if (onEvents) {
      Object.entries(onEvents).forEach(([eventName, handler]) => {
        chart.off(eventName);
        chart.on(eventName, handler);
      });
    }

    if (loading) {
      const isDark = theme === 'dark';
      chart.showLoading({
        text: '...',
        color: isDark ? '#B59AFF' : '#6D39CD',
        textColor: isDark ? '#9CA0AE' : '#5B6072',
        maskColor: isDark ? 'rgba(16, 17, 20, 0.72)' : 'rgba(250, 250, 252, 0.75)',
      });
    } else {
      chart.hideLoading();
      chart.setOption(option, { notMerge: true });
    }

    const resizeObserver = new ResizeObserver(() => {
      chart.resize();
    });
    resizeObserver.observe(chartRef.current);

    const handleWindowResize = () => {
      chart.resize();
    };
    window.addEventListener('resize', handleWindowResize);

    return () => {
      window.removeEventListener('resize', handleWindowResize);
      resizeObserver.disconnect();
    };
  }, [option, loading, onEvents, theme]);

  useEffect(() => {
    return () => {
      if (chartInstance.current) {
        chartInstance.current.dispose();
        chartInstance.current = null;
      }
    };
  }, []);

  return <div ref={chartRef} style={style} className={`relative ${className}`} />;
};
