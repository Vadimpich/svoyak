package main

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"net"
	"strings"
	"testing"
	"time"
)

func TestNetworkAddressPriority(t *testing.T) {
	lan := net.Interface{Name: "Wi-Fi", Flags: net.FlagBroadcast, HardwareAddr: net.HardwareAddr{1, 2, 3, 4, 5, 6}}
	ip := net.ParseIP("192.168.10.8")
	other := net.ParseIP("10.10.1.4")
	tunnel := net.Interface{Name: "happ-xray", Flags: net.FlagUp | net.FlagRunning}
	if addressScore(tunnel, other, other.String()) >= addressScore(lan, ip, other.String()) {
		t.Fatal("Layer 3 tunnel should not override Ethernet")
	}
	if addressScore(lan, ip, ip.String()) <= addressScore(lan, other, ip.String()) {
		t.Fatal("route priority")
	}
	for _, name := range []string{"vEthernet (WSL)", "Docker", "tun0", "Tailscale", "VPN"} {
		v := lan
		v.Name = name
		if addressScore(v, other, other.String()) >= addressScore(lan, ip, other.String()) {
			t.Fatal(name)
		}
	}
}
func TestPackageImportAndDisclosure(t *testing.T) {
	var buf bytes.Buffer
	w := zip.NewWriter(&buf)
	f, _ := w.Create("content.xml")
	f.Write([]byte(`<package name="Тест" version="5"><rounds><round name="I"><themes><theme name="Тема"><questions>
<question price="-1"/>
<question price="100"><params><param name="question"><item placement="replic">Подсказка ведущему</item><item type="image" waitForFinish="False">A.jpg</item><item type="image" waitForFinish="False">B.jpg</item><item type="audio">C.mp3</item></param><param name="answer"><item type="video">D.mp4</item></param></params><right><answer>Секрет</answer></right></question>
<question price="200"><type name="bagcat"><param name="cost">[100;500]</param><param name="knows">before</param></type><scenario><atom>Текст</atom><atom type="marker"/><atom>Расшифровка</atom></scenario><right><answer>Ответ</answer></right></question>
</questions></theme></themes></round></rounds></package>`))
	for _, file := range []string{"Images/A.jpg", "Images/B.jpg", "Audio/C.mp3", "Video/D.mp4"} {
		f, _ = w.Create(file)
		f.Write([]byte("fixture"))
	}
	w.Close()
	r := newRoom("9241")
	r.assets = map[string]*zip.File{}
	b, warn, err := readSIQ(buf.Bytes(), r.code, r.assets)
	if err != nil || warn != "" || len(b.Questions) != 2 || len(r.assets) != 4 {
		t.Fatal(err, warn, b)
	}
	r.bank = b
	r.pickSI(0)
	a := b.Questions[0].SI
	if len(a.More) != 1 || len(a.More[0].Images) != 1 || a.More[0].Sound == "" || len(a.Answers) != 1 {
		t.Fatal(a)
	}
	for _, role := range []string{"tv", "person"} {
		payload, _ := json.Marshal(r.view(role))
		for _, secret := range []string{"Секрет", "Подсказка ведущему", a.Answers[0].Media} {
			if strings.Contains(string(payload), secret) {
				t.Fatal(role, string(payload))
			}
		}
	}
	if err := r.apply("host", Command{Action: "frame", Index: 1}); err != nil || r.view("tv")["sound"] == nil {
		t.Fatal(err)
	}
	r.reveal()
	if r.view("tv")["mediaKind"] != "video" || r.frame != 0 {
		t.Fatal("answer frame")
	}
	s := b.Questions[1].SI
	if s.Kind != "secretPublicPrice" || s.Price.Step != 400 || s.Answers[0].Text != "Расшифровка" {
		t.Fatal(s)
	}
}

func TestSIQModernMedia(t *testing.T) {
	var buf bytes.Buffer
	w := zip.NewWriter(&buf)
	f, _ := w.Create("content.xml")
	f.Write([]byte(`<package version="5"><rounds><round><themes><theme name="Тест"><questions>
<question price="300"><params>
<param name="question"><item type="image" waitForFinish="False">A.AVIF</item><item type="audio">B.opus</item></param>
<param name="answer"><item type="image">missing.jpg</item></param>
</params><right><answer>Текст</answer></right></question>
</questions></theme></themes></round></rounds></package>`))
	for _, file := range []string{"Images/A.AVIF", "Audio/B.opus"} {
		f, _ = w.Create(file)
		f.Write([]byte("fixture"))
	}
	w.Close()
	for _, assets := range []map[string]*zip.File{nil, {}} {
		b, warn, err := readSIQ(buf.Bytes(), "4567", assets)
		if err != nil || len(b.Questions) != 1 || !strings.Contains(warn, "Пропущено вложений: 1. Проверьте «Тест», 300") {
			t.Fatal(err, warn)
		}
		q := b.Questions[0]
		if b.validate() != nil || mediaKind(q.Media) != "image" || mediaKind(q.SI.First.Sound) != "audio" || q.Answer != "Текст" {
			t.Fatal(q)
		}
		if assets != nil && (assetType(q.Media) != "image/avif" || assetType(q.SI.First.Sound) != "audio/ogg") {
			t.Fatal("incorrect asset type")
		}
	}
}

