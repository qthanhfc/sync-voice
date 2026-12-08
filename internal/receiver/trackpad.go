package receiver

import (
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"sync"
	"time"
)

const (
	trackpadLease     = 2500 * time.Millisecond
	trackpadMaxEvents = 16
	trackpadMaxDelta  = 4096
)

// TrackpadEvent contains relative motion or an explicit mouse-button action.
// Scroll deltas use Windows wheel units (120 per notch), not screen positions.
type TrackpadEvent struct {
	Kind   string `json:"kind"`
	DX     int32  `json:"dx,omitempty"`
	DY     int32  `json:"dy,omitempty"`
	Button string `json:"button,omitempty"`
}

type TrackpadOptions struct {
	Apply   func([]TrackpadEvent) Delivery
	Release func()
}

func (o TrackpadOptions) available() bool { return o.Apply != nil && o.Release != nil }

type trackpadState struct {
	mu       sync.Mutex
	owner    *phoneSession
	id       string
	expires  time.Time
	timer    *time.Timer
	sequence uint64
	digest   [sha256.Size]byte
}

type trackpadFrame struct {
	ID       string          `json:"id"`
	Sequence uint64          `json:"sequence"`
	Events   []TrackpadEvent `json:"events"`
}

type trackpadResponse struct {
	Result  string `json:"result"`
	Next    uint64 `json:"next,omitempty"`
	LeaseMS int64  `json:"leaseMs,omitempty"`
}

// lockTrackpad preserves the session -> pointer lock order used by Disconnect
// and Close. Native mouse work and its expiry timer never hold the text lock.
func (s *Server) lockTrackpad(w http.ResponseWriter, r *http.Request) (*phoneSession, bool) {
	s.mu.Lock()
	phone := s.sessionLocked(bearerToken(r))
	if s.closed || phone == nil {
		s.mu.Unlock()
		writeJSON(w, http.StatusUnauthorized, errorInfo{"pair_required"})
		return nil, false
	}
	if !phone.access.Has(UsePointer) {
		s.mu.Unlock()
		writeJSON(w, http.StatusForbidden, errorInfo{"permission_denied"})
		return nil, false
	}
	if !s.options.Trackpad.available() {
		s.mu.Unlock()
		writeJSON(w, http.StatusNotFound, trackpadResponse{Result: "unsupported"})
		return nil, false
	}
	s.trackpad.mu.Lock()
	s.mu.Unlock()
	if s.trackpad.owner != nil && !time.Now().Before(s.trackpad.expires) {
		s.trackpad.releaseLocked(s.options.Trackpad)
	}
	return phone, true
}

func validTrackpadID(id string) bool {
	data, err := base64.RawURLEncoding.Strict().DecodeString(id)
	return err == nil && len(data) == 16 && len(id) == 22
}

func (s *Server) startTrackpad(w http.ResponseWriter, r *http.Request) {
	var input struct {
		ID string `json:"id"`
	}
	if !readJSON(w, r, &input) {
		return
	}
	if !validTrackpadID(input.ID) {
		writeJSON(w, http.StatusBadRequest, errorInfo{"invalid_request"})
		return
	}
	phone, ok := s.lockTrackpad(w, r)
	if !ok {
		return
	}
	p := &s.trackpad
	defer p.mu.Unlock()
	if r.Context().Err() != nil {
		writeJSON(w, http.StatusRequestTimeout, trackpadResponse{Result: "inactive"})
		return
	}
	if p.owner != nil && (p.owner != phone || p.id != input.ID) {
		writeJSON(w, http.StatusConflict, trackpadResponse{Result: "busy"})
		return
	}
	if p.owner == nil {
		p.owner, p.id, p.sequence = phone, input.ID, 0
		p.digest = [sha256.Size]byte{}
	}
	p.renewLocked(s.options.Trackpad)
	writeJSON(w, http.StatusOK, trackpadResponse{Result: "active", Next: p.sequence + 1, LeaseMS: trackpadLease.Milliseconds()})
}

