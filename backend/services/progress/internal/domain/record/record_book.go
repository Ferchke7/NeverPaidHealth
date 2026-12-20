package record

import (
	"math"
	"strings"
	"time"

	"github.com/google/uuid"
)

type PersonalRecord struct {
	Type       PRType    `json:"pr_type"`
	Value      float64   `json:"value"`
	WeightKg   float64   `json:"weight_kg,omitempty"`
	AchievedAt time.Time `json:"achieved_at"`
	WorkoutID  uuid.UUID `json:"workout_id"`
}

type PerformanceSet struct {
	WeightKg float64
	Reps     int
	E1RMKg   *float64
}

type ExerciseRecordBook struct {
	id                   uuid.UUID
	userID               uuid.UUID
	exerciseID           uuid.UUID
	exerciseName         string
	bestWeightKg         float64
	bestE1RMKg           float64
	maxVolumeSetKg       float64
	maxReps              int
	bestWeightForMaxReps float64
	records              []PersonalRecord
	updatedAt            time.Time
}

// NormalizeExerciseName produces a canonical alphanumeric lowercase key so variants like
// "Weighted Pull Up" and "Weighted Pull-Up" resolve to the same exercise record book.
func NormalizeExerciseName(name string) string {
	lower := strings.ToLower(strings.TrimSpace(name))
	var sb strings.Builder
	for _, r := range lower {
		if (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') || (r >= 'а' && r <= 'я') || r == 'ё' {
			sb.WriteRune(r)
		}
	}
	return sb.String()
}

func NewExerciseRecordBook(userID, exerciseID uuid.UUID, exerciseName string) *ExerciseRecordBook {
	return &ExerciseRecordBook{
		id:           uuid.New(),
		userID:       userID,
		exerciseID:   exerciseID,
		exerciseName: strings.TrimSpace(exerciseName),
		records:      make([]PersonalRecord, 0),
	}
}

func Reconstitute(
	id uuid.UUID,
	userID uuid.UUID,
	exerciseID uuid.UUID,
	exerciseName string,
	bestWeightKg float64,
	bestE1RMKg float64,
	maxVolumeSetKg float64,
	maxReps int,
	records []PersonalRecord,
	updatedAt time.Time,
) *ExerciseRecordBook {
	var bestWeightForMaxReps float64
	foundRecordedWeight := false
	for i := len(records) - 1; i >= 0; i-- {
		if records[i].Type == PRMaxReps {
			bestWeightForMaxReps = records[i].WeightKg
			foundRecordedWeight = true
			break
		}
	}
	if !foundRecordedWeight && maxReps > 0 && bestWeightKg > 0 {
		if maxVolumeSetKg > 0 {
			bestWeightForMaxReps = math.Min(bestWeightKg, maxVolumeSetKg/float64(maxReps))
		} else {
			bestWeightForMaxReps = bestWeightKg
		}
	}

	return &ExerciseRecordBook{
		id:                   id,
		userID:               userID,
		exerciseID:           exerciseID,
		exerciseName:         strings.TrimSpace(exerciseName),
		bestWeightKg:         bestWeightKg,
		bestE1RMKg:           bestE1RMKg,
		maxVolumeSetKg:       maxVolumeSetKg,
		maxReps:              maxReps,
		bestWeightForMaxReps: bestWeightForMaxReps,
		records:              records,
		updatedAt:            updatedAt,
	}
}

func (rb *ExerciseRecordBook) ID() uuid.UUID                   { return rb.id }
func (rb *ExerciseRecordBook) UserID() uuid.UUID               { return rb.userID }
func (rb *ExerciseRecordBook) ExerciseID() uuid.UUID           { return rb.exerciseID }
func (rb *ExerciseRecordBook) ExerciseName() string            { return rb.exerciseName }
func (rb *ExerciseRecordBook) BestWeightKg() float64           { return rb.bestWeightKg }
func (rb *ExerciseRecordBook) BestE1RMKg() float64             { return rb.bestE1RMKg }
func (rb *ExerciseRecordBook) MaxVolumeSetKg() float64         { return rb.maxVolumeSetKg }
func (rb *ExerciseRecordBook) MaxReps() int                    { return rb.maxReps }
func (rb *ExerciseRecordBook) BestWeightForMaxReps() float64   { return rb.bestWeightForMaxReps }
func (rb *ExerciseRecordBook) Records() []PersonalRecord       { return rb.records }
func (rb *ExerciseRecordBook) UpdatedAt() time.Time            { return rb.updatedAt }

func (rb *ExerciseRecordBook) ApplySet(set PerformanceSet, workoutID uuid.UUID, achievedAt time.Time) []PersonalRecord {
	var newPRs []PersonalRecord

	// 1. Heaviest Weight (must be strictly greater)
	if set.WeightKg > rb.bestWeightKg {
		rb.bestWeightKg = set.WeightKg
		pr := PersonalRecord{
			Type:       PRHeaviestWeight,
			Value:      set.WeightKg,
			WeightKg:   set.WeightKg,
			AchievedAt: achievedAt,
			WorkoutID:  workoutID,
		}
		rb.records = append(rb.records, pr)
		newPRs = append(newPRs, pr)
	}

	// 2. Best estimated 1RM (only valid when weight > 0)
	if set.WeightKg > 0 && set.E1RMKg != nil && *set.E1RMKg > rb.bestE1RMKg {
		rb.bestE1RMKg = *set.E1RMKg
		pr := PersonalRecord{
			Type:       PRBestE1RM,
			Value:      *set.E1RMKg,
			WeightKg:   set.WeightKg,
			AchievedAt: achievedAt,
			WorkoutID:  workoutID,
		}
		rb.records = append(rb.records, pr)
		newPRs = append(newPRs, pr)
	}

	// 3. Max Volume Set (weight * reps)
	setVolume := set.WeightKg * float64(set.Reps)
	if setVolume > rb.maxVolumeSetKg {
		rb.maxVolumeSetKg = setVolume
		pr := PersonalRecord{
			Type:       PRMaxVolumeSet,
			Value:      setVolume,
			WeightKg:   set.WeightKg,
			AchievedAt: achievedAt,
			WorkoutID:  workoutID,
		}
		rb.records = append(rb.records, pr)
		newPRs = append(newPRs, pr)
	}

	// 4. Max Reps (strictly greater reps at equivalent or greater weight per docs/calculations.md)
	if set.Reps > rb.maxReps && set.WeightKg >= rb.bestWeightForMaxReps {
		rb.maxReps = set.Reps
		rb.bestWeightForMaxReps = set.WeightKg
		pr := PersonalRecord{
			Type:       PRMaxReps,
			Value:      float64(set.Reps),
			WeightKg:   set.WeightKg,
			AchievedAt: achievedAt,
			WorkoutID:  workoutID,
		}
		rb.records = append(rb.records, pr)
		newPRs = append(newPRs, pr)
	}

	if len(newPRs) > 0 {
		rb.updatedAt = achievedAt
	}

	return newPRs
}
