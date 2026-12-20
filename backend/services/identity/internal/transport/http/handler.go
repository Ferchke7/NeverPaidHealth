package http

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/neverpaidhealth/backend/pkg/httpx"
	"github.com/neverpaidhealth/backend/services/identity/internal/application/command"
	"github.com/neverpaidhealth/backend/services/identity/internal/application/query"
	"github.com/neverpaidhealth/backend/services/identity/internal/domain/user"
)

type Handler struct {
	authGoogleHandler    *command.AuthenticateGoogleHandler
	devLoginHandler      *command.DevLoginHandler
	refreshHandler       *command.RefreshSessionHandler
	updateUnitHandler    *command.UpdateUnitPreferenceHandler
	updateProfileHandler *command.UpdateProfileHandler
	getProfileHandler    *query.GetProfileHandler
}

func NewHandler(
	authGoogle *command.AuthenticateGoogleHandler,
	devLogin *command.DevLoginHandler,
	updateUnit *command.UpdateUnitPreferenceHandler,
	getProfile *query.GetProfileHandler,
) *Handler {
	return &Handler{
		authGoogleHandler: authGoogle,
		devLoginHandler:   devLogin,
		updateUnitHandler: updateUnit,
		getProfileHandler: getProfile,
	}
}

func (h *Handler) WithProfileAndRefresh(
	updateProfile *command.UpdateProfileHandler,
	refresh *command.RefreshSessionHandler,
) *Handler {
	h.updateProfileHandler = updateProfile
	h.refreshHandler = refresh
	return h
}

func (h *Handler) Routes() http.Handler {
	r := chi.NewRouter()

	r.Use(httpx.ExtractUserHeaderMiddleware)

	// Auth routes (supporting both with and without /auth prefix)
	r.Post("/google", h.handleGoogleAuth)
	r.Post("/auth/google", h.handleGoogleAuth)
	r.Post("/dev-login", h.handleDevLogin)
	r.Post("/auth/dev-login", h.handleDevLogin)
	r.Post("/refresh", h.handleRefresh)
	r.Post("/auth/refresh", h.handleRefresh)
	r.Post("/logout", h.handleLogout)
	r.Post("/auth/logout", h.handleLogout)

	// Profile & Me routes
	r.Get("/me", httpx.RequireAuth(h.handleGetMe))
	r.Put("/me", httpx.RequireAuth(h.handleUpdateProfile))
	r.Patch("/me", httpx.RequireAuth(h.handleUpdateProfile))
	r.Get("/profile/me", httpx.RequireAuth(h.handleGetMe))
	r.Put("/profile/me", httpx.RequireAuth(h.handleUpdateProfile))
	r.Patch("/profile/me", httpx.RequireAuth(h.handleUpdateProfile))
	r.Get("/profile/{id}", httpx.RequireAuth(h.handleGetPublicProfile))
	r.Get("/users/{id}", httpx.RequireAuth(h.handleGetPublicProfile))
	r.Put("/profile/unit-preference", httpx.RequireAuth(h.handleUpdateUnitPreference))
	r.Put("/profile/units", httpx.RequireAuth(h.handleUpdateUnitPreference))

	return r
}

type googleAuthReq struct {
	IDToken string `json:"id_token"`
}

type devLoginReq struct {
	Email       string `json:"email"`
	DisplayName string `json:"display_name"`
}

type refreshReq struct {
	RefreshToken string `json:"refresh_token"`
	AccessToken  string `json:"access_token"`
}

type updateUnitReq struct {
	UnitPreference string `json:"unit_preference"`
}

