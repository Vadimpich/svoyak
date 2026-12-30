package main

import (
	"errors"
	"maps"
	"slices"
	"time"
)

const roulette = "roulette"
const wheelDuration = 7 * time.Second

type wheelBet struct {
	Color string `json:"color"`
	Stake int    `json:"stake"`
}

func wheelColor(n int) string {
	switch n {
	case 0:
		return "zero"
	case 1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36:
		return "red"
	default:
		return "black"
	}
}

func (e *specialEvent) wheelView(role string) eventView {
	v := e.eventView
	v.Bets = maps.Clone(e.Bets)
	if e.Stage == "spinning" {
		v.Remaining = max(0, time.Until(e.expires).Milliseconds())
	}
	// Only the TV needs the destination pocket during the animation.
	if e.Stage == "result" || (role == "tv" && e.Stage == "spinning") {
		n := e.pocket
		v.Number = &n
	}
	return v
}

func (r *Room) wheelAction(role string, c Command, now time.Time, draw func(int) int) error {
	e := r.event
	if e.Stage != "betting" {
		return invalidEvent
	}
	if role == "host" {
		switch c.Action {
		case "skipEvent":
			r.phase, r.event = "board", nil
		case "spinWheel":
			if len(e.Bets) == 0 {
				return errors.New("Пока нет ставок")
			}
			e.Stage = "spinning"
			e.pocket = draw(37)
			e.expires = now.Add(wheelDuration)
		default:
			return invalidEvent
		}
		return nil
	}
	if c.Action != "wheelBet" || !slices.Contains(e.Eligible, role) {
		return invalidEvent
	}
	if c.Stake == 0 && c.Color == "" {
		delete(e.Bets, role)
		return nil
	}
	if c.Color != "red" && c.Color != "black" && c.Color != "zero" {
		return invalidEvent
	}
	score := r.player(role).Score
	if c.Stake < 1 || c.Stake > score {
		return errors.New("Ставка должна быть в пределах вашего счёта")
	}
	// Preserve exact integer scores on JavaScript clients even after repeated wins.
	if int64(c.Stake) > ((1<<53)-1-int64(score))/35 {
		return errors.New("Слишком большая ставка")
	}
	e.Bets[role] = wheelBet{c.Color, c.Stake}
	return nil
}

func (r *Room) payWheel() {
	e := r.event
	e.Stage = "result"
	e.Outcome = wheelColor(e.pocket)
	for _, id := range e.Eligible {
		bet, ok := e.Bets[id]
		if !ok {
			continue
		}
		delta := -bet.Stake
		if bet.Color == e.Outcome {
			delta = bet.Stake
			if e.pocket == 0 {
				delta *= 35
			}
		}
		r.award(id, delta)
	}
}
