package main

import (
	"archive/zip"
	"bytes"
	"encoding/xml"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// SIQ_TEST_DIR points at an optional local collection. No package data is committed.
func TestSIQCollection(t *testing.T) {
	dir := os.Getenv("SIQ_TEST_DIR")
	if dir == "" {
		t.Skip("set SIQ_TEST_DIR to test local packages")
	}
	entries, err := os.ReadDir(dir)
	if err != nil {
		t.Fatal(err)
	}
	count := 0
	for _, entry := range entries {
		if entry.IsDir() || !strings.EqualFold(filepath.Ext(entry.Name()), ".siq") {
			continue
		}
		count++
		t.Run(entry.Name(), func(t *testing.T) {
			data, err := os.ReadFile(filepath.Join(dir, entry.Name()))
			if err != nil {
				t.Fatal(err)
			}
			z, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
			if err != nil {
				t.Fatal(err)
			}
			var p pack
			files := map[string]bool{}
			for _, f := range z.File {
				files[filename(f.Name)] = true
				if filename(f.Name) == "content.xml" {
					doc, err := unpack(f, 24<<20)
					if err != nil {
						t.Fatal(err)
					}
					if err = xml.Unmarshal(doc, &p); err != nil {
						t.Fatal(err)
					}
				}
			}
			expected := 0
			// Compare media against files actually supplied by the author.
			referenced := map[string]bool{}
			checkItems := func(items []item) {
				for _, it := range items {
					switch it.Kind {
					case "image", "audio", "video", "voice":
						name := filename(strings.TrimPrefix(strings.TrimSpace(it.Value), "@"))
						if files[name] {
							referenced[name] = true
						} else {
							t.Logf("not in archive: %s", name)
						}
					}
				}
			}
			for _, round := range p.Rounds {
				for _, theme := range round.Themes {
					for _, q := range theme.Questions {
						if q.Price != -1 {
							expected++
							checkItems(q.Atoms)
							for _, param := range q.Params {
								checkItems(param.Items)
							}
						}
					}
				}
			}
			r := newRoom("4567")
			r.assets = map[string]*zip.File{}
			b, warn, err := readSIQ(data, r.code, r.assets)
			if err != nil {
				t.Fatal(err)
			}
			if warn != "" {
				t.Log(warn)
			}
			if err = b.validate(); err != nil {
				t.Fatal(err)
			}
			if len(b.Questions) != expected {
				t.Errorf("%d questions, expected %d", len(b.Questions), expected)
			}
			for _, ref := range b.refs() {
				if f := r.assets[ref]; f != nil {
					delete(referenced, filename(f.Name))
				} else {
					t.Errorf("unresolved asset: %s", ref)
				}
			}
			for name := range referenced {
				t.Errorf("file in archive but missing from imported questions: %s", name)
			}
			r.bank = b
			r.players = []*Player{{ID: "a", Online: true, Score: 1000}, {ID: "b", Online: true, Score: 1000}}
			act := func(role string, c Command) {
				t.Helper()
				c.Epoch = r.epoch
				if err := r.apply(role, c); err != nil {
					t.Fatalf("question %d %s %s: %v", r.current, r.phase, c.Action, err)
				}
			}
			host := func(action string) { t.Helper(); act("host", Command{Action: action}) }
			host("start")
			eliminated, skipped, played := 0, 0, 0
			for i, q := range b.Questions {
				if r.used[i] {
					continue
				}
				act("host", Command{Action: "pick", Index: i})
				if r.phase == "board" {
					eliminated++
					continue
				}
				if q.Text == "Материал недоступен" {
					t.Errorf("question %d unavailable", i)
				}
				switch q.SI.Kind {
				case "stakeAll":
					act("a", Command{Action: "bid", Stake: 1})
					host("assign")
				case "stake":
					act("a", Command{Action: "raise", Stake: q.Points})
					act("host", Command{Action: "assign", ID: "a", Stake: q.Points})
				case "secret", "secretPublicPrice", "secretNoQuestion", "noRisk":
					act("host", Command{Action: "assign", ID: "a", Stake: max(1, q.SI.Price.Min)})
				}
				html := false
				if r.phase == "reading" {
					for j, f := range q.frames(false) {
						act("host", Command{Action: "frame", Index: j})
						if r.view("tv")["mediaKind"] != mediaKind(f.Media) {
							t.Fatal("wrong media kind", i, j)
						}
						if mediaKind(f.Media) == "html" {
							html = true
						}
					}
					if html {
						host("show")
						skipped++
					} else {
						host("open")
						if r.phase == "collect" {
							act("a", Command{Action: "reply", ID: "test"})
							host("judge")
							for id := range r.play.Stakes {
								act("host", Command{Action: "grade", ID: id, Delta: 1})
							}
							host("settle")
						} else {
							act("a", Command{Action: "buzz"})
							host("right")
						}
						played++
					}
				}
				for j := range q.frames(true) {
					act("host", Command{Action: "frame", Index: j})
					r.view("tv")
				}
				host("next")
			}
			t.Logf("questions=%d rounds=%d assets=%d played=%d eliminated=%d htmlSkipped=%d", len(b.Questions), len(p.Rounds), len(r.assets), played, eliminated, skipped)
			if r.phase != "final" {
				t.Fatal("game did not finish", r.phase)
			}
		})
	}
	if count == 0 {
		t.Fatal("no SIQ files")
	}
}