type updateProfileReq struct {
	DisplayName    *string  `json:"display_name,omitempty"`
	AvatarURL      *string  `json:"avatar_url,omitempty"`
	UnitPreference *string  `json:"unit_preference,omitempty"`
	HeightCm       *float64 `json:"height_cm,omitempty"`
	Age            *int     `json:"age,omitempty"`
	Gender         *string  `json:"gender,omitempty"`
	TargetWeightKg *float64 `json:"target_weight_kg,omitempty"`
	CalorieTarget  *int     `json:"calorie_target,omitempty"`
	ProteinTargetG *float64 `json:"protein_target_g,omitempty"`
	CarbsTargetG   *float64 `json:"carbs_target_g,omitempty"`
	FatTargetG     *float64 `json:"fat_target_g,omitempty"`
	WaterGoalMl    *int     `json:"water_goal_ml,omitempty"`
	BarWeightKg    *float64 `json:"bar_weight_kg,omitempty"`
}

type userResponse struct {
	ID             string   `json:"id"`
	Email          string   `json:"email"`
	DisplayName    string   `json:"display_name"`
	AvatarURL      string   `json:"avatar_url,omitempty"`
	UnitPreference string   `json:"unit_preference"`
	HeightCm       *float64 `json:"height_cm,omitempty"`
	Age            *int     `json:"age,omitempty"`
	Gender         *string  `json:"gender,omitempty"`
	TargetWeightKg *float64 `json:"target_weight_kg,omitempty"`
	CalorieTarget  *int     `json:"calorie_target,omitempty"`
	ProteinTargetG *float64 `json:"protein_target_g,omitempty"`
	CarbsTargetG   *float64 `json:"carbs_target_g,omitempty"`
	FatTargetG     *float64 `json:"fat_target_g,omitempty"`
	WaterGoalMl    *int     `json:"water_goal_ml,omitempty"`
	BarWeightKg    *float64 `json:"bar_weight_kg,omitempty"`
	CreatedAt      string   `json:"created_at"`
}

type authResponse struct {
	AccessToken string       `json:"access_token"`
	ExpiresIn   int          `json:"expires_in"`
	User        userResponse `json:"user"`
}

func setSessionCookie(w http.ResponseWriter, r *http.Request, token string, maxAge int) {
	isSecure := r.TLS != nil || r.Header.Get("X-Forwarded-Proto") == "https"
	http.SetCookie(w, &http.Cookie{
		Name:     "np_access_token",
		Value:    token,
		Path:     "/",
		MaxAge:   maxAge,
		HttpOnly: true,
		Secure:   isSecure,
		SameSite: http.SameSiteLaxMode,
	})
}

func (h *Handler) handleGoogleAuth(w http.ResponseWriter, r *http.Request) {
	req, ok := httpx.DecodeJSON[googleAuthReq](w, r)
	if !ok {
		return
	}

	res, err := h.authGoogleHandler.Handle(r.Context(), req.IDToken)
	if err != nil {
		httpx.WriteProblem(w, http.StatusUnauthorized, "Unauthorized", err.Error(), "ERR_AUTH_FAILED")
		return
	}

	setSessionCookie(w, r, res.AccessToken, res.ExpiresIn)
	httpx.WriteJSON(w, http.StatusOK, mapAuthResponse(res))
}

func (h *Handler) handleDevLogin(w http.ResponseWriter, r *http.Request) {
	if h.devLoginHandler == nil {
		httpx.WriteProblem(w, http.StatusForbidden, "Forbidden", "Dev login is disabled", "ERR_DEV_LOGIN_DISABLED")
		return
	}

	req, ok := httpx.DecodeJSON[devLoginReq](w, r)
	if !ok {
		return
	}
	if strings.TrimSpace(req.Email) == "" {
		req.Email = "dev@duda.uz"
	}

	res, err := h.devLoginHandler.Handle(r.Context(), req.Email, req.DisplayName)
	if err != nil {
		if errors.Is(err, command.ErrDevLoginDisabled) {
			httpx.WriteProblem(w, http.StatusForbidden, "Forbidden", err.Error(), "ERR_DEV_LOGIN_DISABLED")
			return
		}
		if errors.Is(err, user.ErrInvalidEmail) || errors.Is(err, user.ErrEmptyDisplayName) {
			httpx.WriteProblem(w, http.StatusBadRequest, "Bad Request", err.Error(), "ERR_INVALID_DEV_LOGIN")
			return
		}
		httpx.WriteProblem(w, http.StatusInternalServerError, "Internal Server Error", err.Error(), "ERR_DEV_LOGIN_FAILED")
		return
	}

	setSessionCookie(w, r, res.AccessToken, res.ExpiresIn)
	httpx.WriteJSON(w, http.StatusOK, mapAuthResponse(res))
}

