package localui

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestDesktopControlsRequireTheLocalOriginAndToken(t *testing.T) {
	ctx, stop := context.WithCancel(context.Background())
	defer stop()
	controller := &controller{address: "127.0.0.1:43125", token: "desktop-token", stop: stop}
	handler := controller.routes()
	cases := []struct {
		name   string
		url    string
		origin string
		token  string
		want   int
	}{
		{"missing token", "http://127.0.0.1:43125", "", "", http.StatusUnauthorized},
		{"foreign origin", "http://127.0.0.1:43125", "http://outside.example", controller.token, http.StatusForbidden},
		{"foreign host", "http://outside.example", "", controller.token, http.StatusMisdirectedRequest},
		{"authorized", "http://127.0.0.1:43125", "http://127.0.0.1:43125", controller.token, http.StatusNoContent},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodPost, tc.url+"/api/quit", nil)
			req.Header.Set("Authorization", "Bearer "+tc.token)
			req.Header.Set("Origin", tc.origin)
			res := httptest.NewRecorder()
			handler.ServeHTTP(res, req)
			if res.Code != tc.want {
				t.Fatalf("HTTP %d, want %d", res.Code, tc.want)
			}
			if closed := ctx.Err() != nil; closed != (tc.want == http.StatusNoContent) {
				t.Fatalf("controller shutdown = %v", closed)
			}
		})
	}
}
