package main

import (
	"errors"
	"fmt"
	"net/netip"
	"os"
	"slices"
	"sync"
	"time"

	"github.com/lxn/walk"
	"github.com/lxn/walk/declarative"
	"github.com/skip2/go-qrcode"
	"golang.org/x/sys/windows"

	"syncvoice/internal/localnet"
	"syncvoice/internal/receiver"
)

//go:generate go tool rsrc -arch amd64 -manifest SyncVoice.manifest -ico SyncVoice.ico -o resources_windows_amd64.syso

func main() {
	if err := run(); err != nil {
		walk.MsgBox(nil, "SyncVoice", err.Error(), walk.MsgBoxOK|walk.MsgBoxIconError)
	}
}

type desktop struct {
	name          string
	window        *walk.MainWindow
	tray          *walk.NotifyIcon
	pairAction    *walk.Action
	stopAction    *walk.Action
	networkChoice *walk.ComboBox
	status        *walk.Label
	qrView        *walk.ImageView
	qr            *walk.Bitmap

	networks   []localnet.Candidate
	refreshing bool
	server     *receiver.Server
	listenIP   netip.Addr
	expires    time.Time
	timer      *time.Timer

	ui      sync.Mutex
	closing bool
}

func run() error {
	mutex, err := windows.CreateMutex(nil, false, windows.StringToUTF16Ptr(`Local\SyncVoice`))
	if mutex != 0 {
		defer windows.CloseHandle(mutex)
	}
	if errors.Is(err, windows.ERROR_ALREADY_EXISTS) {
		walk.MsgBox(nil, "SyncVoice", "SyncVoice đang chạy. Hãy mở biểu tượng ở khay hệ thống.", walk.MsgBoxOK|walk.MsgBoxIconInformation)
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
	app := &desktop{name: name}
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
	if err := app.tray.SetVisible(true); err != nil {
		return err
	}
	app.window.Closing().Attach(func(cancel *bool, reason walk.CloseReason) {
		if reason == walk.CloseReasonUser {
			*cancel = true
			app.window.Hide()
			app.cancelPairing()
		}
	})
	app.openPairing()
	app.window.Run()
	return nil
}

func (d *desktop) createWindow(icon *walk.Icon) error {
	return (declarative.MainWindow{
		AssignTo: &d.window,
		Title:    "SyncVoice",
		Icon:     icon,
		Visible:  false,
		Size:     declarative.Size{Width: 430, Height: 520},
		MinSize:  declarative.Size{Width: 400, Height: 500},
		Font:     declarative.Font{Family: "Segoe UI", PointSize: 10},
		Layout: declarative.VBox{
			Margins: declarative.Margins{Left: 24, Right: 24, Top: 20, Bottom: 20},
			Spacing: 10,
		},
		Children: []declarative.Widget{
			declarative.Label{
				Text: "Ghép đôi điện thoại",
				Font: declarative.Font{Family: "Segoe UI", PointSize: 16, Bold: true},
			},
			declarative.Label{Text: "Dùng camera điện thoại quét mã QR."},
			declarative.Label{Text: "Mạng PC đang dùng"},
			declarative.ComboBox{AssignTo: &d.networkChoice, OnCurrentIndexChanged: func() {
				if !d.refreshing {
					d.showQR()
				}
			}},
			declarative.ImageView{AssignTo: &d.qrView, Mode: declarative.ImageViewModeShrink, StretchFactor: 1},
			declarative.Label{AssignTo: &d.status, Text: "Đang tìm mạng nội bộ…"},
			declarative.Label{Text: "HTTP có thể để lộ chữ. Hãy dùng Wi-Fi riêng."},
			declarative.PushButton{Text: "Tạo mã mới", OnClicked: d.reloadNetworks},
		},
	}).Create()
}

func (d *desktop) setupTray(icon *walk.Icon) error {
	if err := d.tray.SetIcon(icon); err != nil {
		return err
	}
	d.pairAction = walk.NewAction()
	d.pairAction.SetText("Ghép đôi")
	d.pairAction.Triggered().Attach(d.openPairing)
	stopMenu, err := walk.NewMenu()
	if err != nil {
		return err
	}
	d.stopAction = walk.NewMenuAction(stopMenu)
	d.stopAction.SetText("Ngắt kết nối")
	exit := walk.NewAction()
	exit.SetText("Thoát")
	exit.Triggered().Attach(func() { walk.App().Exit(0) })
	for _, action := range []*walk.Action{d.pairAction, d.stopAction, exit} {
		if err := d.tray.ContextMenu().Actions().Add(action); err != nil {
			return err
		}
	}
	d.tray.MouseDown().Attach(func(_, _ int, button walk.MouseButton) {
		if button == walk.LeftButton {
			d.openPairing()
		}
	})
	d.updateTray()
	return nil
}

func (d *desktop) updateTray() {
	server := d.server
	actions := d.stopAction.Menu().Actions()
	actions.Clear()
	var devices []receiver.Device
	if server != nil {
		devices = server.Devices()
	}
	for _, device := range devices {
		action := walk.NewAction()
		action.SetText(device.Label)
		action.Triggered().Attach(func() { d.disconnect(server, device.ID) })
		actions.Add(action)
	}
	d.stopAction.SetEnabled(len(devices) > 0)
	d.networkChoice.SetEnabled(len(devices) == 0 && len(d.networks) > 0)
	if len(devices) > 0 {
		d.tray.SetToolTip(fmt.Sprintf("SyncVoice · %d thiết bị đã ghép đôi", len(devices)))
	} else {
		d.tray.SetToolTip("SyncVoice · Ghép đôi điện thoại")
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
	d.window.Show()
	d.window.Activate()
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
		d.status.SetText("Hãy kết nối PC với mạng nội bộ rồi tạo mã mới.")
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
		})
		if err != nil {
			d.status.SetText("Không mở được kết nối. Hãy chọn lại mạng.")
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
	d.status.SetText("Mã QR có hiệu lực trong 2 phút.")
	d.stopTimer()
	d.expires = expires
	d.timer = time.AfterFunc(time.Until(expires), func() {
		d.onUI(func() {
			if d.expires.Equal(expires) {
				d.setQR(nil)
				d.status.SetText("Mã QR đã hết hạn. Bấm Tạo mã mới.")
			}
		})
	})
}

func (d *desktop) qrError() {
	d.cancelPairing()
	d.status.SetText("Không tạo được mã QR. Hãy thử tạo mã mới.")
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
