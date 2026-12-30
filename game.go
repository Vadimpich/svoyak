package main

import (
	"archive/zip"
	"crypto/rand"
	"encoding/hex"
	"errors"
	random "math/rand/v2"
	"slices"
	"strings"
	"time"
	"unicode/utf8"
)

type Question struct {
	Round  string      `json:"round"`
	Topic  string      `json:"topic"`
	Points int         `json:"points"`
	Text   string      `json:"text"`
	Answer string      `json:"answer"`
	Media  string      `json:"media,omitempty"`
	SI     *SIQuestion `json:"si,omitempty"`
}
type Bank struct {
	Notice    string     `json:"notice,omitempty"`
	Name      string     `json:"name"`
	Questions []Question `json:"questions"`
}
type Player struct {
	ID           string
	Name         string
	Score        int
	Streak       int
	Online       bool
	Avatar       string `json:"Avatar,omitempty"`
	photo        []byte
	lastReaction time.Time
}
type Command struct {
	Color                      string
	Action, ID                 string
	Index, Delta, Epoch, Stake int
}
type Room struct {
	bankVersion                    int
	choice                         string
	chooser                        string
	effects, media                 int
	pausedAt, frameEnd, buzzEnd    time.Time
	undo                           []byte
	transferID, transferKey        string
	transferUntil                  time.Time
	savedBank, saveFailed          bool
	restoreKey                     string
	showcase                       bool
	preview                        *Room
	modes                          []string
	series                         eventSeries
	event                          *specialEvent
	eventTimer                     *time.Timer
	code, tvKey, hostKey, invite   string
	sessions                       map[string]string
	clients                        map[*client]bool
	players                        []*Player
	bank                           Bank
	assets, pending                map[string]*zip.File
	play                           *packagePlay
	frame                          int
	phase, round, winner, mediaKey string
	current, epoch, replay, page   int
	used                           map[int]bool
	blocked                        map[string]bool
	touched                        time.Time
}

