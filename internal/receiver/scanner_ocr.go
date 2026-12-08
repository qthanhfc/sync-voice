package receiver

import (
	_ "embed"
	"net/http"
)

const scannerOCRPath = "/scanner-ocr/7.0.0/"
const scannerOCRJavaScript = "text/javascript; charset=utf-8"

//go:embed web/vendor/tesseract-ocr-7.0.0/tesseract.min.js
var scannerOCRClient []byte

//go:embed web/vendor/tesseract-ocr-7.0.0/worker.min.js
var scannerOCRWorker []byte

//go:embed web/vendor/tesseract-ocr-7.0.0/tesseract-core-lstm.wasm.js
var scannerOCRCore []byte

//go:embed web/vendor/tesseract-ocr-7.0.0/tesseract-core-simd-lstm.wasm.js
var scannerOCRSIMDCore []byte

//go:embed web/vendor/tesseract-ocr-7.0.0/vie.traineddata
var scannerOCRVietnamese []byte

func registerScannerOCR(mux *http.ServeMux) {
	scripts := map[string][]byte{
		"tesseract.min.js":                 scannerOCRClient,
		"tesseract-core-lstm.wasm.js":      scannerOCRCore,
		"tesseract-core-simd-lstm.wasm.js": scannerOCRSIMDCore,
		// The relaxed SIMD build in 7.0.0 lacks a floating-point LSTM
		// function required by this model. Those browsers can use regular SIMD.
		"tesseract-core-relaxedsimd-lstm.wasm.js": scannerOCRSIMDCore,
	}
	for name, content := range scripts {
		mux.HandleFunc("GET "+scannerOCRPath+name, asset(scannerOCRJavaScript, content))
	}
	mux.HandleFunc("GET "+scannerOCRPath+"vie.traineddata", asset("application/octet-stream", scannerOCRVietnamese))

	serveWorker := asset(scannerOCRJavaScript, scannerOCRWorker)
	mux.HandleFunc("GET "+scannerOCRPath+"worker.min.js", func(w http.ResponseWriter, r *http.Request) {
		// Only this worker compiles WebAssembly. JavaScript evaluation remains restricted.
		w.Header().Set("Content-Security-Policy", "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'")
		serveWorker(w, r)
	})
}
