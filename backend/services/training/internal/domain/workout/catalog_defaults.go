package workout

import (
	"strings"

	"github.com/google/uuid"
)

type CanonicalExerciseInfo struct {
	Name            string
	MeasurementType string
}

var canonicalExercisesByID = map[string]CanonicalExerciseInfo{
	// Cardio & Mobility (91000000-*)
	"91000000-0000-0000-0000-000000000001": {Name: "Treadmill Running", MeasurementType: "distance_duration"},
	"91000000-0000-0000-0000-000000000002": {Name: "Stationary Cycling", MeasurementType: "distance_duration"},
	"91000000-0000-0000-0000-000000000003": {Name: "Rowing Machine", MeasurementType: "distance_duration"},
	"91000000-0000-0000-0000-000000000004": {Name: "Jump Rope", MeasurementType: "duration"},
	"91000000-0000-0000-0000-000000000005": {Name: "Incline Walking", MeasurementType: "distance_duration"},
	"91000000-0000-0000-0000-000000000006": {Name: "Mobility & Stretching", MeasurementType: "duration"},

	// Core & Duration / Bodyweight
	"80000000-0000-0000-0000-000000000001": {Name: "Plank", MeasurementType: "duration"},
	"80000000-0000-0000-0000-000000000002": {Name: "Hanging Leg Raise", MeasurementType: "bodyweight_reps"},
	"80000000-0000-0000-0000-000000000003": {Name: "Cable Crunch", MeasurementType: "weight_reps"},
	"80000000-0000-0000-0000-000000000004": {Name: "Ab Wheel Rollout", MeasurementType: "bodyweight_reps"},
	"80000000-0000-0000-0000-000000000005": {Name: "Hanging Knee Raise", MeasurementType: "bodyweight_reps"},
	"80000000-0000-0000-0000-000000000006": {Name: "Decline Crunch", MeasurementType: "bodyweight_reps"},

	// Chest
	"10000000-0000-0000-0000-000000000001": {Name: "Barbell Bench Press", MeasurementType: "weight_reps"},
	"10000000-0000-0000-0000-000000000002": {Name: "Incline Barbell Bench Press", MeasurementType: "weight_reps"},
	"10000000-0000-0000-0000-000000000003": {Name: "Decline Barbell Bench Press", MeasurementType: "weight_reps"},
	"10000000-0000-0000-0000-000000000004": {Name: "Dumbbell Bench Press", MeasurementType: "weight_reps"},
	"10000000-0000-0000-0000-000000000005": {Name: "Incline Dumbbell Press", MeasurementType: "weight_reps"},
	"10000000-0000-0000-0000-000000000006": {Name: "Dumbbell Fly", MeasurementType: "weight_reps"},
	"10000000-0000-0000-0000-000000000007": {Name: "Cable Crossover", MeasurementType: "weight_reps"},
	"10000000-0000-0000-0000-000000000008": {Name: "Chest Dip", MeasurementType: "bodyweight_reps"},
	"10000000-0000-0000-0000-000000000009": {Name: "Push Up", MeasurementType: "bodyweight_reps"},
	"10000000-0000-0000-0000-000000000010": {Name: "Machine Chest Press", MeasurementType: "weight_reps"},
	"10000000-0000-0000-0000-000000000011": {Name: "Pec Deck Fly", MeasurementType: "weight_reps"},
	"10000000-0000-0000-0000-000000000012": {Name: "Smith Machine Bench Press", MeasurementType: "weight_reps"},
	"10000000-0000-0000-0000-000000000013": {Name: "Upper Chest Crossover", MeasurementType: "weight_reps"},

	// Back
	"20000000-0000-0000-0000-000000000001": {Name: "Deadlift", MeasurementType: "weight_reps"},
	"20000000-0000-0000-0000-000000000002": {Name: "Barbell Bent Over Row", MeasurementType: "weight_reps"},
	"20000000-0000-0000-0000-000000000003": {Name: "Pull Up", MeasurementType: "bodyweight_reps"},
	"20000000-0000-0000-0000-000000000004": {Name: "Chin Up", MeasurementType: "bodyweight_reps"},
	"20000000-0000-0000-0000-000000000005": {Name: "Lat Pulldown", MeasurementType: "weight_reps"},
	"20000000-0000-0000-0000-000000000006": {Name: "Seated Cable Row", MeasurementType: "weight_reps"},
	"20000000-0000-0000-0000-000000000007": {Name: "One-Arm Dumbbell Row", MeasurementType: "weight_reps"},
	"20000000-0000-0000-0000-000000000008": {Name: "T-Bar Row", MeasurementType: "weight_reps"},
	"20000000-0000-0000-0000-000000000009": {Name: "Face Pull", MeasurementType: "weight_reps"},
	"20000000-0000-0000-0000-000000000010": {Name: "Hyperextension", MeasurementType: "bodyweight_reps"},
	"20000000-0000-0000-0000-000000000011": {Name: "Weighted Pull Up", MeasurementType: "weight_reps"},
	"20000000-0000-0000-0000-000000000012": {Name: "Cable Seated Row", MeasurementType: "weight_reps"},
	"20000000-0000-0000-0000-000000000013": {Name: "Cable Lat Pulldown", MeasurementType: "weight_reps"},
	"20000000-0000-0000-0000-000000000014": {Name: "Reverse Lat Pulldown", MeasurementType: "weight_reps"},
	"20000000-0000-0000-0000-000000000015": {Name: "Kneeling Cable Pullover", MeasurementType: "weight_reps"},

	// Legs
	"30000000-0000-0000-0000-000000000001": {Name: "Barbell Squat", MeasurementType: "weight_reps"},
	"30000000-0000-0000-0000-000000000002": {Name: "Front Squat", MeasurementType: "weight_reps"},
	"30000000-0000-0000-0000-000000000003": {Name: "Leg Press", MeasurementType: "weight_reps"},
	"30000000-0000-0000-0000-000000000004": {Name: "Leg Extension", MeasurementType: "weight_reps"},
	"30000000-0000-0000-0000-000000000005": {Name: "Bulgarian Split Squat", MeasurementType: "weight_reps"},
	"30000000-0000-0000-0000-000000000006": {Name: "Walking Lunge", MeasurementType: "weight_reps"},
	"30000000-0000-0000-0000-000000000007": {Name: "Hack Squat", MeasurementType: "weight_reps"},
	"30000000-0000-0000-0000-000000000008": {Name: "Goblet Squat", MeasurementType: "weight_reps"},
	"40000000-0000-0000-0000-000000000001": {Name: "Romanian Deadlift", MeasurementType: "weight_reps"},
	"40000000-0000-0000-0000-000000000002": {Name: "Dumbbell Romanian Deadlift", MeasurementType: "weight_reps"},
	"40000000-0000-0000-0000-000000000003": {Name: "Lying Leg Curl", MeasurementType: "weight_reps"},
	"40000000-0000-0000-0000-000000000004": {Name: "Seated Leg Curl", MeasurementType: "weight_reps"},
	"40000000-0000-0000-0000-000000000005": {Name: "Barbell Hip Thrust", MeasurementType: "weight_reps"},
	"40000000-0000-0000-0000-000000000006": {Name: "Hip Thrust", MeasurementType: "weight_reps"},

	// Shoulders
	"50000000-0000-0000-0000-000000000001": {Name: "Overhead Press", MeasurementType: "weight_reps"},
	"50000000-0000-0000-0000-000000000002": {Name: "Seated Dumbbell Shoulder Press", MeasurementType: "weight_reps"},
	"50000000-0000-0000-0000-000000000003": {Name: "Dumbbell Lateral Raise", MeasurementType: "weight_reps"},
	"50000000-0000-0000-0000-000000000004": {Name: "Cable Lateral Raise", MeasurementType: "weight_reps"},
	"50000000-0000-0000-0000-000000000005": {Name: "Rear Delt Fly", MeasurementType: "weight_reps"},
	"50000000-0000-0000-0000-000000000006": {Name: "Arnold Press", MeasurementType: "weight_reps"},
	"50000000-0000-0000-0000-000000000007": {Name: "Upright Row", MeasurementType: "weight_reps"},
	"50000000-0000-0000-0000-000000000008": {Name: "Military Press", MeasurementType: "weight_reps"},
	"50000000-0000-0000-0000-000000000009": {Name: "Reverse Fly", MeasurementType: "weight_reps"},
	"50000000-0000-0000-0000-000000000010": {Name: "Lateral Raise", MeasurementType: "weight_reps"},

	// Biceps & Triceps
	"60000000-0000-0000-0000-000000000001": {Name: "Barbell Bicep Curl", MeasurementType: "weight_reps"},
	"60000000-0000-0000-0000-000000000002": {Name: "Dumbbell Bicep Curl", MeasurementType: "weight_reps"},
	"60000000-0000-0000-0000-000000000003": {Name: "Hammer Curl", MeasurementType: "weight_reps"},
	"60000000-0000-0000-0000-000000000004": {Name: "Incline Dumbbell Curl", MeasurementType: "weight_reps"},
	"60000000-0000-0000-0000-000000000005": {Name: "Preacher Curl", MeasurementType: "weight_reps"},
	"60000000-0000-0000-0000-000000000006": {Name: "Cable Bicep Curl", MeasurementType: "weight_reps"},
	"60000000-0000-0000-0000-000000000007": {Name: "EZ Bar Curl", MeasurementType: "weight_reps"},
	"60000000-0000-0000-0000-000000000008": {Name: "Reverse Curl", MeasurementType: "weight_reps"},
	"60000000-0000-0000-0000-000000000009": {Name: "Incline Curl", MeasurementType: "weight_reps"},
	"70000000-0000-0000-0000-000000000001": {Name: "Tricep Pushdown", MeasurementType: "weight_reps"},
	"70000000-0000-0000-0000-000000000002": {Name: "Skull Crusher", MeasurementType: "weight_reps"},
	"70000000-0000-0000-0000-000000000003": {Name: "Overhead Tricep Extension", MeasurementType: "weight_reps"},
	"70000000-0000-0000-0000-000000000004": {Name: "Close-Grip Bench Press", MeasurementType: "weight_reps"},
	"70000000-0000-0000-0000-000000000005": {Name: "Tricep Dip", MeasurementType: "bodyweight_reps"},
	"70000000-0000-0000-0000-000000000006": {Name: "Dip", MeasurementType: "bodyweight_reps"},
	"70000000-0000-0000-0000-000000000007": {Name: "EZ Bar Tricep Extension", MeasurementType: "weight_reps"},
	"70000000-0000-0000-0000-000000000008": {Name: "Cable Tricep Kickback", MeasurementType: "weight_reps"},

	// Calves
	"90000000-0000-0000-0000-000000000001": {Name: "Standing Calf Raise", MeasurementType: "weight_reps"},
	"90000000-0000-0000-0000-000000000002": {Name: "Seated Calf Raise", MeasurementType: "weight_reps"},
	"90000000-0000-0000-0000-000000000003": {Name: "Calf Raise", MeasurementType: "weight_reps"},
}

