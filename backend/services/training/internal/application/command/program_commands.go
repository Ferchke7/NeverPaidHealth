package command

import (
	"context"
	"errors"
	"strings"

	"github.com/google/uuid"
	"github.com/neverpaidhealth/backend/services/training/internal/application"
	"github.com/neverpaidhealth/backend/services/training/internal/domain/program"
)

func (h *CreateProgramHandler) findExistingFork(ctx context.Context, userID, sourceID uuid.UUID, names ...string) *program.Program {
	userProgs, err := h.repo.ListByUserID(ctx, userID)
	if err != nil {
		return nil
	}

	// 1. Prefer exact source_program_id match
	if sourceID != uuid.Nil {
		var bestBySource *program.Program
		for _, cand := range userProgs {
			if cand.UserID() != userID {
				continue
			}
			if cand.SourceProgramID() != nil && *cand.SourceProgramID() == sourceID {
				if bestBySource == nil || cand.UpdatedAt().After(bestBySource.UpdatedAt()) ||
					(cand.UpdatedAt().Equal(bestBySource.UpdatedAt()) && cand.CreatedAt().After(bestBySource.CreatedAt())) {
					bestBySource = cand
				}
			}
		}
		if bestBySource != nil {
			return bestBySource
		}
	}

	// 2. Fallback to normalized name match
	targets := make(map[string]struct{}, len(names))
	for _, n := range names {
		if norm := strings.ToLower(strings.TrimSpace(n)); norm != "" {
			targets[norm] = struct{}{}
		}
	}
	var best *program.Program
	for _, cand := range userProgs {
		if cand.UserID() != userID {
			continue
		}
		if _, ok := targets[strings.ToLower(strings.TrimSpace(cand.Name()))]; !ok {
			continue
		}
		if best == nil || cand.UpdatedAt().After(best.UpdatedAt()) ||
			(cand.UpdatedAt().Equal(best.UpdatedAt()) && cand.CreatedAt().After(best.CreatedAt())) {
			best = cand
		}
	}
	return best
}

func (h *CreateProgramHandler) repointInstalledProgram(ctx context.Context, userID, oldProgID, newProgID uuid.UUID) {
	if h.userProgRepo == nil || oldProgID == newProgID {
		return
	}
	if installed, err := h.userProgRepo.ListByUserID(ctx, userID); err == nil {
		for _, up := range installed {
			if up.ProgramID() == oldProgID {
				up.SetProgramID(newProgID)
				_ = h.userProgRepo.Save(ctx, up)
			}
		}
	}
}

type ProgramExerciseInput struct {
	ExerciseID    uuid.UUID `json:"exercise_id"`
	ExerciseName  string    `json:"exercise_name"`
	OrderIndex    int       `json:"order_index"`
	TargetSets    int       `json:"target_sets"`
	TargetReps    *int      `json:"target_reps,omitempty"`
	TargetRepsMin *int      `json:"target_reps_min,omitempty"`
	TargetRepsMax *int      `json:"target_reps_max,omitempty"`
	RepsMin       *int      `json:"reps_min,omitempty"`
	RepsMax       *int      `json:"reps_max,omitempty"`
}

type ProgramDayInput struct {
	DayNumber int                    `json:"day_number"`
	Name      string                 `json:"name"`
	Notes     string                 `json:"notes,omitempty"`
	Exercises []ProgramExerciseInput `json:"exercises"`
}

type CreateProgramInput struct {
	ID                *uuid.UUID        `json:"id,omitempty"`
	UserID            uuid.UUID         `json:"user_id"`
	Name              string            `json:"name"`
	Description       string            `json:"description,omitempty"`
	SplitType         string            `json:"split_type"`
	DaysPerWeek       int               `json:"days_per_week"`
	Level             string            `json:"level"`
	IsPublic          *bool             `json:"is_public,omitempty"`
	PreserveRepRanges bool              `json:"preserve_rep_ranges,omitempty"`
	AuthorName        string            `json:"author_name,omitempty"`
	AuthorAvatarURL   string            `json:"author_avatar_url,omitempty"`
	Days              []ProgramDayInput `json:"days"`
}

