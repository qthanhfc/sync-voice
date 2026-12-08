package receiver

import (
	"bytes"
	"cmp"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"crypto/tls"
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

	"syncvoice/internal/imagestore"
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
	SiteTLS             *SiteTLS
	PrivateTLS          bool
	LANHost             string
	Port                uint16
	Remembered          *RememberedPhones
	RememberedInterface string
	ReceivePolicy       func() imagestore.Policy
	ProtectDocument     func(path, name string) error
	SelectedOutput      func() translation.Language
	CaptureFocus        func(context.Context) FocusGuard
	TrackInsertion      func(string) (Delivery, *InsertionEditor)
	Images              ImageOptions
	Documents           DocumentOptions
	CaptureScanText     func(context.Context) PasteScanText
	FilePicker          FilePickerOptions
	Trackpad            TrackpadOptions
	Media               MediaOptions
	OutboundFiles       bool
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
	receivedBytes     int64
	access            Access
	expires, lastSeen time.Time
	expiryTimer       *time.Timer
	device            Device
	rememberedKey     string
	sendState
	share        *shareSession
	image        fileState
	document     fileState
	scanText     fileState
	media        mediaState
	disconnected bool
	inboxVersion uint64
	inboxChanged chan struct{}
}

type Server struct {
	partials  map[partialKey]*partialFile
	trustRoot []byte
	address   string
	numeric   string
	origin    string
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
	pairAccess   Access
	pairLifetime time.Duration
	deadline     time.Time
	lastDeviceID uint64
	sessions     map[string]*phoneSession
	shares       map[string]*phoneSession
	proofs       map[string]rememberProof
	pausedPhones map[string]bool
	recent       *recentInsertion
	fileUploads  int
	imageDecode  sync.Mutex
	trackpad     trackpadState
	outbound     outboundState
}

//go:embed web/index.html
var phonePage []byte

//go:embed web/phone.css
var phoneStyle []byte

//go:embed web/phone.js
var phoneScript []byte

//go:embed web/vendor/tweetnacl-1.0.3/nacl-fast.min.js
var signingScript []byte

//go:embed web/remember-phone.js
var rememberPhoneScript []byte

//go:embed web/vocabulary.js
var vocabularyScript []byte

//go:embed web/cleanup.js
var cleanupScript []byte

//go:embed web/quickedit.js
var quickEditScript []byte

//go:embed web/quickedit-ui.js
var quickEditUIScript []byte

//go:embed web/images.js
var imagesScript []byte

//go:embed web/vendor/js-sha256-0.11.1/sha256.js
var fileSHA256Script []byte

//go:embed web/scanner.js
var scannerScript []byte

//go:embed web/scanner-worker.js
var scannerWorker []byte

//go:embed web/vendor/pdf-lib-1.17.1/pdf-lib.min.js
var scannerPDFLibrary []byte

//go:embed web/inbox.js
var inboxScript []byte

//go:embed web/trackpad.js
var trackpadScript []byte

//go:embed web/media.js
var mediaScript []byte

//go:embed web/phone-navigation.js
var phoneNavigationScript []byte

//go:embed web/screen-awake.js
var screenAwakeScript []byte

//go:embed web/screen-awake.mp4
var screenAwakeVideo []byte

func Listen(ip netip.Addr, name string, deliver func(string) Delivery, paired func(*Server, time.Time), options SendOptions) (*Server, error) {
	if !ip.Is4() || (!ip.IsPrivate() && !ip.IsLoopback()) {
		return nil, errors.New("listener requires a private IPv4 address")
	}
	if site := options.SiteTLS; site != nil {
		cert, err := site.keyPair(nil)
		if err != nil {
			return nil, err
		}
		return listenReceiver(ip, site.Host, &cert, nil, name, deliver, paired, options)
	}
	if options.PrivateTLS {
		cert, root, err := loadLANIdentity(ip)
		if err != nil {
			return nil, err
		}
		return listenReceiver(ip, ip.String(), &cert, root, name, deliver, paired, options)
	}
	host := options.LANHost
	if host == "" {
		host = ip.String()
	}
	return listenReceiver(ip, host, nil, nil, name, deliver, paired, options)
}

