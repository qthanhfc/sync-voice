package receiver

import (
	"cmp"
	"context"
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

	"syncvoice/internal/locale"
	"syncvoice/internal/translation"
)

const (
	pairingLifetime    = 2 * time.Minute
	pairingBytes       = 16
	sessionBytes       = 24
	maxTextUnits       = 2000
	MaxDeviceNameUnits = 40
)

var (
	ErrInvalidDeviceName = errors.New("invalid device name")
	ErrDeviceNotFound    = errors.New("device not found")
)

type Delivery string

const (
	Sent              Delivery = "sent"
	NoFocus           Delivery = "no_focus"
	Blocked           Delivery = "blocked"
	Uncertain         Delivery = "uncertain"
	TranslationFailed Delivery = "translation_failed"
	TranslationReady  Delivery = "translation_ready"
	Processing        Delivery = "processing"
)

type FocusGuard struct {
	Matches func(context.Context) bool
	Release func()
}

type SendOptions struct {
	SelectedOutput func() translation.Language
	CaptureFocus   func(context.Context) FocusGuard
	TrackInsertion func(string) (Delivery, *InsertionEditor)
}

type receipt struct {
	sequence uint64
	digest   [sha256.Size]byte
	result   Delivery
}

type pendingTranslation struct {
	digest [sha256.Size]byte
	text   string
}

type Device struct {
	ID      uint64
	Label   string
	LabelEN string `json:",omitempty"`
}

func (d Device) Name(english bool) string {
	if english && d.LabelEN != "" {
		return d.LabelEN
	}
	return d.Label
}

type sendState struct {
	last    receipt
	pending *pendingTranslation
}

type phoneSession struct {
	device Device
	sendState
	share        *shareSession
	disconnected bool
}

type Server struct {
	address   string
	name      string
	http      *http.Server
	mux       *http.ServeMux
	deliver   func(string) Delivery
	paired    func(*Server, time.Time)
	options   SendOptions
	translate func(context.Context, translation.Language, string) (string, error)

	mu           sync.Mutex
	closed       bool
	code         string
	deadline     time.Time
	lastDeviceID uint64
	sessions     map[string]*phoneSession
	shares       map[string]*phoneSession
	recent       *recentInsertion
}

//go:embed web/index.html
var phonePage []byte

//go:embed web/phone.css
var phoneStyle []byte

//go:embed web/phone.js
var phoneScript []byte

//go:embed web/vocabulary.js
var vocabularyScript []byte

//go:embed web/cleanup.js
var cleanupScript []byte

//go:embed web/quickedit.js
var quickEditScript []byte

//go:embed web/quickedit-ui.js
var quickEditUIScript []byte

func Listen(ip netip.Addr, name string, deliver func(string) Delivery, paired func(*Server, time.Time), options SendOptions) (*Server, error) {
	if !ip.Is4() || ip.IsUnspecified() {
		return nil, errors.New("listener requires a specific IPv4 address")
	}
	listener, err := net.Listen("tcp4", net.JoinHostPort(ip.String(), "0"))
	if err != nil {
		return nil, err
	}
	server := newServer(listener.Addr().String(), name, deliver, paired)
	server.options = options
	server.http = &http.Server{
		Handler:           server,
		ReadHeaderTimeout: 3 * time.Second,
		ReadTimeout:       6 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       30 * time.Second,
		MaxHeaderBytes:    8 << 10,
	}
	go server.http.Serve(listener)
	return server, nil
}

