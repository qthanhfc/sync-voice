package main

import (
	"context"
	"errors"
	"fmt"
	"path/filepath"
	"slices"
	"strings"
	"time"

	"github.com/lxn/walk"
	"github.com/lxn/walk/declarative"

	"syncvoice/internal/locale"
	"syncvoice/internal/receiver"
)

type windowsTransferView struct {
	panel, surface *walk.Composite
	title, hint    *walk.TextLabel
	choose         *walk.PushButton
	phones, files  *walk.TableView
	tabs           *walk.TabWidget
	sentPage       *walk.TabPage
	sentEmpty      *walk.TextLabel
	incoming       windowsFileInbox
	recipients     phoneRecipients
	history        outboundHistory
	sending        bool
}

const outboundHistoryLimit = 100

type outboundHistory struct {
	walk.TableModelBase
	rows    []outboundRow
	english bool
}

type outboundRow struct {
	id       string
	receiver *receiver.Server
	name     string
	status   locale.Text
}

func (h *outboundHistory) RowCount() int { return len(h.rows) }
func (h *outboundHistory) Value(row, column int) any {
	file := h.rows[row]
	if column == 0 {
		return file.name
	}
	return file.status.In(h.english)
}

type phoneRecipients struct {
	walk.TableModelBase
	devices []receiver.Device
	checked map[uint64]bool
	english bool
}

func (p *phoneRecipients) RowCount() int { return len(p.devices) }
func (p *phoneRecipients) Value(row, _ int) any {
	return p.devices[row].Name(p.english)
}
func (p *phoneRecipients) Checked(row int) bool { return p.checked[p.devices[row].ID] }
func (p *phoneRecipients) SetChecked(row int, checked bool) error {
	if checked {
		p.checked[p.devices[row].ID] = true
	} else {
		delete(p.checked, p.devices[row].ID)
	}
	return nil
}

func (p *phoneRecipients) update(devices []receiver.Device, english bool) {
	if p.english == english && slices.Equal(p.devices, devices) {
		return
	}
	selected := make(map[uint64]bool)
	if len(devices) > 1 {
		for _, device := range devices {
			if p.checked[device.ID] {
				selected[device.ID] = true
			}
		}
	}
	p.checked = selected
	p.devices = devices
	p.english = english
	p.PublishRowsReset()
}

func (d *desktop) transferWidgets() declarative.Widget {
	v := &d.transfer
	textColor := walk.RGB(18, 82, 63)
	return declarative.Composite{
		AssignTo: &v.panel, Visible: false, StretchFactor: 1,
		Layout: declarative.VBox{MarginsZero: true, Spacing: 8},
		Children: []declarative.Widget{
			declarative.TableView{
				AssignTo: &v.phones, Name: "recipientPhones", CheckBoxes: true, HeaderHidden: true,
				LastColumnStretched: true, NotSortableByHeaderClick: true,
				MinSize: declarative.Size{Height: 65}, MaxSize: declarative.Size{Height: 105},
				Model: &v.recipients, Columns: []declarative.TableViewColumn{{Width: 290}},
			},
			declarative.Composite{
				AssignTo: &v.surface, Name: "fileDropArea", Border: true, StretchFactor: 1,
				Background: declarative.SolidColorBrush{Color: dropAreaBackground},
				MinSize:    declarative.Size{Height: 139},
				Layout:     declarative.VBox{Margins: declarative.Margins{Left: 10, Top: 6, Right: 10, Bottom: 6}, Spacing: 5},
				Children: []declarative.Widget{
					declarative.VSpacer{},
					declarative.TextLabel{
						AssignTo: &v.title, MinSize: declarative.Size{Width: 1}, NoPrefix: true,
						TextAlignment: declarative.AlignHCenterVCenter, TextColor: textColor,
						Font: declarative.Font{Family: "Segoe UI", PointSize: 14, Bold: true},
					},
					declarative.TextLabel{
						AssignTo: &v.hint, MinSize: declarative.Size{Width: 1}, NoPrefix: true,
						TextAlignment: declarative.AlignHCenterVCenter, TextColor: textColor,
					},
					declarative.PushButton{
						AssignTo: &v.choose, Name: "chooseOutboundFiles", OnClicked: d.chooseOutboundFiles,
						Alignment: declarative.AlignHCenterVCenter, MinSize: declarative.Size{Width: 148, Height: 36},
						MaxSize: declarative.Size{Width: 164, Height: 36},
						Font:    declarative.Font{Family: "Segoe UI", PointSize: 10, Bold: true},
					},
					declarative.VSpacer{},
				},
			},
		},
	}
}

