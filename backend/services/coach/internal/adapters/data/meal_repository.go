package data

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"sort"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/neverpaidhealth/backend/services/coach/internal/domain/coach"
)

const defaultWaterGoalMl = 2500

type MealUpdateInput struct {
	MealType       string
	Name           string
	Calories       int
	ProteinG       float64
	CarbsG         float64
	FatG           float64
	PhotoURL       *string
	Items          []coach.MealItem
	HasItems       bool
	LoggedAt       time.Time
	UpdateLoggedAt bool
}

type MealRepository struct {
	pool        *pgxpool.Pool
	mu          sync.Mutex
	memMeals    map[uuid.UUID]coach.MealLog
	memWater    map[string]coach.WaterLog
	memMessages map[uuid.UUID][]CoachChatMessage
}

func NewMealRepository(pool *pgxpool.Pool) *MealRepository {
	repo := &MealRepository{
		pool:        pool,
		memMeals:    make(map[uuid.UUID]coach.MealLog),
		memWater:    make(map[string]coach.WaterLog),
		memMessages: make(map[uuid.UUID][]CoachChatMessage),
	}
	if pool != nil {
		initCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		repo.autoMigrate(initCtx)
		cancel()
	}
	return repo
}

func (r *MealRepository) autoMigrate(ctx context.Context) {
	if r.pool == nil {
		return
	}
	query := `
		CREATE TABLE IF NOT EXISTS meals (
			id UUID PRIMARY KEY,
			user_id UUID NOT NULL,
			meal_type VARCHAR(50) NOT NULL DEFAULT 'meal',
			name VARCHAR(255) NOT NULL,
			calories INT NOT NULL,
			protein_g NUMERIC(6, 1) NOT NULL DEFAULT 0,
			carbs_g NUMERIC(6, 1) NOT NULL DEFAULT 0,
			fat_g NUMERIC(6, 1) NOT NULL DEFAULT 0,
			photo_url TEXT,
			items JSONB NOT NULL DEFAULT '[]',
			logged_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
		);
		CREATE INDEX IF NOT EXISTS idx_meals_user_logged ON meals(user_id, logged_at DESC);

		CREATE TABLE IF NOT EXISTS water_logs (
			user_id UUID NOT NULL,
			log_date DATE NOT NULL,
			water_ml INT NOT NULL DEFAULT 0,
			goal_ml INT NOT NULL DEFAULT 2500,
			updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			PRIMARY KEY (user_id, log_date)
		);

		CREATE TABLE IF NOT EXISTS coach_messages (
			id UUID PRIMARY KEY,
			user_id UUID NOT NULL,
			role VARCHAR(20) NOT NULL,
			content TEXT NOT NULL,
			suggested_workout JSONB,
			created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
		);
		CREATE INDEX IF NOT EXISTS idx_coach_messages_user_created ON coach_messages(user_id, created_at ASC);
	`
	_, _ = r.pool.Exec(ctx, query)
}

func (r *MealRepository) SaveMeal(ctx context.Context, meal coach.MealLog) error {
	if r.pool == nil {
		r.mu.Lock()
		defer r.mu.Unlock()
		cp := meal
		if meal.Items != nil {
			cp.Items = append([]coach.MealItem(nil), meal.Items...)
		}
		r.memMeals[meal.ID] = cp
		return nil
	}

	itemsBytes, err := json.Marshal(meal.Items)
	if err != nil || meal.Items == nil {
		itemsBytes = []byte("[]")
	}

	query := `
		INSERT INTO meals (id, user_id, meal_type, name, calories, protein_g, carbs_g, fat_g, photo_url, items, logged_at, created_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
		ON CONFLICT (id) DO UPDATE SET
			meal_type = EXCLUDED.meal_type,
			name = EXCLUDED.name,
			calories = EXCLUDED.calories,
			protein_g = EXCLUDED.protein_g,
			carbs_g = EXCLUDED.carbs_g,
			fat_g = EXCLUDED.fat_g,
			photo_url = EXCLUDED.photo_url,
			items = EXCLUDED.items,
			logged_at = EXCLUDED.logged_at;
	`
	_, err = r.pool.Exec(
		ctx,
		query,
		meal.ID,
		meal.UserID,
		meal.MealType,
		meal.Name,
		meal.Calories,
		meal.ProteinG,
		meal.CarbsG,
		meal.FatG,
		meal.PhotoURL,
		itemsBytes,
		meal.LoggedAt,
		meal.CreatedAt,
	)
	return err
}

