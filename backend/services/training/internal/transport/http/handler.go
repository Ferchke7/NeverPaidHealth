package http

import (
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/neverpaidhealth/backend/pkg/httpx"
	"github.com/neverpaidhealth/backend/services/training/internal/adapters/postgres"
	"github.com/neverpaidhealth/backend/services/training/internal/application/command"
	"github.com/neverpaidhealth/backend/services/training/internal/application/query"
)

type Handler struct {
	startWorkoutCmd     *command.StartWorkoutHandler
	updateWorkoutCmd    *command.UpdateActiveWorkoutHandler
	addExerciseCmd      *command.AddExerciseHandler
	logSetCmd           *command.LogSetHandler
	updateSetCmd        *command.UpdateSetHandler
	finishWorkoutCmd    *command.FinishWorkoutHandler
	createRoutineCmd    *command.CreateRoutineHandler
	updateRoutineCmd    *command.UpdateRoutineHandler
	deleteRoutineCmd    *command.DeleteRoutineHandler
	reorderRoutinesCmd  *command.ReorderRoutinesHandler
	deleteWorkoutCmd    *command.DeleteWorkoutHandler
	createProgramCmd    *command.CreateProgramHandler
	publishProgramCmd   *command.PublishProgramHandler
	installProgramCmd   *command.InstallProgramHandler
	setActiveProgramCmd *command.SetActiveProgramHandler
	deleteProgramCmd    *command.DeleteProgramHandler
	queries             *query.TrainingQueriesHandler
	programQueries      *query.ProgramQueriesHandler
	communityRepo       *postgres.CommunityRepository
}

func NewHandler(
	startWorkout *command.StartWorkoutHandler,
	updateWorkout *command.UpdateActiveWorkoutHandler,
	addExercise *command.AddExerciseHandler,
	logSet *command.LogSetHandler,
	updateSet *command.UpdateSetHandler,
	finishWorkout *command.FinishWorkoutHandler,
	createRoutine *command.CreateRoutineHandler,
	updateRoutine *command.UpdateRoutineHandler,
	deleteRoutine *command.DeleteRoutineHandler,
	deleteWorkout *command.DeleteWorkoutHandler,
	createProgram *command.CreateProgramHandler,
	publishProgram *command.PublishProgramHandler,
	installProgram *command.InstallProgramHandler,
	setActiveProgram *command.SetActiveProgramHandler,
	deleteProgram *command.DeleteProgramHandler,
	queries *query.TrainingQueriesHandler,
	programQueries *query.ProgramQueriesHandler,
	communityRepo *postgres.CommunityRepository,
) *Handler {
	return &Handler{
		startWorkoutCmd:     startWorkout,
		updateWorkoutCmd:    updateWorkout,
		addExerciseCmd:      addExercise,
		logSetCmd:           logSet,
		updateSetCmd:        updateSet,
		finishWorkoutCmd:    finishWorkout,
		createRoutineCmd:    createRoutine,
		updateRoutineCmd:    updateRoutine,
		deleteRoutineCmd:    deleteRoutine,
		deleteWorkoutCmd:    deleteWorkout,
		createProgramCmd:    createProgram,
		publishProgramCmd:   publishProgram,
		installProgramCmd:   installProgram,
		setActiveProgramCmd: setActiveProgram,
		deleteProgramCmd:    deleteProgram,
		queries:             queries,
		programQueries:      programQueries,
		communityRepo:       communityRepo,
	}
}

func (h *Handler) WithReorderRoutines(cmd *command.ReorderRoutinesHandler) *Handler {
	h.reorderRoutinesCmd = cmd
	return h
}

