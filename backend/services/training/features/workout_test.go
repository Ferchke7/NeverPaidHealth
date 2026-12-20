package features_test

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/neverpaidhealth/backend/pkg/outbox"
	"github.com/neverpaidhealth/backend/services/training/internal/adapters/memory"
	"github.com/neverpaidhealth/backend/services/training/internal/application/command"
	"github.com/neverpaidhealth/backend/services/training/internal/domain/routine"
	"github.com/neverpaidhealth/backend/services/training/internal/domain/workout"
)

type routineAdapterWrapper struct {
	fake *memory.FakeTrainingRepo
}

func (w routineAdapterWrapper) GetByID(ctx context.Context, id uuid.UUID) (*routine.Routine, error) {
	return w.fake.GetRoutineByID(ctx, id)
}
func (w routineAdapterWrapper) ListByUserID(ctx context.Context, userID uuid.UUID) ([]*routine.Routine, error) {
	return w.fake.ListByUserID(ctx, userID)
}
func (w routineAdapterWrapper) Save(ctx context.Context, r *routine.Routine) error {
	return w.fake.SaveRoutine(ctx, r)
}
func (w routineAdapterWrapper) Delete(ctx context.Context, id uuid.UUID) error {
	return w.fake.DeleteRoutine(ctx, id)
}

type outboxAdapterWrapper struct {
	fake *memory.FakeTrainingRepo
}

func (w outboxAdapterWrapper) Save(ctx context.Context, msg outbox.Message) error {
	return w.fake.SaveOutbox(ctx, msg)
}

type fixedClock struct{ t time.Time }

func (f fixedClock) Now() time.Time { return f.t }

func TestBDD_Training_LoggingSetsAndFinishingWorkout(t *testing.T) {
	ctx := context.Background()
	now := time.Date(2026, 10, 6, 10, 0, 0, 0, time.UTC)
	repo := memory.NewFakeTrainingRepo()
	userID := uuid.New()
	benchID := uuid.New()
	repo.RegisterExercise(benchID, "Barbell Bench Press", "weight_reps")

	clock := fixedClock{t: now}
	rWrapper := routineAdapterWrapper{fake: repo}
	oWrapper := outboxAdapterWrapper{fake: repo}

	startHandler := command.NewStartWorkoutHandler(repo, rWrapper, clock)
	addExHandler := command.NewAddExerciseHandler(repo, repo)
	logSetHandler := command.NewLogSetHandler(repo)
	updateSetHandler := command.NewUpdateSetHandler(repo)
	finishHandler := command.NewFinishWorkoutHandler(repo, oWrapper, fixedClock{t: now.Add(45 * time.Minute)})

	// Given an in-progress workout with "Barbell Bench Press"
	w, err := startHandler.Handle(ctx, command.StartWorkoutInput{UserID: userID, Name: "Chest Workout"})
	if err != nil {
		t.Fatalf("failed starting workout: %v", err)
	}

	_, err = addExHandler.Handle(ctx, command.AddExerciseInput{WorkoutID: w.ID(), ExerciseID: benchID})
	if err != nil {
		t.Fatalf("failed adding exercise: %v", err)
	}

	// When the user logs a completed normal set with 100 kg for 5 reps
	s1, _ := logSetHandler.Handle(ctx, command.LogSetInput{WorkoutID: w.ID(), ExerciseID: benchID, SetType: "normal", WeightKg: 100, Reps: 5})
	_, _ = updateSetHandler.Handle(ctx, command.UpdateSetInput{WorkoutID: w.ID(), SetID: s1.ID(), WeightKg: 100, Reps: 5, SetType: "normal", Completed: true})

	// And the user logs a completed warmup set with 60 kg for 10 reps
	s2, _ := logSetHandler.Handle(ctx, command.LogSetInput{WorkoutID: w.ID(), ExerciseID: benchID, SetType: "warmup", WeightKg: 60, Reps: 10})
	_, _ = updateSetHandler.Handle(ctx, command.UpdateSetInput{WorkoutID: w.ID(), SetID: s2.ID(), WeightKg: 60, Reps: 10, SetType: "warmup", Completed: true})

	// And the user logs an uncompleted normal set with 100 kg for 5 reps
	_, _ = logSetHandler.Handle(ctx, command.LogSetInput{WorkoutID: w.ID(), ExerciseID: benchID, SetType: "normal", WeightKg: 100, Reps: 5})

	// And the user finishes the workout
	finishedW, err := finishHandler.Handle(ctx, command.FinishWorkoutInput{WorkoutID: w.ID()})
	if err != nil {
		t.Fatalf("failed finishing workout: %v", err)
	}

	// Then the workout total volume is 500 kg (excludes warmup & uncompleted)
	if finishedW.Summary().TotalVolume.Kg() != 500.0 {
		t.Errorf("expected 500.0 kg volume, got %f", finishedW.Summary().TotalVolume.Kg())
	}
	if finishedW.Status() != workout.WorkoutStatusFinished {
		t.Errorf("expected finished status, got %s", finishedW.Status())
	}

	// And a "WorkoutFinished" domain event is published to Outbox
	if len(repo.OutboxMessages()) != 1 {
		t.Fatalf("expected 1 outbox message, got %d", len(repo.OutboxMessages()))
	}
	if repo.OutboxMessages()[0].Subject != "WORKOUT.finished" {
		t.Errorf("expected subject WORKOUT.finished, got %s", repo.OutboxMessages()[0].Subject)
	}
}

