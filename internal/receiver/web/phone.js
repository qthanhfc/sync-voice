"use strict";

const draft = document.querySelector("#draft");
const sendButton = document.querySelector("#send");
const reconnectButton = document.querySelector("#reconnect");
const connection = document.querySelector("#connection");
const message = document.querySelector("#message");
const storageKey = "syncvoice-session";

let token = storedToken();
let nextSequence = 1;
let pending = null;
let connected = false;
let checking = false;
let sending = false;
let composing = false;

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

function newToken() {
  // getRandomValues is available on the local HTTP page as well as HTTPS.
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_");
}

function renderForm() {
  draft.readOnly = sending || pending !== null;
  sendButton.disabled = !connected || checking || sending || composing || !draft.value.trim();
  sendButton.textContent = sending ? "Đang gửi…" : pending ? "Gửi lại" : "Gửi";
  reconnectButton.disabled = checking;
}

function showConnection(text, state, retry = false) {
  if (connection.textContent !== text) connection.textContent = text;
  connection.dataset.state = state;
  reconnectButton.hidden = !retry;
}

function showMessage(text, state = "") {
  message.textContent = text;
  message.dataset.state = state;
}

function forgetSession() {
  connected = false;
  saveToken("");
  if (pending) {
    pending = null;
    showMessage("Phiên đã ngắt khi đang gửi. Hãy kiểm tra ô trên máy tính trước khi gửi lại.", "error");
  }
}

async function request(path, payload) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  const headers = {};
  if (token) headers.Authorization = "Bearer " + token;
  if (payload) headers["Content-Type"] = "application/json";
  try {
    const response = await fetch(path, {
      method: payload ? "POST" : "GET",
      body: payload ? JSON.stringify(payload) : undefined,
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

async function connect() {
  if (checking || sending) return;
  checking = true;
  renderForm();
  try {
    const code = location.hash.slice(1);
    let result = token ? await request("/api/session") : null;
    if (!result || result.status === 401) {
      forgetSession();
      if (!/^[A-Za-z0-9_-]{22}$/.test(code)) {
        showConnection("Mở Ghép đôi trên máy tính rồi quét mã QR.", "");
        return;
      }
      saveToken(newToken());
      result = await request("/api/pair", { code, token });
    }

    if (result.status === 410) {
      forgetSession();
      showConnection("Mã QR đã dùng hoặc hết hạn. Tạo mã mới trên máy tính rồi quét lại.", "error");
      return;
    }
    if (result.status !== 200) throw new Error("Connection check failed");

    connected = true;
    if (!pending) nextSequence = result.data.next;
    showConnection("Đã kết nối · " + result.data.name + " · " + result.data.device, "ready");
    if (code) history.replaceState(null, "", "/");
  } catch {
    showConnection("Chưa liên lạc được với máy tính. Kiểm tra Wi-Fi.", "error", true);
  } finally {
    checking = false;
    renderForm();
  }
}

async function send() {
  if (sendButton.disabled) return;
  pending ??= { sequence: nextSequence, text: draft.value };
  sending = true;
  renderForm();
  showMessage("");
  try {
    const { status, data } = await request("/api/send", pending);
    if (status === 401) {
      forgetSession();
      showConnection("Đã ngắt kết nối. Quét mã QR mới trên máy tính.", "error");
      return;
    }
    if (status === 400) {
      pending = null;
      showMessage("Nội dung cần có chữ hoặc ký hiệu và tối đa 2.000 ký tự.", "error");
      return;
    }
    if (status !== 200 && status !== 409) throw new Error("Send outcome unknown");

    pending = null;
    nextSequence = data.next;
    switch (data.result) {
      case "sent":
        draft.value = "";
        showMessage("Đã gửi tới máy tính.", "ready");
        break;
      case "no_focus":
        showMessage("Bấm vào ô muốn nhập trên máy tính, thả các phím đang giữ rồi chạm Gửi.", "error");
        break;
      case "blocked":
        showMessage("Máy tính chưa nhận được chữ. Kiểm tra quyền hoặc trạng thái nhập liệu của SyncVoice.", "error");
        break;
      default:
        showMessage("Máy tính có thể đã chèn một phần. Hãy kiểm tra ô trước khi gửi tiếp.", "error");
    }
  } catch {
    showMessage("Chưa xác nhận được. Kiểm tra ô trên máy tính rồi chạm Gửi lại để xác nhận đoạn đang chờ.", "error");
  } finally {
    sending = false;
    renderForm();
  }
}

draft.addEventListener("input", () => {
  if (!pending) showMessage("");
  renderForm();
});
draft.addEventListener("compositionstart", () => {
  composing = true;
  renderForm();
});
draft.addEventListener("compositionend", () => {
  composing = false;
  renderForm();
});
sendButton.addEventListener("click", send);
reconnectButton.addEventListener("click", connect);
window.addEventListener("online", connect);
window.addEventListener("hashchange", connect);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) connect();
});
setInterval(() => {
  if (!document.hidden && connected) connect();
}, 8000);
connect();
