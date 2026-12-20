package calc

import (
	"github.com/neverpaidhealth/backend/services/training/internal/domain/measure"
)

type WorkoutSummary struct {
	TotalVolume        measure.Weight
	TotalCompletedSets int
	Duration           measure.Duration
}

// SummarizeWorkout computes lifting tonnage (excluding warmups and cardio/duration)
// and counts non-warmup completed working sets across ALL measurement types
// (including unweighted bodyweight, duration planks, and distance_duration cardio).
func SummarizeWorkout(sets []SetCalculationInput, duration measure.Duration) WorkoutSummary {
	vol := CalculateTotalVolume(sets)
	completedCount := 0
	for _, s := range sets {
		if s.Completed && !s.SetType.IsWarmup() {
			completedCount++
		}
	}

	return WorkoutSummary{
		TotalVolume:        vol,
		TotalCompletedSets: completedCount,
		Duration:           duration,
	}
}
