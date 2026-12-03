package main

import (
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"syscall"
	"testing"
	"unsafe"

	"github.com/lxn/win"
	"golang.org/x/sys/windows"
)

func TestStartShortcutFollowsCurrentExecutable(t *testing.T) {
	dir := t.TempDir()
	shortcut := filepath.Join(dir, shortcutName)
	for _, version := range []string{"Bản thử tiếng Việt", "Bản cập nhật"} {
		folder := filepath.Join(dir, version)
		if err := os.Mkdir(folder, 0700); err != nil {
			t.Fatal(err)
		}
		executable := filepath.Join(folder, "SyncVoice.exe")
		if err := os.WriteFile(executable, nil, 0600); err != nil {
			t.Fatal(err)
		}
		if err := saveShortcut(shortcut, executable, ""); err != nil {
			t.Fatal(err)
		}
		checkShortcut(t, shortcut, executable, "")
		if err := saveShortcut(shortcut, "invalid\x00path", ""); err == nil {
			t.Fatal("invalid target was accepted")
		}
		checkShortcut(t, shortcut, executable, "")
	}
	if entries, err := os.ReadDir(dir); err != nil || len(entries) != 3 {
		t.Fatalf("unexpected test directory contents after updating the shortcut: %v, %v", entries, err)
	}
}

func TestStartupShortcutUsesBackgroundAndCanBeTurnedOff(t *testing.T) {
	shortcut := filepath.Join(t.TempDir(), shortcutName)
	executable, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	for range 2 {
		if err := setStartupShortcut(shortcut, executable, true); err != nil {
			t.Fatal(err)
		}
	}
	checkShortcut(t, shortcut, executable, "--background")
	for range 2 {
		if err := setStartupShortcut(shortcut, "", false); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := os.Stat(shortcut); !os.IsNotExist(err) {
		t.Fatalf("startup shortcut still present: %v", err)
	}
}

func checkShortcut(t *testing.T, shortcut, executable, arguments string) {
	t.Helper()
	link, file, closeLink, err := newShellLink()
	if err != nil {
		t.Fatal(err)
	}
	defer closeLink()
	hr, _, _ := syscall.SyscallN(file.vtbl.load, uintptr(unsafe.Pointer(file)),
		uintptr(unsafe.Pointer(windows.StringToUTF16Ptr(shortcut))), 0)
	if err := checkShortcutHRESULT("IPersistFile.Load", hr); err != nil {
		t.Fatal(err)
	}
	var buffer [windows.MAX_PATH]uint16
	hr, _, _ = syscall.SyscallN(link.vtbl.getPath, uintptr(unsafe.Pointer(link)),
		uintptr(unsafe.Pointer(&buffer[0])), uintptr(len(buffer)), 0, 4) // SLGP_RAWPATH
	if err := checkShortcutHRESULT("IShellLinkW.GetPath", hr); err != nil {
		t.Fatal(err)
	}
	checkSameShortcutPath(t, "target", windows.UTF16ToString(buffer[:]), executable)
	hr, _, _ = syscall.SyscallN(link.vtbl.getWorkingDirectory, uintptr(unsafe.Pointer(link)),
		uintptr(unsafe.Pointer(&buffer[0])), uintptr(len(buffer)))
	if err := checkShortcutHRESULT("IShellLinkW.GetWorkingDirectory", hr); err != nil {
		t.Fatal(err)
	}
	checkSameShortcutPath(t, "working directory", windows.UTF16ToString(buffer[:]), filepath.Dir(executable))
	hr, _, _ = syscall.SyscallN(link.vtbl.getArguments, uintptr(unsafe.Pointer(link)),
		uintptr(unsafe.Pointer(&buffer[0])), uintptr(len(buffer)))
	if err := checkShortcutHRESULT("IShellLinkW.GetArguments", hr); err != nil {
		t.Fatal(err)
	}
	if got := windows.UTF16ToString(buffer[:]); got != arguments {
		t.Fatalf("shortcut arguments = %q, want %q", got, arguments)
	}
}

func checkSameShortcutPath(t *testing.T, field, got, want string) {
	t.Helper()
	actual, err := os.Stat(got)
	if err != nil {
		t.Fatalf("shortcut %s %q: %v", field, got, err)
	}
	expected, err := os.Stat(want)
	if err != nil {
		t.Fatal(err)
	}
	// Shell links expand Windows 8.3 names, including the runner's temp path.
	if !os.SameFile(actual, expected) {
		t.Fatalf("shortcut %s = %q, want the same filesystem entry as %q", field, got, want)
	}
}

func TestReopenRequestRunsOnTheResidentWindow(t *testing.T) {
	const testWindowClass = "SYNCVOICE_TEST_REOPEN_CLASS"
	if name := os.Getenv(testWindowClass); name != "" {
		if !requestReopen(windows.StringToUTF16Ptr(name)) {
			t.Fatal("could not post reopen request from the new process")
		}
		return
	}

	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	name := "SyncVoice.Reopen.Test." + strconv.Itoa(os.Getpid())
	class := windows.StringToUTF16Ptr(name)
	called := 0
	stop, err := listenForReopen(class, func() { called++ })
	if err != nil {
		t.Fatal(err)
	}
	defer stop()
	testBinary, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	other := exec.Command(testBinary, "-test.run", "^TestReopenRequestRunsOnTheResidentWindow$")
	other.Env = append(os.Environ(), testWindowClass+"="+name)
	if output, err := other.CombinedOutput(); err != nil {
		t.Fatalf("reopen process: %v\n%s", err, output)
	}
	var message win.MSG
	if !win.PeekMessage(&message, 0, reopenMessage, reopenMessage, win.PM_REMOVE) {
		t.Fatal("reopen message was not queued")
	}
	win.DispatchMessage(&message)
	if called != 1 {
		t.Fatalf("reopen called %d times", called)
	}
}