func (h *Handler) handleRefresh(w http.ResponseWriter, r *http.Request) {
	if h.refreshHandler == nil {
		httpx.WriteProblem(w, http.StatusUnauthorized, "Unauthorized", "Token refresh unavailable", "ERR_REFRESH_UNAVAILABLE")
		return
	}

	tokenStr := ""
	if cookie, err := r.Cookie("np_access_token"); err == nil && cookie.Value != "" {
		tokenStr = cookie.Value
	}
	if tokenStr == "" {
		if authHeader := r.Header.Get("Authorization"); authHeader != "" {
			parts := strings.SplitN(authHeader, " ", 2)
			if len(parts) == 2 && strings.EqualFold(parts[0], "Bearer") {
				tokenStr = strings.TrimSpace(parts[1])
			}
		}
	}
	if tokenStr == "" && r.Body != nil {
		var body refreshReq
		if err := json.NewDecoder(io.LimitReader(r.Body, 16*1024)).Decode(&body); err == nil {
			if body.RefreshToken != "" {
				tokenStr = strings.TrimSpace(body.RefreshToken)
			} else if body.AccessToken != "" {
				tokenStr = strings.TrimSpace(body.AccessToken)
			}
		}
	}

	if tokenStr == "" {
		httpx.WriteProblem(w, http.StatusUnauthorized, "Unauthorized", "Missing session cookie or token", "ERR_MISSING_AUTH")
		return
	}

	res, err := h.refreshHandler.Handle(r.Context(), tokenStr)
	if err != nil {
		httpx.WriteProblem(w, http.StatusUnauthorized, "Unauthorized", "Invalid or expired session", "ERR_INVALID_TOKEN")
		return
	}

	setSessionCookie(w, r, res.AccessToken, res.ExpiresIn)
	httpx.WriteJSON(w, http.StatusOK, mapAuthResponse(res))
}

func (h *Handler) handleLogout(w http.ResponseWriter, r *http.Request) {
	setSessionCookie(w, r, "", -1)
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write([]byte(`{"status":"logged_out"}`))
}

func (h *Handler) handleGetMe(w http.ResponseWriter, r *http.Request, userID uuid.UUID) {
	u, err := h.getProfileHandler.Handle(r.Context(), userID)
	if err != nil {
		httpx.WriteProblem(w, http.StatusNotFound, "Not Found", "User profile not found", "ERR_USER_NOT_FOUND")
		return
	}

	httpx.WriteJSON(w, http.StatusOK, mapUserResponse(u))
}

