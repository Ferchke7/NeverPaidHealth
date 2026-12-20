package workout

import (
	"github.com/google/uuid"
	"github.com/neverpaidhealth/backend/services/training/internal/domain/measure"
)

type WorkoutExercise struct {
	exerciseID      uuid.UUID
	exerciseName    string
	measurementType string
	orderIndex      int
	notes           string
	sets            []*WorkoutSet
}

func NewWorkoutExercise(
	exerciseID uuid.UUID,
	exerciseName string,
	measurementType string,
	orderIndex int,
) *WorkoutExercise {
	resolvedName, resolvedMT := ResolveExerciseMeta(exerciseID, exerciseName, measurementType)
	return &WorkoutExercise{
		exerciseID:      exerciseID,
		exerciseName:    resolvedName,
		measurementType: resolvedMT,
		orderIndex:      orderIndex,
		sets:            make([]*WorkoutSet, 0),
	}
}

func ReconstituteExercise(
	exerciseID uuid.UUID,
	exerciseName string,
	measurementType string,
	orderIndex int,
	sets []*WorkoutSet,
) *WorkoutExercise {
	resolvedName, resolvedMT := ResolveExerciseMeta(exerciseID, exerciseName, measurementType)
	for _, s := range sets {
		if s != nil {
			s.RecalculateE1RMForType(resolvedMT)
		}
	}
	return &WorkoutExercise{
		exerciseID:      exerciseID,
		exerciseName:    resolvedName,
		measurementType: resolvedMT,
		orderIndex:      orderIndex,
		sets:            sets,
	}
}

func (we *WorkoutExercise) ExerciseID() uuid.UUID    { return we.exerciseID }
func (we *WorkoutExercise) ExerciseName() string     { return we.exerciseName }
func (we *WorkoutExercise) MeasurementType() string  { return we.measurementType }
func (we *WorkoutExercise) OrderIndex() int          { return we.orderIndex }
func (we *WorkoutExercise) Notes() string            { return we.notes }
func (we *WorkoutExercise) SetNotes(n string)        { we.notes = n }
func (we *WorkoutExercise) Sets() []*WorkoutSet      { return we.sets }

func (we *WorkoutExercise) AddSet(setType measure.SetType, weight measure.Weight, reps measure.Reps, rpe *measure.RPE, duration *measure.Duration, completed ...bool) *WorkoutSet {
	setNumber := len(we.sets) + 1
	set := NewWorkoutSet(uuid.New(), setNumber, setType, weight, reps, rpe, duration, completed...)
	set.RecalculateE1RMForType(we.measurementType)
	we.sets = append(we.sets, set)
	return set
}

func (we *WorkoutExercise) AppendSet(s *WorkoutSet) {
	if s != nil {
		s.RecalculateE1RMForType(we.measurementType)
	}
	we.sets = append(we.sets, s)
}

type PreviousExerciseNote struct {
	Note        string `json:"note"`
	WorkoutID   string `json:"workout_id"`
	WorkoutName string `json:"workout_name"`
	StartedAt   string `json:"started_at"`
}
