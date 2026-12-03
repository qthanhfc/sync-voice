# SyncVoice

**Tiếng Việt** · [English](docs/README.en.md)

Đọc trên điện thoại hoặc gửi đoạn chữ đã chọn trong ứng dụng khác. SyncVoice chèn chữ vào nơi con trỏ nhập liệu đang nhấp nháy trên máy tính.

![Minh họa SyncVoice trên Windows, macOS và Linux, từ quét mã QR đến chèn chữ vào ô đang nhập](docs/demo.gif)

[Tải bản dựng sẵn](https://github.com/qthanhfc/sync-voice/releases/latest) · [Clone repo và chạy từ mã nguồn](#chạy-từ-mã-nguồn)

Bản mới: [v0.8.1](https://github.com/qthanhfc/sync-voice/releases/tag/v0.8.1). Xem [ghi chú phát hành](docs/releases/v0.8.1.md), gồm giới hạn đã kiểm thử của sửa/hoàn tác tự động trong Codex.

## Nền tảng máy tính

| Nền tảng | Yêu cầu nhập liệu |
| --- | --- |
| Windows 10/11 x64 | Mở `SyncVoice.exe`. Ứng dụng ghép đôi và quản lý điện thoại ở khay hệ thống. |
| macOS 13 trở lên, Apple Silicon hoặc Intel | Mở `SyncVoice.app` từ Finder và cấp quyền Trợ năng. |
| Linux x64 hoặc ARM64, phiên X11 | Chạy `syncvoice` trong Terminal của phiên desktop có `xdotool`. |
| Linux x64 hoặc ARM64, phiên Wayland | Dùng `wtype` trên compositor cung cấp giao thức bàn phím ảo `zwp_virtual_keyboard_v1`. Với GNOME hoặc KDE Wayland thiếu giao thức này, chọn phiên X11 nếu bản phân phối có cung cấp. |

Trên macOS, giải nén đúng gói Apple Silicon hoặc Intel rồi nhấp đúp `SyncVoice.app` trong Finder để mở bảng điều khiển. Bấm biểu tượng SyncVoice ở Dock hoặc mở lại ứng dụng từ Finder để mở bảng điều khiển lần nữa.

Trên Linux, chạy hai lệnh sau từ thư mục vừa giải nén.

```sh
chmod +x ./syncvoice
./syncvoice
```

SyncVoice mở bảng điều khiển trong trình duyệt trên macOS và Linux. Khi chạy từ Terminal, bạn có thể mở địa chỉ `127.0.0.1` mà SyncVoice in ra nếu tab chưa mở. Bấm **Thoát** trong bảng điều khiển để kết thúc phiên.

Trên macOS, bấm **Cho phép nhập liệu** và bật quyền trong **Cài đặt hệ thống → Quyền riêng tư & Bảo mật → Trợ năng** cho SyncVoice. Nếu chạy trực tiếp từ Terminal, cấp quyền cho mục mà macOS hiển thị. Mở lại SyncVoice nếu macOS yêu cầu. [Quyền Trợ năng trên macOS](https://support.apple.com/guide/mac-help/allow-accessibility-apps-to-access-your-mac-mh43185/mac)

Trên Linux, cài `xdotool` hoặc `wtype` theo loại phiên rồi mở lại SyncVoice. Bảng điều khiển hiển thị trạng thái sẵn sàng của cơ chế nhập chữ. [xdotool](https://github.com/jordansissel/xdotool) · [wtype](https://github.com/atx/wtype)

## Cách dùng

Chọn **English** trong cửa sổ ghép đôi hoặc trang gửi để đổi sang tiếng Anh. Bấm **Tiếng Việt** để đổi lại.

1. Mở SyncVoice trên máy tính. Kết nối máy tính và điện thoại vào cùng mạng Wi-Fi riêng. Máy tính cũng có thể dùng Ethernet trên cùng mạng.
2. Dùng camera điện thoại quét mã QR. Trang trên điện thoại sẽ hiện tên máy tính. Trên Windows, cửa sổ ghép đôi tự thu về khay hệ thống.
3. Trên máy tính, bấm vào ô và đặt con trỏ tại chỗ cần chèn. Trên điện thoại, chạm ô **Nội dung**, dùng micro của bàn phím để đọc rồi sửa nếu cần.
4. Chạm **Gửi**. Tiếp tục đọc câu sau trên điện thoại trong khi ô trên máy tính vẫn giữ tiêu điểm.

Trên Android, dùng micro của Gboard. Trên iPhone, bật **Đọc chính tả** trong **Cài đặt → Cài đặt chung → Bàn phím**. Chọn bàn phím tiếng Việt trước khi đọc. Khả năng nhận dạng và yêu cầu kết nối Internet phụ thuộc vào bàn phím, thiết bị và ngôn ngữ. [Gboard](https://support.google.com/gboard/answer/2781851?co=GENIE.Platform%3DAndroid&hl=vi) · [iPhone](https://support.apple.com/guide/iphone/dictate-text-iph2c0651d2/ios)

### Hiệu chỉnh thuật ngữ Việt–Anh

Ở ô **Nội dung** trên trang điện thoại, SyncVoice gợi ý cách viết các từ kỹ thuật như `type script → TypeScript`, `node js → Node.js`, `api → API`. Xem bản gợi ý rồi bấm **Áp dụng gợi ý** để cập nhật bản nháp. Bấm **Hoàn tác chỉnh sửa** để trở lại nội dung trước đó; thao tác gõ tiếp sẽ kết thúc lượt hoàn tác này. Bấm **Gửi** khi đã kiểm tra xong.

Mở **Từ điển Việt–Anh** để thêm cách bàn phím thường nhận sai theo dạng `chữ nhận được => chữ mong muốn`, mỗi dòng một cặp, rồi bấm **Lưu từ điển**. Để trống và lưu để tắt gợi ý. Từ điển được lưu trong trình duyệt cho địa chỉ SyncVoice hiện tại; khi địa chỉ hoặc cổng kết nối đổi, từ điển tùy chỉnh ở địa chỉ cũ không tự chuyển sang.

Phần này hiệu chỉnh văn bản sau nhận dạng bằng từ điển; nhận dạng âm thanh vẫn do bàn phím điện thoại xử lý. Gợi ý bỏ qua code trong dấu nháy, URL, đường dẫn và identifier dạng `apiClient` hoặc `my_api`. Nội dung đang chờ xác nhận gửi được giữ nguyên khi thử lại.

### Làm sạch lời nói

Tùy chọn **Làm sạch lời nói** dưới ô Nội dung mặc định được bật cho bản gợi ý. SyncVoice dùng từ điển trước, rồi làm sạch tiếng đệm như “ừm”, “ờ”, “um”, chỉnh khoảng trắng quanh dấu câu và thêm dấu chấm cuối đoạn văn bản thông thường. Xem bản gợi ý và bấm **Áp dụng gợi ý** để sửa bản nháp; **Hoàn tác chỉnh sửa** khôi phục nguyên văn. Việc bấm **Gửi** chỉ gửi bản nháp bạn đang thấy.

Các mẫu tự sửa rõ ràng và cùng đơn vị được rút gọn, ví dụ `ba lần, à hai lần thôi → hai lần.` hoặc `3 giây, ý là 2 giây → 2 giây.` Cách viết số, phần trăm, dấu âm, phủ định và điều kiện được giữ lại; chỉ lượng cũ trong mẫu tự sửa được thay bằng lượng mới. Câu hỏi mơ hồ, khoảng số, đơn vị khác nhau và phủ định kiểu “không phải ba lần, à hai lần” được giữ để bạn kiểm tra. Code, URL và đường dẫn tiếp tục được bảo vệ.

Bỏ chọn **Làm sạch lời nói** để chỉ dùng gợi ý từ điển. Lựa chọn được nhớ trong trình duyệt cho địa chỉ SyncVoice hiện tại. Tác vụ đang gửi hoặc chưa có xác nhận vẫn dùng bản đã chốt khi thử lại, kể cả khi đổi tùy chọn.

### Sửa nhanh đoạn vừa nói

Trong **Sửa nhanh đoạn vừa nói** trên điện thoại, đọc hoặc gõ `đổi hai giây thành năm giây` (hoặc `thay X bằng Y`) vào ô **Lệnh sửa**, bấm **Xem bản sửa**, kiểm tra rồi **Áp dụng vào bản nháp**. Lệnh dùng bản nháp hiện tại; khi ô Nội dung trống, dùng đoạn gần nhất. `hai giây` cũng có thể khớp `2 giây`. Nếu cụm từ xuất hiện nhiều lần, chọn đúng vị trí trước khi áp dụng. Cụm từ chứa “thành” hoặc “bằng” có thể đặt trong dấu nháy, ví dụ `đổi "chuyển thành số" thành "giữ dạng chữ"`.

Bạn có thể sửa trực tiếp bằng bàn phím trong ô **Nội dung** và dùng **Hoàn tác chỉnh sửa** để trở lại bản nháp trước khi áp dụng lệnh, gợi ý hoặc khôi phục. **Đoạn gần nhất** giữ lần gửi thành công gần nhất trong tab này, kể cả sau khi xóa ô Nội dung, hoàn tác hoặc tải lại trang. Bấm **Khôi phục vào ô Nội dung** để dùng lại. Bản lưu của tab mất khi đóng phiên tab; sau khi khởi động lại SyncVoice hoặc ghép đôi lại, các thao tác trên ô đích cần được xác minh lại.

Trên Windows x64, nếu ô nhập cung cấp đủ thông tin qua [UI Automation TextPattern](https://learn.microsoft.com/en-us/dotnet/framework/ui-automation/find-and-highlight-text-using-ui-automation), SyncVoice bật **Hoàn tác đoạn trên máy tính**. Thao tác chỉ nhắm đoạn đã chèn trong đúng ô và chỉ chạy khi toàn bộ nội dung ô vẫn khớp bản đã xác minh. Nếu lần chèn trước thay một đoạn đang bôi đen, hoàn tác khôi phục đoạn đó. Sau khi khôi phục bản vào Nội dung rồi sửa bằng bàn phím hoặc lệnh nói, bấm **Cập nhật đoạn trên máy tính** để thay đoạn đã chèn. Với chế độ dịch, đây là bản thực tế đã chèn; cập nhật không dịch lại.

Đặt con trỏ vào ô Codex hoặc chat AI ban đầu trước khi cập nhật hay hoàn tác. Nếu ô đích không hỗ trợ hoặc nội dung đã đổi, nút bị vô hiệu hóa hoặc thao tác dừng; bạn có thể khôi phục bản nháp, bôi đen đoạn cũ trên máy tính rồi **Gửi**. macOS và Linux hiện hỗ trợ sửa/khôi phục bản nháp; chưa hỗ trợ cập nhật/hoàn tác tự động trên ô đích. Khi mất kết nối trong lúc cập nhật hoặc hoàn tác, dùng **Kiểm tra / thử lại thao tác** để lấy lại kết quả của cùng một thao tác.

**Giới hạn đã gặp khi kiểm thử thật:** ô nhập Codex trên máy Windows đang kiểm thử nhận được chữ, nhưng vùng chọn UI Automation trả lỗi khi đọc/so sánh các điểm đầu cuối. SyncVoice từ chối sửa/hoàn tác tự động trong trường hợp này. Chưa xác nhận tính năng tự động hoạt động với ô Codex đó; hãy dùng sửa/khôi phục bản nháp và bôi đen đoạn cần thay trước khi Gửi.

### Mở từ Windows Search

Giải nén và chạy `SyncVoice.exe` từ thư mục bạn muốn giữ ứng dụng. Nhấp phải biểu tượng SyncVoice ở khay hệ thống, rồi chọn **Thêm vào menu Start**. Sau đó nhấn phím **Windows**, gõ **SyncVoice** và nhấn **Enter**. Nếu SyncVoice đang chạy, thao tác này mở lại cửa sổ ghép đôi và giữ các phiên điện thoại hiện tại.

Nếu chuyển tệp EXE sang thư mục khác hoặc dùng bản mới từ thư mục khác, chạy tệp ở vị trí mới rồi chọn lại **Thêm vào menu Start** để cập nhật lối tắt. Để gỡ lối tắt khỏi tài khoản hiện tại, nhấn **Windows + R**, nhập `shell:Programs` và xóa `SyncVoice.lnk`.

### Khởi động cùng Windows

Nhấp phải biểu tượng SyncVoice ở khay hệ thống và bật **Khởi động cùng Windows**. SyncVoice sẽ nằm trong khay hệ thống khi bạn đăng nhập. Mở từ khay hoặc tìm **SyncVoice** để hiện cửa sổ ghép đôi. Bỏ chọn mục này để tắt. Nếu chuyển tệp EXE, chạy tệp ở vị trí mới rồi tắt và bật lại tùy chọn. [Ứng dụng khởi động trong Windows](https://support.microsoft.com/en-gb/windows/experience/startup-boot/configure-startup-applications-in-windows)

Đóng cửa sổ ghép đôi sẽ thu ứng dụng về khay. Chọn **Thoát** ở khay khi cần dừng SyncVoice.

### Gửi đoạn chữ đã chọn từ ứng dụng khác

Dùng SyncVoice desktop `v0.7.0-dev` hoặc mới hơn. Quét QR như thường lệ rồi mở **Thiết lập gửi từ ứng dụng khác → Hiện thông tin kết nối** trên trang điện thoại. Trang hiển thị thông tin theo thiết bị; trên iPhone có hướng dẫn tạo Phím tắt ngay bên dưới. Thông tin này dùng cho phiên ghép đôi hiện tại. Giữ riêng giá trị `Authorization` và liên kết Android.

#### Android

1. Cài `SyncVoice-Android-debug.apk` trên Android 6.0 trở lên. Xem [cách tự build APK](#build-apk-android).
2. Sao chép **Android · Liên kết kết nối** từ trang đã ghép đôi. Mở ứng dụng SyncVoice trên Android, dán liên kết rồi chạm **Lưu kết nối**.
3. Đặt con trỏ vào ô đích trên máy tính. Trong ứng dụng trên Android, bôi đen đoạn chữ, chọn **Gửi tới SyncVoice**, kiểm tra máy tính đích rồi chạm **Gửi**. Một số ứng dụng đặt mục này trong dấu **⋮** hoặc cung cấp qua **Chia sẻ → Gửi tới SyncVoice**. [Menu xử lý văn bản của Android](https://developer.android.com/reference/android/content/Intent#ACTION_PROCESS_TEXT)

Nếu gửi lỗi, hộp thoại giữ đoạn vừa chọn. Mở ứng dụng SyncVoice và chọn **Mở đoạn chữ đang chờ** để quay lại sau khi đóng hộp thoại.

#### iPhone

Tạo phím tắt **Gửi tới SyncVoice** một lần. Từ lần sau, chọn **Chia sẻ** trong chính menu bôi đen của ứng dụng đang dùng rồi chạm **Gửi tới SyncVoice**. Trên máy tính, đặt con trỏ vào ô đích trước khi gửi. [Dùng Phím tắt trong bảng Chia sẻ](https://support.apple.com/guide/shortcuts/run-a-shortcut-from-another-app-apd163eb9f95/ios)

1. Trong **Phím tắt → +**, tạo phím tắt, bật **Hiển thị trong bảng chia sẻ** (*Show in Share Sheet*) và chỉ giữ loại đầu vào **Văn bản** (*Text*).
2. Thêm hai tác vụ **Văn bản** (*Text*). Dán **iPhone · URL cho Phím tắt** vào tác vụ đầu và toàn bộ **iPhone · Authorization**, gồm `Bearer`, vào tác vụ thứ hai. Dùng đầu ra của hai tác vụ làm biến URL và biến Authorization cho các bước sau.
3. Thêm **Lấy nội dung của URL** (*Get Contents of URL*). Chọn biến URL ở bước 2. Trong **Hiển thị thêm**, chọn phương thức `POST` và thêm header `Authorization` với biến Authorization ở bước 2. Chọn nội dung yêu cầu dạng `JSON`, thêm trường văn bản `text` và chọn **Đầu vào Phím tắt** (*Shortcut Input*) làm giá trị. [Gọi API bằng Phím tắt](https://support.apple.com/guide/shortcuts/apd58d46713f/ios)
4. Thêm **Lấy giá trị từ từ điển** (*Get Dictionary Value*) để đọc khóa `message` từ kết quả ở bước 3. Đưa giá trị đó vào **Hiển thị thông báo** (*Show Notification*). Để dùng tiếng Anh, đọc khóa `messageEn`.
5. Thêm một tác vụ **Lấy giá trị từ từ điển** khác để đọc khóa `receipt` từ chính kết quả ở bước 3. Thêm **Nếu** (*If*) và chọn điều kiện `receipt` **có giá trị**. Trong nhánh **Nếu**, thêm một tác vụ **Lấy nội dung của URL** với cùng URL, `POST` và header `Authorization`. Đặt phần `JSON` thành một trường văn bản `confirm`, lấy giá trị từ `receipt`. Tác vụ này báo cho SyncVoice rằng điện thoại đã nhận kết quả của lần gửi.

Ở lần chạy đầu, nếu iOS hỏi quyền để phím tắt kết nối tới địa chỉ máy tính, hãy xác nhận địa chỉ đúng với phiên ghép đôi. Nếu chưa có xác nhận, gửi lại **cùng đoạn chữ** trong cùng phiên. Nếu đã thấy **Đã gửi tới máy tính**, lần gửi đó đã hoàn tất. Sau khi ngắt ghép đôi hoặc khởi động lại desktop, quét QR mới và cập nhật hai tác vụ **Văn bản** trong phím tắt.

### Dịch trước khi chèn

Mục **Ngôn ngữ đầu ra** nằm trong cửa sổ ghép đôi Windows và phần **Nhập liệu trên máy tính** của bảng điều khiển macOS/Linux. Mặc định khi mở SyncVoice là **Giữ nguyên**. SyncVoice đọc các ngôn ngữ đích từ LibreTranslate đang chạy và tự cập nhật danh sách sau khi mô hình mới sẵn sàng.

Để bật dịch, chạy LibreTranslate với các mô hình Việt–Anh tại `127.0.0.1:5700` trên cùng máy. Docker ánh xạ cổng `5700` của máy tính tới cổng `5000` bên trong container. Nếu đã có container LibreTranslate dành cho SyncVoice trên cổng cũ, dừng container đó rồi dùng lại cùng volume với lệnh dưới đây. [Cài đặt LibreTranslate](https://docs.libretranslate.com/guides/installation/)

```sh
docker run --rm -p 127.0.0.1:5700:5000 -e LT_LOAD_ONLY=en,vi -v syncvoice-libretranslate-models:/home/libretranslate/.local libretranslate/libretranslate:v1.9.6
```

Để thêm **Tiếng Nhật**, dừng container LibreTranslate hiện dùng rồi chạy lại với `-e LT_LOAD_ONLY=en,vi,ja -e LT_UPDATE_MODELS=true`. Giữ cùng volume để dùng lại mô hình đã lưu. Khi LibreTranslate báo tiếng Nhật trong `/languages`, danh sách trong SyncVoice sẽ cập nhật sau vài giây. Ở những lần chạy sau, bạn có thể bỏ `LT_UPDATE_MODELS=true` và giữ `LT_LOAD_ONLY=en,vi,ja`. [Tùy chọn nạp mô hình](https://docs.libretranslate.com/guides/installation/#arguments)

- Nếu dịch lỗi, điện thoại giữ bản nháp. Kiểm tra LibreTranslate rồi chạm **Gửi lại** hoặc sửa câu đang soạn.
- Nếu tiêu điểm đã đổi hoặc hệ điều hành không cung cấp thông tin để xác nhận tiêu điểm, SyncVoice giữ bản dịch. Đặt con trỏ vào ô đích rồi chạm **Gửi lại**. Trên Wayland với `wtype`, bản dịch cần bước xác nhận này.
- Nếu chữ đã được chèn mà điện thoại mất phản hồi, **Gửi lại** trong cùng phiên ghép đôi sẽ nhận xác nhận của lần gửi đó.

### Dùng nhiều điện thoại

- Trên Windows, nhấp phải vào biểu tượng SyncVoice ở khay hệ thống rồi chọn **Ghép đôi**. Trên macOS và Linux, bấm **Tạo mã QR** trong bảng điều khiển. Dùng điện thoại tiếp theo quét mã mới.
- Trên Windows, mở menu **Đổi tên điện thoại** ở khay hệ thống rồi chọn máy. Trên macOS và Linux, bấm **Đổi tên** cạnh máy trong bảng điều khiển. Nhập tên và bấm **Lưu**. Tên mới hiển thị trên điện thoại và trong danh sách thiết bị của phiên ghép đôi hiện tại.
- Chọn **Ngắt kết nối** cho từng máy để kết thúc phiên của điện thoại đó.
- Khi nhiều điện thoại chạm **Gửi**, máy tính xử lý lần lượt từng đoạn tại vị trí con trỏ nhập liệu đang hoạt động.

Khi nâng cấp trên Windows, chọn **Thoát** ở khay hệ thống, mở tệp EXE mới rồi ghép đôi lại từng điện thoại.

### Khi kết nối hoặc gửi lỗi

- **macOS yêu cầu xác nhận lần đầu.** Với cảnh báo nhà phát triển chưa xác minh, kiểm tra nguồn tải và mã SHA-256 của ZIP, sau đó làm theo mục **Open Anyway** trong hướng dẫn của Apple. [Hướng dẫn mở ứng dụng trên macOS](https://support.apple.com/en-us/102445)
- **Điện thoại chưa mở được trang.** Kiểm tra hai thiết bị cùng mạng riêng, chọn đúng Wi-Fi hoặc Ethernet trong cửa sổ QR và bấm **Tạo mã mới**. Nếu Windows Firewall hỏi, cho phép SyncVoice trên **mạng riêng**. Một số mạng khách chặn các thiết bị kết nối trực tiếp với nhau.
- **Mã đã dùng hoặc hết hạn.** Mỗi mã QR dùng một lần và có hiệu lực hai phút. Bấm **Tạo mã mới** rồi quét lại.
- **Chữ chưa xuất hiện.** Bấm lại vào ô soạn và thả các phím đang giữ trước khi gửi. Trên macOS và Linux, kiểm tra trạng thái nhập liệu trong bảng điều khiển. Trên Windows, thử một ô trong ứng dụng chạy với quyền thông thường.
- **Chưa có xác nhận.** Bản nháp và lần gửi đang chờ được khôi phục khi tải lại cùng tab. Trong cùng phiên ghép đôi, hãy xem ô trên máy tính rồi chạm **Gửi lại**. Nếu máy tính đã chèn chữ, SyncVoice trả lại xác nhận của lần gửi đó. Khi kết quả báo có thể chèn một phần, kiểm tra và sửa phần còn thiếu trước khi gửi đoạn mới.

## Dữ liệu và phạm vi

Trên điện thoại, mở trang ghép đôi trong trình duyệt Android hoặc iPhone. Mỗi lần gửi chèn một dòng văn bản Unicode vào ô đang nhận bàn phím. SyncVoice chuyển các dấu xuống dòng thành khoảng trắng và giữ nguyên clipboard. Thao tác gửi tin nhắn hay email vẫn nằm ở ứng dụng đang soạn.

SyncVoice truyền văn bản và thông tin ghép đôi qua HTTP trên mạng nội bộ. Người có quyền quan sát hoặc sửa lưu lượng có thể đọc hoặc thay đổi dữ liệu trên đường truyền. Hãy dùng Wi-Fi riêng đáng tin cậy. Phần đọc giọng nói do bàn phím điện thoại xử lý. Trang điện thoại lưu bản nháp và lần gửi đang chờ trong tab trình duyệt. Ứng dụng Android lưu liên kết kết nối và đoạn đang chờ trong dữ liệu riêng của ứng dụng. Máy tính xử lý văn bản đã gửi trong bộ nhớ.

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

Script tạo tài nguyên Windows và in đường dẫn đến `SyncVoice.exe`. Mở tệp đó để hiện mã QR. Nếu Windows Firewall hỏi, cho phép SyncVoice trên **mạng riêng**.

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

### Build APK Android

Cài JDK 17, Android SDK Platform 36 và Android SDK Build-Tools 36.1.0. Từ thư mục repo, chạy lệnh sau bằng PowerShell 7.4 trở lên. [Android SDK Manager](https://developer.android.com/tools/sdkmanager)

```powershell
pwsh -File scripts/build-android.ps1
```

Nếu cần, truyền `-AndroidSdk` và `-Jdk` với đường dẫn thư mục SDK và JDK. Bản APK thử nghiệm nằm ở `dist/SyncVoice-Android-debug.apk`. Script lưu khóa ký thử nghiệm trong `.build/android/` để các bản tự build sau có thể cập nhật cùng ứng dụng.

### Kiểm thử và đóng gói

Nếu muốn kiểm thử mã nguồn, chạy `go test ./...` trên Windows hoặc `CGO_ENABLED=0 go test ./...` trên macOS và Linux. Dùng `node internal/receiver/web/phone.test.mjs` để kiểm thử trang điện thoại, `node internal/receiver/web/vocabulary.test.mjs` cho hiệu chỉnh thuật ngữ, `node internal/receiver/web/cleanup.test.mjs` cho làm sạch lời nói và `node internal/receiver/web/quickedit.test.mjs` cho lệnh sửa nhanh.

Script PowerShell đóng gói ZIP và SHA-256 trong `dist`. Các đích `-Target macos-arm64` và `-Target macos-x64` tạo `SyncVoice.app`. Dùng `-Target linux-x64` hoặc `-Target linux-arm64` để build gói Linux. GitHub Actions kiểm thử trên ba hệ điều hành và đóng gói các kiến trúc khi đẩy thẻ phiên bản.

Mã nguồn dùng giấy phép [MIT](LICENSE).