func (r *MealRepository) UpdateMeal(ctx context.Context, userID, mealID uuid.UUID, in MealUpdateInput) (coach.MealLog, error) {
	if r.pool == nil {
		r.mu.Lock()
		defer r.mu.Unlock()
		existing, ok := r.memMeals[mealID]
		if !ok || existing.UserID != userID {
			return coach.MealLog{}, coach.ErrMealNotFound
		}
		if in.MealType != "" {
			existing.MealType = in.MealType
		}
		if in.Name != "" {
			existing.Name = in.Name
		}
		existing.Calories = in.Calories
		existing.ProteinG = in.ProteinG
		existing.CarbsG = in.CarbsG
		existing.FatG = in.FatG
		if in.PhotoURL != nil {
			existing.PhotoURL = *in.PhotoURL
		}
		if in.HasItems {
			existing.Items = append([]coach.MealItem(nil), in.Items...)
		}
		if in.UpdateLoggedAt && !in.LoggedAt.IsZero() {
			existing.LoggedAt = in.LoggedAt
		}
		r.memMeals[mealID] = existing
		return existing, nil
	}

	var itemsParam any
	if in.HasItems {
		b, err := json.Marshal(in.Items)
		if err != nil || in.Items == nil {
			b = []byte("[]")
		}
		itemsParam = b
	}

	query := `
		UPDATE meals
		SET meal_type = COALESCE(NULLIF($3, ''), meal_type),
		    name = COALESCE(NULLIF($4, ''), name),
		    calories = $5,
		    protein_g = $6,
		    carbs_g = $7,
		    fat_g = $8,
		    photo_url = CASE WHEN $9::text IS NOT NULL THEN $9 ELSE photo_url END,
		    items = CASE WHEN $10::jsonb IS NOT NULL THEN $10::jsonb ELSE items END,
		    logged_at = CASE WHEN $11::boolean THEN $12::timestamptz ELSE logged_at END
		WHERE id = $1 AND user_id = $2
		RETURNING id, user_id, meal_type, name, calories, protein_g, carbs_g, fat_g, COALESCE(photo_url, ''), items, logged_at, created_at
	`
	var (
		m          coach.MealLog
		itemsBytes []byte
		loggedAtIn time.Time
	)
	if in.UpdateLoggedAt {
		loggedAtIn = in.LoggedAt
	} else {
		loggedAtIn = time.Now().UTC()
	}
	err := r.pool.QueryRow(
		ctx,
		query,
		mealID,
		userID,
		in.MealType,
		in.Name,
		in.Calories,
		in.ProteinG,
		in.CarbsG,
		in.FatG,
		in.PhotoURL,
		itemsParam,
		in.UpdateLoggedAt,
		loggedAtIn,
	).Scan(
		&m.ID,
		&m.UserID,
		&m.MealType,
		&m.Name,
		&m.Calories,
		&m.ProteinG,
		&m.CarbsG,
		&m.FatG,
		&m.PhotoURL,
		&itemsBytes,
		&m.LoggedAt,
		&m.CreatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return coach.MealLog{}, coach.ErrMealNotFound
		}
		return coach.MealLog{}, err
	}
	_ = json.Unmarshal(itemsBytes, &m.Items)
	return m, nil
}

func (r *MealRepository) GetTodayMeals(ctx context.Context, userID uuid.UUID) ([]coach.MealLog, error) {
	start, end, _ := coach.NutritionDayBounds("", "UTC", time.Now())
	return r.GetMealsBetween(ctx, userID, start, end)
}

