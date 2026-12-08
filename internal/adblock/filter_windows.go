package adblock

import (
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/miekg/dns"
	"golang.org/x/sys/windows"
)

type WindowsFilter struct {
	mu       sync.Mutex
	path     string
	allowed  []string
	loadErr  error
	resolver *resolver
	listener *dnsListeners
	guard    *guard
	until    time.Time
	timer    *time.Timer
}

type WindowsState struct {
	On         bool
	Paused     time.Time
	NeedsReset bool
}

func OpenWindowsFilter() *WindowsFilter {
	filter := new(WindowsFilter)
	root, err := os.UserConfigDir()
	if err != nil {
		filter.loadErr = err
		return filter
	}
	filter.path = filepath.Join(root, "SyncVoice", "dns-allowlist.txt")
	filter.allowed, filter.loadErr = readAllowlist(filter.path)
	return filter
}

func readAllowlist(path string) ([]string, error) {
	file, err := os.Open(path)
	if errors.Is(err, os.ErrNotExist) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	defer file.Close()
	data, err := io.ReadAll(io.LimitReader(file, MaxAllowlistBytes+1))
	if err != nil {
		return nil, err
	}
	return ParseAllowlist(string(data))
}

func (f *WindowsFilter) Allowlist() string {
	f.mu.Lock()
	defer f.mu.Unlock()
	return strings.Join(f.allowed, "\r\n")
}

func (f *WindowsFilter) SaveAllowlist(text string) error {
	allowed, err := ParseAllowlist(text)
	if err != nil {
		return err
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.path == "" {
		return f.loadErr
	}
	dir := filepath.Dir(f.path)
	if err := os.MkdirAll(dir, 0700); err != nil {
		return err
	}
	file, err := os.CreateTemp(dir, ".dns-allowlist-*")
	if err != nil {
		return err
	}
	defer os.Remove(file.Name())
	_, err = io.WriteString(file, strings.Join(allowed, "\n"))
	if closeErr := file.Close(); err == nil {
		err = closeErr
	}
	if err != nil {
		return err
	}
	if err := os.Rename(file.Name(), f.path); err != nil {
		return err
	}
	f.allowed, f.loadErr = allowed, nil
	f.updatePolicy()
	return nil
}

func (f *WindowsFilter) State() WindowsState {
	f.mu.Lock()
	defer f.mu.Unlock()
	state := WindowsState{On: f.guard != nil}
	if state.On {
		state.NeedsReset = f.guard.stopped()
		if time.Now().Before(f.until) {
			state.Paused = f.until
		}
	}
	return state
}

func (f *WindowsFilter) Enable(owner uintptr) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.guard != nil {
		return nil
	}
	if f.loadErr != nil {
		return fmt.Errorf("load saved DNS allowlist: %w", f.loadErr)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 14*time.Second)
	defer cancel()
	entries, err := inspectDNS(ctx)
	if err != nil {
		return err
	}
	plan, err := preparePlan(entries)
	if err != nil {
		return err
	}
	r := newResolver(plan.upstreams, f.allowed)
	probe := new(dns.Msg)
	probe.SetQuestion("example.com.", dns.TypeA)
	if response := r.forward(probe, "udp"); response == nil || response.Rcode != dns.RcodeSuccess {
		return errors.New("the existing DNS servers did not answer the connectivity check")
	}
	listener, err := listenLocal(r, plan.loopbacks...)
	if err != nil {
		return fmt.Errorf("open local DNS port 53: %w", err)
	}
	worker, err := launchGuard(owner, plan)
	if err != nil {
		listener.close()
		return err
	}
	f.resolver, f.listener, f.guard = r, listener, worker
	if err := worker.awaitReady(); err != nil {
		restoreErr := worker.restore()
		if restoreErr == nil || errors.Is(restoreErr, errGuardBusy) ||
			errors.Is(restoreErr, errPending) || errors.Is(restoreErr, errApply) {
			f.closeListener()
		}
		return err
	}
	return nil
}

func (f *WindowsFilter) Disable(owner uintptr) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.guard == nil {
		return nil
	}
	if err := f.guard.restore(); err != nil {
		if !f.guard.stopped() {
			return err
		}
		if err := recoverDNS(owner); err != nil {
			return err
		}
	}
	f.closeListener()
	return nil
}

// Close lets the elevated guard restore DNS on exit without opening a second
// UAC prompt. A failure leaves the startup restore task available.
func (f *WindowsFilter) Close() {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.guard != nil {
		_ = f.guard.restore()
		f.closeListener()
	}
}

func (f *WindowsFilter) closeListener() {
	if f.timer != nil {
		f.timer.Stop()
		f.timer = nil
	}
	f.listener.close()
	f.guard.close()
	f.guard, f.listener, f.resolver = nil, nil, nil
	f.until = time.Time{}
}

func (f *WindowsFilter) TogglePause() {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.guard == nil || f.guard.stopped() {
		return
	}
	if f.timer != nil {
		f.timer.Stop()
		f.timer = nil
	}
	if time.Now().Before(f.until) {
		f.until = time.Time{}
	} else {
		deadline := time.Now().Add(pauseDuration)
		f.until = deadline
		f.timer = time.AfterFunc(pauseDuration, func() {
			f.mu.Lock()
			defer f.mu.Unlock()
			if f.until == deadline {
				f.until = time.Time{}
				f.timer = nil
				f.updatePolicy()
			}
		})
	}
	f.updatePolicy()
}

func (f *WindowsFilter) updatePolicy() {
	if f.resolver != nil {
		f.resolver.setPolicy(f.allowed, f.until)
		_ = windows.SetEvent(f.guard.flush)
	}
}
