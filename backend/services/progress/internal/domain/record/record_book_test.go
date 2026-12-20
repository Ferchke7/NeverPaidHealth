package record_test

import (
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/neverpaidhealth/backend/services/progress/internal/domain/record"
)

func TestRecordBook_ApplySet_FirstWorkout_SetsAllPRs(t *testing.T) {
	now := time.Now().UTC()
	userID := uuid.New()
	exID := uuid.New()
	workoutID := uuid.New()

	rb := record.NewExerciseRecordBook(userID, exID, "Barbell Bench Press")

	e1rm := 116.7
	set := record.PerformanceSet{
		WeightKg: 100.0,
		Reps:     5,
		E1RMKg:   &e1rm,
	}

	newPRs := rb.ApplySet(set, workoutID, now)

	if len(newPRs) != 4 {
		t.Fatalf("expected 4 new PRs on first workout, got %d", len(newPRs))
	}
	if rb.BestWeightKg() != 100.0 {
		t.Errorf("expected best weight 100.0, got %f", rb.BestWeightKg())
	}
	if rb.BestE1RMKg() != 116.7 {
		t.Errorf("expected best e1RM 116.7, got %f", rb.BestE1RMKg())
	}
}

func TestRecordBook_ApplySet_LighterWeight_GeneratesZeroPRs(t *testing.T) {
	now := time.Now().UTC()
	rb := record.NewExerciseRecordBook(uuid.New(), uuid.New(), "Squat")

	// Best is 100kg x 5 reps
	e1rm100 := 116.7
	rb.ApplySet(record.PerformanceSet{WeightKg: 100.0, Reps: 5, E1RMKg: &e1rm100}, uuid.New(), now)

	// Lighter set 80kg x 5 reps
	e1rm80 := 93.3
	newPRs := rb.ApplySet(record.PerformanceSet{WeightKg: 80.0, Reps: 5, E1RMKg: &e1rm80}, uuid.New(), now.Add(time.Hour))

	if len(newPRs) != 0 {
		t.Errorf("expected 0 PRs for lighter set, got %d", len(newPRs))
	}
}

func TestRecordBook_ApplySet_EqualWeight_DoesNotSetPR(t *testing.T) {
	now := time.Now().UTC()
	rb := record.NewExerciseRecordBook(uuid.New(), uuid.New(), "Deadlift")

	e1rm := 150.0
	rb.ApplySet(record.PerformanceSet{WeightKg: 150.0, Reps: 1, E1RMKg: &e1rm}, uuid.New(), now)

	// Equal weight 150kg x 1 rep (must be strictly greater)
	newPRs := rb.ApplySet(record.PerformanceSet{WeightKg: 150.0, Reps: 1, E1RMKg: &e1rm}, uuid.New(), now.Add(time.Hour))

	if len(newPRs) != 0 {
		t.Errorf("expected 0 PRs for equal weight, got %d", len(newPRs))
	}
}

func TestNewPRType_Validation(t *testing.T) {
	pt, err := record.NewPRType("heaviest_weight")
	if err != nil || pt != record.PRHeaviestWeight {
		t.Fatalf("expected valid PRType, got %v, err: %v", pt, err)
	}

	_, err = record.NewPRType("invalid_type")
	if !errors.Is(err, record.ErrInvalidPRType) {
		t.Fatalf("expected ErrInvalidPRType, got %v", err)
	}
}

func TestRecordBook_MaxRepsRequiresEqualOrHeavierWeight_AndZeroWeightSkipsE1RM(t *testing.T) {
	now := time.Now().UTC()
	rb := record.NewExerciseRecordBook(uuid.New(), uuid.New(), "Bench Press")

	// 100kg x 5 establishes baseline (max_reps = 5 at 100kg)
	e1rm100 := 116.7
	rb.ApplySet(record.PerformanceSet{WeightKg: 100.0, Reps: 5, E1RMKg: &e1rm100}, uuid.New(), now)

	// Lighter 60kg x 12 must NOT steal max_reps from 100kg x 5
	e1rm60 := 84.0
	prsLight := rb.ApplySet(record.PerformanceSet{WeightKg: 60.0, Reps: 12, E1RMKg: &e1rm60}, uuid.New(), now.Add(time.Minute))
	for _, pr := range prsLight {
		if pr.Type == record.PRMaxReps {
			t.Fatalf("lighter weight 60kg x 12 must not overwrite max_reps set at 100kg")
		}
	}
	if rb.MaxReps() != 5 {
		t.Errorf("expected max_reps to remain 5, got %d", rb.MaxReps())
	}

	// Same weight 100kg x 7 SHOULD update max_reps
	e1rm100x7 := 123.3
	prsSameWeight := rb.ApplySet(record.PerformanceSet{WeightKg: 100.0, Reps: 7, E1RMKg: &e1rm100x7}, uuid.New(), now.Add(2*time.Minute))
	foundMaxReps := false
	for _, pr := range prsSameWeight {
		if pr.Type == record.PRMaxReps {
			foundMaxReps = true
		}
	}
	if !foundMaxReps || rb.MaxReps() != 7 {
		t.Errorf("expected 100kg x 7 to record PRMaxReps=7, got %d", rb.MaxReps())
	}

	// Unweighted 0kg pullup records max_reps only, never a 0kg best_e1rm
	zeroE1RM := 0.0
	pullRB := record.NewExerciseRecordBook(uuid.New(), uuid.New(), "Pull-Up")
	pullPRs := pullRB.ApplySet(record.PerformanceSet{WeightKg: 0.0, Reps: 15, E1RMKg: &zeroE1RM}, uuid.New(), now)
	for _, pr := range pullPRs {
		if pr.Type == record.PRBestE1RM {
			t.Errorf("expected 0kg pullup not to record PRBestE1RM")
		}
	}
}
