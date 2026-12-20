package query

import (
	"context"
	"math"
	"time"

	"github.com/google/uuid"
	"github.com/neverpaidhealth/backend/services/body/internal/application"
	"github.com/neverpaidhealth/backend/services/body/internal/domain/body"
)

type BodyQueriesHandler struct {
	repo application.BodyLogRepo
}

func NewBodyQueriesHandler(repo application.BodyLogRepo) *BodyQueriesHandler {
	return &BodyQueriesHandler{repo: repo}
}

func (h *BodyQueriesHandler) ListLogs(ctx context.Context, userID uuid.UUID, fromDate, toDate string) ([]*body.BodyLog, error) {
	if fromDate != "" || toDate != "" {
		if fromDate == "" {
			fromDate = "0001-01-01"
		}
		if toDate == "" {
			toDate = "9999-12-31"
		}
		return h.repo.ListRange(ctx, userID, fromDate, toDate)
	}
	return h.repo.ListAll(ctx, userID)
}

func calendarDeltaKg(points []body.TrendPoint, latestDateStr string, days int) *float64 {
	if len(points) < 2 {
		return nil
	}
	latestDate, err := time.Parse("2006-01-02", latestDateStr)
	if err != nil {
		return nil
	}
	targetDateStr := latestDate.AddDate(0, 0, -days).Format("2006-01-02")

	var ref *body.TrendPoint
	for i := 0; i < len(points)-1; i++ {
		if points[i].Date <= targetDateStr {
			ref = &points[i]
		} else {
			break
		}
	}
	if ref == nil {
		return nil
	}
	delta := math.Round((points[len(points)-1].WeightKg-ref.WeightKg)*10.0) / 10.0
	return &delta
}

func (h *BodyQueriesHandler) GetTrend(ctx context.Context, userID uuid.UUID) (*body.TrendResult, error) {
	logs, err := h.repo.ListAll(ctx, userID)
	if err != nil {
		return nil, err
	}

	if len(logs) == 0 {
		return &body.TrendResult{
			CurrentWeightKg: 0,
			Current7DaySMA:  0,
			TrendPoints:     make([]body.TrendPoint, 0),
		}, nil
	}

	var weights []float64
	var points []body.TrendPoint

	for _, l := range logs {
		wKg := l.Weight().Kg()
		weights = append(weights, wKg)
		sma := body.Calculate7DaySMA(weights)

		points = append(points, body.TrendPoint{
			Date:      l.LogDate(),
			WeightKg:  wKg,
			SMA7DayKg: sma,
		})
	}

	lastPoint := points[len(points)-1]
	currentWeight := lastPoint.WeightKg
	currentSMA := lastPoint.SMA7DayKg

	return &body.TrendResult{
		CurrentWeightKg: currentWeight,
		Current7DaySMA:  currentSMA,
		Delta7DayKg:     calendarDeltaKg(points, lastPoint.Date, 7),
		Delta30DayKg:    calendarDeltaKg(points, lastPoint.Date, 30),
		Delta90DayKg:    calendarDeltaKg(points, lastPoint.Date, 90),
		TrendPoints:     points,
	}, nil
}
