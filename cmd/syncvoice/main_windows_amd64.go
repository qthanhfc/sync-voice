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

	"syncvoice/internal/adblock"
	"syncvoice/internal/imagestore"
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
	editor              *windowsEditTracker
	images              *imagestore.Settings
	filePaste           windowsFilePaste
	trackpad            windowsTrackpad
	mediaApps           *windowsMediaSettings
	dnsFilter           *adblock.WindowsFilter
	remembered          *receiver.RememberedPhones
	rememberedError     error
	rememberStartup     bool
	stopAnnounce        context.CancelFunc
	name                string
	english             bool
	window              *walk.MainWindow
	tray                *walk.NotifyIcon
	pairAction          *walk.Action
	renameAction        *walk.Action
	stopAction          *walk.Action
	startMenuAction     *walk.Action
	startupAction       *walk.Action
	imageFolderAction   *walk.Action
	imageFolderButton   *walk.PushButton
	fileLocationAction  *walk.Action
	mediaAppsAction     *walk.Action
	dnsFilterAction     *walk.Action
	rememberedAction    *walk.Action
	mediaAppsButton     *walk.PushButton
	recentFile          string
	receivedHistory     receivedFileHistory
	exitAction          *walk.Action
	heading             *walk.Label
	scanHint            *walk.Label
	networkLabel        *walk.Label
	securityButton      *walk.PushButton
	useLocalCertificate bool
	nextLifetime        time.Duration
	languageButton      *walk.PushButton
	newCodeButton       *walk.PushButton
	networkChoice       *walk.ComboBox
	outputChoice        *walk.ComboBox
	outputLabel         *walk.Label
	outputHint          *walk.Label
	output              translation.Settings
	outputCodes         []translation.Language
	updatingOutput      bool
	status              *walk.TextLabel
	statusText          locale.Text
	qrView              *walk.ImageView
	qr                  *walk.Bitmap
	updateView          windowsUpdateView
	transfer            windowsTransferView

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
	defaultFolder := windowsImageFolder()
	remembered, rememberedErr := receiver.OpenRememberedPhones()
	app := &desktop{
		nextLifetime: receiver.SessionLifetime,
		name:         name, editor: newWindowsEditTracker(), images: imagestore.OpenSettings(defaultFolder),
		mediaApps:  openWindowsMediaSettings(),
		dnsFilter:  adblock.OpenWindowsFilter(),
		remembered: remembered, rememberedError: rememberedErr,
		rememberStartup: remembered != nil && remembered.NeverPaired(),
	}
	defer app.dnsFilter.Close()
	app.filePaste.editor = app.editor
	defer app.editor.Close()
	defer app.trackpad.release()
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
	app.restoreReceivedHistory(defaultFolder)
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
		if app.hasRememberedPhones() && app.startupAction.Checked() {
			if err := app.enableRememberedStartup(); err != nil {
				app.setStatus("Không cập nhật được vị trí khởi động cùng Windows.",
					"Could not update the location for Windows startup.")
			}
		}
		app.openPairing()
	} else {
		app.restoreRememberedListener()
	}
	ctx, stopCatalog := context.WithCancel(context.Background())
	defer stopCatalog()
	go app.output.Watch(ctx, func() { app.onUI(app.refreshOutputChoices) })
	app.checkForUpdates(ctx)
	go app.watchDeliveries(ctx)
	go app.watchRememberedNetworks(ctx)
	go app.dnsFilter.WatchAutomatic(ctx, uintptr(app.window.Handle()))
	app.window.Run()
	return nil
}

