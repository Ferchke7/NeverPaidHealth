package application_test

import (
	"context"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/neverpaidhealth/backend/pkg/jwtauth"
	"github.com/neverpaidhealth/backend/services/identity/internal/adapters/memory"
	"github.com/neverpaidhealth/backend/services/identity/internal/application"
	"github.com/neverpaidhealth/backend/services/identity/internal/application/command"
	"github.com/neverpaidhealth/backend/services/identity/internal/domain/user"
)

type FixedClock struct {
	t time.Time
}

func (f FixedClock) Now() time.Time { return f.t }

func TestAuthenticateGoogle_FirstLoginRegisters_SubsequentLoginReturnsExisting(t *testing.T) {
	ctx := context.Background()
	clock := FixedClock{t: time.Date(2026, 10, 6, 0, 0, 0, 0, time.UTC)}

	fakeRepo := memory.NewFakeUserRepo()
	fakeVerifier := memory.NewFakeGoogleVerifier()
	fakeVerifier.Claims["valid-google-token"] = &application.GoogleClaims{
		Sub:         "google-sub-999",
		Email:       "athlete@neverpaid.dev",
		DisplayName: "New Athlete",
		AvatarURL:   "https://img.dev/pic.jpg",
	}

	priv, pub, _ := jwtauth.GenerateDevKeypair()
	tokenSvc := jwtauth.NewTokenService(priv, pub)

	handler := command.NewAuthenticateGoogleHandler(fakeVerifier, fakeRepo, tokenSvc, clock)

	// Act 1: First login (registers new user)
	res1, err := handler.Handle(ctx, "valid-google-token")
	if err != nil {
		t.Fatalf("first login failed: %v", err)
	}

	if res1.User.DisplayName() != "New Athlete" {
		t.Errorf("expected display name 'New Athlete', got %s", res1.User.DisplayName())
	}
	if res1.User.UnitPreference() != user.UnitKg {
		t.Errorf("expected default unit preference kg, got %s", res1.User.UnitPreference())
	}

	// Act 2: Second login with same sub (should return existing user without changing ID)
	res2, err := handler.Handle(ctx, "valid-google-token")
	if err != nil {
		t.Fatalf("second login failed: %v", err)
	}

	if res2.User.ID() != res1.User.ID() {
		t.Errorf("expected same user ID %v, got %v", res1.User.ID(), res2.User.ID())
	}
}

func TestDevLogin_DisabledInProduction_ReturnsError(t *testing.T) {
	ctx := context.Background()
	fakeRepo := memory.NewFakeUserRepo()
	priv, pub, _ := jwtauth.GenerateDevKeypair()
	tokenSvc := jwtauth.NewTokenService(priv, pub)

	handler := command.NewDevLoginHandler(fakeRepo, tokenSvc, FixedClock{t: time.Now()}, false) // devMode = false

	_, err := handler.Handle(ctx, "dev@test.com", "Dev User")
	if err == nil {
		t.Errorf("expected error when dev login is disabled, got nil")
	}
}

func TestUpdateUnitPreference_UpdatesUserSuccessfully(t *testing.T) {
	ctx := context.Background()
	now := time.Now().UTC()
	fakeRepo := memory.NewFakeUserRepo()

	email, _ := user.NewEmail("athlete@neverpaid.dev")
	u, _ := user.NewUser("sub-1", email, "Athlete", "", now)
	_ = fakeRepo.Save(ctx, u)

	handler := command.NewUpdateUnitPreferenceHandler(fakeRepo, FixedClock{t: now.Add(time.Minute)})
	updatedUser, err := handler.Handle(ctx, u.ID(), "lb")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	if updatedUser.UnitPreference() != user.UnitLb {
		t.Errorf("expected unit preference lb, got %s", updatedUser.UnitPreference())
	}
}

func TestUpdateProfileAndRefreshSession_PersistsOptionalAthleteFields(t *testing.T) {
	ctx := context.Background()
	now := time.Date(2026, 10, 10, 12, 0, 0, 0, time.UTC)
	fakeRepo := memory.NewFakeUserRepo()

	priv, pub, _ := jwtauth.GenerateDevKeypair()
	tokenSvc := jwtauth.NewTokenService(priv, pub)

	devLogin := command.NewDevLoginHandler(fakeRepo, tokenSvc, FixedClock{t: now}, true)
	authRes, err := devLogin.Handle(ctx, "athlete@duda.uz", "Duda Lifter")
	if err != nil {
		t.Fatalf("dev login failed: %v", err)
	}

	updateProfile := command.NewUpdateProfileHandler(fakeRepo, FixedClock{t: now.Add(time.Minute)})
	height := 182.5
	age := 27
	gender := "male"
	targetWeight := 84.0
	cals := 2750
	protein := 180.0
	waterGoal := 3200
	barWeight := 20.0

	updated, err := updateProfile.Handle(ctx, command.UpdateProfileInput{
		UserID:         authRes.User.ID(),
		HeightCm:       &height,
		Age:            &age,
		Gender:         &gender,
		TargetWeightKg: &targetWeight,
		CalorieTarget:  &cals,
		ProteinTargetG: &protein,
		WaterGoalMl:    &waterGoal,
		BarWeightKg:    &barWeight,
	})
	if err != nil {
		t.Fatalf("update profile failed: %v", err)
	}
	if updated.HeightCm() == nil || *updated.HeightCm() != 182.5 || updated.WaterGoalMl() == nil || *updated.WaterGoalMl() != 3200 {
		t.Fatalf("expected height=182.5 and water_goal_ml=3200, got height=%v water=%v", updated.HeightCm(), updated.WaterGoalMl())
	}

	// Partial update of display_name must preserve previously saved height_cm & calorie_target
	newName := "Elite Lifter"
	updated2, err := updateProfile.Handle(ctx, command.UpdateProfileInput{
		UserID:      authRes.User.ID(),
		DisplayName: &newName,
	})
	if err != nil {
		t.Fatalf("partial profile update failed: %v", err)
	}
	if updated2.DisplayName() != "Elite Lifter" || updated2.HeightCm() == nil || *updated2.HeightCm() != 182.5 || updated2.CalorieTarget() == nil || *updated2.CalorieTarget() != 2750 {
		t.Errorf("expected partial update to preserve existing profile fields, got name=%s height=%v cals=%v", updated2.DisplayName(), updated2.HeightCm(), updated2.CalorieTarget())
	}

	// Refresh session issues a valid token for the updated user
	refresh := command.NewRefreshSessionHandler(fakeRepo, tokenSvc, func(token string) (uuid.UUID, error) {
		claims, err := tokenSvc.VerifyAccessToken(token)
		if err != nil {
			return uuid.Nil, err
		}
		return claims.UserID, nil
	})
	refreshed, err := refresh.Handle(ctx, authRes.AccessToken)
	if err != nil {
		t.Fatalf("refresh session failed: %v", err)
	}
	if refreshed.User.DisplayName() != "Elite Lifter" || refreshed.AccessToken == "" {
		t.Errorf("expected refreshed session with updated user, got %+v", refreshed)
	}
}
