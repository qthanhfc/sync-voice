# SyncVoice

Latest update: [v0.8.0](https://github.com/qthanhfc/sync-voice/releases/tag/v0.8.0). Read the [release notes](releases/v0.8.0.md), including the observed limitation of automatic updates/undo in Codex.

[Tiếng Việt](../README.md) · **English**

Dictate on your phone or send selected text from another app. SyncVoice inserts the text in the active input field on your computer. Pair an iPhone or Android phone by scanning a QR code.

![SyncVoice on Windows, macOS, and Linux, from QR pairing to inserting dictated text](demo.gif)

[Download a release](https://github.com/qthanhfc/sync-voice/releases/latest) · [Build from source](#build-from-source)

## Desktop requirements

| Platform | What you need |
| --- | --- |
| Windows 10 or 11 x64 | Run `SyncVoice.exe`. The system tray gives you access to pairing and connected phones. |
| macOS 13 or later, Apple Silicon or Intel | Open `SyncVoice.app` from Finder and grant Accessibility permission. |
| Linux x64 or ARM64 with X11 | Run `syncvoice` in a desktop session with `xdotool` installed. |
| Linux x64 or ARM64 with Wayland | Install `wtype` and use a compositor that supports the `zwp_virtual_keyboard_v1` protocol, such as Sway. |

Keyboard input has been tested on Windows 11 and on Linux x64 with X11 and Sway. Running the releases on Windows 10 and macOS still needs on-device verification.

## Quick start

Download and extract the archive for your operating system and architecture. On Windows, open `SyncVoice.exe`. On macOS, double-click `SyncVoice.app` in Finder. Click its Dock icon or open it again from Finder to reopen the control panel.

On Linux, open Terminal in the extracted folder and run the following commands.

```sh
chmod +x ./syncvoice
./syncvoice
```

On macOS and Linux, SyncVoice opens a control panel in your desktop browser. When launched from Terminal, you can use the full `127.0.0.1` address it prints, including the part after `#`. On Linux, `xdg-open` from `xdg-utils` opens the default browser.

Choose **English** in the pairing window or on the phone page to change that interface. Choose **Tiếng Việt** to switch back.

1. Connect your computer and phone to the same trusted private network. The computer can use Ethernet on that network. If Windows Firewall prompts you, allow SyncVoice on **private networks**.
2. On macOS, click **Allow typing** if shown and open **System Settings → Privacy & Security → Accessibility**. Grant access to SyncVoice. When launching from Terminal, grant access to the app macOS lists. Relaunch SyncVoice if prompted. [Apple's Accessibility guide](https://support.apple.com/guide/mac-help/allow-accessibility-apps-to-access-your-mac-mh43185/mac)
3. Scan the QR code with your phone camera. The phone page displays your computer's name. On Windows, the pairing window moves to the system tray.
4. On your computer, click where you want the text to appear. On your phone, tap **Text**, use your keyboard's microphone to dictate, and edit the transcript if needed.
5. Tap **Send**. For a quick test, place the cursor between two words in a text editor and send “Hello from SyncVoice.”

Use the Gboard microphone on Android. On iPhone, turn on **Enable Dictation** in **Settings → General → Keyboard**. Choose your dictation language on the phone keyboard. Speech recognition and internet requirements depend on your keyboard, device, and language. [Gboard voice typing](https://support.google.com/gboard/answer/2781851?co=GENIE.Platform%3DAndroid) · [iPhone Dictation](https://support.apple.com/guide/iphone/dictate-text-iph2c0651d2/ios)

### Vietnamese–English terminology corrections

In the phone page's **Text** field, SyncVoice suggests technical spellings such as `type script → TypeScript`, `node js → Node.js`, and `api → API`. Review the suggestion and choose **Apply suggestions** to update your draft. **Undo changes** restores the previous text; typing again ends that undo opportunity. Tap **Send** after reviewing the draft.

Open **Vietnamese–English vocabulary**, enter `recognized text => desired spelling` with one pair per line, and choose **Save dictionary** to add your own corrections. Save an empty dictionary to turn suggestions off. The dictionary is stored in this browser for the current SyncVoice address; custom entries do not automatically move when the connection address or port changes.

This feature corrects text after recognition using a dictionary; audio recognition remains with your phone's keyboard. Suggestions skip quoted code, URLs, paths, and identifiers such as `apiClient` or `my_api`. An unconfirmed send keeps its original payload when retried.

### Speech cleanup

**Clean up speech** below the Text field is enabled by default for suggestions. SyncVoice applies your dictionary first, then removes fillers such as “ừm”, “ờ” and “um”, tidies punctuation spacing and adds a final period to ordinary prose. Review and choose **Apply suggestions** to update the draft; **Undo changes** restores the exact original. **Send** sends only the draft you see.

Clear self-corrections with matching units are resolved, for example `three times, actually two times → two times.` and `ba lần, à hai lần thôi → hai lần.` Numeric spellings, percentages, signs, negation and conditions are retained; only the superseded quantity in an explicit repair is replaced. Ambiguous questions, ranges, different units and contrastive negation such as “not three times, actually two times” are left for review. Code, URLs and paths remain protected.

Turn **Clean up speech** off to use dictionary suggestions alone. The choice is remembered in this browser for the current SyncVoice address. In-flight or unconfirmed sends retain their frozen payload when retried, even if the setting changes.

### Quick edit your last text

Under **Quick edit your last text** on the phone, dictate or type `replace two seconds with five seconds`, choose **Preview edit**, review it, then **Apply to draft**. Vietnamese commands such as `đổi hai giây thành năm giây` and `thay X bằng Y` also work. Commands use the current draft, or the most recent text when the Text field is empty. A spoken quantity can match digits with the same unit. When several occurrences match, choose one first. Quote phrases containing separator words, for example `replace "continue with setup" with "stop setup"`.

You can edit the **Text** field with your keyboard. **Undo changes** restores the draft from before applying a command, suggestion or recovery. **Most recent text** keeps the latest successful send for this tab after clearing the field, undoing or reloading the page. Use **Restore to the Text field** to recover it. Tab storage ends with the tab session; restarting SyncVoice or pairing again requires the computer input to be verified again.

On Windows x64, **Undo insertion on computer** becomes available when the destination exposes the required [UI Automation TextPattern](https://learn.microsoft.com/en-us/dotnet/framework/ui-automation/find-and-highlight-text-using-ui-automation) information. SyncVoice verifies the same input, its full contents and the inserted range before selecting and changing that range. If the insertion replaced selected text, undo restores the original selection's contents. Restore the text, edit it with your keyboard or a spoken command, then use **Update insertion on computer** to replace that insertion. With translation enabled, recovery uses the text actually inserted; updates are not translated again.

Focus the original Codex or AI chat input before updating or undoing. Unsupported inputs or changed contents disable or refuse automatic edits; restore and edit the draft, select the old text on the computer, then **Send** instead. macOS and Linux currently support draft editing and recovery; automatic computer-side updates and undo are not yet supported. If a connection is lost during an edit, **Check / retry operation** retrieves the outcome of the same operation.

**Observed compatibility limit:** the Codex input tested on Windows accepted inserted text, but its UI Automation selection range failed when reading/comparing its endpoints. SyncVoice refused automatic updates and undo in this case. Automatic editing has not been verified for that input; use draft editing/recovery and select the old text before sending instead.

### Open SyncVoice from Windows Search

Extract and run `SyncVoice.exe` from the folder where you want to keep it. Right-click the SyncVoice icon in the system tray and choose **Add to Start menu**. Then press the **Windows** key, type **SyncVoice**, and press **Enter**. If SyncVoice is already running, this opens the pairing window and keeps your paired phones connected.

If you move the EXE or use a new version from another folder, run it from the new location and choose **Add to Start menu** again to update the shortcut. To remove the shortcut for your Windows account, press **Windows + R**, enter `shell:Programs`, and delete `SyncVoice.lnk`.

### Start with Windows

Right-click the SyncVoice icon in the system tray and turn on **Start with Windows**. SyncVoice starts in the tray when you sign in. Open it from the tray or find **SyncVoice** in Search to bring up the pairing window. Clear the checkbox to turn startup off. If you move the EXE, run it from the new location and turn the option off and back on. [Windows startup apps](https://support.microsoft.com/en-gb/windows/experience/startup-boot/configure-startup-applications-in-windows)

Close the pairing window to return SyncVoice to the tray. Choose **Quit** from the tray menu to stop the app.

### Send selected text from another app

Use SyncVoice desktop `v0.7.0-dev` or later. Scan the QR code, then open **Set up sending from other apps → Show connection details** on the paired phone page. The page shows setup for your device; on iPhone, shortcut instructions appear directly below the connection details. Use these details for the current pairing session and keep the `Authorization` value and Android link private.

#### Android

1. Install `SyncVoice-Android-debug.apk` on Android 6.0 or later. See [how to build the APK](#build-the-android-apk).
2. Copy **Android · Connection link** from the paired page. Open SyncVoice on Android, paste the link and tap **Save connection**.
3. Place the cursor in the destination field on your computer. On Android, select text, choose **Send to SyncVoice**, check the destination and tap **Send**. The action may be under **⋮** or **Share → Send to SyncVoice**, depending on the app. [Android text-selection actions](https://developer.android.com/reference/android/content/Intent#ACTION_PROCESS_TEXT)

If a send fails, the dialog keeps the selection. After closing the dialog, use **Open pending text** in the SyncVoice Android app to return to it.

#### iPhone

Create a shortcut named **Send to SyncVoice** once. To use it, select **Share** in the text-selection menu of the app you are using, then choose **Send to SyncVoice**. Place the cursor in the destination field on your computer before you send. [Run a shortcut from the share sheet](https://support.apple.com/guide/shortcuts/run-a-shortcut-from-another-app-apd163eb9f95/ios)

1. In **Shortcuts → +**, create the shortcut, enable **Show in Share Sheet** and limit the input type to **Text**.
2. Add two **Text** actions. Paste **iPhone · Shortcuts URL** into the first and the full **iPhone · Authorization** value, including `Bearer`, into the second. Use the outputs of these actions as the URL and Authorization variables in the later steps.
3. Add **Get Contents of URL** and use the URL variable from step 2. Under **Show More**, set the method to `POST` and add the `Authorization` header with the Authorization variable from step 2. Set the request body to `JSON` and add a text field `text` with **Shortcut Input** as its value. [Request an API with Shortcuts](https://support.apple.com/guide/shortcuts/apd58d46713f/ios)
4. Add **Get Dictionary Value** to read `messageEn` from the result in step 3, then pass that value to **Show Notification**. Use `message` for Vietnamese.
5. Add another **Get Dictionary Value** to read `receipt` from the same result in step 3. Add an **If** action with the condition that `receipt` **has any value**. Inside **If**, add **Get Contents of URL** with the same URL, `POST` and `Authorization` header. Add one `JSON` text field named `confirm` with the `receipt` value. This tells SyncVoice that the phone received the send result.

If iOS prompts for access on the first run, check that the address matches the paired computer. If the result is unconfirmed, retry the **same selection** within the same pairing session. Once you see **Sent to your computer**, that send is complete. When you disconnect the phone or restart SyncVoice desktop, scan a new QR code and update the two **Text** actions in the shortcut.

### Translate before typing

Find **Output language** in the Windows pairing window or under **Typing on this computer** in the macOS/Linux control panel. SyncVoice starts with **Original** selected. It reads the available target languages from the local LibreTranslate server and refreshes the list when new models become available.

Run LibreTranslate with the Vietnamese and English models at `127.0.0.1:5700` on the same computer. Docker maps host port `5700` to port `5000` inside the container. If you have a LibreTranslate container for SyncVoice on the old port, stop that container and reuse its volume with the command below. [Install LibreTranslate](https://docs.libretranslate.com/guides/installation/)

```sh
docker run --rm -p 127.0.0.1:5700:5000 -e LT_LOAD_ONLY=en,vi -v syncvoice-libretranslate-models:/home/libretranslate/.local libretranslate/libretranslate:v1.9.6
```

To add **Japanese**, stop the current LibreTranslate container and run it again with `-e LT_LOAD_ONLY=en,vi,ja -e LT_UPDATE_MODELS=true`. Reuse the same volume to keep the installed models. Once LibreTranslate reports Japanese in `/languages`, the SyncVoice list updates within a few seconds. For later starts, you can omit `LT_UPDATE_MODELS=true` and keep `LT_LOAD_ONLY=en,vi,ja`. [Model loading options](https://docs.libretranslate.com/guides/installation/#arguments)

- If translation fails, the phone keeps the draft. Check LibreTranslate, then tap **Retry** or edit the draft.
- If the destination focus changes or the operating system cannot verify focus, SyncVoice holds the translation. Place the cursor in the destination field, then tap **Retry**. This confirmation also applies on Wayland with `wtype`.
- If typing succeeded and the response was lost, tapping **Retry** in the same paired session returns the original confirmation.

### Manage paired phones

- On Windows, right-click the SyncVoice icon in the system tray and choose **Pair**. On macOS and Linux, click **Create QR code** in the control panel. Scan the new code with the next phone. Each code can be used once and expires after two minutes.
- To name a phone, choose it under **Rename phone** in the Windows tray menu or click **Rename** beside it in the control panel. Enter a name and choose **Save**. The name appears on the phone and in the computer's device list for the current pairing session.
- To disconnect a single phone, choose it under **Disconnect** on Windows or beside its name in the control panel. The other phones can keep sending. If several phones send at once, SyncVoice inserts each item in turn at the active text cursor.
- To quit, choose **Quit** from the tray menu or control panel. When running from Terminal, you can also press `Ctrl+C`.

## Troubleshooting

- **macOS asks for approval on first launch.** If it reports an unidentified developer, verify the ZIP source and SHA-256 checksum, then follow Apple's **Open Anyway** instructions. [Apple's app launch guide](https://support.apple.com/en-us/102445)
- **The phone cannot open the page.** Confirm that both devices are on the same private network and that the correct computer network is selected on the pairing screen. Guest Wi-Fi can prevent devices from reaching each other.
- **The QR code is no longer valid.** Click **Create new code** on Windows or **Create QR code** on macOS or Linux, then scan again.
- **The text does not appear.** Click the destination field again and release any held keys. On Windows, try a regular application window running without administrator privileges. On macOS or Linux, check the typing status in the control panel. If your Wayland compositor lacks the virtual keyboard protocol, use an X11 session with `xdotool` where your distribution provides one. [xdotool](https://github.com/jordansissel/xdotool) · [wtype](https://github.com/atx/wtype)
- **The phone is still waiting for confirmation.** Reloading the same tab restores the draft and its pending send. In the same paired session, check the destination field, then tap **Retry**. If the computer already inserted the text, SyncVoice returns the original confirmation. If the status indicates that only part of the text may have arrived, check the field before sending another item.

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

The script generates the Windows resources and prints the path to `SyncVoice.exe`. Open it to show the QR code. You can also run `go test ./...` from the repository root.

### macOS and Linux

On Linux, open Terminal in the desktop session that will receive text and install the helper listed under [Desktop requirements](#desktop-requirements). From the repository root, build and run SyncVoice.

```sh
CGO_ENABLED=0 go build -trimpath -o syncvoice ./cmd/syncvoice
./syncvoice
```

Follow the [quick start](#quick-start) to grant permission on macOS and pair your phone. Run `CGO_ENABLED=0 go test ./...` to test the source.

Run `node internal/receiver/web/phone.test.mjs` to test the phone page, `node internal/receiver/web/vocabulary.test.mjs` for terminology corrections, `node internal/receiver/web/cleanup.test.mjs` for speech cleanup, and `node internal/receiver/web/quickedit.test.mjs` for spoken replacement commands.

### Build the Android APK

Install JDK 17, Android SDK Platform 36 and Android SDK Build-Tools 36.1.0. Run this from the repository root with PowerShell 7.4 or later. [Android SDK Manager](https://developer.android.com/tools/sdkmanager)

```powershell
pwsh -File scripts/build-android.ps1
```

Pass `-AndroidSdk` and `-Jdk` with the paths to those installations if needed. The test APK is `dist/SyncVoice-Android-debug.apk`. The script saves a development signing key in `.build/android/` so subsequent local builds can update the same app.

### Package a release

The PowerShell build script writes the ZIP archive and SHA-256 checksum to `dist`. Use `-Target macos-arm64` or `-Target macos-x64` to build `SyncVoice.app`, and `-Target linux-x64` or `-Target linux-arm64` for Linux. GitHub Actions tests all three desktop operating systems and packages releases from version tags.

## Privacy and input behavior

SyncVoice sends text and pairing information over HTTP on your local network. Anyone who can inspect or modify that traffic can read or alter it. Use a private network you trust.

Speech recognition is handled by your phone keyboard. The phone page stores drafts and pending sends in the browser tab. The Android app keeps its connection link and pending text in its private app data. The computer processes submitted text in memory. Each submission inserts a single line of Unicode text, replacing line breaks with spaces and leaving the clipboard alone. Use the destination app's own controls to send your message or email.

## License

SyncVoice is licensed under the [MIT License](../LICENSE).
