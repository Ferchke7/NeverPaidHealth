import { describe, expect, it } from 'vitest';
import { getExerciseVisual } from './exerciseImages.ts';

describe('getExerciseVisual 2-frame ("туда-сюда") resolution', () => {
  it('resolves exact normalized DB exercises that previously fell through', () => {
    const arnold = getExerciseVisual('Arnold Dumbbell Press');
    expect(arnold.id).toBe('Arnold_Dumbbell_Press');
    expect(arnold.images).toHaveLength(2);

    const bwSquat = getExerciseVisual('Bodyweight Squat');
    expect(bwSquat.id).toBe('Bodyweight_Squat');
    expect(bwSquat.images).toHaveLength(2);

    const elliptical = getExerciseVisual('Elliptical Trainer');
    expect(elliptical.id).toBe('Elliptical_Trainer');
    expect(elliptical.images).toHaveLength(2);
  });

  it('resolves Russian, Uzbek, and Cardio/Mobility names to 2-frame visuals', () => {
    expect(getExerciseVisual('Жим штанги лёжа').id).toBe(
      'Barbell_Bench_Press_-_Medium_Grip'
    );
    expect(getExerciseVisual('Тяга верхнего блока').id).toBe('Wide-Grip_Lat_Pulldown');
    expect(getExerciseVisual('Болгарские выпады').images).toEqual([
      '/exercises/custom/bulgarian_split_squat/0.jpg',
      '/exercises/custom/bulgarian_split_squat/1.jpg',
    ]);
    expect(getExerciseVisual('Бёрпи').images).toEqual([
      '/exercises/custom/burpee/0.jpg',
      '/exercises/custom/burpee/1.jpg',
    ]);
    expect(getExerciseVisual('Беговая дорожка').id).toBe('Running_Treadmill');
    expect(getExerciseVisual('Ходьба в горку').id).toBe('Walking_Treadmill');
    expect(getExerciseVisual('Rowing Machine').id).toBe('Rowing_Stationary');
    expect(getExerciseVisual('Mobility & Stretching').images).toEqual([
      '/exercises/custom/mobility_flow/0.jpg',
      '/exercises/custom/mobility_flow/1.jpg',
    ]);
    expect(getExerciseVisual('Shtanga yotib siqish').id).toBe(
      'Barbell_Bench_Press_-_Medium_Grip'
    );
    expect(getExerciseVisual('Turnikda tortilish').id).toBe('Pullups');
  });

  it('resolves by seeded exercise UUID even if localized name differs', () => {
    const cardioRun = getExerciseVisual(
      'Мой интервальный бег',
      'cardio',
      '91000000-0000-0000-0000-000000000001'
    );
    expect(cardioRun.id).toBe('Running_Treadmill');
    expect(cardioRun.images).toHaveLength(2);
  });

  it('provides studio 2-frame archetype visuals for unknown custom exercises', () => {
    const customPush = getExerciseVisual('Авторский рычажный жим X9', 'chest');
    expect(customPush.images).toEqual([
      '/exercises/custom/archetype_upper_push/0.jpg',
      '/exercises/custom/archetype_upper_push/1.jpg',
    ]);

    const customPull = getExerciseVisual('Кастомная тяга в тренажёре', 'back');
    expect(customPull.images).toEqual([
      '/exercises/custom/archetype_upper_pull/0.jpg',
      '/exercises/custom/archetype_upper_pull/1.jpg',
    ]);

    const customLegs = getExerciseVisual('Маятниковый присед профи', 'quads');
    expect(customLegs.images).toEqual([
      '/exercises/custom/archetype_lower_body/0.jpg',
      '/exercises/custom/archetype_lower_body/1.jpg',
    ]);
  });
});
