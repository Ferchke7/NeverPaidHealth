import { Exercise } from './types.ts';

/**
 * Trilingual (RU / UZ / EN) exercise keyword & synonym map so athletes
 * searching "жим", "присед", "тяга", "подтяг", "развод", "бицепс", "трицепс",
 * "бег", "shtanga", "gantel", "jim", "tortish", "yugurish" find English & localized exercises immediately.
 */
const TRILINGUAL_SYNONYM_GROUPS: string[][] = [
  [
    'жим',
    'жима',
    'жимы',
    'jim',
    'press',
    'bench',
    'chest press',
    'overhead press',
    'push',
  ],
  [
    'присед',
    'приседания',
    'приседание',
    'prised',
    'squat',
    'hack squat',
    'front squat',
    'goblet',
  ],
  [
    'тяга',
    'тягу',
    'тяги',
    'tortish',
    'row',
    'deadlift',
    'pulldown',
    'pull-down',
    'lat pulldown',
    'rdl',
    'romanian',
  ],
  [
    'становая',
    'румынская',
    'мертвая',
    'deadlift',
    'romanian deadlift',
    'stiff-leg',
    'sumo',
  ],
  [
    'подтяг',
    'подтягивания',
    'турник',
    'turnik',
    'tortilish',
    'pull-up',
    'pullup',
    'pull up',
    'chin-up',
    'chinup',
    'chin up',
  ],
  [
    'отжим',
    'отжимания',
    'брусья',
    'otjimaniya',
    'push-up',
    'pushup',
    'push up',
    'dip',
    'dips',
  ],
  [
    'развод',
    'разведения',
    'сведения',
    'бабочка',
    'кроссовер',
    'махи',
    'мах',
    'fly',
    'flye',
    'crossover',
    'pec deck',
    'lateral raise',
    'raise',
    'rear delt',
  ],
  [
    'бицепс',
    'сгибания рук',
    'молотки',
    'молот',
    'biseps',
    'bitseps',
    'curl',
    'bicep',
    'biceps',
    'hammer',
    'preacher',
  ],
  [
    'трицепс',
    'разгибания рук',
    'французский',
    'triseps',
    'tritseps',
    'tricep',
    'triceps',
    'pushdown',
    'extension',
    'skullcrusher',
    'skull crusher',
    'kickback',
  ],
  [
    'плечи',
    'плеч',
    'дельт',
    'армейский',
    'yelka',
    'shoulder',
    'shoulders',
    'delt',
    'deltoid',
    'military',
    'arnold',
    'lateral',
    'shrug',
    'шраги',
  ],
  [
    'грудь',
    'грудн',
    'kokrak',
    "ko'krak",
    'ko‘krak',
    'chest',
    'pec',
    'pectoral',
    'incline',
    'decline',
    'наклон',
  ],
  [
    'спина',
    'спины',
    'широчайш',
    'трапец',
    'orqa',
    'back',
    'lat',
    'lats',
    'trap',
    'traps',
    'hyperextension',
    'гиперэкстенз',
  ],
  [
    'ноги',
    'ног',
    'квадрицепс',
    'бедр',
    'выпад',
    'oyoq',
    'leg',
    'legs',
    'quad',
    'quads',
    'lunge',
    'lunges',
    'leg press',
    'leg extension',
    'leg curl',
    'bulgarian',
    'болгарск',
  ],
  [
    'ягодиц',
    'ягодичный мостик',
    'мостик',
    'думба',
    'glute',
    'glutes',
    'hip thrust',
    'bridge',
    'abductor',
  ],
  ['икры', 'икр', 'голень', 'calf', 'calves', 'calf raise'],
  [
    'пресс',
    'планка',
    'планк',
    'скручивания',
    'кор',
    'qorin',
    'core',
    'ab',
    'abs',
    'plank',
    'crunch',
    'sit-up',
    'leg raise',
    'russian twist',
  ],
  [
    'бег',
    'дорожка',
    'кардио',
    'вело',
    'эллипс',
    'гребля',
    'скакалка',
    'ходьба',
    'yugurish',
    'kardio',
    'velosiped',
    'cardio',
    'run',
    'running',
    'treadmill',
    'bike',
    'cycling',
    'erg',
    'rowing',
    'jump rope',
    'elliptical',
    'walk',
    'stair',
  ],
  ['штанга', 'штанги', 'штангой', 'shtanga', 'barbell', 'ez_bar', 'ez bar'],
  ['гантел', 'гантели', 'гантелей', 'gantel', 'dumbbell', 'dumbbells'],
  ['гиря', 'гири', 'гирей', 'tosh', 'kettlebell'],
  ['блок', 'трос', 'кроссовер', 'kabel', 'cable'],
  ['тренажер', 'тренажёр', 'машина', 'trenajor', 'machine'],
  ['смит', 'смита', 'smit', 'smith', 'smith_machine'],
  ['резин', 'лента', 'эспандер', 'rezina', 'band', 'bands'],
  [
    'свой вес',
    'собственный вес',
    'без веса',
    'tana vazni',
    'bodyweight',
  ],
];

