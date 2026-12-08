"use strict";

const notice = document.querySelector("#notice");
const controls = document.querySelector("#controls");
const network = document.querySelector("#network");
const pair = document.querySelector("#pair");
const qr = document.querySelector("#qr");
const help = document.querySelector("#pairing-help");
const devices = document.querySelector("#devices");
const empty = document.querySelector("#empty");
const keyboard = document.querySelector("#keyboard-status");
const enable = document.querySelector("#enable");
const quit = document.querySelector("#quit");
const outputLanguage = document.querySelector("#output-language");
const outputHint = document.querySelector("#output-hint");
const imageFolderForm = document.querySelector("#image-folder-form");
const imageFolder = document.querySelector("#image-folder");
const imageFolderStatus = document.querySelector("#image-folder-status");
const saveImageFolder = document.querySelector("#save-image-folder");
const renameDialog = document.querySelector("#rename-dialog");
const renameForm = document.querySelector("#rename-form");
const deviceName = document.querySelector("#device-name");
const renameError = document.querySelector("#rename-error");
const cancelRename = document.querySelector("#cancel-rename");
const saveName = document.querySelector("#save-name");
const versionStatus = document.querySelector("#version-status");
const updatePanel = document.querySelector("#update-panel");
const updateMessage = document.querySelector("#update-message");
const updateChanges = document.querySelector("#update-changes");
const updateDownload = document.querySelector("#update-download");
const language = pageLanguage({
  quit: ["Thoát", "Quit"],
  updateTitle: ["Có phiên bản mới", "Update available"],
  updateChanges: ["Xem thay đổi", "View changes"],
  updateDownload: ["Tải cập nhật", "Download update"],
  updateManual: ["Tải bản mới, thoát SyncVoice rồi thay bản cũ và mở lại.", "Download the update, quit SyncVoice, replace the old version and reopen it."],
  updateAvailable: ["Đã có SyncVoice {version}.", "SyncVoice {version} is available."],
  updateRunning: ["Đang dùng SyncVoice {version}.", "Running SyncVoice {version}."],
  updateChecking: ["SyncVoice {version} · Đang kiểm tra phiên bản…", "SyncVoice {version} · Checking for updates…"],
  updateCurrent: ["SyncVoice {version} · Chưa có bản cập nhật mới.", "SyncVoice {version} · No newer update available."],
  updateUnavailable: ["SyncVoice {version} · Chưa kiểm tra được bản mới. Sẽ thử lại khi mở ứng dụng.", "SyncVoice {version} · Could not check for updates. Will retry next launch."],
  updateDevelopment: ["SyncVoice · Bản phát triển", "SyncVoice · Development build"],
  connecting: ["Đang kết nối với SyncVoice…", "Connecting to SyncVoice…"],
  pairing: ["Ghép đôi điện thoại", "Pair a phone"],
  network: ["Mạng máy tính", "Computer network"],
  createQR: ["Tạo mã QR", "Create QR code"],
  qrAlt: ["Mã QR ghép đôi", "Pairing QR code"],
  scanQR: [
    "Dùng camera điện thoại quét mã. Mỗi mã dùng một lần trong hai phút.",
    "Scan the code with your phone camera. Each code can be used once within two minutes.",
  ],
  nextQR: ["Bấm Tạo mã QR để ghép đôi điện thoại tiếp theo.", "Click Create QR code to pair another phone."],
  connectNetwork: [
    "Kết nối máy tính vào mạng nội bộ rồi bấm Tạo mã QR.",
    "Connect this computer to your local network, then click Create QR code.",
  ],
  privacy: ["Kết nối điện thoại và máy tính vào cùng mạng Wi-Fi hoặc mạng nội bộ tin cậy.", "Connect your phone and computer to the same trusted local network."],
  pairedPhones: ["Điện thoại đã ghép đôi", "Paired phones"],
  noPhones: ["Chưa có điện thoại nào.", "No phones paired."],
  typingHint: [
    "Đặt con trỏ vào ô bạn muốn nhập trên máy tính trước khi chạm Gửi trên điện thoại.",
    "Place the text cursor in the destination field before tapping Send on your phone.",
  ],
  disconnect: ["Ngắt kết nối", "Disconnect"],
  rename: ["Đổi tên", "Rename"],
  renamePhone: ["Đổi tên điện thoại", "Rename phone"],
  phoneName: ["Tên điện thoại", "Phone name"],
  cancel: ["Hủy", "Cancel"],
  save: ["Lưu", "Save"],
  typing: ["Nhập liệu trên máy tính", "Typing on this computer"],
  allowTyping: ["Cho phép nhập liệu", "Allow typing"],
  outputLanguage: ["Ngôn ngữ đầu ra", "Output language"],
  outputOriginal: ["Giữ nguyên", "Original"],
  outputOffline: [
    "Đang chờ LibreTranslate tại {address}.",
    "Waiting for LibreTranslate at {address}.",
  ],
  outputNoModels: ["Nạp mô hình dịch trong LibreTranslate.", "Load translation models in LibreTranslate."],
  outputMissing: ["Nạp lại mô hình cho ngôn ngữ đã chọn.", "Reload the model for the selected language."],
  outputUnavailable: [" · Chưa sẵn sàng", " · Unavailable"],
  invalidOutputLanguage: ["Chọn một ngôn ngữ đầu ra đang có.", "Select an available output language."],
  imageFolder: ["Thư mục nhận tệp", "Receiving folder"],
  imageFolderPath: ["Đường dẫn thư mục trên máy tính", "Folder path on this computer"],
  invalidImageFolder: ["Chọn đường dẫn tuyệt đối tới một thư mục đang có.", "Enter an absolute path to an existing folder."],
  imageFolderSaved: ["Đã lưu thư mục nhận tệp.", "Receiving folder saved."],
  openPanel: [
    "Mở lại SyncVoice để vào bảng điều khiển. Nếu chạy từ Terminal, dùng địa chỉ SyncVoice in ra.",
    "Open SyncVoice again to access the control panel. If you launched it from Terminal, use the address it printed.",
  ],
  requestFailed: ["Yêu cầu chưa hoàn tất. Hãy thử lại.", "The request could not be completed. Try again."],
  networkInUse: [
    "Ngắt các điện thoại đang ghép đôi trước khi đổi mạng.",
    "Disconnect the paired phones before switching networks.",
  ],
  networkRequired: [
    "Hãy kết nối máy tính vào mạng nội bộ rồi tạo mã mới.",
    "Connect this computer to your local network and create a new code.",
  ],
  networkChanged: ["Địa chỉ mạng đã đổi. Hãy chọn lại mạng.", "The network address has changed. Select the network again."],
  siteTLSInvalid: ["Không đọc được cấu hình HTTPS của PC.", "The HTTPS configuration on this PC could not be read."],
  networkUnavailable: [
    "Không mở được kết nối LAN. Hãy chọn lại mạng.",
    "Could not open the local network connection. Select the network again.",
  ],
  qrFailed: ["Không tạo được mã QR. Hãy thử lại.", "Could not create the QR code. Try again."],
  invalidName: ["Nhập tên trên một dòng, tối đa 40 ký tự.", "Enter a name on one line, up to 40 characters."],
  deviceMissing: ["Điện thoại này đã ngắt kết nối.", "This phone has disconnected."],
  stopped: ["SyncVoice đã thoát.", "SyncVoice has quit."],
});

