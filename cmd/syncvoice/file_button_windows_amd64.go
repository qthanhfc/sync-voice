package main

import (
	"unsafe"

	"github.com/lxn/walk"
	"github.com/lxn/win"
	"golang.org/x/sys/windows"
)

var (
	dropAreaBackground    = walk.RGB(230, 245, 238)
	buttonCommonControls  = windows.NewLazySystemDLL("comctl32.dll")
	setButtonSubclass     = buttonCommonControls.NewProc("SetWindowSubclass")
	removeButtonSubclass  = buttonCommonControls.NewProc("RemoveWindowSubclass")
	defaultButtonSubclass = buttonCommonControls.NewProc("DefSubclassProc")
	chooseButtonSubclass  uintptr
)

func init() {
	chooseButtonSubclass = windows.NewCallback(chooseButtonWindowProc)
}

func styleChooseFilesButton(parent, button win.HWND) {
	setButtonSubclass.Call(uintptr(parent), chooseButtonSubclass, uintptr(button), 0)
}

// Custom drawing leaves input, focus, and assistive technology on the native button.
func chooseButtonWindowProc(window win.HWND, message uint32, wParam, lParam, button, _ uintptr) uintptr {
	switch message {
	case win.WM_NOTIFY:
		draw := *(**win.NMCUSTOMDRAW)(unsafe.Pointer(&lParam))
		if draw != nil && uintptr(draw.Hdr.HwndFrom) == button && draw.Hdr.Code == win.NM_CUSTOMDRAW &&
			draw.DwDrawStage == win.CDDS_PREPAINT && paintChooseFilesButton(draw) {
			return win.CDRF_SKIPDEFAULT
		}
	case win.WM_NCDESTROY:
		removeButtonSubclass.Call(uintptr(window), chooseButtonSubclass, button)
	}
	result, _, _ := defaultButtonSubclass.Call(uintptr(window), uintptr(message), wParam, lParam)
	return result
}

func paintChooseFilesButton(draw *win.NMCUSTOMDRAW) bool {
	contrast := win.HIGHCONTRAST{CbSize: uint32(unsafe.Sizeof(win.HIGHCONTRAST{}))}
	win.SystemParametersInfo(win.SPI_GETHIGHCONTRAST, contrast.CbSize, unsafe.Pointer(&contrast), 0)
	if contrast.DwFlags&win.HCF_HIGHCONTRASTON != 0 {
		return false
	}
	button := draw.Hdr.HwndFrom
	var label [64]uint16
	length := int32(win.SendMessage(button, win.WM_GETTEXT, uintptr(len(label)), uintptr(unsafe.Pointer(&label[0]))))
	if length == 0 {
		return false
	}
	fill, text := walk.RGB(18, 97, 76), walk.RGB(255, 255, 255)
	switch {
	case draw.UItemState&win.CDIS_DISABLED != 0 || !win.IsWindowEnabled(button):
		fill, text = walk.RGB(211, 230, 222), walk.RGB(67, 93, 84)
	case draw.UItemState&win.CDIS_SELECTED != 0:
		fill = walk.RGB(11, 69, 53)
	case draw.UItemState&win.CDIS_HOT != 0:
		fill = walk.RGB(22, 114, 87)
	}

	dc, bounds := draw.Hdc, draw.Rc
	saved := win.SaveDC(dc)
	if saved == 0 {
		return false
	}
	background := win.CreateBrushIndirect(&win.LOGBRUSH{LbColor: win.COLORREF(dropAreaBackground)})
	surface := win.CreateBrushIndirect(&win.LOGBRUSH{LbColor: win.COLORREF(fill)})
	dpi := int32(win.GetDpiForWindow(button))
	if dpi == 0 {
		dpi = 96
	}
	scale := func(px int32) int32 { return (px*dpi + 48) / 96 }
	iconPen := win.ExtCreatePen(win.PS_GEOMETRIC|win.PS_SOLID|win.PS_ENDCAP_ROUND,
		uint32(scale(1)), &win.LOGBRUSH{LbColor: win.COLORREF(text)}, 0, nil)
	defer func() {
		win.RestoreDC(dc, saved)
		win.DeleteObject(win.HGDIOBJ(background))
		win.DeleteObject(win.HGDIOBJ(surface))
		win.DeleteObject(win.HGDIOBJ(iconPen))
	}()
	if background == 0 || surface == 0 || iconPen == 0 {
		return false
	}
	win.SelectObject(dc, win.GetStockObject(win.NULL_PEN))
	win.SelectObject(dc, win.HGDIOBJ(background))
	win.Rectangle_(dc, bounds.Left, bounds.Top, bounds.Right, bounds.Bottom)
	win.SelectObject(dc, win.HGDIOBJ(surface))
	win.RoundRect(dc, bounds.Left, bounds.Top, bounds.Right, bounds.Bottom, scale(14), scale(14))

	if font := win.HGDIOBJ(win.SendMessage(button, win.WM_GETFONT, 0, 0)); font != 0 {
		win.SelectObject(dc, font)
	}
	win.SetBkMode(dc, win.TRANSPARENT)
	win.SetTextColor(dc, win.COLORREF(text))
	const textFlags = win.DT_SINGLELINE | win.DT_NOPREFIX
	var measure win.RECT
	win.DrawTextEx(dc, &label[0], length, &measure, textFlags|win.DT_CALCRECT, nil)
	left := bounds.Left + max(scale(8), (bounds.Right-bounds.Left-measure.Right-scale(22))/2)
	top := bounds.Top + (bounds.Bottom-bounds.Top-scale(12))/2
	folder := []win.POINT{
		{X: left, Y: top + scale(12)}, {X: left, Y: top},
		{X: left + scale(5), Y: top}, {X: left + scale(7), Y: top + scale(3)},
		{X: left + scale(14), Y: top + scale(3)}, {X: left + scale(14), Y: top + scale(12)},
		{X: left, Y: top + scale(12)},
	}
	win.SelectObject(dc, win.HGDIOBJ(iconPen))
	win.Polyline(dc, unsafe.Pointer(&folder[0]), int32(len(folder)))
	textBounds := win.RECT{Left: left + scale(22), Top: bounds.Top, Right: bounds.Right - scale(8), Bottom: bounds.Bottom}
	win.DrawTextEx(dc, &label[0], length, &textBounds, textFlags|win.DT_VCENTER|win.DT_END_ELLIPSIS, nil)
	if draw.UItemState&win.CDIS_FOCUS != 0 || win.GetFocus() == button {
		inset := scale(4)
		focus := win.RECT{Left: bounds.Left + inset, Top: bounds.Top + inset, Right: bounds.Right - inset, Bottom: bounds.Bottom - inset}
		win.DrawFocusRect(dc, &focus)
	}
	return true
}
