package user

import (
	"strings"
	"time"

	"github.com/google/uuid"
)

type ProfileDetails struct {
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

type ProfileUpdate struct {
	DisplayName    *string
	AvatarURL      *string
	UnitPreference *UnitPreference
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

type User struct {
	id             uuid.UUID
	googleSub      string
	email          Email
	displayName    string
	avatarURL      string
	unitPreference UnitPreference
	profile        ProfileDetails
	createdAt      time.Time
	updatedAt      time.Time
}

func cloneFloatPtr(p *float64) *float64 {
	if p == nil {
		return nil
	}
	v := *p
	return &v
}

func cloneIntPtr(p *int) *int {
	if p == nil {
		return nil
	}
	v := *p
	return &v
}

func cloneStringPtr(p *string) *string {
	if p == nil {
		return nil
	}
	v := *p
	return &v
}

func cloneProfileDetails(d ProfileDetails) ProfileDetails {
	return ProfileDetails{
		HeightCm:       cloneFloatPtr(d.HeightCm),
		Age:            cloneIntPtr(d.Age),
		Gender:         cloneStringPtr(d.Gender),
		TargetWeightKg: cloneFloatPtr(d.TargetWeightKg),
		CalorieTarget:  cloneIntPtr(d.CalorieTarget),
		ProteinTargetG: cloneFloatPtr(d.ProteinTargetG),
		CarbsTargetG:   cloneFloatPtr(d.CarbsTargetG),
		FatTargetG:     cloneFloatPtr(d.FatTargetG),
		WaterGoalMl:    cloneIntPtr(d.WaterGoalMl),
		BarWeightKg:    cloneFloatPtr(d.BarWeightKg),
	}
}

func NewUser(googleSub string, email Email, displayName, avatarURL string, now time.Time) (*User, error) {
	trimmedName := strings.TrimSpace(displayName)
	if trimmedName == "" {
		return nil, ErrEmptyDisplayName
	}

	return &User{
		id:             uuid.New(),
		googleSub:      googleSub,
		email:          email,
		displayName:    trimmedName,
		avatarURL:      avatarURL,
		unitPreference: UnitKg, // Default unit preference
		createdAt:      now,
		updatedAt:      now,
	}, nil
}

func Reconstitute(id uuid.UUID, googleSub string, email Email, displayName, avatarURL string, unitPref UnitPreference, createdAt, updatedAt time.Time) *User {
	return &User{
		id:             id,
		googleSub:      googleSub,
		email:          email,
		displayName:    displayName,
		avatarURL:      avatarURL,
		unitPreference: unitPref,
		createdAt:      createdAt,
		updatedAt:      updatedAt,
	}
}

func ReconstituteWithProfile(id uuid.UUID, googleSub string, email Email, displayName, avatarURL string, unitPref UnitPreference, profile ProfileDetails, createdAt, updatedAt time.Time) *User {
	u := Reconstitute(id, googleSub, email, displayName, avatarURL, unitPref, createdAt, updatedAt)
	u.profile = cloneProfileDetails(profile)
	return u
}

func (u *User) Clone() *User {
	if u == nil {
		return nil
	}
	return ReconstituteWithProfile(
		u.id,
		u.googleSub,
		u.email,
		u.displayName,
		u.avatarURL,
		u.unitPreference,
		u.profile,
		u.createdAt,
		u.updatedAt,
	)
}

func (u *User) ID() uuid.UUID                  { return u.id }
func (u *User) GoogleSub() string              { return u.googleSub }
func (u *User) Email() Email                   { return u.email }
func (u *User) DisplayName() string            { return u.displayName }
func (u *User) AvatarURL() string              { return u.avatarURL }
func (u *User) UnitPreference() UnitPreference { return u.unitPreference }
func (u *User) HeightCm() *float64             { return cloneFloatPtr(u.profile.HeightCm) }
func (u *User) Age() *int                      { return cloneIntPtr(u.profile.Age) }
func (u *User) Gender() *string                { return cloneStringPtr(u.profile.Gender) }
func (u *User) TargetWeightKg() *float64       { return cloneFloatPtr(u.profile.TargetWeightKg) }
func (u *User) CalorieTarget() *int            { return cloneIntPtr(u.profile.CalorieTarget) }
func (u *User) ProteinTargetG() *float64       { return cloneFloatPtr(u.profile.ProteinTargetG) }
func (u *User) CarbsTargetG() *float64         { return cloneFloatPtr(u.profile.CarbsTargetG) }
func (u *User) FatTargetG() *float64           { return cloneFloatPtr(u.profile.FatTargetG) }
func (u *User) WaterGoalMl() *int              { return cloneIntPtr(u.profile.WaterGoalMl) }
func (u *User) BarWeightKg() *float64          { return cloneFloatPtr(u.profile.BarWeightKg) }
func (u *User) Profile() ProfileDetails        { return cloneProfileDetails(u.profile) }
func (u *User) CreatedAt() time.Time           { return u.createdAt }
func (u *User) UpdatedAt() time.Time           { return u.updatedAt }

func (u *User) UpdateUnitPreference(pref UnitPreference, now time.Time) {
	u.unitPreference = pref
	u.updatedAt = now
}

func (u *User) UpdateProfile(in ProfileUpdate, now time.Time) error {
	if in.DisplayName != nil {
		trimmed := strings.TrimSpace(*in.DisplayName)
		if trimmed == "" {
			return ErrEmptyDisplayName
		}
		u.displayName = trimmed
	}
	if in.AvatarURL != nil {
		u.avatarURL = strings.TrimSpace(*in.AvatarURL)
	}
	if in.UnitPreference != nil {
		u.unitPreference = *in.UnitPreference
	}
	if in.HeightCm != nil {
		if *in.HeightCm <= 0 || *in.HeightCm > 300 {
			return ErrInvalidProfileField
		}
		u.profile.HeightCm = cloneFloatPtr(in.HeightCm)
	}
	if in.Age != nil {
		if *in.Age <= 0 || *in.Age > 150 {
			return ErrInvalidProfileField
		}
		u.profile.Age = cloneIntPtr(in.Age)
	}
	if in.Gender != nil {
		g := strings.ToLower(strings.TrimSpace(*in.Gender))
		if g == "" {
			u.profile.Gender = nil
		} else {
			u.profile.Gender = &g
		}
	}
	if in.TargetWeightKg != nil {
		if *in.TargetWeightKg <= 0 || *in.TargetWeightKg > 500 {
			return ErrInvalidProfileField
		}
		u.profile.TargetWeightKg = cloneFloatPtr(in.TargetWeightKg)
	}
	if in.CalorieTarget != nil {
		if *in.CalorieTarget < 0 || *in.CalorieTarget > 25000 {
			return ErrInvalidProfileField
		}
		u.profile.CalorieTarget = cloneIntPtr(in.CalorieTarget)
	}
	if in.ProteinTargetG != nil {
		if *in.ProteinTargetG < 0 || *in.ProteinTargetG > 2000 {
			return ErrInvalidProfileField
		}
		u.profile.ProteinTargetG = cloneFloatPtr(in.ProteinTargetG)
	}
	if in.CarbsTargetG != nil {
		if *in.CarbsTargetG < 0 || *in.CarbsTargetG > 5000 {
			return ErrInvalidProfileField
		}
		u.profile.CarbsTargetG = cloneFloatPtr(in.CarbsTargetG)
	}
	if in.FatTargetG != nil {
		if *in.FatTargetG < 0 || *in.FatTargetG > 2000 {
			return ErrInvalidProfileField
		}
		u.profile.FatTargetG = cloneFloatPtr(in.FatTargetG)
	}
	if in.WaterGoalMl != nil {
		if *in.WaterGoalMl < 0 || *in.WaterGoalMl > 30000 {
			return ErrInvalidProfileField
		}
		u.profile.WaterGoalMl = cloneIntPtr(in.WaterGoalMl)
	}
	if in.BarWeightKg != nil {
		if *in.BarWeightKg < 0 || *in.BarWeightKg > 100 {
			return ErrInvalidProfileField
		}
		u.profile.BarWeightKg = cloneFloatPtr(in.BarWeightKg)
	}
	u.updatedAt = now
	return nil
}
