import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { webcrypto } from "node:crypto";

const scripts = ["../../locale/language.js", "./vocabulary.js", "./cleanup.js", "./quickedit.js", "./quickedit-ui.js", "./phone.js"]
  .map((path) => readFileSync(new URL(path, import.meta.url), "utf8")).join("\n");
const markup = readFileSync(new URL("./index.html", import.meta.url), "utf8");
const token = "q".repeat(32);

function pairedStorage() {
  return new Map([["syncvoice-session", token]]);
}

function element() {
  const listeners = new Map();
  return {
    value: "",
    maxLength: 2000,
    dataset: {},
    children: [],
    setAttribute(name, value) { this[name] = value; },
    replaceChildren(...children) { this.children = children; },
    append(child) { this.children.push(child); },
    addEventListener(type, listener) {
      listeners.set(type, [...(listeners.get(type) ?? []), listener]);
    },
    dispatch(type) {
      let result;
      for (const listener of listeners.get(type)) result = listener();
      return result;
    },
  };
}

function loadPhone(fetch, storage, preferences = new Map(), browser = {}) {
  const elements = Object.fromEntries(
    ["draft", "send", "reconnect", "connection", "message", "language", "content-label",
      "cleanup-enabled",
      "vocabulary-review", "vocabulary-preview", "vocabulary-limit", "vocabulary-apply",
      "vocabulary-undo", "vocabulary-entries", "vocabulary-save", "vocabulary-status",
      "share-setup", "share-prepare", "share-settings", "share-android", "share-iphone",
      "share-status", "share-link", "share-url", "share-auth",
      "quickedit-command", "quickedit-preview", "quickedit-occurrence", "quickedit-review",
      "quickedit-text", "quickedit-apply", "quickedit-status", "recent-panel", "recent-text",
      "recent-hint", "recent-restore", "recent-undo", "recent-update", "recent-retry",
    ].map((id) => [id, element()]),
  );
  const documentElement = { lang: "vi" };
  const translated = [...markup.matchAll(/data-text="([^"]+)"/g)].map(([, key]) => {
    const label = key === "content" ? elements["content-label"] : element();
    label.dataset.text = key;
    return label;
  });
  const editLabels = [...markup.matchAll(/data-edit-text="([^"]+)"/g)].map(([, key]) => {
    const label = element();
    label.dataset.editText = key;
    return label;
  });
  let checkConnection;
  const ready = runInNewContext(scripts, {
    document: {
      documentElement,
      querySelector: (selector) => elements[selector.slice(1)],
      querySelectorAll: (selector) => selector === "[data-text]" ? translated : selector === "[data-edit-text]" ? editLabels : [],
      createElement: element,
      addEventListener() {},
      hidden: false,
    },
    window: { addEventListener() {} },
    location: { hash: browser.hash ?? "" },
    history: { replaceState() {} },
    navigator: { userAgent: "", platform: "", maxTouchPoints: 0, ...browser },
    sessionStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: (key) => storage.delete(key),
    },
    localStorage: {
      getItem: (key) => preferences.get(key) ?? null,
      setItem: (key, value) => preferences.set(key, value),
    },
    fetch,
    AbortController,
    crypto: webcrypto,
    btoa,
    setTimeout() {},
    clearTimeout() {},
    setInterval(callback) {
      checkConnection = callback;
    },
  }, { filename: "phone.js" });
  return {
    ...elements,
    labels: Object.fromEntries(translated.map((label) => [label.dataset.text, label])),
    editLabels: Object.fromEntries(editLabels.map((label) => [label.dataset.editText, label])),
    documentElement,
    ready,
    checkConnection,
    type(text) {
      elements.draft.value = text;
      elements.draft.dispatch("input");
    },
  };
}

function response(data, status = 200) {
  return { status, json: async () => data };
}

function session(next) {
  return response({ name: "PC", device: "iPhone (1)", next });
}

function setCleanup(phone, enabled) {
  phone["cleanup-enabled"].checked = enabled;
  phone["cleanup-enabled"].dispatch("change");
}

function editCommand(phone, value) {
  phone["quickedit-command"].value = value;
  phone["quickedit-command"].dispatch("input");
  phone["quickedit-preview"].dispatch("click");
}

function recentSession(next = 2) {
  return response({ name: "PC", device: "iPhone (1)", next, recentEditing: true });
}

function insertion(text = "Chờ hai giây nếu chưa có kết quả.", extra = {}) {
  return { available: true, text, sequence: 1, revision: 1, editable: true, undone: false, ...extra };
}

test("a fresh pairing does not show a disconnected-edit warning", async () => {
  const phone = loadPhone((path) => {
    if (path === "/api/pair") return recentSession(1);
    assert.equal(path, "/api/recent");
    return response({ available: false });
  }, new Map(), new Map(), { hash: "#" + "a".repeat(22) });
  await phone.ready;
  assert.match(phone.connection.textContent, /^Đã kết nối/u);
  assert.equal(phone["quickedit-status"].textContent, "");
});

