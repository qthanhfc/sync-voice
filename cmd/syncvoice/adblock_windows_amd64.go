package main

import (
	"errors"
	"fmt"
	"time"

	"github.com/lxn/walk"
	"github.com/lxn/walk/declarative"
	"golang.org/x/sys/windows"

	"syncvoice/internal/adblock"
)

func (d *desktop) adBlockSettings(owner walk.Form) {
	var dialog *walk.Dialog
	var status, blocked *walk.Label
	var enable, retry, pause, save, closeButton *walk.PushButton
	var allowlist *walk.TextEdit
	busy := false
	render := func() {
		state := d.dnsFilter.State()
		changing := busy || state.Changing
		closeButton.SetEnabled(!busy)
		enable.SetEnabled(!changing)
		save.SetEnabled(!changing)
		retry.SetEnabled(!changing)
		retry.SetVisible(state.Automatic && !state.On && state.Problem != nil && !state.WaitingForNetwork)
		blocked.SetVisible(state.On && !state.NeedsReset && !changing)
		blocked.SetText(fmt.Sprintf(d.text("Đã chặn %d truy vấn quảng cáo trong phiên này.", "Blocked %d advertising requests in this session."), state.BlockedQueries))
		if changing {
			status.SetText(d.text("Đang cập nhật DNS của Windows…", "Updating Windows DNS…"))
			pause.SetEnabled(false)
			return
		}
		pause.SetEnabled(state.On && !state.NeedsReset)
		pause.SetText(d.text("Tạm dừng 15 phút", "Pause for 15 minutes"))
		enable.SetText(d.text("Bật", "Turn on"))
		if state.Automatic || state.On {
			enable.SetText(d.text("Tắt", "Turn off"))
		}
		switch {
		case state.NeedsReset:
			enable.SetText(d.text("Khôi phục DNS", "Restore DNS"))
			status.SetText(d.text("Cần khôi phục cài đặt DNS cũ", "Previous DNS settings need to be restored"))
		case !state.Paused.IsZero():
			pause.SetText(d.text("Tiếp tục chặn", "Resume blocking"))
			status.SetText(d.text("Tạm dừng đến ", "Paused until ") + state.Paused.Local().Format("15:04"))
		case state.On:
			status.SetText(d.text("Đang chặn quảng cáo qua DNS", "DNS ad blocking is on"))
		case state.Automatic && (state.WaitingForNetwork || state.Problem == nil):
			status.SetText(d.text("Đang chờ mạng để tự bật bộ lọc.", "Waiting for the network to start filtering."))
		case state.Automatic && errors.Is(state.Problem, windows.ERROR_CANCELLED):
			status.SetText(d.text("Hãy cho phép đổi DNS khi Windows hỏi.", "Allow the DNS change when Windows asks."))
		case state.Automatic:
			status.SetText(d.text("Tự bật chưa thành công. Chọn Thử bật lại.", "Automatic startup failed. Choose Retry."))
		default:
			status.SetText(d.text("Chặn quảng cáo đang tắt", "DNS ad blocking is off"))
		}
	}
	run := func(action func(uintptr) error) {
		busy = true
		render()
		handle := uintptr(dialog.Handle())
		go func() {
			err := action(handle)
			d.onUI(func() {
				if dialog.IsDisposed() {
					return
				}
				busy = false
				render()
				if err != nil && !errors.Is(err, windows.ERROR_CANCELLED) {
					walk.MsgBox(dialog, "SyncVoice", d.text("Không cập nhật được DNS của Windows.\n", "Could not update Windows DNS.\n")+err.Error(), walk.MsgBoxIconWarning)
				}
			})
		}()
	}
	actionButton := declarative.PushButton{AssignTo: &enable, OnClicked: func() {
		state := d.dnsFilter.State()
		if state.Automatic || state.On {
			run(d.dnsFilter.Disable)
		} else {
			run(d.dnsFilter.Enable)
		}
	}}
	if err := (declarative.Dialog{
		AssignTo: &dialog, Title: d.text("Chặn quảng cáo trên PC", "Block ads on this PC"),
		MinSize: declarative.Size{Width: 430}, CancelButton: &closeButton, Layout: declarative.VBox{},
		Children: []declarative.Widget{
			declarative.Label{AssignTo: &status, Font: declarative.Font{Bold: true}},
			declarative.Label{AssignTo: &blocked},
			declarative.Composite{Layout: declarative.HBox{MarginsZero: true}, Children: []declarative.Widget{
				actionButton,
				declarative.PushButton{AssignTo: &retry, Text: d.text("Thử bật lại", "Retry"), OnClicked: func() { run(d.dnsFilter.Enable) }},
				declarative.PushButton{AssignTo: &pause, OnClicked: func() {
					d.dnsFilter.TogglePause()
					render()
				}},
				declarative.HSpacer{},
			}},
			declarative.TextLabel{Text: d.text("SyncVoice tự lọc tên miền quảng cáo khi bạn mở trang. Bấm Tắt để ghi nhớ lựa chọn cho lần sau.",
				"SyncVoice checks ad domains as you open pages. Choose Turn off to keep blocking off the next time you open SyncVoice.")},
			declarative.Label{Text: d.text("Danh sách cho phép (tùy chọn)", "Allowlist (optional)"), Font: declarative.Font{Bold: true}},
			declarative.Label{Text: d.text("Nhập một tên miền cần cho phép mỗi dòng.", "Enter one domain to allow per line.")},
			declarative.TextEdit{AssignTo: &allowlist, Text: d.dnsFilter.Allowlist(), VScroll: true,
				MaxLength: adblock.MaxAllowlistBytes, MinSize: declarative.Size{Height: 135}, StretchFactor: 1},
			declarative.Composite{Layout: declarative.HBox{MarginsZero: true}, Children: []declarative.Widget{
				declarative.HSpacer{},
				declarative.PushButton{AssignTo: &save, Text: d.text("Lưu danh sách", "Save allowlist"), OnClicked: func() {
					if err := d.dnsFilter.SaveAllowlist(allowlist.Text()); err != nil {
						walk.MsgBox(dialog, "SyncVoice", d.text("Không lưu được danh sách.\n", "Could not save the allowlist.\n")+err.Error(), walk.MsgBoxIconWarning)
						return
					}
					allowlist.SetText(d.dnsFilter.Allowlist())
					if d.dnsFilter.State().On {
						status.SetText(d.text("Đã lưu danh sách cho phép", "Allowlist saved"))
					}
				}},
				declarative.PushButton{AssignTo: &closeButton, Text: d.text("Đóng", "Close"), OnClicked: func() { dialog.Cancel() }},
			}},
		},
	}).Create(owner); err != nil {
		walk.MsgBox(owner, "SyncVoice", err.Error(), walk.MsgBoxIconError)
		return
	}
	defer dialog.Dispose()
	dialog.Closing().Attach(func(cancel *bool, _ walk.CloseReason) {
		if busy {
			*cancel = true
		}
	})
	render()
	done := make(chan struct{})
	defer close(done)
	go func() {
		ticker := time.NewTicker(time.Second)
		defer ticker.Stop()
		for {
			select {
			case <-ticker.C:
				d.onUI(func() {
					if !dialog.IsDisposed() && !busy {
						render()
					}
				})
			case <-done:
				return
			}
		}
	}()
	dialog.Run()
}
