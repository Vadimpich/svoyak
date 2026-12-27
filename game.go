package main

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"strings"
	"time"
	"unicode/utf8"
)

type Question struct {
	Round  string `json:"round"`
	Topic  string `json:"topic"`
	Points int    `json:"points"`
	Text   string `json:"text"`
	Answer string `json:"answer"`
	Media  string `json:"media,omitempty"`
}
type Bank struct {
	Name      string     `json:"name"`
	Questions []Question `json:"questions"`
}
type Player struct {
	ID           string
	Name         string
	Score        int
	Online       bool
	Avatar       string `json:"Avatar,omitempty"`
	photo        []byte
	lastReaction time.Time
}
type Command struct {
	Action, ID          string
	Index, Delta, Epoch int
}
type Room struct {
	code, tvKey, hostKey, invite   string
	sessions                       map[string]string
	clients                        map[*client]bool
	players                        []*Player
	bank                           Bank
	phase, round, winner, mediaKey string
	current, epoch, replay, page   int
	used                           map[int]bool
	blocked                        map[string]bool
	touched                        time.Time
}

func token() string { b := make([]byte, 16); rand.Read(b); return hex.EncodeToString(b) }
func newRoom(code string) *Room {
	return &Room{code: code, tvKey: token(), invite: token(), sessions: map[string]string{}, clients: map[*client]bool{}, bank: demo(), phase: "lobby", current: -1, used: map[int]bool{}, touched: time.Now()}
}
func (r *Room) player(id string) *Player {
	for _, p := range r.players {
		if p.ID == id {
			return p
		}
	}
	return nil
}
func (r *Room) online(id string) bool {
	for c := range r.clients {
		if c.role == id {
			return true
		}
	}
	return false
}
func (r *Room) join(name string) (string, string, error) {
	if r.phase == "final" {
		return "", "", errors.New("Игра завершена. Дождитесь следующей партии")
	}
	name = strings.TrimSpace(name)
	if name == "" || utf8.RuneCountInString(name) > 18 {
		return "", "", errors.New("Введите имя от 1 до 18 символов")
	}
	if len(r.players) >= 12 {
		return "", "", errors.New("Все 12 мест заняты")
	}
	for _, p := range r.players {
		if strings.EqualFold(name, p.Name) {
			return "", "", errors.New("Такое имя уже занято")
		}
	}
	p := &Player{ID: token(), Name: name, Online: true}
	r.players = append(r.players, p)
	key := token()
	r.sessions[key] = p.ID
	return p.ID, key, nil
}
func (r *Room) apply(role string, c Command) error {
	invalid := errors.New("Состояние игры изменилось")
	if role == "tv" && c.Action == "pair" {
		r.invite = token()
		return nil
	}
	if c.Epoch != r.epoch {
		return invalid
	}
	if c.Action == "buzz" {
		if r.phase != "open" || r.player(role) == nil || r.blocked[role] {
			return invalid
		}
		r.winner = role
		r.phase = "buzz"
		r.epoch++
		return nil
	}
	if role != "host" {
		return invalid
	}
	switch c.Action {
	case "start":
		if r.phase != "lobby" || len(r.bank.Questions) == 0 {
			return invalid
		}
		r.phase = "board"
		r.round = r.bank.Questions[0].Round
		r.page = 0
	case "page":
		if r.phase != "board" || c.Index < 0 || c.Index >= len(r.pages()) {
			return invalid
		}
		r.page = c.Index
	case "pick":
		if r.phase != "board" || c.Index < 0 || c.Index >= len(r.bank.Questions) || r.bank.Questions[c.Index].Round != r.round || r.used[c.Index] {
			return invalid
		}
		r.current = c.Index
		r.mediaKey = token()
		r.phase = "reading"
		r.blocked = map[string]bool{}
		r.replay++
	case "open":
		if r.phase != "reading" {
			return invalid
		}
		r.phase = "open"
	case "right", "wrong":
		if r.phase != "buzz" {
			return invalid
		}
		p := r.player(r.winner)
		points := r.bank.Questions[r.current].Points
		if c.Action == "right" {
			p.Score += points
			r.phase = "answer"
		} else {
			p.Score -= points
			r.blocked[p.ID] = true
			r.winner = ""
			r.phase = "open"
		}
	case "show":
		if r.current < 0 || r.phase == "answer" {
			return invalid
		}
		r.phase = "answer"
		r.winner = ""
	case "next":
		if r.phase != "answer" {
			return invalid
		}
		r.used[r.current] = true
		r.current = -1
		r.winner = ""
		r.blocked = nil
		r.phase = "final"
		for i, q := range r.bank.Questions {
			if !r.used[i] {
				if r.round != q.Round {
					r.page = 0
				}
				r.round = q.Round
				r.phase = "board"
				break
			}
		}
	case "replay":
		if r.current < 0 {
			return invalid
		}
		r.replay++
		return nil
	case "adjust":
		p := r.player(c.ID)
		if p == nil || c.Delta < -100000 || c.Delta > 100000 {
			return invalid
		}
		p.Score += c.Delta
		return nil
	case "remove":
		if r.phase != "lobby" {
			return invalid
		}
		for i, p := range r.players {
			if p.ID == c.ID {
				r.players = append(r.players[:i], r.players[i+1:]...)
				break
			}
		}
		for k, id := range r.sessions {
			if id == c.ID {
				delete(r.sessions, k)
			}
		}
		for conn := range r.clients {
			if conn.role == c.ID {
				conn.drop("Ведущий удалил вас из комнаты")
				delete(r.clients, conn)
			}
		}
	case "finish":
		if r.phase == "lobby" {
			return invalid
		}
		r.phase = "final"
		r.current = -1
		r.winner = ""
	case "reset":
		if r.phase != "final" {
			return invalid
		}
		r.phase = "lobby"
		r.round = ""
		r.used = map[int]bool{}
		r.blocked = nil
		for _, p := range r.players {
			p.Score = 0
		}
	default:
		return invalid
	}
	r.epoch++
	return nil
}