func (d *desktop) transferHistoryWidgets() declarative.Widget {
	v := &d.transfer
	return declarative.TabWidget{
		AssignTo: &v.tabs, Name: "fileTransferHistory", Visible: false,
		MinSize: declarative.Size{Height: 145}, MaxSize: declarative.Size{Height: 205},
		Pages: []declarative.TabPage{
			{
				AssignTo: &v.sentPage, Title: "Đã gửi",
				Layout: declarative.VBox{Margins: declarative.Margins{Left: 8, Top: 8, Right: 8, Bottom: 8}, Spacing: 6},
				Children: []declarative.Widget{
					declarative.TextLabel{AssignTo: &v.sentEmpty, MinSize: declarative.Size{Width: 1}},
					declarative.TableView{
						OnItemActivated: func() {
							i := v.files.CurrentIndex()
							if i >= 0 && i < len(v.history.rows) {
								row := v.history.rows[i]
								walk.MsgBox(d.window, row.name, strings.ReplaceAll(row.status.In(d.english), " | ", "\n"), walk.MsgBoxOK)
							}
						},
						AssignTo: &v.files, Name: "outboundFiles", Visible: false, Model: &v.history,
						MinSize:                  declarative.Size{Height: 75},
						NotSortableByHeaderClick: true, LastColumnStretched: true,
						Columns: []declarative.TableViewColumn{{Width: 182}, {Width: 120}},
					},
				},
			},
			d.receivedFilesPage(),
		},
	}
}

func (d *desktop) renderPairingArea(devices []receiver.Device) {
	v := &d.transfer
	showTransfer := d.qr == nil && len(devices) != 0
	if d.server != nil {
		devices = d.server.OnlineRecipients()
	} else {
		devices = nil
	}
	v.recipients.update(devices, d.english)
	v.panel.SetVisible(showTransfer)
	v.tabs.SetVisible(d.qr == nil && (showTransfer || v.history.RowCount() > 0 ||
		v.incoming.model.RowCount() > 0 || v.incoming.historyError))
	d.qrView.SetVisible(!showTransfer)
	d.scanHint.SetVisible(!showTransfer)
	d.renderFileHistoryLanguage()
	if !showTransfer {
		d.heading.SetText(d.text("Ghép đôi điện thoại", "Pair a phone"))
		d.newCodeButton.SetText(d.text("Tạo mã mới", "Create new code"))
		return
	}
	d.heading.SetText(d.text("Ảnh và tài liệu", "Photos and documents"))
	d.newCodeButton.SetText(d.text("Ghép thêm điện thoại", "Pair another phone"))
	v.title.SetText(d.text("Kéo ảnh hoặc tài liệu vào đây", "Drop photos or documents here"))
	v.choose.SetText(d.text("Chọn tệp…", "Choose files…"))
	v.phones.SetVisible(len(devices) > 1)
	v.choose.SetEnabled(!v.sending && len(devices) > 0)
	if len(devices) == 0 {
		v.hint.SetText(d.text("Đang chờ điện thoại trực tuyến có quyền nhận tệp.", "Waiting for an online phone with file access."))
	} else if len(devices) == 1 {
		v.hint.SetText(d.text("Tự gửi đến ", "Send to ") + devices[0].Name(d.english))
	} else {
		v.hint.SetText(d.text("Tích chọn điện thoại trước khi gửi.", "Check the phones to send to."))
	}
}

