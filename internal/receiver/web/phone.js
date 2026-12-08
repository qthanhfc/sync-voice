"use strict";

const draft = document.querySelector("#draft");
const sendButton = document.querySelector("#send");
const reconnectButton = document.querySelector("#reconnect");
const connection = document.querySelector("#connection");
const rememberedHint = document.querySelector("#remembered-hint");
const message = document.querySelector("#message");
const cleanupEnabled = document.querySelector("#cleanup-enabled");
const cleanupSettings = document.querySelector("#cleanup-settings");
const vocabularyReview = document.querySelector("#vocabulary-review");
const vocabularyPreview = document.querySelector("#vocabulary-preview");
const vocabularyLimit = document.querySelector("#vocabulary-limit");
const vocabularyApply = document.querySelector("#vocabulary-apply");
const vocabularyUndoButton = document.querySelector("#vocabulary-undo");
const vocabularyEntries = document.querySelector("#vocabulary-entries");
const vocabularySave = document.querySelector("#vocabulary-save");
const vocabularyStatus = document.querySelector("#vocabulary-status");
const shareSetup = document.querySelector("#share-setup");
const sharePrepare = document.querySelector("#share-prepare");
const shareSettings = document.querySelector("#share-settings");
const shareAndroid = document.querySelector("#share-android");
const shareIPhone = document.querySelector("#share-iphone");
const shareStatus = document.querySelector("#share-status");
const shareLink = document.querySelector("#share-link");
const shareURL = document.querySelector("#share-url");
const shareAuth = document.querySelector("#share-auth");
const storageKey = "syncvoice-session";
const draftKey = "syncvoice-draft";
const vocabularyStorageKey = "syncvoice-vocabulary";
const cleanupStorageKey = "syncvoice-cleanup";
const appleMobile = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
shareAndroid.hidden = appleMobile;
shareIPhone.hidden = !appleMobile && /Android/i.test(navigator.userAgent);
const language = pageLanguage({
  ...imageWords,
  ...scannerWords,
  ...inboxWords,
  ...trackpadWords,
  ...mediaWords,
  ...phoneNavigationWords,
  screenAwake: ["Giữ màn hình sáng", "Keep screen awake"],
  screenAwakeTap: ["Chạm vào trang để giữ màn hình sáng.", "Tap the page to keep the screen awake."],
  screenAwakeUnavailable: ["Trình duyệt chưa thể giữ màn hình sáng trong phiên này.", "The browser could not keep the screen awake in this session."],
  connecting: ["Đang kết nối…", "Connecting…"],
  connected: ["Đã kết nối", "Connected"],
  reconnect: ["Thử kết nối lại", "Reconnect"],
  content: ["Nội dung", "Text"],
  dictation: [
    "Chạm micro trên bàn phím để đọc. Nếu bàn phím chưa mở, chạm ô Nội dung.",
    "Tap the keyboard microphone to dictate. If the keyboard is hidden, tap the text box.",
  ],
  target: [
    "Đặt con trỏ vào ô bạn muốn nhập trên máy tính trước khi gửi.",
    "Place the text cursor in the destination field on your computer before sending.",
  ],
  vocabularyTitle: ["Từ điển Việt–Anh", "Vietnamese–English vocabulary"],
  vocabularyHint: [
    "Thêm cách bàn phím thường nhận sai và cách viết đúng để gợi ý sửa trước khi gửi. Ví dụ: type script => TypeScript. Mỗi dòng một cặp; để trống để tắt gợi ý.",
    "Add the spelling your keyboard produces and the spelling you want to suggest corrections before sending. For example: type script => TypeScript. Use one pair per line; leave the dictionary empty to turn suggestions off.",
  ],
  vocabularyEntries: ["Chữ nhận được => Chữ mong muốn", "Recognized text => Desired spelling"],
  cleanupTitle: ["Làm sạch lời nói", "Clean up speech"],
  cleanupHint: [
    "Gợi ý bỏ tiếng đệm, chỉnh dấu câu cơ bản và rút gọn câu tự sửa rõ ràng cùng đơn vị. Giữ nguyên câu mơ hồ để bạn kiểm tra.",
    "Suggest removing fillers, tidying basic punctuation and resolving clear self-corrections with matching units. Leave ambiguous phrasing for you to review.",
  ],
  vocabularySave: ["Lưu từ điển", "Save dictionary"],
  vocabularyStorage: [
    "Từ điển được lưu trong trình duyệt cho địa chỉ SyncVoice hiện tại. Việc nhận dạng giọng nói vẫn do bàn phím điện thoại thực hiện.",
    "The dictionary is saved in this browser for the current SyncVoice address. Speech recognition is still handled by your phone's keyboard.",
  ],
  vocabularyReview: ["Bản gợi ý — xem trước khi áp dụng:", "Suggested draft — review before applying:"],
  vocabularyApply: ["Áp dụng gợi ý", "Apply suggestions"],
  vocabularyUndo: ["Hoàn tác chỉnh sửa", "Undo changes"],
  vocabularyLimit: [
    "Bản gợi ý vượt giới hạn 2.000 ký tự. Hãy rút ngắn nội dung hoặc sửa từ điển.",
    "The suggestion exceeds the 2,000-character limit. Shorten the draft or update the dictionary.",
  ],
  vocabularySaved: ["Đã lưu từ điển cho kết nối này.", "Dictionary saved for this connection."],
  vocabularyTemporary: [
    "Đã áp dụng từ điển cho trang đang mở; trình duyệt chưa lưu được.",
    "Dictionary applied to this page; browser storage is unavailable.",
  ],
  vocabularyInvalid: [
    "Mỗi dòng cần có dạng chữ nhận được => chữ mong muốn. Tối đa 100 cặp, 80 ký tự mỗi vế và không lặp vế trái.",
    "Use recognized text => desired spelling on each line. Limit: 100 unique pairs, 80 characters per side, without duplicate left-hand entries.",
  ],
  vocabularyLine: ["dòng", "line"],
  send: ["Gửi", "Send"],
  sending: ["Đang gửi…", "Sending…"],
  retry: ["Gửi lại", "Retry"],
  pairRequired: ["Mở Ghép đôi trên máy tính rồi quét mã QR.", "Open pairing on your computer, then scan the QR code."],
  qrExpired: [
    "Mã QR đã dùng hoặc hết hạn. Tạo mã mới trên máy tính rồi quét lại.",
    "This QR code has expired or has already been used. Create a new code on your computer and scan it.",
  ],
  offline: ["Chưa liên lạc được với máy tính. Kiểm tra Wi-Fi.", "Could not reach your computer. Check your Wi-Fi."],
  disconnected: ["Đã ngắt kết nối. Quét mã QR mới trên máy tính.", "Disconnected. Scan a new QR code from your computer."],
  resumeRequired: ["PC đã ngắt kết nối. Bấm Thử kết nối lại khi bạn muốn nối lại.", "The PC disconnected this phone. Tap Reconnect when you want to reconnect."],
  bookmarkHint: ["Đã ghi nhớ điện thoại. Lưu trang này làm dấu trang để mở lại lần sau.", "Phone remembered. Bookmark this page so you can open it again."],
  inputDenied: ["Quyền nhập liệu của điện thoại đã tắt trên PC. Bản nháp vẫn ở đây.", "Input access was turned off on the PC. Your draft is still here."],
  sessionLost: [
    "Phiên đã ngắt khi đang gửi. Hãy kiểm tra ô trên máy tính trước khi gửi lại.",
    "The session ended during a send. Check the destination field before sending again.",
  ],
  invalidText: ["Nội dung cần có chữ hoặc ký hiệu và tối đa 2.000 ký tự.", "Enter some text, up to 2,000 characters."],
  sent: ["Đã gửi tới máy tính.", "Sent to your computer."],
  noFocus: [
    "Bấm vào ô muốn nhập trên máy tính, thả các phím đang giữ rồi chạm Gửi.",
    "Click the destination field on your computer, release any held keys, then tap Send.",
  ],
  blocked: [
    "Máy tính chưa nhận được chữ. Kiểm tra quyền hoặc trạng thái nhập liệu của SyncVoice.",
    "Your computer could not accept the text. Check SyncVoice's typing access or status.",
  ],
  uncertain: [
    "Máy tính có thể đã chèn một phần. Hãy kiểm tra ô trước khi gửi tiếp.",
    "Your computer may have inserted part of the text. Check the destination field before sending more.",
  ],
  translationFailed: [
    "Dịch chưa thành công. Kiểm tra LibreTranslate trên máy tính rồi chạm Gửi lại hoặc sửa bản nháp.",
    "Translation failed. Check LibreTranslate on your computer, then tap Retry or edit the draft.",
  ],
  translationReady: [
    "Đã dịch xong. Đặt con trỏ vào ô đích trên máy tính rồi chạm Gửi lại để chèn bản dịch.",
    "Translation is ready. Place the cursor in the destination field, then tap Retry to insert it.",
  ],
  processing: [
    "Máy tính đang xử lý lần gửi này. Chờ một chút rồi chạm Gửi lại.",
    "Your computer is processing this send. Wait a moment, then tap Retry.",
  ],
  unconfirmed: [
    "Chưa xác nhận được. Kiểm tra ô trên máy tính rồi chạm Gửi lại để xác nhận đoạn đang chờ.",
    "Still waiting for confirmation. Check the destination field, then tap Retry to confirm the pending send.",
  ],
  shareSetup: ["Thiết lập gửi từ ứng dụng khác", "Set up sending from other apps"],
  shareHint: ["Thiết lập một lần cho phiên ghép đôi này. Giữ riêng thông tin kết nối.",
    "Set up once for this pairing session. Keep the connection details private."],
  sharePrepare: ["Hiện thông tin kết nối", "Show connection details"],
  shareAndroid: ["Android · Liên kết kết nối", "Android · Connection link"],
  shareURL: ["iPhone · URL cho Phím tắt", "iPhone · Shortcuts URL"],
  shareCopy: ["Sao chép", "Copy"],
  shareCopied: ["Đã sao chép.", "Copied."],
  shareSelect: ["Chạm giữ nội dung rồi chọn Sao chép.", "Touch and hold the value, then choose Copy."],
  shareFailed: ["Chưa lấy được thông tin kết nối. Hãy thử lại.", "Could not get the connection details. Try again."],
  shortcutTitle: ["Tạo Phím tắt trên iPhone", "Create an iPhone shortcut"],
  shortcutCreate: [
    "Mở ứng dụng Phím tắt, bấm + và đặt tên “Gửi tới SyncVoice”. Bật Hiển thị trong bảng chia sẻ và chỉ giữ loại đầu vào Văn bản.",
    "Open Shortcuts, tap + and name the shortcut “Send to SyncVoice”. Enable Show in Share Sheet and keep only Text as the input type.",
  ],
  shortcutValues: [
    "Thêm hai tác vụ Văn bản. Dán URL cho Phím tắt ở trên vào tác vụ đầu; dán toàn bộ Authorization, gồm cả Bearer, vào tác vụ thứ hai. Dùng đầu ra của hai tác vụ làm biến URL và Authorization cho các bước sau.",
    "Add two Text actions. Paste the Shortcuts URL above into the first and the full Authorization value, including Bearer, into the second. Use their outputs as the URL and Authorization variables in the following steps.",
  ],
  shortcutRequest: [
    "Thêm Lấy nội dung của URL, chọn biến URL và phương thức POST. Trong Hiển thị thêm, thêm header Authorization với biến Authorization. Chọn nội dung yêu cầu JSON, thêm trường văn bản text với giá trị Đầu vào Phím tắt.",
    "Add Get Contents of URL, select the URL variable and set the method to POST. Under Show More, add an Authorization header using the Authorization variable. Set the request body to JSON and add a text field named text with Shortcut Input as its value.",
  ],
  shortcutMessage: [
    "Thêm Lấy giá trị từ từ điển để đọc khóa message từ kết quả POST ở bước 3, rồi đưa giá trị vào Hiển thị thông báo.",
    "Add Get Dictionary Value to read messageEn from the POST result in step 3, then pass it to Show Notification.",
  ],
  shortcutConfirm: [
    "Đọc thêm khóa receipt từ chính kết quả POST ở bước 3. Thêm Nếu receipt có giá trị; bên trong, thêm Lấy nội dung của URL với cùng URL, POST và header Authorization. Chọn JSON, thêm trường văn bản confirm với giá trị receipt để xác nhận đã nhận kết quả.",
    "Read receipt from the same POST result in step 3. Add If receipt has any value; inside it, add Get Contents of URL with the same URL, POST and Authorization header. Set the body to JSON and add a text field named confirm with receipt as its value to acknowledge the result.",
  ],
  shortcutUse: [
    "Để dùng: đặt con trỏ vào ô đích trên máy tính; trên iPhone, bôi đen chữ trong ứng dụng rồi chọn Chia sẻ → Gửi tới SyncVoice.",
    "To use it, place the cursor in the destination field on your computer. On iPhone, select text in an app, then choose Share → Send to SyncVoice.",
  ],
  shortcutSession: [
    "Sau khi ngắt ghép đôi hoặc khởi động lại SyncVoice trên máy tính, quét QR mới và cập nhật hai tác vụ Văn bản trong Phím tắt. Nếu chưa có xác nhận gửi, thử lại cùng đoạn chữ trong cùng phiên ghép đôi.",
    "After disconnecting the phone or restarting SyncVoice on your computer, scan a new QR code and update the two Text actions in the shortcut. If the send is unconfirmed, retry the same selection within the same pairing session.",
  ],
});

