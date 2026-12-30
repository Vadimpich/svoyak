package main

import (
	"errors"
	"time"
)

func (r *Room) settings(c Command) error {
	switch c.Action {
	case "levels":
		if c.Index < 0 || c.Index > 100 || c.Delta < 0 || c.Delta > 100 {
			return invalidSI
		}
		r.effects, r.media = c.Index, c.Delta
	case "transfer":
		if r.player(c.ID) == nil || r.phase == "final" {
			return invalidSI
		}
		r.transferID, r.transferKey, r.transferUntil = c.ID, token(), time.Now().Add(5*time.Minute)
	case "cancelTransfer":
		r.transferKey = ""
	}
	return nil
}

// Redeem once, invalidating every old login for that seat, including live sockets.
func (r *Room) replaceDevice(invite string) (string, string, string) {
	id := r.transferID
	if invite == "" || invite != r.transferKey || !time.Now().Before(r.transferUntil) || r.player(id) == nil || r.phase == "final" {
		return "", "", "Ссылка устарела. Попросите ведущего открыть новый код"
	}
	r.transferKey = ""
	for k, v := range r.sessions {
		if v == id {
			delete(r.sessions, k)
		}
	}
	for conn := range r.clients {
		if conn.role == id {
			conn.drop("Место перенесено на другое устройство")
			delete(r.clients, conn)
		}
	}
	key := token()
	r.sessions[key] = id
	r.player(id).Online = true
	return id, key, ""
}

func (r *Room) nextRounds() []string {
	var result []string
	found := false
	for _, q := range r.bank.Questions {
		if q.Round == r.round {
			found = true
			continue
		}
		if found && (len(result) == 0 || result[len(result)-1] != q.Round) {
			result = append(result, q.Round)
		}
	}
	return result
}
func (r *Room) ensureChooser() {
	if p := r.player(r.chooser); p != nil && p.Online {
		return
	}
	r.chooser = ""
	for _, p := range r.players {
		if p.Online {
			r.chooser = p.ID
			break
		}
	}
}
func (r *Room) shiftTimers(d time.Duration) {
	shift := func(t *time.Time) {
		if !t.IsZero() {
			*t = t.Add(d)
		}
	}
	shift(&r.frameEnd)
	shift(&r.buzzEnd)
	if r.event != nil {
		shift(&r.event.expires)
	}
	if r.play != nil {
		shift(&r.play.Deadline)
	}
}
func (r *Room) togglePause(now time.Time) {
	if r.pausedAt.IsZero() {
		r.pausedAt = now
		return
	}
	r.shiftTimers(now.Sub(r.pausedAt))
	r.pausedAt = time.Time{}
}

const buzzWindow = 10 * time.Second
const wrongDisplay = 2800 * time.Millisecond

// Special questions and party events have their own rules and timers.
func (r *Room) startBuzzTimer(now time.Time) {
	r.buzzEnd = time.Time{}
	if r.event != nil || r.play != nil {
		return
	}
	switch r.phase {
	case "retry":
		r.buzzEnd = now.Add(wrongDisplay)
	case "open":
		r.buzzEnd = now.Add(buzzWindow)
	}
}

func (r *Room) advanceBuzz(now time.Time) {
	if r.phase == "retry" {
		r.phase = "open"
	} else {
		r.phase = "timeout"
	}
	r.epoch++
	r.startBuzzTimer(now)
	r.startFrameTimer()
}

func (r *Room) startFrameTimer() {
	r.frameEnd = time.Time{}
	if r.current < 0 || (r.phase != "reading" && r.phase != "open" && r.phase != "answer") {
		return
	}
	frames := r.bank.Questions[r.current].frames(r.phase == "answer")
	if r.frame+1 < len(frames) && frames[r.frame].Seconds > 0 {
		r.frameEnd = time.Now().Add(time.Duration(frames[r.frame].Seconds * float64(time.Second)))
	}
}
func (r *Room) undoVerdict() error {
	if err := r.restoreTurn(r.undo, time.Now()); err != nil {
		return errors.New("Не удалось вернуть предыдущий ответ")
	}
	r.undo = nil
	r.epoch++
	r.replay++
	return nil
}
