CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY,
    google_sub VARCHAR(255) UNIQUE NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    display_name VARCHAR(120) NOT NULL,
    avatar_url TEXT,
    unit_preference VARCHAR(10) NOT NULL DEFAULT 'kg',
    height_cm DOUBLE PRECISION,
    age INT,
    gender VARCHAR(32),
    target_weight_kg DOUBLE PRECISION,
    calorie_target INT,
    protein_target_g DOUBLE PRECISION,
    carbs_target_g DOUBLE PRECISION,
    fat_target_g DOUBLE PRECISION,
    water_goal_ml INT,
    bar_weight_kg DOUBLE PRECISION,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_users_google_sub ON users(google_sub);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
