package main

import (
	"testing"
	"time"
)

func newParty(t *testing.T, kind string) *Room {
	t.Helper()
	r := newRoom("4321")
	r.players = []*Player{{ID: "a", Online: true, Score: 1207}, {ID: "b", Online: true, Score: 300}, {ID: "c", Online: true, Score: 500}}
	command(t, r, "host", "start")
	if err := r.launchEvent(kind, time.Now(), firstDraw); err != nil {
		t.Fatal(err)
	}
	return r
}
func partyAnswer(t *testing.T, r *Room, id, action string) {
	t.Helper()
	command(t, r, "host", "open")
	command(t, r, id, "buzz")
	command(t, r, "host", action)
}
func TestPartyPermissionsAndDemo(t *testing.T) {
	r := newRoom("1234")
	for _, kind := range modeNames {
		if r.apply("host", Command{Action: "launchEvent", ID: kind, Epoch: r.epoch}) == nil {
			t.Fatal("launch before start")
		}
		for _, role := range []string{"tv", "abc"} {
			if r.apply(role, Command{Action: "previewEvent", ID: kind, Epoch: r.epoch}) == nil {
				t.Fatal("permissions")
			}
		}
		if err := r.apply("host", Command{Action: "previewEvent", ID: kind, Epoch: r.epoch}); err != nil {
			t.Fatal(kind, err)
		}
		if r.view("tv")["demo"] != true || r.view("host")["demo"] != true {
			t.Fatal(kind)
		}
		command(t, r, "host", "exitDemo")
		if len(r.players) != 0 || len(r.used) != 0 || r.phase != "lobby" || r.preview != nil {
			t.Fatal("leak")
		}
	}
	command(t, r, "host", "start")
	for _, kind := range modeNames {
		if r.apply("host", Command{Action: "launchEvent", ID: kind, Epoch: r.epoch}) == nil {
			t.Fatal("no players")
		}
	}
	r.players = []*Player{{ID: "a", Online: true, Score: 1}}
	if r.apply("a", Command{Action: "launchEvent", ID: curse, Epoch: r.epoch}) == nil {
		t.Fatal("player launched")
	}
	if err := r.apply("host", Command{Action: "launchEvent", ID: curse, Epoch: r.epoch}); err != nil {
		t.Fatal(err)
	}
	if r.event.Rule == "" {
		t.Fatal("rule")
	}
	command(t, r, "host", "beginEvent")
	cost := r.event.Amount
	partyAnswer(t, r, "a", "right")
	if r.player("a").Score != 1+cost {
		t.Fatal("curse")
	}
	command(t, r, "host", "next")
	if r.series.ordinary != 0 || len(r.used) != 1 {
		t.Fatal("manual launch changed schedule")
	}
}

func TestTaxAndKing(t *testing.T) {
	r := newParty(t, tax)
	command(t, r, "host", "beginEvent")
	if r.player("a").Score != 906 || r.player("b").Score != 451 || r.player("c").Score != 650 {
		t.Fatal("tax rounding")
	}
	command(t, r, "host", "next")
	if len(r.used) != 0 {
		t.Fatal("tax took question")
	}
	for _, test := range []struct {
		id, verdict string
		defended    bool
	}{{"a", "right", true}, {"a", "wrong", false}, {"b", "right", false}, {"b", "wrong", true}} {
		r := newParty(t, king)
		command(t, r, "host", "beginEvent")
		amount := r.event.Amount
		partyAnswer(t, r, test.id, test.verdict)
		if test.defended {
			if r.player("a").Score != 1207+amount || r.player("b").Score != 300 {
				t.Fatal("throne")
			}
		} else if r.player("a").Score != 1007 || r.player("b").Score != 400 || r.player("c").Score != 600 {
			t.Fatal("lost crown")
		}
	}
}

func TestSwapCoin(t *testing.T) {
	for roll := range 2 {
		r := newParty(t, swap)
		if r.eventAction("a", Command{Action: "acceptEvent", ID: "a"}, time.Now(), firstDraw) == nil {
			t.Fatal("self swap")
		}
		if err := r.eventAction("a", Command{Action: "acceptEvent", ID: "b"}, time.Now(), func(int) int { return roll }); err != nil {
			t.Fatal(err)
		}
		if r.player("a").Score != 1207 || r.event.Outcome != "" {
			t.Fatal("early")
		}
		r.advanceEvent(r.event.expires)
		if roll == 0 && (r.player("a").Score != 300 || r.player("b").Score != 1207) {
			t.Fatal("swap")
		}
		if roll == 1 && (r.player("a").Score != 707 || r.player("b").Score != 300 || len(r.event.Changes) != 1) {
			t.Fatal("tails")
		}
	}
}

func TestChair(t *testing.T) {
	for _, path := range []string{"win", "lose", "bank", "timeout"} {
		r := newParty(t, chair)
		command(t, r, "host", "beginEvent")
		partyAnswer(t, r, "a", "right")
		command(t, r, "host", "next")
		if r.player("a").Score != 1207 || r.event.Pot != 100 || r.event.Stage != "choice" {
			t.Fatal("unbanked")
		}
		if r.apply("b", Command{Action: "continue", Epoch: r.epoch}) == nil {
			t.Fatal("wrong seat")
		}
		switch path {
		case "timeout":
			r.advanceEvent(r.event.expires)
		case "bank":
			command(t, r, "a", "cashOut")
		default:
			command(t, r, "a", "continue")
			if r.used[r.current] {
				t.Fatal("duplicate question")
			}
			partyAnswer(t, r, "a", "right")
			command(t, r, "host", "next")
			if r.event.Pot != 300 {
				t.Fatal("two answers")
			}
			command(t, r, "a", "continue")
			if path == "lose" {
				partyAnswer(t, r, "a", "wrong")
			} else {
				partyAnswer(t, r, "a", "right")
			}
		}
		expected := map[string]int{"bank": 100, "timeout": 100, "win": 600, "lose": 0}[path]
		if r.player("a").Score != 1207+expected {
			t.Fatal(path)
		}
		command(t, r, "host", "next")
		if r.phase != "board" || r.event != nil {
			t.Fatal(path)
		}
	}
}

func TestBombCountdown(t *testing.T) {
	r := newParty(t, bomb)
	command(t, r, "host", "beginEvent")
	if !r.event.expires.IsZero() {
		t.Fatal("clock while reading")
	}
	command(t, r, "host", "open")
	old := r.event.expires
	if r.eventSnapshot("host").Remaining != 0 || old.IsZero() {
		t.Fatal("clock")
	}
	if r.apply("b", Command{Action: "buzz", Epoch: r.epoch}) == nil {
		t.Fatal("non-holder")
	}
	command(t, r, "a", "buzz")
	if r.advanceEvent(old.Add(time.Second)) {
		t.Fatal("clock during judgement")
	}
	command(t, r, "host", "right")
	if r.event.Actor != "b" {
		t.Fatal("not passed")
	}
	command(t, r, "host", "next")
	partyAnswer(t, r, "b", "wrong")
	if r.event.Actor != "b" {
		t.Fatal("wrong passed")
	}
	command(t, r, "host", "next")
	command(t, r, "host", "open")
	if !r.advanceEvent(r.event.expires) || r.advanceEvent(time.Now()) || r.player("b").Score != -200 || r.phase != "answer" {
		t.Fatal("explosion")
	}
	command(t, r, "host", "next")
	if len(r.used) != 3 || r.phase != "board" {
		t.Fatal("cleanup")
	}
}