func resolveProgramExerciseReps(eIn ProgramExerciseInput, prev *program.ProgramExercise, preserveRanges bool) (*int, *int) {
	rMin := cloneIntPtr(eIn.TargetRepsMin)
	if rMin == nil && eIn.RepsMin != nil {
		rMin = cloneIntPtr(eIn.RepsMin)
	}
	rMax := cloneIntPtr(eIn.TargetRepsMax)
	if rMax == nil && eIn.RepsMax != nil {
		rMax = cloneIntPtr(eIn.RepsMax)
	}
	if rMin == nil && rMax == nil && eIn.TargetReps != nil && *eIn.TargetReps > 0 {
		val := *eIn.TargetReps
		rMin = &val
		rMax = &val
	} else if rMin != nil && rMax == nil {
		rMax = cloneIntPtr(rMin)
	} else if rMax != nil && rMin == nil {
		rMin = cloneIntPtr(rMax)
	}
	if rMin != nil && rMax != nil && *rMin > *rMax {
		*rMin, *rMax = *rMax, *rMin
	}

	if prev != nil && prev.TargetRepsMin() != nil && prev.TargetRepsMax() != nil &&
		*prev.TargetRepsMin() < *prev.TargetRepsMax() {
		onlySingle := eIn.TargetRepsMin == nil && eIn.TargetRepsMax == nil &&
			eIn.RepsMin == nil && eIn.RepsMax == nil && eIn.TargetReps != nil
		incomingCollapsed := rMin == nil || (rMax != nil && *rMin == *rMax)
		if (preserveRanges && incomingCollapsed) || onlySingle {
			rMin = cloneIntPtr(prev.TargetRepsMin())
			rMax = cloneIntPtr(prev.TargetRepsMax())
		}
	}
	return rMin, rMax
}

func buildProgramDays(dayInputs []ProgramDayInput, existingDays []*program.ProgramDay, preserveRanges bool) ([]*program.ProgramDay, error) {
	var days []*program.ProgramDay
	for dIdx, dIn := range dayInputs {
		var prevDay *program.ProgramDay
		for _, ed := range existingDays {
			if ed.DayNumber() == dIn.DayNumber {
				prevDay = ed
				break
			}
		}
		if prevDay == nil && dIdx < len(existingDays) {
			prevDay = existingDays[dIdx]
		}

		var exercises []*program.ProgramExercise
		for eIdx, eIn := range dIn.Exercises {
			var prevEx *program.ProgramExercise
			if prevDay != nil {
				for _, pe := range prevDay.Exercises() {
					if pe.ExerciseID() == eIn.ExerciseID && eIn.ExerciseID != uuid.Nil {
						prevEx = pe
						break
					}
				}
				if prevEx == nil {
					norm := strings.ToLower(strings.TrimSpace(eIn.ExerciseName))
					for _, pe := range prevDay.Exercises() {
						if norm != "" && strings.ToLower(strings.TrimSpace(pe.ExerciseName())) == norm {
							prevEx = pe
							break
						}
					}
				}
				if prevEx == nil && eIdx < len(prevDay.Exercises()) && prevDay.Exercises()[eIdx].ExerciseID() == eIn.ExerciseID {
					prevEx = prevDay.Exercises()[eIdx]
				}
			}

			rMin, rMax := resolveProgramExerciseReps(eIn, prevEx, preserveRanges)
			orderIdx := eIn.OrderIndex
			if orderIdx == 0 && eIdx > 0 {
				orderIdx = eIdx
			}
			ex, err := program.NewProgramExercise(
				eIn.ExerciseID,
				eIn.ExerciseName,
				orderIdx,
				eIn.TargetSets,
				rMin,
				rMax,
			)
			if err != nil {
				return nil, err
			}
			exercises = append(exercises, ex)
		}

		notes := dIn.Notes
		if strings.TrimSpace(notes) == "" && prevDay != nil && preserveRanges {
			notes = prevDay.Notes()
		}
		dayNum := dIn.DayNumber
		if dayNum <= 0 {
			dayNum = dIdx + 1
		}
		day, err := program.NewProgramDay(dayNum, dIn.Name, notes, exercises)
		if err != nil {
			return nil, err
		}
		days = append(days, day)
	}
	return days, nil
}

