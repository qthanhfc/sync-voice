package translation

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
)

func TestLibreTranslateRequestUsesAutomaticSourceAndPlainText(t *testing.T) {
	for _, target := range []Language{Vietnamese, English, "ja"} {
		t.Run(string(target), func(t *testing.T) {
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				if r.Method != http.MethodPost || r.URL.Path != "/translate" ||
					r.Header.Get("Content-Type") != "application/json" {
					t.Errorf("unexpected translation request %s %s", r.Method, r.URL.Path)
				}
				var body map[string]string
				if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
					t.Errorf("decode translation request: %v", err)
					w.WriteHeader(http.StatusBadRequest)
					return
				}
				if body["source"] != "auto" || body["target"] != string(target) ||
					body["format"] != "text" || body["q"] != "Câu thử & nội dung" {
					t.Errorf("translation request body = %+v", body)
				}
				json.NewEncoder(w).Encode(map[string]string{"translatedText": "Translated text"})
			}))
			defer server.Close()
			result, err := translate(t.Context(), server.URL+"/translate", target, "  Câu thử & nội dung ")
			if err != nil || result != "  Translated text " {
				t.Fatalf("translation = %q, %v", result, err)
			}
		})
	}
}

func TestLibreTranslateRedirectsAndEmptyOutputAreErrors(t *testing.T) {
	var followed atomic.Bool
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/redirect":
			http.Redirect(w, r, "/elsewhere", http.StatusTemporaryRedirect)
		case "/empty":
			w.Write([]byte(`{"translatedText":" "}`))
		default:
			followed.Store(true)
			w.Write([]byte(`{"translatedText":"Unexpected"}`))
		}
	}))
	defer server.Close()
	for _, path := range []string{"/redirect", "/empty"} {
		if _, err := translate(t.Context(), server.URL+path, English, "Xin chào"); err == nil {
			t.Errorf("%s should fail", path)
		}
	}
	if followed.Load() {
		t.Fatal("followed a LibreTranslate redirect")
	}
}
