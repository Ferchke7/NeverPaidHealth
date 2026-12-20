package calc

import (
	"math"

	"github.com/neverpaidhealth/backend/services/training/internal/domain/measure"
)

// CalculateE1RM computes estimated 1-rep max using the Epley formula: weight * (1 + reps/30).
// Returns nil when weight <= 0 (unweighted bodyweight sets), reps < 1, or reps > 12 (empirically unreliable).
func CalculateE1RM(weight measure.Weight, reps measure.Reps) *measure.Weight {
	r := reps.Value()
	if r < 1 || r > 12 || weight.Grams() <= 0 {
		return nil
	}
	if r == 1 {
		w := weight
		return &w
	}

	wKg := weight.Kg()
	e1rmKg := wKg * (1.0 + float64(r)/30.0)

	// Round to 1 decimal place (0.1 kg)
	roundedKg := math.Round(e1rmKg*10.0) / 10.0
	res, err := measure.NewWeightKg(roundedKg)
	if err != nil {
		return nil
	}
	return &res
}

// CalculateE1RMForType computes estimated 1RM only for strength measurement types,
// returning nil for cardio and duration exercises.
func CalculateE1RMForType(measurementType string, weight measure.Weight, reps measure.Reps) *measure.Weight {
	if !IsStrengthMeasurement(measurementType) {
		return nil
	}
	return CalculateE1RM(weight, reps)
}
