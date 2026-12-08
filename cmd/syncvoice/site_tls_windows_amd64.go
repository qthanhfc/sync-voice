package main

import (
	"strings"

	"github.com/lxn/walk"
	"github.com/lxn/walk/declarative"
	"syncvoice/internal/receiver"
)

func (d *desktop) canChangePairingTransport(owner walk.Form) bool {
	if d.server == nil || !d.server.HasDevices() {
		return true
	}
	walk.MsgBox(owner, "SyncVoice", d.text("Ngắt điện thoại đã ghép trước khi đổi chế độ kết nối.", "Disconnect paired phones before changing the connection mode."), walk.MsgBoxIconInformation)
	return false
}

func (d *desktop) restartPairing(owner *walk.Dialog) {
	owner.Accept()
	d.closeServer()
	d.reloadNetworks()
}

func (d *desktop) configureSiteTLS(owner *walk.Dialog) {
	site, _ := receiver.ReadSiteTLS()
	var dialog *walk.Dialog
	var host, chain, key *walk.LineEdit
	var cancel *walk.PushButton
	pick := func(field *walk.LineEdit, title string) {
		file := walk.FileDialog{Title: title, Filter: "PEM (*.pem;*.crt;*.key)|*.pem;*.crt;*.key|All files (*.*)|*.*"}
		ok, err := file.ShowOpen(dialog)
		if err != nil {
			walk.MsgBox(dialog, "SyncVoice", err.Error(), walk.MsgBoxIconError)
		} else if ok {
			field.SetText(file.FilePath)
		}
	}
	_, err := (declarative.Dialog{AssignTo: &dialog, Title: d.text("HTTPS cho Safari", "Safari HTTPS"), MinSize: declarative.Size{Width: 440}, CancelButton: &cancel, Layout: declarative.VBox{}, Children: []declarative.Widget{
		declarative.TextLabel{Text: d.text("Dùng chứng chỉ đã được Safari tin cậy. DNS trên mạng Wi-Fi phải trỏ tên miền về địa chỉ LAN của PC, kể cả khi mất Internet.", "Use a certificate already trusted by Safari. The Wi-Fi network must resolve the hostname to the PC’s LAN address, including offline.")},
		declarative.Label{Text: d.text("Tên miền của PC", "PC hostname")}, declarative.LineEdit{AssignTo: &host, Text: site.Host, CueBanner: "sync.example.com"},
		declarative.Label{Text: d.text("Chuỗi chứng chỉ PEM", "PEM certificate chain")},
		declarative.Composite{Layout: declarative.HBox{MarginsZero: true}, Children: []declarative.Widget{declarative.LineEdit{AssignTo: &chain, Text: site.ChainPath, StretchFactor: 1}, declarative.PushButton{Text: d.text("Chọn…", "Browse…"), OnClicked: func() { pick(chain, d.text("Chọn chuỗi chứng chỉ", "Select certificate chain")) }}}},
		declarative.Label{Text: d.text("Khóa riêng PEM trên PC", "PEM private key on this PC")},
		declarative.Composite{Layout: declarative.HBox{MarginsZero: true}, Children: []declarative.Widget{declarative.LineEdit{AssignTo: &key, Text: site.KeyPath, StretchFactor: 1}, declarative.PushButton{Text: d.text("Chọn…", "Browse…"), OnClicked: func() { pick(key, d.text("Chọn khóa riêng", "Select private key")) }}}},
		declarative.Composite{Layout: declarative.HBox{MarginsZero: true}, Children: []declarative.Widget{declarative.HSpacer{}, declarative.PushButton{AssignTo: &cancel, Text: d.text("Hủy", "Cancel"), OnClicked: func() { dialog.Cancel() }}, declarative.PushButton{Text: d.text("Kiểm tra và lưu", "Verify and save"), OnClicked: func() {
			if !d.canChangePairingTransport(dialog) {
				return
			}
			next := receiver.SiteTLS{Host: strings.ToLower(strings.TrimSpace(host.Text())), ChainPath: strings.TrimSpace(chain.Text()), KeyPath: strings.TrimSpace(key.Text())}
			if err := next.Save(); err != nil {
				walk.MsgBox(dialog, "SyncVoice HTTPS", err.Error(), walk.MsgBoxIconWarning)
				return
			}
			d.useLocalCertificate = false
			dialog.Accept()
			d.restartPairing(owner)
		}}}},
	}}).Run(owner)
	if err != nil {
		walk.MsgBox(owner, "SyncVoice HTTPS", err.Error(), walk.MsgBoxIconError)
	}
}
