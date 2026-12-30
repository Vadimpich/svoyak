package main

import (
	"bytes"
	"image/jpeg"
	"io"
	"net/http"
	"time"
)

// Reactions are transient TV events. They never advance the question epoch
// or queue updates for players racing to buzz.
func (r *Room) react(role string, index int, now time.Time) {
	p := r.player(role)
	if p == nil || index < 0 || index >= 6 || now.Sub(p.lastReaction) < time.Second {
		return
	}
	p.lastReaction = now
	for c := range r.clients {
		if c.role != "tv" || len(c.out) >= cap(c.out)/2 {
			continue
		}
		c.out <- map[string]any{"reaction": index, "player": role}
	}
}

func avatar(w http.ResponseWriter, req *http.Request) {
	code := req.PathValue("code")
	mu.Lock()
	r := rooms[code]
	if r == nil {
		mu.Unlock()
		http.NotFound(w, req)
		return
	}
	if req.Method == "GET" || req.Method == "HEAD" {
		var data []byte
		for _, p := range r.players {
			if p.Avatar == req.URL.Path {
				data = p.photo
				break
			}
		}
		mu.Unlock()
		if data == nil {
			http.NotFound(w, req)
			return
		}
		w.Header().Set("Content-Type", "image/jpeg")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Cache-Control", "private, no-store")
		w.Write(data)
		return
	}
	key := req.Header.Get("X-Player")
	p := r.player(r.sessions[key])
	mu.Unlock()
	if p == nil {
		http.Error(w, "Войдите в комнату заново", 403)
		return
	}
	var data []byte
	if req.Method == "POST" {
		raw, err := io.ReadAll(http.MaxBytesReader(w, req.Body, 256<<10))
		cfg, bad := jpeg.DecodeConfig(bytes.NewReader(raw))
		if err != nil || bad != nil || cfg.Width != cfg.Height || cfg.Width > 320 {
			http.Error(w, "Не удалось прочитать фото", 400)
			return
		}
		// Only serve a freshly encoded thumbnail, with no EXIF or other metadata.
		img, e := jpeg.Decode(bytes.NewReader(raw))
		if e != nil {
			http.Error(w, "Файл повреждён", 400)
			return
		}
		var buf bytes.Buffer
		if jpeg.Encode(&buf, img, &jpeg.Options{Quality: 90}) != nil {
			http.Error(w, "Не удалось сохранить фото", 500)
			return
		}
		data = buf.Bytes()
	}
	mu.Lock()
	defer mu.Unlock()
	if r.player(r.sessions[key]) != p {
		http.Error(w, "Игрок вышел из комнаты", 403)
		return
	}
	p.photo = data
	p.Avatar = ""
	if data != nil {
		p.Avatar = "/avatar/" + code + "/" + token()
	}
	r.checkpoint()
	r.broadcast()
	w.WriteHeader(http.StatusNoContent)
}