func token() string { b := make([]byte, 16); rand.Read(b); return hex.EncodeToString(b) }
func newRoom(code string) *Room {
	return &Room{code: code, tvKey: token(), invite: token(), sessions: map[string]string{}, clients: map[*client]bool{}, bank: demo(), phase: "lobby", current: -1, used: map[int]bool{}, touched: time.Now(), effects: 100, media: 100}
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
	if role == "tv" && c.Action == "pair" {
		r.invite = token()
		return nil
	}
	if r.preview != nil {
		return r.demoAction(role, c)
	}
	if role == "host" && (c.Action == "levels" || c.Action == "transfer" || c.Action == "cancelTransfer") {
		return r.settings(c)
	}
	if c.Epoch != r.epoch {
		return errors.New("Состояние игры изменилось")
	}
	if role == "host" && c.Action == "pause" && r.phase != "lobby" && r.phase != "final" {
		r.togglePause(time.Now())
		r.epoch++
		return nil
	}
	if !r.pausedAt.IsZero() {
		return errors.New("Игра на паузе")
	}
	if role == "host" && c.Action == "undo" && len(r.undo) > 0 {
		return r.undoVerdict()
	}
	var before []byte
	if role == "host" && (c.Action == "right" || c.Action == "wrong" || c.Action == "show" || c.Action == "settle" || c.Action == "noAnswer" || c.Action == "assign" && r.play != nil && r.play.Kind == "secretNoQuestion") {
		before = r.snapshot()
	}
	phase, current, frame := r.phase, r.current, r.frame
	if err := r.execute(role, c); err != nil {
		return err
	}
	if len(before) > 0 {
		r.undo = before
	} else if c.Action == "pick" || c.Action == "start" || c.Action == "jump" || c.Action == "launchEvent" || c.Action == "adjust" || c.Action == "reset" || c.Action == "finish" || r.phase == "event" || r.event != nil && c.Action == "next" {
		r.undo = nil
	}
	if c.Action == "right" && r.winner != "" && r.event == nil {
		r.chooser = r.winner
	}
	if c.Action == "start" || r.phase == "board" {
		r.ensureChooser()
	}
	if phase != r.phase || current != r.current || frame != r.frame || c.Action == "replay" {
		r.startFrameTimer()
	}
	if phase != r.phase {
		r.startBuzzTimer(time.Now())
	}
	return nil
}
func (r *Room) execute(role string, c Command) error {
	invalid := errors.New("Состояние игры изменилось")
	if c.Action == "bid" || c.Action == "reply" || c.Action == "raise" {
		return r.packageAction(role, c)
	}
	if c.Action == "frame" && role == "host" && r.current >= 0 && (r.phase == "answer" || r.phase == "reading" || r.phase == "open" || r.phase == "timeout") {
		if c.Index < 0 || c.Index >= len(r.bank.Questions[r.current].frames(r.phase == "answer")) {
			return invalid
		}
		r.frame = c.Index
		r.mediaKey = token()
		r.replay++
		return nil
	}
	if r.phase == "event" {
		if err := r.eventAction(role, c, time.Now(), random.IntN); err != nil {
			return err
		}
		// Independent wagers submitted on the same snapshot are all valid.
		if c.Action == "wheelBet" {
			return nil
		}
		r.epoch++
		return nil
	}
	if r.event != nil {
		switch c.Action {
		case "buzz":
			if !r.canRespond(role) {
				return invalid
			}
		case "open", "right", "wrong", "noAnswer", "show", "next", "replay":
		default:
			return invalidEvent
		}
	}
	if r.event != nil && r.event.Kind == bomb && r.phase == "open" && !time.Now().Before(r.event.expires) {
		return invalidEvent
	}
	if c.Action == "buzz" {
		if r.play != nil && r.play.Target != "" && r.play.Target != role {
			return invalid
		}
		if r.phase != "open" || r.player(role) == nil || r.blocked[role] || (!r.buzzEnd.IsZero() && !time.Now().Before(r.buzzEnd)) {
			return invalid
		}
		if r.event != nil && r.event.Kind == bomb {
			r.event.fuse = max(time.Millisecond, time.Until(r.event.expires))
			r.event.expires = time.Time{}
		}
		r.choice = ""
		if c.ID != "" && r.current >= 0 {
			if si := r.bank.Questions[r.current].SI; si != nil && slices.Contains(si.Options, c.ID) {
				r.choice = c.ID
			}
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
	case "assign", "judge", "grade", "settle":
		if err := r.packageAction(role, c); err != nil {
			return err
		}
	case "previewEvent":
		return r.startDemo(c.ID)
	case "launchEvent":
		if err := r.launchEvent(c.ID, time.Now(), random.IntN); err != nil {
			return err
		}
	case "mode":
		if r.phase != "lobby" || !slices.Contains(modeNames, c.ID) {
			return invalid
		}
		if i := slices.Index(r.modes, c.ID); i >= 0 {
			r.modes = slices.Delete(r.modes, i, i+1)
		} else {
			r.modes = append(r.modes, c.ID)
		}
	case "start":
		if r.phase != "lobby" || len(r.bank.Questions) == 0 {
			return invalid
		}
		r.phase = "board"
		r.round = r.bank.Questions[0].Round
		if len(r.modes) > 0 {
			r.planEvents(random.IntN)
		}
		r.page = 0
	case "chooser":
		if r.phase != "board" || r.player(c.ID) == nil || !r.player(c.ID).Online {
			return invalid
		}
		r.chooser = c.ID
	case "jump":
		if r.phase != "board" || !slices.Contains(r.nextRounds(), c.ID) {
			return invalid
		}
		for i, q := range r.bank.Questions {
			if q.Round == c.ID {
				break
			}
			r.used[i] = true
		}
		r.round, r.page = c.ID, 0
	case "page":
		if r.phase != "board" || c.Index < 0 || c.Index >= len(r.pages()) {
			return invalid
		}
		r.page = c.Index
	case "pick":
		if r.phase != "board" || c.Index < 0 || c.Index >= len(r.bank.Questions) || r.bank.Questions[c.Index].Round != r.round || r.used[c.Index] {
			return invalid
		}
		r.pickSI(c.Index)
	case "open":
		if r.phase != "reading" && r.phase != "timeout" {
			return invalid
		}
		r.phase = "open"
		if r.play != nil && (r.play.Kind == "stakeAll" || r.play.Kind == "forAll") {
			r.phase = "collect"
			if n := r.bank.Questions[r.current].SI.AnswerDuration; n > 0 && n <= 86400 {
				r.play.Deadline = time.Now().Add(time.Duration(n) * time.Second)
			}
		}
		if r.event != nil && r.event.Kind == bomb {
			r.event.expires = time.Now().Add(r.event.fuse)
		}
	case "noAnswer":
		if r.event == nil || r.phase != "open" {
			return invalid
		}
		r.eventVerdict(c.Action)
	case "right", "wrong":
		if r.phase != "buzz" {
			return invalid
		}
		if r.event != nil {
			r.eventVerdict(c.Action)
			break
		}
		p := r.player(r.winner)
		points := r.bank.Questions[r.current].Points
		if r.play != nil {
			points = r.play.Price
		}
		if c.Action == "right" {
			p.Streak++
			p.Score += points
			r.reveal()
		} else {
			p.Streak = 0
			if r.play != nil {
				if r.play.Kind != "noRisk" {
					p.Score -= points
				}
				r.winner = ""
				r.reveal()
				break
			}
			p.Score -= points
			r.blocked[p.ID] = true
			r.winner = ""
			r.phase = "retry"
		}
	case "show":
		if r.current < 0 || r.phase == "answer" {
			return invalid
		}
		if r.event != nil {
			r.eventVerdict("show")
		}
		r.reveal()
		r.winner = ""
	case "next":
		if r.phase != "answer" {
			return invalid
		}
		if r.event != nil && r.event.Stage == "roundResult" {
			r.continueSeries(time.Now())
		} else {
			r.afterCard()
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
		r.play = nil
		r.phase = "final"
		r.current = -1
		r.winner = ""
	case "reset":
		if r.phase != "final" {
			return invalid
		}
		r.phase = "lobby"
		r.chooser = ""
		r.transferKey = ""
		r.savedBank = false
		r.round = ""
		r.used = map[int]bool{}
		r.series = eventSeries{}
		r.event = nil
		r.blocked = nil
		for _, p := range r.players {
			p.Score = 0
			p.Streak = 0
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
	if r.preview != nil && (role == "host" || role == "tv") {
		d := r.preview
		v := d.view(role)
		v["demo"] = true
		v["host"] = r.online("host")
		if role == "tv" {
			v["invite"] = r.invite
		}
		if role == "host" && d.event.Kind != roulette {
			v["event"] = d.eventSnapshot(d.event.Actor)
		}
		return v
	}
	players := make([]Player, len(r.players))
	for i, p := range r.players {
		players[i] = *p
	}
	v := map[string]any{"role": role, "code": r.code, "phase": r.phase, "players": players, "winner": r.winner, "blocked": r.blocked[role], "epoch": r.epoch, "round": r.round, "host": r.online("host"), "name": r.bank.Name, "total": len(r.bank.Questions), "played": len(r.used), "replay": r.replay}
	if role == "host" {
		if r.phase == "lobby" && len(r.bank.Questions) > 0 && r.bank.Questions[0].SI != nil {
			v["siq"] = true
			v["bankVersion"] = r.bankVersion
		}
		v["base"] = base
		if r.phase == "buzz" {
			v["choice"] = r.choice
		}
		v["canUndo"] = len(r.undo) > 0
		v["saveFailed"] = r.saveFailed
		if r.transferKey != "" && time.Now().Before(r.transferUntil) {
			v["transfer"] = r.transferKey
			v["transferID"] = r.transferID
		}
		v["modes"] = append([]string{}, r.modes...)
		if r.phase == "board" || r.phase == "lobby" {
			restrictions := map[string]string{}
			seats := r.seats()
			for _, kind := range modeNames {
				if msg := r.unavailable(kind, seats); msg != "" {
					restrictions[kind] = msg
				}
			}
			v["eventLimits"] = restrictions
		}
	}
	if r.event != nil {
		v["event"] = r.eventSnapshot(role)
		if !r.canRespond(role) {
			v["blocked"] = true
		}
	}
	if role == "tv" {
		v["invite"] = r.invite
		v["base"] = base
		v["addresses"] = addresses
	}
	if r.phase == "board" {
		v["chooser"] = r.chooser
		if role == "host" {
			v["nextRounds"] = r.nextRounds()
			counts := map[string]int{}
			n := 0
			for i, q := range r.bank.Questions {
				if _, ok := counts[q.Round]; !ok {
					counts[q.Round] = n
				}
				if !r.used[i] {
					n++
				}
			}
			v["skipCounts"] = counts
		}
		pages := r.pages()
		if len(pages) > 1 {
			seen := map[string]bool{}
			split := false
			for _, page := range pages {
				last := ""
				for _, tile := range page {
					if tile.Topic != last && seen[tile.Topic] {
						split = true
					}
					seen[tile.Topic] = true
					last = tile.Topic
				}
			}
			if !split {
				v["topicCount"] = len(seen)
			}
		}
		if n := len(r.finalTopics()); n > 0 {
			v["topicsLeft"] = n
		}
		v["board"] = pages[r.page]
		v["page"] = r.page
		v["pages"] = len(pages)
	}
	if r.current >= 0 {
		r.questionView(role, v)
	}
	v["paused"] = !r.pausedAt.IsZero()
	if r.phase == "open" && !r.buzzEnd.IsZero() {
		now := time.Now()
		if !r.pausedAt.IsZero() {
			now = r.pausedAt
		}
		v["buzzLeft"] = max(0, r.buzzEnd.Sub(now).Milliseconds())
		v["buzzLimit"] = buzzWindow.Milliseconds()
	}
	v["effects"], v["mediaLevel"] = r.effects, r.media
	if !r.pausedAt.IsZero() {
		if r.play != nil && r.phase == "collect" && !r.play.Deadline.IsZero() {
			v["timeLeft"] = max(0, r.play.Deadline.Sub(r.pausedAt).Milliseconds())
		}
		if e, ok := v["event"].(eventView); ok && r.event.Kind != bomb {
			e.Remaining = max(0, r.event.expires.Sub(r.pausedAt).Milliseconds())
			v["event"] = e
		}
	}
	return v
}
