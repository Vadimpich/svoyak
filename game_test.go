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
	r.players[0].Streak = 3
	act("host", "wrong")
	if r.players[0].Streak != 0 {
		t.Fatal("miss should end personal streak")
	}
	if r.phase != "retry" || r.apply("b", Command{Action: "buzz", Epoch: r.epoch}) == nil {
		t.Fatal("must wait for the verdict")
	}
	r.advanceBuzz(r.buzzEnd)
	if r.apply("a", Command{Action: "buzz", Epoch: r.epoch}) == nil {
		t.Fatal("blocked player")
	}
	act("b", "buzz")
	act("host", "right")
	if r.players[1].Streak != 1 || r.players[0].Score != -100 || r.players[1].Score != 100 {
		t.Fatal("score")
	}
	act("host", "next")
	if r.round != "2" {
		t.Fatal("round")
	}
	act("host", "finish")
	act("host", "reset")
	if r.players[1].Streak != 0 || r.players[0].Score != 0 {
		t.Fatal("reset")
	}
}
func TestFinalAndMedia(t *testing.T) {
	r := newRoom("4567")
	id, key, err := r.join("Вася")
	if err != nil {
		t.Fatal(err)
	}
	r.phase = "final"
	if _, _, e := r.join("Поздний"); e == nil {
		t.Fatal("joined after final")
	}
	rooms[r.code] = r
	defer delete(rooms, r.code)
	c := &client{}
	if _, _, msg := login(Login{Role: "player", Code: r.code, Key: key}, c); msg != "" || c.role != id {
		t.Fatal("failed reconnect", msg)
	}
	r.phase = "board"
	r.round = "Раунд 1"
	r.bank.Questions[0].Media = "data:audio/mpeg;base64," + strings.Repeat("YWFh", 10000)
	if err := r.apply("host", Command{Action: "pick"}); err != nil {
		t.Fatal(err)
	}
	for _, role := range []string{"host", "tv", id} {
		payload, _ := json.Marshal(r.view(role))
		if len(payload) > 2000 || strings.Contains(string(payload), "/media/audio/") != (role != id) {
			t.Fatal(role, len(payload))
		}
	}
}
func TestLargeBoard(t *testing.T) {
	r := newRoom("8347")
	r.bank.Questions = nil
	for i := range 19 {
		r.bank.Questions = append(r.bank.Questions, Question{Round: "1", Topic: "Тема", Points: i + 1})
	}
	if e := r.apply("host", Command{Action: "start"}); e != nil {
		t.Fatal(e)
	}
	if e := r.apply("host", Command{Action: "page", Epoch: r.epoch, Index: 3}); e != nil {
		t.Fatal(e)
	}
	view := r.view("tv")
	if view["pages"] != 4 || view["board"].([]tile)[0].Index != 18 {
		t.Fatal(view)
	}
}