test("a spoken edit needs preview and apply, and draft undo restores every character", async () => {
  const phone = loadPhone(() => session(1), pairedStorage());
  await phone.ready;
  const original = " Không gửi nếu chưa chờ 2 giây; giữ 12.5 ms. ";
  phone.type(original);
  editCommand(phone, "đổi hai giây thành năm giây");
  assert.equal(phone.draft.value, original);
  assert.equal(phone["quickedit-text"].textContent, " Không gửi nếu chưa chờ năm giây; giữ 12.5 ms. ");
  phone["quickedit-apply"].dispatch("click");
  assert.match(phone.draft.value, /năm giây/u);
  phone["vocabulary-undo"].dispatch("click");
  assert.equal(phone.draft.value, original);
});

test("ambiguous spoken edits require selecting an occurrence and stale previews are discarded", async () => {
  const phone = loadPhone(() => session(1), pairedStorage());
  await phone.ready;
  phone.type("Chờ hai giây rồi chờ hai giây.");
  editCommand(phone, "đổi hai giây thành năm giây");
  assert.equal(phone["quickedit-apply"].disabled, true);
  assert.equal(phone["quickedit-occurrence"].children.length, 3);
  phone["quickedit-occurrence"].value = phone["quickedit-occurrence"].children[2].value;
  phone["quickedit-occurrence"].dispatch("change");
  assert.equal(phone["quickedit-text"].textContent, "Chờ hai giây rồi chờ năm giây.");
  phone.type("Chờ hai giây rồi không gửi.");
  phone["quickedit-apply"].dispatch("click");
  assert.equal(phone.draft.value, "Chờ hai giây rồi không gửi.");
});

test("quick editing respects composition and a pending send", async () => {
  const phone = loadPhone((path) => path === "/api/session" ? session(1) : new Promise(() => {}), pairedStorage());
  await phone.ready;
  phone.type("Chờ hai giây.");
  phone["quickedit-command"].dispatch("compositionstart");
  editCommand(phone, "đổi hai giây thành năm giây");
  assert.equal(phone["quickedit-preview"].disabled, true);
  assert.equal(phone["quickedit-apply"].disabled, true);
  phone["quickedit-command"].dispatch("compositionend");
  phone.send.dispatch("click");
  editCommand(phone, "đổi hai giây thành năm giây");
  assert.equal(phone["quickedit-command"].readOnly, true);
  assert.equal(phone["quickedit-apply"].disabled, true);
  assert.equal(phone.draft.value, "Chờ hai giây.");
});

test("the most recent sent text survives clearing, reloading and draft restore undo", async () => {
  const storage = pairedStorage();
  const fetch = (path) => path === "/api/session" ? session(1) : response({ result: "sent", next: 2 });
  const phone = loadPhone(fetch, storage);
  await phone.ready;
  const original = " Không gửi nếu thiếu API key. ";
  phone.type(original);
  await phone.send.dispatch("click");
  assert.equal(phone.draft.value, "");
  const reloaded = loadPhone(fetch, storage);
  await reloaded.ready;
  assert.equal(reloaded["recent-text"].textContent, original);
  assert.equal(reloaded["recent-undo"].disabled, true);
  reloaded.type("Bản đang viết dở");
  reloaded["recent-restore"].dispatch("click");
  assert.equal(reloaded.draft.value, original);
  reloaded["vocabulary-undo"].dispatch("click");
  assert.equal(reloaded.draft.value, "Bản đang viết dở");
});

test("keyboard edits update the verified insertion and undo keeps its latest version for recovery", async () => {
  let current = insertion("Wait two seconds unless it has finished.");
  const edits = [];
  const phone = loadPhone((path, options) => {
    if (path === "/api/session") return recentSession();
    if (path === "/api/recent") return response(current);
    assert.equal(path, "/api/recent/edit");
    const edit = JSON.parse(options.body);
    edits.push(edit);
    current = { ...current, revision: current.revision + 1,
      text: edit.action === "replace" ? edit.text : current.text,
      undone: edit.action === "undo", editable: edit.action !== "undo" };
    return response({ result: "applied", ...current });
  }, pairedStorage());
  await phone.ready;
  phone["recent-restore"].dispatch("click");
  phone.type("Wait five seconds unless it has finished.");
  assert.equal(phone["recent-update"].disabled, false);
  await phone["recent-update"].dispatch("click");
  assert.equal(phone.draft.value, "");
  assert.equal(phone["recent-text"].textContent, "Wait five seconds unless it has finished.");
  await phone["recent-undo"].dispatch("click");
  assert.deepEqual(edits.map(({ action, revision }) => ({ action, revision })), [
    { action: "replace", revision: 1 }, { action: "undo", revision: 2 },
  ]);
  assert.equal(phone["recent-undo"].disabled, true);
  phone["recent-restore"].dispatch("click");
  assert.equal(phone.draft.value, "Wait five seconds unless it has finished.");
});

test("a spoken edit can start with the actual last insertion while the draft is empty", async () => {
  const phone = loadPhone((path) => path === "/api/session" ? recentSession() : response(insertion()), pairedStorage());
  await phone.ready;
  editCommand(phone, "đổi hai giây thành năm giây");
  phone["quickedit-apply"].dispatch("click");
  assert.equal(phone.draft.value, "Chờ năm giây nếu chưa có kết quả.");
  assert.equal(phone["recent-update"].hidden, false);
  assert.equal(phone["recent-update"].disabled, false);
  phone["vocabulary-undo"].dispatch("click");
  assert.equal(phone.draft.value, "");
  assert.equal(phone["recent-update"].hidden, true);
});

