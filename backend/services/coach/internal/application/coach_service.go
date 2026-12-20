package application

import (
	"context"
	"encoding/json"
	"math"
	"time"

	"github.com/google/uuid"
	"github.com/neverpaidhealth/backend/services/coach/internal/adapters/ai"
	"github.com/neverpaidhealth/backend/services/coach/internal/adapters/data"
	"github.com/neverpaidhealth/backend/services/coach/internal/domain/coach"
)

type CoachService struct {
	telemetry *data.TelemetryCollector
	meals     *data.MealRepository
	ai        ai.AIProvider
}

func NewCoachService(telemetry *data.TelemetryCollector, meals *data.MealRepository, aiProvider ai.AIProvider) *CoachService {
	return &CoachService{
		telemetry: telemetry,
		meals:     meals,
		ai:        aiProvider,
	}
}

func (s *CoachService) GetInsights(ctx context.Context, userID uuid.UUID) (coach.CoachInsights, error) {
	var (
		workouts       []coach.WorkoutData
		records        []coach.PRData
		bodyLogs       []coach.BodyData
		routines       []coach.RoutineSummary
		activeProgram  *coach.ActiveSplitInfo
		nutritionTrend *coach.NutritionTrendSummary
		err            error
	)
	if s.telemetry != nil {
		workouts, records, bodyLogs, routines, activeProgram, nutritionTrend, err = s.telemetry.CollectFullUserData(ctx, userID)
		if err != nil {
			workouts = make([]coach.WorkoutData, 0)
		}
	}

	insights := coach.AnalyzeUserDataWithProgram(workouts, records, bodyLogs, routines, activeProgram, time.Now())
	insights.NutritionTrend = nutritionTrend

	// Attach today's logged nutrition if available
	if s.meals != nil {
		if todayMeals, err := s.meals.GetTodayMeals(ctx, userID); err == nil {
			var totCals int
			var totProtein, totCarbs, totFat float64
			var mealSummaries []coach.MealSummaryItem
			for _, m := range todayMeals {
				totCals += m.Calories
				totProtein += m.ProteinG
				totCarbs += m.CarbsG
				totFat += m.FatG
				mealSummaries = append(mealSummaries, coach.MealSummaryItem{
					Name:     m.Name,
					Calories: m.Calories,
					ProteinG: m.ProteinG,
					CarbsG:   m.CarbsG,
					FatG:     m.FatG,
					Time:     m.LoggedAt.Format("15:04"),
				})
			}
			insights.TodayCalories = totCals
			insights.TodayProteinG = math.Round(totProtein*10) / 10
			insights.TodayCarbsG = math.Round(totCarbs*10) / 10
			insights.TodayFatG = math.Round(totFat*10) / 10
			insights.TodayMeals = mealSummaries
		}
	}

	return insights, nil
}

func (s *CoachService) Chat(ctx context.Context, userID uuid.UUID, userName string, req coach.ChatRequest, lang string) (coach.ChatResponse, error) {
	// Load recent persisted chat history when req.History is empty, before saving the incoming turn.
	if len(req.History) == 0 && s.meals != nil {
		if dbMsgs, err := s.meals.GetChatMessages(ctx, userID); err == nil && len(dbMsgs) > 0 {
			if len(dbMsgs) > 8 {
				dbMsgs = dbMsgs[len(dbMsgs)-8:]
			}
			history := make([]coach.ChatMessage, 0, len(dbMsgs))
			for _, m := range dbMsgs {
				role := m.Role
				if role == "assistant" || role == "model" {
					role = "coach"
				}
				history = append(history, coach.ChatMessage{
					Role:    role,
					Content: m.Content,
					SentAt:  m.CreatedAt,
				})
			}
			req.History = history
		}
	}

	// 1. Save user's incoming message
	if s.meals != nil {
		_ = s.meals.SaveChatMessage(ctx, data.CoachChatMessage{
			ID:        uuid.New(),
			UserID:    userID,
			Role:      "user",
			Content:   req.Message,
			CreatedAt: time.Now().UTC(),
		})
	}

	insights, err := s.GetInsights(ctx, userID)
	if err != nil {
		insights = coach.AnalyzeUserData(nil, nil, nil, nil, time.Now())
	}

	if userName == "" {
		userName = "Athlete"
	}

	res, err := s.ai.GenerateChatResponse(ctx, req, insights, userName, lang)
	if err != nil {
		return res, err
	}

	// 2. Save coach's reply and suggested workout
	var swBytes json.RawMessage
	if res.SuggestedWorkout != nil {
		swBytes, _ = json.Marshal(res.SuggestedWorkout)
	}
	if s.meals != nil {
		_ = s.meals.SaveChatMessage(ctx, data.CoachChatMessage{
			ID:               uuid.New(),
			UserID:           userID,
			Role:             "coach",
			Content:          res.Reply,
			SuggestedWorkout: swBytes,
			CreatedAt:        time.Now().UTC(),
		})
	}

	return res, nil
}