let token = storedToken();
let nextSequence = 1;
let quickEdit = null;
let restoredReference = null;
let pending = restoreDraft();
let connected = false;
let awaitingReconnect = false;
let showBookmarkHint = false;
let connectionCheck = null;
let sending = false;
let composing = false;
let connectionKey = "connecting";
let messageKey = "";
let sessionDetails;
let shareStatusKey = "";
let vocabularyUndo = null;
let vocabularyStatusKey = "";
let vocabularyStatusLine = 0;
const images = imageTransfer({
  language,
  token: () => token,
  unauthorized() {
    forgetSession();
    showConnection("disconnected", "error");
  },
  refreshSession: connect,
});
const scanner = documentScanner({
  language, addDocument: images.addDocument, request, copyFieldSelection,
  unauthorized() { forgetSession(); showConnection("disconnected", "error"); },
});
const trackpad = trackpadController({
  language, token: () => token,
  unauthorized() { forgetSession(); showConnection("disconnected", "error"); },
});
const media = phoneMedia({
  language, request, token: () => token,
  unauthorized() { forgetSession(); showConnection("disconnected", "error"); },
});
const navigation = phoneNavigation({ language, trackpad, media });
keepPhoneScreenAwake({ language, appleMobile });
const inbox = phoneInbox({
  language,
  unauthorized() {
    forgetSession();
    showConnection("disconnected", "error");
  },
  received() {
    if (!draft.value.trim() && !sending && !composing && !pending && !quickEdit?.locked()) navigation.showInbox();
  },
});
vocabularyEntries.value = storedVocabulary();
let vocabularyRules = parseVocabulary(vocabularyEntries.value).rules;
// Keep the saved choice for later, but do not clean speech while its UI is hidden.
cleanupEnabled.checked = !cleanupSettings.hidden && storedCleanupEnabled();
quickEdit = quickEditController({
  english: () => language.english,
  token: () => token,
  connected: () => connected,
  canEdit: canEditDraft,
  draft: () => draft.value,
  setDraft(value, beforeReference) {
    vocabularyUndo = { before: draft.value, after: value, beforeReference };
    draft.value = value;
    draftChanged();
  },
  clearDraft(expected) {
    if (draft.value !== expected) return;
    draft.value = "";
    vocabularyUndo = null;
    draftChanged();
  },
  request,
  supported: () => sessionDetails?.recentEditing === true,
  hasPendingSend: () => sending || pending !== null,
  changed() { saveDraft(); renderForm(); },
  unauthorized: forgetSession,
  reference: restoredReference,
});

