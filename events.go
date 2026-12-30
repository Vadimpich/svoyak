package main

import (
	"errors"
	"math/rand/v2"
	"slices"
	"time"
)

const (
	cat       = "cat"
	casino    = "casino"
	pig       = "pig"
	offerTime = 20 * time.Second
)

var modeNames = []string{cat, casino, roulette, pig, curse, bomb, king, swap, chair, tax}
var invalidEvent = errors.New("Это действие сейчас недоступно")

// Only eventView is sent over the wire. Pending outcomes stay private until reveal.
type scoreChange struct {
	ID    string `json:"id"`
	Delta int    `json:"delta"`
}
type eventView struct {
	Bets      map[string]wheelBet `json:"bets,omitempty"`
	Number    *int                `json:"number,omitempty"`
	Eligible  []string            `json:"eligible,omitempty"`
	Rule      string              `json:"rule,omitempty"`
	Step      int                 `json:"step,omitempty"`
	Pot       int                 `json:"pot,omitempty"`
	Changes   []scoreChange       `json:"changes,omitempty"`
	ID        string              `json:"id"`
	Kind      string              `json:"kind"`
	Stage     string              `json:"stage"`
	Actor     string              `json:"actor"`
	Target    string              `json:"target,omitempty"`
	Topic     string              `json:"topic,omitempty"`
	Amount    int                 `json:"amount,omitempty"`
	Limit     int                 `json:"limit,omitempty"`
	Remaining int64               `json:"remainingMs,omitempty"`
	Targets   []string            `json:"targets,omitempty"`
	Topics    []string            `json:"topics,omitempty"`
	Outcome   string              `json:"outcome,omitempty"`
	Delta     int                 `json:"delta"` // signed change for actor, inverse for target
}

type specialEvent struct {
	eventView
	pocket   int
	expires  time.Time
	seats    []string
	card     int
	pending  string
	delta    int
	neighbor string
	fuse     time.Duration
}

type eventSeries struct {
	ordinary         int
	slots            map[int]bool
	turns            map[string]int
	seen             []string
	last, lastTarget string
}

func (r *Room) planEvents(draw func(int) int) {
	r.series = eventSeries{slots: map[int]bool{}, turns: map[string]int{}}
	for start := 2; start < len(r.bank.Questions); start += 6 {
		r.series.slots[start+draw(min(4, len(r.bank.Questions)-start))] = true
	}
}

func (r *Room) prices() []int {
	var prices []int
	seen := map[int]bool{}
	for _, q := range r.bank.Questions {
		if q.Round == r.round && !seen[q.Points] {
			prices = append(prices, q.Points)
			seen[q.Points] = true
		}
	}
	return prices
}

func (r *Room) offerEvent(now time.Time, draw func(int) int) {
	seats := r.seats()
	var available, fresh []string
	s := &r.series
	for _, kind := range r.modes {
		if r.unavailable(kind, seats) != "" {
			continue
		}
		available = append(available, kind)
		if !slices.Contains(s.seen, kind) {
			fresh = append(fresh, kind)
		}
	}
	if len(available) == 0 {
		return
	}
	if len(fresh) == 0 {
		s.seen = nil
		fresh = available
		if len(fresh) > 1 {
			fresh = slices.DeleteFunc(fresh, func(k string) bool { return k == s.last })
		}
	}
	kind := fresh[draw(len(fresh))]
	s.seen = append(s.seen, kind)
	s.last = kind
	r.beginEvent(kind, seats, now, draw)
}
func (r *Room) beginEvent(kind string, seats []string, now time.Time, draw func(int) int) {
	if kind == roulette {
		r.event = &specialEvent{eventView: eventView{ID: token(), Kind: roulette, Stage: "betting", Eligible: r.candidates(roulette, seats), Bets: map[string]wheelBet{}}}
		r.phase = "event"
		return
	}
	s := &r.series
	if s.turns == nil {
		s.turns = map[string]int{}
	}
	candidates := r.candidates(kind, seats)
	var pool []string
	for _, id := range candidates {
		if len(pool) > 0 && s.turns[id] < s.turns[pool[0]] {
			pool = nil
		}
		if len(pool) == 0 || s.turns[id] == s.turns[pool[0]] {
			pool = append(pool, id)
		}
	}
	actor := pool[draw(len(pool))]
	s.turns[actor]++
	e := &specialEvent{eventView: eventView{ID: token(), Kind: kind, Actor: actor, Stage: "offer"}, seats: seats, expires: now.Add(offerTime)}
	if kind == casino {
		e.Limit = min(r.player(actor).Score, slices.Max(r.prices()))
	}
	if kind == pig {
		seen := map[string]bool{}
		for _, i := range r.remainingCards() {
			q := r.bank.Questions[i]
			if !seen[q.Topic] {
				e.Topics = append(e.Topics, q.Topic)
				seen[q.Topic] = true
			}
		}
	}
	if kind != cat && kind != pig && kind != casino && kind != swap {
		r.intro(e, draw)
	}
	r.event = e
	r.phase = "event"
}