test("an unconfirmed native edit locks the draft and replays the same operation after reload", async () => {
  const storage = pairedStorage();
  const edits = [];
  const fetch = (path, options) => {
    if (path === "/api/session") return recentSession();
    if (path === "/api/recent") return response(insertion());
    edits.push(JSON.parse(options.body));
    if (edits.length === 1) return Promise.reject(new Error("network lost"));
    return response({ result: "applied", ...insertion(edits[0].text, { revision: 2 }) });
  };
  const phone = loadPhone(fetch, storage);
  await phone.ready;
  phone["recent-restore"].dispatch("click");
  phone.type("Chờ năm giây nếu chưa có kết quả.");
  await phone["recent-update"].dispatch("click");
  assert.equal(phone.send.disabled, true);
  assert.equal(phone.draft.readOnly, true);
  const reloaded = loadPhone(fetch, storage);
  await reloaded.ready;
  assert.equal(reloaded.send.disabled, true);
  assert.equal(reloaded["recent-retry"].hidden, false);
  await reloaded["recent-retry"].dispatch("click");
  assert.deepEqual(edits[0], edits[1]);
  assert.equal(reloaded["recent-retry"].hidden, true);
  assert.equal(reloaded.draft.value, "");
});

test("a safe focus refusal allows a new revision, while changed content preserves the draft", async () => {
  const edits = [];
  const phone = loadPhone((path, options) => {
    if (path === "/api/session") return recentSession();
    if (path === "/api/recent") return response(insertion());
    edits.push(JSON.parse(options.body));
    return response({ result: edits.length === 1 ? "no_focus" : "changed",
      ...insertion(undefined, { revision: edits.length + 1, editable: edits.length === 1 }) });
  }, pairedStorage());
  await phone.ready;
  phone["recent-restore"].dispatch("click");
  phone.type("Chờ năm giây nếu chưa có kết quả.");
  await phone["recent-update"].dispatch("click");
  assert.equal(phone["recent-update"].disabled, false);
  await phone["recent-update"].dispatch("click");
  assert.equal(edits[1].revision, 2);
  assert.notEqual(edits[1].operation, edits[0].operation);
  assert.equal(phone["recent-update"].disabled, true);
  assert.equal(phone.draft.value, "Chờ năm giây nếu chưa có kết quả.");
});

test("a late recent-text refresh cannot replace a newer successful send", async () => {
  let recentReads = 0;
  let resolveOld;
  const phone = loadPhone((path) => {
    if (path === "/api/session") return recentSession();
    if (path === "/api/send") return response({ result: "sent", next: 3 });
    if (++recentReads === 2) return new Promise((resolve) => { resolveOld = resolve; });
    return response(insertion(recentReads === 1 ? "Đoạn cũ" : "Đoạn mới", { sequence: recentReads === 1 ? 1 : 2 }));
  }, pairedStorage());
  await phone.ready;
  phone.checkConnection();
  await new Promise(setImmediate);
  phone.type("Đoạn mới");
  await phone.send.dispatch("click");
  resolveOld(response(insertion("Đoạn cũ")));
  await new Promise(setImmediate);
  assert.equal(phone["recent-text"].textContent, "Đoạn mới");
});

test("a revoked native edit session keeps recoverable text and disconnects the main form", async () => {
  const phone = loadPhone((path) => {
    if (path === "/api/session") return recentSession();
    if (path === "/api/recent") return response(insertion());
    return response({ error: "pair_required" }, 401);
  }, pairedStorage());
  await phone.ready;
  await phone["recent-undo"].dispatch("click");
  assert.equal(phone.send.disabled, true);
  assert.equal(phone["recent-undo"].disabled, true);
  phone["recent-restore"].dispatch("click");
  assert.equal(phone.draft.value, "Chờ hai giây nếu chưa có kết quả.");
  phone.language.dispatch("click");
  assert.equal(phone.editLabels.title.textContent, "Quick edit your last text");
  assert.equal(phone["quickedit-occurrence"]["aria-label"], "Choose an occurrence");
});

test("a paired phone can send during a connection check and ignores its stale sequence", async () => {
  let finishCheck;
  let checks = 0;
  const sends = [];
  const phone = loadPhone((path, options) => {
    if (path === "/api/session") {
      if (++checks === 1) return session(1);
      return new Promise((resolve) => { finishCheck = resolve; });
    }
    assert.equal(path, "/api/send");
    sends.push(JSON.parse(options.body));
    return response({ result: "sent", next: sends.length + 1 });
  }, pairedStorage());

  await phone.ready;
  phone.type("Xin chào Việt Nam");
  phone.checkConnection();
  assert.equal(checks, 2);
  assert.equal(phone.send.disabled, false);
  await phone.send.dispatch("click");

  finishCheck(session(1));
  await new Promise(setImmediate);
  phone.type("Câu tiếp theo");
  await phone.send.dispatch("click");
  assert.deepEqual(sends, [
    { sequence: 1, text: "Xin chào Việt Nam" },
    { sequence: 2, text: "Câu tiếp theo" },
  ]);
});

