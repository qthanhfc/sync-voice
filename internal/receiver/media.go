package receiver

import (
	"encoding/hex"
	"net/http"
	"strconv"
)

type MediaAction string

const (
	MediaPrevious   MediaAction = "previous"
	MediaPlayPause  MediaAction = "play_pause"
	MediaNext       MediaAction = "next"
	MediaVolumeUp   MediaAction = "volume_up"
	MediaVolumeDown MediaAction = "volume_down"
	MediaMute       MediaAction = "mute"
	MediaUnmute     MediaAction = "unmute"
	MediaLaunchApp  MediaAction = "launch_app"
)

type MediaApp struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

type MediaLaunchResult string

const (
	MediaLaunchRequested MediaLaunchResult = "launch_requested"
	MediaAppUnavailable  MediaLaunchResult = "app_unavailable"
	MediaLaunchFailed    MediaLaunchResult = "launch_failed"
)

type MediaOptions struct {
	Playback func(MediaAction) bool
	// Audio reads the default output for an empty action. Volume and mute actions return the resulting state.
	Audio  func(MediaAction) (MediaAudioState, bool)
	Apps   func() []MediaApp
	Icon   func(id string) []byte
	Launch func(id string) MediaLaunchResult
}

type MediaAudioState struct {
	Volume int  `json:"volume"`
	Muted  bool `json:"muted"`
}

func (o MediaOptions) available() bool { return o.Playback != nil || o.Audio != nil || o.canLaunch() }

func (o MediaOptions) canLaunch() bool { return o.Apps != nil && o.Launch != nil }

type mediaCommand struct {
	Sequence uint64      `json:"sequence"`
	Action   MediaAction `json:"action"`
	AppID    string      `json:"appId,omitempty"`
}

type mediaResponse struct {
	Result string `json:"result"`
	Next   uint64 `json:"next"`
	*MediaAudioState
}

type mediaState struct {
	last     mediaCommand
	receipt  mediaResponse
	inFlight *mediaCommand
}

// lockMedia returns a paired phone with s.mu held when the feature is available.
func (s *Server) lockMedia(w http.ResponseWriter, r *http.Request) *phoneSession {
	s.mu.Lock()
	phone := s.sessionLocked(bearerToken(r))
	if phone == nil || phone.disconnected || s.closed {
		s.mu.Unlock()
		writeJSON(w, http.StatusUnauthorized, errorInfo{"pair_required"})
		return nil
	}
	if phone.access&(UseMedia|OpenApps) == 0 {
		s.mu.Unlock()
		writeJSON(w, http.StatusForbidden, errorInfo{"permission_denied"})
		return nil
	}
	if !s.options.Media.available() {
		s.mu.Unlock()
		writeJSON(w, http.StatusNotFound, errorInfo{"media_unavailable"})
		return nil
	}
	return phone
}

func (s *Server) mediaInfo(w http.ResponseWriter, r *http.Request) {
	phone := s.lockMedia(w, r)
	if phone == nil {
		return
	}
	allowMedia, allowApps := phone.access.Has(UseMedia), phone.access.Has(OpenApps)
	next := phone.media.last.Sequence + 1
	s.mu.Unlock()
	options := s.options.Media
	info := struct {
		Playback bool `json:"playback"`
		*MediaAudioState
		Next uint64      `json:"next"`
		Apps *[]MediaApp `json:"apps,omitempty"`
	}{Playback: allowMedia && options.Playback != nil, Next: next}
	if allowMedia && options.Audio != nil {
		if audio, ok := options.Audio(""); ok {
			info.MediaAudioState = &audio
		}
	}
	if allowApps && options.canLaunch() {
		apps := options.Apps()
		if apps == nil {
			apps = []MediaApp{}
		}
		info.Apps = &apps
	}
	writeJSON(w, http.StatusOK, info)
}

