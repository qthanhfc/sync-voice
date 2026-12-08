package main

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"os"
	"strings"
	"time"

	"github.com/lxn/walk"
	"github.com/lxn/walk/declarative"
	"syncvoice/internal/receiver"
)

func (d *desktop) securitySettings() {
	server := d.server
	site, siteErr := receiver.ReadSiteTLS()
	var dlg *walk.Dialog
	var duration *walk.ComboBox
	var cancel *walk.PushButton
	lifetimes := []time.Duration{time.Hour, receiver.SessionLifetime, 24 * time.Hour}
	durationIndex := 1
	for i, value := range lifetimes {
		if value == d.nextLifetime {
			durationIndex = i
		}
	}
	children := []declarative.Widget{
		declarative.Label{Text: d.text("Thời hạn phiên cho mã QR mới", "Session duration for the next QR code")},
		declarative.ComboBox{AssignTo: &duration, Model: []string{d.text("Phiên 1 giờ", "1 hour session"), d.text("Phiên 8 giờ", "8 hour session"), d.text("Phiên 24 giờ", "24 hour session")}, CurrentIndex: durationIndex},
		declarative.PushButton{Text: d.text("Lưu trữ tệp nhận…", "Received file storage…"), OnClicked: func() { d.storageSettings(dlg) }},
		declarative.PushButton{Text: d.text("Chặn quảng cáo…", "Block ads…"), OnClicked: func() { d.adBlockSettings(dlg) }},
		declarative.PushButton{Text: d.text("Điện thoại đã ghi nhớ…", "Remembered phones…"), OnClicked: func() { d.manageRememberedPhones(dlg) }},
	}
	if site.Enabled() || siteErr != nil || d.useLocalCertificate {
		children = append(children, declarative.PushButton{Text: d.text("Dùng QR nội bộ", "Use local network QR"), OnClicked: func() {
			if !d.canChangePairingTransport(dlg) {
				return
			}
			if site.Enabled() || siteErr != nil {
				site.Disabled = true
				if err := site.Save(); err != nil {
					walk.MsgBox(dlg, "SyncVoice", err.Error(), walk.MsgBoxIconError)
					return
				}
			}
			d.useLocalCertificate = false
			d.restartPairing(dlg)
		}})
	}
	children = append(children, declarative.PushButton{Text: d.text("Cấu hình HTTPS tùy chọn…", "Optional HTTPS setup…"), OnClicked: func() { d.configureSiteTLS(dlg) }})
	children = append(children, declarative.PushButton{Text: d.text("Chứng chỉ riêng cho thiết bị khác…", "Private certificate for other devices…"), OnClicked: func() {
		if server != nil && len(server.TrustCertificate()) > 0 {
			d.exportTrust(dlg, server)
			return
		}
		if siteErr != nil || site.Enabled() || !d.canChangePairingTransport(dlg) {
			return
		}
		d.useLocalCertificate = true
		d.restartPairing(dlg)
		if d.server != nil {
			d.exportTrust(d.window, d.server)
		}
	}})
	children = append(children, declarative.Composite{Layout: declarative.HBox{MarginsZero: true}, Children: []declarative.Widget{
		declarative.HSpacer{}, declarative.PushButton{AssignTo: &cancel, Text: d.text("Đóng", "Close"), OnClicked: func() { dlg.Cancel() }},
		declarative.PushButton{Text: d.text("Áp dụng", "Apply"), OnClicked: func() {
			index := duration.CurrentIndex()
			if index < 0 || index >= len(lifetimes) {
				return
			}
			dlg.Accept()
			if d.nextLifetime != lifetimes[index] {
				d.nextLifetime = lifetimes[index]
				d.reloadNetworks()
			}
		}},
	}})
	_, err := (declarative.Dialog{AssignTo: &dlg, Title: d.text("Cài đặt kết nối", "Connection settings"), MinSize: declarative.Size{Width: 365}, CancelButton: &cancel, Layout: declarative.VBox{}, Children: children}).Run(d.window)
	if err != nil {
		walk.MsgBox(d.window, "SyncVoice", err.Error(), walk.MsgBoxIconError)
	}
}

func (d *desktop) exportTrust(owner walk.Form, server *receiver.Server) {
	cert := server.TrustCertificate()
	picker := walk.FileDialog{Title: d.text("Lưu chứng chỉ công khai cho điện thoại", "Export public trust certificate"), FilePath: "SyncVoice-" + d.listenIP.String() + ".cer", Filter: "Certificate (*.cer)|*.cer", Flags: 2}
	ok, err := picker.ShowSave(owner)
	if err == nil && !ok {
		return
	}
	if err == nil {
		err = os.WriteFile(picker.FilePath, cert, 0644)
	}
	if err != nil {
		walk.MsgBox(owner, "SyncVoice", err.Error(), walk.MsgBoxIconError)
		return
	}
	sum := sha256.Sum256(cert)
	hash := strings.ToUpper(hex.EncodeToString(sum[:]))
	message := d.text("Chuyển tệp .cer qua kênh tin cậy tới thiết bị đã chọn dùng chứng chỉ riêng. Đối chiếu dấu vân tay SHA-256 trước khi thiết lập tin cậy trên thiết bị.", "Transfer the exported .cer over a trusted channel to the device you chose to configure for private trust. Compare its SHA-256 fingerprint before trusting it on that device.")
	walk.MsgBox(owner, "SyncVoice HTTPS", fmt.Sprintf("%s\n\nSHA-256\n%s\n%s", message, hash[:32], hash[32:]), walk.MsgBoxOK|walk.MsgBoxIconInformation)
}
