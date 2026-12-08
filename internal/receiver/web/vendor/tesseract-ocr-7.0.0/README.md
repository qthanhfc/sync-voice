# Local Vietnamese OCR assets

- [Tesseract.js 7.0.0](https://github.com/naptha/tesseract.js/releases/tag/v7.0.0) provides the browser API and worker. The two scripts and their notices come from the versioned npm package.
- [Tesseract.js-core 7.0.0](https://github.com/naptha/tesseract.js-core/releases/tag/v7.0.0) provides the baseline and SIMD LSTM WebAssembly builds from the versioned npm package. The receiver serves the regular SIMD build to browsers that request the relaxed SIMD build, which lacks a floating-point function used by this model.
- [Tessdata Best 4.1.0](https://github.com/tesseract-ocr/tessdata_best/blob/4.1.0/vie.traineddata) provides the Vietnamese model. Its SHA-256 is `b6b49293d95d0b6dbd8780174627e82c75be957b6f4ed9862155540d6b00bb45`.

SyncVoice embeds these files in the receiver and loads them from the QR session's origin. See the included licenses and script notices for distribution terms.
