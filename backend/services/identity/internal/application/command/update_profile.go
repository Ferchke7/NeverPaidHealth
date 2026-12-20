package command

import (
	"context"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/neverpaidhealth/backend/services/identity/internal/application"
	"github.com/neverpaidhealth/backend/services/identity/internal/domain/user"
)

type UpdateProfileInput struct {
	UserID         uuid.UUID
	DisplayName    *string
	AvatarURL      *string
	UnitPreference *string
	HeightCm       *float64
	Age            *int
	Gender         *string
	TargetWeightKg *float64
	CalorieTarget  *int
	ProteinTargetG *float64
	CarbsTargetG   *float64
	FatTargetG     *float64
	WaterGoalMl    *int
	BarWeightKg    *float64
}

type UpdateProfileHandler struct {
	userRepo application.UserRepo
	clock    application.Clock
}

func NewUpdateProfileHandler(userRepo application.UserRepo, clock application.Clock) *UpdateProfileHandler {
	return &UpdateProfileHandler{
		userRepo: userRepo,
		clock:    clock,
	}
}

func (h *UpdateProfileHandler) Handle(ctx context.Context, in UpdateProfileInput) (*user.User, error) {
	u, err := h.userRepo.GetByID(ctx, in.UserID)
	if err != nil {
		return nil, err
	}

	var unitPrefVO *user.UnitPreference
	if in.UnitPreference != nil && *in.UnitPreference != "" {
		parsed, err := user.NewUnitPreference(*in.UnitPreference)
		if err != nil {
			return nil, err
		}
		unitPrefVO = &parsed
	}

	if err := u.UpdateProfile(user.ProfileUpdate{
		DisplayName:    in.DisplayName,
		AvatarURL:      in.AvatarURL,
		UnitPreference: unitPrefVO,
		HeightCm:       in.HeightCm,
		Age:            in.Age,
		Gender:         in.Gender,
		TargetWeightKg: in.TargetWeightKg,
		CalorieTarget:  in.CalorieTarget,
		ProteinTargetG: in.ProteinTargetG,
		CarbsTargetG:   in.CarbsTargetG,
		FatTargetG:     in.FatTargetG,
		WaterGoalMl:    in.WaterGoalMl,
		BarWeightKg:    in.BarWeightKg,
	}, h.clock.Now()); err != nil {
		return nil, err
	}

	if err := h.userRepo.Save(ctx, u); err != nil {
		return nil, fmt.Errorf("failed to persist updated profile: %w", err)
	}

	return u, nil
}

type RefreshSessionHandler struct {
	userRepo    application.UserRepo
	tokenIssuer application.TokenIssuer
	verifyToken func(token string) (uuid.UUID, error)
}

func NewRefreshSessionHandler(
	userRepo application.UserRepo,
	tokenIssuer application.TokenIssuer,
	verifyToken func(token string) (uuid.UUID, error),
) *RefreshSessionHandler {
	return &RefreshSessionHandler{
		userRepo:    userRepo,
		tokenIssuer: tokenIssuer,
		verifyToken: verifyToken,
	}
}

func (h *RefreshSessionHandler) Handle(ctx context.Context, rawToken string) (*AuthResult, error) {
	userID, err := h.verifyToken(rawToken)
	if err != nil {
		return nil, err
	}

	u, err := h.userRepo.GetByID(ctx, userID)
	if err != nil {
		return nil, err
	}

	accessToken, err := h.tokenIssuer.IssueAccessToken(u.ID(), u.Email().String(), 7*24*time.Hour)
	if err != nil {
		return nil, fmt.Errorf("failed to issue refreshed access token: %w", err)
	}

	return &AuthResult{
		User:        u,
		AccessToken: accessToken,
		ExpiresIn:   604800,
	}, nil
}