const storageKey = "syncvoice-desktop";
const fragment = location.hash.slice(1);
let token = fragment;
try {
  if (fragment) sessionStorage.setItem(storageKey, fragment);
  else token = sessionStorage.getItem(storageKey) || "";
} catch {
  // The active page can keep its authorization in memory.
}

let working = false;
let stopped = false;
let networksShown = "";
let devicesShown = "";
let outputShown = "";
let refreshController;
let currentState;
let noticeKey = "connecting";
let renameTarget;
let imageFolderKey = "";
let imageFolderShown;

async function request(path, body, signal) {
  const headers = { Authorization: "Bearer " + token };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(path, {
    method: body === undefined ? "GET" : "POST",
    body: body === undefined ? undefined : JSON.stringify(body),
    headers,
    cache: "no-store",
    credentials: "omit",
    signal,
  });
  if (response.status === 401) throw new Error("openPanel");
  if (!response.ok) {
    if (response.headers.get("Content-Type")?.includes("application/json")) {
      throw new Error((await response.json()).error);
    }
    throw new Error("requestFailed");
  }
  if (response.status !== 204) return response.json();
}

function errorText(key) {
  return language.text(key) || language.text("requestFailed");
}

function showNotice(key) {
  noticeKey = key;
  notice.textContent = key ? errorText(key) : "";
}