func (r *Room) eventTargets() []string {
	var targets []string
	for _, id := range r.event.seats {
		if id != r.event.Actor && r.player(id).Online {
			targets = append(targets, id)
		}
	}
	if r.event.Kind == pig && len(targets) > 1 {
		targets = slices.DeleteFunc(targets, func(id string) bool { return id == r.series.lastTarget })
	}
	return targets
}

func (r *Room) eventSnapshot(role string) eventView {
	e := r.event
	v := e.eventView
	if e.Kind == roulette {
		return e.wheelView(role)
	}
	v.Remaining = max(0, time.Until(e.expires).Milliseconds())
	if e.Kind == bomb {
		v.Remaining = 0
	}
	if e.Stage == "offer" && role == e.Actor && (e.Kind == pig || e.Kind == swap) {
		v.Targets = r.eventTargets()
	} else {
		v.Topics = nil
	}
	return v
}

// The signed amount is the net score change. No second debit on a win.
func casinoOutcome(stake, roll int) (string, int) {
	if roll < 2 {
		return "win", 9 * stake
	}
	return "loss", -stake
}

func (r *Room) openBag(draw func(int) int) {
	e := r.event
	base := slices.Min(r.prices())
	start := slices.Index(e.seats, e.Actor)
	for i := 1; i < len(e.seats); i++ {
		id := e.seats[(start+i)%len(e.seats)]
		if r.player(id).Online {
			e.neighbor = id
			break
		}
	}
	n := 10
	if e.neighbor == "" {
		n = 6
	}
	roll := draw(n)
	switch {
	case roll < 3:
		e.pending, e.delta, e.neighbor = "bonus", 2*base, ""
	case roll < 6:
		e.pending, e.delta, e.neighbor = "penalty", -2*base, ""
	case roll < 8:
		e.pending, e.delta = "steal", base
	default:
		e.pending, e.delta = "gift", -base
	}
}

func (r *Room) eventAction(role string, c Command, now time.Time, draw func(int) int) error {
	e := r.event
	if e.Stage == "result" && role == "host" && c.Action == "next" {
		r.event = nil
		r.phase = "board"
		return nil
	}
	if e.Kind == roulette {
		return r.wheelAction(role, c, now, draw)
	}
	if e.Stage == "intro" && role == "host" {
		switch c.Action {
		case "skipEvent":
			r.phase, r.event = "board", nil
		case "beginEvent":
			if e.Kind == tax {
				r.distribute(e.Amount, "taxed")
			} else {
				r.eventCard(draw)
			}
		default:
			return invalidEvent
		}
		return nil
	}
	if e.Stage == "choice" && now.Before(e.expires) {
		switch {
		case c.Action == "cashOut" && (role == e.Actor || role == "host"):
			e.expires = time.Time{}
			r.settleEvent("banked", e.Pot)
		case c.Action == "continue" && role == e.Actor:
			e.Step++
			r.eventCard(draw)
		default:
			return invalidEvent
		}
		return nil
	}
	if e.Stage != "offer" || !now.Before(e.expires) {
		return invalidEvent
	}
	if c.Action == "skipEvent" && (role == "host" || role == e.Actor) {
		r.event = nil
		r.phase = "board"
		return nil
	}
	if role != e.Actor || c.Action != "acceptEvent" {
		return invalidEvent
	}
	delay := 2 * time.Second
	switch e.Kind {
	case cat:
		r.openBag(draw)
		e.Stage = "opening"
	case casino:
		if c.Stake < 1 || c.Stake > e.Limit || c.Stake > r.player(role).Score {
			return errors.New("Недопустимая ставка")
		}
		e.Amount = c.Stake
		e.pending, e.delta = casinoOutcome(c.Stake, draw(100))
		e.Stage = "spinning"
		delay = 3 * time.Second
	case swap:
		if !slices.Contains(r.eventTargets(), c.ID) {
			return invalidEvent
		}
		e.Target = c.ID
		e.Stage = "flipping"
		if draw(2) == 0 {
			e.pending = "swapped"
			e.delta = r.player(c.ID).Score - r.player(role).Score
		} else {
			e.pending = "tails"
			e.delta = -500
		}
	case pig:
		if !slices.Contains(r.eventTargets(), c.ID) || c.Index < 0 || c.Index >= len(e.Topics) {
			return errors.New("Выберите доступного соперника и тему")
		}
		e.Topic = e.Topics[c.Index]
		var cards []int
		for _, i := range r.remainingCards() {
			if r.bank.Questions[i].Topic == e.Topic {
				cards = append(cards, i)
			}
		}
		prices := r.prices()
		e.card = cards[draw(len(cards))]
		e.Amount = prices[draw(len(prices))]
		e.Target = c.ID
		r.series.lastTarget = c.ID
		e.Stage = "challenge"
	default:
		return invalidEvent
	}
	e.expires = now.Add(delay)
	return nil
}

