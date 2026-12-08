package main

import (
	"strings"

	"github.com/lxn/walk"
	"github.com/lxn/walk/declarative"
)

type mediaAppRow struct {
	app     windowsMediaApp
	checked bool
}

type mediaAppChooser struct {
	walk.TableModelBase
	rows    []mediaAppRow
	visible []*mediaAppRow
}

func newMediaAppChooser(catalog []windowsMediaApp, selected *windowsMediaSettings) *mediaAppChooser {
	checked := make(map[string]bool)
	for _, app := range selected.apps() {
		checked[app.ID] = true
	}
	model := &mediaAppChooser{rows: make([]mediaAppRow, len(catalog))}
	for i, app := range catalog {
		model.rows[i] = mediaAppRow{app: app, checked: checked[app.id()]}
	}
	model.filter("")
	return model
}

func (m *mediaAppChooser) RowCount() int        { return len(m.visible) }
func (m *mediaAppChooser) Value(row, _ int) any { return m.visible[row].app.Name }
func (m *mediaAppChooser) Checked(row int) bool { return m.visible[row].checked }
func (m *mediaAppChooser) SetChecked(row int, checked bool) error {
	m.visible[row].checked = checked
	return nil
}

func (m *mediaAppChooser) filter(query string) {
	query = strings.ToLower(strings.TrimSpace(query))
	m.visible = m.visible[:0]
	for i := range m.rows {
		if strings.Contains(strings.ToLower(m.rows[i].app.Name), query) {
			m.visible = append(m.visible, &m.rows[i])
		}
	}
	m.PublishRowsReset()
}

func (m *mediaAppChooser) selected() []windowsMediaApp {
	var selected []windowsMediaApp
	for _, row := range m.rows {
		if row.checked {
			selected = append(selected, row.app)
		}
	}
	return selected
}

func (d *desktop) chooseMediaApps() {
	title := d.text("Ứng dụng trong tab Media", "Apps in the Media tab")
	catalog, err := windowsMediaCatalog()
	if err != nil {
		walk.MsgBox(d.window, title, d.text("Chưa đọc được danh sách ứng dụng Windows.", "Could not read the Windows app list."), walk.MsgBoxOK|walk.MsgBoxIconError)
		return
	}
	model := newMediaAppChooser(catalog, d.mediaApps)
	var dialog *walk.Dialog
	var save, cancel *walk.PushButton
	var search *walk.LineEdit
	err = (declarative.Dialog{
		AssignTo: &dialog, Title: title, DefaultButton: &save, CancelButton: &cancel,
		MinSize: declarative.Size{Width: 410, Height: 390}, Size: declarative.Size{Width: 480, Height: 480},
		Font:   declarative.Font{Family: "Segoe UI", PointSize: 10},
		Layout: declarative.VBox{Margins: declarative.Margins{Left: 16, Top: 16, Right: 16, Bottom: 16}, Spacing: 8},
		Children: []declarative.Widget{
			declarative.Label{Text: d.text("Tích ứng dụng bạn muốn hiện trên điện thoại đã ghép đôi.", "Select the apps to show on paired phones.")},
			declarative.LineEdit{AssignTo: &search, CueBanner: d.text("Tìm ứng dụng…", "Find an app…"), OnTextChanged: func() {
				model.filter(search.Text())
			}},
			declarative.TableView{
				Model: model, CheckBoxes: true, HeaderHidden: true, LastColumnStretched: true,
				Columns: []declarative.TableViewColumn{{Title: d.text("Ứng dụng", "App"), Width: 390}},
			},
			declarative.Composite{Layout: declarative.HBox{MarginsZero: true}, Children: []declarative.Widget{
				declarative.HSpacer{},
				declarative.PushButton{AssignTo: &cancel, Text: d.text("Hủy", "Cancel"), OnClicked: func() { dialog.Cancel() }},
				declarative.PushButton{AssignTo: &save, Text: d.text("Lưu", "Save"), OnClicked: func() {
					if err := d.mediaApps.save(model.selected()); err != nil {
						walk.MsgBox(dialog, title, d.text("Chưa lưu được danh sách ứng dụng.", "Could not save the selected apps."), walk.MsgBoxOK|walk.MsgBoxIconError)
						return
					}
					dialog.Accept()
				}},
			}},
		},
	}).Create(d.window)
	if err != nil {
		walk.MsgBox(d.window, title, err.Error(), walk.MsgBoxOK|walk.MsgBoxIconError)
		return
	}
	defer dialog.Dispose()
	dialog.Run()
}