func validTrackpadEvents(events []TrackpadEvent) bool {
	if len(events) == 0 || len(events) > trackpadMaxEvents {
		return false
	}
	for _, event := range events {
		if event.DX < -trackpadMaxDelta || event.DX > trackpadMaxDelta || event.DY < -trackpadMaxDelta || event.DY > trackpadMaxDelta {
			return false
		}
		switch event.Kind {
		case "move", "scroll":
			if event.Button != "" {
				return false
			}
		case "click", "down", "up":
			if (event.Button != "left" && event.Button != "right") || event.DX != 0 || event.DY != 0 {
				return false
			}
		case "keepalive":
			if event.Button != "" || event.DX != 0 || event.DY != 0 {
				return false
			}
		default:
			return false
		}
	}
	return true
}

func (s *Server) trackpadEvents(w http.ResponseWriter, r *http.Request) {
	var input trackpadFrame
	if !readJSON(w, r, &input) {
		return
	}
	if !validTrackpadID(input.ID) || input.Sequence == 0 || !validTrackpadEvents(input.Events) {
		writeJSON(w, http.StatusBadRequest, errorInfo{"invalid_request"})
		return
	}
	phone, ok := s.lockTrackpad(w, r)
	if !ok {
		return
	}
	p := &s.trackpad
	defer p.mu.Unlock()
	if p.owner != phone || p.id != input.ID {
		writeJSON(w, http.StatusConflict, trackpadResponse{Result: "inactive"})
		return
	}
	if r.Context().Err() != nil {
		p.releaseLocked(s.options.Trackpad)
		writeJSON(w, http.StatusRequestTimeout, trackpadResponse{Result: "inactive"})
		return
	}
	encoded, _ := json.Marshal(input)
	digest := sha256.Sum256(encoded)
	if input.Sequence == p.sequence && digest == p.digest {
		// Retried clicks and relative motion must never be executed twice.
		p.renewLocked(s.options.Trackpad)
		writeJSON(w, http.StatusOK, trackpadResponse{Result: "sent", Next: p.sequence + 1})
		return
	}
	if input.Sequence != p.sequence+1 {
		p.releaseLocked(s.options.Trackpad)
		writeJSON(w, http.StatusConflict, trackpadResponse{Result: "conflict"})
		return
	}
	result := s.options.Trackpad.Apply(input.Events)
	if result != Sent {
		p.releaseLocked(s.options.Trackpad)
		writeJSON(w, http.StatusOK, trackpadResponse{Result: string(result)})
		return
	}
	p.sequence, p.digest = input.Sequence, digest
	p.renewLocked(s.options.Trackpad)
	writeJSON(w, http.StatusOK, trackpadResponse{Result: "sent", Next: p.sequence + 1})
}

func (s *Server) stopTrackpad(w http.ResponseWriter, r *http.Request) {
	var input struct {
		ID string `json:"id"`
	}
	if !readJSON(w, r, &input) {
		return
	}
	phone, ok := s.lockTrackpad(w, r)
	if !ok {
		return
	}
	defer s.trackpad.mu.Unlock()
	if s.trackpad.owner == phone && s.trackpad.id == input.ID {
		s.trackpad.releaseLocked(s.options.Trackpad)
	}
	writeJSON(w, http.StatusOK, trackpadResponse{Result: "stopped"})
}

func (p *trackpadState) renewLocked(options TrackpadOptions) {
	if p.timer != nil {
		p.timer.Stop()
	}
	p.expires = time.Now().Add(trackpadLease)
	id, expires := p.id, p.expires
	p.timer = time.AfterFunc(trackpadLease, func() {
		p.mu.Lock()
		defer p.mu.Unlock()
		if p.owner != nil && p.id == id && p.expires == expires {
			p.releaseLocked(options)
		}
	})
}

func (p *trackpadState) releaseLocked(options TrackpadOptions) {
	if p.timer != nil {
		p.timer.Stop()
		p.timer = nil
	}
	if p.owner != nil {
		options.Release()
	}
	p.owner, p.id = nil, ""
	p.sequence = 0
}

// Called with the server session lock held; the expiry callback only needs mu.
func (s *Server) releaseTrackpad(phone *phoneSession) {
	s.trackpad.mu.Lock()
	defer s.trackpad.mu.Unlock()
	if s.trackpad.owner != nil && (phone == nil || s.trackpad.owner == phone) {
		s.trackpad.releaseLocked(s.options.Trackpad)
	}
}
