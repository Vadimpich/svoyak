package main

import (
	"archive/zip"
	"bytes"
	"embed"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"github.com/gorilla/websocket"
	"github.com/skip2/go-qrcode"
	"io"
	"io/fs"
	"log"
	"math/rand/v2"
	"mime"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path"
	"runtime"
	"slices"
	"strings"
	"sync"
	"time"
)

//go:embed all:dist
var web embed.FS
var base string
var rooms = map[string]*Room{}
var mu sync.Mutex

type client struct {
	role string
	out  chan any
}

func (c *client) drop(msg string) {
	select {
	case c.out <- map[string]string{"fatal": msg}:
	default:
	}
	close(c.out)
}
func (r *Room) broadcast() {
	r.touched = time.Now()
	for c := range r.clients {
		select {
		case c.out <- r.view(c.role):
		default:
			close(c.out)
			delete(r.clients, c)
		}
	}
}

type Login struct {
	Code, Role, Key, Name, Invite string
	Showcase                      bool
}

func login(l Login, c *client) (*Room, string, string) {
	if l.Role == "tv" && l.Code == "" {
		if len(rooms) >= 100 {
			return nil, "", "Лимит комнат"
		}
		for {
			code := fmt.Sprint(1000 + rand.IntN(9000))
			if rooms[code] == nil {
				r := newRoom(code)
				r.showcase = l.Showcase
				rooms[code] = r
				c.role = "tv"
				return r, r.tvKey, ""
			}
		}
	}
	r := rooms[l.Code]
	if r == nil {
		return nil, "", "Комната не найдена"
	}
	switch {
	case l.Role == "tv" && l.Invite != "" && l.Invite == r.restoreKey:
		r.restoreKey = ""
		c.role = "tv"
		return r, r.tvKey, ""
	case l.Role == "tv" && l.Key == r.tvKey:
		c.role = "tv"
	case l.Role == "host" && l.Invite != "" && l.Invite == r.invite:
		for old := range r.clients {
			if old.role == "host" {
				old.drop("Пульт подключён на другом устройстве")
				delete(r.clients, old)
			}
		}
		r.invite = ""
		r.hostKey = token()
		c.role = "host"
		return r, r.hostKey, ""
	case l.Role == "host" && r.hostKey != "" && l.Key == r.hostKey:
		c.role = "host"
	case l.Role == "player" && l.Invite != "":
		id, key, msg := r.replaceDevice(l.Invite)
		if msg != "" {
			return nil, "", msg
		}
		c.role = id
		return r, key, ""
	case l.Role == "player" && r.sessions[l.Key] != "":
		c.role = r.sessions[l.Key]
		r.player(c.role).Online = true
	case l.Role == "player" && l.Key == "":
		id, key, e := r.join(l.Name)
		if e != nil {
			return nil, "", e.Error()
		}
		c.role = id
		return r, key, ""
	default:
		return nil, "", "Ссылка устарела. Подключитесь заново"
	}
	return r, l.Key, ""
}

var upgrade = websocket.Upgrader{}