function render(state) {
  currentState = state;
  renderUpdate(state.update);
  const options = state.networks || [];
  const connected = state.devices || [];
  const networkKey = JSON.stringify(options);
  if (networkKey !== networksShown) {
    networksShown = networkKey;
    network.replaceChildren(...options.map(({ ip, label }) => new Option(label, ip)));
  }
  if (options.some(({ ip }) => ip === state.selected)) network.value = state.selected;
  network.disabled = connected.length > 0 || !options.length;

  if (state.qr) {
    if (qr.getAttribute("src") !== state.qr) qr.setAttribute("src", state.qr);
  } else {
    qr.removeAttribute("src");
  }
  qr.hidden = !state.qr;
  qr.alt = language.text("qrAlt");
  help.textContent = language.text(state.qr ? "scanQR" : options.length ? "nextQR" : "connectNetwork");

  const deviceKey = JSON.stringify([state.generation, language.english, connected, state.access]);
  if (deviceKey !== devicesShown) {
    devicesShown = deviceKey;
    devices.replaceChildren(...connected.map(({ ID, Label, LabelEN }) => {
      const label = (language.english && LabelEN) || Label;
      const item = document.createElement("li");
      const name = document.createElement("span");
      const actions = document.createElement("div");
      name.textContent = label;
      actions.className = "actions";
      const rename = document.createElement("button");
      rename.type = "button";
      rename.className = "secondary";
      rename.textContent = language.text("rename");
      rename.setAttribute("aria-label", rename.textContent + " · " + label);
      rename.addEventListener("click", () => openRename(ID, state.generation, label));
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "secondary";
      remove.textContent = language.text("disconnect");
      remove.setAttribute("aria-label", remove.textContent + " · " + label);
      remove.addEventListener("click", () => action("/api/disconnect", { id: ID }));
      actions.append(rename, remove);
      if (state.access && state.access[ID] !== undefined) {
        const scope = document.createElement("select");
        scope.setAttribute("aria-label", (language.english ? "Phone permissions" : "Quyền điện thoại") + " · " + label);
        for (const [value,vi,en] of [[0,"Tạm khóa","Paused"],[2,"Chỉ gửi tệp vào thư mục","Files to folder only"],[4,"Chỉ nhập liệu","Text input only"],[6,"Nhập liệu và gửi tệp","Text and files"]]) scope.append(new Option(language.english ? en : vi,String(value)));
        scope.value = String(state.access[ID]);
        scope.addEventListener("change",()=>action("/api/access",{id:ID,generation:state.generation,access:Number(scope.value)}));
        actions.append(scope);
      }
      item.append(name, actions);
      return item;
    }));
  }
  empty.hidden = connected.length > 0;
  const keyboardMessage = state.keyboard.message[language.english ? "en" : "vi"];
  if (keyboard.textContent !== keyboardMessage) keyboard.textContent = keyboardMessage;
  enable.hidden = !state.canEnable || state.keyboard.ready;
  renderOutput(state);
  if (imageFolderShown !== state.imageFolder) {
    imageFolderShown = state.imageFolder;
    imageFolder.value = state.imageFolder || "";
  }
  controls.hidden = false;
  quit.disabled = false;
}

function renderUpdate(update) {
  const messages = {
    checking: "updateChecking", current: "updateCurrent", unavailable: "updateUnavailable",
    development: "updateDevelopment", available: "updateRunning",
  };
  const key = messages[update?.state];
  versionStatus.textContent = key ? language.text(key).replace("{version}", update.currentVersion) : "";
  versionStatus.hidden = !key;
  const available = update?.state === "available" && update.releaseUrl && update.downloadUrl;
  updatePanel.hidden = !available;
  if (available) {
    updateMessage.textContent = language.text("updateAvailable").replace("{version}", update.latestVersion);
    updateChanges.setAttribute("href", update.releaseUrl);
    updateDownload.setAttribute("href", update.downloadUrl);
  } else {
    updateMessage.textContent = "";
    updateChanges.removeAttribute("href");
    updateDownload.removeAttribute("href");
  }
}