function storedCleanupEnabled() {
  try {
    return localStorage.getItem(cleanupStorageKey) !== "off";
  } catch {
    return true;
  }
}

function changeCleanup() {
  try {
    localStorage.setItem(cleanupStorageKey, cleanupEnabled.checked ? "on" : "off");
  } catch {
    // The choice still applies to this page when browser storage is unavailable.
  }
  renderVocabulary();
}

function draftSuggestion() {
  const corrected = suggestVocabulary(draft.value, vocabularyRules).text;
  return !cleanupSettings.hidden && cleanupEnabled.checked ? cleanSpeechText(corrected) : corrected;
}

function storedVocabulary() {
  try {
    const saved = localStorage.getItem(vocabularyStorageKey);
    if (saved !== null && !parseVocabulary(saved).error) return saved;
  } catch {
    // Suggestions still work when browser storage is unavailable.
  }
  return defaultVocabularyText;
}

function canEditDraft() {
  return !sending && !composing && (!pending || messageKey === "translationFailed");
}

function canCorrectDraft() {
  return canEditDraft() && !quickEdit?.locked();
}

function renderVocabulary() {
  const editable = canCorrectDraft();
  vocabularyUndoButton.hidden = !editable || !vocabularyUndo || draft.value !== vocabularyUndo.after;
  vocabularyReview.hidden = true;
  vocabularyApply.disabled = true;
  if (!editable) return;
  const suggestion = draftSuggestion();
  if (suggestion === draft.value) return;
  const tooLong = suggestion.length > (draft.maxLength > 0 ? draft.maxLength : 2000);
  vocabularyPreview.textContent = suggestion;
  vocabularyLimit.hidden = !tooLong;
  vocabularyReview.hidden = false;
  vocabularyApply.disabled = tooLong;
}

