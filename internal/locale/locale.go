package locale

import (
	_ "embed"
	"net/http"
)

type Text struct {
	Vi string `json:"vi"`
	En string `json:"en"`
}

func (t Text) In(english bool) string {
	if english {
		return t.En
	}
	return t.Vi
}

//go:embed language.js
var script []byte

func ServeScript(w http.ResponseWriter, _ *http.Request) {
	w.Header().Set("Content-Type", "text/javascript; charset=utf-8")
	w.Write(script)
}