function renderOutput(state) {
  const options = state.outputOptions || [];
  const key = JSON.stringify([language.english, options]);
  if (outputShown !== key) {
    outputShown = key;
    outputLanguage.replaceChildren(
      new Option(language.text("outputOriginal"), "original"),
      ...options.map(({ code, name, nameVi, unavailable }) => {
        let label = (!language.english && nameVi) || name;
        if (unavailable) label += language.text("outputUnavailable");
        const option = new Option(label, code);
        option.disabled = Boolean(unavailable);
        return option;
      }),
    );
  }
  outputLanguage.value = state.outputLanguage;
  let hint = "";
  if (!state.translationOnline) hint = "outputOffline";
  else if (options.some(({ unavailable }) => unavailable)) hint = "outputMissing";
  else if (options.length === 0) hint = "outputNoModels";
  const text = language.text(hint).replace("{address}", state.translationAddress);
  if (outputHint.textContent !== text) outputHint.textContent = text;
  outputHint.hidden = !hint;
}

async function refresh() {
  if (working || stopped || refreshController) return;
  const controller = new AbortController();
  refreshController = controller;
  try {
    const state = await request("/api/state", undefined, controller.signal);
    if (controller.signal.aborted) return;
    render(state);
    if (noticeKey === "connecting" || noticeKey === "requestFailed") showNotice("");
    if (fragment && location.hash) history.replaceState(null, "", "/");
  } catch (error) {
    if (!controller.signal.aborted) showNotice(error.message);
  } finally {
    refreshController = undefined;
  }
}

async function action(path, body = {}, onError = showNotice) {
  if (working || stopped) return false;
  working = true;
  refreshController?.abort();
  pair.disabled = true;
  enable.disabled = true;
  outputLanguage.disabled = true;
  quit.disabled = true;
  showNotice("");
  try {
    await request(path, body);
    if (path === "/api/quit") {
      stopped = true;
      controls.hidden = true;
      showNotice("stopped");
      return true;
    }
    render(await request("/api/state"));
    return true;
  } catch (error) {
    onError(error.message);
    return false;
  } finally {
    working = false;
    pair.disabled = false;
    enable.disabled = false;
    outputLanguage.disabled = stopped;
    quit.disabled = stopped;
  }
}

function openRename(id, generation, name) {
  renameTarget = { id, generation };
  renameError.textContent = "";
  deviceName.value = name;
  renameDialog.showModal();
  deviceName.select();
}

renameForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (working) return;
  renameError.textContent = "";
  saveName.disabled = true;
  const saved = await action("/api/rename", { ...renameTarget, name: deviceName.value }, (key) => {
    renameError.textContent = errorText(key);
  });
  saveName.disabled = false;
  if (saved) renameDialog.close();
});
cancelRename.addEventListener("click", () => renameDialog.close());
imageFolderForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (working) return;
  saveImageFolder.disabled = true;
  imageFolderKey = "";
  imageFolderStatus.textContent = "";
  const saved = await action("/api/image-folder", { path: imageFolder.value }, (key) => {
    imageFolderKey = key;
  });
  if (saved) {
    imageFolder.value = currentState.imageFolder;
    imageFolderKey = "imageFolderSaved";
  }
  imageFolderStatus.textContent = errorText(imageFolderKey);
  saveImageFolder.disabled = false;
});
pair.addEventListener("click", () => action("/api/pair", { ip: "" }));
network.addEventListener("change", () => action("/api/pair", { ip: network.value }));
enable.addEventListener("click", () => action("/api/enable"));
outputLanguage.addEventListener("change", async () => {
  if (!await action("/api/output-language", { language: outputLanguage.value })) {
    outputLanguage.value = currentState.outputLanguage;
  }
});
quit.addEventListener("click", () => action("/api/quit"));
language.onChange(() => {
  showNotice(noticeKey);
  imageFolderStatus.textContent = imageFolderKey ? errorText(imageFolderKey) : "";
  if (currentState && !stopped) render(currentState);
});

if (token) {
  showNotice("connecting");
  refresh();
  setInterval(() => { if (!document.hidden) refresh(); }, 2000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
} else {
  showNotice("openPanel");
}
