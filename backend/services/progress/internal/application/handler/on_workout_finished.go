package handler

import (
	"context"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/neverpaidhealth/backend/services/progress/internal/application"
	"github.com/neverpaidhealth/backend/services/progress/internal/domain/history"
	"github.com/neverpaidhealth/backend/services/progress/internal/domain/record"
)

type WorkoutFinishedEvent struct {
	EventID            uuid.UUID              `json:"event_id"`
	OccurredAt         time.Time              `json:"occurred_at"`
	UserID             uuid.UUID              `json:"user_id"`
	WorkoutID          uuid.UUID              `json:"workout_id"`
	DurationSeconds    int                    `json:"duration_seconds"`
	TotalVolumeKg      float64                `json:"total_volume_kg"`
	CompletedSetsCount int                    `json:"completed_sets_count"`
	Exercises          []WorkoutEventExercise `json:"exercises"`
}

type WorkoutEventExercise struct {
	ExerciseID      uuid.UUID         `json:"exercise_id"`
	ExerciseName    string            `json:"exercise_name"`
	MeasurementType string            `json:"measurement_type,omitempty"`
	Sets            []WorkoutEventSet `json:"sets"`
}

type WorkoutEventSet struct {
	SetType          string   `json:"set_type"`
	WeightKg         float64  `json:"weight_kg"`
	Reps             int      `json:"reps"`
	RPE              *float64 `json:"rpe"`
	DurationSeconds  *int     `json:"duration_seconds,omitempty"`
	Completed        bool     `json:"completed"`
	CalculatedE1RMKg *float64 `json:"calculated_e1rm_kg"`
}

func isCardioOrDurationExercise(ex WorkoutEventExercise) bool {
	switch strings.ToLower(strings.TrimSpace(ex.MeasurementType)) {
	case "duration", "distance_duration", "cardio", "distance_time", "time", "time_distance", "time_only":
		return true
	case "weight_reps", "bodyweight_reps", "reps_only":
		return false
	}

	idStr := ex.ExerciseID.String()
	if strings.HasPrefix(idStr, "91000000-0000-0000-0000-") || idStr == "80000000-0000-0000-0000-000000000001" {
		return true
	}

	lower := strings.ToLower(strings.TrimSpace(ex.ExerciseName))
	switch {
	case strings.Contains(lower, "treadmill"),
		strings.Contains(lower, "stationary cycling"),
		strings.Contains(lower, "rowing machine"),
		strings.Contains(lower, "jump rope"),
		strings.Contains(lower, "incline walking"),
		strings.Contains(lower, "mobility"),
		strings.Contains(lower, "stretching"),
		lower == "plank",
		strings.Contains(lower, "беговая"),
		strings.Contains(lower, "велотренаж"),
		strings.Contains(lower, "гребной"),
		strings.Contains(lower, "скакалк"),
		strings.Contains(lower, "планк"):
		return true
	default:
		return false
	}
}

type OnWorkoutFinishedHandler struct {
	recordBookRepo   application.RecordBookRepo
	historyRepo      application.HistoryRepo
	idempotencyStore application.IdempotencyStore
}

func NewOnWorkoutFinishedHandler(
	recordRepo application.RecordBookRepo,
	historyRepo application.HistoryRepo,
	idempotency application.IdempotencyStore,
) *OnWorkoutFinishedHandler {
	return &OnWorkoutFinishedHandler{
		recordBookRepo:   recordRepo,
		historyRepo:      historyRepo,
		idempotencyStore: idempotency,
	}
}

func (h *OnWorkoutFinishedHandler) Handle(ctx context.Context, event WorkoutFinishedEvent) error {
	dedupID := event.EventID
	if event.WorkoutID != uuid.Nil {
		dedupID = uuid.NewSHA1(uuid.NameSpaceURL, []byte("workout-finished:"+event.WorkoutID.String()))
	}

	// Idempotency check
	processed, err := h.idempotencyStore.IsProcessed(ctx, dedupID)
	if err != nil {
		return err
	}
	if processed {
		return nil // Already handled
	}

	for _, ex := range event.Exercises {
		// Cardio and static duration exercises do not generate barbell/strength PRs
		if isCardioOrDurationExercise(ex) {
			continue
		}

		rb, err := h.recordBookRepo.Get(ctx, event.UserID, ex.ExerciseID)
		if err != nil || rb == nil {
			if existingByName, _ := h.recordBookRepo.GetByName(ctx, event.UserID, ex.ExerciseName); existingByName != nil {
				// Reuse the existing ExerciseRecordBook identity so Save updates in-place instead of creating a duplicate row
				rb = existingByName
			} else {
				rb = record.NewExerciseRecordBook(event.UserID, ex.ExerciseID, ex.ExerciseName)
			}
		}

		var bestWeight float64
		var bestE1RM *float64
		var exVolume float64
		var workingSetCount int

		for _, s := range ex.Sets {
			if !s.Completed || strings.EqualFold(strings.TrimSpace(s.SetType), "warmup") {
				continue
			}

			workingSetCount++
			if s.WeightKg > bestWeight {
				bestWeight = s.WeightKg
			}

			var setE1RM *float64
			if s.WeightKg > 0 && s.CalculatedE1RMKg != nil && *s.CalculatedE1RMKg > 0 {
				v := *s.CalculatedE1RMKg
				setE1RM = &v
				if bestE1RM == nil || v > *bestE1RM {
					bestE1RM = &v
				}
			}

			if s.WeightKg > 0 && s.Reps > 0 {
				exVolume += s.WeightKg * float64(s.Reps)
			}

			rb.ApplySet(record.PerformanceSet{
				WeightKg: s.WeightKg,
				Reps:     s.Reps,
				E1RMKg:   setE1RM,
			}, event.WorkoutID, event.OccurredAt)
		}

		if workingSetCount == 0 {
			continue
		}

		if err := h.recordBookRepo.Save(ctx, rb); err != nil {
			return err
		}

		// Append historical chart point against the resolved canonical exercise ID
		point := history.HistoryDataPoint{
			WorkoutID:             event.WorkoutID,
			Date:                  event.OccurredAt,
			BestWeightKg:          bestWeight,
			BestE1RMKg:            bestE1RM,
			TotalExerciseVolumeKg: exVolume,
		}

		if err := h.historyRepo.AppendDataPoint(ctx, event.UserID, rb.ExerciseID(), rb.ExerciseName(), point); err != nil {
			return err
		}
	}

	return h.idempotencyStore.MarkProcessed(ctx, dedupID)
}
