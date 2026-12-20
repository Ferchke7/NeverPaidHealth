package coach

import (
	"encoding/json"
	"errors"
	"math"
	"time"

	"github.com/google/uuid"
)

var ErrMealNotFound = errors.New("meal not found")

type MealItem struct {
	Name     string  `json:"name"`
	Portion  string  `json:"portion"`
	Calories int     `json:"calories"`
	ProteinG float64 `json:"protein_g"`
	CarbsG   float64 `json:"carbs_g"`
	FatG     float64 `json:"fat_g"`
}

func (m *MealItem) UnmarshalJSON(data []byte) error {
	var raw struct {
		Name     string  `json:"name"`
		Portion  string  `json:"portion"`
		Calories float64 `json:"calories"`
		ProteinG float64 `json:"protein_g"`
		CarbsG   float64 `json:"carbs_g"`
		FatG     float64 `json:"fat_g"`
	}
	if err := json.Unmarshal(data, &raw); err != nil {
		return err
	}
	m.Name = raw.Name
	m.Portion = raw.Portion
	m.Calories = int(math.Round(raw.Calories))
	m.ProteinG = raw.ProteinG
	m.CarbsG = raw.CarbsG
	m.FatG = raw.FatG
	return nil
}

type MealAnalysisResult struct {
	MealName          string     `json:"meal_name"`
	VisualDescription string     `json:"visual_description,omitempty"`
	Items             []MealItem `json:"items"`
	TotalCalories     int        `json:"total_calories"`
	TotalProteinG     float64    `json:"total_protein_g"`
	TotalCarbsG       float64    `json:"total_carbs_g"`
	TotalFatG         float64    `json:"total_fat_g"`
	Confidence        string     `json:"confidence"`
	HealthScore       int        `json:"health_score"`
	Advice            string     `json:"advice"`
}

func (r *MealAnalysisResult) UnmarshalJSON(data []byte) error {
	var raw struct {
		MealName          string     `json:"meal_name"`
		VisualDescription string     `json:"visual_description,omitempty"`
		Items             []MealItem `json:"items"`
		TotalCalories     float64    `json:"total_calories"`
		TotalProteinG     float64    `json:"total_protein_g"`
		TotalCarbsG       float64    `json:"total_carbs_g"`
		TotalFatG         float64    `json:"total_fat_g"`
		Confidence        string     `json:"confidence"`
		HealthScore       float64    `json:"health_score"`
		Advice            string     `json:"advice"`
	}
	if err := json.Unmarshal(data, &raw); err != nil {
		return err
	}
	r.MealName = raw.MealName
	r.VisualDescription = raw.VisualDescription
	r.Items = raw.Items
	r.TotalCalories = int(math.Round(raw.TotalCalories))
	r.TotalProteinG = raw.TotalProteinG
	r.TotalCarbsG = raw.TotalCarbsG
	r.TotalFatG = raw.TotalFatG
	r.Confidence = raw.Confidence
	r.HealthScore = int(math.Round(raw.HealthScore))
	r.Advice = raw.Advice
	return nil
}

type MealLog struct {
	ID        uuid.UUID  `json:"id"`
	UserID    uuid.UUID  `json:"user_id"`
	MealType  string     `json:"meal_type"` // "breakfast", "lunch", "dinner", "snack"
	Name      string     `json:"name"`
	Calories  int        `json:"calories"`
	ProteinG  float64    `json:"protein_g"`
	CarbsG    float64    `json:"carbs_g"`
	FatG      float64    `json:"fat_g"`
	PhotoURL  string     `json:"photo_url,omitempty"`
	Items     []MealItem `json:"items,omitempty"`
	LoggedAt  time.Time  `json:"logged_at"`
	CreatedAt time.Time  `json:"created_at"`
}

func (m *MealLog) UnmarshalJSON(data []byte) error {
	var raw struct {
		ID        uuid.UUID  `json:"id"`
		UserID    uuid.UUID  `json:"user_id"`
		MealType  string     `json:"meal_type"`
		Name      string     `json:"name"`
		Calories  float64    `json:"calories"`
		ProteinG  float64    `json:"protein_g"`
		CarbsG    float64    `json:"carbs_g"`
		FatG      float64    `json:"fat_g"`
		PhotoURL  string     `json:"photo_url,omitempty"`
		Items     []MealItem `json:"items,omitempty"`
		LoggedAt  time.Time  `json:"logged_at"`
		CreatedAt time.Time  `json:"created_at"`
	}
	if err := json.Unmarshal(data, &raw); err != nil {
		return err
	}
	m.ID = raw.ID
	m.UserID = raw.UserID
	m.MealType = raw.MealType
	m.Name = raw.Name
	m.Calories = int(math.Round(raw.Calories))
	m.ProteinG = raw.ProteinG
	m.CarbsG = raw.CarbsG
	m.FatG = raw.FatG
	m.PhotoURL = raw.PhotoURL
	m.Items = raw.Items
	m.LoggedAt = raw.LoggedAt
	m.CreatedAt = raw.CreatedAt
	return nil
}

type WaterLog struct {
	Date      string    `json:"date"`
	WaterMl   int       `json:"water_ml"`
	GoalMl    int       `json:"goal_ml"`
	UpdatedAt time.Time `json:"updated_at"`
}

type DailyNutritionSummary struct {
	Date           string    `json:"date"`
	TotalCalories  int       `json:"total_calories"`
	TotalProteinG  float64   `json:"total_protein_g"`
	TotalCarbsG    float64   `json:"total_carbs_g"`
	TotalFatG      float64   `json:"total_fat_g"`
	TargetCalories int       `json:"target_calories"`
	TargetProteinG float64   `json:"target_protein_g"`
	TargetCarbsG   float64   `json:"target_carbs_g"`
	TargetFatG     float64   `json:"target_fat_g"`
	WaterMl        int       `json:"water_ml"`
	WaterGoalMl    int       `json:"water_goal_ml"`
	Meals          []MealLog `json:"meals"`
}
