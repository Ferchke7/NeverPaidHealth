import { describe, it, expect } from 'vitest';
import { matchesExerciseFilter } from './exerciseSearch.ts';
import { Exercise } from './types.ts';

const MOCK_EXERCISES: Exercise[] = [
  {
    id: 'ex-bench',
    name: 'Barbell Bench Press',
    primary_muscle: 'chest',
    primary_muscle_group: 'chest',
    equipment: 'barbell',
    measurement_type: 'weight_reps',
    is_custom: false,
  },
  {
    id: 'ex-squat',
    name: 'Barbell Back Squat',
    primary_muscle: 'quads',
    primary_muscle_group: 'quads',
    equipment: 'barbell',
    measurement_type: 'weight_reps',
    is_custom: false,
  },
  {
    id: 'ex-row',
    name: 'Seated Cable Row',
    primary_muscle: 'back',
    primary_muscle_group: 'back',
    equipment: 'cable',
    measurement_type: 'weight_reps',
    is_custom: false,
  },
  {
    id: 'ex-hip',
    name: 'Barbell Hip Thrust',
    primary_muscle: 'glutes',
    primary_muscle_group: 'glutes',
    equipment: 'barbell',
    measurement_type: 'weight_reps',
    is_custom: false,
  },
];

describe('matchesExerciseFilter trilingual RU/UZ/EN synonyms', () => {
  it('matches Russian movement synonyms against English catalog exercises', () => {
    expect(matchesExerciseFilter(MOCK_EXERCISES[0], { search: 'жим' })).toBe(true);
    expect(matchesExerciseFilter(MOCK_EXERCISES[0], { search: 'жим штанги' })).toBe(true);
    expect(matchesExerciseFilter(MOCK_EXERCISES[1], { search: 'присед' })).toBe(true);
    expect(matchesExerciseFilter(MOCK_EXERCISES[2], { search: 'тяга блока' })).toBe(true);
    expect(matchesExerciseFilter(MOCK_EXERCISES[3], { search: 'ягодиц' })).toBe(true);
  });

  it('matches Uzbek movement and equipment synonyms', () => {
    expect(matchesExerciseFilter(MOCK_EXERCISES[0], { search: 'shtanga' })).toBe(true);
    expect(matchesExerciseFilter(MOCK_EXERCISES[1], { search: 'oyoq' })).toBe(true);
  });

  it('rejects non-matching queries cleanly', () => {
    expect(matchesExerciseFilter(MOCK_EXERCISES[0], { search: 'присед' })).toBe(false);
    expect(matchesExerciseFilter(MOCK_EXERCISES[1], { search: 'бицепс' })).toBe(false);
  });
});
