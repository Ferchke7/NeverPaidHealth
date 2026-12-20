package postgres

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/neverpaidhealth/backend/services/identity/internal/domain/user"
)

type UserRepository struct {
	pool *pgxpool.Pool
}

func NewUserRepository(pool *pgxpool.Pool) *UserRepository {
	repo := &UserRepository{pool: pool}
	if pool != nil {
		initCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		_ = repo.InitSchema(initCtx)
		cancel()
	}
	return repo
}

func (r *UserRepository) InitSchema(ctx context.Context) error {
	if r.pool == nil {
		return nil
	}
	ddl := `
		CREATE TABLE IF NOT EXISTS users (
			id UUID PRIMARY KEY,
			google_sub VARCHAR(255) UNIQUE NOT NULL,
			email VARCHAR(320) UNIQUE NOT NULL,
			display_name VARCHAR(120) NOT NULL,
			avatar_url TEXT,
			unit_preference VARCHAR(10) NOT NULL DEFAULT 'kg',
			created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
		);
		ALTER TABLE users ADD COLUMN IF NOT EXISTS height_cm DOUBLE PRECISION;
		ALTER TABLE users ADD COLUMN IF NOT EXISTS age INT;
		ALTER TABLE users ADD COLUMN IF NOT EXISTS gender VARCHAR(32);
		ALTER TABLE users ADD COLUMN IF NOT EXISTS target_weight_kg DOUBLE PRECISION;
		ALTER TABLE users ADD COLUMN IF NOT EXISTS calorie_target INT;
		ALTER TABLE users ADD COLUMN IF NOT EXISTS protein_target_g DOUBLE PRECISION;
		ALTER TABLE users ADD COLUMN IF NOT EXISTS carbs_target_g DOUBLE PRECISION;
		ALTER TABLE users ADD COLUMN IF NOT EXISTS fat_target_g DOUBLE PRECISION;
		ALTER TABLE users ADD COLUMN IF NOT EXISTS water_goal_ml INT;
		ALTER TABLE users ADD COLUMN IF NOT EXISTS bar_weight_kg DOUBLE PRECISION;
	`
	_, err := r.pool.Exec(ctx, ddl)
	return err
}

const userSelectColumns = `
	id, google_sub, email, display_name, avatar_url, unit_preference,
	height_cm, age, gender, target_weight_kg, calorie_target,
	protein_target_g, carbs_target_g, fat_target_g, water_goal_ml, bar_weight_kg,
	created_at, updated_at
`

func (r *UserRepository) GetByID(ctx context.Context, id uuid.UUID) (*user.User, error) {
	query := `SELECT ` + userSelectColumns + ` FROM users WHERE id = $1`
	row := r.pool.QueryRow(ctx, query, id)
	return scanUser(row)
}

func (r *UserRepository) GetByGoogleSub(ctx context.Context, sub string) (*user.User, error) {
	query := `SELECT ` + userSelectColumns + ` FROM users WHERE google_sub = $1`
	row := r.pool.QueryRow(ctx, query, sub)
	return scanUser(row)
}

func (r *UserRepository) GetByEmail(ctx context.Context, email user.Email) (*user.User, error) {
	query := `SELECT ` + userSelectColumns + ` FROM users WHERE email = $1`
	row := r.pool.QueryRow(ctx, query, email.String())
	return scanUser(row)
}

func (r *UserRepository) Save(ctx context.Context, u *user.User) error {
	p := u.Profile()
	query := `
		INSERT INTO users (
			id, google_sub, email, display_name, avatar_url, unit_preference,
			height_cm, age, gender, target_weight_kg, calorie_target,
			protein_target_g, carbs_target_g, fat_target_g, water_goal_ml, bar_weight_kg,
			created_at, updated_at
		)
		VALUES (
			$1, $2, $3, $4, $5, $6,
			$7, $8, $9, $10, $11,
			$12, $13, $14, $15, $16,
			$17, $18
		)
		ON CONFLICT (id) DO UPDATE SET
			display_name = EXCLUDED.display_name,
			avatar_url = EXCLUDED.avatar_url,
			unit_preference = EXCLUDED.unit_preference,
			height_cm = EXCLUDED.height_cm,
			age = EXCLUDED.age,
			gender = EXCLUDED.gender,
			target_weight_kg = EXCLUDED.target_weight_kg,
			calorie_target = EXCLUDED.calorie_target,
			protein_target_g = EXCLUDED.protein_target_g,
			carbs_target_g = EXCLUDED.carbs_target_g,
			fat_target_g = EXCLUDED.fat_target_g,
			water_goal_ml = EXCLUDED.water_goal_ml,
			bar_weight_kg = EXCLUDED.bar_weight_kg,
			updated_at = EXCLUDED.updated_at
	`
	_, err := r.pool.Exec(ctx, query,
		u.ID(),
		u.GoogleSub(),
		u.Email().String(),
		u.DisplayName(),
		u.AvatarURL(),
		u.UnitPreference().String(),
		p.HeightCm,
		p.Age,
		p.Gender,
		p.TargetWeightKg,
		p.CalorieTarget,
		p.ProteinTargetG,
		p.CarbsTargetG,
		p.FatTargetG,
		p.WaterGoalMl,
		p.BarWeightKg,
		u.CreatedAt(),
		u.UpdatedAt(),
	)
	return err
}

func scanUser(row pgx.Row) (*user.User, error) {
	var (
		id             uuid.UUID
		googleSub      string
		emailStr       string
		displayName    string
		avatarURL      *string
		unitPrefStr    string
		heightCm       *float64
		age            *int
		gender         *string
		targetWeightKg *float64
		calorieTarget  *int
		proteinTargetG *float64
		carbsTargetG   *float64
		fatTargetG     *float64
		waterGoalMl    *int
		barWeightKg    *float64
		createdAt      time.Time
		updatedAt      time.Time
	)

	err := row.Scan(
		&id, &googleSub, &emailStr, &displayName, &avatarURL, &unitPrefStr,
		&heightCm, &age, &gender, &targetWeightKg, &calorieTarget,
		&proteinTargetG, &carbsTargetG, &fatTargetG, &waterGoalMl, &barWeightKg,
		&createdAt, &updatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, user.ErrUserNotFound
		}
		return nil, err
	}

	emailVO, err := user.NewEmail(emailStr)
	if err != nil {
		return nil, err
	}
	unitPrefVO, err := user.NewUnitPreference(unitPrefStr)
	if err != nil {
		return nil, err
	}

	avatar := ""
	if avatarURL != nil {
		avatar = *avatarURL
	}

	return user.ReconstituteWithProfile(
		id,
		googleSub,
		emailVO,
		displayName,
		avatar,
		unitPrefVO,
		user.ProfileDetails{
			HeightCm:       heightCm,
			Age:            age,
			Gender:         gender,
			TargetWeightKg: targetWeightKg,
			CalorieTarget:  calorieTarget,
			ProteinTargetG: proteinTargetG,
			CarbsTargetG:   carbsTargetG,
			FatTargetG:     fatTargetG,
			WaterGoalMl:    waterGoalMl,
			BarWeightKg:    barWeightKg,
		},
		createdAt,
		updatedAt,
	), nil
}
