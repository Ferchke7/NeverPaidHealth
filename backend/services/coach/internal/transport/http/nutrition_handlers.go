package http

import (
	"errors"
	"math"
	"net/http"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/neverpaidhealth/backend/pkg/httpx"
	"github.com/neverpaidhealth/backend/services/coach/internal/adapters/data"
	"github.com/neverpaidhealth/backend/services/coach/internal/domain/coach"
)

type analyzePhotoReq struct {
	ImageBase64 string `json:"image_base64"`
	MimeType    string `json:"mime_type,omitempty"`
	Notes       string `json:"notes,omitempty"`
	Language    string `json:"language,omitempty"`
}

type estimateTextReq struct {
	Description string `json:"description"`
	Language    string `json:"language,omitempty"`
}

type saveMealReq struct {
	LoggedAt *time.Time       `json:"logged_at,omitempty"`
	ID       *uuid.UUID       `json:"id,omitempty"`
	MealType string           `json:"meal_type"`
	Name     string           `json:"name"`
	Calories float64          `json:"calories"`
	ProteinG float64          `json:"protein_g"`
	CarbsG   float64          `json:"carbs_g"`
	FatG     float64          `json:"fat_g"`
	PhotoURL *string          `json:"photo_url,omitempty"`
	Items    []coach.MealItem `json:"items,omitempty"`
}

type saveWaterReq struct {
	Date        string  `json:"date,omitempty"`
	WaterMl     float64 `json:"water_ml"`
	GoalMl      float64 `json:"goal_ml,omitempty"`
	WaterGoalMl float64 `json:"water_goal_ml,omitempty"`
}

func (h *Handler) handleAnalyzePhoto(w http.ResponseWriter, r *http.Request, userID uuid.UUID) {
	req, ok := httpx.DecodeJSON[analyzePhotoReq](w, r)
	if !ok {
		return
	}

	if req.ImageBase64 == "" {
		httpx.WriteProblem(w, http.StatusBadRequest, "Bad Request", "image_base64 is required", "ERR_EMPTY_IMAGE")
		return
	}

	lang := req.Language
	if lang == "" {
		lang = extractLanguage(r)
	}

	analysis, err := h.coachService.AnalyzeMealPhoto(r.Context(), req.ImageBase64, req.MimeType, req.Notes, lang)
	if err != nil {
		httpx.WriteProblem(w, http.StatusInternalServerError, "Vision Analysis Failed", err.Error(), "ERR_VISION_FAILED")
		return
	}

	httpx.WriteJSON(w, http.StatusOK, analysis)
}

func (h *Handler) handleEstimateText(w http.ResponseWriter, r *http.Request, userID uuid.UUID) {
	req, ok := httpx.DecodeJSON[estimateTextReq](w, r)
	if !ok {
		return
	}

	if strings.TrimSpace(req.Description) == "" {
		httpx.WriteProblem(w, http.StatusBadRequest, "Bad Request", "description is required", "ERR_EMPTY_DESCRIPTION")
		return
	}

	lang := req.Language
	if lang == "" {
		lang = extractLanguage(r)
	}

	analysis, err := h.coachService.AnalyzeMealText(r.Context(), req.Description, lang)
	if err != nil {
		httpx.WriteProblem(w, http.StatusInternalServerError, "Nutrition Estimation Failed", err.Error(), "ERR_ESTIMATE_FAILED")
		return
	}

	httpx.WriteJSON(w, http.StatusOK, analysis)
}

func (h *Handler) handleGetTodayNutrition(w http.ResponseWriter, r *http.Request, userID uuid.UUID) {
	start, end, err := coach.NutritionDayBounds(r.URL.Query().Get("date"), r.URL.Query().Get("timezone"), time.Now())
	if err != nil {
		httpx.WriteProblem(w, http.StatusBadRequest, "Invalid date", err.Error(), "ERR_INVALID_DATE")
		return
	}
	summary, err := h.coachService.GetDailyNutrition(r.Context(), userID, start, end)
	if err != nil {
		httpx.WriteProblem(w, http.StatusInternalServerError, "Internal Server Error", err.Error(), "ERR_INTERNAL")
		return
	}

	httpx.WriteJSON(w, http.StatusOK, summary)
}

func (h *Handler) handleSaveMeal(w http.ResponseWriter, r *http.Request, userID uuid.UUID) {
	req, ok := httpx.DecodeJSON[saveMealReq](w, r)
	if !ok {
		return
	}

	if req.Name == "" {
		req.Name = "Meal"
	}
	if req.MealType == "" {
		req.MealType = "lunch"
	}

	mealID := uuid.New()
	if req.ID != nil && *req.ID != uuid.Nil {
		mealID = *req.ID
	}

	cals := int(math.Round(req.Calories))
	if cals < 0 || req.ProteinG < 0 || req.CarbsG < 0 || req.FatG < 0 {
		httpx.WriteProblem(w, http.StatusBadRequest, "Invalid meal", "Nutrition values cannot be negative", "ERR_INVALID_MEAL")
		return
	}
	loggedAt := time.Now().UTC()
	if req.LoggedAt != nil && !req.LoggedAt.IsZero() {
		loggedAt = *req.LoggedAt
	}
	var photoURL string
	if req.PhotoURL != nil {
		photoURL = *req.PhotoURL
	}
	meal := coach.MealLog{
		LoggedAt:  loggedAt,
		CreatedAt: time.Now().UTC(),
		ID:        mealID,
		UserID:    userID,
		MealType:  req.MealType,
		Name:      req.Name,
		Calories:  cals,
		ProteinG:  math.Round(req.ProteinG*10) / 10,
		CarbsG:    math.Round(req.CarbsG*10) / 10,
		FatG:      math.Round(req.FatG*10) / 10,
		PhotoURL:  photoURL,
		Items:     req.Items,
	}

	if err := h.coachService.SaveMeal(r.Context(), meal); err != nil {
		httpx.WriteProblem(w, http.StatusInternalServerError, "Internal Server Error", err.Error(), "ERR_SAVE_FAILED")
		return
	}

	httpx.WriteJSON(w, http.StatusCreated, meal)
}

