# SyncVoice

[Tiếng Việt](../README.md) · **English**

Dictate on your phone and send the text to the active input field on your computer. Pair an iPhone or Android phone by scanning a QR code and opening it in your browser.

![SyncVoice on Windows, macOS, and Linux, from QR pairing to inserting dictated text](demo.gif)

[Download a release](https://github.com/qthanhfc/sync-voice/releases/latest) · [Build from source](#build-from-source)

## Desktop requirements

| Platform | What you need |
| --- | --- |
| Windows 10 or 11 x64 | Run `SyncVoice.exe`. The system tray gives you access to pairing and connected phones. |
| macOS 13 or later, Apple Silicon or Intel | Run `syncvoice` in Terminal and grant Accessibility permission. |
| Linux x64 or ARM64 with X11 | Run `syncvoice` in a desktop session with `xdotool` installed. |
| Linux x64 or ARM64 with Wayland | Install `wtype` and use a compositor that supports the `zwp_virtual_keyboard_v1` protocol, such as Sway. |

Keyboard input has been tested on Windows 11 and on Linux x64 with X11 and Sway. Running the releases on Windows 10 and macOS still needs on-device verification.

## Quick start

Download and extract the archive for your operating system and architecture. On Windows, open `SyncVoice.exe`. On macOS and Linux, open Terminal in the extracted folder and run the following commands.

```sh
chmod +x ./syncvoice
./syncvoice
```

On macOS and Linux, SyncVoice opens a control panel in your desktop browser. If the page does not open automatically, copy the full `127.0.0.1` address printed in Terminal, including the part after `#`. On Linux, `xdg-open` from `xdg-utils` opens the default browser.

The app displays its controls in Vietnamese. The English meanings appear in parentheses in the steps below.

1. Connect your computer and phone to the same trusted private network. The computer can use Ethernet on that network. If Windows Firewall prompts you, allow SyncVoice on **private networks**.
2. On macOS, if the control panel shows **Cho phép nhập liệu** (Allow typing), click it and open **System Settings → Privacy & Security → Accessibility**. Grant access to SyncVoice or the Terminal app shown by macOS. Relaunch SyncVoice if prompted. [Apple's Accessibility guide](https://support.apple.com/guide/mac-help/allow-accessibility-apps-to-access-your-mac-mh43185/mac)
3. Scan the QR code with your phone camera. The phone page displays your computer's name. On Windows, the pairing window moves to the system tray.
4. On your computer, click where you want the text to appear. On your phone, tap **Nội dung** (Text), use your keyboard's microphone to dictate, and edit the transcript if needed.
5. Tap **Gửi** (Send). For a quick test, place the cursor between two words in a text editor and send “Hello from SyncVoice.”

Use the Gboard microphone on Android. On iPhone, turn on **Enable Dictation** in **Settings → General → Keyboard**. Choose your dictation language on the phone keyboard. Speech recognition and internet requirements depend on your keyboard, device, and language. [Gboard voice typing](https://support.google.com/gboard/answer/2781851?co=GENIE.Platform%3DAndroid) · [iPhone Dictation](https://support.apple.com/guide/iphone/dictate-text-iph2c0651d2/ios)

### Pair another phone or quit

- On Windows, right-click the SyncVoice icon in the system tray and choose **Ghép đôi** (Pair). On macOS and Linux, click **Tạo mã QR** (Create QR code) in the control panel. Scan the new code with the next phone. Each code can be used once and expires after two minutes.
- To disconnect a single phone, choose it under **Ngắt kết nối** (Disconnect) on Windows or beside its name in the control panel. The other phones can keep sending. If several phones send at once, SyncVoice inserts each item in turn at the active text cursor.
- To quit, choose **Thoát** (Quit) from the tray menu or control panel. On macOS and Linux, you can also press `Ctrl+C` in the Terminal running SyncVoice.

## Troubleshooting

- **The phone cannot open the page.** Confirm that both devices are on the same private network and that the correct computer network is selected on the pairing screen. Guest Wi-Fi can prevent devices from reaching each other.
- **The QR code is no longer valid.** Click **Tạo mã mới** (Create new code) on Windows or **Tạo mã QR** (Create QR code) on macOS or Linux, then scan again.
- **The text does not appear.** Click the destination field again and release any held keys. On Windows, try a regular application window running without administrator privileges. On macOS or Linux, check the typing status in the control panel. If your Wayland compositor lacks the virtual keyboard protocol, use an X11 session with `xdotool` where your distribution provides one. [xdotool](https://github.com/jordansissel/xdotool) · [wtype](https://github.com/atx/wtype)
- **The phone is still waiting for confirmation.** Check the destination field, then tap **Gửi lại** (Retry) to retry the same request. If the computer already accepted it, SyncVoice returns the previous result. If the status indicates that only part of the text may have arrived, check the field before sending another item.

## Build from source

Install Git and Go 1.26 or later. For Windows, install the Windows x64 Go toolchain and PowerShell 7.4 or later as well. Go downloads dependencies on the first build. [Install Git](https://git-scm.com/install/) · [Install Go](https://go.dev/doc/install) · [Install PowerShell](https://learn.microsoft.com/en-us/powershell/scripting/install/installing-powershell-on-windows)

Open Terminal in the folder where you want to save the project and run the following commands. [GitHub's cloning guide](https://docs.github.com/en/repositories/creating-and-managing-repositories/cloning-a-repository)

```sh
git clone https://github.com/qthanhfc/sync-voice.git SyncVoice
cd SyncVoice
```

### Windows

Run the build script from the repository root.

```powershell
pwsh -File .\scripts\build.ps1
```

The script generates the Windows resources and prints the path to `SyncVoice.exe`. For v0.3.0, the executable is at `dist\v0.3.0\SyncVoice.exe`. Open it to show the QR code. You can also run `go test ./...` from the repository root.

### macOS and Linux

On Linux, open Terminal in the desktop session that will receive text and install the helper listed under [Desktop requirements](#desktop-requirements). From the repository root, build and run SyncVoice.

```sh
CGO_ENABLED=0 go build -trimpath -o syncvoice ./cmd/syncvoice
./syncvoice
```

Follow the [quick start](#quick-start) to grant permission on macOS and pair your phone. Run `CGO_ENABLED=0 go test ./...` to test the source.

### Package a release

The PowerShell build script writes the ZIP archive and SHA-256 checksum to `dist`. From Windows, pass `-Target macos-arm64`, `-Target macos-x64`, `-Target linux-x64`, or `-Target linux-arm64` to build another target. GitHub Actions tests all three desktop operating systems and packages releases from version tags such as `v0.3.0`.

## Privacy and input behavior

SyncVoice sends text and pairing information over HTTP on your local network. Anyone who can inspect or modify that traffic can read or alter it. Use a private network you trust.

Speech recognition is handled by your phone keyboard. The draft stays in the open phone page, and SyncVoice processes submitted text in memory. Each submission inserts a single line of Unicode text, replacing line breaks with spaces and leaving the clipboard alone. Use the destination app's own controls to send your message or email.

## License

SyncVoice is licensed under the [MIT License](../LICENSE).