function renderVocabularyStatus() {
  vocabularyStatus.textContent = language.text(vocabularyStatusKey);
  if (vocabularyStatusLine) vocabularyStatus.textContent += ` (${language.text("vocabularyLine")} ${vocabularyStatusLine})`;
  vocabularyStatus.dataset.state = vocabularyStatusKey === "vocabularyInvalid" ? "error" : "ready";
}

function saveVocabulary() {
  const parsed = parseVocabulary(vocabularyEntries.value);
  vocabularyStatusLine = parsed.line ?? 0;
  if (parsed.error) {
    vocabularyStatusKey = "vocabularyInvalid";
  } else {
    vocabularyRules = parsed.rules;
    try {
      localStorage.setItem(vocabularyStorageKey, vocabularyEntries.value);
      vocabularyStatusKey = "vocabularySaved";
    } catch {
      vocabularyStatusKey = "vocabularyTemporary";
    }
    renderVocabulary();
  }
  renderVocabularyStatus();
}

function applyVocabulary() {
  if (!canCorrectDraft()) return;
  const suggestion = draftSuggestion();
  if (suggestion === draft.value || suggestion.length > (draft.maxLength > 0 ? draft.maxLength : 2000)) return;
  vocabularyUndo = { before: draft.value, after: suggestion, beforeReference: quickEdit.reference() };
  draft.value = suggestion;
  draftChanged();
}

