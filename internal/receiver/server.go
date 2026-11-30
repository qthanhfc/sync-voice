package receiver

import (
	"cmp"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	_ "embed"
	"encoding/base64"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net"
	"net/http"
	"net/netip"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode"
	"unicode/utf16"
)

const (
	pairingLifetime = 2 * time.Minute
	pairingBytes    = 16
	sessionBytes    = 24
	maxTextUnits    = 2000
)

type Delivery string

const (
	Sent      Delivery = "sent"
	NoFocus   Delivery = "no_focus"
	Blocked   Delivery = "blocked"
	Uncertain Delivery = "uncertain"
)

type receipt struct {
	sequence uint64
	digest   [sha256.Size]byte
	result   Delivery
}

type Device struct {
	ID    uint64
	Label string
}

type phoneSession struct {
	device Device
	last   receipt
}

type Server struct {
	address string
	name    string
	http    *http.Server
	mux     *http.ServeMux
	deliver func(string) Delivery
	paired  func(*Server, time.Time)

	mu           sync.Mutex
	closed       bool
	code         string
	deadline     time.Time
	lastDeviceID uint64
	sessions     map[string]*phoneSession
}

//go:embed web/index.html
var phonePage []byte

//go:embed web/phone.css
var phoneStyle []byte

//go:embed web/phone.js
var phoneScript []byte

func Listen(ip netip.Addr, name string, deliver func(string) Delivery, paired func(*Server, time.Time)) (*Server, error) {
	if !ip.Is4() || ip.IsUnspecified() {
		return nil, errors.New("listener requires a specific IPv4 address")
	}
	listener, err := net.Listen("tcp4", net.JoinHostPort(ip.String(), "0"))
	if err != nil {
		return nil, err
	}
	server := newServer(listener.Addr().String(), name, deliver, paired)
	server.http = &http.Server{
		Handler:           server,
		ReadHeaderTimeout: 3 * time.Second,
		ReadTimeout:       6 * time.Second,
		WriteTimeout:      8 * time.Second,
		IdleTimeout:       30 * time.Second,
		MaxHeaderBytes:    8 << 10,
	}
	go server.http.Serve(listener)
	return server, nil
}

func newServer(address, name string, deliver func(string) Delivery, paired func(*Server, time.Time)) *Server {
	server := &Server{
		address:  address,
		name:     name,
		deliver:  deliver,
		paired:   paired,
		mux:      http.NewServeMux(),
		sessions: make(map[string]*phoneSession),
	}
	server.mux.HandleFunc("GET /{$}", asset("text/html; charset=utf-8", phonePage))
	server.mux.HandleFunc("GET /phone.css", asset("text/css; charset=utf-8", phoneStyle))
	server.mux.HandleFunc("GET /phone.js", asset("text/javascript; charset=utf-8", phoneScript))
	server.mux.HandleFunc("POST /api/pair", server.pair)
	server.mux.HandleFunc("GET /api/session", server.session)
	server.mux.HandleFunc("POST /api/send", server.send)
	return server
}

func (s *Server) NewPairing() (url string, expires time.Time) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed {
		return "", time.Time{}
	}
	var random [pairingBytes]byte
	rand.Read(random[:])
	s.code = base64.RawURLEncoding.EncodeToString(random[:])
	s.deadline = time.Now().Add(pairingLifetime)
	// Put the code in the fragment so the initial page request doesn't carry it.
	return "http://" + s.address + "/#" + s.code, s.deadline
}

func (s *Server) CancelPairing() {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.code = ""
}

func (s *Server) HasDevices() bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	return len(s.sessions) != 0
}

func (s *Server) Devices() []Device {
	s.mu.Lock()
	defer s.mu.Unlock()
	devices := make([]Device, 0, len(s.sessions))
	for _, session := range s.sessions {
		devices = append(devices, session.device)
	}
	slices.SortFunc(devices, func(a, b Device) int { return cmp.Compare(a.ID, b.ID) })
	return devices
}

func (s *Server) Disconnect(id uint64) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for token, session := range s.sessions {
		if session.device.ID == id {
			delete(s.sessions, token)
			return
		}
	}
}

func (s *Server) Close() {
	s.mu.Lock()
	s.closed = true
	s.code = ""
	clear(s.sessions)
	s.mu.Unlock()
	if s.http != nil {
		s.http.Close()
	}
}

func (s *Server) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Referrer-Policy", "same-origin")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Content-Security-Policy", "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
	if r.Host != s.address {
		http.Error(w, "Unexpected host", http.StatusMisdirectedRequest)
		return
	}
	if origin := r.Header.Get("Origin"); origin != "" && origin != "http://"+s.address {
		http.Error(w, "Unexpected origin", http.StatusForbidden)
		return
	}
	s.mux.ServeHTTP(w, r)
}

type sessionInfo struct {
	Name   string `json:"name"`
	Device string `json:"device"`
	Next   uint64 `json:"next"`
}

type sendInfo struct {
	Result Delivery `json:"result"`
	Next   uint64   `json:"next"`
}

type errorInfo struct {
	Error string `json:"error"`
}

