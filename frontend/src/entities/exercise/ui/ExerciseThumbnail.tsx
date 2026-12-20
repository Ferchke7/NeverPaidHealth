import React, { useEffect, useState } from 'react';
import { Dumbbell } from 'lucide-react';
import { getExerciseVisual } from '../../../shared/lib/exerciseImages.ts';

interface ExerciseThumbnailProps {
  exerciseName: string;
  exerciseId?: string;
  fallbackMuscle?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  animate?: boolean;
  className?: string;
  onClick?: (e: React.MouseEvent<HTMLDivElement>) => void;
}

const SIZE_CLASSES = {
  xs: 'w-8 h-8 rounded-[9px] text-[10px]',
  sm: 'w-10 h-10 rounded-[11px] text-xs',
  md: 'w-12 h-12 rounded-[12px] text-sm',
  lg: 'w-16 h-16 rounded-2xl text-base',
  xl: 'w-20 h-20 rounded-2xl text-lg',
};

const ICON_SIZES = {
  xs: 'w-3.5 h-3.5',
  sm: 'w-5 h-5',
  md: 'w-6 h-6',
  lg: 'w-8 h-8',
  xl: 'w-10 h-10',
};

export const ExerciseThumbnail: React.FC<ExerciseThumbnailProps> = ({
  exerciseName,
  exerciseId,
  fallbackMuscle,
  size = 'md',
  animate = false,
  className = '',
  onClick,
}) => {
  const [hasError0, setHasError0] = useState(false);
  const [hasError1, setHasError1] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [frame, setFrame] = useState<0 | 1>(0);

  const visual = getExerciseVisual(exerciseName, fallbackMuscle, exerciseId);
  const img0 = visual.images && visual.images.length > 0 ? visual.images[0] : null;
  const img1 = visual.images && visual.images.length > 1 ? visual.images[1] : null;
  const shouldAnimate = (animate || isHovered) && Boolean(img0 && img1 && !hasError0 && !hasError1);

  useEffect(() => {
    setHasError0(false);
    setHasError1(false);
    setFrame(0);
  }, [exerciseName, exerciseId]);

  useEffect(() => {
    if (!shouldAnimate || !img1) {
      setFrame(0);
      return;
    }
    const preloader = new Image();
    preloader.src = img1;

    const timer = window.setInterval(() => {
      setFrame((prev) => (prev === 0 ? 1 : 0));
    }, 1050);

    return () => window.clearInterval(timer);
  }, [shouldAnimate, img1]);

  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;
  const iconClass = ICON_SIZES[size] || ICON_SIZES.md;
  const primaryMuscle = visual.primaryMuscles[0] || fallbackMuscle || 'muscle';
  const isStudioCustom = Boolean(img0 && img0.startsWith('/exercises/custom/'));
  const imgFitClass = isStudioCustom
    ? 'object-contain p-0.5'
    : 'object-cover object-center';

  const getFallbackStyle = (m: string) => {
    const l = m.toLowerCase();
    if (l.includes('chest')) return 'bg-[var(--bg-well)] text-[var(--accent-primary)]';
    if (l.includes('back') || l.includes('lat')) return 'bg-[var(--bg-well)] text-cyan-400';
    if (l.includes('quad') || l.includes('leg') || l.includes('hamstring') || l.includes('glute'))
      return 'bg-[var(--bg-well)] text-amber-400';
    if (l.includes('shoulder')) return 'bg-[var(--bg-well)] text-[var(--accent-primary)]';
    if (l.includes('bicep') || l.includes('tricep') || l.includes('arm'))
      return 'bg-[var(--bg-well)] text-indigo-400';
    return 'bg-[var(--bg-well)] text-[var(--accent-primary)]';
  };

  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={`relative shrink-0 overflow-hidden bg-[#F4F5F8] border border-[var(--border-subtle)] flex items-center justify-center select-none ${sizeClass} ${className} ${
        onClick
          ? 'cursor-pointer hover:border-[var(--accent-primary)]/60 transition-colors'
          : ''
      }`}
    >
      {img0 && !hasError0 ? (
        <>
          <img
            src={img0}
            alt={exerciseName}
            loading="lazy"
            onError={() => setHasError0(true)}
            className={`w-full h-full ${imgFitClass} transition-opacity duration-200 ${
              frame === 1 && img1 && !hasError1 ? 'opacity-0' : 'opacity-100'
            }`}
          />
          {shouldAnimate && img1 && !hasError1 && (
            <img
              src={img1}
              alt={`${exerciseName} peak`}
              onError={() => setHasError1(true)}
              className={`absolute inset-0 w-full h-full ${imgFitClass} transition-opacity duration-200 ${
                frame === 1 ? 'opacity-100' : 'opacity-0'
              }`}
            />
          )}
          {shouldAnimate && size !== 'xs' && (
            <span className="absolute bottom-1 right-1 w-1.5 h-1.5 rounded-full bg-[var(--accent-primary)] shadow-sm pointer-events-none" />
          )}
        </>
      ) : (
        <div
          className={`w-full h-full flex items-center justify-center ${getFallbackStyle(
            primaryMuscle
          )}`}
        >
          <Dumbbell className={iconClass} />
        </div>
      )}
    </div>
  );
};