function undoVocabulary() {
  if (!canCorrectDraft() || !vocabularyUndo || draft.value !== vocabularyUndo.after) return;
  draft.value = vocabularyUndo.before;
  quickEdit.setReference(vocabularyUndo.beforeReference ?? null);
  vocabularyUndo = null;
  draftChanged();
}

function draftChanged() {
  quickEdit?.draftChanged();
  if (messageKey === "translationFailed") pending = null;
  if (!pending) showMessage("");
  if (vocabularyUndo && draft.value !== vocabularyUndo.after) vocabularyUndo = null;
  saveDraft();
  renderForm();
}

function storedToken() {
  try {
    return sessionStorage.getItem(storageKey) || "";
  } catch {
    return "";
  }
}

function saveToken(value) {
  token = value;
  try {
    if (value) sessionStorage.setItem(storageKey, value);
    else sessionStorage.removeItem(storageKey);
  } catch {
    // This tab can still hold the session in memory.
  }
}

function restoreDraft() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(draftKey));
    if (typeof saved?.text !== "string") return null;
    draft.value = saved.text;
    if (saved.reference?.token === token && Number.isSafeInteger(saved.reference.sequence) &&
        saved.reference.sequence > 0 && Number.isSafeInteger(saved.reference.revision) && saved.reference.revision > 0) {
      restoredReference = saved.reference;
    }
    if (token && saved.token === token && Number.isSafeInteger(saved.sequence) && saved.sequence > 0) {
      return { sequence: saved.sequence, text: saved.text };
    }
  } catch {
    // The page can still be used when tab storage is unavailable.
  }
  return null;
}

