package main

import (
	"bytes"
	"encoding/json"
	"image"
	"image/jpeg"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestReactionsDoNotChangeGame(t *testing.T) {
	r := newRoom("6458")
	id, _, _ := r.join("Вера")
	tv := &client{role: "tv", out: make(chan any, 24)}
	host := &client{role: "host", out: make(chan any, 24)}
	r.clients[tv] = true
	r.clients[host] = true
	r.phase = "open"
	now := time.Now()
	r.react("host", 1, now)
	r.react(id, 6, now)
	r.react(id, 2, now)
	r.react(id, 3, now.Add(time.Millisecond))
	if len(tv.out) != 1 || len(host.out) != 0 {
		t.Fatal("invalid recipients or rate limit")
	}
	event := (<-tv.out).(map[string]any)
	if event["reaction"] != 2 || event["player"] != id {
		t.Fatal(event)
	}
	if err := r.apply(id, Command{Action: "buzz"}); err != nil || r.winner != id {
		t.Fatal("buzz lost", err)
	}
}
func TestGalleryPhoto(t *testing.T) {
	r := newRoom("9643")
	rooms[r.code] = r
	defer delete(rooms, r.code)
	id, key, _ := r.join("Пётр")
	var buf bytes.Buffer
	jpeg.Encode(&buf, image.NewRGBA(image.Rect(0, 0, 256, 256)), nil)
	req := func(method, path, key string, data []byte) int {
		h := httptest.NewRequest(method, path, bytes.NewReader(data))
		h.SetPathValue("code", r.code)
		h.Header.Set("X-Player", key)
		w := httptest.NewRecorder()
		avatar(w, h)
		return w.Code
	}
	path := "/avatar/" + r.code
	if req("POST", path, "", buf.Bytes()) != http.StatusForbidden || req("POST", path, key, []byte("test")) != 400 {
		t.Fatal("invalid photo or authorization accepted")
	}
	if req("POST", path, key, buf.Bytes()) != 204 {
		t.Fatal("upload")
	}
	url := r.player(id).Avatar
	if req("GET", url, "", nil) != 200 {
		t.Fatal("thumbnail unavailable")
	}
	state, _ := json.Marshal(r.view("tv"))
	if !bytes.Contains(state, []byte(url)) || len(state) > 1000 {
		t.Fatal("expected only a photo URL")
	}
	if req("DELETE", path, key, nil) != 204 || req("GET", url, "", nil) != 404 {
		t.Fatal("thumbnail not removed")
	}
}
