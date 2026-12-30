package main

import (
	"archive/zip"
	"bytes"
	"io"
	"testing"
	"time"
)

func actOn(t *testing.T, r *Room, role, action string, extra ...Command) {
	t.Helper()
	var c Command
	if len(extra) > 0 {
		c = extra[0]
	}
	c.Action, c.Epoch = action, r.epoch
	if err := r.apply(role, c); err != nil {
		t.Fatalf("%s/%s in %s: %v", role, action, r.phase, err)
	}
}
func TestBuzzTimer(t *testing.T) {
	r := newRoom("4321")
	id, _, _ := r.join("Аня")
	actOn(t, r, "host", "start")
	actOn(t, r, "host", "pick")
	actOn(t, r, "host", "open")
	if left := r.view("tv")["buzzLeft"].(int64); left < 9500 || left > 10000 {
		t.Fatal(left)
	}
	end := r.buzzEnd
	r.togglePause(end.Add(-4 * time.Second))
	if r.view(id)["buzzLeft"] != int64(4000) {
		t.Fatal("pause did not freeze timer")
	}
	restored := newRoom("1234")
	now := time.Now()
	if err := restored.restoreTurn(r.snapshot(), now); err != nil || restored.buzzEnd.Sub(now) != 4*time.Second {
		t.Fatal("missing deadline after restore", err)
	}
	r.togglePause(end)
	if r.buzzEnd.Sub(end) != 4*time.Second {
		t.Fatal("wrong deadline after resume")
	}
	r.buzzEnd = time.Now().Add(-time.Millisecond)
	if r.apply(id, Command{Action: "buzz", Epoch: r.epoch}) == nil {
		t.Fatal("late press accepted before timer callback")
	}
	r.advanceBuzz(time.Now())
	if r.phase != "timeout" || !r.buzzEnd.IsZero() || r.view("tv")["question"].(Question).Answer != "" {
		t.Fatal("timeout should close input without revealing the answer")
	}
	actOn(t, r, "host", "open")
	actOn(t, r, id, "buzz")
	if !r.buzzEnd.IsZero() {
		t.Fatal("deadline still active during spoken answer")
	}
	actOn(t, r, "host", "wrong")
	start := r.buzzEnd
	r.advanceBuzz(start)
	if r.phase != "open" || r.buzzEnd.Sub(start) != 10*time.Second {
		t.Fatal("retry must get a full window")
	}
}

