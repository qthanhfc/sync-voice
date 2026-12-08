package receiver

import (
	"bytes"
	"image"
	_ "image/gif"
	"image/png"
	"io"
	"strings"
)

func outboundPreview(file io.ReadSeeker, size int64, extension string) []byte {
	const side = 320
	switch strings.ToLower(extension) {
	case ".jpg", ".jpeg", ".png", ".gif":
	default:
		return nil
	}
	if size > maxImageBytes {
		return nil
	}
	if _, err := file.Seek(0, io.SeekStart); err != nil {
		return nil
	}
	config, format, err := image.DecodeConfig(file)
	if err != nil || !validImageSize(config) {
		return nil
	}
	if _, err := file.Seek(0, io.SeekStart); err != nil {
		return nil
	}
	picture, kind, err := image.Decode(file)
	if err != nil || kind != format || picture.Bounds().Dx() != config.Width || picture.Bounds().Dy() != config.Height {
		return nil
	}
	if format == "jpeg" {
		if _, err := file.Seek(0, io.SeekStart); err == nil {
			picture = rotateJPEG(file, picture)
		}
	}
	bounds := picture.Bounds()
	width, height := bounds.Dx(), bounds.Dy()
	scale := max(side, width, height)
	thumbnail := image.NewNRGBA(image.Rect(0, 0, max(1, width*side/scale), max(1, height*side/scale)))
	for y := range thumbnail.Bounds().Dy() {
		for x := range thumbnail.Bounds().Dx() {
			thumbnail.Set(x, y, picture.At(bounds.Min.X+x*width/thumbnail.Bounds().Dx(), bounds.Min.Y+y*height/thumbnail.Bounds().Dy()))
		}
	}
	var buffer bytes.Buffer
	if err := png.Encode(&buffer, thumbnail); err != nil {
		return nil
	}
	return buffer.Bytes()
}
