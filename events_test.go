package main

import (
	"slices"
	"testing"
	"time"
)

func firstDraw(int) int { return 0 }
func eventRoom(mode string) *Room {
	r := newRoom("1111")
	r.bank.Questions = []Question{
		{Round: "A", Topic: "X", Points: 100, Text: "1", Answer: "1"},
		{Round: "A", Topic: "X", Points: 200, Text: "2", Answer: "2"},
		{Round: "A", Topic: "Y", Points: 300, Text: "3", Answer: "секрет", Media: "data:audio/wav;base64,YQ=="},
	}
	r.players = []*Player{{ID: "a", Score: 800, Online: true}, {ID: "b", Online: true}}
	r.round = "A"
	r.phase = "board"
	r.modes = []string{mode}
	r.planEvents(firstDraw)
	r.offerEvent(time.Now(), firstDraw)
	return r
}

func command(t *testing.T, r *Room, role, action string) {
	t.Helper()
	if err := r.apply(role, Command{Action: action, Epoch: r.epoch}); err != nil {
		t.Fatalf("%s/%s: %v", role, action, err)
	}
}

func TestBag(t *testing.T) {
	for roll, delta := range []int{200, 200, 200, -200, -200, -200, 100, 100, -100, -100} {
		r := eventRoom(cat)
		if err := r.eventAction("a", Command{Action: "acceptEvent"}, time.Now(), func(int) int { return roll }); err != nil {
			t.Fatal(err)
		}
		v := r.eventSnapshot("tv")
		if v.Target != "" || v.Outcome != "" || v.Delta != 0 || r.player("a").Score != 800 {
			t.Fatal("early reveal")
		}
		if r.advanceEvent(time.Now()) || !r.advanceEvent(r.event.expires) || r.advanceEvent(time.Now()) {
			t.Fatal("timer")
		}
		if r.player("a").Score != 800+delta || (roll >= 6 && r.player("b").Score != -delta) || (roll < 6 && r.player("b").Score != 0) {
			t.Fatalf("roll %d", roll)
		}
		command(t, r, "host", "next")
		if r.phase != "board" || r.event != nil || len(r.used) != 0 {
			t.Fatal("card consumed")
		}
	}
	r := eventRoom(cat)
	r.player("b").Online = false
	r.openBag(func(n int) int {
		if n != 6 {
			t.Fatal("solo")
		}
		return 5
	})
	if r.event.neighbor != "" || r.event.delta != -200 {
		t.Fatal("absent neighbor")
	}
}

func TestCasino(t *testing.T) {
	wins := 0
	for roll := range 100 {
		r := eventRoom(casino)
		for _, stake := range []int{-5, 0, 301, 900} {
			if r.apply("a", Command{Action: "acceptEvent", Stake: stake}) == nil {
				t.Fatal("stake")
			}
		}
		if r.apply("b", Command{Action: "acceptEvent", Stake: 1}) == nil {
			t.Fatal("non-actor")
		}
		if err := r.eventAction("a", Command{Action: "acceptEvent", Stake: 100}, time.Now(), func(n int) int {
			if n != 100 {
				t.Fatal("odds")
			}
			return roll
		}); err != nil {
			t.Fatal(err)
		}
		for _, a := range []string{"skipEvent", "finish", "adjust", "next"} {
			if r.apply("host", Command{Action: a}) == nil {
				t.Fatal(a)
			}
		}
		if r.apply("a", Command{Action: "acceptEvent", Stake: 100}) == nil {
			t.Fatal("double spin")
		}
		if r.eventSnapshot("host").Outcome != "" || r.player("a").Score != 800 {
			t.Fatal("early result")
		}
		r.advanceEvent(r.event.expires)
		switch r.player("a").Score {
		case 1700:
			wins++
		case 700:
		default:
			t.Fatal("payout")
		}
	}
	if wins != 2 {
		t.Fatal("odds")
	}
}

