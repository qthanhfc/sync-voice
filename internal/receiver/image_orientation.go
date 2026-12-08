package receiver

import (
	"bufio"
	"bytes"
	"encoding/binary"
	"image"
	"image/color"
	"io"
)

func rotateJPEG(reader io.Reader, img image.Image) image.Image {
	if orientation := jpegOrientation(reader); orientation > 1 {
		return orientedImage{Image: img, orientation: orientation}
	}
	return img
}

func jpegOrientation(reader io.Reader) uint16 {
	header := bufio.NewReader(reader)
	if soi, err := header.Peek(2); err != nil || soi[0] != 0xff || soi[1] != 0xd8 {
		return 1
	}
	header.Discard(2)
	for {
		prefix, err := header.ReadByte()
		if err != nil || prefix != 0xff {
			return 1
		}
		marker, err := header.ReadByte()
		for marker == 0xff && err == nil {
			marker, err = header.ReadByte()
		}
		if err != nil || marker == 0xda || marker == 0xd9 {
			return 1
		}
		var length uint16
		if binary.Read(header, binary.BigEndian, &length) != nil || length < 2 {
			return 1
		}
		if marker != 0xe1 {
			if _, err := header.Discard(int(length) - 2); err != nil {
				return 1
			}
			continue
		}
		app := make([]byte, int(length)-2)
		if _, err := io.ReadFull(header, app); err != nil {
			return 1
		}
		if tiff, found := bytes.CutPrefix(app, []byte("Exif\x00\x00")); found {
			return tiffOrientation(tiff)
		}
	}
}

func tiffOrientation(data []byte) uint16 {
	if len(data) < 8 {
		return 1
	}
	var order binary.ByteOrder = binary.BigEndian
	switch string(data[:2]) {
	case "II":
		order = binary.LittleEndian
	case "MM":
	default:
		return 1
	}
	if order.Uint16(data[2:4]) != 42 {
		return 1
	}
	offset := int64(order.Uint32(data[4:8]))
	if offset < 8 || offset > int64(len(data)-2) {
		return 1
	}
	directory := data[offset:]
	count := int(order.Uint16(directory[:2]))
	directory = directory[2:]
	for i := 0; i < count && len(directory) >= 12; i++ {
		entry := directory[:12]
		directory = directory[12:]
		if order.Uint16(entry) == 0x0112 && order.Uint16(entry[2:]) == 3 && order.Uint32(entry[4:]) == 1 {
			if orientation := order.Uint16(entry[8:]); orientation >= 1 && orientation <= 8 {
				return orientation
			}
		}
	}
	return 1
}

type orientedImage struct {
	image.Image
	orientation uint16
}

func (img orientedImage) Bounds() image.Rectangle {
	source := img.Image.Bounds()
	if img.orientation >= 5 {
		return image.Rect(0, 0, source.Dy(), source.Dx())
	}
	return image.Rect(0, 0, source.Dx(), source.Dy())
}

func (img orientedImage) At(x, y int) color.Color {
	source := img.Image.Bounds()
	right, bottom := source.Dx()-1, source.Dy()-1
	if !image.Pt(x, y).In(img.Bounds()) {
		return color.NRGBA{}
	}
	switch img.orientation {
	case 2:
		x = right - x
	case 3:
		x, y = right-x, bottom-y
	case 4:
		y = bottom - y
	case 5:
		x, y = y, x
	case 6:
		x, y = y, bottom-x
	case 7:
		x, y = right-y, bottom-x
	case 8:
		x, y = right-y, x
	}
	return img.Image.At(source.Min.X+x, source.Min.Y+y)
}