function saveDraft() {
  try {
    const text = pending?.text ?? draft.value;
    if (text) {
      sessionStorage.setItem(draftKey, JSON.stringify({
        text,
        sequence: pending?.sequence,
        token: pending ? token : undefined,
        reference: quickEdit?.reference() ?? undefined,
      }));
    } else {
      sessionStorage.removeItem(draftKey);
    }
  } catch {
    // Keep the draft and pending send in memory for this page.
  }
}

function newToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_");
}

function renderForm() {
  draft.readOnly = sending || quickEdit?.locked() || (pending !== null && messageKey !== "translationFailed");
  sendButton.disabled = !connected || sessionDetails?.input === false || sending || composing || quickEdit?.locked() || !draft.value.trim();
  sendButton.textContent = language.text(sending ? "sending" : pending ? "retry" : "send");
  reconnectButton.disabled = connectionCheck !== null;
  shareSetup.hidden = !connected || sessionDetails?.input === false;
  media.update(connected, Boolean(sessionDetails?.media));
  navigation.update({
    connected, images: sessionDetails?.images || sessionDetails?.documents,
    inbox: sessionDetails?.inbox, trackpad: sessionDetails?.trackpad,
  });
  renderVocabulary();
  quickEdit?.render();
}

function renderConnection() {
  let text = language.text(connectionKey);
  if (connectionKey === "connected" && sessionDetails) {
    const device = (language.english && sessionDetails.deviceEn) || sessionDetails.device;
    text += " · " + sessionDetails.name + " · " + device;
    if (sessionDetails.input === false) text += language.english ? " · PC input disabled" : " · PC chưa cấp quyền nhập liệu";
  }
  if (connection.textContent !== text) connection.textContent = text;
  rememberedHint.hidden = !(connectionKey === "connected" && showBookmarkHint);
  if (!rememberedHint.hidden) rememberedHint.textContent = language.text("bookmarkHint");
}

function showConnection(key, state, retry = false) {
  connectionKey = key;
  renderConnection();
  connection.dataset.state = state;
  reconnectButton.hidden = !retry;
}

function showMessage(key, state = "") {
  messageKey = key;
  message.textContent = language.text(key);
  message.dataset.state = state;
}

function forgetSession() {
  connected = false;
  inbox.update("");
  images.disconnect();
  scanner.update(0);
  trackpad.disconnect();
  saveToken("");
  quickEdit?.disconnect();
  shareSettings.hidden = true;
  shareLink.value = shareURL.value = shareAuth.value = "";
  showShareStatus("");
  if (pending) {
    draft.value = pending.text;
    pending = null;
    saveDraft();
    showMessage("sessionLost", "error");
  }
  renderForm();
}