func socket(w http.ResponseWriter, req *http.Request) {
	ws, e := upgrade.Upgrade(w, req, nil)
	if e != nil {
		return
	}
	defer ws.Close()
	ws.SetReadLimit(2048)
	ws.SetReadDeadline(time.Now().Add(12 * time.Second))
	var l Login
	if ws.ReadJSON(&l) != nil {
		return
	}
	c := &client{out: make(chan any, 24)}
	mu.Lock()
	r, key, msg := login(l, c)
	if r == nil {
		mu.Unlock()
		ws.WriteJSON(map[string]string{"fatal": msg})
		return
	}
	r.clients[c] = true
	if r.phase == "board" && r.chooser == "" {
		r.ensureChooser()
	}
	if l.Invite != "" || l.Role == "player" && l.Key == "" {
		r.checkpoint()
	}
	c.out <- map[string]string{"key": key, "code": r.code}
	r.broadcast()
	mu.Unlock()
	defer func() {
		mu.Lock()
		defer mu.Unlock()
		if r.clients[c] {
			delete(r.clients, c)
			close(c.out)
		}
		if p := r.player(c.role); p != nil {
			p.Online = r.online(c.role)
		}
		r.broadcast()
		if r.showcase && len(r.clients) == 0 {
			// Give the three screens a chance to reconnect after a brief outage.
			time.AfterFunc(30*time.Second, func() {
				mu.Lock()
				defer mu.Unlock()
				if rooms[r.code] == r && len(r.clients) == 0 {
					if r.eventTimer != nil {
						r.eventTimer.Stop()
					}
					delete(rooms, r.code)
				}
			})
		}
	}()
	ws.SetPongHandler(func(string) error { return ws.SetReadDeadline(time.Now().Add(12 * time.Second)) })
	go func() {
		defer ws.Close()
		ticker := time.NewTicker(3 * time.Second)
		defer ticker.Stop()
		for {
			select {
			case v, ok := <-c.out:
				if !ok {
					return
				}
				ws.SetWriteDeadline(time.Now().Add(10 * time.Second))
				if ws.WriteJSON(v) != nil {
					return
				}
			case <-ticker.C:
				if ws.WriteControl(websocket.PingMessage, nil, time.Now().Add(5*time.Second)) != nil {
					return
				}
			}
		}
	}()
	for {
		var cmd Command
		if ws.ReadJSON(&cmd) != nil {
			return
		}
		mu.Lock()
		if !r.clients[c] {
			mu.Unlock()
			return
		}
		if cmd.Action == "ping" {
			select {
			case c.out <- map[string]bool{"pong": true}:
			default:
			}
		} else if cmd.Action == "react" {
			r.react(c.role, cmd.Index, time.Now())
		} else if err := r.apply(c.role, cmd); err == nil {
			r.scheduleEvent()
			if cmd.Action != "buzz" && cmd.Action != "pair" && cmd.Action != "transfer" && cmd.Action != "cancelTransfer" {
				r.checkpoint()
			}
			r.broadcast()
		} else if cmd.Action != "buzz" {
			select {
			case c.out <- map[string]string{"error": err.Error()}:
			default:
			}
		}
		mu.Unlock()
	}
}
func bankAPI(w http.ResponseWriter, req *http.Request) {
	mu.Lock()
	r := rooms[req.URL.Query().Get("code")]
	key := req.Header.Get("X-Host")
	if r == nil || key == "" || key != r.hostKey {
		mu.Unlock()
		http.Error(w, "Нет доступа", 403)
		return
	}
	b := r.bank
	mu.Unlock()
	w.Header().Set("Content-Type", "application/json")
	if req.Method == "GET" {
		json.NewEncoder(w).Encode(b)
		return
	}
	ext := strings.ToLower(path.Ext(req.URL.Query().Get("file")))
	if req.URL.Path == "/import" && (ext == ".siq" || ext == ".zip") {
		data, err := io.ReadAll(http.MaxBytesReader(w, req.Body, 512<<20))
		if err != nil {
			http.Error(w, "Максимум 512 МБ на пакет", 400)
			return
		}
		assets := map[string]*zip.File{}
		bank, warnings, err := readSIQ(data, r.code, assets)
		if err != nil {
			http.Error(w, err.Error(), 400)
			return
		}
		mu.Lock()
		if r.hostKey != key || r.phase != "lobby" {
			mu.Unlock()
			http.Error(w, "Импорт доступен до игры", 409)
			return
		}
		r.pending = assets
		bank.Notice = warnings
		mu.Unlock()
		json.NewEncoder(w).Encode(map[string]any{"bank": bank, "warnings": warnings})
		return
	}
	req.Body = http.MaxBytesReader(w, req.Body, 128<<20)
	if req.URL.Path == "/import" {
		bank, warnings, e := parseBank(req.Body, req.URL.Query().Get("file"))
		if e != nil {
			http.Error(w, e.Error(), 400)
			return
		}
		json.NewEncoder(w).Encode(map[string]any{"bank": bank, "warnings": warnings})
		return
	}
	var next Bank
	if req.URL.Query().Has("demo") {
		next = demo()
	} else if json.NewDecoder(req.Body).Decode(&next) != nil {
		http.Error(w, "Не удалось загрузить банк, максимум 128 МБ", 400)
		return
	}
	if e := next.validate(); e != nil {
		http.Error(w, e.Error(), 400)
		return
	}
	mu.Lock()
	defer mu.Unlock()
	if r.phase != "lobby" || r.hostKey != key {
		http.Error(w, "Нельзя менять банк во время игры", 409)
		return
	}
	assets := map[string]*zip.File{}
	for _, ref := range next.refs() {
		f := r.pending[ref]
		if f == nil {
			f = r.assets[ref]
		}
		if f == nil {
			http.Error(w, "Повторите импорт пакета. Вложение недоступно", 400)
			return
		}
		assets[ref] = f
	}
	r.assets = assets
	r.pending = nil
	r.bank = next
	r.bankVersion++
	r.savedBank = false
	r.epoch++
	r.broadcast()
	w.Write([]byte("{}"))
}
func serveMedia(w http.ResponseWriter, req *http.Request) {
	mu.Lock()
	r := rooms[req.PathValue("code")]
	if r == nil || r.current < 0 || r.mediaKey != req.PathValue("key") {
		mu.Unlock()
		http.NotFound(w, req)
		return
	}
	frames := r.bank.Questions[r.current].frames(r.phase == "answer")
	if r.frame >= len(frames) {
		mu.Unlock()
		http.NotFound(w, req)
		return
	}
	uri := frames[r.frame].Media
	mu.Unlock()
	if mediaKind(uri) == "html" {
		http.NotFound(w, req)
		return
	}
	header, data, ok := strings.Cut(uri, ",")
	if !ok {
		http.NotFound(w, req)
		return
	}
	content, e := base64.StdEncoding.DecodeString(data)
	if e != nil {
		http.Error(w, "Повреждённое вложение", 400)
		return
	}
	w.Header().Set("Content-Type", strings.TrimSuffix(strings.TrimPrefix(header, "data:"), ";base64"))
	w.Header().Set("Cache-Control", "private, max-age=3600")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	http.ServeContent(w, req, "", time.Time{}, bytes.NewReader(content))
}
func serveAsset(w http.ResponseWriter, req *http.Request) {
	mu.Lock()
	var f *zip.File
	if r := rooms[req.PathValue("code")]; r != nil {
		f = r.assets[req.URL.Path]
		if f == nil {
			f = r.pending[req.URL.Path]
		}
	}
	mu.Unlock()
	if f == nil {
		http.NotFound(w, req)
		return
	}
	data, err := unpack(f, 256<<20)
	if err != nil {
		http.Error(w, "Повреждённое вложение", 400)
		return
	}
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Cache-Control", "private, max-age=3600")
	w.Header().Set("Content-Type", assetType(req.URL.Path))
	http.ServeContent(w, req, "", time.Time{}, bytes.NewReader(data))
}
func assetType(ref string) string {
	ext := path.Ext(ref)
	switch ext {
	case ".m4v":
		return "video/mp4"
	case ".m4a":
		return "audio/mp4"
	case ".avif":
		return "image/avif"
	case ".ogg", ".opus":
		return "audio/ogg"
	case ".flac":
		return "audio/flac"
	case ".aac":
		return "audio/aac"
	case ".mov":
		return "video/quicktime"
	}
	return mime.TypeByExtension(ext)
}