func TestBDD_Training_UnweightedBodyweightAndCardioCompletion_WarmupOnlyRejected(t *testing.T) {
	ctx := context.Background()
	now := time.Date(2026, 10, 7, 9, 0, 0, 0, time.UTC)
	repo := memory.NewFakeTrainingRepo()
	userID := uuid.New()
	otherUserID := uuid.New()

	pullupID := uuid.MustParse("20000000-0000-0000-0000-000000000002")
	treadmillID := uuid.MustParse("91000000-0000-0000-0000-000000000001")
	plankID := uuid.MustParse("80000000-0000-0000-0000-000000000001")

	rWrapper := routineAdapterWrapper{fake: repo}
	oWrapper := outboxAdapterWrapper{fake: repo}

	startHandler := command.NewStartWorkoutHandler(repo, rWrapper, fixedClock{t: now})
	addExHandler := command.NewAddExerciseHandler(repo, repo)
	logSetHandler := command.NewLogSetHandler(repo)
	updateSetHandler := command.NewUpdateSetHandler(repo)
	finishHandler := command.NewFinishWorkoutHandler(repo, oWrapper, fixedClock{t: now.Add(30 * time.Minute)})

	w, err := startHandler.Handle(ctx, command.StartWorkoutInput{UserID: userID, Name: "Calisthenics & Cardio"})
	if err != nil {
		t.Fatalf("failed starting workout: %v", err)
	}

	// Cross-user IDOR attempt on AddExercise must fail
	if _, err := addExHandler.Handle(ctx, command.AddExerciseInput{WorkoutID: w.ID(), UserID: otherUserID, ExerciseID: pullupID}); !errors.Is(err, workout.ErrWorkoutNotFound) {
		t.Fatalf("expected ErrWorkoutNotFound for cross-user AddExercise, got %v", err)
	}

	_, _ = addExHandler.Handle(ctx, command.AddExerciseInput{WorkoutID: w.ID(), UserID: userID, ExerciseID: pullupID, MeasurementType: "bodyweight_reps"})
	_, _ = addExHandler.Handle(ctx, command.AddExerciseInput{WorkoutID: w.ID(), UserID: userID, ExerciseID: treadmillID})
	_, _ = addExHandler.Handle(ctx, command.AddExerciseInput{WorkoutID: w.ID(), UserID: userID, ExerciseID: plankID})

	// Warmup-only set should not allow finishing workout yet
	_, _ = logSetHandler.Handle(ctx, command.LogSetInput{WorkoutID: w.ID(), UserID: userID, ExerciseID: pullupID, SetType: "warmup", WeightKg: 0, Reps: 8, Completed: true})
	if _, err := finishHandler.Handle(ctx, command.FinishWorkoutInput{WorkoutID: w.ID(), UserID: userID}); !errors.Is(err, workout.ErrWorkoutRequiresSets) {
		t.Fatalf("expected warmup-only workout to reject finish with ErrWorkoutRequiresSets, got %v", err)
	}

	// Log unweighted pull-up (0 kg x 12), cardio treadmill (300s), and plank with updated duration
	sPull, err := logSetHandler.Handle(ctx, command.LogSetInput{WorkoutID: w.ID(), UserID: userID, ExerciseID: pullupID, SetType: "normal", WeightKg: 0, Reps: 12, Completed: true})
	if err != nil {
		t.Fatalf("failed logging 0kg pullup: %v", err)
	}
	if sPull.CalculatedE1RM() != nil {
		t.Errorf("expected nil e1RM for unweighted 0kg pullup, got %v", sPull.CalculatedE1RM().Kg())
	}

	dur300 := 300
	sCardio, err := logSetHandler.Handle(ctx, command.LogSetInput{WorkoutID: w.ID(), UserID: userID, ExerciseID: treadmillID, SetType: "normal", WeightKg: 15, Reps: 300, DurationSeconds: &dur300, Completed: true})
	if err != nil {
		t.Fatalf("failed logging 300s cardio set: %v", err)
	}
	if sCardio.CalculatedE1RM() != nil {
		t.Errorf("expected nil e1RM for cardio set, got %v", sCardio.CalculatedE1RM().Kg())
	}

	dur45 := 45
	sPlank, err := logSetHandler.Handle(ctx, command.LogSetInput{WorkoutID: w.ID(), UserID: userID, ExerciseID: plankID, SetType: "normal", WeightKg: 0, Reps: 0, DurationSeconds: &dur45, Completed: false})
	if err != nil {
		t.Fatalf("failed logging 0-rep plank set: %v", err)
	}
	dur90 := 90
	updatedPlank, err := updateSetHandler.Handle(ctx, command.UpdateSetInput{
		WorkoutID:       w.ID(),
		UserID:          userID,
		SetID:           sPlank.ID(),
		WeightKg:        0,
		Reps:            0,
		SetType:         "normal",
		DurationSeconds: &dur90,
		Completed:       true,
	})
	if err != nil {
		t.Fatalf("failed updating plank duration: %v", err)
	}
	if updatedPlank.Duration() == nil || updatedPlank.Duration().Seconds() != 90 {
		t.Fatalf("expected updated plank duration 90s, got %+v", updatedPlank.Duration())
	}

	// Cross-user IDOR delete must fail; owner delete of temporary extra set succeeds
	sExtra, _ := logSetHandler.Handle(ctx, command.LogSetInput{WorkoutID: w.ID(), UserID: userID, ExerciseID: pullupID, SetType: "normal", WeightKg: 0, Reps: 5, Completed: false})
	if err := updateSetHandler.Delete(ctx, otherUserID, w.ID(), sExtra.ID()); !errors.Is(err, workout.ErrWorkoutNotFound) {
		t.Fatalf("expected ErrWorkoutNotFound for cross-user set delete, got %v", err)
	}
	if err := updateSetHandler.Delete(ctx, userID, w.ID(), sExtra.ID()); err != nil {
		t.Fatalf("expected owner set delete to succeed, got %v", err)
	}

	finished, err := finishHandler.Handle(ctx, command.FinishWorkoutInput{WorkoutID: w.ID(), UserID: userID})
	if err != nil {
		t.Fatalf("expected bodyweight/cardio workout to finish cleanly, got %v", err)
	}
	if finished.Summary().TotalVolume.Kg() != 0.0 {
		t.Errorf("expected 0.0 kg lifting tonnage (excluding treadmill), got %f", finished.Summary().TotalVolume.Kg())
	}
	if finished.Summary().TotalCompletedSets != 3 {
		t.Errorf("expected 3 non-warmup completed sets across pullup+treadmill+plank, got %d", finished.Summary().TotalCompletedSets)
	}
}