func (s *Server) pair(w http.ResponseWriter, r *http.Request) {
	var input struct {
		Code  string `json:"code"`
		Token string `json:"token"`
	}
	if !readJSON(w, r, &input) {
		return
	}
	decoded, err := base64.RawURLEncoding.Strict().DecodeString(input.Token)
	if err != nil || len(decoded) != sessionBytes || len(input.Token) != base64.RawURLEncoding.EncodedLen(sessionBytes) {
		writeJSON(w, http.StatusBadRequest, errorInfo{"invalid_request"})
		return
	}
	expires, ok := s.claimPairing(input.Code, input.Token, r.UserAgent())
	if !ok {
		writeJSON(w, http.StatusGone, errorInfo{"pair_expired"})
		return
	}
	if !expires.IsZero() && s.paired != nil {
		s.paired(s, expires)
	}
	s.sessionResponse(w, input.Token)
}

func (s *Server) claimPairing(code, token, userAgent string) (expires time.Time, ok bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	switch {
	case s.closed:
		return time.Time{}, false
	case s.sessions[token] != nil:
		return time.Time{}, true
	case !sameSecret(s.code, code) || !time.Now().Before(s.deadline):
		return time.Time{}, false
	}
	s.code = ""
	s.lastDeviceID++
	s.sessions[token] = &phoneSession{
		device: Device{ID: s.lastDeviceID, Label: deviceLabel(userAgent, s.lastDeviceID)},
	}
	return s.deadline, true
}

func deviceLabel(userAgent string, id uint64) string {
	platform := "Điện thoại"
	switch {
	case strings.Contains(userAgent, "iPhone"):
		platform = "iPhone"
	case strings.Contains(userAgent, "iPad"):
		platform = "iPad"
	case strings.Contains(userAgent, "Android"):
		platform = "Android"
	}
	return platform + " (" + strconv.FormatUint(id, 10) + ")"
}

func (s *Server) session(w http.ResponseWriter, r *http.Request) {
	s.sessionResponse(w, bearerToken(r))
}

func (s *Server) sessionResponse(w http.ResponseWriter, token string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	session := s.sessions[token]
	if session == nil {
		writeJSON(w, http.StatusUnauthorized, errorInfo{"pair_required"})
		return
	}
	writeJSON(w, http.StatusOK, sessionInfo{s.name, session.device.Label, session.last.sequence + 1})
}

func (s *Server) send(w http.ResponseWriter, r *http.Request) {
	var input struct {
		Sequence uint64 `json:"sequence"`
		Text     string `json:"text"`
	}
	if !readJSON(w, r, &input) {
		return
	}
	normalized, ok := singleLine(input.Text)
	if !ok || input.Sequence == 0 {
		writeJSON(w, http.StatusBadRequest, errorInfo{"invalid_text"})
		return
	}

	s.mu.Lock()
	defer s.mu.Unlock()
	session := s.sessions[bearerToken(r)]
	if session == nil {
		writeJSON(w, http.StatusUnauthorized, errorInfo{"pair_required"})
		return
	}
	digest := sha256.Sum256([]byte(normalized))
	next := session.last.sequence + 1
	switch {
	case input.Sequence == session.last.sequence && digest == session.last.digest:
		writeJSON(w, http.StatusOK, sendInfo{session.last.result, next})
	case input.Sequence != next:
		writeJSON(w, http.StatusConflict, sendInfo{Uncertain, next})
	case r.Context().Err() != nil:
		writeJSON(w, http.StatusRequestTimeout, errorInfo{"interrupted"})
	default:
		// Keep the receipt per phone and serialize the actual typing across phones.
		session.last = receipt{input.Sequence, digest, Uncertain}
		session.last.result = s.deliver(normalized)
		writeJSON(w, http.StatusOK, sendInfo{session.last.result, next + 1})
	}
}

var lineBreaks = strings.NewReplacer(
	"\r\n", " ", "\r", " ", "\n", " ", "\t", " ",
	"\u0085", " ", "\u2028", " ", "\u2029", " ",
)

func singleLine(text string) (string, bool) {
	if len(utf16.Encode([]rune(text))) > maxTextUnits {
		return "", false
	}
	text = lineBreaks.Replace(text)
	if strings.TrimSpace(text) == "" || strings.IndexFunc(text, unicode.IsControl) != -1 {
		return "", false
	}
	return text, true
}

func bearerToken(r *http.Request) string {
	token, _ := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
	return token
}

func sameSecret(secret, input string) bool {
	return secret != "" && subtle.ConstantTimeCompare([]byte(secret), []byte(input)) == 1
}

func readJSON(w http.ResponseWriter, r *http.Request, target any) bool {
	mediaType, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if mediaType != "application/json" {
		writeJSON(w, http.StatusUnsupportedMediaType, errorInfo{"invalid_request"})
		return false
	}
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16<<10))
	decoder.DisallowUnknownFields()
	if decoder.Decode(target) != nil || decoder.Decode(new(any)) != io.EOF {
		writeJSON(w, http.StatusBadRequest, errorInfo{"invalid_request"})
		return false
	}
	return true
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(value)
}

func asset(contentType string, content []byte) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", contentType)
		w.Write(content)
	}
}
