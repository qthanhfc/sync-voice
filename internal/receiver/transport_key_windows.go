package receiver

import (
	"bytes"
	"errors"
	"unsafe"

	"golang.org/x/sys/windows"
)

func protectLANKey(data []byte) ([]byte, error)   { return windowsLANKey(data, true) }
func unprotectLANKey(data []byte) ([]byte, error) { return windowsLANKey(data, false) }

func windowsLANKey(data []byte, protect bool) ([]byte, error) {
	if len(data) == 0 {
		return nil, errors.New("empty SyncVoice HTTPS key")
	}
	input := windows.DataBlob{Size: uint32(len(data)), Data: &data[0]}
	var output windows.DataBlob
	var err error
	if protect {
		err = windows.CryptProtectData(&input, nil, nil, 0, nil, windows.CRYPTPROTECT_UI_FORBIDDEN, &output)
	} else {
		err = windows.CryptUnprotectData(&input, nil, nil, 0, nil, windows.CRYPTPROTECT_UI_FORBIDDEN, &output)
	}
	if err != nil {
		return nil, err
	}
	defer windows.LocalFree(windows.Handle(unsafe.Pointer(output.Data)))
	plain := unsafe.Slice(output.Data, output.Size)
	defer clear(plain)
	return bytes.Clone(plain), nil
}