func (r *MealRepository) GetMealsBetween(ctx context.Context, userID uuid.UUID, startOfDay, endOfDay time.Time) ([]coach.MealLog, error) {
	if r.pool == nil {
		r.mu.Lock()
		defer r.mu.Unlock()
		meals := make([]coach.MealLog, 0)
		for _, m := range r.memMeals {
			if m.UserID == userID && !m.LoggedAt.Before(startOfDay) && m.LoggedAt.Before(endOfDay) {
				meals = append(meals, m)
			}
		}
		sort.Slice(meals, func(i, j int) bool {
			return meals[i].LoggedAt.Before(meals[j].LoggedAt)
		})
		return meals, nil
	}

	query := `
		SELECT id, user_id, meal_type, name, calories, protein_g, carbs_g, fat_g, COALESCE(photo_url, ''), items, logged_at, created_at
		FROM meals
		WHERE user_id = $1 AND logged_at >= $2 AND logged_at < $3
		ORDER BY logged_at ASC
	`
	rows, err := r.pool.Query(ctx, query, userID, startOfDay, endOfDay)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	meals := make([]coach.MealLog, 0)
	for rows.Next() {
		var (
			m          coach.MealLog
			itemsBytes []byte
		)
		if err := rows.Scan(
			&m.ID,
			&m.UserID,
			&m.MealType,
			&m.Name,
			&m.Calories,
			&m.ProteinG,
			&m.CarbsG,
			&m.FatG,
			&m.PhotoURL,
			&itemsBytes,
			&m.LoggedAt,
			&m.CreatedAt,
		); err == nil {
			_ = json.Unmarshal(itemsBytes, &m.Items)
			meals = append(meals, m)
		}
	}
	return meals, nil
}

func (r *MealRepository) DeleteMeal(ctx context.Context, userID, mealID uuid.UUID) error {
	if r.pool == nil {
		r.mu.Lock()
		defer r.mu.Unlock()
		if existing, ok := r.memMeals[mealID]; ok && existing.UserID == userID {
			delete(r.memMeals, mealID)
		}
		return nil
	}
	query := `DELETE FROM meals WHERE id = $1 AND user_id = $2`
	_, err := r.pool.Exec(ctx, query, mealID, userID)
	return err
}

func waterKey(userID uuid.UUID, dateStr string) string {
	return fmt.Sprintf("%s:%s", userID.String(), dateStr)
}

func (r *MealRepository) GetWater(ctx context.Context, userID uuid.UUID, dateStr string) (coach.WaterLog, error) {
	if dateStr == "" {
		dateStr = time.Now().UTC().Format("2006-01-02")
	}
	if r.pool == nil {
		r.mu.Lock()
		defer r.mu.Unlock()
		if wl, ok := r.memWater[waterKey(userID, dateStr)]; ok {
			return wl, nil
		}
		return coach.WaterLog{
			Date:      dateStr,
			WaterMl:   0,
			GoalMl:    defaultWaterGoalMl,
			UpdatedAt: time.Now().UTC(),
		}, nil
	}

	var wl coach.WaterLog
	var logDate time.Time
	err := r.pool.QueryRow(
		ctx,
		`SELECT log_date, water_ml, goal_ml, updated_at FROM water_logs WHERE user_id = $1 AND log_date = $2::date`,
		userID,
		dateStr,
	).Scan(&logDate, &wl.WaterMl, &wl.GoalMl, &wl.UpdatedAt)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			goal := defaultWaterGoalMl
			_ = r.pool.QueryRow(ctx, `SELECT goal_ml FROM water_logs WHERE user_id = $1 ORDER BY log_date DESC LIMIT 1`, userID).Scan(&goal)
			if goal <= 0 {
				goal = defaultWaterGoalMl
			}
			return coach.WaterLog{
				Date:      dateStr,
				WaterMl:   0,
				GoalMl:    goal,
				UpdatedAt: time.Now().UTC(),
			}, nil
		}
		return coach.WaterLog{}, err
	}
	wl.Date = logDate.Format("2006-01-02")
	if wl.GoalMl <= 0 {
		wl.GoalMl = defaultWaterGoalMl
	}
	return wl, nil
}

