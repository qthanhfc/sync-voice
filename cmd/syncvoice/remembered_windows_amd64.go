package main

import (
	"context"
	"fmt"
	"net/netip"
	"slices"
	"time"

	"github.com/lxn/walk"
	"github.com/lxn/walk/declarative"

	"syncvoice/internal/localnet"
	"syncvoice/internal/receiver"
)

const rememberedPort = 47745

func (d *desktop) hasRememberedPhones() bool {
	return d.remembered != nil && d.remembered.HasPhones()
}

func (d *desktop) startReceiver(network localnet.Candidate) bool {
	site, siteErr := receiver.ReadSiteTLS()
	if siteErr != nil {
		d.setStatus("Không đọc được cấu hình HTTPS trên PC.", "Could not read PC HTTPS configuration.")
		return false
	}
	var managed *receiver.SiteTLS
	if site.Enabled() {
		managed = &site
	}
	var host string
	var port uint16
	var stop context.CancelFunc
	if d.remembered != nil {
		port = rememberedPort
		savedHost, useIP := d.remembered.Endpoint()
		if managed == nil && !d.useLocalCertificate && !useIP {
			cancel, err := localnet.Announce(network, savedHost, port, func(error) {
				d.onUI(func() {
					if d.stopAnnounce != nil && d.listenIP == network.IP {
						d.setStatus("Không công bố được địa chỉ .local. Bạn có thể đổi sang QR dùng IP trong Điện thoại đã ghi nhớ.",
							"Could not advertise the .local address. You can switch to an IP address in Remembered phones.")
					}
				})
			})
			if err == nil {
				host, stop = savedHost, cancel
			}
		}
	}
	server, err := receiver.Listen(network.IP, d.name, typeText, func(server *receiver.Server, expires time.Time) {
		d.onUI(func() { d.onPaired(server, expires) })
	}, receiver.SendOptions{
		SiteTLS: managed, PrivateTLS: d.useLocalCertificate,
		LANHost: host, Port: port, Remembered: d.remembered,
		RememberedInterface: network.Name,
		ReceivePolicy:       d.images.Policy, ProtectDocument: protectReceivedDocument,
		SelectedOutput: d.output.Selected, CaptureFocus: captureWindowsFocus, TrackInsertion: d.editor.Insert,
		Images:          receiver.ImageOptions{Folder: d.images.Folder, CapturePaste: d.filePaste.captureImage, Received: d.fileReceived},
		Documents:       receiver.DocumentOptions{Folder: d.images.Folder, CapturePaste: d.filePaste.captureDocument, Received: d.fileReceived},
		CaptureScanText: d.filePaste.captureScanText,
		FilePicker:      receiver.FilePickerOptions{Capture: captureWindowsFilePicker, Received: d.fileReceived},
		Trackpad:        d.trackpad.options(),
		Media:           d.mediaApps.mediaOptions(d.editor),
		OutboundFiles:   true,
	})
	if err != nil {
		if stop != nil {
			stop()
		}
		d.setStatus("Không mở được bộ nhận SyncVoice: "+err.Error(), "Could not start the SyncVoice receiver: "+err.Error())
		return false
	}
	d.server, d.listenIP, d.stopAnnounce = server, network.IP, stop
	return true
}

func (d *desktop) restoreRememberedListener() {
	if d.hasRememberedPhones() {
		if networks, err := localnet.Candidates(); err == nil {
			d.refreshRememberedListener(networks)
		}
	}
}

func (d *desktop) watchRememberedNetworks(ctx context.Context) {
	ticker := time.NewTicker(4 * time.Second)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			if d.hasRememberedPhones() {
				if networks, err := localnet.Candidates(); err == nil {
					d.onUI(func() { d.refreshRememberedListener(networks) })
				}
			}
		}
	}
}

func (d *desktop) refreshRememberedListener(networks []localnet.Candidate) {
	if !d.hasRememberedPhones() {
		return
	}
	preferred := d.rememberedIP(networks)
	if d.server != nil && slices.ContainsFunc(networks, func(network localnet.Candidate) bool { return network.IP == d.listenIP }) {
		if !preferred.IsValid() || preferred == d.listenIP || d.qr != nil || d.server.HasDevices() {
			return
		}
	}
	if d.server != nil {
		d.closeServer()
		d.updateTray()
	}
	if len(networks) == 0 {
		return
	}
	d.setNetworks(networks, preferred)
	if d.window.Visible() {
		d.showQR()
	} else if index := d.networkChoice.CurrentIndex(); index >= 0 && index < len(networks) {
		d.startReceiver(networks[index])
	}
}