func (d *desktop) createWindow(icon *walk.Icon) error {
	err := (declarative.MainWindow{
		AssignTo: &d.window,
		Title:    "SyncVoice",
		Icon:     icon,
		Visible:  false,
		Size:     declarative.Size{Width: 460, Height: 640},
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
					declarative.PushButton{AssignTo: &d.mediaAppsButton, OnClicked: d.chooseMediaApps},
					declarative.PushButton{AssignTo: &d.languageButton, OnClicked: func() {
						d.english = !d.english
						d.applyLanguage()
					}},
				},
			},
			d.updateWidgets(),
			declarative.Label{AssignTo: &d.scanHint},
			declarative.Label{AssignTo: &d.networkLabel},
			declarative.ComboBox{AssignTo: &d.networkChoice, OnCurrentIndexChanged: func() {
				if !d.refreshing {
					d.showQR()
				}
			}},
			declarative.ImageView{AssignTo: &d.qrView, Mode: declarative.ImageViewModeShrink, StretchFactor: 1},
			d.transferWidgets(),
			d.transferHistoryWidgets(),
			declarative.TextLabel{AssignTo: &d.status, MinSize: declarative.Size{Width: 1}, NoPrefix: true},
			declarative.Label{AssignTo: &d.outputLabel},
			declarative.ComboBox{AssignTo: &d.outputChoice, OnCurrentIndexChanged: d.changeOutput},
			declarative.Label{AssignTo: &d.outputHint},
			declarative.PushButton{AssignTo: &d.imageFolderButton, OnClicked: d.chooseImageFolder},
			declarative.PushButton{AssignTo: &d.securityButton, OnClicked: d.securitySettings},
			declarative.PushButton{AssignTo: &d.newCodeButton, OnClicked: d.reloadNetworks},
		},
	}).Create()
	if err == nil {
		d.transfer.surface.DropFiles().Attach(d.sendDroppedFiles)
		d.transfer.title.DropFiles().Attach(d.sendDroppedFiles)
		d.transfer.hint.DropFiles().Attach(d.sendDroppedFiles)
		d.transfer.choose.DropFiles().Attach(d.sendDroppedFiles)
		styleChooseFilesButton(d.transfer.surface.Handle(), d.transfer.choose.Handle())
	}
	return err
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
	d.imageFolderAction = walk.NewAction()
	d.imageFolderAction.Triggered().Attach(d.chooseImageFolder)
	d.fileLocationAction = walk.NewAction()
	d.fileLocationAction.Triggered().Attach(d.openRecentFileLocation)
	d.fileLocationAction.SetEnabled(false)
	d.mediaAppsAction = walk.NewAction()
	d.mediaAppsAction.Triggered().Attach(d.chooseMediaApps)
	d.dnsFilterAction = walk.NewAction()
	d.dnsFilterAction.Triggered().Attach(func() { d.adBlockSettings(d.window) })
	d.rememberedAction = walk.NewAction()
	d.rememberedAction.Triggered().Attach(func() { d.manageRememberedPhones(d.window) })
	d.exitAction = walk.NewAction()
	d.exitAction.Triggered().Attach(func() {
		d.exitAction.SetEnabled(false)
		owner := uintptr(d.window.Handle())
		go func() {
			err := d.dnsFilter.Shutdown(owner)
			d.onUI(func() {
				if err != nil {
					d.exitAction.SetEnabled(true)
					walk.MsgBox(d.window, "SyncVoice", d.text("Chưa khôi phục được DNS cũ.\n", "The previous DNS settings could not be restored.\n")+err.Error(), walk.MsgBoxIconWarning)
					return
				}
				walk.App().Exit(0)
			})
		}()
	})
	for _, action := range []*walk.Action{d.pairAction, d.renameAction, d.stopAction, d.rememberedAction, d.imageFolderAction, d.fileLocationAction, d.mediaAppsAction, d.dnsFilterAction, d.startMenuAction, d.startupAction, d.exitAction} {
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
	d.renderPairingArea(devices)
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
	if !server.HasDevices() {
		if !d.window.Visible() && !d.hasRememberedPhones() {
			d.closeServer()
		} else if d.qr == nil {
			d.reloadNetworks()
		}
	}
	d.updateTray()
}

func (d *desktop) openPairing() {
	if d.qr == nil && (d.server == nil || !d.server.HasDevices()) {
		d.reloadNetworks()
	}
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

	if !selected.IsValid() {
		selected = d.rememberedIP(networks)
	}
	d.setNetworks(networks, selected)
	d.showQR()
}

func (d *desktop) setNetworks(networks []localnet.Candidate, selected netip.Addr) {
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
	if d.server == nil && !d.startReceiver(d.networks[index]) {
		return
	}

	address, expires := d.server.NewPairingFor(receiver.DefaultAccess, d.nextLifetime)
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
				d.clearQR()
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
	var devices []receiver.Device
	if d.server != nil {
		devices = d.server.Devices()
	}
	d.renderPairingArea(devices)
}

func (d *desktop) onPaired(server *receiver.Server, expires time.Time) {
	if d.server != server {
		return
	}
	if d.expires.Equal(expires) || (expires.IsZero() && d.qr != nil && len(server.Devices()) == 1) {
		if expires.IsZero() {
			server.CancelPairing()
		}
		d.clearQR()
		d.setStatus("", "")
	}
	if d.rememberStartup && d.hasRememberedPhones() {
		d.rememberStartup = false
		if err := d.enableRememberedStartup(); err != nil {
			d.setStatus("Đã ghi nhớ điện thoại. Bật Khởi động cùng Windows trong khay để nối lại sau khi mở máy.",
				"Phone remembered. Enable Start with Windows in the tray for pairing after a restart.")
		}
	}
	d.updateTray()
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
		if !d.server.HasDevices() && !d.hasRememberedPhones() {
			d.closeServer()
			return
		}
		if d.qr != nil {
			d.setStatus("", "")
		}
	}
	d.clearQR()
}

func (d *desktop) closeServer() {
	if d.stopAnnounce != nil {
		d.stopAnnounce()
		d.stopAnnounce = nil
	}
	if d.server != nil {
		d.server.Close()
		d.server = nil
	}
	d.clearQR()
	d.listenIP = netip.Addr{}
}