func (d *desktop) renderFileHistoryLanguage() {
	v := &d.transfer
	if v.history.english != d.english {
		v.history.english = d.english
		v.history.PublishRowsReset()
	}
	v.sentPage.SetTitle(d.text("Đã gửi", "Sent"))
	v.sentEmpty.SetText(d.text("Chưa gửi tệp từ PC.", "No files sent from PC yet."))
	v.files.Columns().At(0).SetTitle(d.text("Tệp gửi từ PC", "Files sent from PC"))
	v.files.Columns().At(1).SetTitle(d.text("Trạng thái", "Status"))
	d.renderReceivedFilesLanguage()
}

func (d *desktop) outboundDestination() (*receiver.Server, []uint64) {
	server := d.server
	if d.qr != nil || server == nil {
		return nil, nil
	}
	devices := server.OnlineRecipients()
	if len(devices) == 0 {
		d.setStatus("Chưa có điện thoại trực tuyến được quyền nhận tệp.", "No online phone with permission to receive files.")
		return nil, nil
	}
	var selected []uint64
	for _, device := range devices {
		if len(devices) == 1 || d.transfer.recipients.checked[device.ID] {
			selected = append(selected, device.ID)
		}
	}
	if len(selected) == 0 {
		d.setStatus("Tích chọn ít nhất một điện thoại để gửi tệp.", "Check at least one phone to send files.")
		return nil, nil
	}
	return server, selected
}

func (d *desktop) chooseOutboundFiles() {
	server, selected := d.outboundDestination()
	if server == nil {
		return
	}
	dialog := walk.FileDialog{
		Title:  d.text("Chọn tệp gửi về điện thoại", "Choose files to send to your phone"),
		Filter: d.text("Tất cả tệp (*.*)|*.*", "All files (*.*)|*.*"),
	}
	accepted, err := dialog.ShowOpenMultiple(d.window)
	if err != nil {
		d.setStatus("Không mở được bộ chọn tệp.", "Could not open the file picker.")
	} else if accepted {
		d.sendOutboundFiles(server, selected, dialog.FilePaths)
	}
}

func (d *desktop) sendDroppedFiles(paths []string) {
	server, selected := d.outboundDestination()
	if server != nil {
		d.sendOutboundFiles(server, selected, paths)
	}
}

func (d *desktop) sendOutboundFiles(server *receiver.Server, selected []uint64, paths []string) {
	if len(paths) == 0 {
		return
	}
	if d.transfer.sending {
		d.setStatus("Đang chuẩn bị lượt trước. Hãy gửi lại khi hoàn tất.", "Preparing the previous batch. Try again when it finishes.")
		return
	}
	if len(paths) > receiver.MaxOutboundFiles {
		d.setStatus("Mỗi lượt gửi tối đa 20 tệp.", "Send up to 20 files at a time.")
		return
	}
	v := &d.transfer
	pending := make([]outboundRow, len(paths))
	for i, path := range paths {
		pending[i] = outboundRow{name: filepath.Base(path), status: locale.Text{Vi: "Đang chuẩn bị…", En: "Preparing…"}}
	}
	history := slices.Concat(pending, v.history.rows)
	v.history.rows = history[:min(len(history), outboundHistoryLimit)]
	batch := v.history.rows[:len(paths)]
	v.history.PublishRowsReset()
	v.sentEmpty.SetVisible(false)
	v.files.SetVisible(true)
	v.tabs.SetCurrentIndex(0)
	v.sending = true
	v.choose.SetEnabled(false)
	d.setStatus("", "")
	go func() {
		result, err := server.QueueFiles(selected, paths)
		d.onUI(func() {
			for i := range batch {
				batch[i].status = outboundStatus(err)
				if i < len(result.IDs) && result.IDs[i] != "" {
					batch[i].id = result.IDs[i]
					batch[i].receiver = server
				}
			}
			for _, failure := range result.Failures {
				batch[failure.Index].status = outboundStatus(failure.Err)
			}
			v.history.PublishRowsReset()
			v.sending = false
			v.choose.SetEnabled(true)
			if d.server == server && d.qr == nil {
				d.showOutboundResult(result, err, len(batch), len(selected))
			}
		})
	}()
}