test("reloading a paired tab restores the unsent draft verbatim", async () => {
  const storage = pairedStorage();
  const draft = " Hẹn ở Đà Nẵng\nlúc 8 giờ 🌱 ";
  const phone = loadPhone(() => session(1), storage);
  await phone.ready;
  phone.type(draft);

  const reloaded = loadPhone(() => session(1), storage);
  await reloaded.ready;
  assert.equal(reloaded.draft.value, draft);
  assert.equal(reloaded.draft.readOnly, false);
  assert.equal(reloaded.send.textContent, "Gửi");
  assert.equal(reloaded.send.disabled, false);
});

test("retry after reloading during a send replays the original request", async () => {
  const storage = pairedStorage();
  const text = " Hẹn gặp ở Hà Nội 🌱 ";
  const sends = [];
  const inserted = [];
  const fetch = (path, options) => {
    const next = inserted.length + 1;
    if (path === "/api/session") return session(next);
    assert.equal(path, "/api/send");
    const send = JSON.parse(options.body);
    sends.push({ ...send, authorization: options.headers.Authorization });
    if (send.sequence === next) inserted.push(send.text);
    if (sends.length === 1) return new Promise(() => {});
    return response({ result: "sent", next: inserted.length + 1 });
  };

  const phone = loadPhone(fetch, storage);
  await phone.ready;
  phone.type(text);
  phone.send.dispatch("click");
  assert.deepEqual(inserted, [text]);

  const reloaded = loadPhone(fetch, storage);
  await reloaded.ready;
  assert.equal(reloaded.draft.value, text);
  assert.equal(reloaded.draft.readOnly, true);
  assert.equal(reloaded.send.textContent, "Gửi lại");
  await reloaded.send.dispatch("click");
  assert.deepEqual(sends, [
    { sequence: 1, text, authorization: "Bearer " + token },
    { sequence: 1, text, authorization: "Bearer " + token },
  ]);
  assert.deepEqual(inserted, [text]);
  assert.equal(reloaded.message.textContent, "Đã gửi tới máy tính.");

  const reopened = loadPhone(fetch, storage);
  await reopened.ready;
  assert.equal(reopened.draft.value, "");
  assert.equal(reopened.send.disabled, true);
});

test("a revoked pairing keeps the draft and clears its pending retry", async () => {
  const storage = pairedStorage();
  const fetch = (path) => {
    if (path === "/api/session") return session(1);
    throw new TypeError("Response lost");
  };
  const phone = loadPhone(fetch, storage);
  await phone.ready;
  phone.type("Câu đang đợi");
  await phone.send.dispatch("click");
  assert.equal(phone.send.textContent, "Gửi lại");

  const reloaded = loadPhone(() => response({}, 401), storage);
  await reloaded.ready;
  assert.equal(reloaded.draft.value, "Câu đang đợi");
  assert.equal(reloaded.draft.readOnly, false);
  assert.equal(reloaded.send.textContent, "Gửi");
  assert.equal(reloaded.send.disabled, true);
  assert.match(reloaded.message.textContent, /Phiên đã ngắt/);
});

test("English selection updates both the form and the paired device name without losing the draft", async () => {
  const storage = pairedStorage();
  const preferences = new Map();
  let device = { device: "Điện thoại (1)", deviceEn: "Phone (1)" };
  const fetch = () => response({ name: "PC", next: 1, ...device });
  const phone = loadPhone(fetch, storage, preferences);
  await phone.ready;
  phone.type("Bản nháp");
  assert.equal(phone.connection.textContent, "Đã kết nối · PC · Điện thoại (1)");

  phone.language.dispatch("click");
  assert.equal(phone.documentElement.lang, "en");
  assert.equal(phone["content-label"].textContent, "Text");
  assert.equal(phone.send.textContent, "Send");
  assert.equal(phone.connection.textContent, "Connected · PC · Phone (1)");

  device = { device: "Máy công việc 🌱" };
  phone.checkConnection();
  await new Promise(setImmediate);
  assert.equal(phone.connection.textContent, "Connected · PC · Máy công việc 🌱");

  const reloaded = loadPhone(fetch, storage, preferences);
  await reloaded.ready;
  assert.equal(reloaded.documentElement.lang, "en");
  assert.equal(reloaded.draft.value, "Bản nháp");
  assert.equal(reloaded.send.textContent, "Send");
});

test("translation failure preserves the original draft and retries the same send after reload", async () => {
  const storage = pairedStorage();
  const text = "Tôi sẽ gửi tài liệu.";
  const sends = [];
  const fetch = (path, options) => {
    if (path === "/api/session") return session(1);
    sends.push(JSON.parse(options.body));
    switch (sends.length) {
      case 1: return response({ result: "translation_failed", next: 1 });
      case 2: return response({ result: "translation_ready", next: 1 });
      default: return response({ result: "sent", next: 2 });
    }
  };
  const phone = loadPhone(fetch, storage);
  await phone.ready;
  phone.type(text);
  await phone.send.dispatch("click");
  assert.equal(phone.draft.value, text);
  assert.equal(phone.draft.readOnly, false);
  assert.equal(phone.send.textContent, "Gửi lại");
  assert.match(phone.message.textContent, /LibreTranslate/);

  const reloaded = loadPhone(fetch, storage);
  await reloaded.ready;
  assert.equal(reloaded.draft.value, text);
  await reloaded.send.dispatch("click");
  assert.equal(reloaded.draft.readOnly, true);
  assert.equal(reloaded.send.textContent, "Gửi lại");
  assert.match(reloaded.message.textContent, /Đã dịch xong/);
  await reloaded.send.dispatch("click");
  assert.equal(reloaded.draft.value, "");
  assert.deepEqual(sends, Array.from({ length: 3 }, () => ({ sequence: 1, text })));
});

