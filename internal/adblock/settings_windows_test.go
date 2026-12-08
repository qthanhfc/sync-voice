package adblock

import (
	"os/exec"
	"strings"
	"syscall"
	"testing"

	"golang.org/x/sys/windows"
)

func TestWindowsRollbackCommandFitsAndPreservesQuoting(t *testing.T) {
	program, err := windowsPowerShell()
	if err != nil {
		t.Fatal(err)
	}
	rollback := commandArguments("$mode='restore'\n" + settingsScript)
	guard := commandArguments("$stored='" + strings.ReplaceAll(rollback, "'", "''") +
		"'\n[Console]::Write($stored)\n" + settingsScript)
	if len(guard) >= 30_000 {
		t.Fatalf("DNS recovery command has %d characters", len(guard))
	}
	command := exec.Command(program)
	command.SysProcAttr = &syscall.SysProcAttr{
		CmdLine:    syscall.EscapeArg(program) + " " + guard,
		HideWindow: true, CreationFlags: windows.CREATE_NO_WINDOW,
	}
	output, err := command.Output()
	if err != nil || string(output) != rollback {
		t.Fatalf("rollback command changed while passing it to Windows PowerShell: %v", err)
	}
}