func listenReceiver(ip netip.Addr, host string, cert *tls.Certificate, root []byte, name string, deliver func(string) Delivery, paired func(*Server, time.Time), options SendOptions) (*Server, error) {
	listener, err := net.Listen("tcp4", net.JoinHostPort(ip.String(), strconv.Itoa(int(options.Port))))
	if err != nil {
		return nil, err
	}
	port := strconv.Itoa(listener.Addr().(*net.TCPAddr).Port)
	address := net.JoinHostPort(host, port)
	server := newServer(address, name, deliver, paired)
	server.options = options
	server.trustRoot = root
	server.http = &http.Server{
		Handler:           server,
		ReadHeaderTimeout: 3 * time.Second,
		ReadTimeout:       6 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       30 * time.Second,
		MaxHeaderBytes:    8 << 10,
	}
	if cert != nil {
		server.origin = "https://" + address
		server.http.TLSConfig = &tls.Config{MinVersion: tls.VersionTLS12, Certificates: []tls.Certificate{*cert}}
		go server.http.ServeTLS(listener, "", "")
	} else {
		if host != ip.String() {
			server.numeric = net.JoinHostPort(ip.String(), port)
		}
		go server.http.Serve(listener)
	}
	return server, nil
}

func newServer(address, name string, deliver func(string) Delivery, paired func(*Server, time.Time)) *Server {
	server := &Server{
		address:   address,
		origin:    "http://" + address,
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
	server.mux.HandleFunc("GET /phone-signing.js", asset("text/javascript; charset=utf-8", signingScript))
	server.mux.HandleFunc("GET /remember-phone.js", asset("text/javascript; charset=utf-8", rememberPhoneScript))
	server.mux.HandleFunc("GET /vocabulary.js", asset("text/javascript; charset=utf-8", vocabularyScript))
	server.mux.HandleFunc("GET /cleanup.js", asset("text/javascript; charset=utf-8", cleanupScript))
	server.mux.HandleFunc("GET /quickedit.js", asset("text/javascript; charset=utf-8", quickEditScript))
	server.mux.HandleFunc("GET /quickedit-ui.js", asset("text/javascript; charset=utf-8", quickEditUIScript))
	server.mux.HandleFunc("GET /images.js", asset("text/javascript; charset=utf-8", imagesScript))
	server.mux.HandleFunc("GET /file-sha256.js", asset("text/javascript; charset=utf-8", fileSHA256Script))
	server.mux.HandleFunc("GET /scanner.js", asset("text/javascript; charset=utf-8", scannerScript))
	server.mux.HandleFunc("GET /scanner-worker.js", asset("text/javascript; charset=utf-8", scannerWorker))
	server.mux.HandleFunc("GET /scanner-pdf.js", asset("text/javascript; charset=utf-8", scannerPDFLibrary))
	registerScannerOCR(server.mux)
	server.mux.HandleFunc("GET /inbox.js", asset("text/javascript; charset=utf-8", inboxScript))
	server.mux.HandleFunc("GET /trackpad.js", asset("text/javascript; charset=utf-8", trackpadScript))
	server.mux.HandleFunc("GET /media.js", asset("text/javascript; charset=utf-8", mediaScript))
	server.mux.HandleFunc("GET /phone-navigation.js", asset("text/javascript; charset=utf-8", phoneNavigationScript))
	server.mux.HandleFunc("GET /screen-awake.js", asset("text/javascript; charset=utf-8", screenAwakeScript))
	server.mux.HandleFunc("GET /screen-awake.mp4", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "video/mp4")
		http.ServeContent(w, r, "screen-awake.mp4", time.Time{}, bytes.NewReader(screenAwakeVideo))
	})
	server.mux.HandleFunc("GET /language.js", locale.ServeScript)
	server.mux.HandleFunc("POST /api/pair", server.pair)
	server.mux.HandleFunc("POST /api/remember/challenge", server.rememberChallenge)
	server.mux.HandleFunc("POST /api/remember/connect", server.rememberConnect)
	server.mux.HandleFunc("GET /api/session", server.session)
	server.mux.HandleFunc("POST /api/send", server.send)
	server.mux.HandleFunc("POST /api/trackpad/start", server.startTrackpad)
	server.mux.HandleFunc("POST /api/trackpad/events", server.trackpadEvents)
	server.mux.HandleFunc("POST /api/trackpad/stop", server.stopTrackpad)
	server.mux.HandleFunc("GET /api/media", server.mediaInfo)
	server.mux.HandleFunc("POST /api/media/actions", server.mediaAction)
	server.mux.HandleFunc("GET /api/media/actions/{sequence}", server.mediaActionStatus)
	server.mux.HandleFunc("GET /api/media/apps/{id}/icon", server.mediaAppIcon)
	server.registerFileRoutes()
	server.mux.HandleFunc("GET /api/inbox", server.listInbox)
	server.mux.HandleFunc("DELETE /api/inbox/{id}", server.dismissInboxFile)
	server.mux.HandleFunc("POST /api/inbox/{id}/receipt", server.inboxReceipt)
	server.mux.HandleFunc("GET /api/inbox/{id}/preview/{grant}", server.inboxPreview)
	server.mux.HandleFunc("GET /api/inbox/{id}/download/{grant}", server.downloadInboxFile)
	server.mux.HandleFunc("GET /api/recent", server.recentText)
	server.mux.HandleFunc("POST /api/recent/edit", server.editRecent)
	server.mux.HandleFunc("POST /api/share/link", server.makeShareLink)
	server.mux.HandleFunc("GET /api/share", server.shareInfo)
	server.mux.HandleFunc("POST /api/share", server.shareText)
	return server
}

