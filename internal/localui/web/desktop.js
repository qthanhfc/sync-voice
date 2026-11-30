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
let refreshController;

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
  if (response.status === 401) throw new Error("Mở bảng điều khiển từ địa chỉ SyncVoice in trong Terminal.");
  if (response.status === 409) throw new Error((await response.json()).error);
  if (!response.ok) throw new Error("Yêu cầu chưa hoàn tất. Hãy thử lại.");
  if (response.status !== 204) return response.json();
}

function render(state) {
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
  if (state.qr) help.textContent = "Dùng camera điện thoại quét mã. Mỗi mã dùng một lần trong hai phút.";
  else if (options.length) help.textContent = "Bấm Tạo mã QR để ghép đôi điện thoại tiếp theo.";
  else help.textContent = "Kết nối máy tính vào mạng nội bộ rồi bấm Tạo mã QR.";

  const deviceKey = JSON.stringify(connected);
  if (deviceKey !== devicesShown) {
    devicesShown = deviceKey;
    devices.replaceChildren(...connected.map(({ ID, Label }) => {
      const item = document.createElement("li");
      const name = document.createElement("span");
      const remove = document.createElement("button");
      name.textContent = Label;
      remove.type = "button";
      remove.className = "secondary";
      remove.textContent = "Ngắt kết nối";
      remove.setAttribute("aria-label", "Ngắt kết nối " + Label);
      remove.addEventListener("click", () => action("/api/disconnect", { id: ID }));
      item.append(name, remove);
      return item;
    }));
  }
  empty.hidden = connected.length > 0;
  if (keyboard.textContent !== state.keyboard.message) keyboard.textContent = state.keyboard.message;
  enable.hidden = !state.canEnable || state.keyboard.ready;
  controls.hidden = false;
  quit.disabled = false;
}

async function refresh() {
  if (working || stopped || refreshController) return;
  const controller = new AbortController();
  refreshController = controller;
  try {
    const state = await request("/api/state", undefined, controller.signal);
    if (controller.signal.aborted) return;
    render(state);
    if (fragment && location.hash) history.replaceState(null, "", "/");
  } catch (error) {
    if (!controller.signal.aborted) notice.textContent = error.message;
  } finally {
    refreshController = undefined;
  }
}

async function action(path, body = {}) {
  if (working || stopped) return;
  working = true;
  refreshController?.abort();
  pair.disabled = true;
  enable.disabled = true;
  quit.disabled = true;
  notice.textContent = "";
  try {
    await request(path, body);
    if (path === "/api/quit") {
      stopped = true;
      controls.hidden = true;
      notice.textContent = "SyncVoice đã thoát.";
      return;
    }
    render(await request("/api/state"));
  } catch (error) {
    notice.textContent = error.message;
  } finally {
    working = false;
    pair.disabled = false;
    enable.disabled = false;
    quit.disabled = stopped;
  }
}

pair.addEventListener("click", () => action("/api/pair", { ip: "" }));
network.addEventListener("change", () => action("/api/pair", { ip: network.value }));
enable.addEventListener("click", () => action("/api/enable"));
quit.addEventListener("click", () => action("/api/quit"));

if (token) {
  notice.textContent = "";
  refresh();
  setInterval(() => { if (!document.hidden) refresh(); }, 2000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
} else {
  notice.textContent = "Mở bảng điều khiển từ địa chỉ SyncVoice in trong Terminal.";
}