type CreateProgramHandler struct {
	repo         application.ProgramRepo
	userProgRepo application.UserProgramRepo
	clock        application.Clock
}

func NewCreateProgramHandler(repo application.ProgramRepo, clock application.Clock) *CreateProgramHandler {
	return &CreateProgramHandler{repo: repo, clock: clock}
}

func (h *CreateProgramHandler) WithUserProgramRepo(userProgRepo application.UserProgramRepo) *CreateProgramHandler {
	h.userProgRepo = userProgRepo
	return h
}

func (h *CreateProgramHandler) Handle(ctx context.Context, in CreateProgramInput) (*program.Program, error) {
	now := h.clock.Now()

	if in.ID != nil && *in.ID != uuid.Nil {
		existing, err := h.repo.GetByID(ctx, *in.ID)
		if err != nil {
			return nil, err
		}

		// If editing a system or public program owned by another user, reuse or create one personal fork.
		if existing.UserID() != in.UserID {
			if !existing.IsSystem() && !existing.IsPublic() {
				return nil, program.ErrUnauthorizedProgramEdit
			}

			rootSourceID := existing.ID()
			if existing.SourceProgramID() != nil && *existing.SourceProgramID() != uuid.Nil {
				rootSourceID = *existing.SourceProgramID()
			}

			if existingFork := h.findExistingFork(ctx, in.UserID, rootSourceID, existing.Name(), in.Name); existingFork != nil {
				days, err := buildProgramDays(in.Days, existingFork.Days(), in.PreserveRepRanges)
				if err != nil {
					return nil, err
				}
				split := program.SplitType(strings.TrimSpace(in.SplitType))
				if split == "" {
					split = existingFork.SplitType()
				}
				lvl := program.Level(strings.TrimSpace(in.Level))
				if lvl == "" {
					lvl = existingFork.Level()
				}
				desc := in.Description
				if strings.TrimSpace(desc) == "" {
					desc = existingFork.Description()
				}
				effectiveName := in.Name
				if strings.TrimSpace(effectiveName) == "" {
					effectiveName = existingFork.Name()
				}
				if err := existingFork.Update(
					effectiveName,
					desc,
					split,
					in.DaysPerWeek,
					lvl,
					false, // Personal forks are ALWAYS private
					in.AuthorName,
					days,
					now,
				); err != nil {
					return nil, err
				}
				existingFork.SetSourceProgramID(&rootSourceID)
				if in.AuthorAvatarURL != "" {
					existingFork.SetAuthorAvatarURL(in.AuthorAvatarURL)
				}
				if err := h.repo.Save(ctx, existingFork); err != nil {
					return nil, err
				}
				h.repointInstalledProgram(ctx, in.UserID, existing.ID(), existingFork.ID())
				return existingFork, nil
			}

			days, err := buildProgramDays(in.Days, existing.Days(), in.PreserveRepRanges)
			if err != nil {
				return nil, err
			}
			split := program.SplitType(strings.TrimSpace(in.SplitType))
			if split == "" {
				split = existing.SplitType()
			}
			lvl := program.Level(strings.TrimSpace(in.Level))
			if lvl == "" {
				lvl = existing.Level()
			}
			desc := in.Description
			if strings.TrimSpace(desc) == "" {
				desc = existing.Description()
			}
			forkName := in.Name
			if strings.TrimSpace(forkName) == "" {
				forkName = existing.Name()
			}

			forked, err := program.NewProgram(
				in.UserID,
				forkName,
				desc,
				split,
				in.DaysPerWeek,
				lvl,
				false, // Personal fork is ALWAYS private
				in.AuthorName,
				days,
				now,
			)
			if err != nil {
				return nil, err
			}
			forked.SetSourceProgramID(&rootSourceID)
			if in.AuthorAvatarURL != "" {
				forked.SetAuthorAvatarURL(in.AuthorAvatarURL)
			}
			if err := h.repo.Save(ctx, forked); err != nil {
				return nil, err
			}
			h.repointInstalledProgram(ctx, in.UserID, existing.ID(), forked.ID())
			return forked, nil
		}

		days, err := buildProgramDays(in.Days, existing.Days(), in.PreserveRepRanges)
		if err != nil {
			return nil, err
		}

		effectiveSplit := existing.SplitType()
		if strings.TrimSpace(in.SplitType) != "" {
			effectiveSplit = program.SplitType(strings.TrimSpace(in.SplitType))
		}
		effectiveLevel := existing.Level()
		if strings.TrimSpace(in.Level) != "" {
			effectiveLevel = program.Level(strings.TrimSpace(in.Level))
		}
		effectiveIsPublic := existing.IsPublic()
		if existing.SourceProgramID() != nil {
			// Personal forks remain private on PUT updates
			effectiveIsPublic = false
		} else if in.IsPublic != nil {
			effectiveIsPublic = *in.IsPublic
		}
		effectiveDesc := existing.Description()
		if strings.TrimSpace(in.Description) != "" {
			effectiveDesc = in.Description
		}
		effectiveName := in.Name
		if strings.TrimSpace(effectiveName) == "" {
			effectiveName = existing.Name()
		}

		err = existing.Update(
			effectiveName,
			effectiveDesc,
			effectiveSplit,
			in.DaysPerWeek,
			effectiveLevel,
			effectiveIsPublic,
			in.AuthorName,
			days,
			now,
		)
		if err != nil {
			return nil, err
		}
		if in.AuthorAvatarURL != "" {
			existing.SetAuthorAvatarURL(in.AuthorAvatarURL)
		}

		if err := h.repo.Save(ctx, existing); err != nil {
			return nil, err
		}
		return existing, nil
	}

	days, err := buildProgramDays(in.Days, nil, false)
	if err != nil {
		return nil, err
	}
	isPublic := false
	if in.IsPublic != nil {
		isPublic = *in.IsPublic
	}

	prog, err := program.NewProgram(
		in.UserID,
		in.Name,
		in.Description,
		program.SplitType(in.SplitType),
		in.DaysPerWeek,
		program.Level(in.Level),
		isPublic,
		in.AuthorName,
		days,
		now,
	)
	if err != nil {
		return nil, err
	}
	if in.AuthorAvatarURL != "" {
		prog.SetAuthorAvatarURL(in.AuthorAvatarURL)
	}

	if err := h.repo.Save(ctx, prog); err != nil {
		return nil, err
	}
	return prog, nil
}

