package main

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"os"
	"path/filepath"
	"strings"
	"time"
)

// Snapshots contain game state only. Connections, photos and the bank survive undo.
type eventState struct {
	View                eventView
	Pocket, Card, Delta int
	Expires             time.Time
	Seats               []string
	Pending, Neighbor   string
	Fuse                time.Duration
}
type turnState struct {
	Choice                        string
	At, FrameEnd, BuzzEnd         time.Time
	Phase, Round, Winner, Chooser string
	Current, Page, Frame          int
	Used                          map[int]bool
	Blocked                       map[string]bool
	Scores                        map[string][2]int
	Play                          *packagePlay
	Event                         *eventState
	Ordinary                      int
	Slots                         map[int]bool
	Turns                         map[string]int
	Seen                          []string
	Last, LastTarget              string
}

func (r *Room) snapshot() []byte {
	at := r.pausedAt
	if at.IsZero() {
		at = time.Now()
	}
	s := r.series
	v := turnState{At: at, FrameEnd: r.frameEnd, Phase: r.phase, Round: r.round, Winner: r.winner, Chooser: r.chooser, Current: r.current, Page: r.page, Frame: r.frame, Used: r.used, Blocked: r.blocked, Scores: map[string][2]int{}, Play: r.play, Ordinary: s.ordinary, Slots: s.slots, Turns: s.turns, Seen: s.seen, Last: s.last, LastTarget: s.lastTarget}
	v.Choice = r.choice
	v.BuzzEnd = r.buzzEnd
	for _, p := range r.players {
		v.Scores[p.ID] = [2]int{p.Score, p.Streak}
	}
	if e := r.event; e != nil {
		v.Event = &eventState{e.eventView, e.pocket, e.card, e.delta, e.expires, e.seats, e.pending, e.neighbor, e.fuse}
	}
	data, _ := json.Marshal(v)
	return data
}
func (r *Room) restoreTurn(data []byte, now time.Time) error {
	var v turnState
	if err := json.Unmarshal(data, &v); err != nil {
		return err
	}
	if v.Current < -1 || v.Current >= len(r.bank.Questions) || v.Used == nil {
		return errors.New("повреждён ход")
	}
	r.choice = v.Choice
	r.buzzEnd = v.BuzzEnd
	r.round, r.phase, r.winner, r.chooser = v.Round, v.Phase, v.Winner, v.Chooser
	r.current, r.page, r.frame, r.frameEnd = v.Current, v.Page, v.Frame, v.FrameEnd
	r.used, r.blocked, r.play, r.mediaKey = v.Used, v.Blocked, v.Play, token()
	r.series = eventSeries{v.Ordinary, v.Slots, v.Turns, v.Seen, v.Last, v.LastTarget}
	r.event = nil
	if e := v.Event; e != nil {
		r.event = &specialEvent{e.View, e.Pocket, e.Expires, e.Seats, e.Card, e.Pending, e.Delta, e.Neighbor, e.Fuse}
	}
	for _, p := range r.players {
		if pair, ok := v.Scores[p.ID]; ok {
			p.Score, p.Streak = pair[0], pair[1]
		}
	}
	r.shiftTimers(now.Sub(v.At))
	if r.buzzEnd.IsZero() && r.phase == "open" {
		r.startBuzzTimer(now)
	}
	return nil
}

var saveDir string

type savedGame struct {
	Version               int
	TV, Host              string
	Sessions              map[string]string
	Players               []*Player
	Photos                map[string][]byte
	Modes                 []string
	Turn, Undo            json.RawMessage
	Epoch, Effects, Media int
}

func atomicWrite(name string, write func(io.Writer) error) error {
	tmp, err := os.CreateTemp(filepath.Dir(name), ".saving-*")
	if err != nil {
		return err
	}
	defer os.Remove(tmp.Name())
	err = write(tmp)
	if e := tmp.Close(); err == nil {
		err = e
	}
	if err != nil {
		return err
	}
	return os.Rename(tmp.Name(), name)
}

