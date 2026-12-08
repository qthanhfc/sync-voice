package main

import (
	"github.com/lxn/walk"
	"github.com/lxn/walk/declarative"
	"syncvoice/internal/imagestore"
)

func (d *desktop) storageSettings(owner walk.Form) {
	p := d.images.Policy()
	var dlg *walk.Dialog
	var reserve, quota *walk.NumberEdit
	var keep *walk.CheckBox
	var cancel *walk.PushButton
	_, err := (declarative.Dialog{AssignTo: &dlg, Title: d.text("Lưu trữ tệp nhận", "Received file storage"), CancelButton: &cancel, MinSize: declarative.Size{Width: 350}, Layout: declarative.VBox{}, Children: []declarative.Widget{
		declarative.Label{Text: d.text("Dung lượng trống phải giữ lại (MiB)", "Minimum free space (MiB)")},
		declarative.NumberEdit{AssignTo: &reserve, MinValue: 16, MaxValue: 65536, Value: float64(p.ReserveMiB), Decimals: 0},
		declarative.Label{Text: d.text("Hạn mức mỗi điện thoại trong một phiên (MiB)", "Storage allowance per phone session (MiB)")},
		declarative.NumberEdit{AssignTo: &quota, MinValue: 1, MaxValue: 1048576, Value: float64(p.SessionMiB), Decimals: 0},
		declarative.CheckBox{AssignTo: &keep, Checked: p.KeepChatImages, Text: d.text("Lưu cả ảnh đã gắn vào chat", "Keep images pasted into chat")},
		declarative.Composite{Layout: declarative.HBox{MarginsZero: true}, Children: []declarative.Widget{
			declarative.HSpacer{}, declarative.PushButton{AssignTo: &cancel, Text: d.text("Hủy", "Cancel"), OnClicked: func() { dlg.Cancel() }},
			declarative.PushButton{Text: d.text("Lưu", "Save"), OnClicked: func() {
				err := d.images.SetPolicy(imagestore.Policy{ReserveMiB: int64(reserve.Value()), SessionMiB: int64(quota.Value()), KeepChatImages: keep.Checked()})
				if err != nil {
					walk.MsgBox(dlg, "SyncVoice", err.Error(), walk.MsgBoxIconError)
					return
				}
				dlg.Accept()
			}},
		}},
	}}).Run(owner)
	if err != nil {
		walk.MsgBox(owner, "SyncVoice", err.Error(), walk.MsgBoxIconError)
	}
}
