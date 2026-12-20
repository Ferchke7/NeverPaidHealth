import { describe, it, expect } from 'vitest';
import { resolveSetValuesOnComplete, calculatePlatesPerSide } from './SetRow.tsx';
import { ActiveSet } from '../model/types.ts';

describe('SetRow surgical helpers', () => {
  it('copies previousSet weight and reps BEFORE marking completed on an untouched empty set', () => {
    const untouchedSet: ActiveSet = {
      id: 's-1',
      setNumber: 1,
      setType: 'normal',
      weightKg: 0,
      weightTouched: false,
      reps: 10,
      repsTouched: false,
      completed: false,
    };

    const patch = resolveSetValuesOnComplete(
      untouchedSet,
      { weightKg: 60, reps: 8 },
      'weight_reps'
    );

    expect(patch).toEqual({
      completed: true,
      weightKg: 60,
      weightTouched: true,
      reps: 8,
      repsTouched: true,
    });
  });

  it('respects explicit 0 kg when weightTouched is true and does not overwrite with previousSet', () => {
    const explicitZeroSet: ActiveSet = {
      id: 's-2',
      setNumber: 1,
      setType: 'normal',
      weightKg: 0,
      weightTouched: true,
      reps: 12,
      repsTouched: true,
      completed: false,
    };

    const patch = resolveSetValuesOnComplete(
      explicitZeroSet,
      { weightKg: 20, reps: 10 },
      'bodyweight_reps'
    );

    expect(patch.completed).toBe(true);
    expect(patch.weightKg).toBeUndefined();
    expect(patch.reps).toBeUndefined();
  });

  it('copies previous distance and duration for distance_duration cardio sets', () => {
    const cardioSet: ActiveSet = {
      id: 's-3',
      setNumber: 1,
      setType: 'normal',
      weightKg: 0,
      reps: 0,
      completed: false,
    };

    const patch = resolveSetValuesOnComplete(
      cardioSet,
      { distanceKm: 3.5, durationSeconds: 1200 },
      'distance_duration'
    );

    expect(patch.completed).toBe(true);
    expect(patch.distanceKm).toBe(3.5);
    expect(patch.durationSeconds).toBe(1200);
    expect(patch.reps).toBe(20);
  });

  it('breaks barbell loads into exact per-side standard plates', () => {
    const breakdown85 = calculatePlatesPerSide(85, 20);
    expect(breakdown85.perSideKg).toBe(32.5);
    expect(breakdown85.plates).toEqual([25, 5, 2.5]);
    expect(breakdown85.remainderKg).toBe(0);

    const emptyBar = calculatePlatesPerSide(20, 20);
    expect(emptyBar.perSideKg).toBe(0);
    expect(emptyBar.plates).toEqual([]);
  });
});
