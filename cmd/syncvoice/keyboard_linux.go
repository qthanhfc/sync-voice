package main

import (
	"context"
	"os"
	"os/exec"
	"strings"
	"time"

	"syncvoice/internal/localui"
	"syncvoice/internal/receiver"
)

const browserCommand = "xdg-open"

type linuxKeyboard struct {
	path   string
	args   []string
	status localui.KeyboardStatus
}

func platformKeyboard() (localui.Keyboard, error) {
	keyboard := detectLinuxKeyboard()
	return localui.Keyboard{Type: keyboard.typeText, Status: func() localui.KeyboardStatus { return keyboard.status }}, nil
}

func detectLinuxKeyboard() linuxKeyboard {
	session := os.Getenv("XDG_SESSION_TYPE")
	if session == "wayland" || (session != "x11" && os.Getenv("WAYLAND_DISPLAY") != "") {
		path, err := exec.LookPath("wtype")
		if err != nil {
			return linuxKeyboard{status: localui.KeyboardStatus{Message: "Cài wtype trong phiên Wayland hỗ trợ bàn phím ảo, hoặc dùng phiên X11 với xdotool."}}
		}
		args := []string{"-d", "1", "-"}
		if runKeyboard(path, args, "", 2*time.Second) != receiver.Sent {
			return linuxKeyboard{status: localui.KeyboardStatus{Message: "wtype chưa kết nối được bàn phím ảo Wayland. Hãy kiểm tra compositor hoặc dùng phiên X11 với xdotool."}}
		}
		return linuxKeyboard{path, args, localui.KeyboardStatus{Message: "Sẵn sàng nhập chữ qua Wayland (wtype).", Ready: true}}
	}

	if os.Getenv("DISPLAY") != "" {
		path, err := exec.LookPath("xdotool")
		if err != nil {
			return linuxKeyboard{status: localui.KeyboardStatus{Message: "Cài xdotool rồi mở lại SyncVoice trong phiên X11."}}
		}
		return linuxKeyboard{
			path, []string{"type", "--clearmodifiers", "--delay", "1", "--file", "-"},
			localui.KeyboardStatus{Message: "Sẵn sàng nhập chữ qua X11 (xdotool).", Ready: true},
		}
	}
	return linuxKeyboard{status: localui.KeyboardStatus{Message: "Hãy mở SyncVoice từ Terminal trong phiên desktop Linux."}}
}

func (k linuxKeyboard) typeText(text string) receiver.Delivery {
	if !k.status.Ready {
		return receiver.Blocked
	}
	return runKeyboard(k.path, k.args, text, 4*time.Second)
}

func runKeyboard(path string, args []string, text string, timeout time.Duration) receiver.Delivery {
	ctx, cancel := context.WithTimeout(context.Background(), timeout)
	defer cancel()
	command := exec.CommandContext(ctx, path, args...)
	command.Stdin = strings.NewReader(text)
	if err := command.Start(); err != nil {
		return receiver.Blocked
	}
	if err := command.Wait(); err != nil {
		return receiver.Uncertain
	}
	return receiver.Sent
}
