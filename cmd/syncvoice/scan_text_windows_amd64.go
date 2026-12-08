package main

import (
	"context"
	"encoding/binary"
	"strings"

	"github.com/lxn/win"
	"golang.org/x/sys/windows"

	"syncvoice/internal/receiver"
)

var clipboardLineBreaks = strings.NewReplacer("\r\n", "\r\n", "\r", "\r\n", "\n", "\r\n")

func scanTextClipboardData(text string) []byte {
	units, err := windows.UTF16FromString(clipboardLineBreaks.Replace(text))
	if err != nil {
		return nil
	}
	data := make([]byte, len(units)*2)
	for i, unit := range units {
		binary.LittleEndian.PutUint16(data[2*i:], unit)
	}
	return data
}

func (p *windowsFilePaste) captureScanText(ctx context.Context) receiver.PasteScanText {
	target, ok := p.captureTarget(ctx, false)
	if !ok {
		return nil
	}
	return func(ctx context.Context, text string) receiver.FileResult {
		data := scanTextClipboardData(text)
		if len(data) == 0 {
			return receiver.ImagePasteBlocked
		}
		return p.commit(ctx, target, []clipboardFormat{{id: win.CF_UNICODETEXT, data: data}})
	}
}