func newServer(address, name string, deliver func(string) Delivery, paired func(*Server, time.Time)) *Server {
	server := &Server{
		address:   address,
		name:      name,
		deliver:   deliver,
		paired:    paired,
		translate: translation.Translate,
		mux:       http.NewServeMux(),
		sessions:  make(map[string]*phoneSession),
		shares:    make(map[string]*phoneSession),
	}
	server.mux.HandleFunc("GET /{$}", asset("text/html; charset=utf-8", phonePage))
	server.mux.HandleFunc("GET /phone.css", asset("text/css; charset=utf-8", phoneStyle))
	server.mux.HandleFunc("GET /phone.js", asset("text/javascript; charset=utf-8", phoneScript))
	server.mux.HandleFunc("GET /vocabulary.js", asset("text/javascript; charset=utf-8", vocabularyScript))
	server.mux.HandleFunc("GET /cleanup.js", asset("text/javascript; charset=utf-8", cleanupScript))
	server.mux.HandleFunc("GET /quickedit.js", asset("text/javascript; charset=utf-8", quickEditScript))
	server.mux.HandleFunc("GET /quickedit-ui.js", asset("text/javascript; charset=utf-8", quickEditUIScript))
	server.mux.HandleFunc("GET /language.js", locale.ServeScript)
	server.mux.HandleFunc("POST /api/pair", server.pair)
	server.mux.HandleFunc("GET /api/session", server.session)
	server.mux.HandleFunc("POST /api/send", server.send)
	server.mux.HandleFunc("GET /api/recent", server.recentText)
	server.mux.HandleFunc("POST /api/recent/edit", server.editRecent)
	server.mux.HandleFunc("POST /api/share/link", server.makeShareLink)
	server.mux.HandleFunc("GET /api/share", server.shareInfo)
	server.mux.HandleFunc("POST /api/share", server.shareText)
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

func (s *Server) RenameDevice(id uint64, name string) error {
	name = strings.TrimSpace(name)
	if name == "" || len(utf16.Encode([]rune(name))) > MaxDeviceNameUnits ||
		strings.ContainsAny(name, "\u2028\u2029") || strings.IndexFunc(name, unicode.IsControl) != -1 {
		return ErrInvalidDeviceName
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, session := range s.sessions {
		if session.device.ID == id {
			session.device.Label = name
			session.device.LabelEN = ""
			return nil
		}
	}
	return ErrDeviceNotFound
}

func (s *Server) Disconnect(id uint64) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for token, session := range s.sessions {
		if session.device.ID == id {
			session.disconnected = true
			if s.recent != nil && s.recent.state == &session.sendState {
				s.recent = nil
			}
			if session.share != nil {
				delete(s.shares, session.share.token)
			}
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
	clear(s.shares)
	s.recent = nil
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
	Name     string `json:"name"`
	Device   string `json:"device"`
	Next     uint64 `json:"next"`
	DeviceEN string `json:"deviceEn,omitempty"`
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
		device: pairedDevice(userAgent, s.lastDeviceID),
	}
	return s.deadline, true
}

func pairedDevice(userAgent string, id uint64) Device {
	suffix := " (" + strconv.FormatUint(id, 10) + ")"
	var platform string
	switch {
	case strings.Contains(userAgent, "iPhone"):
		platform = "iPhone"
	case strings.Contains(userAgent, "iPad"):
		platform = "iPad"
	case strings.Contains(userAgent, "Android"):
		platform = "Android"
	default:
		return Device{ID: id, Label: "Điện thoại" + suffix, LabelEN: "Phone" + suffix}
	}
	return Device{ID: id, Label: platform + suffix}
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
	writeJSON(w, http.StatusOK, struct {
		sessionInfo
		RecentEditing bool `json:"recentEditing"`
	}{sessionInfo{
		Name: s.name, Device: session.device.Label, DeviceEN: session.device.LabelEN,
		Next: session.last.sequence + 1,
	}, true})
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

	result, status := s.submit(r.Context(), bearerToken(r), input.Sequence, normalized)
	switch status {
	case http.StatusUnauthorized:
		writeJSON(w, status, errorInfo{"pair_required"})
	case http.StatusRequestTimeout:
		writeJSON(w, status, errorInfo{"interrupted"})
	default:
		writeJSON(w, status, result)
	}
}

func (s *Server) submit(ctx context.Context, token string, sequence uint64, text string) (sendInfo, int) {
	s.mu.Lock()
	defer s.mu.Unlock()
	session := s.sessions[token]
	if session == nil {
		return sendInfo{}, http.StatusUnauthorized
	}
	return s.submitLocked(ctx, session, &session.sendState, sequence, sha256.Sum256([]byte(text)), text)
}

// The caller holds s.mu. The browser and the share action have separate receipts.
func (s *Server) submitLocked(ctx context.Context, session *phoneSession, state *sendState, sequence uint64, digest [sha256.Size]byte, text string) (sendInfo, int) {
	next := state.last.sequence + 1
	switch {
	case sequence == state.last.sequence && digest == state.last.digest:
		return sendInfo{state.last.result, next}, http.StatusOK
	case sequence != next:
		return sendInfo{Uncertain, next}, http.StatusConflict
	case ctx.Err() != nil:
		return sendInfo{}, http.StatusRequestTimeout
	}

	if pending := state.pending; pending != nil {
		if pending.digest != digest {
			return sendInfo{Uncertain, next}, http.StatusConflict
		}
		if pending.text == "" {
			return sendInfo{Processing, next}, http.StatusOK
		}
		// A fresh tap confirms the destination for a translation held for review.
		return s.insert(state, sequence, digest, pending.text), http.StatusOK
	}

	target := translation.Original
	if s.options.SelectedOutput != nil {
		target = s.options.SelectedOutput()
	}
	if target == translation.Original {
		return s.insert(state, sequence, digest, text), http.StatusOK
	}

	state.pending = &pendingTranslation{digest: digest}
	translated, focus, err := s.translateWithoutLock(ctx, target, text)
	if focus.Release != nil {
		defer focus.Release()
	}
	if s.closed || session.disconnected {
		return sendInfo{}, http.StatusUnauthorized
	}
	translated, valid := singleLine(translated)
	if err != nil || !valid {
		state.pending = nil
		return sendInfo{TranslationFailed, next}, http.StatusOK
	}
	state.pending.text = translated
	if ctx.Err() != nil || focus.Matches == nil || !focus.Matches(ctx) || ctx.Err() != nil {
		return sendInfo{TranslationReady, next}, http.StatusOK
	}
	return s.insert(state, sequence, digest, translated), http.StatusOK
}

// The caller holds s.mu. Reserve the send first, then allow other phones and
// desktop controls to run while the local translation service responds.
func (s *Server) translateWithoutLock(ctx context.Context, language translation.Language, text string) (string, FocusGuard, error) {
	s.mu.Unlock()
	defer s.mu.Lock()
	var focus FocusGuard
	if s.options.CaptureFocus != nil {
		focus = s.options.CaptureFocus(ctx)
	}
	translated, err := s.translate(ctx, language, text)
	return translated, focus, err
}

// The caller holds s.mu, which also serializes typing across phones.
func (s *Server) insert(state *sendState, sequence uint64, digest [sha256.Size]byte, text string) sendInfo {
	state.pending = nil
	state.last = receipt{sequence, digest, Uncertain}
	if s.recent != nil {
		s.recent.editor = nil
	}
	var editor *InsertionEditor
	if s.options.TrackInsertion != nil {
		state.last.result, editor = s.options.TrackInsertion(text)
	} else {
		state.last.result = s.deliver(text)
	}
	if state.last.result == Sent {
		s.recent = &recentInsertion{state: state, sequence: sequence, revision: 1, text: text, editor: editor}
	}
	return sendInfo{state.last.result, sequence + 1}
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