func (s *Server) NewPairing() (url string, expires time.Time) {
	rights := DefaultAccess
	if !s.options.OutboundFiles {
		rights &^= ReceiveFiles
	}
	if !s.options.Trackpad.available() {
		rights &^= UsePointer
	}
	if !s.options.Media.available() {
		rights &^= UseMedia | OpenApps
	}
	return s.NewPairingFor(rights, SessionLifetime)
}

func (s *Server) NewPairingFor(rights Access, lifetime time.Duration) (url string, expires time.Time) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || rights&^FullAccess != 0 || lifetime <= 0 || lifetime > 24*time.Hour {
		return "", time.Time{}
	}
	s.pairAccess, s.pairLifetime = rights, lifetime
	var random [pairingBytes]byte
	rand.Read(random[:])
	s.code = base64.RawURLEncoding.EncodeToString(random[:])
	s.deadline = time.Now().Add(pairingLifetime)
	// Put the code in the fragment so the initial page request doesn't carry it.
	return s.origin + "/#" + s.code, s.deadline
}

func (s *Server) CancelPairing() {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.code = ""
}

func (s *Server) Origin() string { return s.origin }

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
			if session.rememberedKey != "" {
				if err := s.options.Remembered.rename(session.rememberedKey, name); err != nil {
					return err
				}
			}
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
			if session.rememberedKey != "" {
				if s.pausedPhones == nil {
					s.pausedPhones = make(map[string]bool)
				}
				s.pausedPhones[session.rememberedKey] = true
				s.clearRememberProofs(session.rememberedKey)
			}
			s.revokeLocked(token, session)
			return
		}
	}
}

func (s *Server) Close() {
	s.mu.Lock()
	s.closed = true
	s.code = ""
	s.releaseTrackpad(nil)
	for token, session := range s.sessions {
		s.revokeLocked(token, session)
	}
	clear(s.sessions)
	clear(s.shares)
	clear(s.proofs)
	clear(s.pausedPhones)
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
	w.Header().Set("Content-Security-Policy", "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob:; media-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
	origin := s.origin
	if s.numeric != "" && r.Host == s.numeric {
		origin = "http://" + s.numeric
	} else if r.Host != s.address {
		http.Error(w, "Unexpected host", http.StatusMisdirectedRequest)
		return
	}
	if from := r.Header.Get("Origin"); from != "" && from != origin {
		http.Error(w, "Unexpected origin", http.StatusForbidden)
		return
	}
	s.mux.ServeHTTP(w, r)
}

type sessionInfo struct {
	Name       string `json:"name"`
	Device     string `json:"device"`
	Next       uint64 `json:"next"`
	DeviceEN   string `json:"deviceEn,omitempty"`
	Token      string `json:"token,omitempty"`
	Remembered bool   `json:"remembered,omitempty"`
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
		Code        string `json:"code"`
		Token       string `json:"token"`
		RememberKey string `json:"rememberKey,omitempty"`
	}
	if !readJSON(w, r, &input) {
		return
	}
	decoded, err := base64.RawURLEncoding.Strict().DecodeString(input.Token)
	if err != nil || len(decoded) != sessionBytes || len(input.Token) != base64.RawURLEncoding.EncodedLen(sessionBytes) {
		writeJSON(w, http.StatusBadRequest, errorInfo{"invalid_request"})
		return
	}
	if input.RememberKey != "" {
		if _, valid := rememberedPublicKey(input.RememberKey); !valid {
			writeJSON(w, http.StatusBadRequest, errorInfo{"invalid_request"})
			return
		}
	}
	token, expires, ok := s.claimPairing(input.Code, input.Token, r.UserAgent(), input.RememberKey)
	if !ok {
		writeJSON(w, http.StatusGone, errorInfo{"pair_expired"})
		return
	}
	if !expires.IsZero() && s.paired != nil {
		s.paired(s, expires)
	}
	s.sessionResponse(w, token, token != input.Token)
}