type tile struct {
	Index, Points int
	Topic         string
	Used          bool
}

// A page fits on the TV. Keep a topic's extra questions on subsequent pages.
func (r *Room) pages() [][]tile {
	topics := []string{}
	byTopic := map[string][]tile{}
	for i, q := range r.bank.Questions {
		if q.Round != r.round {
			continue
		}
		if len(byTopic[q.Topic]) == 0 {
			topics = append(topics, q.Topic)
		}
		byTopic[q.Topic] = append(byTopic[q.Topic], tile{i, q.Points, q.Topic, r.used[i]})
	}
	var pages [][]tile
	for len(topics) > 0 {
		var page []tile
		count := min(6, len(topics))
		for _, topic := range topics[:count] {
			row := byTopic[topic]
			n := min(6, len(row))
			page = append(page, row[:n]...)
			byTopic[topic] = row[n:]
			if n < len(row) {
				topics = append(topics, topic)
			}
		}
		pages = append(pages, page)
		topics = topics[count:]
	}
	return pages
}

func (r *Room) view(role string) map[string]any {
	players := make([]Player, len(r.players))
	for i, p := range r.players {
		players[i] = *p
	}
	v := map[string]any{"role": role, "code": r.code, "phase": r.phase, "players": players, "winner": r.winner, "blocked": r.blocked[role], "epoch": r.epoch, "round": r.round, "host": r.online("host"), "name": r.bank.Name, "total": len(r.bank.Questions), "played": len(r.used), "replay": r.replay}
	if role == "tv" {
		v["invite"] = r.invite
		v["base"] = base
	}
	if r.phase == "board" {
		pages := r.pages()
		v["board"] = pages[r.page]
		v["page"] = r.page
		v["pages"] = len(pages)
	}
	if r.current >= 0 {
		q := r.bank.Questions[r.current]
		if role != "host" && r.phase != "answer" {
			q.Answer = ""
		}
		if role != "tv" && role != "host" {
			q.Media = ""
		} else if q.Media != "" {
			kind := "image"
			if strings.HasPrefix(q.Media, "data:video") {
				kind = "video"
			} else if strings.HasPrefix(q.Media, "data:audio") {
				kind = "audio"
			}
			q.Media = "/media/" + kind + "/" + r.code + "/" + r.mediaKey
		}
		v["question"] = q
	}
	return v
}
