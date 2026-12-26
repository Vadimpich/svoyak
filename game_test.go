package main

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestGame(t *testing.T) {
	r := newRoom("4321")
	r.bank = Bank{Name: "Проба", Questions: []Question{{Round: "1", Topic: "Тест", Points: 100, Text: "Кто?", Answer: "Секрет"}, {Round: "2", Topic: "Тест", Points: 200, Text: "Что?", Answer: "Карта"}}}
	r.players = []*Player{{ID: "a", Online: true}, {ID: "b", Online: true}}
	act := func(role, action string) {
		t.Helper()
		if err := r.apply(role, Command{Action: action, Epoch: r.epoch}); err != nil {
			t.Fatal(action, err)
		}
	}
	act("host", "start")
	act("host", "pick")
	act("host", "open")
	for _, role := range []string{"tv", "b"} {
		b, _ := json.Marshal(r.view(role))
		if strings.Contains(string(b), "Секрет") {
			t.Fatal("answer leak")
		}
	}
	old := r.epoch
	act("a", "buzz")
	if r.apply("b", Command{Action: "buzz", Epoch: old}) == nil || r.winner != "a" {
		t.Fatal("double buzz")
	}
	act("host", "wrong")
	if r.apply("a", Command{Action: "buzz", Epoch: r.epoch}) == nil {
		t.Fatal("blocked player")
	}
	act("b", "buzz")
	act("host", "right")
	if r.players[0].Score != -100 || r.players[1].Score != 100 {
		t.Fatal("score")
	}
	act("host", "next")
	if r.round != "2" {
		t.Fatal("round")
	}
	act("host", "finish")
	act("host", "reset")
	if r.players[0].Score != 0 {
		t.Fatal("reset")
	}
}
