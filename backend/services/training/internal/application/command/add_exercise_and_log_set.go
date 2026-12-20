package command

import (
	"context"
	"fmt"
	"strings"

	"github.com/google/uuid"
	"github.com/neverpaidhealth/backend/services/training/internal/application"
	"github.com/neverpaidhealth/backend/services/training/internal/domain/measure"
	"github.com/neverpaidhealth/backend/services/training/internal/domain/workout"
)

type AddExerciseInput struct {
	WorkoutID       uuid.UUID
	UserID          uuid.UUID
	ExerciseID      uuid.UUID
	ExerciseName    string
	MeasurementType string
}

type AddExerciseHandler struct {
	workoutRepo application.WorkoutRepo
	catalogACL  application.ExerciseCatalogPort
}

func NewAddExerciseHandler(repo application.WorkoutRepo, acl application.ExerciseCatalogPort) *AddExerciseHandler {
	return &AddExerciseHandler{workoutRepo: repo, catalogACL: acl}
}

func (h *AddExerciseHandler) Handle(ctx context.Context, in AddExerciseInput) (*workout.WorkoutExercise, error) {
	w, err := h.workoutRepo.GetByID(ctx, in.WorkoutID)
	if err != nil {
		return nil, err
	}
	if in.UserID != uuid.Nil && w.UserID() != in.UserID {
		return nil, workout.ErrWorkoutNotFound
	}

	name := strings.TrimSpace(in.ExerciseName)
	measType := strings.TrimSpace(in.MeasurementType)

	if h.catalogACL != nil {
		exRef, err := h.catalogACL.GetExercise(ctx, in.ExerciseID)
		if err != nil {
			if name == "" {
				return nil, fmt.Errorf("failed looking up exercise in catalog: %w", err)
			}
		} else if exRef != nil {
			if name == "" && exRef.Name != "" && !strings.EqualFold(exRef.Name, "Exercise") {
				name = exRef.Name
			}
			if measType == "" && exRef.MeasurementType != "" {
				// Only trust default "weight_reps" from a stub ACL if canonical lookup agrees
				if exRef.MeasurementType != "weight_reps" || !strings.EqualFold(exRef.Name, "Exercise") {
					measType = exRef.MeasurementType
				}
			}
			if name == "" && exRef.Name != "" {
				name = exRef.Name
			}
		}
	}

	resolvedName, resolvedMT := workout.ResolveExerciseMeta(in.ExerciseID, name, measType)
	we, err := w.AddExercise(in.ExerciseID, resolvedName, resolvedMT)
	if err != nil {
		return nil, err
	}

	if err := h.workoutRepo.Save(ctx, w); err != nil {
		return nil, err
	}

	return we, nil
}

type LogSetInput struct {
	WorkoutID       uuid.UUID
	UserID          uuid.UUID
	ExerciseID      uuid.UUID
	SetType         string
	WeightKg        float64
	Reps            int
	RPE             *float64
	DurationSeconds *int
	Completed       bool
}

type LogSetHandler struct {
	workoutRepo application.WorkoutRepo
}

func NewLogSetHandler(repo application.WorkoutRepo) *LogSetHandler {
	return &LogSetHandler{workoutRepo: repo}
}

func (h *LogSetHandler) Handle(ctx context.Context, in LogSetInput) (*workout.WorkoutSet, error) {
	w, err := h.workoutRepo.GetByID(ctx, in.WorkoutID)
	if err != nil {
		return nil, err
	}
	if in.UserID != uuid.Nil && w.UserID() != in.UserID {
		return nil, workout.ErrWorkoutNotFound
	}

	stType := in.SetType
	if strings.TrimSpace(stType) == "" {
		stType = "normal"
	}
	st, err := measure.NewSetType(stType)
	if err != nil {
		return nil, err
	}
	weight, err := measure.NewWeightKg(in.WeightKg)
	if err != nil {
		return nil, err
	}
	reps, err := measure.NewReps(in.Reps)
	if err != nil {
		return nil, err
	}

	var rpeVO *measure.RPE
	if in.RPE != nil {
		r, err := measure.NewRPE(*in.RPE)
		if err != nil {
			return nil, err
		}
		rpeVO = &r
	}

	var durVO *measure.Duration
	if in.DurationSeconds != nil {
		d := measure.NewDurationSeconds(*in.DurationSeconds)
		durVO = &d
	}

	set, err := w.LogSet(in.ExerciseID, st, weight, reps, rpeVO, durVO, in.Completed)
	if err != nil {
		return nil, err
	}

	if err := h.workoutRepo.Save(ctx, w); err != nil {
		return nil, err
	}

	return set, nil
}