test("editing a draft after a confirmed translation failure replaces the uninserted text", async () => {
  const sends = [];
  const phone = loadPhone((path, options) => {
    if (path === "/api/session") return session(1);
    sends.push(JSON.parse(options.body));
    return response(sends.length === 1
      ? { result: "translation_failed", next: 1 }
      : { result: "sent", next: 2 });
  }, pairedStorage());
  await phone.ready;
  phone.type("Câu thử");
  await phone.send.dispatch("click");
  phone.type("Câu đã sửa");
  assert.equal(phone.send.textContent, "Gửi");
  await phone.send.dispatch("click");
  assert.deepEqual(sends, [
    { sequence: 1, text: "Câu thử" },
    { sequence: 1, text: "Câu đã sửa" },
  ]);
});

test("share setup uses the paired session and clears credentials after disconnection", async () => {
  let active = true;
  const details = {
    link: "http://192.168.1.90:32145/#svs_share",
    url: "http://192.168.1.90:32145/api/share",
    authorization: "Bearer svs_share",
  };
  const phone = loadPhone((path, options) => {
    if (path === "/api/session") return active ? session(1) : response({}, 401);
    assert.equal(path, "/api/share/link");
    assert.equal(options.method, "POST");
    assert.equal(options.headers.Authorization, "Bearer " + token);
    return response(details);
  }, pairedStorage());

  await phone.ready;
  phone.type("Bản nháp hiện tại");
  assert.equal(phone["share-setup"].hidden, false);
  await phone["share-prepare"].dispatch("click");
  assert.equal(phone["share-settings"].hidden, false);
  assert.equal(phone["share-link"].value, details.link);
  assert.equal(phone["share-url"].value, details.url);
  assert.equal(phone["share-auth"].value, details.authorization);

  active = false;
  phone.checkConnection();
  await new Promise(setImmediate);
  assert.equal(phone["share-setup"].hidden, true);
  assert.equal(phone["share-auth"].value, "");
  assert.equal(phone.draft.value, "Bản nháp hiện tại");
});