async function request(path, payload, controller = new AbortController()) {
  const sendingText = path === "/api/send" || path === "/api/recent/edit" || path.startsWith("/api/scan-text/");
  const timeout = setTimeout(() => controller.abort(), sendingText ? 25000 : 5000);
  const headers = {};
  const textBody = typeof payload === "string";
  if (token) headers.Authorization = "Bearer " + token;
  if (payload) headers["Content-Type"] = textBody ? "text/plain; charset=utf-8" : "application/json";
  try {
    const response = await fetch(path, {
      method: payload ? "POST" : "GET",
      body: textBody ? payload : payload ? JSON.stringify(payload) : undefined,
      headers,
      cache: "no-store",
      credentials: "omit",
      signal: controller.signal,
    });
    return { status: response.status, data: await response.json() };
  } finally {
    clearTimeout(timeout);
  }
}

function showShareStatus(key) {
  shareStatusKey = key;
  shareStatus.textContent = language.text(key);
}

async function prepareShare() {
  const pairedToken = token;
  if (!pairedToken || sharePrepare.disabled) return;
  sharePrepare.disabled = true;
  showShareStatus("");
  try {
    const { status, data } = await request("/api/share/link", {});
    if (token !== pairedToken) return;
    if (status !== 200 || typeof data.link !== "string" || typeof data.url !== "string" ||
        typeof data.authorization !== "string") throw new Error("Share setup failed");
    shareLink.value = data.link;
    shareURL.value = data.url;
    shareAuth.value = data.authorization;
    shareSettings.hidden = false;
  } catch {
    if (token === pairedToken) showShareStatus("shareFailed");
  } finally {
    sharePrepare.disabled = false;
  }
}

async function copyFieldSelection(input, start = 0, end = input.value.length) {
  input.focus();
  if (start === 0 && end === input.value.length) input.select();
  else input.setSelectionRange(start, end);
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(input.value.slice(start, end));
      return true;
    }
  } catch {
    // Leave the selection available for the browser's copy command.
  }
  try {
    return document.execCommand?.("copy") === true;
  } catch {
    return false;
  }
}

for (const button of document.querySelectorAll("[data-copy]")) {
  button.addEventListener("click", async () => {
    const input = document.getElementById(button.dataset.copy);
    showShareStatus(await copyFieldSelection(input) ? "shareCopied" : "shareSelect");
  });
}

async function connect(interactive = false) {
  if (connectionCheck || sending || (awaitingReconnect && !interactive)) return;
  const check = new AbortController();
  connectionCheck = check;
  renderForm();
  try {
    const code = location.hash.slice(1);
    const hasCode = /^[A-Za-z0-9_-]{22}$/.test(code);
    let result = token ? await request("/api/session", undefined, check) : null;
    if (connectionCheck !== check) return;
    if (!result || result.status === 401) {
      forgetSession();
      if (hasCode) {
        const rememberKey = rememberedPhone.pairingKey();
        saveToken(newToken());
        result = await request("/api/pair", rememberKey ? { code, token, rememberKey } : { code, token }, check);
        if (result.status === 410 && rememberKey) {
          saveToken("");
          const retry = await rememberedPhone.reconnect(request, interactive, check);
          if (retry?.status === 200) result = retry;
          if (retry?.status === 401 && retry.data.error === "device_unknown") rememberedPhone.clear();
        }
      } else {
        result = await rememberedPhone.reconnect(request, interactive, check);
        if (result?.status === 409 && result.data.error === "resume_required") {
          awaitingReconnect = true;
          showConnection("resumeRequired", "", true);
          return;
        }
        if (result?.status === 401 && result.data.error === "device_unknown") rememberedPhone.clear();
        if (!result || result.status === 401 || result.status === 404) {
          showConnection("pairRequired", "");
          return;
        }
      }
    }

    if (result.status === 410) {
      forgetSession();
      showConnection("qrExpired", "error");
      return;
    }
    if (result.status !== 200) throw new Error("Connection check failed");
    if (connectionCheck !== check) return;
    if (typeof result.data.token === "string") saveToken(result.data.token);
    if (!token) throw new Error("Missing session token");

    const firstConnection = !connected;
    connected = true;
    awaitingReconnect = false;
    if (hasCode) showBookmarkHint = result.data.remembered === true;
    nextSequence = result.data.next;
    sessionDetails = result.data;
    images.update(sessionDetails.images, sessionDetails.documents);
    scanner.update(sessionDetails.documents?.maxBytes, sessionDetails.scanText);
    trackpad.update(sessionDetails.trackpad);
    showConnection("connected", "ready");
    if (code) history.replaceState(null, "", "/");
    // The main input is ready as soon as pairing succeeds. Optional recent-text
    // inspection must not delay focus or enablement of the send button.
    renderForm();
    inbox.update(sessionDetails.inbox ? token : "");
    if (firstConnection && sessionDetails.input === false && sessionDetails.inbox) navigation.showInbox();
    await quickEdit.refresh();
  } catch {
    if (connectionCheck === check) {
      showConnection("offline", "error", true);
    }
  } finally {
    if (connectionCheck === check) {
      connectionCheck = null;
      renderForm();
    }
  }
}

