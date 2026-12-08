# SyncVoice

[Tiếng Việt](../README.md) · **English**

SyncVoice puts text you type or dictate on your phone into the field you are using on your computer. On Windows, you can also send photos and documents both ways, scan several pages into one PDF, and use your phone to control the mouse or volume.

This guide applies to SyncVoice **v0.8.3**. [Download the Windows ZIP](https://github.com/qthanhfc/sync-voice/releases/download/v0.8.3/SyncVoice-v0.8.3-windows-x64.zip) · [See downloads for other platforms](https://github.com/qthanhfc/sync-voice/releases/tag/v0.8.3)

## Get started on Windows

You need a Windows 10 or 11 computer with an x64 processor and a phone with a camera. If you are unsure, look for **System type** in **Windows Settings → System → About**. Use Safari on iPhone or the browser already on your Android phone.

1. On your computer, click **Download the Windows ZIP** at the top of this page. Right-click the archive, choose **Extract All**, and open the extracted folder.
2. Double-click **SyncVoice.exe**. If you are upgrading, first right-click the SyncVoice icon near the clock and choose **Quit**. Click the **^** arrow near the clock if the icon is hidden.
3. Connect the phone and computer to the same local network. The easiest way is to put both on the same Wi-Fi. A computer plugged into the same router can also work.
4. Open the phone's **Camera**, point it at the QR code in SyncVoice, and tap the link. Open it in Safari on iPhone. When you see **Connected**, you are ready.

If Windows asks for network access, choose **Private networks** for a network you trust. If the code expires, click **Create new code** on your computer and scan it again.

Windows may also ask permission to change DNS when SyncVoice starts the ad filter. [Manage ad blocking](#block-ads-on-windows)

![SyncVoice pairing window on Windows, with the QR code in the center and the button to generate a new one below](images/windows-pairing.jpg)

Scan the QR code in your own SyncVoice window. The screenshots show the Vietnamese interface. To switch languages, choose **English** on Windows or open **Cài đặt** on your phone and choose **English**.

## Reconnect on iPhone next time

1. Scan the first QR in a regular Safari tab. Wait until the page says the phone was remembered. Open Safari's page menu, choose **Add Bookmark**, and save the page as **SyncVoice**. [Save and open a bookmark in Safari](https://support.apple.com/guide/iphone/bookmark-a-website-iph42ab2f3a7/ios)
2. Next time, open the **SyncVoice** bookmark with the two devices on the same network. The phone reconnects automatically. SyncVoice enables **Start with Windows** by default when it remembers the first phone. To check that setting, right-click the SyncVoice icon near the clock.

When the startup setting is on, SyncVoice runs near the clock after you sign in to Windows. To connect another phone, click **Pair another phone** in SyncVoice and scan the new QR with that phone. To remove a remembered phone, open the tray menu and choose **Remembered phones → Forget device**. The phone will need a fresh QR. Use **Disconnect** when you just want to pause a connection.

## Put text into a field on your computer

1. On your computer, open Notepad or a chat draft. Click where the text should appear.
2. On your phone, tap the **Text** tab and the **Text** field. Type your message or tap the microphone on your phone's keyboard to dictate.
3. Check what you entered, then tap **Send** on your phone. The text appears at the cursor on your computer. In a chat, review the draft and send it from the chat app when ready.

<img src="images/phone-text.png" alt="SyncVoice text tab on a phone with a sample draft and the Send button" width="370">

If your iPhone keyboard has no microphone, turn on **Enable Dictation** in **Settings → General → Keyboard**. On Android, use the microphone on your keyboard, such as Gboard.

## Send photos and documents either way

### From your phone to Windows

On the phone, open **Photos** and use **Choose images** or **Choose documents**. You can select JPG or PNG photos and documents such as PDF, Word, Excel, or PowerPoint files.

| What you want | What to do |
| --- | --- |
| Save a file on your computer | Tap **Save to …**. The button shows the destination folder. By default, files go to **Pictures → SyncVoice**. |
| Attach a file in Codex | Click inside the Codex draft on Windows, then tap **Attach to chat** on the phone. Check that the file appears in the draft. |
| Use another app's attachment dialog | Open the file picker in the Windows app and leave it in front. Tap **Attach via file picker** on the phone. Check the file name that SyncVoice filled in and click **Open** on Windows. This works with Claude, Antigravity, VS Code, Messenger, and Zalo when the app accepts that file type. |

<img src="images/phone-files.png" alt="SyncVoice Photos tab with a sample PDF and three buttons to attach or save it" width="370">

On Windows, click **Received**, select the file, and choose **Open**, **Copy**, or **Save as…**. The list stays available after reopening SyncVoice, and you can still use files that remain in the receiving folder. To change where new files go, click **Choose receiving folder…** in the SyncVoice window.

### From Windows to your phone

1. Open SyncVoice on Windows. If several phones are connected, select the ones that should receive the file. SyncVoice selects the phone for you when only one is connected.
2. Click **Choose files…** or drag your files to the green drop area. Use the **Sent** tab on Windows to see progress.
3. Files appear automatically in **Photos → Files from PC** on your phone. Tap **Download**, then **Save file** if shown. To remove an item from the list, swipe it to the right and tap **Remove**.

![SyncVoice on Windows with the file picker button and a sample PDF in Received](images/windows-files.jpg)

**Shown on phone** means the item appeared in the phone's list. **All bytes received** means the phone downloaded the entire file.

## Scan several pages into one PDF

1. On the phone, open **Photos → Scan document**. Use **Take photo** for each page, or **Choose photos** to import pictures you already have.
2. Review each preview. SyncVoice looks for the edges of the paper, straightens the page, and lightens the background to make text easier to read. You can adjust the edges, rotate a page, or move it up and down.
3. Tap **Create PDF**. **Recognize Vietnamese text** is enabled by default so you can search the PDF and copy the recognized text.
4. Choose **Add PDF to send queue** and send it like any other document. To use just the text, open **View recognized text** and choose **Copy text** or **Paste text into chat**. Click inside the draft on Windows first when pasting into chat.

## Control Windows from your phone

- **Mouse**. Slide one finger to move the pointer, tap to click, and scroll with two fingers.
- **Media**. Use play, pause, previous, next, and mute. Swipe right on the volume control to make it louder or left to make it quieter. Track controls depend on the player running on Windows.
- **Open an app**. On Windows, click **Media apps**, select the apps you want, and click **Save**. In the phone's **Media** tab, tap an app to open it on Windows.
- **Keep the screen awake**. On the phone, open SyncVoice **Settings** and turn on **Keep screen awake** for longer sessions.

## Block ads on Windows

By default, the filter starts when you open SyncVoice and the network is ready. Choose **Yes** if Windows asks permission to change DNS. Browse as usual and SyncVoice will filter known advertising domains as pages load.

Right-click the SyncVoice icon near the clock and choose **Block ads…** to see its status. If you dismissed the Windows permission prompt, choose **Retry**.

- **Turn off** restores the original Windows DNS settings and keeps the filter off when you reopen SyncVoice. Choose **Turn on** to resume automatic startup.
- **Pause for 15 minutes** lets you try a site that is having trouble. The filter resumes automatically after 15 minutes. Choose **Resume blocking** to resume sooner.
- Use the **Allowlist** for exceptions. Enter one domain per line, such as `example.com`, and choose **Save allowlist**.

SyncVoice shows how many advertising queries it has blocked in the session. Ads that use the same domain as the video can still appear, including on YouTube.

## If something does not work

| What you see | What to try |
| --- | --- |
| The phone cannot open the page | Check that SyncVoice is running and both devices are on the same Wi-Fi or router. If your PC has several connections, select one under **Computer network**. Guest Wi-Fi sometimes prevents devices from talking to each other. |
| The Safari bookmark fails to reconnect | Sign in to Windows, check that SyncVoice is running, and open the bookmark in a regular Safari tab. If your network cannot open the `.local` address, select **Remembered phones → Use an IP address in the QR code** on Windows. Scan the new code and replace the bookmark. The bookmark will work while the PC keeps that address. Scan again if Safari cleared the site data. |
| Text or a file has not appeared in the chat draft | Click inside the draft again and check it before re-sending. If an attachment dialog stays empty, use **Show most recent file in Explorer** from the SyncVoice tray menu and attach the file there. |
| A file has not appeared on the phone | Check the destination phone on Windows. Open **Photos** and look under **Files from PC**. If SyncVoice restarted during the transfer, choose the file to send it again. |
| An HEIC photo cannot be sent | Export a JPG copy, or import the photo into **Scan document** if you want a PDF. |

Text and file sharing can work without internet while both devices can reach each other on the local network. The default QR uses HTTP, so use it on a trusted private network. Your phone's keyboard handles dictation and may need internet access.

## Use SyncVoice on macOS or Linux

On **macOS 13 or later**, choose the Apple Silicon or Intel archive, extract it, and open **SyncVoice.app**. If you see **Allow typing**, grant Accessibility access to SyncVoice. On **Linux**, choose the archive for your computer and follow the desktop setup. On both systems, the desktop control panel opens in your browser and displays the pairing QR. [Allow Accessibility access on macOS](https://support.apple.com/guide/mac-help/allow-accessibility-apps-to-access-your-mac-mh43185/mac) · [Linux desktop setup](advanced.md#linux-desktop-setup)

## More help

- [Dictionary, automatic translation, and sharing text from other apps](advanced.md#optional-workflows)
- [Build the desktop app, Android APK, or a release package](advanced.md#build-from-source)
- [v0.8.3 release notes](releases/v0.8.3.md)
- [MIT license](../LICENSE)
