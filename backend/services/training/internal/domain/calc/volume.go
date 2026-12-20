package calc

import (
	"strings"

	"github.com/neverpaidhealth/backend/services/training/internal/domain/measure"
)

type SetCalculationInput struct {
	Weight          measure.Weight
	Reps            measure.Reps
	SetType         measure.SetType
	Completed       bool
	MeasurementType string
}

// IsStrengthMeasurement reports whether a measurement type represents barbell/dumbbell/machine/bodyweight
// resistance sets whose external load * reps counts toward tonnage and e1RM.
// Cardio and duration types ("distance_duration", "duration", "cardio", "distance_time", "time", etc.) return false.
func IsStrengthMeasurement(measurementType string) bool {
	switch strings.ToLower(strings.TrimSpace(measurementType)) {
	case "", "weight_reps", "bodyweight_reps", "reps_only":
		return true
	case "distance_duration", "duration", "cardio", "distance_time", "time", "time_distance", "time_only":
		return false
	default:
		return false
	}
}

// CalculateTotalVolume sums weight * reps for all completed non-warmup strength sets.
// Cardio and duration sets contribute 0 to lifting tonnage.
func CalculateTotalVolume(sets []SetCalculationInput) measure.Weight {
	total := measure.ZeroWeight()
	for _, s := range sets {
		if !s.Completed || s.SetType.IsWarmup() || !IsStrengthMeasurement(s.MeasurementType) {
			continue
		}
		if s.Weight.Grams() <= 0 || s.Reps.Value() <= 0 {
			continue
		}
		setVolume := s.Weight.Multiply(s.Reps.Value())
		total = total.Add(setVolume)
	}
	return total
}