type PublishProgramHandler struct {
	repo  application.ProgramRepo
	clock application.Clock
}

func NewPublishProgramHandler(repo application.ProgramRepo, clock application.Clock) *PublishProgramHandler {
	return &PublishProgramHandler{repo: repo, clock: clock}
}

func (h *PublishProgramHandler) Handle(ctx context.Context, userID uuid.UUID, programID uuid.UUID, isPublic bool) error {
	prog, err := h.repo.GetByID(ctx, programID)
	if err != nil {
		return err
	}
	if prog.UserID() != userID {
		return program.ErrUnauthorizedProgramEdit
	}

	prog.SetPublic(isPublic, h.clock.Now())
	return h.repo.Save(ctx, prog)
}

type InstallProgramInput struct {
	UserID    uuid.UUID `json:"user_id"`
	ProgramID uuid.UUID `json:"program_id"`
	SetActive bool      `json:"set_active"`
}

type InstallProgramHandler struct {
	progRepo     application.ProgramRepo
	userProgRepo application.UserProgramRepo
	clock        application.Clock
}

func NewInstallProgramHandler(
	progRepo application.ProgramRepo,
	userProgRepo application.UserProgramRepo,
	clock application.Clock,
) *InstallProgramHandler {
	return &InstallProgramHandler{
		progRepo:     progRepo,
		userProgRepo: userProgRepo,
		clock:        clock,
	}
}

