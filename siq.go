package main

import (
	"cmp"
	"fmt"
	"regexp"
	"slices"
	"strconv"
	"strings"
)

type numberSet struct {
	Min  int `xml:"minimum,attr"`
	Max  int `xml:"maximum,attr"`
	Step int `xml:"step,attr"`
}
type siParam struct {
	Name  string    `xml:"name,attr"`
	Value string    `xml:",chardata"`
	Items []item    `xml:"item"`
	Price numberSet `xml:"numberSet"`
	Group []siParam `xml:"param"`
}
type Frame struct {
	Images  []string
	Link    string
	Above   bool
	Text    string
	Media   string
	Sound   string
	Oral    string
	Seconds float64
}
type SIQuestion struct {
	AnswerDuration                   int
	FirstCorrect                     bool
	Kind                             string
	Final                            bool
	Theme, Comment, Wrong, Deviation string
	Self                             bool
	Price                            numberSet
	First                            Frame
	More, Answers                    []Frame
	Options                          []string
}

const manualCheck = "Ответ проверяет ведущий вручную"

var assetPath = regexp.MustCompile(`^/asset/[0-9]{4}/[a-f0-9]{32}\.[a-z0-9]+$`)

func validMedia(m string) bool {
	return m == "" || mediaRE.MatchString(m) || assetPath.MatchString(m) || strings.HasPrefix(m, "data:text/html;base64,") && len(m) < 180000
}
func validSI(s *SIQuestion) bool {
	if s == nil {
		return true
	}
	if s.Price.Min < 0 || s.Price.Max < 0 || s.Price.Step < 0 || s.Price.Max > 1000000 || s.Price.Min > 1000000 {
		return false
	}
	for _, frames := range [][]Frame{{s.First}, s.More, s.Answers} {
		for _, f := range frames {
			if f.Link != "" && !strings.HasPrefix(f.Link, "https://") {
				return false
			}
			for _, m := range f.Images {
				if !validMedia(m) {
					return false
				}
			}
			if !validMedia(f.Media) || !validMedia(f.Sound) {
				return false
			}
		}
	}
	return true
}
func (s *SIQuestion) parse(q *Question, atoms []item, params []siParam, load func(item) string) string {
	var ask, answer []item
	side := &ask
	for _, a := range atoms {
		if a.Kind == "marker" {
			side = &answer
			continue
		}
		*side = append(*side, a)
	}
	note := ""
	knows := ""
	for _, p := range params {
		v := strings.TrimSpace(p.Value)
		switch p.Name {
		case "question":
			ask = p.Items
		case "answer":
			answer = p.Items
		case "answerDeviation":
			s.Deviation = v
		case "answerDuration":
			s.AnswerDuration, _ = strconv.Atoi(v)
		case "completionMode":
			s.FirstCorrect = v == "firstCorrect"
		case "theme":
			s.Theme = v
		case "self", "selectionMode":
			s.Self = v == "true" || v == "any"
		case "knows":
			knows = v
		case "price", "cost":
			s.Price = p.Price
			if v != "" {
				nums := regexp.MustCompile(`[0-9]+`).FindAllString(v, 3)
				for i, n := range nums {
					*[]*int{&s.Price.Min, &s.Price.Max, &s.Price.Step}[i], _ = strconv.Atoi(n)
				}
			}
		case "answerOptions":
			for i, opt := range p.Group {
				label := strings.TrimSpace(opt.Value)
				for _, it := range opt.Items {
					if it.Kind == "text" || it.Kind == "" {
						label += it.Value
					} else {
						note = "Медиа в вариантах ответа требуют ручной проверки"
					}
				}
				if label != "" {
					s.Options = append(s.Options, fmt.Sprintf("%s. %s", cmp.Or(opt.Name, strconv.Itoa(i+1)), label))
				}
			}
		case "answerType":
			if v == "point" || v == "client" {
				note = manualCheck
			}
		}
	}
	switch s.Kind {
	case "":
		if s.Final {
			s.Kind = "stakeAll"
		}
	case "simple", "withButton":
		s.Kind = ""
	case "auction":
		s.Kind = "stake"
	case "cat", "bagcat":
		s.Kind = "secret"
		if knows == "before" {
			s.Kind = "secretPublicPrice"
		} else if knows == "never" {
			s.Kind = "secretNoQuestion"
		}
	case "sponsored", "forYourself":
		s.Kind = "noRisk"
	case "secret", "secretPublicPrice", "secretNoQuestion", "noRisk", "stake", "stakeAll", "forAll":
	default:
		note = "Неизвестный тип " + s.Kind + ", играется как обычный вопрос"
		s.Kind = ""
	}
	frames := func(items []item) []Frame {
		var out []Frame
		var f Frame
		flush := func() {
			if f.Media != "" || f.Sound != "" || f.Text != "" || f.Oral != "" || f.Link != "" {
				out = append(out, f)
			}
			f = Frame{}
		}
		for _, it := range items {
			val := strings.TrimSpace(it.Value)
			if val == "" {
				continue
			}
			if strings.HasPrefix(val, "https://") && it.Kind != "" && it.Kind != "text" && it.Kind != "say" {
				f.Link = val
				note = "Внешняя ссылка открывается вручную"
			} else {
				switch it.Kind {
				case "", "text", "say":
					if it.Kind == "say" || it.Placement == "replic" {
						f.Oral = strings.TrimSpace(f.Oral + "\n" + val)
					} else {
						f.Text = strings.TrimSpace(f.Text + "\n" + val)
					}
				case "audio", "voice":
					if f.Sound != "" {
						flush()
					}
					f.Sound = load(it)
				case "image", "video", "html":
					if f.Media != "" && it.Kind == "image" && mediaKind(f.Media) == "image" {
						if m := load(it); m != "" {
							f.Images = append(f.Images, m)
						}
					} else {
						if f.Media != "" {
							flush()
						}
						f.Above = f.Text != ""
						f.Media = load(it)
					}
				default:
					note = "Неподдерживаемое содержимое " + it.Kind
					continue
				}
			}
			if !strings.EqualFold(it.Wait, "false") && it.Time != "-1" {
				for _, part := range strings.Split(cmp.Or(it.Duration, it.Time, "0"), ":") {
					n, _ := strconv.ParseFloat(part, 64)
					f.Seconds = f.Seconds*60 + n
				}
				if f.Seconds < 0 || !(f.Seconds <= 86400) {
					f.Seconds = 0
				}
				flush()
			}
		}
		flush()
		for i := range out {
			if out[i].Media == "" {
				out[i].Media = out[i].Sound
				out[i].Sound = ""
			}
		}
		return out
	}
	fs := frames(ask)
	if len(fs) > 0 {
		first := fs[0]
		q.Text = first.Text
		q.Media = first.Media
		first.Text = ""
		first.Media = ""
		s.First = first
		s.More = fs[1:]
	}
	s.Answers = frames(answer)
	return note
}
func (q Question) frames(answer bool) []Frame {
	f := Frame{}
	if answer && q.SI == nil {
		return nil
	}
	if q.SI != nil {
		if answer {
			return q.SI.Answers
		}
		f = q.SI.First
	}
	f.Text = q.Text
	f.Media = q.Media
	out := []Frame{f}
	if q.SI != nil {
		out = append(out, q.SI.More...)
	}
	return out
}
func (b Bank) refs() []string {
	var refs []string
	for _, q := range b.Questions {
		for _, f := range slices.Concat(q.frames(false), q.frames(true)) {
			for _, m := range append([]string{f.Media, f.Sound}, f.Images...) {
				if strings.HasPrefix(m, "/asset/") {
					refs = append(refs, m)
				}
			}
		}
	}
	return refs
}