func (d *desktop) showOutboundResult(result receiver.OutboundResult, err error, total, phones int) {
	if err != nil {
		status := outboundStatus(err)
		d.setStatus(status.Vi, status.En)
		return
	}
	if result.Queued < total {
		d.setStatus(fmt.Sprintf("Đã xếp hàng %d/%d tệp.", result.Queued, total),
			fmt.Sprintf("Queued %d of %d files.", result.Queued, total))
		return
	}
	d.setStatus(fmt.Sprintf("%d tệp sẵn sàng trong tab Ảnh cho %d điện thoại.", result.Queued, phones),
		fmt.Sprintf("%d files available in Photos on %d phones.", result.Queued, phones))
}

func (d *desktop) watchDeliveries(ctx context.Context) {
	tick := time.NewTicker(2 * time.Second)
	defer tick.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-tick.C:
			d.onUI(func() {
				if !d.window.Visible() {
					return
				}
				var devices []receiver.Device
				if d.server != nil {
					devices = d.server.Devices()
				}
				d.renderPairingArea(devices)
				changed := false
				for i := range d.transfer.history.rows {
					row := &d.transfer.history.rows[i]
					if row.receiver == nil {
						continue
					}
					var vi, en []string
					for _, receipt := range row.receiver.DeliveryStatus(row.id) {
						s := deliveryLabel(receipt.State)
						vi = append(vi, s.Vi+" · "+receipt.Device.Name(false))
						en = append(en, s.En+" · "+receipt.Device.Name(true))
					}
					if len(vi) == 0 {
						continue
					}
					status := locale.Text{Vi: strings.Join(vi, " | "), En: strings.Join(en, " | ")}
					if row.status != status {
						row.status = status
						changed = true
					}
				}
				if changed {
					d.transfer.history.PublishRowsReset()
				}
			})
		}
	}
}

func deliveryLabel(state string) locale.Text {
	switch state {
	case "visible":
		return locale.Text{Vi: "Đã hiện trên điện thoại", En: "Shown on phone"}
	case "received":
		return locale.Text{Vi: "Đã truyền đủ dữ liệu", En: "All bytes received"}
	case "expired":
		return locale.Text{Vi: "Đã hết hạn", En: "Expired"}
	case "revoked":
		return locale.Text{Vi: "Đã thu hồi", En: "Revoked"}
	case "removed":
		return locale.Text{Vi: "Đã xóa khỏi danh sách", En: "Removed from inbox"}
	default:
		return locale.Text{Vi: "Đang chờ điện thoại", En: "Waiting for phone"}
	}
}

func outboundStatus(err error) locale.Text {
	switch {
	case err == nil:
		return locale.Text{Vi: "Đang chờ điện thoại", En: "Waiting for phone"}
	case errors.Is(err, receiver.ErrDeviceNotFound):
		return locale.Text{Vi: "Máy nhận đã ngắt", En: "Phone disconnected"}
	case errors.Is(err, receiver.ErrOutboundSize):
		return locale.Text{Vi: "Quá giới hạn 50 MiB", En: "Exceeds 50 MiB"}
	case errors.Is(err, receiver.ErrOutboundCache):
		return locale.Text{Vi: "Kho tệp chờ đã đầy", En: "Transfer cache full"}
	default:
		return locale.Text{Vi: "Không đọc được tệp", En: "Could not read file"}
	}
}