func (d *desktop) rememberedIP(networks []localnet.Candidate) netip.Addr {
	if d.hasRememberedPhones() {
		name := d.remembered.Network()
		for _, network := range networks {
			if network.Name == name {
				return network.IP
			}
		}
	}
	return netip.Addr{}
}

func (d *desktop) manageRememberedPhones(owner walk.Form) {
	if d.remembered == nil {
		message := d.text("Không đọc được danh sách điện thoại đã ghi nhớ.", "Could not read the remembered phones.")
		walk.MsgBox(owner, "SyncVoice", message+"\n"+fmt.Sprint(d.rememberedError), walk.MsgBoxIconWarning)
		return
	}
	var dialog *walk.Dialog
	var phones *walk.ComboBox
	var forget, closeButton *walk.PushButton
	var items []receiver.RememberedPhone
	var empty *walk.Label
	selectionChanged := func() {
		if phones != nil && forget != nil {
			forget.SetEnabled(phones.CurrentIndex() >= 0)
		}
	}
	refresh := func() {
		items = d.remembered.Phones()
		labels := make([]string, len(items))
		for i, phone := range items {
			labels[i] = phone.Name(d.english)
		}
		phones.SetModel(labels)
		if len(labels) > 0 {
			phones.SetCurrentIndex(0)
		}
		empty.SetVisible(len(labels) == 0)
		selectionChanged()
	}
	_, useIP := d.remembered.Endpoint()
	modeLabel := d.text("Chuyển sang mã QR dùng IP", "Use an IP address in the QR code")
	if useIP {
		modeLabel = d.text("Chuyển sang mã QR dùng tên .local", "Use the .local name in the QR code")
	}
	address := ""
	if d.server != nil {
		address = d.server.Origin()
	}
	if err := (declarative.Dialog{
		AssignTo: &dialog, Title: d.text("Điện thoại đã ghi nhớ", "Remembered phones"),
		MinSize: declarative.Size{Width: 420}, CancelButton: &closeButton, Layout: declarative.VBox{},
		Children: []declarative.Widget{
			declarative.Label{Text: address, Visible: address != ""},
			declarative.Label{AssignTo: &empty, Text: d.text("Chưa có điện thoại đã ghi nhớ.", "No remembered phones.")},
			declarative.ComboBox{AssignTo: &phones, OnCurrentIndexChanged: selectionChanged},
			declarative.PushButton{AssignTo: &forget, Text: d.text("Quên thiết bị", "Forget device"), OnClicked: func() {
				index := phones.CurrentIndex()
				if index < 0 || index >= len(items) {
					return
				}
				key := items[index].Key
				var err error
				if d.server != nil {
					err = d.server.ForgetPhone(key)
				} else {
					err = d.remembered.Forget(key)
				}
				if err != nil {
					walk.MsgBox(dialog, "SyncVoice", err.Error(), walk.MsgBoxIconWarning)
					return
				}
				refresh()
				d.updateTray()
				if d.window.Visible() && d.server != nil && !d.server.HasDevices() && d.qr == nil {
					d.showQR()
				}
			}},
			declarative.PushButton{Text: modeLabel, OnClicked: func() {
				if !d.canChangePairingTransport(dialog) {
					return
				}
				if err := d.remembered.SetUseIP(!useIP); err != nil {
					walk.MsgBox(dialog, "SyncVoice", err.Error(), walk.MsgBoxIconWarning)
					return
				}
				d.restartPairing(dialog)
			}},
			declarative.PushButton{AssignTo: &closeButton, Text: d.text("Đóng", "Close"), OnClicked: func() { dialog.Cancel() }},
		},
	}).Create(owner); err != nil {
		walk.MsgBox(owner, "SyncVoice", err.Error(), walk.MsgBoxIconError)
		return
	}
	defer dialog.Dispose()
	refresh()
	dialog.Run()
}
