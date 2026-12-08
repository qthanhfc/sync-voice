"use strict";

const imageWords = {
  imageTitle: ["Gửi tệp", "Send files"],
  imagePicker: ["Chọn ảnh (có thể chọn nhiều)", "Choose images (multiple allowed)"],
  documentPicker: ["Chọn tài liệu", "Choose documents"],
  documentLimit: [
    "PDF, DOCX, XLSX, PPTX, CSV, TXT hoặc Markdown · tối đa {limit} MiB/tệp.",
    "PDF, DOCX, XLSX, PPTX, CSV, TXT, or Markdown · up to {limit} MiB per file.",
  ],
  imagePreview: ["Ảnh đang xem trước", "Image preview"],
  imageLimit: ["Tối đa {maxFiles} ảnh JPEG hoặc PNG, mỗi ảnh tối đa {limit} MiB.", "Up to {maxFiles} JPEG or PNG images, up to {limit} MiB each."],
  imageCount: ["Đã chọn {count} ảnh · Hoàn tất {done}/{count}", "{count} images selected · {done}/{count} completed"],
  documentCount: ["Đã chọn {count} tài liệu · Hoàn tất {done}/{count}", "{count} documents selected · {done}/{count} completed"],
  imageQueued: ["Chờ gửi", "Queued"],
  imageRemove: ["Bỏ ảnh", "Remove image"],
  imageView: ["Xem ảnh", "Preview image"],
  imageTooManyFiles: ["Chỉ chọn tối đa {maxFiles} tệp mỗi lượt.", "Choose up to {maxFiles} files at a time."],
  imageBatchComplete: ["Đã xử lý {done}/{count} tệp. Xem kết quả từng tệp trong danh sách.", "Processed {done}/{count} files. See each result in the list."],
  imagePaused: ["Đã dừng lượt gửi. Bấm nút gửi để tiếp tục các tệp còn lại.", "Upload paused. Use a send button to continue the remaining files."],
  imageStop: ["Dừng sau tệp này", "Stop after this file"],
  imageContinue: ["Đã kiểm tra, tiếp tục", "Checked, continue"],
  imageWaiting: ["Đang chờ ô chat nhận tệp trước…", "Waiting for the chat to receive the previous file…"],
  imageRemaining: ["Các tệp chưa gửi cần được chọn lại sau khi tải lại trang.", "After reloading, select the remaining files again."],
  imageChat: ["Gắn vào ô chat", "Attach to chat"],
  pickerSend: ["Gắn qua bộ chọn tệp", "Attach via file picker"],
  pickerHint: [
    "Mở bộ chọn đính kèm trên PC và giữ hộp thoại ở trước. Xác nhận trên PC sau khi SyncVoice điền ô Tên tệp.",
    "Open the attachment picker on your PC and keep it in front. Confirm on your PC after SyncVoice fills in the File name field.",
  ],
  pickerNext: [
    "Gắn xong tệp này trên PC, hãy mở lại bộ chọn trước khi tiếp tục.",
    "After attaching this file on your PC, reopen the picker before continuing.",
  ],
  pickerAntigravity: [
    "Để gắn DOCX trong Antigravity, chọn Add Context → Files.",
    "To attach a DOCX in Antigravity, choose Add Context → Files.",
  ],
  imageSave: ["Lưu vào {folder}", "Save to {folder}"],
  imageChatHint: [
    "Đặt con trỏ trong ô chat trên PC. Ảnh được gắn lần lượt; mỗi lần sẽ thay clipboard. Giữ ô chat đó cho đến khi gửi xong.",
    "Focus the chat composer on your PC. Images are attached in order; each replaces the clipboard. Keep that composer focused until finished.",
  ],
  documentChatHint: [
    "Đặt con trỏ trong ô soạn Codex trên PC. Tài liệu được lưu vào thư mục nhận và dán lần lượt. Kiểm tra từng tệp trước khi tiếp tục.",
    "Focus the Codex composer on your PC. Each document is saved to the receiving folder and pasted one at a time. Check each file before continuing.",
  ],
  imageCopy: ["Sao chép ảnh để tự dán", "Copy image for manual paste"],
  imageCheck: ["Kiểm tra lần gửi", "Check upload"],
  imageSending: ["Đang gửi tệp…", "Sending file…"],
  imageChecking: ["Đang kiểm tra…", "Checking…"],
  imageUnknown: [
    "Chưa có xác nhận. Hãy kiểm tra lần gửi này trước khi gửi tiếp.",
    "Still waiting for confirmation. Check this upload before sending again.",
  ],
  imageSessionLost: [
    "Phiên đã ngắt hoặc lượt gửi đã đổi. Kiểm tra ô chat hoặc thư mục trên PC trước khi gửi lại tệp này.",
    "The session ended or the upload changed. Check the chat or folder on your computer before sending this file again.",
  ],
  imageSelectAgain: ["Lần gửi trước chưa hoàn tất. Chọn lại tệp để gửi.", "The previous upload did not finish. Choose the file again."],
  imageRetry: ["Lần gửi trước chưa hoàn tất. Bạn có thể gửi lại tệp.", "The previous upload did not finish. You can send the file again."],
  saved: ["Đã lưu {filename} trong {folder}.", "Saved {filename} in {folder}."],
  paste_requested: ["Đã yêu cầu dán. Hãy kiểm tra tệp trong bản nháp chat.", "Paste requested. Check for the file in your chat draft."],
  documentPasteRequested: [
    "Đã yêu cầu dán {filename}. Kiểm tra bản nháp. Nếu cần, vào menu khay SyncVoice → Mở vị trí tệp vừa nhận để gắn thủ công.",
    "Paste requested for {filename}. Check the draft. To attach it manually, use SyncVoice’s tray menu → Show most recent file in Explorer.",
  ],
  document_ready: [
    "Đã nhận {filename} trong {folder}. Trên PC, vào menu khay SyncVoice → Mở vị trí tệp vừa nhận để gắn vào chat.",
    "Received {filename} in {folder}. On the PC, use SyncVoice’s tray menu → Show most recent file in Explorer to attach it.",
  ],
  documentPasteUncertain: [
    "Kiểm tra {filename} trong bản nháp trước khi gắn lại. Tệp đã lưu trong {folder}.",
    "Check for {filename} in the draft before trying again. The file is saved in {folder}.",
  ],
  picker_filled: [
    "Đã điền {filename} vào bộ chọn trên PC. Kiểm tra tên rồi chọn Mở để gắn tệp.",
    "Filled in {filename} in the picker. Check the name and select Open on your PC.",
  ],
  picker_ready: [
    "Đã lưu {filename} trong {folder}. Dùng menu khay SyncVoice → Mở vị trí tệp vừa nhận để gắn tệp.",
    "Saved {filename} in {folder}. Use SyncVoice’s tray menu → Show most recent file in Explorer to attach it.",
  ],
  picker_unavailable: [
    "Bộ chọn tệp trên PC chưa sẵn sàng. Bạn có thể lưu tệp vào thư mục.",
    "The PC file picker is unavailable. You can save the file to a folder.",
  ],
  paste_uncertain: [
    "Hãy kiểm tra ô chat trước khi tiếp tục. Nếu chưa có ảnh, nhấn Ctrl+V trên PC.",
    "Check your chat draft before continuing. If the image is missing, press Ctrl+V on your PC.",
  ],
  clipboard_ready: ["Ảnh đã vào clipboard. Nhấn Ctrl+V trên PC trước khi tiếp tục ảnh sau.", "Image copied. Press Ctrl+V on your PC before continuing to the next image."],
  focus_changed: [
    "Chưa xác định được ô chat. Đặt lại con trỏ hoặc chọn tự dán.",
    "The chat composer could not be verified. Focus it again or choose manual paste.",
  ],
  clipboard_busy: ["Clipboard đang bận. Chờ một chút rồi gửi lại.", "The clipboard is busy. Wait a moment and try again."],
  clipboard_changed: ["Clipboard vừa thay đổi trên PC. Kiểm tra rồi gửi lại ảnh.", "The clipboard changed on your PC. Check it before trying again."],
  paste_blocked: ["PC chưa dán được ảnh. Thử tự dán hoặc lưu vào thư mục.", "The PC could not paste the image. Try manual paste or save it to a folder."],
  folder_unavailable: ["PC chưa ghi được tệp. Kiểm tra thư mục nhận trên máy tính.", "Could not write the file. Check the receiving folder on your computer."],
  folder_changed: ["Thư mục nhận tệp đã đổi. Xem lại tên thư mục rồi gửi.", "The receiving folder changed. Check the folder name before sending."],
  invalid_image: ["Không đọc được tệp ảnh này. Hãy chọn lại.", "Could not read this image. Choose another file."],
  unsupported_image: ["Chọn JPEG hoặc PNG. Nếu ảnh là HEIC, hãy xuất sang JPEG.", "Choose JPEG or PNG. Export HEIC images as JPEG."],
  image_too_large: ["Ảnh vượt giới hạn {limit} MiB.", "The image exceeds {limit} MiB."],
  image_too_many_pixels: ["Ảnh có độ phân giải quá lớn. Hãy chọn bản nhỏ hơn.", "The resolution is too high. Choose a smaller copy."],
  invalid_document: ["Không đọc được tài liệu. Hãy kiểm tra nội dung và phần mở rộng.", "Could not read the document. Check its contents and extension."],
  unsupported_document: ["Chọn PDF, DOCX, XLSX, PPTX, CSV, TXT hoặc Markdown.", "Choose PDF, DOCX, XLSX, PPTX, CSV, TXT, or Markdown."],
  document_too_large: ["Tài liệu vượt giới hạn {limit} MiB.", "The document exceeds {limit} MiB."],
  documentRemove: ["Bỏ tài liệu", "Remove document"],
  permission_denied: ["PC chưa cấp quyền cho thao tác này.", "The PC has not allowed this action."],
  session_quota: ["Đã đạt hạn mức nhận của điện thoại trong phiên này.", "This phone reached its receiving allowance for this session."],
  disk_reserve: ["PC đã chạm ngưỡng dung lượng dự phòng. Hãy giải phóng bộ nhớ hoặc chọn thư mục khác.", "The PC reached its free-space reserve. Free up space or choose another folder."],
  attachment_blocked: ["Windows đã chặn tài liệu theo chính sách bảo vệ tệp đính kèm.", "Windows blocked the document under its attachment policy."],
  storage_failed: ["PC chưa tạo được tệp tạm. Kiểm tra dung lượng rồi thử lại.", "The PC could not create a temporary file. Check free space and try again."],
  imageProcessing: ["PC đang xử lý tệp. Kiểm tra lại sau ít giây.", "The PC is processing the file. Check again in a few seconds."],
  imageBusy: ["PC đang nhận tệp khác. Chờ một chút rồi gửi lại.", "The PC is receiving another file. Wait a moment and try again."],
};

