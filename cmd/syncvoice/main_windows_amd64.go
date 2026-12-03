package main

import (
	"context"
	"errors"
	"fmt"
	"net/netip"
	"os"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/lxn/walk"
	"github.com/lxn/walk/declarative"
	"github.com/lxn/win"
	"github.com/skip2/go-qrcode"
	"golang.org/x/sys/windows"

	"syncvoice/internal/locale"
	"syncvoice/internal/localnet"
	"syncvoice/internal/receiver"
	"syncvoice/internal/translation"
)

//go:generate go tool rsrc -arch amd64 -manifest SyncVoice.manifest -ico SyncVoice.ico -o resources_windows_amd64.syso

func main() {
	background := len(os.Args) == 2 && os.Args[1] == backgroundArgument
	if err := run(background); err != nil {
		walk.MsgBox(nil, "SyncVoice", err.Error(), walk.MsgBoxOK|walk.MsgBoxIconError)
	}
}

type desktop struct {
	editor          *windowsEditTracker
	name            string
	english         bool
	window          *walk.MainWindow
	tray            *walk.NotifyIcon
	pairAction      *walk.Action
	renameAction    *walk.Action
	stopAction      *walk.Action
	startMenuAction *walk.Action
	startupAction   *walk.Action
	exitAction      *walk.Action
	heading         *walk.Label
	scanHint        *walk.Label
	networkLabel    *walk.Label
	privacyHint     *walk.Label
	languageButton  *walk.PushButton
	newCodeButton   *walk.PushButton
	networkChoice   *walk.ComboBox
	outputChoice    *walk.ComboBox
	outputLabel     *walk.Label
	outputHint      *walk.Label
	output          translation.Settings
	outputCodes     []translation.Language
	updatingOutput  bool
	status          *walk.Label
	statusText      locale.Text
	qrView          *walk.ImageView
	qr              *walk.Bitmap

	networks   []localnet.Candidate
	refreshing bool
	server     *receiver.Server
	listenIP   netip.Addr
	expires    time.Time
	timer      *time.Timer

	ui      sync.Mutex
	closing bool
}

func run(background bool) error {
	mutex, err := windows.CreateMutex(nil, false, windows.StringToUTF16Ptr(`Local\SyncVoice`))
	if mutex != 0 {
		defer windows.CloseHandle(mutex)
	}
	if errors.Is(err, windows.ERROR_ALREADY_EXISTS) {
		if !background && !reopenRunningInstance() {
			walk.MsgBox(nil, "SyncVoice", "SyncVoice đang chạy. Hãy mở từ khay hệ thống.\nSyncVoice is already running. Open it from the system tray.", walk.MsgBoxOK|walk.MsgBoxIconInformation)
		}
		return nil
	}
	if err != nil {
		return err
	}

	icon, err := walk.NewIconFromResourceId(2)
	if err != nil {
		icon = walk.IconApplication()
	} else {
		defer icon.Dispose()
	}
	name, err := os.Hostname()
	if err != nil || name == "" {
		name = "Windows"
	}
	app := &desktop{name: name, editor: newWindowsEditTracker()}
	defer app.editor.Close()
	if err := app.createWindow(icon); err != nil {
		return err
	}
	defer app.window.Dispose()
	defer func() {
		app.ui.Lock()
		app.closing = true
		app.ui.Unlock()
		app.closeServer()
	}()
	app.tray, err = walk.NewNotifyIcon(app.window)
	if err != nil {
		return err
	}
	defer func() {
		app.tray.Dispose()
		app.tray.ContextMenu().Dispose()
	}()
	if err := app.setupTray(icon); err != nil {
		return err
	}
	app.applyLanguage()
	if err := app.tray.SetVisible(true); err != nil {
		return err
	}
	app.window.Closing().Attach(func(cancel *bool, _ walk.CloseReason) {
		*cancel = true
		app.window.Hide()
		app.cancelPairing()
	})
	if closeReopen, err := listenForReopen(reopenWindowClass, app.reopen); err == nil {
		defer closeReopen()
	}
	if !background {
		app.openPairing()
	}
	ctx, stopCatalog := context.WithCancel(context.Background())
	defer stopCatalog()
	go app.output.Watch(ctx, func() { app.onUI(app.refreshOutputChoices) })
	app.window.Run()
	return nil
}