func TestPackageFinal(t *testing.T) {
	r := newRoom("5432")
	r.bank.Questions = []Question{{Round: "Финал", Topic: "A", SI: &SIQuestion{Final: true, Kind: "stakeAll"}}, {Round: "Финал", Topic: "B", Text: "Вопрос", Answer: "Тайна", SI: &SIQuestion{Final: true, Kind: "stakeAll"}}}
	r.players = []*Player{{ID: "a", Score: 300, Online: true}, {ID: "b", Score: 400, Online: true}, {ID: "c", Online: true}}
	act := func(role string, c Command) {
		t.Helper()
		c.Epoch = r.epoch
		if e := r.apply(role, c); e != nil {
			t.Fatal(c, e)
		}
	}
	act("host", Command{Action: "start"})
	act("host", Command{Action: "pick"})
	if !r.used[0] || r.phase != "board" {
		t.Fatal("topic elimination")
	}
	act("host", Command{Action: "pick", Index: 1})
	if r.view("tv")["question"] != nil {
		t.Fatal("early reveal")
	}
	act("a", Command{Action: "bid", Stake: 100})
	act("b", Command{Action: "bid", Stake: 400})
	if r.apply("c", Command{Action: "bid", Epoch: r.epoch, Stake: 1}) == nil {
		t.Fatal("invalid stake")
	}
	act("host", Command{Action: "assign"})
	act("host", Command{Action: "open"})
	act("a", Command{Action: "reply", ID: "Тайна"})
	act("b", Command{Action: "reply", ID: "Вариант"})
	act("host", Command{Action: "judge"})
	if r.view("tv")["replies"] != nil || r.view("a")["stakes"] != nil {
		t.Fatal("private bets")
	}
	act("host", Command{Action: "grade", ID: "a", Delta: 1})
	act("host", Command{Action: "grade", ID: "b", Delta: -1})
	act("host", Command{Action: "settle"})
	if r.player("a").Score != 400 || r.player("b").Score != 0 {
		t.Fatal("settlement")
	}
	act("host", Command{Action: "next"})
	if r.phase != "final" {
		t.Fatal(r.phase)
	}
}

func TestFirstCorrect(t *testing.T) {
	r := newRoom("3434")
	r.players = []*Player{{ID: "a", Online: true}, {ID: "b", Online: true}}
	r.bank.Questions[0].SI = &SIQuestion{Kind: "forAll", AnswerDuration: 20, FirstCorrect: true}
	r.pickSI(0)
	if err := r.apply("host", Command{Action: "open"}); err != nil || r.play.Deadline.IsZero() {
		t.Fatal("timer", err)
	}
	for _, id := range []string{"b", "a"} {
		if err := r.apply(id, Command{Action: "reply", Epoch: r.epoch, ID: "Answer"}); err != nil {
			t.Fatal(err)
		}
	}
	r.play.Deadline = time.Now().Add(-time.Second)
	mu.Lock()
	r.scheduleEvent()
	mu.Unlock()
	for limit := time.Now().Add(time.Second); ; {
		mu.Lock()
		done := r.phase == "judge"
		mu.Unlock()
		if done {
			break
		}
		if time.Now().After(limit) {
			t.Fatal("collection did not expire")
		}
		time.Sleep(time.Millisecond)
	}
	for _, id := range []string{"a", "b"} {
		if err := r.apply("host", Command{Action: "grade", Epoch: r.epoch, ID: id, Delta: 1}); err != nil {
			t.Fatal(err)
		}
	}
	if err := r.apply("host", Command{Action: "settle", Epoch: r.epoch}); err != nil || r.player("a").Score != 0 || r.player("b").Score != 100 {
		t.Fatal("first correct", err)
	}
}
func TestPackageDirect(t *testing.T) {
	for _, kind := range []string{"noRisk", "secret", "stake", "secretNoQuestion"} {
		r := newRoom("7777")
		r.players = []*Player{{ID: "a", Score: 500, Online: true}, {ID: "b", Score: 800, Online: true}}
		r.bank.Questions[0].SI = &SIQuestion{Kind: kind}
		r.pickSI(0)
		if kind == "stake" {
			if err := r.apply("a", Command{Action: "raise", Stake: 500}); err != nil {
				t.Fatal(err)
			}
			if r.apply("b", Command{Action: "raise", Stake: 600}) == nil {
				t.Fatal("all-in")
			}
		}
		if err := r.apply("host", Command{Action: "assign", ID: "a", Stake: 500}); err != nil {
			t.Fatal(err)
		}
		if kind == "secretNoQuestion" {
			if r.phase != "answer" || r.player("a").Score != 1000 {
				t.Fatal(kind)
			}
			continue
		}
		r.apply("host", Command{Action: "open", Epoch: r.epoch})
		if r.apply("b", Command{Action: "buzz", Epoch: r.epoch}) == nil {
			t.Fatal("wrong seat")
		}
		r.apply("a", Command{Action: "buzz", Epoch: r.epoch})
		r.apply("host", Command{Action: "wrong", Epoch: r.epoch})
		want := 0
		if kind == "noRisk" {
			want = 500
		}
		if r.player("a").Score != want || r.phase != "answer" {
			t.Fatal(kind)
		}
	}
}