func (h *Handler) handleUpdateMeal(w http.ResponseWriter, r *http.Request, userID uuid.UUID) {
	mealID, ok := httpx.PathUUID(w, r, "id")
	if !ok {
		return
	}
	req, ok := httpx.DecodeJSON[saveMealReq](w, r)
	if !ok {
		return
	}

	cals := int(math.Round(req.Calories))
	if cals < 0 || req.ProteinG < 0 || req.CarbsG < 0 || req.FatG < 0 {
		httpx.WriteProblem(w, http.StatusBadRequest, "Invalid meal", "Nutrition values cannot be negative", "ERR_INVALID_MEAL")
		return
	}

	var loggedAt time.Time
	updateLoggedAt := false
	if req.LoggedAt != nil && !req.LoggedAt.IsZero() {
		loggedAt = *req.LoggedAt
		updateLoggedAt = true
	}

	updated, err := h.coachService.UpdateMeal(r.Context(), userID, mealID, data.MealUpdateInput{
		MealType:       strings.TrimSpace(req.MealType),
		Name:           strings.TrimSpace(req.Name),
		Calories:       cals,
		ProteinG:       math.Round(req.ProteinG*10) / 10,
		CarbsG:         math.Round(req.CarbsG*10) / 10,
		FatG:           math.Round(req.FatG*10) / 10,
		PhotoURL:       req.PhotoURL,
		Items:          req.Items,
		HasItems:       req.Items != nil,
		LoggedAt:       loggedAt,
		UpdateLoggedAt: updateLoggedAt,
	})
	if err != nil {
		if errors.Is(err, coach.ErrMealNotFound) {
			httpx.WriteProblem(w, http.StatusNotFound, "Meal Not Found", err.Error(), "ERR_MEAL_NOT_FOUND")
			return
		}
		httpx.WriteProblem(w, http.StatusInternalServerError, "Internal Server Error", err.Error(), "ERR_UPDATE_FAILED")
		return
	}

	httpx.WriteJSON(w, http.StatusOK, updated)
}

func (h *Handler) handleDeleteMeal(w http.ResponseWriter, r *http.Request, userID uuid.UUID) {
	mealID, ok := httpx.PathUUID(w, r, "id")
	if !ok {
		return
	}

	if err := h.coachService.DeleteMeal(r.Context(), userID, mealID); err != nil {
		httpx.WriteProblem(w, http.StatusInternalServerError, "Internal Server Error", err.Error(), "ERR_DELETE_FAILED")
		return
	}

	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) handleGetWater(w http.ResponseWriter, r *http.Request, userID uuid.UUID) {
	start, _, err := coach.NutritionDayBounds(r.URL.Query().Get("date"), r.URL.Query().Get("timezone"), time.Now())
	if err != nil {
		httpx.WriteProblem(w, http.StatusBadRequest, "Invalid date", err.Error(), "ERR_INVALID_DATE")
		return
	}
	res, err := h.coachService.GetWater(r.Context(), userID, start.Format("2006-01-02"))
	if err != nil {
		httpx.WriteProblem(w, http.StatusInternalServerError, "Internal Server Error", err.Error(), "ERR_WATER_FAILED")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, res)
}

func (h *Handler) handleSaveWater(w http.ResponseWriter, r *http.Request, userID uuid.UUID) {
	req, ok := httpx.DecodeJSON[saveWaterReq](w, r)
	if !ok {
		return
	}
	start, _, err := coach.NutritionDayBounds(req.Date, r.URL.Query().Get("timezone"), time.Now())
	if err != nil {
		httpx.WriteProblem(w, http.StatusBadRequest, "Invalid date", err.Error(), "ERR_INVALID_DATE")
		return
	}
	waterMl := int(math.Round(req.WaterMl))
	goalMl := int(math.Round(req.GoalMl))
	if goalMl <= 0 && req.WaterGoalMl > 0 {
		goalMl = int(math.Round(req.WaterGoalMl))
	}
	if waterMl < 0 || goalMl < 0 {
		httpx.WriteProblem(w, http.StatusBadRequest, "Invalid water values", "Water intake cannot be negative", "ERR_INVALID_WATER")
		return
	}
	res, err := h.coachService.SaveWater(r.Context(), userID, start.Format("2006-01-02"), waterMl, goalMl)
	if err != nil {
		httpx.WriteProblem(w, http.StatusInternalServerError, "Internal Server Error", err.Error(), "ERR_WATER_SAVE_FAILED")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, res)
}