func LookupCanonicalExercise(id uuid.UUID) (CanonicalExerciseInfo, bool) {
	info, ok := canonicalExercisesByID[id.String()]
	return info, ok
}

func NormalizeMeasurementType(raw string) string {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case "weight_reps":
		return "weight_reps"
	case "bodyweight_reps", "reps_only":
		return "bodyweight_reps"
	case "duration", "time", "time_only":
		return "duration"
	case "distance_duration", "cardio", "distance_time", "time_distance":
		return "distance_duration"
	default:
		return ""
	}
}

func ResolveExerciseMeta(id uuid.UUID, providedName, providedMeasurementType string) (string, string) {
	name := strings.TrimSpace(providedName)
	mt := NormalizeMeasurementType(providedMeasurementType)

	if canon, ok := LookupCanonicalExercise(id); ok {
		if name == "" || strings.EqualFold(name, "Exercise") {
			name = canon.Name
		}
		if mt == "" {
			// If exercise name explicitly specifies Weighted on a bodyweight UUID, use weight_reps
			if canon.MeasurementType == "bodyweight_reps" && strings.Contains(strings.ToLower(name), "weighted") {
				mt = "weight_reps"
			} else {
				mt = canon.MeasurementType
			}
		}
	}

	if name == "" {
		name = "Exercise"
	}

	if mt == "" {
		lower := strings.ToLower(name)
		switch {
		case strings.Contains(lower, "treadmill") || strings.Contains(lower, "stationary cycling") ||
			strings.Contains(lower, "rowing machine") || strings.Contains(lower, "incline walking") ||
			strings.Contains(lower, "беговая") || strings.Contains(lower, "велотренаж") ||
			strings.Contains(lower, "гребной") || strings.Contains(lower, "ходьба"):
			mt = "distance_duration"
		case strings.Contains(lower, "plank") || strings.Contains(lower, "jump rope") ||
			strings.Contains(lower, "mobility") || strings.Contains(lower, "stretching") ||
			strings.Contains(lower, "планк") || strings.Contains(lower, "скакалк") || strings.Contains(lower, "растяжк"):
			mt = "duration"
		default:
			mt = "weight_reps"
		}
	}

	return name, mt
}
