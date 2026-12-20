package measure

type Reps struct {
	value int
}

func NewReps(val int) (Reps, error) {
	if val < 0 || val > 10000 {
		return Reps{}, ErrRepsOutOfRange
	}
	return Reps{value: val}, nil
}

func (r Reps) Value() int {
	return r.value
}
