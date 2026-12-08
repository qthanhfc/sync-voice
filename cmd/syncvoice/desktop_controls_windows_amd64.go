package main

import (
	"slices"

	"github.com/lxn/walk"
	"github.com/lxn/walk/declarative"

	"syncvoice/internal/locale"
	"syncvoice/internal/receiver"
	"syncvoice/internal/translation"
)

func (d *desktop) text(vi, en string) string {
	return locale.Text{Vi: vi, En: en}.In(d.english)
}

func (d *desktop) setStatus(vi, en string) {
	d.statusText = locale.Text{Vi: vi, En: en}
	d.status.SetText(d.statusText.In(d.english))
	d.status.SetVisible(vi != "" || en != "")
	d.outputLabel.SetText(d.text("Ngôn ngữ đầu ra", "Output language"))
	d.refreshOutputChoices()
}

func (d *desktop) changeOutput() {
	index := d.outputChoice.CurrentIndex()
	if !d.updatingOutput && index >= 0 && index < len(d.outputCodes) {
		d.output.Select(d.outputCodes[index])
		d.refreshOutputChoices()
	}
}

func (d *desktop) refreshOutputChoices() {
	status := d.output.Status()
	d.outputCodes = []translation.Language{translation.Original}
	labels := []string{d.text("Giữ nguyên", "Original")}
	selectedMissing := false
	for _, option := range status.Options {
		d.outputCodes = append(d.outputCodes, option.Code)
		label := option.Label(d.english)
		if option.Unavailable {
			label += d.text(" · Chưa sẵn sàng", " · Unavailable")
			selectedMissing = true
		}
		labels = append(labels, label)
	}

	d.updatingOutput = true
	d.outputChoice.SetModel(labels)
	d.outputChoice.SetCurrentIndex(slices.Index(d.outputCodes, status.Selected))
	d.updatingOutput = false

	var hint string
	switch {
	case !status.Online:
		hint = d.text("Đang chờ LibreTranslate tại "+translation.LocalAddress+".",
			"Waiting for LibreTranslate at "+translation.LocalAddress+".")
	case selectedMissing:
		hint = d.text("Nạp lại mô hình cho ngôn ngữ đã chọn.", "Reload the model for the selected language.")
	case len(status.Options) == 0:
		hint = d.text("Nạp mô hình dịch trong LibreTranslate.", "Load translation models in LibreTranslate.")
	}
	d.outputHint.SetText(hint)
	d.outputHint.SetVisible(hint != "")
}

func (d *desktop) applyLanguage() {
	d.renderUpdate()
	d.languageButton.SetText(d.text("English", "Tiếng Việt"))
	d.scanHint.SetText(d.text("Quét QR bằng camera để mở Safari.", "Scan the QR with your camera to open Safari."))
	d.networkLabel.SetText(d.text("Mạng PC đang dùng", "Computer network"))
	d.securityButton.SetText(d.text("Cài đặt kết nối…", "Connection settings…"))
	d.status.SetText(d.statusText.In(d.english))
	d.status.SetVisible(d.statusText.In(d.english) != "")
	d.pairAction.SetText(d.text("Mở SyncVoice", "Open SyncVoice"))
	d.renameAction.SetText(d.text("Đổi tên điện thoại", "Rename phone"))
	d.stopAction.SetText(d.text("Ngắt kết nối", "Disconnect"))
	d.startMenuAction.SetText(d.text("Thêm vào menu Start", "Add to Start menu"))
	d.startupAction.SetText(d.text("Khởi động cùng Windows", "Start with Windows"))
	d.imageFolderAction.SetText(d.text("Chọn thư mục nhận tệp…", "Choose receiving folder…"))
	d.fileLocationAction.SetText(d.text("Mở vị trí tệp vừa nhận", "Show most recent file in Explorer"))
	d.mediaAppsAction.SetText(d.text("Ứng dụng trong tab Media…", "Apps in the Media tab…"))
	d.dnsFilterAction.SetText(d.text("Chặn quảng cáo…", "Block ads…"))
	d.rememberedAction.SetText(d.text("Điện thoại đã ghi nhớ…", "Remembered phones…"))
	d.mediaAppsButton.SetText(d.text("Ứng dụng Media", "Media apps"))
	d.updateImageFolderLabel()
	d.exitAction.SetText(d.text("Thoát", "Quit"))
	d.updateTray()
}

func (d *desktop) renameDevice(server *receiver.Server, device receiver.Device) {
	if d.server != server {
		return
	}
	title := d.text("Đổi tên điện thoại", "Rename phone")
	var dialog *walk.Dialog
	var name *walk.LineEdit
	var save, cancel *walk.PushButton
	_, err := (declarative.Dialog{
		AssignTo:      &dialog,
		Title:         title,
		MinSize:       declarative.Size{Width: 320},
		DefaultButton: &save,
		CancelButton:  &cancel,
		Layout:        declarative.VBox{},
		Children: []declarative.Widget{
			declarative.Label{Text: d.text("Tên điện thoại", "Phone name")},
			declarative.LineEdit{
				AssignTo:  &name,
				Text:      device.Name(d.english),
				MaxLength: receiver.MaxDeviceNameUnits,
			},
			declarative.Composite{
				Layout: declarative.HBox{MarginsZero: true},
				Children: []declarative.Widget{
					declarative.HSpacer{},
					declarative.PushButton{AssignTo: &cancel, Text: d.text("Hủy", "Cancel"), OnClicked: func() { dialog.Cancel() }},
					declarative.PushButton{AssignTo: &save, Text: d.text("Lưu", "Save"), OnClicked: func() {
						err := receiver.ErrDeviceNotFound
						if d.server == server {
							err = server.RenameDevice(device.ID, name.Text())
						}
						switch err {
						case nil:
							dialog.Accept()
							d.updateTray()
						case receiver.ErrInvalidDeviceName:
							walk.MsgBox(dialog, title, d.text("Nhập tên trên một dòng, tối đa 40 ký tự.", "Enter a name on one line, up to 40 characters."), walk.MsgBoxOK|walk.MsgBoxIconWarning)
						default:
							walk.MsgBox(dialog, title, d.text("Điện thoại này đã ngắt kết nối.", "This phone has disconnected."), walk.MsgBoxOK|walk.MsgBoxIconWarning)
							dialog.Cancel()
						}
					}},
				},
			},
		},
	}).Run(d.window)
	if err != nil {
		walk.MsgBox(d.window, title, d.text("Không mở được hộp đổi tên.", "Could not open the rename dialog."), walk.MsgBoxOK|walk.MsgBoxIconError)
	}
}