export function expandExerciseQueryTokens(rawQuery: string): string[][] {
  const cleaned = rawQuery.toLowerCase().trim();
  if (!cleaned) return [];

  const words = cleaned.split(/\s+/).filter(Boolean);
  return words.map((word) => {
    const variants = new Set<string>([word]);
    for (const group of TRILINGUAL_SYNONYM_GROUPS) {
      if (group.some((term) => term.includes(word) || word.includes(term))) {
        for (const term of group) {
          variants.add(term);
        }
      }
    }
    return Array.from(variants);
  });
}

export function matchesExerciseFilter(
  exercise: Exercise,
  options: {
    search?: string;
    muscle?: string;
    equipment?: string;
    onlyCustom?: boolean;
  }
): boolean {
  if (options.onlyCustom && !exercise.is_custom) {
    return false;
  }

  const muscle = String(
    exercise.primary_muscle || exercise.primary_muscle_group || ''
  )
    .toLowerCase()
    .trim();
  const secondary = Array.isArray(exercise.secondary_muscle_groups)
    ? exercise.secondary_muscle_groups.map((m) => m.toLowerCase())
    : [];
  const equip = String(exercise.equipment || '').toLowerCase().trim();
  const mType = String(exercise.measurement_type || '').toLowerCase().trim();
  const name = String(exercise.name || '').toLowerCase();

  // Muscle filter matching (handling legs/arms/band aliases cleanly)
  const targetMuscle = (options.muscle || 'all').toLowerCase();
  if (targetMuscle !== 'all') {
    const muscleMatch =
      muscle === targetMuscle ||
      secondary.includes(targetMuscle) ||
      (targetMuscle === 'quads' && muscle === 'legs') ||
      (targetMuscle === 'legs' &&
        (muscle === 'quads' ||
          muscle === 'hamstrings' ||
          muscle === 'glutes' ||
          muscle === 'calves')) ||
      (targetMuscle === 'arms' &&
        (muscle === 'biceps' || muscle === 'triceps' || muscle === 'forearms'));
    if (!muscleMatch) return false;
  }

  // Equipment filter matching (band === bands)
  const targetEquip = (options.equipment || 'all').toLowerCase();
  if (targetEquip !== 'all') {
    const equipMatch =
      equip === targetEquip ||
      ((targetEquip === 'band' || targetEquip === 'bands') &&
        (equip === 'band' || equip === 'bands'));
    if (!equipMatch) return false;
  }

  // Trilingual search matching: EVERY word in the search query must match at least one expanded variant
  const tokenGroups = expandExerciseQueryTokens(options.search || '');
  if (tokenGroups.length === 0) return true;

  const searchableHaystack = `${name} ${muscle} ${secondary.join(' ')} ${equip.replace(
    /_/g,
    ' '
  )} ${mType}`;

  return tokenGroups.every((variants) =>
    variants.some((variant) => searchableHaystack.includes(variant))
  );
}

export function getMeasurementBadgeKey(measurementType?: string): string {
  switch (measurementType) {
    case 'bodyweight_reps':
      return 'exercises.badgeBodyweight';
    case 'distance_duration':
      return 'exercises.badgeCardioDist';
    case 'duration':
      return 'exercises.badgeDurationSec';
    default:
      return 'exercises.badgeWeightReps';
  }
}

export function getLocalizedMuscleLabel(
  muscle: string | undefined,
  t: (key: string, params?: Record<string, string | number>, fallback?: string) => string
): string {
  const key = String(muscle || 'full_body').toLowerCase().trim();
  return t(`exercises.${key}`, undefined, key.replace(/_/g, ' '));
}

export function getLocalizedEquipmentLabel(
  equipment: string | undefined,
  t: (key: string, params?: Record<string, string | number>, fallback?: string) => string
): string {
  const key = String(equipment || 'bodyweight').toLowerCase().trim();
  return t(`exercises.${key}`, undefined, key.replace(/_/g, ' '));
}
