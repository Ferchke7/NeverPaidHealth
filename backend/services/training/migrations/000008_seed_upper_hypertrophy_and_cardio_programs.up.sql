-- Seed Upper-Body Hypertrophy / Pump Programs and Cardio Conditioning Program

INSERT INTO programs (id, user_id, name, description, split_type, days_per_week, level, is_public, author_name, likes_count, installs_count, days, created_at, updated_at)
VALUES
(
  'a1111111-1111-1111-1111-111111111108',
  '00000000-0000-0000-0000-000000000000',
  'Верх тела: Памп и Гипертрофия (4 дня)',
  'Специализированная 4-дневная программа на накачку верха тела: грудь, широкая спина, объёмные плечи и руки с акцентом на памп и контролируемый объём.',
  'upper_lower',
  4,
  'intermediate',
  true,
  'duda.uz',
  0,
  0,
  '[
    {
      "day_number": 1,
      "name": "Грудь + Средняя дельта + Трицепс (Памп)",
      "notes": "Упор на объём грудных и памп в диапазоне 8-15 повторений.",
      "exercises": [
        {"exercise_id": "10000000-0000-0000-0000-000000000002", "exercise_name": "Incline Barbell Bench Press", "order_index": 0, "target_sets": 4, "target_reps_min": 8, "target_reps_max": 10},
        {"exercise_id": "10000000-0000-0000-0000-000000000004", "exercise_name": "Dumbbell Bench Press", "order_index": 1, "target_sets": 4, "target_reps_min": 8, "target_reps_max": 12},
        {"exercise_id": "10000000-0000-0000-0000-000000000013", "exercise_name": "Cable Upper Chest Crossover", "order_index": 2, "target_sets": 3, "target_reps_min": 12, "target_reps_max": 15},
        {"exercise_id": "50000000-0000-0000-0000-000000000010", "exercise_name": "Dumbbell Lateral Raise", "order_index": 3, "target_sets": 4, "target_reps_min": 12, "target_reps_max": 15},
        {"exercise_id": "70000000-0000-0000-0000-000000000006", "exercise_name": "Dip", "order_index": 4, "target_sets": 3, "target_reps_min": 10, "target_reps_max": 15},
        {"exercise_id": "70000000-0000-0000-0000-000000000001", "exercise_name": "Tricep Rope Pushdown", "order_index": 5, "target_sets": 3, "target_reps_min": 12, "target_reps_max": 15}
      ]
    },
    {
      "day_number": 2,
      "name": "Спина + Задняя дельта + Бицепс",
      "notes": "Ширина широчайших, толщина середины спины и прицельная работа на бицепс.",
      "exercises": [
        {"exercise_id": "20000000-0000-0000-0000-000000000011", "exercise_name": "Weighted Pull-Up", "order_index": 0, "target_sets": 4, "target_reps_min": 6, "target_reps_max": 10},
        {"exercise_id": "20000000-0000-0000-0000-000000000005", "exercise_name": "Cable Lat Pulldown (Wide Grip)", "order_index": 1, "target_sets": 3, "target_reps_min": 10, "target_reps_max": 12},
        {"exercise_id": "20000000-0000-0000-0000-000000000012", "exercise_name": "Cable Seated Row", "order_index": 2, "target_sets": 4, "target_reps_min": 10, "target_reps_max": 12},
        {"exercise_id": "20000000-0000-0000-0000-000000000009", "exercise_name": "Cable Rope Face Pull", "order_index": 3, "target_sets": 3, "target_reps_min": 15, "target_reps_max": 20},
        {"exercise_id": "60000000-0000-0000-0000-000000000007", "exercise_name": "EZ Bar Curl", "order_index": 4, "target_sets": 4, "target_reps_min": 10, "target_reps_max": 12},
        {"exercise_id": "60000000-0000-0000-0000-000000000003", "exercise_name": "Dumbbell Alternating Hammer Curl", "order_index": 5, "target_sets": 3, "target_reps_min": 10, "target_reps_max": 12}
      ]
    },
    {
      "day_number": 3,
      "name": "Плечи и Руки (Специализация)",
      "notes": "Максимальный памп дельт, бицепса и трицепса.",
      "exercises": [
        {"exercise_id": "50000000-0000-0000-0000-000000000008", "exercise_name": "Barbell Military Press", "order_index": 0, "target_sets": 4, "target_reps_min": 6, "target_reps_max": 8},
        {"exercise_id": "50000000-0000-0000-0000-000000000006", "exercise_name": "Dumbbell Seated Arnold Press", "order_index": 1, "target_sets": 3, "target_reps_min": 10, "target_reps_max": 12},
        {"exercise_id": "50000000-0000-0000-0000-000000000004", "exercise_name": "Cable One-Arm Lateral Raise", "order_index": 2, "target_sets": 4, "target_reps_min": 12, "target_reps_max": 15},
        {"exercise_id": "50000000-0000-0000-0000-000000000009", "exercise_name": "Machine Reverse Fly", "order_index": 3, "target_sets": 3, "target_reps_min": 12, "target_reps_max": 15},
        {"exercise_id": "70000000-0000-0000-0000-000000000007", "exercise_name": "EZ Bar Tricep Extension", "order_index": 4, "target_sets": 4, "target_reps_min": 10, "target_reps_max": 12},
        {"exercise_id": "60000000-0000-0000-0000-000000000009", "exercise_name": "Dumbbell Incline Curl", "order_index": 5, "target_sets": 4, "target_reps_min": 10, "target_reps_max": 14}
      ]
    },
    {
      "day_number": 4,
      "name": "Верх тела (Общий объём) + Кардио",
      "notes": "Закрепляющая тренировка верха + пресс и кардио-финишер.",
      "exercises": [
        {"exercise_id": "10000000-0000-0000-0000-000000000001", "exercise_name": "Barbell Bench Press", "order_index": 0, "target_sets": 4, "target_reps_min": 6, "target_reps_max": 8},
        {"exercise_id": "20000000-0000-0000-0000-000000000008", "exercise_name": "T Bar Row", "order_index": 1, "target_sets": 4, "target_reps_min": 8, "target_reps_max": 12},
        {"exercise_id": "30000000-0000-0000-0000-000000000008", "exercise_name": "Kettlebell Goblet Squat", "order_index": 2, "target_sets": 3, "target_reps_min": 12, "target_reps_max": 15},
        {"exercise_id": "80000000-0000-0000-0000-000000000005", "exercise_name": "Weighted Hanging Knee Raise", "order_index": 3, "target_sets": 3, "target_reps_min": 12, "target_reps_max": 15},
        {"exercise_id": "91000000-0000-0000-0000-000000000005", "exercise_name": "Incline Walking", "order_index": 4, "target_sets": 1, "target_reps_min": 15, "target_reps_max": 20}
      ]
    }
  ]'::jsonb,
  NOW(),
  NOW()
),
(
  'a1111111-1111-1111-1111-111111111109',
  '00000000-0000-0000-0000-000000000000',
  'Арнольд Сплит: Накачка Верха (4 дня)',
  'Классический сплит антагонистов (Грудь+Спина и Плечи+Руки) для максимального кровенаполнения, пампа и визуального объёма верхней части тела.',
  'bro_split',
  4,
  'intermediate',
  true,
  'duda.uz',
  0,
  0,
  '[
    {
      "day_number": 1,
      "name": "Грудь и Спина (Антагонисты)",
      "notes": "Чередуйте жимы и тяги для мощного пампа верха.",
      "exercises": [
        {"exercise_id": "10000000-0000-0000-0000-000000000001", "exercise_name": "Barbell Bench Press", "order_index": 0, "target_sets": 4, "target_reps_min": 6, "target_reps_max": 10},
        {"exercise_id": "20000000-0000-0000-0000-000000000011", "exercise_name": "Weighted Pull-Up", "order_index": 1, "target_sets": 4, "target_reps_min": 8, "target_reps_max": 12},
        {"exercise_id": "10000000-0000-0000-0000-000000000004", "exercise_name": "Dumbbell Bench Press", "order_index": 2, "target_sets": 3, "target_reps_min": 10, "target_reps_max": 12},
        {"exercise_id": "20000000-0000-0000-0000-000000000012", "exercise_name": "Cable Seated Row", "order_index": 3, "target_sets": 3, "target_reps_min": 10, "target_reps_max": 12},
        {"exercise_id": "10000000-0000-0000-0000-000000000013", "exercise_name": "Cable Upper Chest Crossover", "order_index": 4, "target_sets": 3, "target_reps_min": 12, "target_reps_max": 15},
        {"exercise_id": "20000000-0000-0000-0000-000000000015", "exercise_name": "Kneeling Cable Pullover", "order_index": 5, "target_sets": 3, "target_reps_min": 15, "target_reps_max": 20}
      ]
    },
    {
      "day_number": 2,
      "name": "Плечи и Руки (Объём)",
      "notes": "Фокус на шарообразные дельты, пик бицепса и длинную головку трицепса.",
      "exercises": [
        {"exercise_id": "50000000-0000-0000-0000-000000000006", "exercise_name": "Dumbbell Seated Arnold Press", "order_index": 0, "target_sets": 4, "target_reps_min": 8, "target_reps_max": 12},
        {"exercise_id": "50000000-0000-0000-0000-000000000010", "exercise_name": "Dumbbell Lateral Raise", "order_index": 1, "target_sets": 4, "target_reps_min": 12, "target_reps_max": 15},
        {"exercise_id": "60000000-0000-0000-0000-000000000007", "exercise_name": "EZ Bar Curl", "order_index": 2, "target_sets": 4, "target_reps_min": 8, "target_reps_max": 12},
        {"exercise_id": "70000000-0000-0000-0000-000000000003", "exercise_name": "Cable Rope Overhead Tricep Extension", "order_index": 3, "target_sets": 4, "target_reps_min": 10, "target_reps_max": 14},
        {"exercise_id": "60000000-0000-0000-0000-000000000003", "exercise_name": "Dumbbell Alternating Hammer Curl", "order_index": 4, "target_sets": 3, "target_reps_min": 10, "target_reps_max": 12},
        {"exercise_id": "70000000-0000-0000-0000-000000000001", "exercise_name": "Tricep Rope Pushdown", "order_index": 5, "target_sets": 3, "target_reps_min": 12, "target_reps_max": 15}
      ]
    },
    {
      "day_number": 3,
      "name": "Верх груди + Широчайшие + Пресс",
      "notes": "Акцент на V-образный силуэт и верхнюю полку груди.",
      "exercises": [
        {"exercise_id": "10000000-0000-0000-0000-000000000002", "exercise_name": "Incline Barbell Bench Press", "order_index": 0, "target_sets": 4, "target_reps_min": 8, "target_reps_max": 10},
        {"exercise_id": "20000000-0000-0000-0000-000000000005", "exercise_name": "Cable Lat Pulldown (Wide Grip)", "order_index": 1, "target_sets": 4, "target_reps_min": 10, "target_reps_max": 12},
        {"exercise_id": "20000000-0000-0000-0000-000000000008", "exercise_name": "T Bar Row", "order_index": 2, "target_sets": 3, "target_reps_min": 10, "target_reps_max": 12},
        {"exercise_id": "70000000-0000-0000-0000-000000000006", "exercise_name": "Dip", "order_index": 3, "target_sets": 3, "target_reps_min": 10, "target_reps_max": 15},
        {"exercise_id": "80000000-0000-0000-0000-000000000005", "exercise_name": "Weighted Hanging Knee Raise", "order_index": 4, "target_sets": 3, "target_reps_min": 12, "target_reps_max": 15}
      ]
    },
    {
      "day_number": 4,
      "name": "Дельты + Руки (Финишер) + Кардио",
      "notes": "Изоляция плеч и рук плюс 20 минут кардио.",
      "exercises": [
        {"exercise_id": "50000000-0000-0000-0000-000000000004", "exercise_name": "Cable One-Arm Lateral Raise", "order_index": 0, "target_sets": 4, "target_reps_min": 12, "target_reps_max": 15},
        {"exercise_id": "50000000-0000-0000-0000-000000000009", "exercise_name": "Machine Reverse Fly", "order_index": 1, "target_sets": 4, "target_reps_min": 12, "target_reps_max": 15},
        {"exercise_id": "60000000-0000-0000-0000-000000000009", "exercise_name": "Dumbbell Incline Curl", "order_index": 2, "target_sets": 4, "target_reps_min": 10, "target_reps_max": 15},
        {"exercise_id": "70000000-0000-0000-0000-000000000007", "exercise_name": "EZ Bar Tricep Extension", "order_index": 3, "target_sets": 4, "target_reps_min": 10, "target_reps_max": 14},
        {"exercise_id": "91000000-0000-0000-0000-000000000001", "exercise_name": "Treadmill Running", "order_index": 4, "target_sets": 1, "target_reps_min": 20, "target_reps_max": 25}
      ]
    }
  ]'::jsonb,
  NOW(),
  NOW()
),
(
  'a1111111-1111-1111-1111-111111111110',
  '00000000-0000-0000-0000-000000000000',
  'Кардио и Выносливость (3 дня)',
  'Сбалансированная программа кардио-тренировок: ровный бег, вело, интервалы HIIT и восстановительная мобильность.',
  'custom',
  3,
  'beginner',
  true,
  'duda.uz',
  0,
  0,
  '[
    {
      "day_number": 1,
      "name": "Базовое Кардио (Зона 2)",
      "notes": "Ровный темп 35-45 минут. Указывайте минуты в повторениях, км — в весе.",
      "exercises": [
        {"exercise_id": "91000000-0000-0000-0000-000000000001", "exercise_name": "Treadmill Running", "order_index": 0, "target_sets": 1, "target_reps_min": 20, "target_reps_max": 25},
        {"exercise_id": "91000000-0000-0000-0000-000000000002", "exercise_name": "Stationary Cycling", "order_index": 1, "target_sets": 1, "target_reps_min": 15, "target_reps_max": 20}
      ]
    },
    {
      "day_number": 2,
      "name": "HIIT Интервалы и Гребля",
      "notes": "Интервальная кардио-работа для разгона пульса и расхода калорий.",
      "exercises": [
        {"exercise_id": "91000000-0000-0000-0000-000000000004", "exercise_name": "Jump Rope", "order_index": 0, "target_sets": 4, "target_reps_min": 3, "target_reps_max": 5},
        {"exercise_id": "91000000-0000-0000-0000-000000000003", "exercise_name": "Rowing Machine", "order_index": 1, "target_sets": 3, "target_reps_min": 5, "target_reps_max": 8}
      ]
    },
    {
      "day_number": 3,
      "name": "Ходьба в гору + Мобильность",
      "notes": "Активное восстановление и растяжка.",
      "exercises": [
        {"exercise_id": "91000000-0000-0000-0000-000000000005", "exercise_name": "Incline Walking", "order_index": 0, "target_sets": 1, "target_reps_min": 25, "target_reps_max": 30},
        {"exercise_id": "91000000-0000-0000-0000-000000000006", "exercise_name": "Mobility & Stretching", "order_index": 1, "target_sets": 2, "target_reps_min": 10, "target_reps_max": 15}
      ]
    }
  ]'::jsonb,
  NOW(),
  NOW()
)
ON CONFLICT (id) DO NOTHING;