func TestVerdictAndChooser(t *testing.T) {
	r := newRoom("4321")
	a, _, _ := r.join("Аня")
	b, _, _ := r.join("Борис")
	r.bank.Questions[0].SI = &SIQuestion{Options: []string{"A. Да", "B. Нет"}}
	r.bank.Questions[0].Answer = "B"
	actOn(t, r, "host", "start")
	if r.chooser != a {
		t.Fatal("first chooser")
	}
	actOn(t, r, "host", "pick")
	actOn(t, r, "host", "open")
	actOn(t, r, b, "buzz", Command{ID: "B. Нет"})
	if r.view("host")["choice"] != "B. Нет" || r.view("tv")["choice"] != nil {
		t.Fatal("choice visibility")
	}
	actOn(t, r, "host", "wrong")
	if !r.blocked[b] || r.player(b).Score != -100 {
		t.Fatal("wrong")
	}
	if r.apply(a, Command{Action: "undo", Epoch: r.epoch}) == nil {
		t.Fatal("player undo")
	}
	actOn(t, r, "host", "undo")
	if r.phase != "buzz" || r.winner != b || r.player(b).Score != 0 || r.blocked[b] {
		t.Fatal("undo")
	}
	actOn(t, r, "host", "right")
	if r.view("tv")["question"].(Question).Answer != "B. Нет" {
		t.Fatal("option label")
	}
	actOn(t, r, "host", "next")
	if r.chooser != b {
		t.Fatal("turn")
	}
	actOn(t, r, "host", "undo")
	if r.used[0] || r.phase != "buzz" || r.chooser != a || r.player(b).Streak != 0 {
		t.Fatal("undo after next")
	}
	if r.apply("host", Command{Action: "undo", Epoch: r.epoch}) == nil {
		t.Fatal("double undo")
	}
}
func TestTransferAndJump(t *testing.T) {
	r := newRoom("4278")
	a, key, _ := r.join("Аня")
	r.player(a).Score = 130
	r.bank.Questions[15].Round = "2"
	for i := 16; i < len(r.bank.Questions); i++ {
		r.bank.Questions[i].Round = "Финал"
	}
	actOn(t, r, "host", "start")
	if r.view("host")["skipCounts"].(map[string]int)["Финал"] != 16 {
		t.Fatal("skip count")
	}
	actOn(t, r, "host", "pause")
	if r.apply("host", Command{Action: "pick", Epoch: r.epoch}) == nil {
		t.Fatal("pick during pause")
	}
	actOn(t, r, "host", "transfer", Command{ID: a})
	invite := r.transferKey
	if r.view("tv")["transfer"] != nil || r.view(a)["transfer"] != nil {
		t.Fatal("leak")
	}
	id, k, msg := r.replaceDevice(invite)
	if msg != "" || id != a || r.sessions[k] != a || r.sessions[key] != "" || r.player(id).Score != 130 {
		t.Fatal("seat change")
	}
	if _, _, msg = r.replaceDevice(invite); msg == "" {
		t.Fatal("replay")
	}
	actOn(t, r, "host", "pause")
	actOn(t, r, "host", "jump", Command{ID: "Финал"})
	if len(r.used) != 16 || r.round != "Финал" || r.page != 0 {
		t.Fatal("jump")
	}
	if r.apply("host", Command{Action: "jump", ID: "2", Epoch: r.epoch}) == nil {
		t.Fatal("rewind")
	}
}
func TestResumeWithAssetsAndTimers(t *testing.T) {
	old := saveDir
	saveDir = t.TempDir()
	defer func() { saveDir = old }()
	var buf bytes.Buffer
	z := zip.NewWriter(&buf)
	w, _ := z.Create("Images/Рисунок.png")
	w.Write([]byte("image"))
	z.Close()
	archive, err := zip.NewReader(bytes.NewReader(buf.Bytes()), int64(buf.Len()))
	if err != nil {
		t.Fatal(err)
	}
	r := newRoom("3333")
	r.hostKey = token()
	ref := "/asset/3333/" + token() + ".png"
	r.assets = map[string]*zip.File{ref: archive.File[0]}
	q := &r.bank.Questions[0]
	q.Media = ref
	q.SI = &SIQuestion{Kind: "forAll", AnswerDuration: 20, First: Frame{Seconds: 10}, More: []Frame{{Text: "2"}}}
	id, key, _ := r.join("Антон")
	r.player(id).photo = []byte("photo")
	actOn(t, r, "host", "levels", Command{Index: 22, Delta: 66})
	actOn(t, r, "host", "start")
	actOn(t, r, "host", "pick")
	if r.frameEnd.IsZero() {
		t.Fatal("frame timer")
	}
	actOn(t, r, "host", "pause")
	r.scheduleEvent()
	if r.eventTimer != nil {
		t.Fatal("frame timer still running")
	}
	r.pausedAt = r.pausedAt.Add(-time.Hour)
	r.frameEnd = r.pausedAt.Add(3 * time.Second)
	actOn(t, r, "host", "pause")
	if left := time.Until(r.frameEnd); left < 2*time.Second || left > 3*time.Second {
		t.Fatal(left)
	}
	actOn(t, r, "host", "open")
	actOn(t, r, id, "reply", Command{ID: "ответ"})
	actOn(t, r, "host", "pause")
	r.checkpoint()
	saved, err := readSave(r.code)
	if err != nil {
		t.Fatal(err)
	}
	if saved.effects != 22 || saved.media != 66 || saved.sessions[key] != id || saved.hostKey != r.hostKey || saved.player(id).Online || string(saved.player(id).photo) != "photo" || saved.play.Replies[id] != "ответ" || saved.pausedAt.IsZero() {
		t.Fatal("incomplete restore")
	}
	f, err := saved.assets[ref].Open()
	if err != nil {
		t.Fatal(err)
	}
	data, err := io.ReadAll(f)
	f.Close()
	if err != nil || string(data) != "image" {
		t.Fatal("asset", err)
	}
	actOn(t, saved, "host", "pause")
	if time.Until(saved.play.Deadline) < 18*time.Second {
		t.Fatal("reply deadline")
	}
	actOn(t, saved, "host", "judge")
	actOn(t, saved, "host", "grade", Command{ID: id, Delta: 1})
	actOn(t, saved, "host", "settle")
	saved.checkpoint()
	again, err := readSave(saved.code)
	if err != nil {
		t.Fatal(err)
	}
	actOn(t, again, "host", "pause")
	actOn(t, again, "host", "undo")
	if again.phase != "judge" || again.player(id).Score != 0 || again.play.Replies[id] != "ответ" {
		t.Fatal("undo after restore")
	}
	actOn(t, again, "host", "finish")
	again.checkpoint()
	if _, err = readSave(saved.code); err == nil {
		t.Fatal("finished game restored")
	}
}
func TestPauseWheel(t *testing.T) {
	r := newRoom("5921")
	r.phase = "event"
	r.event = &specialEvent{eventView: eventView{Kind: roulette, Stage: "spinning"}, pocket: 12, expires: time.Now().Add(4 * time.Second)}
	actOn(t, r, "host", "pause")
	r.scheduleEvent()
	if r.eventTimer != nil {
		t.Fatal("timer still running")
	}
	v := r.view("tv")["event"].(eventView)
	if v.Remaining < 3000 || v.Remaining > 4000 {
		t.Fatal(v)
	}
	r.pausedAt = r.pausedAt.Add(-10 * time.Second)
	actOn(t, r, "host", "pause")
	if time.Until(r.event.expires) < 13*time.Second {
		t.Fatal("roulette deadline")
	}
}
