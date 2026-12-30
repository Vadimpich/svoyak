package main

import (
	"errors"
	"fmt"
	"maps"
	"path"
	"slices"
	"strings"
	"time"
)

type packagePlay struct {
	Deadline     time.Time
	Order        []string
	HighBid      int
	Leader       string
	AllIn        bool
	Kind, Target string
	Price        int
	Stakes       map[string]int
	Replies      map[string]string
	Results      map[string]int
	Eligible     []string
}

var invalidSI = errors.New("Проверьте участника и ставку")

func (r *Room) finalTopics() []string {
	var topics []string
	for i, q := range r.bank.Questions {
		if q.Round == r.round && !r.used[i] && q.SI != nil && q.SI.Final && !slices.Contains(topics, q.Topic) {
			topics = append(topics, q.Topic)
		}
	}
	return topics
}
func (r *Room) pickSI(index int) {
	q := r.bank.Questions[index]
	if q.SI != nil && q.SI.Final {
		if len(r.finalTopics()) > 1 {
			for i, c := range r.bank.Questions {
				if c.Round == r.round && c.Topic == q.Topic {
					r.used[i] = true
				}
			}
			return
		}
		for i, c := range r.bank.Questions {
			if c.Round == r.round && i != index {
				r.used[i] = true
			}
		}
	}
	r.startQuestion(index)
	if q.SI == nil || q.SI.Kind == "" {
		return
	}
	p := &packagePlay{Kind: q.SI.Kind, Price: q.Points, Stakes: map[string]int{}, Replies: map[string]string{}, Results: map[string]int{}}
	for _, id := range r.seats() {
		if p.Kind == "stakeAll" && r.player(id).Score < 1 {
			continue
		}
		p.Eligible = append(p.Eligible, id)
		if p.Kind == "forAll" {
			p.Stakes[id] = q.Points
		}
	}
	r.play = p
	if p.Kind != "forAll" {
		r.phase = "setup"
	}
}
func (r *Room) reveal() {
	r.phase = "answer"
	r.frame = 0
	r.replay++
	r.mediaKey = token()
}
func (r *Room) packageAction(role string, c Command) error {
	p := r.play
	if p == nil {
		return invalidSI
	}
	q := r.bank.Questions[r.current]
	if role != "host" {
		if !slices.Contains(p.Eligible, role) {
			return invalidSI
		}
		switch c.Action {
		case "raise":
			if p.Kind != "stake" || r.phase != "setup" || p.Leader == role {
				return invalidSI
			}
			score := r.player(role).Score
			all := c.Stake == score && score >= q.Points
			if c.Stake < q.Points || c.Stake <= p.HighBid || c.Stake > max(q.Points, score) || (p.AllIn && !all) {
				return invalidSI
			}
			p.HighBid = c.Stake
			p.Leader = role
			p.AllIn = all
		case "bid":
			if p.Kind != "stakeAll" || r.phase != "setup" || p.Stakes[role] != 0 || c.Stake < 1 || c.Stake > r.player(role).Score {
				return invalidSI
			}
			p.Stakes[role] = c.Stake
		case "reply":
			if !p.Deadline.IsZero() && !time.Now().Before(p.Deadline) {
				return invalidSI
			}
			if r.phase != "collect" || p.Stakes[role] == 0 || p.Replies[role] != "" || strings.TrimSpace(c.ID) == "" || len(c.ID) > 1000 {
				return invalidSI
			}
			p.Replies[role] = strings.TrimSpace(c.ID)
			p.Order = append(p.Order, role)
		default:
			return invalidSI
		}
		return nil
	}
	switch c.Action {
	case "assign":
		if r.phase != "setup" {
			return invalidSI
		}
		if p.Kind == "stakeAll" {
			if len(p.Stakes) == 0 {
				return invalidSI
			}
		} else {
			player := r.player(c.ID)
			if player == nil || !player.Online {
				return invalidSI
			}
			switch p.Kind {
			case "noRisk":
				p.Price = 2 * q.Points
			case "stake":
				if p.Leader != "" && (c.ID != p.Leader || c.Stake != p.HighBid) {
					return invalidSI
				}
				if c.Stake < q.Points || c.Stake > max(q.Points, player.Score) {
					return invalidSI
				}
				p.Price = c.Stake
			default:
				n := q.SI.Price
				if c.Stake < 1 || c.Stake > 1000000 || c.Stake < n.Min || (n.Max > 0 && c.Stake > n.Max) || (n.Min > 0 && n.Max == 0 && n.Min != c.Stake) || (n.Step > 0 && (c.Stake-n.Min)%n.Step != 0) {
					return invalidSI
				}
				p.Price = c.Stake
			}
			p.Target = c.ID
			if p.Kind == "secretNoQuestion" {
				player.Score += p.Price
				r.winner = c.ID
				r.reveal()
				return nil
			}
		}
		r.phase = "reading"
		r.replay++
	case "judge":
		if r.phase != "collect" {
			return invalidSI
		}
		r.phase = "judge"
	case "grade":
		if r.phase != "judge" || p.Stakes[c.ID] == 0 || c.Delta < -1 || c.Delta > 1 {
			return invalidSI
		}
		p.Results[c.ID] = c.Delta
	case "settle":
		if r.phase != "judge" || len(p.Results) != len(p.Stakes) {
			return invalidSI
		}
		if q.SI.FirstCorrect {
			found := false
			for _, id := range p.Order {
				if found {
					p.Results[id] = 0
				} else if p.Results[id] == 1 {
					found = true
				}
			}
			if found {
				for id := range p.Results {
					if p.Replies[id] == "" {
						p.Results[id] = 0
					}
				}
			}
		}
		for id, n := range p.Results {
			r.player(id).Score += n * p.Stakes[id]
		}
		r.reveal()
	default:
		return invalidSI
	}
	return nil
}
func (r *Room) packageView(role string, v map[string]any) {
	p := r.play
	v["kind"] = p.Kind
	if p.Kind == "stake" {
		v["nominal"] = r.bank.Questions[r.current].Points
		v["highBid"] = p.HighBid
		v["leader"] = p.Leader
		v["allIn"] = p.AllIn
		v["eligible"] = slices.Contains(p.Eligible, role)
	}
	v["target"] = p.Target
	if p.Target != "" && p.Target != role {
		v["blocked"] = true
	}
	if p.Kind == "stakeAll" || p.Kind == "forAll" {
		if !p.Deadline.IsZero() && r.phase == "collect" {
			v["timeLeft"] = max(0, time.Until(p.Deadline).Milliseconds())
		}
		v["eligible"] = slices.Contains(p.Eligible, role)
		v["bid"] = p.Stakes[role]
		v["submitted"] = p.Replies[role] != ""
		v["bids"] = len(p.Stakes)
		v["expected"] = len(p.Eligible)
		v["received"] = len(p.Replies)
		if (role == "host" && r.phase == "judge") || r.phase == "answer" {
			v["order"] = slices.Clone(p.Order)
			v["firstCorrect"] = r.bank.Questions[r.current].SI.FirstCorrect
			v["stakes"] = maps.Clone(p.Stakes)
			v["replies"] = maps.Clone(p.Replies)
			v["grades"] = maps.Clone(p.Results)
		}
	}
}
func mediaKind(m string) string {
	if strings.HasPrefix(m, "data:text/html;base64,") {
		return "html"
	}
	if m == "" {
		return ""
	}
	if strings.HasPrefix(m, "data:") {
		return strings.Split(strings.TrimPrefix(m, "data:"), "/")[0]
	}
	switch path.Ext(m) {
	case ".mp4", ".m4v", ".mov", ".webm":
		return "video"
	case ".mp3", ".ogg", ".opus", ".wav", ".aac", ".m4a", ".flac":
		return "audio"
	}
	return "image"
}
func (r *Room) questionView(role string, v map[string]any) {
	q := r.bank.Questions[r.current]
	if r.play != nil {
		r.packageView(role, v)
		q.Points = r.play.Price
		if r.phase == "setup" {
			if role == "host" {
				v["priceRange"] = q.SI.Price
				v["self"] = q.SI.Self
				v["nominal"] = q.Points
				v["theme"] = q.SI.Theme
			}
			if r.play.Kind == "secretPublicPrice" {
				v["theme"] = q.SI.Theme
				v["priceRange"] = q.SI.Price
			}
			return
		}
		if q.SI.Theme != "" {
			q.Topic = q.SI.Theme
		}
	}
	if r.event != nil {
		q.Points = r.event.Amount
	}
	answer := r.phase == "answer"
	frames := q.frames(answer)
	if q.SI != nil {
		for _, opt := range q.SI.Options {
			if key, _, ok := strings.Cut(opt, ". "); ok && strings.EqualFold(key, strings.TrimSpace(q.Answer)) {
				q.Answer = opt
				break
			}
		}
		if role == "host" {
			v["comment"] = q.SI.Comment
			v["wrong"] = q.SI.Wrong
			v["deviation"] = q.SI.Deviation
		}
		if !answer {
			v["options"] = q.SI.Options
		}
	}
	q.SI = nil
	if role != "host" && !answer {
		q.Answer = ""
	}
	q.Text = ""
	q.Media = ""
	if r.frame < len(frames) {
		f := frames[r.frame]
		q.Text = f.Text
		if role == "host" {
			v["oral"] = f.Oral
			v["seconds"] = f.Seconds
		}
		if f.Oral != "" && q.Text == "" && !answer {
			q.Text = "Слушайте ведущего"
		}
		if role == "host" || role == "tv" {
			v["frame"] = r.frame
			v["frames"] = len(frames)
			v["images"] = f.Images
			v["above"] = f.Above
			v["link"] = f.Link
			q.Media = f.Media
			v["mediaKind"] = mediaKind(q.Media)
			if strings.HasPrefix(q.Media, "data:") && mediaKind(q.Media) != "html" {
				q.Media = fmt.Sprintf("/media/%s/%s/%s", mediaKind(q.Media), r.code, r.mediaKey)
			}
			if f.Sound != "" {
				v["sound"] = f.Sound
			}
		}
	}
	if answer && q.Text == q.Answer {
		q.Text = ""
	}
	v["question"] = q
	if role == "tv" {
		v["questionIndex"] = r.current
	}
}