func (h *Handler) Routes() http.Handler {
	r := chi.NewRouter()

	r.Use(httpx.ExtractUserHeaderMiddleware)

	// Programs & Multi-Day Splits
	r.Get("/programs", httpx.RequireAuth(h.handleListPrograms))
	r.Post("/programs", httpx.RequireAuth(h.handleCreateProgram))

	// Active Program Selection, Day Progression & Deactivation
	r.Get("/programs/active", httpx.RequireAuth(h.handleGetActiveProgram))
	r.Post("/programs/active", httpx.RequireAuth(h.handleSetActiveProgram))
	r.Delete("/programs/active", httpx.RequireAuth(h.handleDeactivateActiveProgram))
	r.Put("/programs/active/day", httpx.RequireAuth(h.handleSetActiveProgramDay))
	r.Post("/programs/active/advance", httpx.RequireAuth(h.handleAdvanceActiveProgramDay))

	r.Get("/programs/user/active", httpx.RequireAuth(h.handleGetActiveProgram))
	r.Post("/programs/user/active", httpx.RequireAuth(h.handleSetActiveProgram))
	r.Delete("/programs/user/active", httpx.RequireAuth(h.handleDeactivateActiveProgram))
	r.Put("/programs/user/active/day", httpx.RequireAuth(h.handleSetActiveProgramDay))
	r.Post("/programs/user/active/advance", httpx.RequireAuth(h.handleAdvanceActiveProgramDay))

	r.Get("/programs/user/installed", httpx.RequireAuth(h.handleListInstalledPrograms))
	r.Get("/programs/{id}", httpx.RequireAuth(h.handleGetProgramByID))
	r.Put("/programs/{id}", httpx.RequireAuth(h.handleUpdateProgram))
	r.Delete("/programs/{id}", httpx.RequireAuth(h.handleDeleteProgram))
	r.Post("/programs/{id}/publish", httpx.RequireAuth(h.handlePublishProgram))
	r.Post("/programs/{id}/install", httpx.RequireAuth(h.handleInstallProgram))

	// Program Likes (Instagram-style hearts)
	r.Get("/programs/{id}/like", httpx.RequireAuth(h.handleGetProgramLikeStatus))
	r.Post("/programs/{id}/like", httpx.RequireAuth(h.handleToggleProgramLike))

	// Program Reviews & Ratings
	r.Get("/programs/{id}/reviews", httpx.RequireAuth(h.handleListProgramReviews))
	r.Post("/programs/{id}/reviews", httpx.RequireAuth(h.handleSaveProgramReview))
	r.Delete("/programs/{id}/reviews/{reviewId}", httpx.RequireAuth(h.handleDeleteProgramReview))

	// Program Discussion Forum (Habr-style nested threads)
	r.Get("/programs/{id}/comments", httpx.RequireAuth(h.handleListProgramComments))
	r.Post("/programs/{id}/comments", httpx.RequireAuth(h.handleCreateProgramComment))
	r.Post("/programs/{id}/comments/{commentId}/upvote", httpx.RequireAuth(h.handleToggleCommentUpvote))
	r.Delete("/programs/{id}/comments/{commentId}", httpx.RequireAuth(h.handleDeleteProgramComment))

	// Feedback & Bug Reports
	r.Get("/feedback", httpx.RequireAuth(h.handleListFeedback))
	r.Post("/feedback", httpx.RequireAuth(h.handleCreateFeedback))
	r.Post("/feedback/{id}/upvote", httpx.RequireAuth(h.handleToggleFeedbackUpvote))
	r.Delete("/feedback/{id}", httpx.RequireAuth(h.handleDeleteFeedback))

	// Platform & Users Statistics
	r.Get("/platform/stats", httpx.RequireAuth(h.handleGetPlatformStats))
	r.Get("/athletes/{id}", httpx.RequireAuth(h.handleGetAthleteProfile))

	// Routines
	r.Get("/routines", httpx.RequireAuth(h.handleListRoutines))
	r.Post("/routines", httpx.RequireAuth(h.handleCreateRoutine))
	r.Put("/routines/reorder", httpx.RequireAuth(h.handleReorderRoutines))
	r.Get("/routines/{id}", httpx.RequireAuth(h.handleGetRoutineByID))
	r.Put("/routines/{id}", httpx.RequireAuth(h.handleUpdateRoutine))
	r.Delete("/routines/{id}", httpx.RequireAuth(h.handleDeleteRoutine))

	// Workouts
	r.Get("/workouts", httpx.RequireAuth(h.handleListWorkouts))
	r.Post("/workouts", httpx.RequireAuth(h.handleStartWorkout))
	r.Get("/workouts/active", httpx.RequireAuth(h.handleGetActiveWorkout))
	r.Get("/workouts/previous", httpx.RequireAuth(h.handleGetPreviousSets))
	r.Get("/workouts/{id}", httpx.RequireAuth(h.handleGetWorkoutByID))
	r.Put("/workouts/{id}", httpx.RequireAuth(h.handleUpdateActiveWorkout))
	r.Delete("/workouts/{id}", httpx.RequireAuth(h.handleCancelWorkout))
	r.Post("/workouts/{id}/cancel", httpx.RequireAuth(h.handleCancelWorkout))
	r.Post("/workouts/{id}/discard", httpx.RequireAuth(h.handleCancelWorkout))
	r.Post("/workouts/{id}/finish", httpx.RequireAuth(h.handleFinishWorkout))
	r.Post("/workouts/{id}/exercises", httpx.RequireAuth(h.handleAddExercise))
	r.Post("/workouts/{id}/exercises/{exerciseId}/sets", httpx.RequireAuth(h.handleLogSet))
	r.Put("/workouts/{id}/sets/{setId}", httpx.RequireAuth(h.handleUpdateSet))
	r.Delete("/workouts/{id}/sets/{setId}", httpx.RequireAuth(h.handleDeleteSet))

	return r
}