func (d *desktop) createWindow(icon *walk.Icon) error {
	return (declarative.MainWindow{
		AssignTo: &d.window,
		Title:    "SyncVoice",
		Icon:     icon,
		Visible:  false,
		Size:     declarative.Size{Width: 430, Height: 580},
		MinSize:  declarative.Size{Width: 400, Height: 540},
		Font:     declarative.Font{Family: "Segoe UI", PointSize: 10},
		Layout: declarative.VBox{
			Margins: declarative.Margins{Left: 24, Right: 24, Top: 20, Bottom: 20},
			Spacing: 10,
		},
		Children: []declarative.Widget{
			declarative.Composite{
				Layout: declarative.HBox{MarginsZero: true},
				Children: []declarative.Widget{
					declarative.Label{AssignTo: &d.heading, Font: declarative.Font{Family: "Segoe UI", PointSize: 16, Bold: true}},
					declarative.HSpacer{},
					declarative.PushButton{AssignTo: &d.languageButton, OnClicked: func() {
						d.english = !d.english
						d.applyLanguage()
					}},
				},
			},
			declarative.Label{AssignTo: &d.scanHint},
			declarative.Label{AssignTo: &d.networkLabel},
			declarative.ComboBox{AssignTo: &d.networkChoice, OnCurrentIndexChanged: func() {
				if !d.refreshing {
					d.showQR()
				}
			}},
			declarative.ImageView{AssignTo: &d.qrView, Mode: declarative.ImageViewModeShrink, StretchFactor: 1},
			declarative.Label{AssignTo: &d.status},
			declarative.Label{AssignTo: &d.outputLabel},
			declarative.ComboBox{AssignTo: &d.outputChoice, OnCurrentIndexChanged: d.changeOutput},
			declarative.Label{AssignTo: &d.outputHint},
			declarative.Label{AssignTo: &d.privacyHint},
			declarative.PushButton{AssignTo: &d.newCodeButton, OnClicked: d.reloadNetworks},
		},
	}).Create()
}

func (d *desktop) setupTray(icon *walk.Icon) error {
	if err := d.tray.SetIcon(icon); err != nil {
		return err
	}
	d.pairAction = walk.NewAction()
	d.pairAction.Triggered().Attach(d.openPairing)
	renameMenu, err := walk.NewMenu()
	if err != nil {
		return err
	}
	d.renameAction = walk.NewMenuAction(renameMenu)
	stopMenu, err := walk.NewMenu()
	if err != nil {
		return err
	}
	d.stopAction = walk.NewMenuAction(stopMenu)
	d.startMenuAction = walk.NewAction()
	d.startMenuAction.Triggered().Attach(d.addToStartMenu)
	d.startupAction = walk.NewAction()
	if err := d.startupAction.SetCheckable(true); err != nil {
		return err
	}
	d.refreshStartupAction()
	d.startupAction.Triggered().Attach(d.toggleStartup)
	d.exitAction = walk.NewAction()
	d.exitAction.Triggered().Attach(func() { walk.App().Exit(0) })
	for _, action := range []*walk.Action{d.pairAction, d.renameAction, d.stopAction, d.startMenuAction, d.startupAction, d.exitAction} {
		if err := d.tray.ContextMenu().Actions().Add(action); err != nil {
			return err
		}
	}
	d.tray.MouseDown().Attach(func(_, _ int, button walk.MouseButton) {
		if button == walk.LeftButton {
			d.openPairing()
		}
		if button == walk.RightButton {
			d.refreshStartupAction()
		}
	})
	return nil
}

func (d *desktop) updateTray() {
	server := d.server
	renameActions := d.renameAction.Menu().Actions()
	stopActions := d.stopAction.Menu().Actions()
	renameActions.Clear()
	stopActions.Clear()
	var devices []receiver.Device
	if server != nil {
		devices = server.Devices()
	}
	for _, device := range devices {
		label := strings.ReplaceAll(device.Name(d.english), "&", "&&")
		if label == "-" {
			label = "\u2060-" // Walk treats a lone dash as a menu separator.
		}
		rename := walk.NewAction()
		rename.SetText(label)
		rename.Triggered().Attach(func() { d.renameDevice(server, device) })
		renameActions.Add(rename)
		action := walk.NewAction()
		action.SetText(label)
		action.Triggered().Attach(func() { d.disconnect(server, device.ID) })
		stopActions.Add(action)
	}
	d.renameAction.SetEnabled(len(devices) > 0)
	d.stopAction.SetEnabled(len(devices) > 0)
	d.networkChoice.SetEnabled(len(devices) == 0 && len(d.networks) > 0)
	if len(devices) > 0 {
		d.tray.SetToolTip(fmt.Sprintf(d.text("SyncVoice · Thiết bị đã ghép đôi (%d)", "SyncVoice · Paired devices (%d)"), len(devices)))
	} else {
		d.tray.SetToolTip(d.text("SyncVoice · Ghép đôi điện thoại", "SyncVoice · Pair a phone"))
	}
}

func (d *desktop) disconnect(server *receiver.Server, deviceID uint64) {
	if d.server != server {
		return
	}
	server.Disconnect(deviceID)
	if !server.HasDevices() && !d.window.Visible() {
		d.closeServer()
	}
	d.updateTray()
}

func (d *desktop) openPairing() {
	d.reloadNetworks()
	d.showWindow()
}

func (d *desktop) reopen() {
	if !d.window.Visible() {
		d.openPairing()
		return
	}
	d.showWindow()
}