func (s *Server) claimPairing(code, token, userAgent, rememberKey string) (sessionToken string, expires time.Time, ok bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	switch {
	case s.closed:
		return "", time.Time{}, false
	case s.sessionLocked(token) != nil:
		return token, time.Time{}, true
	case !sameSecret(s.code, code) || !time.Now().Before(s.deadline):
		return "", time.Time{}, false
	}
	s.code = ""
	var remembered RememberedPhone
	if store := s.options.Remembered; store != nil && rememberKey != "" {
		if phone, err := store.remember(rememberKey, userAgent, s.options.RememberedInterface, s.pairAccess, s.pairLifetime); err == nil {
			remembered = phone
			delete(s.pausedPhones, rememberKey)
			s.clearRememberProofs(rememberKey)
			if oldToken, old := s.activeRememberedSession(rememberKey); old != nil {
				if old.access == s.pairAccess {
					return oldToken, s.deadline, true
				}
				s.revokeLocked(oldToken, old)
			}
		}
	}
	s.openSessionLocked(token, userAgent, s.pairAccess, s.pairLifetime, remembered)
	return token, s.deadline, true
}

func (s *Server) openSessionLocked(token, userAgent string, rights Access, lifetime time.Duration, remembered RememberedPhone) {
	s.lastDeviceID++
	now := time.Now()
	device := pairedDevice(userAgent, s.lastDeviceID)
	if remembered.Key != "" {
		device.Label, device.LabelEN = remembered.Label, remembered.LabelEN
	}
	phone := &phoneSession{
		access: rights, expires: now.Add(lifetime), lastSeen: now,
		device:        device,
		rememberedKey: remembered.Key,
		inboxChanged:  make(chan struct{}),
	}
	s.sessions[token] = phone
	phone.expiryTimer = time.AfterFunc(lifetime, func() {
		s.mu.Lock()
		defer s.mu.Unlock()
		if s.sessions[token] == phone {
			s.revokeLocked(token, phone)
		}
	})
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
	s.sessionResponse(w, bearerToken(r), false)
}

func (s *Server) sessionResponse(w http.ResponseWriter, token string, includeToken bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	session := s.sessionLocked(token)
	if session == nil {
		writeJSON(w, http.StatusUnauthorized, errorInfo{"pair_required"})
		return
	}
	session.lastSeen = time.Now()
	info := sessionInfo{
		Name: s.name, Device: session.device.Label, DeviceEN: session.device.LabelEN,
		Next: session.last.sequence + 1, Remembered: session.rememberedKey != "",
	}
	if includeToken {
		info.Token = token
	}
	writeJSON(w, http.StatusOK, struct {
		sessionInfo
		Input         bool              `json:"input"`
		RecentEditing bool              `json:"recentEditing"`
		Images        *fileCapabilities `json:"images,omitempty"`
		Documents     *fileCapabilities `json:"documents,omitempty"`
		ScanText      *fileCapabilities `json:"scanText,omitempty"`
		Trackpad      bool              `json:"trackpad"`
		Media         bool              `json:"media,omitempty"`
		Inbox         bool              `json:"inbox,omitempty"`
	}{
		sessionInfo:   info,
		Input:         session.access.Has(UseInput),
		RecentEditing: session.access.Has(UseInput),
		Images:        s.fileCapabilities(session, imageFile),
		Documents:     s.fileCapabilities(session, documentFile),
		ScanText:      s.fileCapabilities(session, scanTextFile),
		Trackpad:      s.options.Trackpad.available() && session.access.Has(UsePointer),
		Media:         s.options.Media.available() && session.access&(UseMedia|OpenApps) != 0,
		Inbox:         s.options.OutboundFiles && session.access.Has(ReceiveFiles),
	})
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
	case http.StatusForbidden:
		writeJSON(w, status, errorInfo{"permission_denied"})
	case http.StatusRequestTimeout:
		writeJSON(w, status, errorInfo{"interrupted"})
	default:
		writeJSON(w, status, result)
	}
}

func (s *Server) submit(ctx context.Context, token string, sequence uint64, text string) (sendInfo, int) {
	s.mu.Lock()
	defer s.mu.Unlock()
	session := s.sessionLocked(token)
	if session == nil {
		return sendInfo{}, http.StatusUnauthorized
	}
	if !session.access.Has(UseInput) {
		return sendInfo{}, http.StatusForbidden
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
	if !session.access.Has(UseInput) || !time.Now().Before(session.expires) {
		return sendInfo{}, http.StatusForbidden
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