func (r *MealRepository) SaveWater(ctx context.Context, userID uuid.UUID, dateStr string, waterMl, goalMl int) (coach.WaterLog, error) {
	if dateStr == "" {
		dateStr = time.Now().UTC().Format("2006-01-02")
	}
	now := time.Now().UTC()

	if r.pool == nil {
		r.mu.Lock()
		defer r.mu.Unlock()
		k := waterKey(userID, dateStr)
		goal := goalMl
		if goal <= 0 {
			if prev, ok := r.memWater[k]; ok && prev.GoalMl > 0 {
				goal = prev.GoalMl
			} else {
				goal = defaultWaterGoalMl
			}
		}
		wl := coach.WaterLog{
			Date:      dateStr,
			WaterMl:   waterMl,
			GoalMl:    goal,
			UpdatedAt: now,
		}
		r.memWater[k] = wl
		return wl, nil
	}

	if goalMl <= 0 {
		existing, err := r.GetWater(ctx, userID, dateStr)
		if err == nil && existing.GoalMl > 0 {
			goalMl = existing.GoalMl
		} else {
			goalMl = defaultWaterGoalMl
		}
	}

	var wl coach.WaterLog
	var logDate time.Time
	err := r.pool.QueryRow(
		ctx,
		`INSERT INTO water_logs (user_id, log_date, water_ml, goal_ml, updated_at)
		 VALUES ($1, $2::date, $3, $4, $5)
		 ON CONFLICT (user_id, log_date) DO UPDATE SET
		     water_ml = EXCLUDED.water_ml,
		     goal_ml = EXCLUDED.goal_ml,
		     updated_at = EXCLUDED.updated_at
		 RETURNING log_date, water_ml, goal_ml, updated_at`,
		userID,
		dateStr,
		waterMl,
		goalMl,
		now,
	).Scan(&logDate, &wl.WaterMl, &wl.GoalMl, &wl.UpdatedAt)
	if err != nil {
		return coach.WaterLog{}, err
	}
	wl.Date = logDate.Format("2006-01-02")
	return wl, nil
}

type CoachChatMessage struct {
	ID               uuid.UUID       `json:"id"`
	UserID           uuid.UUID       `json:"user_id"`
	Role             string          `json:"role"`
	Content          string          `json:"content"`
	SuggestedWorkout json.RawMessage `json:"suggested_workout,omitempty"`
	CreatedAt        time.Time       `json:"created_at"`
}

func normalizeChatRole(role string) string {
	if role == "assistant" || role == "model" {
		return "coach"
	}
	return role
}

func (r *MealRepository) GetChatMessages(ctx context.Context, userID uuid.UUID) ([]CoachChatMessage, error) {
	if r.pool == nil {
		r.mu.Lock()
		defer r.mu.Unlock()
		msgs := r.memMessages[userID]
		out := make([]CoachChatMessage, 0, len(msgs))
		for _, m := range msgs {
			m.Role = normalizeChatRole(m.Role)
			out = append(out, m)
		}
		return out, nil
	}
	query := `
		SELECT id, user_id, role, content, COALESCE(suggested_workout::text, ''), created_at
		FROM coach_messages
		WHERE user_id = $1
		ORDER BY created_at ASC
		LIMIT 100
	`
	rows, err := r.pool.Query(ctx, query, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	list := make([]CoachChatMessage, 0)
	for rows.Next() {
		var (
			m      CoachChatMessage
			swText string
		)
		if err := rows.Scan(&m.ID, &m.UserID, &m.Role, &m.Content, &swText, &m.CreatedAt); err != nil {
			return nil, err
		}
		m.Role = normalizeChatRole(m.Role)
		if swText != "" && swText != "{}" {
			m.SuggestedWorkout = json.RawMessage(swText)
		}
		list = append(list, m)
	}
	return list, nil
}

func (r *MealRepository) SaveChatMessage(ctx context.Context, msg CoachChatMessage) error {
	if msg.ID == uuid.Nil {
		msg.ID = uuid.New()
	}
	if msg.CreatedAt.IsZero() {
		msg.CreatedAt = time.Now().UTC()
	}
	msg.Role = normalizeChatRole(msg.Role)

	if r.pool == nil {
		r.mu.Lock()
		defer r.mu.Unlock()
		r.memMessages[msg.UserID] = append(r.memMessages[msg.UserID], msg)
		return nil
	}

	var swParam any
	if len(msg.SuggestedWorkout) > 0 {
		swParam = string(msg.SuggestedWorkout)
	}

	query := `
		INSERT INTO coach_messages (id, user_id, role, content, suggested_workout, created_at)
		VALUES ($1, $2, $3, $4, $5, $6)
	`
	_, err := r.pool.Exec(ctx, query, msg.ID, msg.UserID, msg.Role, msg.Content, swParam, msg.CreatedAt)
	return err
}

func (r *MealRepository) ClearChatMessages(ctx context.Context, userID uuid.UUID) error {
	if r.pool == nil {
		r.mu.Lock()
		defer r.mu.Unlock()
		delete(r.memMessages, userID)
		return nil
	}
	query := `DELETE FROM coach_messages WHERE user_id = $1`
	_, err := r.pool.Exec(ctx, query, userID)
	return err
}