func (h *InstallProgramHandler) Handle(ctx context.Context, in InstallProgramInput) (*program.UserProgram, error) {
	prog, err := h.progRepo.GetByID(ctx, in.ProgramID)
	if err != nil {
		return nil, err
	}

	if existingList, err := h.userProgRepo.ListByUserID(ctx, in.UserID); err == nil {
		for _, up := range existingList {
			if up.ProgramID() == prog.ID() {
				if in.SetActive {
					up.SetActive(true)
					_ = h.userProgRepo.SetActive(ctx, in.UserID, up.ID())
				}
				_ = h.userProgRepo.Save(ctx, up)
				return up, nil
			}
		}
	}

	prog.IncrementInstalls()
	_ = h.progRepo.Save(ctx, prog)

	now := h.clock.Now()
	up := program.NewUserProgram(in.UserID, prog.ID(), prog.Name(), in.SetActive, now)

	if in.SetActive {
		_ = h.userProgRepo.SetActive(ctx, in.UserID, up.ID())
	}

	if err := h.userProgRepo.Save(ctx, up); err != nil {
		return nil, err
	}

	return up, nil
}

var ErrInvalidDayIndex = errors.New("day_index is out of bounds for active program")

type SetActiveProgramHandler struct {
	userProgRepo application.UserProgramRepo
	progRepo     application.ProgramRepo
}

func NewSetActiveProgramHandler(userProgRepo application.UserProgramRepo) *SetActiveProgramHandler {
	return &SetActiveProgramHandler{userProgRepo: userProgRepo}
}

func (h *SetActiveProgramHandler) WithProgramRepo(progRepo application.ProgramRepo) *SetActiveProgramHandler {
	h.progRepo = progRepo
	return h
}

func (h *SetActiveProgramHandler) Handle(ctx context.Context, userID uuid.UUID, userProgramID uuid.UUID) error {
	return h.userProgRepo.SetActive(ctx, userID, userProgramID)
}

func (h *SetActiveProgramHandler) Deactivate(ctx context.Context, userID uuid.UUID) error {
	return h.userProgRepo.SetActive(ctx, userID, uuid.Nil)
}

func (h *SetActiveProgramHandler) SetDayIndex(ctx context.Context, userID uuid.UUID, dayIndex int) (*program.UserProgram, *program.Program, error) {
	if dayIndex < 0 {
		return nil, nil, ErrInvalidDayIndex
	}
	up, err := h.userProgRepo.GetActive(ctx, userID)
	if err != nil {
		return nil, nil, err
	}
	if up == nil {
		return nil, nil, program.ErrUserProgramNotFound
	}

	var prog *program.Program
	if h.progRepo != nil {
		prog, _ = h.progRepo.GetByID(ctx, up.ProgramID())
		if prog != nil && len(prog.Days()) > 0 && dayIndex >= len(prog.Days()) {
			return nil, nil, ErrInvalidDayIndex
		}
	}

	up.SetCurrentDayIndex(dayIndex)
	if err := h.userProgRepo.Save(ctx, up); err != nil {
		return nil, nil, err
	}
	return up, prog, nil
}

func (h *SetActiveProgramHandler) AdvanceDay(ctx context.Context, userID uuid.UUID) (*program.UserProgram, *program.Program, error) {
	up, err := h.userProgRepo.GetActive(ctx, userID)
	if err != nil {
		return nil, nil, err
	}
	if up == nil {
		return nil, nil, program.ErrUserProgramNotFound
	}

	var prog *program.Program
	totalDays := 0
	if h.progRepo != nil {
		prog, _ = h.progRepo.GetByID(ctx, up.ProgramID())
		if prog != nil {
			totalDays = len(prog.Days())
			if totalDays <= 0 {
				totalDays = prog.DaysPerWeek()
			}
		}
	}
	if totalDays <= 0 {
		totalDays = 1
	}

	up.AdvanceDay(totalDays)
	if err := h.userProgRepo.Save(ctx, up); err != nil {
		return nil, nil, err
	}
	return up, prog, nil
}

type DeleteProgramHandler struct {
	repo application.ProgramRepo
}

func NewDeleteProgramHandler(repo application.ProgramRepo) *DeleteProgramHandler {
	return &DeleteProgramHandler{repo: repo}
}

func (h *DeleteProgramHandler) Handle(ctx context.Context, userID uuid.UUID, id uuid.UUID) error {
	prog, err := h.repo.GetByID(ctx, id)
	if err != nil {
		return err
	}
	if prog.UserID() != userID {
		return program.ErrUnauthorizedProgramEdit
	}
	return h.repo.Delete(ctx, id)
}
