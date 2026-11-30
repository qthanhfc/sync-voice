# SyncVoice

**Tiếng Việt** · [English](docs/README.en.md)

Đọc trên điện thoại, chạm **Gửi** và chèn chữ vào nơi con trỏ nhập liệu đang nhấp nháy trên máy tính.

![Minh họa SyncVoice trên Windows, macOS và Linux, từ quét mã QR đến chèn chữ vào ô đang nhập](docs/demo.gif)

[Tải bản dựng sẵn](https://github.com/qthanhfc/sync-voice/releases/latest) · [Clone repo và chạy từ mã nguồn](#chạy-từ-mã-nguồn)

## Nền tảng máy tính

| Nền tảng | Yêu cầu nhập liệu |
| --- | --- |
| Windows 10/11 x64 | Mở `SyncVoice.exe`. Ứng dụng ghép đôi và quản lý điện thoại ở khay hệ thống. |
| macOS 13 trở lên, Apple Silicon hoặc Intel | Chạy `syncvoice` trong Terminal và cấp quyền Trợ năng. |
| Linux x64 hoặc ARM64, phiên X11 | Chạy `syncvoice` trong Terminal của phiên desktop có `xdotool`. |
| Linux x64 hoặc ARM64, phiên Wayland | Dùng `wtype` trên compositor cung cấp giao thức bàn phím ảo `zwp_virtual_keyboard_v1`. Với GNOME hoặc KDE Wayland thiếu giao thức này, chọn phiên X11 nếu bản phân phối có cung cấp. |

Trên macOS và Linux, giải nén đúng gói kiến trúc rồi chạy từ thư mục vừa giải nén.

```sh
chmod +x ./syncvoice
./syncvoice
```

SyncVoice mở bảng điều khiển trong trình duyệt. Nếu tab chưa mở, dùng địa chỉ `127.0.0.1` mà SyncVoice in trong Terminal. Để thoát, bấm **Thoát** trong bảng điều khiển hoặc nhấn `Ctrl+C` trong Terminal.

Trên macOS, bấm **Cho phép nhập liệu** và bật quyền trong **Cài đặt hệ thống → Quyền riêng tư & Bảo mật → Trợ năng** cho SyncVoice hoặc ứng dụng Terminal mà macOS hiển thị. Mở lại SyncVoice nếu macOS yêu cầu. [Quyền Trợ năng trên macOS](https://support.apple.com/guide/mac-help/allow-accessibility-apps-to-access-your-mac-mh43185/mac)

Trên Linux, cài `xdotool` hoặc `wtype` theo loại phiên rồi mở lại SyncVoice. Bảng điều khiển hiển thị trạng thái sẵn sàng của cơ chế nhập chữ. [xdotool](https://github.com/jordansissel/xdotool) · [wtype](https://github.com/atx/wtype)

## Cách dùng

1. Mở SyncVoice trên máy tính. Kết nối máy tính và điện thoại vào cùng mạng Wi-Fi riêng. Máy tính cũng có thể dùng Ethernet trên cùng mạng.
2. Dùng camera điện thoại quét mã QR. Trang trên điện thoại sẽ hiện tên máy tính. Trên Windows, cửa sổ ghép đôi tự thu về khay hệ thống.
3. Trên máy tính, bấm vào ô và đặt con trỏ tại chỗ cần chèn. Trên điện thoại, chạm ô **Nội dung**, dùng micro của bàn phím để đọc rồi sửa nếu cần.
4. Chạm **Gửi**. Tiếp tục đọc câu sau trên điện thoại trong khi ô trên máy tính vẫn giữ tiêu điểm.

Trên Android, dùng micro của Gboard. Trên iPhone, bật **Đọc chính tả** trong **Cài đặt → Cài đặt chung → Bàn phím**. Chọn bàn phím tiếng Việt trước khi đọc. Khả năng nhận dạng và yêu cầu kết nối Internet phụ thuộc vào bàn phím, thiết bị và ngôn ngữ. [Gboard](https://support.google.com/gboard/answer/2781851?co=GENIE.Platform%3DAndroid&hl=vi) · [iPhone](https://support.apple.com/guide/iphone/dictate-text-iph2c0651d2/ios)

### Dùng nhiều điện thoại

- Trên Windows, nhấp phải vào biểu tượng SyncVoice ở khay hệ thống rồi chọn **Ghép đôi**. Trên macOS và Linux, bấm **Tạo mã QR** trong bảng điều khiển. Dùng điện thoại tiếp theo quét mã mới.
- Mỗi điện thoại có tên riêng trong trang gửi và bảng điều khiển hoặc menu **Ngắt kết nối**, chẳng hạn **iPhone (1)** hoặc **Android (2)**. Tên dựa trên thông tin trình duyệt và thứ tự ghép đôi. Chọn đúng máy để ngắt kết nối riêng.
- Khi nhiều điện thoại chạm **Gửi**, máy tính xử lý lần lượt từng đoạn tại vị trí con trỏ nhập liệu đang hoạt động.

Khi nâng cấp trên Windows, chọn **Thoát** ở khay hệ thống, mở tệp EXE mới rồi ghép đôi lại từng điện thoại.

### Khi kết nối hoặc gửi lỗi

- **Điện thoại chưa mở được trang.** Kiểm tra hai thiết bị cùng mạng riêng, chọn đúng Wi-Fi hoặc Ethernet trong cửa sổ QR và bấm **Tạo mã mới**. Nếu Windows Firewall hỏi, cho phép SyncVoice trên **mạng riêng**. Một số mạng khách chặn các thiết bị kết nối trực tiếp với nhau.
- **Mã đã dùng hoặc hết hạn.** Mỗi mã QR dùng một lần và có hiệu lực hai phút. Bấm **Tạo mã mới** rồi quét lại.
- **Chữ chưa xuất hiện.** Bấm lại vào ô soạn và thả các phím đang giữ trước khi gửi. Trên macOS và Linux, kiểm tra trạng thái nhập liệu trong bảng điều khiển. Trên Windows, thử một ô trong ứng dụng chạy với quyền thông thường.
- **Chưa có xác nhận.** Trang giữ câu đang soạn. Hãy xem ô trên máy tính rồi chạm **Gửi lại** để kiểm tra cùng lần gửi. Nếu bộ nhập liệu đã nhận lần đó, SyncVoice trả lại xác nhận cũ. Khi kết quả báo có thể chèn một phần, kiểm tra và sửa phần còn thiếu trước khi gửi đoạn mới.

## Dữ liệu và phạm vi

Trên điện thoại, mở trang ghép đôi trong trình duyệt Android hoặc iPhone. Mỗi lần gửi chèn một dòng văn bản Unicode vào ô đang nhận bàn phím. SyncVoice chuyển các dấu xuống dòng thành khoảng trắng và giữ nguyên clipboard. Thao tác gửi tin nhắn hay email vẫn nằm ở ứng dụng đang soạn.

SyncVoice truyền văn bản và thông tin ghép đôi qua HTTP trên mạng nội bộ. Người có quyền quan sát hoặc sửa lưu lượng có thể đọc hoặc thay đổi dữ liệu trên đường truyền. Hãy dùng Wi-Fi riêng đáng tin cậy. Phần đọc giọng nói do bàn phím điện thoại xử lý. SyncVoice giữ bản nháp trong trang đang mở và xử lý câu gửi trong bộ nhớ.

## Chạy từ mã nguồn

### Chuẩn bị và clone repo

Cài Git và Go 1.26 trở lên. Trên Windows 10/11 x64, cài thêm PowerShell 7.4 trở lên và chọn bộ cài Go dành cho Windows x64. [Cài Git](https://git-scm.com/install/) · [Cài Go](https://go.dev/doc/install) · [Cài PowerShell 7](https://learn.microsoft.com/en-us/powershell/scripting/install/installing-powershell-on-windows)

Mở Terminal trong thư mục bạn muốn lưu dự án rồi chạy các lệnh sau. [Hướng dẫn clone của GitHub](https://docs.github.com/en/repositories/creating-and-managing-repositories/cloning-a-repository)

```shell
git --version
go version
git clone https://github.com/qthanhfc/sync-voice.git SyncVoice
cd SyncVoice
```

Go tải các thư viện cần thiết trong lần build đầu. Nếu vừa cài Git hoặc Go mà Terminal chưa tìm thấy lệnh, mở lại Terminal.

### Windows 10/11 x64

Từ thư mục vừa clone, chạy lệnh sau.

```powershell
pwsh -File .\scripts\build.ps1
```

Script tạo tài nguyên Windows và in đường dẫn đến `SyncVoice.exe`. Mở tệp đó để hiện mã QR. Với v0.3.0, có thể mở bằng lệnh `.\dist\v0.3.0\SyncVoice.exe`. Nếu Windows Firewall hỏi, cho phép SyncVoice trên **mạng riêng**.

### macOS và Linux

Trên Linux, mở Terminal ngay trong phiên desktop sẽ dùng để nhập chữ. Cài `xdotool` cho X11 hoặc `wtype` cho Wayland có hỗ trợ bàn phím ảo. Gói `xdg-utils` cung cấp `xdg-open` để tự mở trình duyệt. Xem [yêu cầu theo nền tảng](#nền-tảng-máy-tính) để chọn đúng cơ chế nhập liệu.

Từ thư mục repo trên macOS hoặc Linux, build rồi chạy.

```sh
CGO_ENABLED=0 go build -trimpath -o syncvoice ./cmd/syncvoice
./syncvoice
```

Bảng điều khiển mở trong trình duyệt trên máy tính. Nếu tab chưa mở, mở địa chỉ `127.0.0.1` mà Terminal in ra, gồm cả phần sau dấu `#`. Trên macOS, bấm **Cho phép nhập liệu** và cấp quyền **Trợ năng** theo [hướng dẫn ở trên](#nền-tảng-máy-tính).

### Thử từ điện thoại

Đặt điện thoại và máy tính trên cùng mạng riêng, quét mã QR rồi làm theo [cách dùng](#cách-dùng). Để thử vị trí con trỏ, đặt con trỏ giữa hai từ trong trình soạn thảo và gửi câu “Xin chào từ SyncVoice” bằng nút **Gửi** trên điện thoại.

### Kiểm thử và đóng gói

Nếu muốn kiểm thử mã nguồn, chạy `go test ./...` trên Windows hoặc `CGO_ENABLED=0 go test ./...` trên macOS và Linux.

Script PowerShell đóng gói ZIP và SHA-256 trong `dist`. Truyền `-Target macos-arm64`, `macos-x64`, `linux-x64` hoặc `linux-arm64` để build gói khác từ Windows. GitHub Actions kiểm thử trên ba hệ điều hành và đóng gói các kiến trúc khi đẩy thẻ phiên bản như `v0.3.0`.

Mã nguồn dùng giấy phép [MIT](LICENSE).
