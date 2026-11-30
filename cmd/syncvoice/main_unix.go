//go:build darwin || linux

package main

import (
	"context"
	"fmt"
	"os"
	"os/exec"
	"os/signal"
	"syscall"

	"syncvoice/internal/localui"
)

func main() {
	keyboard, err := platformKeyboard()
	if err == nil {
		name, _ := os.Hostname()
		if name == "" {
			name = "SyncVoice"
		}
		ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
		err = localui.Run(ctx, name, keyboard, func(address string) error {
			return openWith(browserCommand, address)
		})
		stop()
	}
	if err != nil {
		fmt.Fprintln(os.Stderr, "SyncVoice:", err)
		os.Exit(1)
	}
}

func openWith(program, address string) error {
	command := exec.Command(program, address)
	if err := command.Start(); err != nil {
		return err
	}
	go command.Wait()
	return nil
}
