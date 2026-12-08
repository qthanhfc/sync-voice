package receiver

import (
	"context"
	"crypto/sha256"
	"io"
	"mime"
	"net/http"
	"strconv"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"
)

const (
	maxScanTextBytes            = 2 << 20
	scanTextInvalid  FileResult = "invalid_scan_text"
	scanTextTooLarge FileResult = "scan_text_too_large"
)

// PasteScanText inserts text into the editor captured before the upload.
type PasteScanText func(context.Context, string) FileResult

func (s *Server) uploadScanText(w http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	phone := s.sessionLocked(bearerToken(r))
	s.mu.Unlock()
	if phone == nil {
		writeJSON(w, http.StatusUnauthorized, errorInfo{"pair_required"})
		return
	}
	sequence, err := strconv.ParseUint(r.PathValue("sequence"), 10, 64)
	if err != nil || sequence == 0 {
		writeJSON(w, http.StatusBadRequest, errorInfo{"invalid_request"})
		return
	}
	mediaType, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if mediaType != "text/plain" {
		writeJSON(w, http.StatusUnsupportedMediaType, errorInfo{"invalid_request"})
		return
	}
	options := s.fileOptions(scanTextFile)
	if r.ContentLength > options.maxBytes {
		writeFileResponse(w, http.StatusRequestEntityTooLarge, fileResponse{Result: scanTextTooLarge})
		return
	}
	controller := http.NewResponseController(w)
	controller.SetReadDeadline(time.Now().Add(options.readTimeout))
	selection := fileSelection{sequence: sequence, target: "chat"}
	state := phone.fileState(scanTextFile)
	last, _, response, status := s.reserveFile(phone, scanTextFile, state, selection, options, func() {
		controller.SetReadDeadline(time.Now())
	})
	if status != 0 {
		writeFileResponse(w, status, response)
		return
	}
	defer s.releaseFile(state)

	var paste PasteScanText
	ctx := r.Context()
	if last == nil {
		paste = s.options.CaptureScanText(ctx)
	}
	r.Body = http.MaxBytesReader(w, r.Body, options.maxBytes)
	data, err := io.ReadAll(r.Body)
	if err != nil {
		result, status := fileReadError(err, options)
		s.mu.Lock()
		revoked := phone.disconnected || s.closed
		s.mu.Unlock()
		if revoked {
			status = http.StatusUnauthorized
		}
		writeFileResponse(w, status, fileResponse{Result: result})
		return
	}

	digest := sha256.Sum256(data)
	if last != nil {
		s.replayFile(w, phone, last, digest, "")
		return
	}
	receipt := fileReceipt{selection: selection, digest: digest}
	response, status = s.commitFile(ctx, phone, scanTextFile, receipt, func() fileResponse {
		if !validScanText(data) {
			return fileResponse{Result: scanTextInvalid}
		}
		if paste == nil {
			return fileResponse{Result: ImageFocusChanged}
		}
		return fileResponse{Result: paste(ctx, string(data))}
	})
	writeFileResponse(w, status, response)
}

func validScanText(data []byte) bool {
	if !utf8.Valid(data) {
		return false
	}
	text := string(data)
	return strings.TrimSpace(text) != "" && strings.IndexFunc(text, func(r rune) bool {
		return unicode.IsControl(r) && r != '\n' && r != '\r' && r != '\t'
	}) == -1
}
