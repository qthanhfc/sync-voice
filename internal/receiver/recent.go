package receiver

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"net/http"
	"strings"
)

type EditOutcome string

const (
	EditApplied     EditOutcome = "applied"
	EditChanged     EditOutcome = "changed"
	EditUnsupported EditOutcome = "unsupported"
	EditNoFocus     EditOutcome = "no_focus"
	EditBlocked     EditOutcome = "blocked"
	EditUncertain   EditOutcome = "uncertain"
)

// InsertionEditor must verify the destination, complete text and inserted range
// before changing anything. Its callbacks run in the receiver's insertion queue.
type InsertionEditor struct {
	Replace func(context.Context, string) EditOutcome
	Undo    func(context.Context) EditOutcome
}

type recentInsertion struct {
	state     *sendState
	sequence  uint64
	revision  uint64
	text      string
	editor    *InsertionEditor
	undone    bool
	operation string
	digest    [sha256.Size]byte
	response  editResponse
}

type recentInfo struct {
	Available bool   `json:"available"`
	Sequence  uint64 `json:"sequence,omitempty"`
	Revision  uint64 `json:"revision,omitempty"`
	Text      string `json:"text,omitempty"`
	Editable  bool   `json:"editable"`
	Undone    bool   `json:"undone"`
}

type editResponse struct {
	Result EditOutcome `json:"result"`
	recentInfo
}

func (r *recentInsertion) info() recentInfo {
	return recentInfo{
		Available: true, Sequence: r.sequence, Revision: r.revision, Text: r.text,
		Editable: r.editor != nil && !r.undone, Undone: r.undone,
	}
}

func (s *Server) recentText(w http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	defer s.mu.Unlock()
	session := s.sessionLocked(bearerToken(r))
	if session == nil {
		writeJSON(w, http.StatusUnauthorized, errorInfo{"pair_required"})
		return
	}
	if !session.access.Has(UseInput) {
		writeJSON(w, http.StatusForbidden, errorInfo{"permission_denied"})
		return
	}
	if s.recent == nil || s.recent.state != &session.sendState {
		writeJSON(w, http.StatusOK, recentInfo{})
		return
	}
	writeJSON(w, http.StatusOK, s.recent.info())
}

func (s *Server) editRecent(w http.ResponseWriter, r *http.Request) {
	var input struct {
		Sequence  uint64  `json:"sequence"`
		Revision  uint64  `json:"revision"`
		Operation string  `json:"operation"`
		Action    string  `json:"action"`
		Text      *string `json:"text"`
	}
	if !readJSON(w, r, &input) {
		return
	}
	if input.Sequence == 0 || input.Revision == 0 || len(input.Operation) < 16 || len(input.Operation) > 64 ||
		strings.IndexFunc(input.Operation, func(c rune) bool {
			return !(c >= 'A' && c <= 'Z' || c >= 'a' && c <= 'z' || c >= '0' && c <= '9' || c == '_' || c == '-')
		}) != -1 || (input.Action != "undo" && input.Action != "replace") ||
		(input.Action == "undo" && input.Text != nil) || (input.Action == "replace" && input.Text == nil) {
		writeJSON(w, http.StatusBadRequest, errorInfo{"invalid_edit"})
		return
	}
	if input.Text != nil {
		normalized, valid := singleLine(*input.Text)
		if !valid {
			writeJSON(w, http.StatusBadRequest, errorInfo{"invalid_text"})
			return
		}
		input.Text = &normalized
	}
	payload, _ := json.Marshal(input)
	digest := sha256.Sum256(payload)
	s.mu.Lock()
	defer s.mu.Unlock()
	session := s.sessionLocked(bearerToken(r))
	if session == nil {
		writeJSON(w, http.StatusUnauthorized, errorInfo{"pair_required"})
		return
	}
	if !session.access.Has(UseInput) {
		writeJSON(w, http.StatusForbidden, errorInfo{"permission_denied"})
		return
	}
	current := s.recent
	if current == nil || current.state != &session.sendState || input.Sequence != current.sequence {
		writeJSON(w, http.StatusConflict, editResponse{Result: EditChanged})
		return
	}
	if current.operation == input.Operation {
		if current.digest != digest {
			writeJSON(w, http.StatusConflict, editResponse{Result: EditChanged, recentInfo: current.info()})
		} else {
			writeJSON(w, http.StatusOK, editResponse{Result: current.response.Result, recentInfo: current.info()})
		}
		return
	}
	if input.Revision != current.revision {
		writeJSON(w, http.StatusConflict, editResponse{Result: EditChanged, recentInfo: current.info()})
		return
	}
	if r.Context().Err() != nil {
		writeJSON(w, http.StatusRequestTimeout, errorInfo{"interrupted"})
		return
	}
	result := EditUnsupported
	if current.editor != nil && !current.undone {
		if input.Action == "undo" && current.editor.Undo != nil {
			result = current.editor.Undo(r.Context())
		} else if input.Action == "replace" && current.editor.Replace != nil {
			result = current.editor.Replace(r.Context(), *input.Text)
		}
	}
	// Every attempted operation consumes its revision, including a safe refusal.
	// A delayed older request cannot become a fresh edit after a later attempt.
	current.revision++
	if result == EditApplied {
		if input.Action == "undo" {
			current.undone = true
			current.editor = nil
		} else {
			current.text = *input.Text
		}
	} else if result != EditNoFocus && result != EditBlocked {
		current.editor = nil
	}
	current.operation, current.digest = input.Operation, digest
	current.response = editResponse{Result: result, recentInfo: current.info()}
	writeJSON(w, http.StatusOK, current.response)
}