func (r *Room) settleEvent(outcome string, delta int) {
	e := r.event
	e.Stage, e.Outcome, e.Delta = "result", outcome, delta
	if delta != 0 {
		r.award(e.Actor, delta)
		if e.Target != "" && outcome != "tails" {
			r.award(e.Target, -delta)
		}
	}
}

func (r *Room) advanceEvent(now time.Time) bool {
	e := r.event
	if e == nil || e.expires.IsZero() || now.Before(e.expires) {
		return false
	}
	e.expires = time.Time{}
	switch e.Stage {
	case "offer":
		r.phase, r.event = "board", nil
	case "choice":
		r.settleEvent("banked", e.Pot)
	case "question":
		r.settleEvent("exploded", -500)
		r.reveal()
		r.winner = ""
	case "flipping":
		r.settleEvent(e.pending, e.delta)
	case "spinning", "opening":
		if e.Kind == roulette {
			r.payWheel()
			break
		}
		e.Target = e.neighbor
		r.settleEvent(e.pending, e.delta)
	case "challenge":
		e.Stage = "question"
		r.startQuestion(e.card)
	}
	r.epoch++
	return true
}

// Arm only after accepted socket commands, under the same lock as game actions.
func (r *Room) scheduleEvent() {
	if r.eventTimer != nil {
		r.eventTimer.Stop()
		r.eventTimer = nil
	}
	game := r
	if !r.pausedAt.IsZero() {
		return
	}
	if deadline := r.buzzEnd; !deadline.IsZero() && (r.frameEnd.IsZero() || !r.frameEnd.Before(deadline)) {
		r.eventTimer = time.AfterFunc(time.Until(deadline), func() {
			mu.Lock()
			defer mu.Unlock()
			if !r.pausedAt.IsZero() || !r.buzzEnd.Equal(deadline) {
				return
			}
			r.advanceBuzz(time.Now())
			r.scheduleEvent()
			r.checkpoint()
			r.broadcast()
		})
		return
	}
	if deadline := r.frameEnd; !deadline.IsZero() && (r.play == nil || r.play.Deadline.IsZero() || r.phase != "collect") && (r.event == nil || r.event.expires.IsZero() || deadline.Before(r.event.expires)) {
		r.eventTimer = time.AfterFunc(time.Until(deadline), func() {
			mu.Lock()
			defer mu.Unlock()
			if !r.pausedAt.IsZero() || !r.frameEnd.Equal(deadline) {
				return
			}
			if r.apply("host", Command{Action: "frame", Epoch: r.epoch, Index: r.frame + 1}) == nil {
				r.scheduleEvent()
				r.checkpoint()
				r.broadcast()
			}
		})
		return
	}
	if p := r.play; r.phase == "collect" && p != nil && !p.Deadline.IsZero() {
		deadline := p.Deadline
		r.eventTimer = time.AfterFunc(time.Until(p.Deadline), func() {
			mu.Lock()
			defer mu.Unlock()
			if r.pausedAt.IsZero() && r.play == p && r.phase == "collect" && p.Deadline.Equal(deadline) {
				r.phase = "judge"
				r.epoch++
				r.eventTimer = nil
				r.checkpoint()
				r.broadcast()
			}
		})
		return
	}
	if r.preview != nil {
		game = r.preview
	}
	if game.event == nil || game.event.expires.IsZero() {
		return
	}
	e, deadline := game.event, game.event.expires
	r.eventTimer = time.AfterFunc(time.Until(deadline), func() {
		mu.Lock()
		defer mu.Unlock()
		if game != r && r.preview != game {
			return
		}
		if r.pausedAt.IsZero() && game.event == e && e.expires.Equal(deadline) && game.advanceEvent(time.Now()) {
			r.epoch = game.epoch
			if game.event == nil {
				r.preview = nil
			}
			r.eventTimer = nil
			r.startFrameTimer()
			r.scheduleEvent()
			r.checkpoint()
			r.broadcast()
		}
	})
}

func (r *Room) startQuestion(index int) {
	r.frame = 0
	r.current = index
	r.mediaKey = token()
	r.phase = "reading"
	r.blocked = map[string]bool{}
	r.replay++
}

func (r *Room) afterCard() {
	r.play = nil
	ordinary := r.event == nil
	r.used[r.current] = true
	r.current = -1
	r.winner = ""
	r.blocked = nil
	r.event = nil
	r.phase = "final"
	for i, q := range r.bank.Questions {
		if !r.used[i] {
			if r.round != q.Round {
				r.page = 0
			}
			r.round = q.Round
			r.phase = "board"
			break
		}
	}
	if ordinary && len(r.modes) > 0 && r.phase == "board" && len(r.finalTopics()) == 0 {
		r.series.ordinary++
		if r.series.slots[r.series.ordinary] {
			r.offerEvent(time.Now(), rand.IntN)
		}
	}
}
