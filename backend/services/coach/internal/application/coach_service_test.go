package application_test

import (
	"context"
	"encoding/json"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/neverpaidhealth/backend/services/coach/internal/adapters/ai"
	"github.com/neverpaidhealth/backend/services/coach/internal/adapters/data"
	"github.com/neverpaidhealth/backend/services/coach/internal/application"
	"github.com/neverpaidhealth/backend/services/coach/internal/domain/coach"
)

type spyAIProvider struct {
	lastReq coach.ChatRequest
}

func (s *spyAIProvider) GenerateChatResponse(_ context.Context, req coach.ChatRequest, _ coach.CoachInsights, _ string, _ string) (coach.ChatResponse, error) {
	s.lastReq = req
	return coach.ChatResponse{Reply: "Stay consistent with progressive overload."}, nil
}

func (s *spyAIProvider) AnalyzeMealPhoto(ctx context.Context, imageBase64, mimeType, notes, lang string) (coach.MealAnalysisResult, error) {
	return ai.NewRuleEngineProvider().AnalyzeMealPhoto(ctx, imageBase64, mimeType, notes, lang)
}

func (s *spyAIProvider) AnalyzeMealText(ctx context.Context, description, lang string) (coach.MealAnalysisResult, error) {
	return ai.NewRuleEngineProvider().AnalyzeMealText(ctx, description, lang)
}

func TestNutritionAndCoach_FloatCalories_AtomicMealUpdate_Water_AndChatHistory(t *testing.T) {
	ctx := context.Background()
	userID := uuid.New()

	// 1. Float/decimal calories unmarshal cleanly with rounding
	var parsed coach.MealAnalysisResult
	rawJSON := `{"meal_name":"Plov","items":[{"name":"Plov","portion":"300g","calories":637.6,"protein_g":26.25,"carbs_g":71.25,"fat_g":27.19}],"total_calories":637.6,"total_protein_g":26.25,"total_carbs_g":71.25,"total_fat_g":27.19,"confidence":"high","health_score":8.6,"advice":"Great post-workout carbs"}`
	if err := json.Unmarshal([]byte(rawJSON), &parsed); err != nil {
		t.Fatalf("expected float calories JSON to unmarshal cleanly, got: %v", err)
	}
	if parsed.TotalCalories != 638 || parsed.Items[0].Calories != 638 || parsed.HealthScore != 9 {
		t.Errorf("expected rounded calories=638 and health_score=9, got %+v", parsed)
	}

	mealRepo := data.NewMealRepository(nil)
	spy := &spyAIProvider{}
	svc := application.NewCoachService(nil, mealRepo, spy)

	// 2. Save meal, update meal preserving logged_at, save water, and verify daily nutrition rounding + hydration
	origLoggedAt := time.Date(2026, 10, 10, 8, 30, 0, 0, time.UTC)
	mealID := uuid.New()
	err := svc.SaveMeal(ctx, coach.MealLog{
		ID:       mealID,
		UserID:   userID,
		MealType: "breakfast",
		Name:     "Oats & Whey",
		Calories: 420,
		ProteinG: 32.14,
		CarbsG:   55.14,
		FatG:     8.14,
		LoggedAt: origLoggedAt,
	})
	if err != nil {
		t.Fatalf("SaveMeal failed: %v", err)
	}

	updatedMeal, err := svc.UpdateMeal(ctx, userID, mealID, data.MealUpdateInput{
		Name:           "Oats, Berries & Whey",
		Calories:       480,
		ProteinG:       34.33,
		CarbsG:         66.66,
		FatG:           8.91,
		UpdateLoggedAt: false,
	})
	if err != nil {
		t.Fatalf("UpdateMeal failed: %v", err)
	}
	if !updatedMeal.LoggedAt.Equal(origLoggedAt) {
		t.Errorf("expected UpdateMeal to preserve logged_at %v, got %v", origLoggedAt, updatedMeal.LoggedAt)
	}

	if _, err := svc.SaveWater(ctx, userID, "2026-10-10", 1750, 3000); err != nil {
		t.Fatalf("SaveWater failed: %v", err)
	}

	start, end, _ := coach.NutritionDayBounds("2026-10-10", "UTC", origLoggedAt)
	daily, err := svc.GetDailyNutrition(ctx, userID, start, end)
	if err != nil {
		t.Fatalf("GetDailyNutrition failed: %v", err)
	}
	if daily.TotalCalories != 480 || daily.TotalProteinG != 34.3 || daily.TotalCarbsG != 66.7 || daily.TotalFatG != 8.9 {
		t.Errorf("expected 1-decimal rounded macros (480, 34.3, 66.7, 8.9), got %+v", daily)
	}
	if daily.WaterMl != 1750 || daily.WaterGoalMl != 3000 {
		t.Errorf("expected water 1750/3000 ml in daily nutrition, got %d/%d", daily.WaterMl, daily.WaterGoalMl)
	}

	// 3. Chat persists unified "coach" role and auto-loads DB history when req.History is empty
	if _, err := svc.Chat(ctx, userID, "Athlete", coach.ChatRequest{Message: "First question"}, "en"); err != nil {
		t.Fatalf("first Chat failed: %v", err)
	}
	if _, err := svc.Chat(ctx, userID, "Athlete", coach.ChatRequest{Message: "Follow-up question"}, "en"); err != nil {
		t.Fatalf("second Chat failed: %v", err)
	}
	if len(spy.lastReq.History) != 2 {
		t.Fatalf("expected 2 prior DB chat messages loaded into empty req.History, got %d", len(spy.lastReq.History))
	}
	if spy.lastReq.History[1].Role != "coach" {
		t.Errorf("expected persisted reply role 'coach', got %q", spy.lastReq.History[1].Role)
	}
}