func (d *desktop) showWindow() {
	hwnd := d.window.Handle()
	d.window.Show()
	if win.IsIconic(hwnd) {
		win.ShowWindow(hwnd, win.SW_RESTORE)
	}
	win.SetForegroundWindow(hwnd)
}

func (d *desktop) reloadNetworks() {
	if d.server != nil {
		d.server.CancelPairing()
		if d.server.HasDevices() {
			d.showQR()
			return
		}
	}
	selected := d.listenIP
	networks, err := localnet.Candidates()
	if err != nil || len(networks) == 0 {
		d.closeServer()
		d.networks = nil
		d.networkChoice.SetEnabled(false)
		d.networkChoice.SetModel(nil)
		d.setStatus("Hãy kết nối PC với mạng nội bộ rồi tạo mã mới.", "Connect this PC to your local network and create a new code.")
		return
	}

	labels := make([]string, len(networks))
	index := 0
	for i, network := range networks {
		labels[i] = network.Name + " · " + network.IP.String()
		if network.IP == selected {
			index = i
		}
	}
	d.networks = networks
	d.refreshing = true
	d.networkChoice.SetModel(labels)
	d.networkChoice.SetEnabled(true)
	d.networkChoice.SetCurrentIndex(index)
	d.refreshing = false
	d.showQR()
}

func (d *desktop) showQR() {
	index := d.networkChoice.CurrentIndex()
	if index < 0 || index >= len(d.networks) {
		return
	}
	ip := d.networks[index].IP
	if d.server != nil && d.listenIP != ip {
		d.server.CancelPairing()
		if d.server.HasDevices() {
			// A phone claimed the old code just as the network choice changed.
			d.refreshing = true
			index := slices.IndexFunc(d.networks, func(candidate localnet.Candidate) bool { return candidate.IP == d.listenIP })
			d.networkChoice.SetCurrentIndex(index)
			d.refreshing = false
			d.updateTray()
			return
		}
		d.closeServer()
	}
	if d.server == nil {
		server, err := receiver.Listen(ip, d.name, typeText, func(server *receiver.Server, expires time.Time) {
			d.onUI(func() { d.onPaired(server, expires) })
		}, receiver.SendOptions{SelectedOutput: d.output.Selected, CaptureFocus: captureWindowsFocus, TrackInsertion: d.editor.Insert})
		if err != nil {
			d.setStatus("Không mở được kết nối. Hãy chọn lại mạng.", "Could not open the connection. Select the network again.")
			return
		}
		d.server, d.listenIP = server, ip
	}

	address, expires := d.server.NewPairing()
	if address == "" {
		d.qrError()
		return
	}
	qr, err := qrcode.New(address, qrcode.Medium)
	if err != nil {
		d.qrError()
		return
	}
	image, err := walk.NewBitmapFromImageForDPI(qr.Image(-6), 96)
	if err != nil {
		d.qrError()
		return
	}
	d.setQR(image)
	d.setStatus("Mã QR có hiệu lực trong 2 phút.", "This QR code is valid for two minutes.")
	d.stopTimer()
	d.expires = expires
	d.timer = time.AfterFunc(time.Until(expires), func() {
		d.onUI(func() {
			if d.expires.Equal(expires) {
				d.setQR(nil)
				d.setStatus("Mã QR đã hết hạn. Bấm Tạo mã mới.", "The QR code has expired. Click Create new code.")
			}
		})
	})
}

func (d *desktop) qrError() {
	d.cancelPairing()
	d.setStatus("Không tạo được mã QR. Hãy thử tạo mã mới.", "Could not create a QR code. Try creating a new one.")
}

func (d *desktop) setQR(image *walk.Bitmap) {
	if image == nil {
		d.qrView.SetImage(nil)
	} else {
		d.qrView.SetImage(image)
	}
	if d.qr != nil {
		d.qr.Dispose()
	}
	d.qr = image
}

func (d *desktop) onPaired(server *receiver.Server, expires time.Time) {
	if d.server != server {
		return
	}
	d.updateTray()
	if d.expires.Equal(expires) {
		d.clearQR()
		d.window.Hide()
	}
}

func (d *desktop) onUI(callback func()) {
	d.ui.Lock()
	defer d.ui.Unlock()
	if !d.closing {
		d.window.Synchronize(callback)
	}
}

func (d *desktop) stopTimer() {
	if d.timer != nil {
		d.timer.Stop()
		d.timer = nil
	}
	d.expires = time.Time{}
}

func (d *desktop) clearQR() {
	d.stopTimer()
	d.setQR(nil)
}

func (d *desktop) cancelPairing() {
	if d.server != nil {
		d.server.CancelPairing()
		if !d.server.HasDevices() {
			d.closeServer()
			return
		}
	}
	d.clearQR()
}

func (d *desktop) closeServer() {
	d.clearQR()
	if d.server != nil {
		d.server.Close()
		d.server = nil
	}
	d.listenIP = netip.Addr{}
}