for (const { name, browser, android, iphone } of [
  { name: "iPhone Safari", browser: { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)" }, android: false, iphone: true },
  { name: "iPad Safari", browser: { userAgent: "Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)" }, android: false, iphone: true },
  { name: "iPad desktop mode", browser: { userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)", platform: "MacIntel", maxTouchPoints: 5 }, android: false, iphone: true },
  { name: "Android Chrome", browser: { userAgent: "Mozilla/5.0 (Linux; Android 15) Chrome/130.0 Mobile" }, android: true, iphone: false },
  { name: "desktop Safari", browser: { userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)", platform: "MacIntel" }, android: true, iphone: true },
]) {
  test(`share setup shows the appropriate connection details on ${name}`, async () => {
    const phone = loadPhone(() => session(1), pairedStorage(), new Map(), browser);
    await phone.ready;
    assert.equal(phone["share-setup"].hidden, false);
    assert.equal(phone["share-android"].hidden, !android);
    assert.equal(phone["share-iphone"].hidden, !iphone);
  });
}

test("switching language updates the iPhone guide while keeping credentials and the draft", async () => {
  const details = {
    link: "http://192.168.1.90:32145/#svs_share",
    url: "http://192.168.1.90:32145/api/share",
    authorization: "Bearer svs_share",
  };
  const phone = loadPhone((path) => path === "/api/session" ? session(1) : response(details),
    pairedStorage(), new Map(), { userAgent: "iPhone" });
  await phone.ready;
  phone.type("Bản nháp đang soạn");
  await phone["share-prepare"].dispatch("click");
  assert.match(phone.labels.shortcutMessage.textContent, /khóa message /);

  phone.language.dispatch("click");
  assert.equal(phone.labels.shareSetup.textContent, "Set up sending from other apps");
  assert.match(phone.labels.shortcutMessage.textContent, /messageEn/);
  assert.match(phone.labels.shortcutConfirm.textContent, /confirm/);
  assert.equal(phone["share-android"].hidden, true);
  assert.equal(phone["share-iphone"].hidden, false);
  assert.equal(phone["share-settings"].hidden, false);
  assert.equal(phone["share-url"].value, details.url);
  assert.equal(phone["share-auth"].value, details.authorization);
  assert.equal(phone.draft.value, "Bản nháp đang soạn");
  for (const [key, label] of Object.entries(phone.labels)) {
    assert.ok(label.textContent, `missing English text for ${key}`);
  }

  phone.language.dispatch("click");
  assert.equal(phone.labels.shareSetup.textContent, "Thiết lập gửi từ ứng dụng khác");
  assert.match(phone.labels.shortcutMessage.textContent, /khóa message /);
});

test("terminology is previewed and only changes the draft when explicitly applied", async () => {
  const sends = [];
  const phone = loadPhone((path, options) => {
    if (path === "/api/session") return session(sends.length + 1);
    sends.push(JSON.parse(options.body));
    return response({ result: "sent", next: sends.length + 1 });
  }, pairedStorage());
  await phone.ready;
  setCleanup(phone, false);
  const text = "Thêm api bằng type script";
  phone.type(text);
  assert.equal(phone["vocabulary-review"].hidden, false);
  assert.equal(phone["vocabulary-preview"].textContent, "Thêm API bằng TypeScript");
  assert.equal(phone.draft.value, text);
  await phone.send.dispatch("click");
  assert.equal(sends[0].text, text);

  phone.type(text);
  phone["vocabulary-apply"].dispatch("click");
  assert.equal(phone.draft.value, "Thêm API bằng TypeScript");
  assert.equal(phone["vocabulary-review"].hidden, true);
  assert.equal(phone["vocabulary-undo"].hidden, false);
  await phone.send.dispatch("click");
  assert.equal(sends[1].text, "Thêm API bằng TypeScript");
});

test("term corrections can be undone verbatim and manual edits invalidate undo", async () => {
  const storage = pairedStorage();
  const phone = loadPhone(() => session(1), storage);
  await phone.ready;
  setCleanup(phone, false);
  const text = " Giữ nguyên 2 lần, không sửa số.\nThêm api 🌱 ";
  phone.type(text);
  phone["vocabulary-apply"].dispatch("click");
  phone["vocabulary-undo"].dispatch("click");
  assert.equal(phone.draft.value, text);
  assert.equal(phone["vocabulary-undo"].hidden, true);
  const reloaded = loadPhone(() => session(1), storage);
  await reloaded.ready;
  assert.equal(reloaded.draft.value, text);

  phone["vocabulary-apply"].dispatch("click");
  phone.type("Nội dung tôi vừa sửa tay");
  assert.equal(phone["vocabulary-undo"].hidden, true);
  phone["vocabulary-undo"].dispatch("click");
  assert.equal(phone.draft.value, "Nội dung tôi vừa sửa tay");
});

test("dictation composition is never rewritten by term corrections", async () => {
  const phone = loadPhone(() => session(1), pairedStorage());
  await phone.ready;
  setCleanup(phone, false);
  phone.draft.dispatch("compositionstart");
  phone.type("Thêm api");
  assert.equal(phone["vocabulary-review"].hidden, true);
  assert.equal(phone["vocabulary-apply"].disabled, true);
  phone["vocabulary-apply"].dispatch("click");
  assert.equal(phone.draft.value, "Thêm api");
  phone.draft.dispatch("compositionend");
  assert.equal(phone["vocabulary-preview"].textContent, "Thêm API");
});

test("a custom Vietnamese-English vocabulary persists and can be disabled", async () => {
  const storage = pairedStorage();
  const preferences = new Map();
  const phone = loadPhone(() => session(1), storage, preferences);
  await phone.ready;
  setCleanup(phone, false);
  phone["vocabulary-entries"].value = "ây pi ai => API\ngi hắp => GitHub";
  phone["vocabulary-save"].dispatch("click");
  assert.match(phone["vocabulary-status"].textContent, /Đã lưu/);
  phone.type("Thêm ây pi ai lên gi hắp");
  assert.equal(phone["vocabulary-preview"].textContent, "Thêm API lên GitHub");
  const reloaded = loadPhone(() => session(1), storage, preferences);
  await reloaded.ready;
  assert.equal(reloaded["vocabulary-preview"].textContent, "Thêm API lên GitHub");

  reloaded["vocabulary-entries"].value = "";
  reloaded["vocabulary-save"].dispatch("click");
  assert.equal(reloaded["vocabulary-review"].hidden, true);
  const disabled = loadPhone(() => session(1), storage, preferences);
  await disabled.ready;
  assert.equal(disabled["vocabulary-entries"].value, "");
  disabled.type("api và type script");
  assert.equal(disabled["vocabulary-review"].hidden, true);
});

test("an invalid dictionary leaves the last valid corrections in use", async () => {
  const preferences = new Map();
  const phone = loadPhone(() => session(1), pairedStorage(), preferences);
  await phone.ready;
  setCleanup(phone, false);
  phone["vocabulary-entries"].value = "từ bị sai => CorrectTerm";
  phone["vocabulary-save"].dispatch("click");
  phone["vocabulary-entries"].value = "thiếu dấu phân cách";
  phone["vocabulary-save"].dispatch("click");
  assert.equal(phone["vocabulary-status"].dataset.state, "error");
  phone.type("Dùng từ bị sai");
  assert.equal(phone["vocabulary-preview"].textContent, "Dùng CorrectTerm");
  assert.equal(preferences.get("syncvoice-vocabulary"), "từ bị sai => CorrectTerm");
});

test("an unconfirmed send remains immutable after the dictionary changes and the page reloads", async () => {
  const storage = pairedStorage();
  const preferences = new Map();
  const sends = [];
  const fetch = (path, options) => {
    if (path === "/api/session") return session(1);
    sends.push(JSON.parse(options.body));
    if (sends.length === 1) throw new TypeError("Response lost");
    return response({ result: "sent", next: 2 });
  };
  const phone = loadPhone(fetch, storage, preferences);
  await phone.ready;
  setCleanup(phone, false);
  phone.type("Thêm api");
  phone["vocabulary-apply"].dispatch("click");
  await phone.send.dispatch("click");
  phone["vocabulary-entries"].value = "api => Endpoint";
  phone["vocabulary-save"].dispatch("click");
  assert.equal(phone["vocabulary-review"].hidden, true);
  phone["vocabulary-apply"].dispatch("click");
  assert.equal(phone.draft.value, "Thêm API");

  const reloaded = loadPhone(fetch, storage, preferences);
  await reloaded.ready;
  assert.equal(reloaded["vocabulary-review"].hidden, true);
  await reloaded.send.dispatch("click");
  assert.deepEqual(sends, [
    { sequence: 1, text: "Thêm API" },
    { sequence: 1, text: "Thêm API" },
  ]);
  reloaded.type("Thêm api");
  assert.equal(reloaded["vocabulary-preview"].textContent, "Thêm Endpoint");
});

test("term corrections can replace text after a confirmed translation failure", async () => {
  const sends = [];
  const phone = loadPhone((path, options) => {
    if (path === "/api/session") return session(1);
    sends.push(JSON.parse(options.body));
    return response(sends.length === 1
      ? { result: "translation_failed", next: 1 }
      : { result: "sent", next: 2 });
  }, pairedStorage());
  await phone.ready;
  setCleanup(phone, false);
  phone.type("Thêm api");
  await phone.send.dispatch("click");
  assert.equal(phone["vocabulary-review"].hidden, false);
  phone["vocabulary-apply"].dispatch("click");
  await phone.send.dispatch("click");
  assert.deepEqual(sends, [
    { sequence: 1, text: "Thêm api" },
    { sequence: 1, text: "Thêm API" },
  ]);
});

test("an oversized correction cannot bypass the draft length limit", async () => {
  const phone = loadPhone(() => session(1), pairedStorage());
  await phone.ready;
  setCleanup(phone, false);
  phone["vocabulary-entries"].value = "api => " + "A".repeat(80);
  phone["vocabulary-save"].dispatch("click");
  const text = "x".repeat(1950) + " api";
  phone.type(text);
  assert.equal(phone["vocabulary-review"].hidden, false);
  assert.equal(phone["vocabulary-limit"].hidden, false);
  assert.equal(phone["vocabulary-apply"].disabled, true);
  phone["vocabulary-apply"].dispatch("click");
  assert.equal(phone.draft.value, text);
});

test("dictionary editing still works when browser storage is unavailable", async () => {
  const preferences = new Map();
  preferences.set = () => { throw new Error("Storage disabled"); };
  const phone = loadPhone(() => session(1), pairedStorage(), preferences);
  await phone.ready;
  setCleanup(phone, false);
  phone["vocabulary-entries"].value = "ây pi ai => API";
  phone["vocabulary-save"].dispatch("click");
  assert.match(phone["vocabulary-status"].textContent, /chưa lưu được/);
  phone.type("Thêm ây pi ai");
  assert.equal(phone["vocabulary-preview"].textContent, "Thêm API");
});

test("speech cleanup is enabled by default and previews an intent-preserving draft", async () => {
  const sends = [];
  const phone = loadPhone((path, options) => {
    if (path === "/api/session") return session(sends.length + 1);
    sends.push(JSON.parse(options.body));
    return response({ result: "sent", next: sends.length + 1 });
  }, pairedStorage());
  await phone.ready;
  assert.equal(phone["cleanup-enabled"].checked, true);
  const text = "Ừm, thử lại ba lần, à hai lần thôi, chỉ khi timeout và không retry lỗi 400";
  const cleaned = "thử lại hai lần, chỉ khi timeout và không retry lỗi 400.";
  phone.type(text);
  assert.equal(phone["vocabulary-preview"].textContent, cleaned);
  assert.equal(phone.draft.value, text);
  await phone.send.dispatch("click");
  assert.equal(sends[0].text, text, "Send must not silently clean the draft");
  phone.type(text);
  phone["vocabulary-apply"].dispatch("click");
  assert.equal(phone.draft.value, cleaned);
  assert.equal(phone["vocabulary-review"].hidden, true);
  await phone.send.dispatch("click");
  assert.equal(sends[1].text, cleaned);
});

test("one preview combines vocabulary and speech cleanup with exact undo", async () => {
  const storage = pairedStorage();
  const phone = loadPhone(() => session(1), storage);
  await phone.ready;
  const text = " Ừm, dùng type script và api nếu mã lỗi khác 400 ";
  phone.type(text);
  assert.equal(phone["vocabulary-preview"].textContent, "dùng TypeScript và API nếu mã lỗi khác 400.");
  phone["vocabulary-apply"].dispatch("click");
  phone["vocabulary-undo"].dispatch("click");
  assert.equal(phone.draft.value, text);
  const reloaded = loadPhone(() => session(1), storage);
  await reloaded.ready;
  assert.equal(reloaded.draft.value, text);
});

test("cleanup preference persists and changing it only changes the preview", async () => {
  const storage = pairedStorage();
  const preferences = new Map();
  const phone = loadPhone(() => session(1), storage, preferences);
  await phone.ready;
  phone.type("ừm, thêm api");
  assert.equal(phone["vocabulary-preview"].textContent, "thêm API.");
  setCleanup(phone, false);
  assert.equal(phone.draft.value, "ừm, thêm api");
  assert.equal(phone["vocabulary-preview"].textContent, "ừm, thêm API");
  const reloaded = loadPhone(() => session(1), storage, preferences);
  await reloaded.ready;
  assert.equal(reloaded["cleanup-enabled"].checked, false);
  assert.equal(reloaded["vocabulary-preview"].textContent, "ừm, thêm API");
  setCleanup(reloaded, true);
  assert.equal(reloaded["vocabulary-preview"].textContent, "thêm API.");
});

test("cleanup never changes dictation during composition", async () => {
  const phone = loadPhone(() => session(1), pairedStorage());
  await phone.ready;
  phone.draft.dispatch("compositionstart");
  const text = "ừm, thử ba lần, à hai lần thôi";
  phone.type(text);
  assert.equal(phone["vocabulary-review"].hidden, true);
  phone["vocabulary-apply"].dispatch("click");
  assert.equal(phone.draft.value, text);
  phone.draft.dispatch("compositionend");
  assert.equal(phone["vocabulary-preview"].textContent, "thử hai lần.");
});

test("cleanup configuration cannot rewrite an unconfirmed send, including after reload", async () => {
  const storage = pairedStorage();
  const preferences = new Map();
  const sends = [];
  const fetch = (path, options) => {
    if (path === "/api/session") return session(1);
    sends.push(JSON.parse(options.body));
    if (sends.length === 1) throw new TypeError("Response lost");
    return response({ result: "sent", next: 2 });
  };
  const phone = loadPhone(fetch, storage, preferences);
  await phone.ready;
  phone.type("ừm, thử ba lần, à hai lần thôi nếu timeout");
  phone["vocabulary-apply"].dispatch("click");
  await phone.send.dispatch("click");
  setCleanup(phone, false);
  phone["vocabulary-apply"].dispatch("click");
  assert.equal(phone["vocabulary-review"].hidden, true);
  const reloaded = loadPhone(fetch, storage, preferences);
  await reloaded.ready;
  assert.equal(reloaded["cleanup-enabled"].checked, false);
  assert.equal(reloaded["vocabulary-review"].hidden, true);
  await reloaded.send.dispatch("click");
  assert.deepEqual(sends, [
    { sequence: 1, text: "thử hai lần nếu timeout." },
    { sequence: 1, text: "thử hai lần nếu timeout." },
  ]);
});

test("cleanup is allowed after a confirmed translation failure", async () => {
  const sends = [];
  const phone = loadPhone((path, options) => {
    if (path === "/api/session") return session(1);
    sends.push(JSON.parse(options.body));
    return response(sends.length === 1
      ? { result: "translation_failed", next: 1 }
      : { result: "sent", next: 2 });
  }, pairedStorage());
  await phone.ready;
  phone.type("ừm, thử ba lần, à hai lần thôi");
  await phone.send.dispatch("click");
  phone["vocabulary-apply"].dispatch("click");
  await phone.send.dispatch("click");
  assert.equal(sends[0].sequence, sends[1].sequence);
  assert.equal(sends[1].text, "thử hai lần.");
});

test("cleanup punctuation cannot exceed the input limit", async () => {
  const phone = loadPhone(() => session(1), pairedStorage());
  await phone.ready;
  const text = "Thêm " + "a".repeat(1995);
  assert.equal(text.length, 2000);
  phone.type(text);
  assert.equal(phone["vocabulary-limit"].hidden, false);
  assert.equal(phone["vocabulary-apply"].disabled, true);
  phone["vocabulary-apply"].dispatch("click");
  assert.equal(phone.draft.value, text);
});

test("cleanup respects a custom alias before treating a spelling as a filler", async () => {
  const phone = loadPhone(() => session(1), pairedStorage());
  await phone.ready;
  phone["vocabulary-entries"].value = "ờm => ORM";
  phone["vocabulary-save"].dispatch("click");
  phone.type("Dùng ờm nếu cần");
  assert.equal(phone["vocabulary-preview"].textContent, "Dùng ORM nếu cần.");
});

test("switching language keeps cleanup configuration, the draft and its suggestion", async () => {
  const phone = loadPhone(() => session(1), pairedStorage());
  await phone.ready;
  const text = "ừm, thêm api";
  phone.type(text);
  const suggestion = phone["vocabulary-preview"].textContent;
  phone.language.dispatch("click");
  assert.equal(phone.labels.cleanupTitle.textContent, "Clean up speech");
  assert.equal(phone["cleanup-enabled"].checked, true);
  assert.equal(phone["vocabulary-preview"].textContent, suggestion);
  assert.equal(phone.draft.value, text);
});