func (s *CoachService) GetChatMessages(ctx context.Context, userID uuid.UUID) ([]data.CoachChatMessage, error) {
	if s.meals == nil {
		return []data.CoachChatMessage{}, nil
	}
	return s.meals.GetChatMessages(ctx, userID)
}

func (s *CoachService) ClearChatMessages(ctx context.Context, userID uuid.UUID) error {
	if s.meals == nil {
		return nil
	}
	return s.meals.ClearChatMessages(ctx, userID)
}

func (s *CoachService) AnalyzeMealPhoto(ctx context.Context, imageBase64, mimeType, notes string, lang string) (coach.MealAnalysisResult, error) {
	return s.ai.AnalyzeMealPhoto(ctx, imageBase64, mimeType, notes, lang)
}

func (s *CoachService) AnalyzeMealText(ctx context.Context, description string, lang string) (coach.MealAnalysisResult, error) {
	return s.ai.AnalyzeMealText(ctx, description, lang)
}

func (s *CoachService) SaveMeal(ctx context.Context, meal coach.MealLog) error {
	if meal.ID == uuid.Nil {
		meal.ID = uuid.New()
	}
	if meal.LoggedAt.IsZero() {
		meal.LoggedAt = time.Now().UTC()
	}
	if meal.CreatedAt.IsZero() {
		meal.CreatedAt = time.Now().UTC()
	}
	return s.meals.SaveMeal(ctx, meal)
}

func (s *CoachService) UpdateMeal(ctx context.Context, userID, mealID uuid.UUID, in data.MealUpdateInput) (coach.MealLog, error) {
	return s.meals.UpdateMeal(ctx, userID, mealID, in)
}

func (s *CoachService) GetWater(ctx context.Context, userID uuid.UUID, dateStr string) (coach.WaterLog, error) {
	return s.meals.GetWater(ctx, userID, dateStr)
}

func (s *CoachService) SaveWater(ctx context.Context, userID uuid.UUID, dateStr string, waterMl, goalMl int) (coach.WaterLog, error) {
	return s.meals.SaveWater(ctx, userID, dateStr, waterMl, goalMl)
}

func (s *CoachService) GetTodayNutrition(ctx context.Context, userID uuid.UUID) (coach.DailyNutritionSummary, error) {
	start, end, _ := coach.NutritionDayBounds("", "UTC", time.Now())
	return s.GetDailyNutrition(ctx, userID, start, end)
}

func (s *CoachService) GetDailyNutrition(ctx context.Context, userID uuid.UUID, start, end time.Time) (coach.DailyNutritionSummary, error) {
	meals, err := s.meals.GetMealsBetween(ctx, userID, start, end)
	if err != nil {
		return coach.DailyNutritionSummary{}, err
	}
	if meals == nil {
		meals = make([]coach.MealLog, 0)
	}

	var totCals int
	var totProtein, totCarbs, totFat float64
	for _, m := range meals {
		totCals += m.Calories
		totProtein += m.ProteinG
		totCarbs += m.CarbsG
		totFat += m.FatG
	}

	dateStr := start.Format("2006-01-02")
	waterLog, err := s.meals.GetWater(ctx, userID, dateStr)
	if err != nil {
		waterLog = coach.WaterLog{Date: dateStr, WaterMl: 0, GoalMl: 2500}
	}

	return coach.DailyNutritionSummary{
		Date:           dateStr,
		TotalCalories:  totCals,
		TotalProteinG:  math.Round(totProtein*10) / 10,
		TotalCarbsG:    math.Round(totCarbs*10) / 10,
		TotalFatG:      math.Round(totFat*10) / 10,
		TargetCalories: 2500,
		TargetProteinG: 170.0,
		TargetCarbsG:   280.0,
		TargetFatG:     70.0,
		WaterMl:        waterLog.WaterMl,
		WaterGoalMl:    waterLog.GoalMl,
		Meals:          meals,
	}, nil
}

func (s *CoachService) DeleteMeal(ctx context.Context, userID, mealID uuid.UUID) error {
	return s.meals.DeleteMeal(ctx, userID, mealID)
}