var addresses []string

func addressScore(i net.Interface, ip net.IP, route string) int {
	score := 0
	// A tunnel can own the default route without being reachable by the phones.
	if i.Flags&net.FlagBroadcast != 0 && i.Flags&net.FlagPointToPoint == 0 && len(i.HardwareAddr) > 0 {
		score += 40
	}
	if ip.IsPrivate() {
		score += 5
	}
	if ip.String() == route {
		score += 20
	}
	for _, v := range []string{"utun", "tun", "vpn", "docker", "veth", "vethernet", "virtual", "vmware", "vbox", "tailscale", "wireguard", "zerotier", "wsl", "hyper-v", "tap", "bridge", "br-"} {
		if strings.Contains(strings.ToLower(i.Name), v) {
			score -= 80
			break
		}
	}
	return score
}

func localIP() string {
	// UDP connect selects the OS route without sending a packet.
	route := ""
	if c, e := net.Dial("udp4", "192.0.2.1:80"); e == nil {
		route = c.LocalAddr().(*net.UDPAddr).IP.String()
		c.Close()
	}
	scores := map[string]int{}
	ifaces, _ := net.Interfaces()
	for _, i := range ifaces {
		if i.Flags&net.FlagUp == 0 || i.Flags&net.FlagLoopback != 0 {
			continue
		}
		addrs, _ := i.Addrs()
		for _, a := range addrs {
			ip, _, _ := net.ParseCIDR(a.String())
			if ip.To4() != nil && ip.IsGlobalUnicast() {
				scores[ip.String()] = addressScore(i, ip, route)
			}
		}
	}
	addresses = nil
	for addr := range scores {
		addresses = append(addresses, addr)
	}
	slices.SortFunc(addresses, func(a, b string) int {
		if scores[a] == scores[b] {
			return strings.Compare(a, b)
		}
		return scores[b] - scores[a]
	})
	if ip := os.Getenv("QUIZ_IP"); ip != "" {
		return ip
	}
	if len(addresses) > 0 {
		return addresses[0]
	}
	return "127.0.0.1"
}
func main() {
	port := os.Getenv("PORT")
	if port == "" {
		port = "8787"
	}
	base = "http://" + localIP() + ":" + port
	mux := http.NewServeMux()
	mux.HandleFunc("/ws", socket)
	mux.HandleFunc("GET /asset/{code}/{key}", serveAsset)
	mux.HandleFunc("POST /avatar/{code}", avatar)
	mux.HandleFunc("DELETE /avatar/{code}", avatar)
	mux.HandleFunc("GET /avatar/{code}/{token}", avatar)
	mux.HandleFunc("GET /media/{kind}/{code}/{key}", serveMedia)
	mux.HandleFunc("/bank", bankAPI)
	mux.HandleFunc("POST /import", bankAPI)
	mux.HandleFunc("GET /qr", func(w http.ResponseWriter, r *http.Request) {
		link := r.URL.Query().Get("link")
		u, e := url.Parse(link)
		if e != nil || u.Host == "" || len(link) > 300 {
			http.Error(w, "QR", 400)
			return
		}
		png, e := qrcode.Encode(link, qrcode.Medium, 640)
		if e != nil {
			http.Error(w, "QR", 400)
			return
		}
		w.Header().Set("Content-Type", "image/png")
		w.Header().Set("Cache-Control", "no-store")
		w.Write(png)
	})
	ui, _ := fs.Sub(web, "dist")
	mux.Handle("/", http.FileServer(http.FS(ui)))
	go func() {
		for range time.Tick(time.Hour) {
			mu.Lock()
			for code, r := range rooms {
				if len(r.clients) == 0 && time.Since(r.touched) > 6*time.Hour {
					if !r.savedBank {
						delete(rooms, code)
					}
				}
			}
			mu.Unlock()
		}
	}()
	ln, e := net.Listen("tcp", ":"+port)
	if e != nil {
		log.Fatal(e)
	}
	fmt.Println("Своя Игра • Телевизор", base, "• Участники", base+"/#join")
	startURL := resumeGames(port)
	if runtime.GOOS == "darwin" && os.Getenv("NO_OPEN") == "" {
		exec.Command("open", startURL).Start()
	}
	s := &http.Server{Handler: mux, ReadHeaderTimeout: 5 * time.Second}
	log.Fatal(s.Serve(ln))
}