async function send() {
  if (sendButton.disabled) return;
  vocabularyUndo = null;
  pending ??= { sequence: nextSequence, text: draft.value };
  saveDraft();
  sending = true;
  const check = connectionCheck;
  connectionCheck = null;
  check?.abort();
  renderForm();
  showMessage("");
  try {
    const submitted = pending;
    const { status, data } = await request("/api/send", pending);
    if (status === 401) {
      forgetSession();
      showConnection("disconnected", "error");
      return;
    }
    if (status === 403) {
      pending = null;
      sessionDetails.input = false;
      showMessage("inputDenied", "error");
      return;
    }
    if (status === 400) {
      pending = null;
      showMessage("invalidText", "error");
      return;
    }
    if (status !== 200 && status !== 409) throw new Error("Send outcome unknown");

    switch (data.result) {
      case "translation_failed":
        showMessage("translationFailed", "error");
        return;
      case "translation_ready":
        showMessage("translationReady", "ready");
        return;
      case "processing":
        showMessage("processing", "ready");
        return;
    }
    pending = null;
    nextSequence = data.next;
    switch (data.result) {
      case "sent":
        quickEdit.sent(submitted.text, submitted.sequence);
        draft.value = "";
        showMessage("sent", "ready");
        break;
      case "no_focus":
        showMessage("noFocus", "error");
        break;
      case "blocked":
        showMessage("blocked", "error");
        break;
      default:
        showMessage("uncertain", "error");
    }
  } catch {
    showMessage("unconfirmed", "error");
  } finally {
    sending = false;
    saveDraft();
    renderForm();
    await quickEdit.refresh();
  }
}

draft.addEventListener("input", draftChanged);
draft.addEventListener("compositionstart", () => {
  composing = true;
  renderForm();
});
draft.addEventListener("compositionend", () => {
  composing = false;
  renderForm();
});
sendButton.addEventListener("click", send);
vocabularyApply.addEventListener("click", applyVocabulary);
vocabularyUndoButton.addEventListener("click", undoVocabulary);
vocabularySave.addEventListener("click", saveVocabulary);
cleanupEnabled.addEventListener("change", changeCleanup);
sharePrepare.addEventListener("click", prepareShare);
reconnectButton.addEventListener("click", () => connect(true));
window.addEventListener("online", () => connect());
window.addEventListener("hashchange", () => connect(true));
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) connect();
});
setInterval(() => {
  if (!document.hidden && !awaitingReconnect && (connected || rememberedPhone.available())) connect();
}, 8000);
language.onChange(() => {
  renderForm();
  renderConnection();
  message.textContent = language.text(messageKey);
  shareStatus.textContent = language.text(shareStatusKey);
  renderVocabularyStatus();
});
renderConnection();
if (pending) showMessage("unconfirmed", "error");
connect(true);
