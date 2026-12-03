package receiver

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"slices"
	"sync/atomic"
	"testing"
	"time"

	"syncvoice/internal/translation"
)

const translationBody = `{"sequence":1,"text":" Tôi sẽ gửi tài liệu. "}`

func pairedTranslationServer(t *testing.T, deliver func(string) Delivery) *Server {
	t.Helper()
	server := newServer(testAddress, "PC", deliver, nil)
	server.options.SelectedOutput = func() translation.Language { return translation.English }
	server.options.CaptureFocus = func(context.Context) FocusGuard {
		return FocusGuard{Matches: func(context.Context) bool { return true }}
	}
	assertStatus(t, pairRequest(server, qrCode(t, server), phoneToken), http.StatusOK)
	return server
}

func TestOriginalOutputSkipsTranslation(t *testing.T) {
	var inserted string
	server := newServer(testAddress, "PC", func(text string) Delivery {
		inserted = text
		return Sent
	}, nil)
	server.translate = func(context.Context, translation.Language, string) (string, error) {
		t.Error("translation was called for the default output")
		return "", errors.New("unexpected translation")
	}
	assertStatus(t, pairRequest(server, qrCode(t, server), phoneToken), http.StatusOK)
	response := request(server, "POST", "/api/send", phoneToken, translationBody)
	assertStatus(t, response, http.StatusOK)
	if got := decodeJSON[sendInfo](t, response); got != (sendInfo{Sent, 2}) || inserted != " Tôi sẽ gửi tài liệu. " {
		t.Fatalf("receipt = %+v, inserted %q", got, inserted)
	}
}

func TestRetryAfterTranslationFailureInsertsOnce(t *testing.T) {
	var inserted []string
	server := pairedTranslationServer(t, func(text string) Delivery {
		inserted = append(inserted, text)
		return Sent
	})
	calls := 0
	server.translate = func(_ context.Context, target translation.Language, text string) (string, error) {
		calls++
		if target != translation.English || text != " Tôi sẽ gửi tài liệu. " {
			t.Fatalf("translate(%q, %q)", target, text)
		}
		if calls == 1 {
			return "", errors.New("LibreTranslate unavailable")
		}
		return " I'll send the document. ", nil
	}

	for _, want := range []sendInfo{{TranslationFailed, 1}, {Sent, 2}, {Sent, 2}} {
		res := request(server, "POST", "/api/send", phoneToken, translationBody)
		assertStatus(t, res, http.StatusOK)
		if got := decodeJSON[sendInfo](t, res); got != want {
			t.Fatalf("receipt = %+v, want %+v", got, want)
		}
	}
	if calls != 2 || !slices.Equal(inserted, []string{" I'll send the document. "}) {
		t.Fatalf("translation calls = %d, inserted = %q", calls, inserted)
	}
}

func TestChangedFocusHoldsTranslationUntilRetry(t *testing.T) {
	for _, capture := range []bool{true, false} {
		var inserted []string
		server := pairedTranslationServer(t, func(text string) Delivery {
			inserted = append(inserted, text)
			return Sent
		})
		calls, released := 0, 0
		server.translate = func(context.Context, translation.Language, string) (string, error) {
			calls++
			return "I'll send the document.", nil
		}
		server.options.CaptureFocus = nil
		if capture {
			server.options.CaptureFocus = func(context.Context) FocusGuard {
				return FocusGuard{
					Matches: func(context.Context) bool { return false },
					Release: func() { released++ },
				}
			}
		}

		for _, want := range []sendInfo{{TranslationReady, 1}, {Sent, 2}, {Sent, 2}} {
			res := request(server, "POST", "/api/send", phoneToken, translationBody)
			assertStatus(t, res, http.StatusOK)
			if got := decodeJSON[sendInfo](t, res); got != want {
				t.Fatalf("receipt = %+v, want %+v", got, want)
			}
			if want.Result == TranslationReady && len(inserted) != 0 {
				t.Fatalf("inserted before confirmation: %q", inserted)
			}
		}
		if calls != 1 || !slices.Equal(inserted, []string{"I'll send the document."}) ||
			(released == 1) != capture {
			t.Fatalf("translation calls = %d, released = %d, inserted = %q", calls, released, inserted)
		}
	}
}

func TestInFlightTranslationSurvivesRetryAndHonorsDisconnect(t *testing.T) {
	var inserts atomic.Int32
	server := pairedTranslationServer(t, func(string) Delivery {
		inserts.Add(1)
		return Sent
	})
	started, resume := make(chan struct{}), make(chan struct{})
	server.translate = func(context.Context, translation.Language, string) (string, error) {
		close(started)
		<-resume
		return "I'll send the document.", nil
	}
	reply := make(chan *httptest.ResponseRecorder, 1)
	go func() { reply <- request(server, "POST", "/api/send", phoneToken, translationBody) }()
	defer close(resume)
	select {
	case <-started:
	case <-time.After(3 * time.Second):
		t.Fatal("translation did not start")
	}
	retry := request(server, "POST", "/api/send", phoneToken, translationBody)
	assertStatus(t, retry, http.StatusOK)
	if got := decodeJSON[sendInfo](t, retry); got != (sendInfo{Processing, 1}) {
		t.Fatalf("in-flight retry = %+v", got)
	}
	server.Disconnect(1)
	resume <- struct{}{}
	select {
	case res := <-reply:
		assertStatus(t, res, http.StatusUnauthorized)
	case <-time.After(3 * time.Second):
		t.Fatal("disconnected send did not finish")
	}
	if got := inserts.Load(); got != 0 {
		t.Fatalf("insertions after disconnect = %d", got)
	}
}