func (h *Handler) handleUpdateProfile(w http.ResponseWriter, r *http.Request, userID uuid.UUID) {
	if h.updateProfileHandler == nil {
		httpx.WriteProblem(w, http.StatusInternalServerError, "Internal Server Error", "Profile handler unavailable", "ERR_INTERNAL")
		return
	}

	req, ok := httpx.DecodeJSON[updateProfileReq](w, r)
	if !ok {
		return
	}

	u, err := h.updateProfileHandler.Handle(r.Context(), command.UpdateProfileInput{
		UserID:         userID,
		DisplayName:    req.DisplayName,
		AvatarURL:      req.AvatarURL,
		UnitPreference: req.UnitPreference,
		HeightCm:       req.HeightCm,
		Age:            req.Age,
		Gender:         req.Gender,
		TargetWeightKg: req.TargetWeightKg,
		CalorieTarget:  req.CalorieTarget,
		ProteinTargetG: req.ProteinTargetG,
		CarbsTargetG:   req.CarbsTargetG,
		FatTargetG:     req.FatTargetG,
		WaterGoalMl:    req.WaterGoalMl,
		BarWeightKg:    req.BarWeightKg,
	})
	if err != nil {
		if errors.Is(err, user.ErrUserNotFound) {
			httpx.WriteProblem(w, http.StatusNotFound, "Not Found", err.Error(), "ERR_USER_NOT_FOUND")
			return
		}
		httpx.WriteProblem(w, http.StatusBadRequest, "Bad Request", err.Error(), "ERR_INVALID_PROFILE")
		return
	}

	httpx.WriteJSON(w, http.StatusOK, mapUserResponse(u))
}

type publicUserResponse struct {
	ID          string `json:"id"`
	DisplayName string `json:"display_name"`
	AvatarURL   string `json:"avatar_url"`
	CreatedAt   string `json:"created_at"`
}

func (h *Handler) handleGetPublicProfile(w http.ResponseWriter, r *http.Request, _ uuid.UUID) {
	idStr := chi.URLParam(r, "id")
	targetID, err := uuid.Parse(idStr)
	if err != nil {
		httpx.WriteProblem(w, http.StatusBadRequest, "Invalid ID", "Target user ID must be a valid UUID", "ERR_INVALID_ID")
		return
	}

	u, err := h.getProfileHandler.Handle(r.Context(), targetID)
	if err != nil {
		httpx.WriteProblem(w, http.StatusNotFound, "Not Found", "User profile not found", "ERR_USER_NOT_FOUND")
		return
	}

	httpx.WriteJSON(w, http.StatusOK, publicUserResponse{
		ID:          u.ID().String(),
		DisplayName: u.DisplayName(),
		AvatarURL:   u.AvatarURL(),
		CreatedAt:   u.CreatedAt().Format("2006-01-02T15:04:05Z07:00"),
	})
}

func (h *Handler) handleUpdateUnitPreference(w http.ResponseWriter, r *http.Request, userID uuid.UUID) {
	req, ok := httpx.DecodeJSON[updateUnitReq](w, r)
	if !ok {
		return
	}

	u, err := h.updateUnitHandler.Handle(r.Context(), userID, req.UnitPreference)
	if err != nil {
		httpx.WriteProblem(w, http.StatusBadRequest, "Bad Request", err.Error(), "ERR_INVALID_UNIT_PREFERENCE")
		return
	}

	httpx.WriteJSON(w, http.StatusOK, mapUserResponse(u))
}

func mapUserResponse(u *user.User) userResponse {
	p := u.Profile()
	return userResponse{
		ID:             u.ID().String(),
		Email:          u.Email().String(),
		DisplayName:    u.DisplayName(),
		AvatarURL:      u.AvatarURL(),
		UnitPreference: u.UnitPreference().String(),
		HeightCm:       p.HeightCm,
		Age:            p.Age,
		Gender:         p.Gender,
		TargetWeightKg: p.TargetWeightKg,
		CalorieTarget:  p.CalorieTarget,
		ProteinTargetG: p.ProteinTargetG,
		CarbsTargetG:   p.CarbsTargetG,
		FatTargetG:     p.FatTargetG,
		WaterGoalMl:    p.WaterGoalMl,
		BarWeightKg:    p.BarWeightKg,
		CreatedAt:      u.CreatedAt().Format("2006-01-02T15:04:05Z07:00"),
	}
}

func mapAuthResponse(res *command.AuthResult) authResponse {
	return authResponse{
		AccessToken: res.AccessToken,
		ExpiresIn:   res.ExpiresIn,
		User:        mapUserResponse(res.User),
	}
}