func TestDuel(t *testing.T) {
	for action, sign := range map[string]int{"right": -1, "wrong": 1, "noAnswer": 1, "show": 0} {
		r := eventRoom(pig)
		r.used[0], r.used[1] = true, true
		for _, id := range []string{"a", "unknown"} {
			if r.apply("a", Command{Action: "acceptEvent", ID: id}) == nil {
				t.Fatal("bad target")
			}
		}
		if err := r.eventAction("a", Command{Action: "acceptEvent", ID: "b", Index: 1}, time.Now(), firstDraw); err != nil {
			t.Fatal(err)
		}
		if r.view("tv")["question"] != nil {
			t.Fatal("early question")
		}
		r.advanceEvent(r.event.expires)
		q := r.view("tv")["question"].(Question)
		if q.Answer != "" || q.Points != 100 || q.Media == "" || r.current != 2 || r.view("host")["question"].(Question).Answer != "секрет" {
			t.Fatal("question privacy or amount")
		}
		command(t, r, "host", "open")
		if r.apply("a", Command{Action: "buzz", Epoch: r.epoch}) == nil {
			t.Fatal("wrong respondent")
		}
		if action == "right" || action == "wrong" {
			command(t, r, "b", "buzz")
		}
		command(t, r, "host", action)
		if r.phase != "answer" || r.player("a").Score != 800+sign*100 || r.player("b").Score != -sign*100 {
			t.Fatal(action)
		}
		if r.apply("host", Command{Action: action, Epoch: r.epoch}) == nil {
			t.Fatal("twice")
		}
		command(t, r, "host", "next")
		if r.phase != "final" || len(r.used) != 3 || r.event != nil {
			t.Fatal("end")
		}
		command(t, r, "host", "reset")
		if r.series.turns != nil || !slices.Contains(r.modes, pig) || r.player("a").Score != 0 {
			t.Fatal("reset")
		}
	}
}

func TestEventSchedule(t *testing.T) {
	r := newRoom("1234")
	r.players = []*Player{{ID: "a", Online: true, Score: 100}, {ID: "b", Online: true, Score: 100}}
	for _, mode := range []string{cat, casino, pig} {
		if r.apply("a", Command{Action: "mode", ID: mode, Epoch: r.epoch}) == nil {
			t.Fatal("permissions")
		}
		if err := r.apply("host", Command{Action: "mode", ID: mode, Epoch: r.epoch}); err != nil {
			t.Fatal(err)
		}
	}
	command(t, r, "host", "start")
	r.planEvents(firstDraw)
	var kinds []string
	for i := range 25 {
		if err := r.apply("host", Command{Action: "pick", Epoch: r.epoch, Index: i}); err != nil {
			t.Fatal(err)
		}
		command(t, r, "host", "show")
		command(t, r, "host", "next")
		if r.event != nil {
			if i != 1+len(kinds)*6 {
				t.Fatal(i)
			}
			if len(kinds) < 3 && slices.Contains(kinds, r.event.Kind) {
				t.Fatal("repeat")
			}
			kinds = append(kinds, r.event.Kind)
			if len(kinds)%2 == 0 {
				command(t, r, "host", "skipEvent")
			} else {
				r.advanceEvent(r.event.expires)
			}
		}
	}
	if len(kinds) != 4 || r.phase != "final" || r.series.turns["a"] != 2 || r.series.turns["b"] != 2 {
		t.Fatal(kinds)
	}
}
func TestUnavailableEvents(t *testing.T) {
	r := eventRoom(pig)
	r.players = append(r.players, &Player{ID: "c", Online: true})
	r.series.lastTarget = "b"
	if ids := r.eventTargets(); !slices.Equal(ids, []string{"b"}) {
		t.Fatal("late joiner")
	}
	r.offerEvent(time.Now(), firstDraw)
	r.event.Actor = "a"
	if ids := r.eventTargets(); !slices.Equal(ids, []string{"c"}) {
		t.Fatal("repeated target", ids)
	}
	r.player("c").Online = false
	r.player("b").Online = false
	r.player("a").Score = 0
	r.modes = []string{casino, pig}
	r.phase = "board"
	r.event = nil
	r.offerEvent(time.Now(), firstDraw)
	if r.event != nil || r.phase != "board" {
		t.Fatal("unavailable modes")
	}
}