func (s *Server) mediaAction(w http.ResponseWriter, r *http.Request) {
	var command mediaCommand
	if !readJSON(w, r, &command) {
		return
	}
	if command.Sequence == 0 || !validMediaCommand(command) {
		writeJSON(w, http.StatusBadRequest, errorInfo{"invalid_request"})
		return
	}
	phone := s.lockMedia(w, r)
	if phone == nil {
		return
	}
	required := Access(UseMedia)
	if command.Action == MediaLaunchApp {
		required = OpenApps
	}
	if !phone.access.Has(required) {
		s.mu.Unlock()
		writeJSON(w, http.StatusForbidden, errorInfo{"permission_denied"})
		return
	}
	state := &phone.media
	if command == state.last {
		receipt := state.receipt
		s.mu.Unlock()
		writeJSON(w, http.StatusOK, receipt)
		return
	}
	if command.Sequence == state.last.Sequence || state.inFlight != nil && command.Sequence == state.inFlight.Sequence && command != *state.inFlight {
		next := state.last.Sequence + 1
		s.mu.Unlock()
		writeJSON(w, http.StatusConflict, mediaResponse{Result: "conflict", Next: next})
		return
	}
	if state.inFlight != nil || command.Sequence != state.last.Sequence+1 {
		response, status := state.status(command.Sequence)
		s.mu.Unlock()
		writeJSON(w, status, response)
		return
	}
	if r.Context().Err() != nil {
		s.mu.Unlock()
		writeJSON(w, http.StatusRequestTimeout, mediaResponse{Result: "not_started", Next: command.Sequence})
		return
	}
	state.inFlight = &command
	s.mu.Unlock()

	response := s.options.Media.apply(command)
	response.Next = command.Sequence + 1
	s.mu.Lock()
	state.last, state.receipt, state.inFlight = command, response, nil
	s.mu.Unlock()
	writeJSON(w, http.StatusOK, response)
}

func validMediaID(id string) bool {
	if len(id) != 32 {
		return false
	}
	var decoded [16]byte
	_, err := hex.Decode(decoded[:], []byte(id))
	return err == nil
}

func validMediaCommand(command mediaCommand) bool {
	switch command.Action {
	case MediaPrevious, MediaPlayPause, MediaNext, MediaVolumeUp, MediaVolumeDown, MediaMute, MediaUnmute:
		return command.AppID == ""
	case MediaLaunchApp:
		return validMediaID(command.AppID)
	default:
		return false
	}
}

func (o MediaOptions) apply(command mediaCommand) mediaResponse {
	switch command.Action {
	case MediaPrevious, MediaPlayPause, MediaNext:
		if o.Playback != nil && o.Playback(command.Action) {
			return mediaResponse{Result: "requested"}
		}
	case MediaVolumeUp, MediaVolumeDown, MediaMute, MediaUnmute:
		if o.Audio != nil {
			if audio, ok := o.Audio(command.Action); ok {
				result := "volume_changed"
				if command.Action == MediaMute || command.Action == MediaUnmute {
					result = "mute_changed"
				}
				return mediaResponse{Result: result, MediaAudioState: &audio}
			}
		}
	case MediaLaunchApp:
		if o.canLaunch() {
			return mediaResponse{Result: string(o.Launch(command.AppID))}
		}
	}
	return mediaResponse{Result: "unavailable"}
}

func (s *Server) mediaAppIcon(w http.ResponseWriter, r *http.Request) {
	phone := s.lockMedia(w, r)
	if phone == nil {
		return
	}
	allowed := phone.access.Has(OpenApps)
	s.mu.Unlock()
	if !allowed {
		writeJSON(w, http.StatusForbidden, errorInfo{"permission_denied"})
		return
	}
	id := r.PathValue("id")
	if options := s.options.Media; options.canLaunch() && options.Icon != nil && validMediaID(id) {
		if data := options.Icon(id); len(data) != 0 {
			w.Header().Set("Content-Type", "image/png")
			w.Write(data)
			return
		}
	}
	http.NotFound(w, r)
}

func (s *Server) mediaActionStatus(w http.ResponseWriter, r *http.Request) {
	sequence, err := strconv.ParseUint(r.PathValue("sequence"), 10, 64)
	if err != nil || sequence == 0 {
		writeJSON(w, http.StatusBadRequest, errorInfo{"invalid_request"})
		return
	}
	phone := s.lockMedia(w, r)
	if phone == nil {
		return
	}
	response, status := phone.media.status(sequence)
	s.mu.Unlock()
	writeJSON(w, status, response)
}

func (s *mediaState) status(sequence uint64) (mediaResponse, int) {
	next := s.last.Sequence + 1
	switch {
	case sequence == s.last.Sequence:
		return s.receipt, http.StatusOK
	case s.inFlight != nil && sequence == s.inFlight.Sequence:
		return mediaResponse{Result: "processing", Next: next}, http.StatusAccepted
	case sequence == next:
		return mediaResponse{Result: "not_started", Next: next}, http.StatusNotFound
	default:
		return mediaResponse{Result: "conflict", Next: next}, http.StatusConflict
	}
}
