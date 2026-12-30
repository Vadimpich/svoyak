package main

import (
	"errors"
	"math/rand/v2"
	"slices"
	"time"
)

const (
	curse = "curse"
	bomb  = "bomb"
	king  = "king"
	swap  = "swap"
	chair = "chair"
	tax   = "tax"
)

var curses = []string{
	"Отвечайте шёпотом",
	"Закройте глаза перед ответом",
	"Произнесите ответ в форме вопроса",
	"Говорите голосом робота",
	"Начните со слов «Я, конечно, не эксперт, но…»",
}
var prizes = []int{100, 300, 600}

func (r *Room) remainingCards() []int {
	var cards []int
	for i, q := range r.bank.Questions {
		if q.Round == r.round && !r.used[i] && (q.SI == nil || (!q.SI.Final && q.SI.Kind == "")) {
			cards = append(cards, i)
		}
	}
	return cards
}

func (r *Room) seats() []string {
	var ids []string
	for _, p := range r.players {
		if p.Online {
			ids = append(ids, p.ID)
		}
	}
	return ids
}

func (r *Room) candidates(kind string, seats []string) []string {
	var ids []string
	for _, id := range seats {
		score := r.player(id).Score
		if (kind == casino || kind == roulette) && score < 1 {
			continue
		}
		if kind == king || kind == tax {
			if len(ids) > 0 {
				best := r.player(ids[0]).Score
				if score < best {
					continue
				}
				if score > best {
					ids = nil
				}
			}
		}
		ids = append(ids, id)
	}
	return ids
}

func (r *Room) unavailable(kind string, seats []string) string {
	if len(seats) == 0 {
		return "Нужен игрок в сети"
	}
	switch kind {
	case pig, king, tax, swap, bomb:
		if len(seats) < 2 {
			return "Нужны два игрока в сети"
		}
	}
	switch kind {
	case pig, king, curse:
		if len(r.remainingCards()) == 0 {
			return "Нет обычных вопросов в раунде"
		}
	case casino, roulette:
		if len(r.candidates(kind, seats)) == 0 {
			return "Нужен положительный счёт"
		}
	case tax:
		if r.player(r.candidates(kind, seats)[0]).Score < 4 {
			return "У лидера должно быть хотя бы 4 балла"
		}
	case chair:
		if len(r.remainingCards()) < 3 {
			return "В раунде осталось меньше трёх вопросов"
		}
	case bomb:
		if len(r.remainingCards()) < 2 {
			return "Нужны два вопроса в раунде"
		}
	}
	return ""
}

func (r *Room) launchEvent(kind string, now time.Time, draw func(int) int) error {
	if r.phase != "board" || !slices.Contains(modeNames, kind) {
		return invalidEvent
	}
	seats := r.seats()
	if reason := r.unavailable(kind, seats); reason != "" {
		return errors.New(reason)
	}
	r.beginEvent(kind, seats, now, draw)
	return nil
}

func (r *Room) intro(e *specialEvent, draw func(int) int) {
	e.Stage = "intro"
	e.expires = time.Time{}
	switch e.Kind {
	case curse:
		e.Rule = curses[draw(len(curses))]
	case bomb:
		e.fuse = time.Duration(12+draw(14)) * time.Second
	case tax:
		e.Amount = r.player(e.Actor).Score / 4
	case chair:
		e.Step = 1
	}
}

func (r *Room) eventCard(draw func(int) int) {
	e := r.event
	cards := r.remainingCards()
	idx := cards[draw(len(cards))]
	e.Stage = "question"
	e.Outcome = ""
	e.expires = time.Time{}
	e.Amount = r.bank.Questions[idx].Points
	if e.Kind == chair {
		e.Amount = prizes[e.Step-1]
	}
	r.startQuestion(idx)
}

func (r *Room) canRespond(id string) bool {
	e := r.event
	if e == nil {
		return true
	}
	if e.Kind == king {
		return slices.Contains(e.seats, id)
	}
	if e.Kind == pig {
		return id == e.Target
	}
	return id == e.Actor
}

// A fresh list per settlement keeps previously queued websocket views immutable.
func (r *Room) award(id string, delta int) {
	r.player(id).Score += delta
	r.event.Changes = append(r.event.Changes, scoreChange{id, delta})
}

