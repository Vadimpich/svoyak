package main

import (
	"testing"
	"time"
)

func TestRoulettePayouts(t *testing.T) {
	counts := map[string]int{}
	for n := 0; n < 37; n++ {
		r := newParty(t, roulette)
		now := time.Now()
		epoch := r.epoch
		for i, color := range []string{"red", "black", "zero"} {
			id := r.players[i].ID
			if err := r.apply(id, Command{Action: "wheelBet", Color: color, Stake: 200, Epoch: epoch}); err != nil {
				t.Fatal(err)
			}
		}
		if err := r.eventAction("host", Command{Action: "spinWheel"}, now, func(k int) int {
			if k != 37 {
				t.Fatal(k)
			}
			return n
		}); err != nil {
			t.Fatal(err)
		}
		if r.eventSnapshot("a").Number != nil || r.eventSnapshot("host").Number != nil || *r.eventSnapshot("tv").Number != n {
			t.Fatal("destination")
		}
		if r.advanceEvent(now.Add(wheelDuration-time.Millisecond)) || r.player("a").Score != 1207 {
			t.Fatal("early payout")
		}
		if !r.advanceEvent(now.Add(wheelDuration)) || r.advanceEvent(now.Add(2*wheelDuration)) {
			t.Fatal("settlement")
		}
		counts[r.event.Outcome]++
		for i, start := range []int{1207, 300, 500} {
			delta := -200
			if r.event.Outcome == []string{"red", "black", "zero"}[i] {
				delta = 200
				if n == 0 {
					delta = 7000
				}
			}
			if r.players[i].Score != start+delta || r.event.Changes[i].Delta != delta {
				t.Fatal(n, i)
			}
		}
		command(t, r, "host", "next")
		if r.phase != "board" || len(r.used) != 0 {
			t.Fatal("board")
		}
	}
	if counts["red"] != 18 || counts["black"] != 18 || counts["zero"] != 1 {
		t.Fatal(counts)
	}
}
func TestRouletteLimits(t *testing.T) {
	r := newParty(t, roulette)
	act := func(role, color string, n int) error {
		return r.apply(role, Command{Action: "wheelBet", Color: color, Stake: n, Epoch: r.epoch})
	}
	if act("host", "red", 50) == nil || act("a", "zero", -1) == nil || act("a", "blue", 10) == nil || act("a", "red", 1208) == nil || act("b", "red", 0) == nil {
		t.Fatal("invalid bet")
	}
	if r.apply("host", Command{Action: "spinWheel", Epoch: r.epoch}) == nil {
		t.Fatal("empty spin")
	}
	if act("a", "black", 1207) != nil {
		t.Fatal("all in")
	}
	snapshot := r.eventSnapshot("tv")
	if act("a", "red", 75) != nil || act("b", "zero", 10) != nil || act("b", "", 0) != nil || len(r.event.Bets) != 1 || snapshot.Bets["a"].Stake != 1207 {
		t.Fatal("change")
	}
	if r.apply("a", Command{Action: "spinWheel", Epoch: r.epoch}) == nil {
		t.Fatal("player spin")
	}
	command(t, r, "host", "spinWheel")
	if act("a", "red", 99) == nil || r.apply("host", Command{Action: "skipEvent", Epoch: r.epoch}) == nil {
		t.Fatal("locked")
	}
	r.player("a").Online = false
	r.advanceEvent(r.event.expires)
	if r.player("a").Score == 1207 || r.player("b").Score != 300 {
		t.Fatal("disconnect")
	}
}