// Store the immutable package once per game, retaining compressed media.
func (r *Room) writeBank(out io.Writer) error {
	z := zip.NewWriter(out)
	f, err := z.Create("bank.json")
	if err != nil {
		return err
	}
	if err = json.NewEncoder(f).Encode(r.bank); err != nil {
		return err
	}
	for ref, asset := range r.assets {
		h := asset.FileHeader
		h.Name = strings.TrimPrefix(ref, "/")
		w, err := z.CreateRaw(&h)
		if err != nil {
			return err
		}
		raw, err := asset.OpenRaw()
		if err != nil {
			return err
		}
		if _, err = io.Copy(w, raw); err != nil {
			return err
		}
	}
	return z.Close()
}
func (r *Room) save() error {
	prefix := filepath.Join(saveDir, r.code)
	if !r.savedBank {
		if err := os.MkdirAll(saveDir, 0700); err != nil {
			return err
		}
		if err := atomicWrite(prefix+".zip", r.writeBank); err != nil {
			return err
		}
		r.savedBank = true
	}
	g := savedGame{1, r.tvKey, r.hostKey, r.sessions, r.players, map[string][]byte{}, r.modes, r.snapshot(), r.undo, r.epoch, r.effects, r.media}
	for _, p := range r.players {
		if len(p.photo) > 0 {
			g.Photos[p.ID] = p.photo
		}
	}
	return atomicWrite(prefix+".json", func(w io.Writer) error { return json.NewEncoder(w).Encode(g) })
}
func (r *Room) checkpoint() {
	if saveDir == "" || r.showcase || r.preview != nil {
		return
	}
	if r.phase == "lobby" || r.phase == "final" {
		if r.savedBank {
			removeSave(r.code)
			r.savedBank = false
		}
		r.saveFailed = false
		return
	}
	err := r.save()
	if err != nil && !r.saveFailed {
		log.Println("Ошибка автосохранения:", err)
	}
	r.saveFailed = err != nil
}
func removeSave(code string) {
	if saveDir == "" {
		return
	}
	for _, ext := range []string{".json", ".zip"} {
		os.Remove(filepath.Join(saveDir, code+ext))
	}
}
func readSave(code string) (*Room, error) {
	prefix := filepath.Join(saveDir, code)
	state, err := os.ReadFile(prefix + ".json")
	if err != nil {
		return nil, err
	}
	var g savedGame
	if json.Unmarshal(state, &g) != nil || g.Version != 1 || g.Sessions == nil || g.TV == "" {
		return nil, errors.New("неизвестный формат сохранения")
	}
	data, err := os.ReadFile(prefix + ".zip")
	if err != nil {
		return nil, err
	}
	z, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil {
		return nil, err
	}
	r := newRoom(code)
	r.assets = map[string]*zip.File{}
	r.bank = Bank{}
	for _, f := range z.File {
		if f.Name == "bank.json" {
			content, err := unpack(f, 128<<20)
			if err != nil {
				return nil, err
			}
			if err = json.Unmarshal(content, &r.bank); err != nil {
				return nil, err
			}
		} else {
			r.assets["/"+f.Name] = f
		}
	}
	if err := r.bank.validate(); err != nil {
		return nil, err
	}
	for _, ref := range r.bank.refs() {
		if r.assets[ref] == nil {
			return nil, fmt.Errorf("вложение не найдено %s", ref)
		}
	}
	r.tvKey, r.hostKey, r.players, r.sessions, r.modes = g.TV, g.Host, g.Players, g.Sessions, g.Modes
	for _, p := range r.players {
		p.Online = false
		p.photo = g.Photos[p.ID]
	}
	r.epoch, r.effects, r.media = g.Epoch+1, g.Effects, g.Media
	r.undo, r.savedBank, r.pausedAt = g.Undo, true, time.Now()
	if err = r.restoreTurn(g.Turn, r.pausedAt); err != nil {
		return nil, err
	}
	if r.phase == "board" && (r.page < 0 || r.page >= len(r.pages())) {
		return nil, errors.New("страница недоступна")
	}
	r.restoreKey = token()
	return r, nil
}

// Only the local startup URL carries the single-use TV recovery token.
func resumeGames(port string) string {
	origin := "http://localhost:" + port
	saveDir = os.Getenv("QUIZ_SAVE_DIR")
	if saveDir == "" {
		dir, err := os.UserConfigDir()
		if err != nil {
			log.Println("Автосохранение недоступно:", err)
			return origin
		}
		saveDir = filepath.Join(dir, "Svoyak", "games-"+port)
	}
	files, _ := filepath.Glob(filepath.Join(saveDir, "[0-9][0-9][0-9][0-9].json"))
	var latest time.Time
	url := origin
	for _, file := range files {
		info, err := os.Stat(file)
		if err != nil {
			continue
		}
		code := strings.TrimSuffix(filepath.Base(file), ".json")
		if time.Since(info.ModTime()) > 48*time.Hour {
			removeSave(code)
			continue
		}
		r, err := readSave(code)
		if err != nil {
			log.Println("Не удалось восстановить", code, err)
			continue
		}
		rooms[code] = r
		link := origin + "/#tv/" + code + "/" + r.restoreKey
		fmt.Println("Продолжить игру", code, link)
		if info.ModTime().After(latest) {
			latest = info.ModTime()
			url = link
		}
	}
	return url
}