func (r *Room) distribute(amount int, outcome string) {
	e := r.event
	e.Stage, e.Outcome = "result", outcome
	e.Delta = -amount
	r.award(e.Actor, -amount)
	n := len(e.seats) - 1
	rest := amount % n
	for _, id := range e.seats {
		if id == e.Actor {
			continue
		}
		share := amount / n
		if rest > 0 {
			share++
			rest--
		}
		if share > 0 {
			r.award(id, share)
		}
	}
}

func (r *Room) eventVerdict(action string) {
	e := r.event
	correct := action == "right"
	e.expires = time.Time{}
	defer func() { r.winner = ""; r.reveal() }()
	if action == "show" {
		if e.Kind == chair && e.Pot > 0 {
			r.settleEvent("banked", e.Pot)
		} else {
			r.settleEvent("void", 0)
		}
		return
	}
	switch e.Kind {
	case pig:
		if correct {
			r.settleEvent("right", -e.Amount)
		} else if action == "noAnswer" {
			r.settleEvent("missed", e.Amount)
		} else {
			r.settleEvent("wrong", e.Amount)
		}
	case curse:
		if correct {
			r.settleEvent("lifted", e.Amount)
		} else {
			r.settleEvent("cursed", -e.Amount)
		}
	case king:
		if action == "noAnswer" {
			r.settleEvent("void", 0)
		} else if correct == (r.winner == e.Actor) {
			r.settleEvent("defended", e.Amount)
		} else {
			r.distribute(100*(len(e.seats)-1), "toppled")
		}
	case chair:
		if !correct {
			r.settleEvent("burned", 0)
			return
		}
		e.Pot = e.Amount
		if e.Step == 3 {
			r.settleEvent("banked", e.Pot)
		} else {
			e.Stage = "roundResult"
			e.Outcome = "earned"
		}
	case bomb:
		if action == "noAnswer" {
			r.settleEvent("exploded", -500)
			return
		}
		if len(r.remainingCards()) < 2 {
			if correct {
				r.settleEvent("defused", 0)
			} else {
				r.settleEvent("exploded", -500)
			}
			return
		}
		e.Stage = "roundResult"
		e.Outcome = "held"
		if correct {
			start := slices.Index(e.seats, e.Actor)
			for i := 1; i < len(e.seats); i++ {
				id := e.seats[(start+i)%len(e.seats)]
				if r.player(id).Online {
					e.Actor = id
					e.Outcome = "passed"
					break
				}
			}
		}
	}
}

func (r *Room) continueSeries(now time.Time) {
	e := r.event
	r.used[r.current] = true
	r.current = -1
	r.blocked = nil
	if e.Kind == bomb {
		r.eventCard(rand.IntN)
		return
	}
	r.phase = "event"
	e.Stage = "choice"
	e.Outcome = ""
	e.expires = now.Add(offerTime)
}

// Demos use a separate game with a built-in bank. The host can play every seat.
func (r *Room) startDemo(kind string) error {
	if !slices.Contains(modeNames, kind) || (r.phase != "board" && r.phase != "lobby") {
		return invalidEvent
	}
	d := newRoom(r.code)
	d.players = []*Player{{ID: "demo1", Name: "Маша", Score: 1200, Online: true}, {ID: "demo2", Name: "Коля", Score: 800, Online: true}, {ID: "demo3", Name: "Лена", Score: 300, Online: true}}
	d.phase = "board"
	d.round = d.bank.Questions[0].Round
	d.planEvents(rand.IntN)
	if err := d.launchEvent(kind, time.Now(), rand.IntN); err != nil {
		return err
	}
	d.epoch = r.epoch + 1
	r.preview = d
	r.epoch = d.epoch
	return nil
}

func (r *Room) demoAction(role string, c Command) error {
	d := r.preview
	if role != "host" || c.Epoch != d.epoch {
		return invalidEvent
	}
	if c.Action == "exitDemo" {
		r.preview = nil
		r.epoch = d.epoch + 1
		return nil
	}
	if c.Action == "acceptEvent" || c.Action == "cashOut" || c.Action == "continue" {
		role = d.event.Actor
	}
	if c.Action == "buzz" || c.Action == "wheelBet" {
		role = c.ID
		if d.player(role) == nil {
			return invalidEvent
		}
	}
	if err := d.apply(role, c); err != nil {
		return err
	}
	r.epoch = d.epoch
	if d.event == nil {
		r.preview = nil
	}
	return nil
}