function imageTransfer({ language, token, unauthorized, refreshSession }) {
  const panel = document.querySelector("#image-settings");
  const picker = document.querySelector("#image-file");
  const documentPicker = document.querySelector("#image-document-file");
  const documentSettings = document.querySelector("#image-document-settings");
  const documentLimit = document.querySelector("#image-document-limit");
  const preview = document.querySelector("#image-preview");
  const list = document.querySelector("#image-queue");
  const count = document.querySelector("#image-count");
  const limit = document.querySelector("#image-limit");
  const chat = document.querySelector("#image-chat");
  const pickerSend = document.querySelector("#image-picker-send");
  const save = document.querySelector("#image-save");
  const hint = document.querySelector("#image-chat-hint");
  const pickerHint = document.querySelector("#image-picker-hint");
  const copy = document.querySelector("#image-copy");
  const check = document.querySelector("#image-check");
  const stop = document.querySelector("#image-stop");
  const next = document.querySelector("#image-continue");
  const status = document.querySelector("#image-status");
  const storageKey = "syncvoice-pending-image";
  const maxFiles = 20;
  // The Windows paste adapter reserves the clipboard for two seconds.
  const pasteInterval = 2200;
  const completed = new Set(["saved", "paste_requested", "clipboard_ready", "document_ready", "picker_filled", "picker_ready"]);
  const allowManual = new Set(["focus_changed", "paste_blocked", "clipboard_busy", "clipboard_changed"]);
  let capabilities = {};
  let kind = "images";
  let activeToken;
  let generation = 0;
  let pending;
  let busy = false;
  let queue = [];
  let nextID = 0;
  let objectURL = "";
  let previewEntry;
  let listKey = "";
  let outcome = {};
  let gate;
  let stopRequested = false;
  let pasteNotBefore = 0;
  let waitTimer;
  let finishWait;
  let activeRequest;

  const ready = (entry) => entry.file && entry.phase !== "done" && entry.phase !== "uncertain";
  const remaining = () => queue.filter(ready);
  const current = () => capabilities[kind];

  function remember(operation) {
    pending = operation;
    try {
      if (operation) sessionStorage.setItem(storageKey, JSON.stringify({ token: activeToken, ...operation }));
      else sessionStorage.removeItem(storageKey);
    } catch {
      // The open page can still check its upload.
    }
  }

  function restore() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey));
      if (saved?.token === (activeToken ?? token()) && Number.isSafeInteger(saved.sequence) && saved.sequence > 0) return saved;
    } catch {
      // Nothing to resume.
    }
    return null;
  }

  function statusText(key, values = {}) {
    const defaults = {
      folder: "", filename: "", count: queue.length, done: queue.filter((entry) => entry.phase === "done").length,
      maxFiles, limit: (current()?.maxBytes || 20 * 2 ** 20) / 2 ** 20,
    };
    return language.text(key).replace(/\{(\w+)\}/g, (_, name) => (values[name] ?? defaults[name] ?? ""));
  }

  function showPreview(entry) {
    if (objectURL) URL.revokeObjectURL(objectURL);
    objectURL = "";
    preview.removeAttribute("src");
    previewEntry = kind === "images" && entry?.file ? entry : undefined;
    if (previewEntry) {
      objectURL = URL.createObjectURL(previewEntry.file);
      preview.src = objectURL;
    }
  }

  function releaseFile(entry) {
    if (previewEntry === entry) showPreview(null);
    entry.file = null;
  }

  function render() {
    const active = current();
    const documents = kind === "documents";
    panel.hidden = !capabilities.images && !capabilities.documents && !queue.length && !outcome.key;
    picker.disabled = !capabilities.images || busy || Boolean(pending);
    documentSettings.hidden = !capabilities.documents;
    documentPicker.disabled = !capabilities.documents || busy || Boolean(pending);
    documentLimit.textContent = statusText("documentLimit", { limit: capabilities.documents?.maxBytes / 2 ** 20 || "" });
    preview.alt = language.text("imagePreview") + (previewEntry ? " · " + previewEntry.name : "");
    preview.hidden = !objectURL;
    limit.textContent = statusText("imageLimit", { limit: capabilities.images?.maxBytes / 2 ** 20 || 20 });
    count.hidden = !queue.length;
    const countText = queue.length ? statusText(documents ? "documentCount" : "imageCount") : "";
    if (count.textContent !== countText) count.textContent = countText;
    list.hidden = !queue.length;
    const key = JSON.stringify([kind, language.english, busy, Boolean(pending), previewEntry?.id,
      queue.map(({ id, phase, key, filename, folder, progress }) => [id, phase, key, filename, folder, progress])]);
    if (listKey !== key) {
      listKey = key;
      list.replaceChildren(...queue.map((entry, index) => {
        const row = document.createElement("li");
        const details = document.createElement("div");
        const name = document.createElement(documents ? "span" : "button");
        name.className = documents ? "document-name" : "image-name";
        name.textContent = (index + 1) + ". " + entry.name;
        if (!documents) {
          name.type = "button";
          name.disabled = !entry.file;
          name.setAttribute("aria-label", language.text("imageView") + " · " + entry.name);
          name.setAttribute("aria-pressed", String(previewEntry === entry));
          name.addEventListener("click", () => { showPreview(entry); render(); });
        }
        const progress = document.createElement("p");
        progress.className = "hint image-result";
        progress.textContent = statusText(entry.key, entry);
        progress.dataset.state = entry.phase === "error" || entry.phase === "uncertain" || entry.phase === "unknown" ? "error" : "ready";
        if (Number.isFinite(entry.progress) && (entry.phase === "sending" || entry.phase === "processing")) progress.textContent += " · " + entry.progress + "%";
        details.append(name, progress);
        if (documents && typeof entry.size === "number") {
          const size = document.createElement("p");
          size.className = "hint image-result";
          size.textContent = documentSize(entry.size);
          details.append(size);
        }
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "reconnect image-remove";
        remove.textContent = language.text(documents ? "documentRemove" : "imageRemove");
        remove.setAttribute("aria-label", remove.textContent + " · " + entry.name);
        remove.disabled = busy || Boolean(pending);
        remove.addEventListener("click", () => {
          if (busy || pending) return;
          if (previewEntry === entry) showPreview(null);
          queue = queue.filter((item) => item !== entry);
          releaseFile(entry);
          outcome = {};
          if (!remaining().length) gate = null;
          render();
        });
        row.append(details, remove);
        return row;
      }));
    }
    chat.hidden = !active?.chat;
    const remainingFiles = remaining();
    const hasRemaining = remainingFiles.length > 0;
    pickerSend.hidden = !active?.picker;
    pickerHint.hidden = pickerSend.hidden;
    const pickerGuide = language.text(gate?.target === "picker" && hasRemaining ? "pickerNext" : "pickerHint");
    const hasWordDocument = documents && remainingFiles.some(({ name }) => /\.docx$/i.test(name));
    pickerHint.textContent = hasWordDocument ? `${pickerGuide} ${language.text("pickerAntigravity")}` : pickerGuide;
    hint.hidden = chat.hidden;
    hint.textContent = language.text(documents ? "documentChatHint" : "imageChatHint");
    save.hidden = !active?.folder;
    save.textContent = statusText("imageSave", { folder: active?.folder });
    copy.hidden = documents || !active?.chat || !allowManual.has(outcome.key);
    chat.disabled = save.disabled = copy.disabled = pickerSend.disabled =
      !hasRemaining || busy || Boolean(pending) || Boolean(gate);
    check.hidden = !pending;
    check.disabled = !active || busy;
    stop.hidden = !busy || queue.length < 2;
    stop.disabled = stopRequested;
    next.hidden = !gate || !hasRemaining;
    next.disabled = !active || busy || Boolean(pending);
    const text = statusText(outcome.key, outcome) + (outcome.reselect ? " " + language.text("imageRemaining") : "");
    if (status.textContent !== text) status.textContent = text;
    status.dataset.state = !outcome.key ? "" : outcome.state || (completed.has(outcome.key) ? "ready" : "error");
  }

  function documentSize(size) {
    if (size < 1024) return size + " B";
    const large = size >= 2 ** 20;
    const unit = large ? "MiB" : "KiB";
    return (size / (large ? 2 ** 20 : 1024)).toLocaleString(language.english ? "en" : "vi", { maximumFractionDigits: 1 }) + " " + unit;
  }

  function queueEntry(file, chosenKind, limits) {
    const documents = chosenKind === "documents";
    const ext = file.name.toLowerCase().match(/\.[^.]+$/)?.[0];
    const typedImage = limits.formats?.includes(file.type);
    const unknownType = !file.type || file.type === "application/octet-stream";
    let key = "imageQueued";
    if (documents ? !limits.formats?.includes(ext) : !typedImage && !(unknownType && /\.(?:jpe?g|png)$/i.test(file.name))) {
      key = documents ? "unsupported_document" : "unsupported_image";
    } else if (file.size > limits.maxBytes) key = documents ? "document_too_large" : "image_too_large";
    else if (!file.size) key = documents ? "invalid_document" : "invalid_image";
    return { id: ++nextID, name: file.name, size: file.size, file: key === "imageQueued" ? file : null,
      phase: key === "imageQueued" ? "queued" : "error", key };
  }

  function choose(input, chosenKind) {
    const limits = capabilities[chosenKind];
    if (!limits || busy || pending) return;
    const chosen = Array.from(input.files || []);
    // Cancelling the picker leaves the existing selection intact.
    if (!chosen.length) return;
    showPreview(null);
    for (const entry of queue) releaseFile(entry);
    queue = [];
    gate = null;
    outcome = {};
    kind = chosenKind;
    input.value = "";
    if (chosen.length > maxFiles) {
      outcome = { key: "imageTooManyFiles" };
    } else {
      queue = chosen.map((file) => queueEntry(file, chosenKind, limits));
      showPreview(remaining()[0]);
      if (!remaining().length) outcome = { key: queue[0].key };
    }
    render();
  }

  function addDocument(file) {
    const limits = capabilities.documents;
    const waiting = remaining();
    if (!limits || busy || pending || (waiting.length && (gate || kind !== "documents"))) return "scanQueueBusy";
    if (waiting.length >= maxFiles) return "imageTooManyFiles";
    const entry = queueEntry(file, "documents", limits);
    if (!entry.file) return entry.key;
    if (!waiting.length) {
      showPreview(null);
      for (const previous of queue) releaseFile(previous);
      queue = [];
      gate = null;
    }
    kind = "documents";
    outcome = {};
    queue.push(entry);
    render();
    return "";
  }

  function cancelWait() {
    clearTimeout(waitTimer);
    finishWait?.(false);
    finishWait = undefined;
  }

  function disconnect() {
    const operation = pending || restore();
    generation++;
    activeRequest?.abort();
    cancelWait();
    if (operation) {
      const entry = queue.find((item) => item.id === operation.id);
      if (entry) {
        entry.phase = "uncertain";
        entry.key = "imageSessionLost";
        releaseFile(entry);
      }
      outcome = { key: "imageSessionLost" };
    }
    remember(null);
    capabilities = {};
    activeToken = undefined;
    gate = null;
    busy = false;
    render();
  }

  async function request(operation, session, body, query = "") {
    const controller = new AbortController();
    activeRequest = controller;
    const path = operation.kind || "images";
    const uploadTimeout = path === "documents" ? 145000 : 90000;
    const timeout = setTimeout(() => controller.abort(), body ? uploadTimeout : 5000);
    try {
      const response = await fetch("/api/" + path + "/" + operation.sequence + query, {
        method: body ? "POST" : "GET", body,
        headers: { Authorization: "Bearer " + session },
        cache: "no-store", credentials: "omit", signal: controller.signal,
      });
      return { status: response.status, data: await response.json() };
    } finally {
      clearTimeout(timeout);
      if (activeRequest === controller) activeRequest = undefined;
    }
  }

  function received(response, entry, checking) {
    if (response.status === 401) {
      unauthorized();
      return false;
    }
    const { result, next, folder, filename, error } = response.data;
    if ((completed.has(result) || result === "paste_uncertain") &&
        (!Number.isSafeInteger(next) || next <= pending.sequence)) throw new Error("Missing image receipt sequence");
    const active = current();
    if (Number.isSafeInteger(next) && next > 0) active.next = Math.max(next, active.next);
    if (result === "processing") {
      entry.phase = "processing";
      entry.key = "imageProcessing";
      outcome = { key: entry.key, state: "ready" };
      return false;
    }
    let key = result;
    switch (result) {
      case "image_conflict": key = "imageSessionLost"; break;
      case "busy": key = "imageBusy"; break;
      case "not_started": key = entry.file ? "imageRetry" : "imageSelectAgain"; break;
      case undefined: if (error === "invalid_request") key = kind === "documents" ? "invalid_document" : "invalid_image"; break;
    }
    if (!language.text(key) || (checking && response.status >= 500)) throw new Error("Unknown image result");
    const operation = pending;
    const documentChat = kind === "documents" && operation.target === "chat";
    if (documentChat && result === "paste_requested") key = "documentPasteRequested";
    if (documentChat && result === "paste_uncertain") key = "documentPasteUncertain";
    remember(null);
    entry.key = key;
    entry.folder = folder;
    entry.filename = filename;
    entry.phase = completed.has(result) ? "done" : result === "paste_uncertain" || result === "image_conflict" ? "uncertain" : "error";
    outcome = { key, folder, filename, state: completed.has(result) ? "ready" : undefined,
      reselect: !entry.file && operation?.remaining > 0 };
    if (entry.phase === "done" || entry.phase === "uncertain") releaseFile(entry);
    if (result === "paste_requested" || result === "paste_uncertain") pasteNotBefore = Date.now() + pasteInterval;
    if (result === "clipboard_ready" || result === "paste_uncertain") gate = { target: "chat", manual: operation?.manual === true };
    if (documentChat && completed.has(result)) gate = { target: "chat", manual: false };
    if (operation.target === "picker" && completed.has(result)) gate = { target: "picker", manual: false };
    if (result === "folder_changed") void refreshSession();
    return !documentChat && (result === "saved" || result === "paste_requested");
  }

  async function sendParts(entry, operation, epoch) {
    const session = activeToken;
    const file = entry.file;
    const chunkBytes = current().chunkBytes;
    if (!(chunkBytes > 0)) throw new Error("Chunked upload unavailable");
    const base = "/api/" + operation.kind + "/" + operation.sequence + "/parts";
    const controller = new AbortController();
    activeRequest = controller;
    async function call(path, method, body, type) {
      if (session !== activeToken || epoch !== generation) throw new Error("Session changed");
      const timeout = setTimeout(() => controller.abort(), 45000);
      try {
        const response = await fetch(path, {method, body, credentials:"omit",cache:"no-store",signal:controller.signal,
          headers:{Authorization:"Bearer " + session, "Content-Type":type}});
        return {status:response.status,data:await response.json()};
      } finally { clearTimeout(timeout); }
    }
    try {
      if (!entry.digest) {
        // Safari does not expose SubtleCrypto on the local HTTP page.
        const digest = window.sha256.create();
        for (let start = 0; start < file.size; start += chunkBytes) {
          digest.update(new Uint8Array(await file.slice(start, start + chunkBytes).arrayBuffer()));
        }
        entry.digest = digest.hex();
      }
      let result = await call(base + operation.query, "POST", JSON.stringify({name:file.name,size:file.size,digest:entry.digest}), "application/json");
      if (result.data.result !== "partial") return result;
      const path = base + "/" + encodeURIComponent(result.data.id);
      let offset = result.data.offset;
      if (!Number.isSafeInteger(offset) || offset<0 || offset>file.size) throw new Error("Invalid offset");
      while (offset < file.size) {
        const end = Math.min(offset + chunkBytes,file.size);
        result = await call(path+"?offset="+offset,"PATCH",file.slice(offset,end),"application/octet-stream");
        if (result.data.result !== "partial") return result;
        if (result.data.offset !== end) throw new Error("Upload position changed");
        offset = end;
        entry.progress = Math.floor(100*offset/file.size);
        render();
      }
      return await call(path+"/finish","POST",undefined,"application/json");
    } finally { if (activeRequest === controller) activeRequest = undefined; }
  }

  async function transfer(entry, body, query, epoch) {
    entry.phase = body ? "sending" : "processing";
    entry.key = body ? "imageSending" : "imageChecking";
    outcome = { key: entry.key, state: "ready" };
    render();
    try {
      const response = pending.chunked && entry.file ? await sendParts(entry,pending,epoch) : await request(pending, activeToken, body, query);
      return generation === epoch && received(response, entry, !body);
    } catch {
      if (generation === epoch) {
        entry.phase = "unknown";
        entry.key = "imageUnknown";
        outcome = { key: entry.key };
      }
      return false;
    }
  }

  async function waitForPaste() {
    const delay = pasteNotBefore - Date.now();
    if (delay <= 0) return true;
    outcome = { key: "imageWaiting", state: "ready" };
    render();
    return new Promise((resolve) => {
      finishWait = resolve;
      waitTimer = setTimeout(() => { finishWait = undefined; resolve(true); }, delay);
    });
  }

  async function send(target, manual = false, folderRevision = current()?.folderRevision) {
    const active = current();
    if (!active || pending || busy || gate || !remaining().length) return;
    if ((target === "chat" && !active.chat) || (target === "folder" && !active.folder) ||
        (target === "picker" && !active.picker)) return;
    const documents = kind === "documents";
    const oneFileAtATime = target === "picker" || (documents && target === "chat");
    const epoch = generation;
    const entries = oneFileAtATime ? remaining().slice(0, 1) : remaining();
    busy = true;
    stopRequested = false;
    let finished = true;
    try {
      for (const entry of entries) {
        if (generation !== epoch || !current() || stopRequested) { finished = false; break; }
        if (target === "chat" && !await waitForPaste()) { finished = false; break; }
        if (generation !== epoch || stopRequested) { finished = false; break; }
        const body = new FormData();
        body.append("file", entry.file);
        let query = "?target=" + target;
        if (manual) query += "&paste=manual";
        if (documents || target !== "chat") query += "&folderRevision=" + folderRevision;
        remember({ sequence: current().next, kind, id: entry.id, name: entry.name, target, manual, folderRevision,
          query, chunked: Boolean(active.chunkBytes > 0 && entry.file.size > active.chunkBytes && window.sha256), remaining: remaining().length - 1, autoContinue: !oneFileAtATime });
        if (!await transfer(entry, body, query, epoch)) { finished = false; break; }
      }
      if (generation === epoch && finished && queue.length > 1) outcome = { key: "imageBatchComplete", state: "ready" };
      else if (generation === epoch && stopRequested && !pending && !gate && remaining().length) outcome = { key: "imagePaused", state: "ready" };
    } finally {
      if (generation === epoch) { busy = false; render(); }
    }
  }

  async function checkPending() {
    if (!pending || !current() || busy) return;
    const epoch = generation;
    const operation = pending;
    let entry = queue.find((item) => item.id === operation.id);
    if (!entry) {
      entry = { id: ++nextID, name: operation.name || language.text("imagePreview"), file: null, phase: "unknown", key: "imageUnknown" };
      queue.push(entry);
      operation.id = entry.id;
    }
    busy = true;
    let advance = false;
    try {
      advance = await transfer(entry, undefined, "", epoch);
    } finally {
      if (generation === epoch) { busy = false; render(); }
    }
    if (generation === epoch && advance && operation.autoContinue && !stopRequested && remaining().length) {
      await send(operation.target, operation.manual, operation.folderRevision);
    }
  }

  function update(imageInfo, documentInfo) {
    const newToken = token();
    const newSession = activeToken !== newToken;
    if (newSession && activeToken !== undefined) disconnect();
    if (newSession) { generation++; cancelWait(); activeRequest?.abort(); busy = false; }
    activeToken = newToken;
    const synchronize = (info, prior) => info ? {
      ...info, next: newSession ? info.next : Math.max(info.next, prior?.next || 0),
    } : null;
    capabilities = { images: synchronize(imageInfo, capabilities.images), documents: synchronize(documentInfo, capabilities.documents) };
    if (newSession) {
      pending = restore();
      if (pending) kind = pending.kind === "documents" ? "documents" : "images";
      else if (!queue.length) kind = imageInfo ? "images" : "documents";
      if (pending && current()) void checkPending();
    } else if (pending?.chunked && current() && !busy && queue.some(item => item.id===pending.id && item.file)) {
      void checkPending();
    }
    render();
  }

  picker.addEventListener("change", () => choose(picker, "images"));
  documentPicker.addEventListener("change", () => choose(documentPicker, "documents"));
  chat.addEventListener("click", () => send("chat"));
  pickerSend.addEventListener("click", () => send("picker"));
  save.addEventListener("click", () => send("folder"));
  copy.addEventListener("click", () => send("chat", true));
  check.addEventListener("click", checkPending);
  next.addEventListener("click", () => {
    if (!gate || busy || pending || !current()) return;
    const action = gate;
    gate = null;
    return send(action.target, action.manual);
  });
  stop.addEventListener("click", () => {
    stopRequested = true;
    if (pending) remember({ ...pending, autoContinue: false });
    cancelWait();
    render();
  });
  language.onChange(render);
  return { update, disconnect, addDocument };
}
