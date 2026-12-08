import assert from "node:assert/strict";
import { File } from "node:buffer";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { webcrypto } from "node:crypto";

const scripts = ["../../locale/language.js", "./vocabulary.js", "./cleanup.js", "./quickedit.js", "./quickedit-ui.js", "./vendor/js-sha256-0.11.1/sha256.js", "./images.js", "./scanner.js", "./inbox.js", "./trackpad.js", "./media.js", "./phone-navigation.js", "./screen-awake.js", "./remember-phone.js", "./phone.js"]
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
    style: {},
    children: [],
    setAttribute(name, value) { this[name] = value; },
    removeAttribute(name) { delete this[name]; },
    replaceChildren(...children) { this.children = children; },
    append(...children) { this.children.push(...children); },
    addEventListener(type, listener) {
      listeners.set(type, [...(listeners.get(type) ?? []), listener]);
    },
    showModal() { this.open = true; },
    close() { this.open = false; this.dispatch("close"); },
    dispatch(type, event = {}) {
      let result;
      for (const listener of listeners.get(type) ?? []) result = listener({ preventDefault() {}, stopPropagation() {}, ...event });
      return result;
    },
  };
}

function loadPhone(fetch, storage, preferences = new Map(), browser = {}) {
  const tags = [...markup.matchAll(/<([a-z][a-z0-9]*)\b([^>]*)>/g)];
  const elements = Object.fromEntries(
    tags.filter(([, , attrs]) => /\bid="/.test(attrs)).map(([, tag, attrs]) => {
      const id = attrs.match(/\bid="([^"]+)"/)[1];
      const node = element();
      node.tagName = tag.toUpperCase();
      node.type = attrs.match(/\btype="([^"]+)"/)?.[1] ?? "";
      node.hidden = /\bhidden\b/.test(attrs);
      node.open = /\bopen\b/.test(attrs);
      return [id, node];
    }),
  );
  const styles = new Map();
  const video = elements["screen-awake-video"];
  Object.assign(video, {
    paused: true,
    duration: 20,
    async play() {
      await browser.playAwakeVideo?.();
      this.paused = false;
    },
    pause() { this.paused = true; },
  });
  if (browser.showSpeechTools) {
    elements["cleanup-settings"].hidden = false;
    elements["quickedit-settings"].hidden = false;
  }
  const documentElement = { lang: "vi", dataset: {}, style: { setProperty: (key, value) => styles.set(key, value) } };
  const translated = tags.filter(([, , attrs]) => /\bdata-text="/.test(attrs)).map(([, , attrs]) => {
    const key = attrs.match(/\bdata-text="([^"]+)"/)[1];
    const label = elements[attrs.match(/\bid="([^"]+)"/)?.[1]] ?? element();
    label.dataset.text = key;
    return label;
  });
  const editLabels = [...markup.matchAll(/data-edit-text="([^"]+)"/g)].map(([, key]) => {
    const label = element();
    label.dataset.editText = key;
    return label;
  });
  const document = Object.assign(element(), {
    documentElement,
    querySelector: (selector) => elements[selector.slice(1)],
    querySelectorAll: (selector) => selector === "[data-text]" ? translated : selector === "[data-edit-text]" ? editLabels : [],
    createElement: element,
    hidden: browser.initiallyHidden ?? false,
  });
  const viewport = Object.assign(element(), { height: 844, offsetTop: 0 });
  const window = Object.assign(element(), {
    innerHeight: 844, scrollY: 0, visualViewport: viewport,
    scrollTo(x, y) { this.scrollY = y; },
  });
  const history = {
    entries: [null], index: 0,
    get state() { return this.entries[this.index]; },
    replaceState(value) { this.entries[this.index] = value; },
    pushState(value) { this.entries.splice(++this.index); this.entries.push(value); },
    back() { if (this.index) { this.index--; window.dispatch("popstate"); } },
  };
  const fullscreenCalls = [], orientationCalls = [];
  window.screen = { orientation: {
    async lock(value) {
      orientationCalls.push(value);
      if (browser.lockOrientation) await browser.lockOrientation(value);
      if (browser.orientationDenied) throw new Error("Orientation locking unsupported");
    },
    unlock() { orientationCalls.push("unlock"); },
  } };
  document.exitFullscreen = async () => {
    fullscreenCalls.push("exit");
    document.fullscreenElement = null;
    document.dispatch("fullscreenchange");
  };
  const enterNative = () => {
    document.fullscreenElement = elements["trackpad-area"];
    document.dispatch("fullscreenchange");
  };
  if (browser.fullscreen || browser.requestFullscreen) elements["trackpad-area"].requestFullscreen = async (options) => {
    fullscreenCalls.push(options);
    if (browser.requestFullscreen) await browser.requestFullscreen();
    if (browser.fullscreen === "denied") throw new Error("Fullscreen unsupported");
    enterNative();
  };
  for (const node of Object.values(elements)) {
    node.focusCount = 0;
    node.focus = () => { node.focusCount++; document.activeElement = node; document.dispatch("focusin"); };
    node.blur = () => { document.activeElement = null; document.dispatch("focusout"); };
  }
  let checkConnection;
  const ready = runInNewContext(scripts, {
    document,
    window,
    location: { hash: browser.hash ?? "" },
    history,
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
    fetch: async (...args) => fetch(...args),
    AbortController,
    FormData,
    URL,
    crypto: webcrypto,
    btoa,
    setTimeout: browser.setTimeout ?? (() => {}),
    clearTimeout() {},
    clearInterval() {},
    setInterval(callback) {
      checkConnection = callback;
    },
  }, { filename: "phone.js" });
  return {
    ...elements,
    labels: Object.fromEntries(translated.map((label) => [label.dataset.text, label])),
    editLabels: Object.fromEntries(editLabels.map((label) => [label.dataset.editText, label])),
    documentElement,
    document, window, viewport, styles, history, fullscreenCalls, orientationCalls,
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

test("acknowledges a visible inbox entry and full download separately", async () => {
  const polls = [], receipts = [];
  const file = { id: "file1", name: "offline.txt", size: 3, download: "/api/inbox/file1/download/grant" };
  let payload = "ab";
  const phone = loadPhone((path, options) => {
    if (path === file.download) return { ok: true, status: 200, blob: async () => new Blob([payload]) };
    if (path.endsWith("/receipt")) {
      receipts.push(JSON.parse(options.body));
      return response({}, 204);
    }
    if (path.startsWith("/api/inbox")) return new Promise(resolve => polls.push(resolve));
    return response({ name: "PC", device: "iPhone", next: 1, inbox: true, input: false });
  }, pairedStorage());
  await phone.ready;
  polls[0](response({ version: 1, files: [file] }));
  await settle();
  assert.deepEqual(receipts, [{ state: "visible", size: 0 }]);
  const link = phone["inbox-files"].children[0].children[2];
  await link.dispatch("click");
  assert.equal(receipts.length, 1);
  payload = "abc";
  await link.dispatch("click");
  assert.deepEqual(receipts[1], { state: "received", size: 3 });
  assert.match(phone["inbox-files"].children[0].children[2].href, /^blob:/);
  polls[1](response({ error: "pair_required" }, 401));
  await settle();
});

function session(next) {
  return response({ name: "PC", device: "iPhone (1)", next });
}

function imageSession(next = 1, chat = true) {
  return response({
    name: "PC", device: "iPhone", next: 1,
    images: { chat, folder: "Ảnh dự án", folderRevision: 4, maxBytes: 20 * 2 ** 20, formats: ["image/jpeg", "image/png"], next },
  });
}

function chooseTestImage(phone, type = "image/png", name = "ảnh.png") {
  phone["image-file"].files = [new File(["example"], name, { type })];
  phone["image-file"].dispatch("change");
}

function fullscreenPhone(browser = {}, intercept) {
  const mouseCalls = [];
  const phone = loadPhone(async (path, options) => {
    if (path === "/api/session") return response({ ...await imageSession().json(), trackpad: true });
    const body = JSON.parse(options.body);
    mouseCalls.push({ path, body });
    const custom = intercept?.(path, body);
    if (custom !== undefined) return custom;
    return response(path.endsWith("/start") ? { result: "active", next: 1, leaseMs: 2500 } :
      path.endsWith("/events") ? { result: "sent", next: body.sequence + 1 } : { result: "stopped" });
  }, pairedStorage(), new Map(), browser);
  return Object.assign(phone, { mouseCalls });
}

const settle = () => new Promise(setImmediate);

test("keeps the visible phone page awake by default and remembers turning it off", async () => {
  const locks = [], preferences = new Map();
  const browser = { wakeLock: { async request(type) {
    assert.equal(type, "screen");
    const lock = Object.assign(element(), { released: false, async release() {
      this.released = true;
      this.dispatch("release");
    } });
    locks.push(lock);
    return lock;
  } } };
  const connect = async () => session(1);
  const phone = loadPhone(connect, pairedStorage(), preferences, browser);
  await phone.ready;
  assert.equal(phone["screen-awake"].checked, true);
  assert.equal(locks.length, 1);
  assert.equal(phone["screen-awake-video"].src, undefined);
  phone.document.hidden = true;
  phone.document.dispatch("visibilitychange");
  assert.equal(locks[0].released, true);
  phone.document.hidden = false;
  phone.document.dispatch("visibilitychange");
  await settle();
  assert.equal(locks.length, 2);
  phone.window.dispatch("pagehide");
  assert.equal(locks[1].released, true);
  await phone.window.dispatch("pageshow", { persisted: true });
  assert.equal(locks.length, 3);
  phone["screen-awake"].checked = false;
  phone["screen-awake"].dispatch("change");
  assert.equal(locks[2].released, true);
  const reopened = loadPhone(connect, pairedStorage(), preferences, browser);
  await reopened.ready;
  assert.equal(reopened["screen-awake"].checked, false);
  assert.equal(locks.length, 3);
});

test("releases a screen lock granted after the page was turned off", async () => {
  let grant;
  const phone = loadPhone(async () => session(1), pairedStorage(), new Map(), {
    wakeLock: { request: () => new Promise(resolve => { grant = resolve; }) },
  });
  await phone.ready;
  phone["screen-awake"].checked = false;
  phone["screen-awake"].dispatch("change");
  let released = false;
  grant({ async release() { released = true; } });
  await settle();
  assert.equal(released, true);
});

test("the LAN video fallback pauses away from the page and resumes on return", async () => {
  const phone = loadPhone(async () => session(1), pairedStorage(), new Map(), { initiallyHidden: true });
  await phone.ready;
  const video = phone["screen-awake-video"];
  assert.equal(video.src, undefined);
  phone.document.hidden = false;
  phone.document.dispatch("visibilitychange");
  await settle();
  assert.equal(video.src, "/screen-awake.mp4");
  assert.equal(video.hidden, false);
  assert.equal(video.paused, false);
  assert.equal(video.muted, true);
  assert.equal(video.loop, true);
  phone.document.hidden = true;
  phone.document.dispatch("visibilitychange");
  assert.equal(video.hidden, true);
  assert.equal(video.paused, true);
  phone.document.hidden = false;
  phone.document.dispatch("visibilitychange");
  await settle();
  assert.equal(video.paused, false);
});

test("the iPhone LAN fallback retries on a tap and restores the audio session on exit", async () => {
  const audioSession = { type: "auto" };
  let tapped = false;
  const phone = loadPhone(async () => session(1), pairedStorage(), new Map(), {
    userAgent: "iPhone", audioSession,
    playAwakeVideo() {
      if (!tapped) throw Object.assign(new Error("Tap required"), { name: "NotAllowedError" });
    },
  });
  await phone.ready;
  await settle();
  assert.match(phone["screen-awake-status"].textContent, /Chạm vào trang/);
  assert.equal(audioSession.type, "auto");
  tapped = true;
  await phone.document.dispatch("click", { isTrusted: true });
  const video = phone["screen-awake-video"];
  assert.equal(video.paused, false);
  assert.equal(video.loop, false);
  assert.equal(video.muted, false);
  assert.equal(audioSession.type, "ambient");
  video.currentTime = 19.2;
  video.dispatch("timeupdate");
  assert.equal(video.currentTime, 0);
  phone.window.dispatch("pagehide");
  assert.equal(video.paused, true);
  assert.equal(audioSession.type, "auto");
});

test("expanded trackpad fallback preserves drafts and selected images and Back restores the page", async () => {
  const phone = fullscreenPhone(); await phone.ready;
  assert.equal(phone["trackpad-fullscreen"].hidden, true);
  phone.type("Giữ nguyên 12.5 giây nếu chưa xong. Hello!");
  phone["tab-images"].dispatch("click"); chooseTestImage(phone);
  const files = phone["image-file"].files, preview = phone["image-preview"].src;
  await phone["tab-mouse"].dispatch("click");
  assert.equal(phone["trackpad-fullscreen"].hidden, false);
  await phone["trackpad-fullscreen"].dispatch("click");
  assert.equal(phone.documentElement.dataset.trackpadExpanded, "true");
  assert.equal(phone.document.activeElement, phone["trackpad-area"]);
  assert.equal(phone["trackpad-area"].dataset.active, "true");
  assert.equal(phone.history.index, 1);
  assert.equal(phone.fullscreenCalls.length, 0);
  assert.equal(phone.orientationCalls.length, 0);
  phone.history.back();
  assert.equal(phone.documentElement.dataset.trackpadExpanded, "false");
  assert.equal(phone["trackpad-area"].dataset.active, "false");
  assert.equal(phone.history.index, 0);
  assert.equal(phone.draft.value, "Giữ nguyên 12.5 giây nếu chưa xong. Hello!");
  assert.equal(phone["image-file"].files, files);
  assert.equal(phone["image-preview"].src, preview);
  phone["tab-text"].dispatch("click");
  assert.equal(phone.document.activeElement, phone.draft);
  assert.equal(phone["trackpad-fullscreen"].hidden, true);
});

test("native fullscreen requests landscape and exiting unlocks and releases control", async () => {
  const phone = fullscreenPhone({ fullscreen: "native" }); await phone.ready;
  await phone["tab-mouse"].dispatch("click");
  await phone["trackpad-fullscreen"].dispatch("click");
  assert.equal(phone.document.fullscreenElement, phone["trackpad-area"]);
  assert.equal(phone.fullscreenCalls[0].navigationUI, "hide");
  assert.deepEqual(phone.orientationCalls, ["landscape"]);
  await phone.document.exitFullscreen();
  assert.equal(phone.documentElement.dataset.trackpadExpanded, "false");
  assert.deepEqual(phone.orientationCalls, ["landscape", "unlock"]);
  assert.equal(phone["trackpad-area"].dataset.active, "false");
  assert.equal(phone.history.index, 0);
  assert.equal(phone["trackpad-fullscreen"].disabled, false);
});

for (const browser of [{ fullscreen: "denied" }, { fullscreen: "native", orientationDenied: true }]) {
  test("unsupported fullscreen or orientation APIs retain a usable expanded pad: " + JSON.stringify(browser), async () => {
    const phone = fullscreenPhone(browser); await phone.ready;
    await phone["tab-mouse"].dispatch("click");
    await phone["trackpad-fullscreen"].dispatch("click");
    assert.equal(phone.documentElement.dataset.trackpadExpanded, "true");
    assert.equal(phone["trackpad-area"].dataset.active, "true");
    phone.document.dispatch("keydown", { key: "Escape" });
    assert.equal(phone.documentElement.dataset.trackpadExpanded, "false");
    assert.equal(phone.history.index, 0);
  });
}

test("exiting before fullscreen permission resolves prevents late input or orientation locking", async () => {
  let finish;
  const phone = fullscreenPhone({ requestFullscreen: () => new Promise((resolve) => { finish = resolve; }) });
  await phone.ready; await phone["tab-mouse"].dispatch("click");
  const opening = phone["trackpad-fullscreen"].dispatch("click");
  phone.document.dispatch("keydown", { key: "Escape" });
  assert.equal(phone["trackpad-fullscreen"].disabled, true);
  await phone["trackpad-fullscreen"].dispatch("click");
  assert.equal(phone.fullscreenCalls.length, 1);
  finish(); await opening; await settle();
  assert.equal(phone.documentElement.dataset.trackpadExpanded, "false");
  assert.equal(phone.document.fullscreenElement, null);
  assert.deepEqual(phone.orientationCalls, []);
  assert.equal(phone.mouseCalls.filter(({ path }) => path.endsWith("/start")).length, 1);
  assert.equal(phone["trackpad-fullscreen"].disabled, false);
});

test("a late landscape lock is undone after the user exits", async () => {
  let finish;
  const phone = fullscreenPhone({ fullscreen: "native", lockOrientation: () => new Promise((resolve) => { finish = resolve; }) });
  await phone.ready; await phone["tab-mouse"].dispatch("click");
  const opening = phone["trackpad-fullscreen"].dispatch("click");
  await settle(); phone.history.back();
  finish(); await opening; await settle();
  assert.equal(phone.documentElement.dataset.trackpadExpanded, "false");
  assert.deepEqual(phone.orientationCalls, ["landscape", "unlock"]);
  assert.equal(phone.mouseCalls.filter(({ path }) => path.endsWith("/start")).length, 1);
});

test("three fingers exit the expanded pad without clicks and release an existing drag on entry", async () => {
  const phone = fullscreenPhone(); await phone.ready;
  await phone["tab-mouse"].dispatch("click");
  phone["trackpad-drag"].dispatch("click"); await settle();
  assert.equal(phone["trackpad-drag"]["aria-pressed"], "true");
  await phone["trackpad-fullscreen"].dispatch("click");
  assert.equal(phone["trackpad-drag"]["aria-pressed"], "false");
  for (const pointerId of [1, 2, 3]) phone["trackpad-area"].dispatch("pointerdown", {
    pointerId, pointerType: "touch", button: 0, clientX: pointerId * 20, clientY: 20,
  });
  for (const pointerId of [1, 2, 3]) phone["trackpad-area"].dispatch("pointerup", {
    pointerId, pointerType: "touch", clientX: pointerId * 20, clientY: 20,
  });
  await settle();
  assert.equal(phone.documentElement.dataset.trackpadExpanded, "false");
  assert.equal(phone["trackpad-area"].dataset.active, "false");
  const input = phone.mouseCalls.filter(({ path }) => path.endsWith("/events")).flatMap(({ body }) => body.events);
  assert.deepEqual(input, [{ kind: "down", button: "left" }]);
  assert.equal(phone.mouseCalls.filter(({ path }) => path.endsWith("/stop")).length, 2);
});

test("a failed input exits fullscreen and never automatically retries mouse actions", async () => {
  const phone = fullscreenPhone({ fullscreen: "native" }, (path) => path.endsWith("/events") ? response({ result: "blocked" }, 403) : undefined);
  await phone.ready; await phone["tab-mouse"].dispatch("click");
  await phone["trackpad-fullscreen"].dispatch("click");
  phone["trackpad-area"].dispatch("keydown", { key: "Enter" }); await settle();
  assert.equal(phone.documentElement.dataset.trackpadExpanded, "false");
  assert.equal(phone.document.fullscreenElement, null);
  assert.equal(phone["trackpad-area"].dataset.active, "false");
  assert.deepEqual(phone.orientationCalls, ["landscape", "unlock"]);
  assert.equal(phone.mouseCalls.filter(({ path }) => path.endsWith("/events")).length, 1);
  assert.equal(phone.mouseCalls.filter(({ path }) => path.endsWith("/start")).length, 2);
});

for (const event of ["blur", "visibilitychange"]) {
  test("expanded control stops and restores the normal page on " + event, async () => {
    const phone = fullscreenPhone({ fullscreen: "native" }); await phone.ready;
    await phone["tab-mouse"].dispatch("click"); await phone["trackpad-fullscreen"].dispatch("click");
    if (event === "blur") phone.window.dispatch(event);
    else { phone.document.hidden = true; phone.document.dispatch(event); }
    await settle();
    assert.equal(phone.documentElement.dataset.trackpadExpanded, "false");
    assert.equal(phone.document.fullscreenElement, null);
    assert.equal(phone["trackpad-area"].dataset.active, "false");
    assert.equal(phone.history.index, 0);
  });
}

test("a new or restored pairing focuses Text and returning preserves the draft selection", async () => {
  for (const fresh of [false, true]) {
    const phone = loadPhone((path) => {
      assert.equal(path, fresh ? "/api/pair" : "/api/session");
      return session(1);
    }, fresh ? new Map() : pairedStorage(), new Map(), fresh ? { hash: "#" + "a".repeat(22) } : {});
    await phone.ready;
    assert.equal(phone.document.activeElement, phone.draft);
    assert.equal(phone.draft.focusCount, 1);
    phone.type("Đừng sửa số 12.5 nếu chưa sẵn sàng.");
    phone.draft.selectionStart = 10;
    phone.draft.selectionEnd = 18;
    phone["tab-images"].dispatch("click");
    phone["tab-text"].dispatch("click");
    assert.equal(phone.document.activeElement, phone.draft);
    assert.equal(phone.draft.value, "Đừng sửa số 12.5 nếu chưa sẵn sàng.");
    assert.equal(phone.draft.selectionStart, 10);
    assert.equal(phone.draft.selectionEnd, 18);
  }
});

test("a QR connection made in the background focuses the draft when the page becomes visible", async () => {
  const phone = loadPhone(() => session(1), pairedStorage(), new Map(), { initiallyHidden: true });
  await phone.ready;
  assert.equal(phone.draft.focusCount, 0);
  phone.document.hidden = false;
  phone.document.dispatch("visibilitychange");
  await settle();
  assert.equal(phone.document.activeElement, phone.draft);
  assert.equal(phone.draft.focusCount, 1);
  phone.document.dispatch("visibilitychange"); await settle();
  assert.equal(phone.draft.focusCount, 1);
});

test("reading recent text cannot delay focus or sending after QR pairing", async () => {
  let finishRecent;
  const phone = loadPhone((path) => {
    if (path === "/api/pair") return recentSession(1);
    assert.equal(path, "/api/recent");
    return new Promise((resolve) => { finishRecent = resolve; });
  }, new Map(), new Map(), { hash: "#" + "b".repeat(22) });
  await settle();
  assert.match(phone.connection.textContent, /^Đã kết nối/);
  assert.equal(phone.document.activeElement, phone.draft);
  phone.type("Có thể nhập ngay khi đã ghép đôi.");
  assert.equal(phone.send.disabled, false);
  finishRecent(response({ available: false })); await phone.ready;
  assert.equal(phone.draft.focusCount, 1);
});

test("focus is retried when the browser becomes active after rejecting the initial attempt", async () => {
  const phone = loadPhone(() => session(1), pairedStorage());
  const focus = phone.draft.focus;
  let active = false;
  phone.draft.focus = () => { if (active) focus(); };
  await phone.ready;
  assert.equal(phone.draft.focusCount, 0);
  active = true; phone.window.dispatch("focus");
  assert.equal(phone.document.activeElement, phone.draft);
  assert.equal(phone.draft.focusCount, 1);
  phone.window.dispatch("pageshow");
  assert.equal(phone.draft.focusCount, 1);
});

test("switching tabs cancels deferred connection focus before returning to the foreground", async () => {
  const phone = loadPhone(() => imageSession(), pairedStorage(), new Map(), { initiallyHidden: true });
  await phone.ready;
  phone["tab-images"].dispatch("click");
  phone.document.hidden = false; phone.document.dispatch("visibilitychange");
  await settle();
  assert.equal(phone["panel-images"].hidden, false);
  assert.equal(phone.draft.focusCount, 0);
  phone["tab-text"].dispatch("click");
  assert.equal(phone.document.activeElement, phone.draft);
});

test("hidden speech tools stay hidden and cannot produce cleanup suggestions from a saved setting", async () => {
  const preferences = new Map([["syncvoice-cleanup", "on"]]);
  const sent = [];
  const phone = loadPhone((path, options) => {
    if (path === "/api/session") return session(1);
    sent.push(JSON.parse(options.body));
    return response({ result: "sent", next: 2 });
  }, pairedStorage(), preferences);
  await phone.ready;
  assert.equal(phone["cleanup-settings"].hidden, true);
  assert.equal(phone["cleanup-enabled"].checked, false);
  assert.equal(phone["quickedit-settings"].hidden, true);
  assert.equal(phone["recent-recovery"].hidden, true);
  const text = "Ừm, chờ ba lần, à hai lần thôi nếu chưa sẵn sàng";
  phone.type(text);
  assert.equal(phone["vocabulary-review"].hidden, true);
  phone.language.dispatch("click");
  assert.equal(phone["cleanup-settings"].hidden, true);
  assert.equal(phone["quickedit-settings"].hidden, true);
  await phone.send.dispatch("click");
  assert.equal(sent[0].text, text);
  phone.type("Ừm, dùng api");
  assert.equal(phone["vocabulary-preview"].textContent, "Ừm, dùng API");
  assert.equal(preferences.get("syncvoice-cleanup"), "on");
});

test("connection polls and language changes never steal focus from another editor", async () => {
  const phone = loadPhone(() => session(1), pairedStorage());
  await phone.ready;
  phone["settings-open"].dispatch("click");
  phone["vocabulary-entries"].focus();
  phone.checkConnection(); await settle();
  phone.language.dispatch("click");
  assert.equal(phone.document.activeElement, phone["vocabulary-entries"]);
  assert.equal(phone.draft.focusCount, 1);
});

for (const destination of ["images", "settings"]) {
  test("connection completion does not focus the hidden draft while viewing " + destination, async () => {
    let finish;
    const phone = loadPhone(() => new Promise((resolve) => { finish = resolve; }), pairedStorage());
    phone[destination === "settings" ? "settings-open" : "tab-images"].dispatch("click");
    if (destination === "settings") phone["settings-close"].focus();
    finish(imageSession()); await phone.ready;
    assert.equal(phone.draft.focusCount, 0);
    assert.notEqual(phone.document.activeElement, phone.draft);
    if (destination === "settings") phone["settings-close"].dispatch("click");
    phone["tab-text"].dispatch("click");
    assert.equal(phone.document.activeElement, phone.draft);
  });
}

test("a draft awaiting send confirmation is not automatically focused for editing", async () => {
  const storage = pairedStorage();
  const first = loadPhone((path) => path === "/api/session" ? session(1) : new Promise(() => {}), storage);
  await first.ready;
  first.type("Giữ nguyên cho đến khi có xác nhận.");
  void first.send.dispatch("click");
  const restored = loadPhone((path) => path === "/api/session" ? session(1) : response({ result: "sent", next: 2 }), storage);
  await restored.ready;
  restored["tab-images"].dispatch("click"); restored["tab-text"].dispatch("click");
  assert.equal(restored.draft.readOnly, true);
  assert.equal(restored.draft.focusCount, 0);
  assert.equal(restored.draft.value, "Giữ nguyên cho đến khi có xác nhận.");
  await restored.send.dispatch("click");
  assert.equal(restored.draft.readOnly, false);
  assert.equal(restored.document.activeElement, restored.draft);
  assert.equal(restored.draft.focusCount, 1);
});

test("selecting Mouse before connection starts it once capabilities arrive", async () => {
  let finish;
  const paths = [];
  const phone = loadPhone((path) => {
    paths.push(path);
    if (path === "/api/session") return new Promise((resolve) => { finish = resolve; });
    return response({ result: "active", next: 1, leaseMs: 2500 });
  }, pairedStorage());
  phone["tab-mouse"].dispatch("click");
  assert.deepEqual(paths, ["/api/session"]);
  finish(response({ name: "Windows", next: 1, trackpad: true }));
  await phone.ready; await settle();
  assert.deepEqual(paths, ["/api/session", "/api/trackpad/start"]);
  assert.equal(phone["trackpad-area"].dataset.active, "true");
  assert.equal(phone.draft.focusCount, 0);
});

test("reselecting Mouse is idempotent and polling respects a pause from Settings", async () => {
  let finishFirst;
  const paths = [];
  const phone = loadPhone((path) => {
    if (path === "/api/session") return response({ name: "Windows", next: 1, trackpad: true });
    paths.push(path);
    if (paths.length === 1) return new Promise((resolve) => { finishFirst = resolve; });
    return response(path.endsWith("/stop") ? { result: "stopped" } : { result: "active", next: 1, leaseMs: 2500 });
  }, pairedStorage());
  await phone.ready;
  const starting = phone["tab-mouse"].dispatch("click");
  await phone["tab-mouse"].dispatch("click");
  assert.deepEqual(paths, ["/api/trackpad/start"]);
  finishFirst(response({ result: "active", next: 1, leaseMs: 2500 })); await starting;
  await phone["tab-mouse"].dispatch("click");
  assert.deepEqual(paths, ["/api/trackpad/start"]);
  phone["settings-open"].dispatch("click");
  phone["settings-close"].dispatch("click");
  phone.checkConnection(); await settle();
  assert.deepEqual(paths, ["/api/trackpad/start", "/api/trackpad/stop"]);
  assert.equal(phone["trackpad-area"].dataset.active, "false");
  await phone["tab-mouse"].dispatch("click");
  assert.deepEqual(paths, ["/api/trackpad/start", "/api/trackpad/stop", "/api/trackpad/start"]);
  assert.equal(phone["trackpad-area"].dataset.active, "true");
});

test("tabs and settings preserve the same draft, quick edit and selected image nodes", async () => {
  const paths = [];
  const phone = loadPhone((path) => { paths.push(path); return imageSession(); }, pairedStorage());
  await phone.ready;
  assert.equal(phone["panel-text"].hidden, false);
  assert.equal(phone["panel-images"].hidden, true);
  assert.equal(phone["panel-mouse"].hidden, true);
  phone.type("Giữ nguyên 3.5 giây, không gửi nếu chưa sẵn sàng.\nHello!");
  phone["quickedit-command"].value = "đổi ba giây thành năm giây";
  chooseTestImage(phone);
  const draft = phone.draft.value;
  const files = phone["image-file"].files;
  const preview = phone["image-preview"].src;
  const rows = phone["image-queue"].children;
  for (const tab of ["images", "mouse", "text", "images"]) phone["tab-" + tab].dispatch("click");
  phone["settings-open"].dispatch("click");
  assert.equal(phone["phone-settings"].open, true);
  phone["settings-close"].dispatch("click");
  assert.equal(phone["panel-images"].hidden, false);
  assert.equal(phone["tab-images"]["aria-selected"], "true");
  assert.equal(phone["tab-text"].tabIndex, -1);
  assert.equal(phone["tab-images"].tabIndex, 0);
  assert.equal(phone.draft.value, draft);
  assert.equal(phone["quickedit-command"].value, "đổi ba giây thành năm giây");
  assert.equal(phone["image-file"].files, files);
  assert.equal(phone["image-preview"].src, preview);
  assert.equal(phone["image-queue"].children, rows);
  assert.equal(phone.document.activeElement, phone["settings-open"]);
  assert.deepEqual(paths, ["/api/session"]);
});

test("a folder batch keeps uploading once per image while another tab and settings are open", async () => {
  let finishFirst;
  const uploads = [], storage = pairedStorage();
  const phone = loadPhone((path, options) => {
    if (path === "/api/session") return imageSession(1, false);
    uploads.push({ path, file: options.body.get("file").name, signal: options.signal });
    if (uploads.length === 1) return new Promise((resolve) => { finishFirst = resolve; });
    return response({ result: "saved", next: 3, filename: "hai.png" });
  }, storage);
  await phone.ready;
  phone.type("Bản nháp vẫn ở đây");
  phone["tab-images"].dispatch("click");
  phone["image-file"].files = [new File(["one"], "một.png", { type: "image/png" }), new File(["two"], "hai.png", { type: "image/png" })];
  phone["image-file"].dispatch("change");
  const sending = phone["image-save"].dispatch("click");
  await settle();
  const receipt = storage.get("syncvoice-pending-image");
  phone["tab-text"].dispatch("click");
  phone["settings-open"].dispatch("click");
  assert.equal(phone["image-file"].disabled, true);
  assert.equal(phone["image-stop"].hidden, false);
  assert.equal(storage.get("syncvoice-pending-image"), receipt);
  assert.equal(uploads[0].signal.aborted, false);
  finishFirst(response({ result: "saved", next: 2, filename: "một.png" }));
  await sending;
  assert.deepEqual(uploads.map(({ path, file }) => [path, file]), [
    ["/api/images/1?target=folder&folderRevision=4", "một.png"],
    ["/api/images/2?target=folder&folderRevision=4", "hai.png"],
  ]);
  assert.equal(phone["phone-settings"].open, true);
  assert.equal(phone.draft.value, "Bản nháp vẫn ở đây");
  phone["settings-close"].dispatch("click");
  phone["tab-images"].dispatch("click");
  assert.match(phone["image-status"].textContent, /2\/2/);
  assert.equal(phone["image-file"].disabled, false);
  assert.equal(storage.has("syncvoice-pending-image"), false);
});

test("an in-flight text send keeps its draft and progress through every tab until confirmation", async () => {
  let finishSend;
  const sends = [];
  const phone = loadPhone((path, options) => {
    if (path === "/api/session") return imageSession();
    assert.equal(path, "/api/send");
    sends.push(JSON.parse(options.body));
    return new Promise((resolve) => { finishSend = resolve; });
  }, pairedStorage());
  await phone.ready;
  const text = "Không thay số 12.5 nếu chưa xác nhận.";
  phone.type(text);
  const sending = phone.send.dispatch("click");
  for (const tab of ["images", "mouse", "text"]) phone["tab-" + tab].dispatch("click");
  phone["settings-open"].dispatch("click");
  phone["settings-close"].dispatch("click");
  assert.equal(phone.draft.value, text);
  assert.equal(phone.draft.readOnly, true);
  assert.equal(phone.send.textContent, "Đang gửi…");
  assert.deepEqual(sends, [{ sequence: 1, text }]);
  finishSend(response({ result: "sent", next: 2 }));
  await sending;
  assert.equal(phone.draft.value, "");
  assert.equal(phone.draft.readOnly, false);
  assert.equal(phone.message.textContent, "Đã gửi tới máy tính.");
});

for (const destination of ["text", "images", "settings"]) {
  test("leaving Mouse for " + destination + " releases a held drag and selecting Mouse starts again", async () => {
    const calls = [];
    const phone = loadPhone((path, options) => {
      if (path === "/api/session") return response({ name: "Windows", next: 1, trackpad: true });
      const body = JSON.parse(options.body);
      calls.push({ path, options, body });
      return response(path.endsWith("/start") ? { result: "active", next: 1, leaseMs: 2500 } :
        path.endsWith("/events") ? { result: "sent", next: body.sequence + 1 } : { result: "stopped" });
    }, pairedStorage());
    await phone.ready;
    // Hidden controls cannot activate even if an old click is delivered.
    phone["trackpad-left"].dispatch("click");
    phone["trackpad-drag"].dispatch("click");
    assert.equal(calls.length, 0);
    await phone["tab-mouse"].dispatch("click");
    phone["trackpad-drag"].dispatch("click");
    await settle();
    assert.equal(phone["trackpad-drag"]["aria-pressed"], "true");
    assert.deepEqual(calls[1].body.events, [{ kind: "down", button: "left" }]);
    phone[destination === "settings" ? "settings-open" : "tab-" + destination].dispatch("click");
    assert.equal(calls.at(-1).path, "/api/trackpad/stop");
    assert.equal(calls.at(-1).body.id, calls[0].body.id);
    assert.equal(calls.at(-1).options.keepalive, true);
    assert.equal(phone["trackpad-area"].dataset.active, "false");
    assert.equal(phone["trackpad-drag"]["aria-pressed"], "false");
    assert.equal(phone["trackpad-left"].disabled, true);
    if (destination === "settings") {
      phone["settings-close"].dispatch("click");
      assert.equal(calls.filter(({ path }) => path.endsWith("/start")).length, 1);
      assert.equal(phone["trackpad-area"].dataset.active, "false");
    }
    await phone["tab-mouse"].dispatch("click");
    assert.equal(calls.filter(({ path }) => path.endsWith("/start")).length, 2);
    assert.equal(phone["trackpad-area"].dataset.active, "true");
    assert.notEqual(calls.at(-1).body.id, calls[0].body.id);
  });
}

test("leaving Mouse rejects a late acknowledgment and returning starts a fresh activation", async () => {
  let finishStart;
  const calls = [];
  const phone = loadPhone((path, options) => {
    if (path === "/api/session") return response({ name: "Windows", next: 1, trackpad: true });
    calls.push({ path, options });
    if (path.endsWith("/start")) {
      if (calls.length === 1) return new Promise((resolve) => { finishStart = resolve; });
      return response({ result: "active", next: 1, leaseMs: 2500 });
    }
    return response({ result: "stopped" });
  }, pairedStorage());
  await phone.ready;
  const starting = phone["tab-mouse"].dispatch("click");
  phone["tab-images"].dispatch("click");
  assert.equal(calls[0].options.signal.aborted, true);
  finishStart(response({ result: "active", next: 1, leaseMs: 2500 }));
  await starting;
  assert.equal(phone["trackpad-left"].disabled, true);
  assert.equal(phone["trackpad-area"].dataset.active, "false");
  assert.deepEqual(calls.map(({ path }) => path), ["/api/trackpad/start", "/api/trackpad/stop"]);
  await phone["tab-mouse"].dispatch("click");
  assert.equal(phone["trackpad-area"].dataset.active, "true");
  assert.notEqual(JSON.parse(calls[0].options.body).id, JSON.parse(calls[2].options.body).id);
});

test("files from Windows appear in Photos when the phone is idle", async () => {
  const polls = [];
  const phone = loadPhone((path, options) => {
    if (path.endsWith("/receipt")) return response({}, 204);
    if (!path.startsWith("/api/inbox")) return response({ name: "PC", device: "Android", next: 1, inbox: true });
    return new Promise((resolve) => { polls.push({ path, options, resolve }); });
  }, pairedStorage());
  await phone.ready;
  assert.equal(phone.labels.tabImages.textContent, "Ảnh");
  assert.equal(phone["panel-images"].hidden, true);
  assert.equal(polls[0].path, "/api/inbox");
  assert.equal(polls[0].options.headers.Authorization, "Bearer " + token);
  polls[0].resolve(response({ version: 0, files: [] }));
  await settle();
  assert.equal(polls[1].path, "/api/inbox?after=0");
  const file = { id: "A", name: "Ảnh thử.png", size: 120, preview: "/api/inbox/A/preview/B", download: "/api/inbox/A/download/B" };
  const documentFile = { id: "C", name: "Báo cáo.docx", size: 12000, download: "/api/inbox/C/download/D" };
  polls[1].resolve(response({ version: 2, files: [file, documentFile] }));
  await settle();
  assert.equal(phone["panel-images"].hidden, false);
  assert.equal(phone.inbox.hidden, false);
  assert.equal(phone["images-unavailable"].hidden, true);
  assert.equal(phone["inbox-count"].textContent, "2");
  const [photoRow, documentRow] = phone["inbox-files"].children;
  const [, photo, download] = photoRow.children;
  const [, document] = documentRow.children;
  assert.equal(photo.children[0].src, file.preview);
  assert.equal(photo.children[1].children[0].textContent, file.name);
  assert.equal(download.href, file.download);
  assert.equal(download.download, file.name);
  assert.equal(document.children[0].children[0].textContent, documentFile.name);
  polls[2].resolve(response({ version: 3, files: [documentFile] }));
  await settle();
  assert.equal(phone["inbox-count"].textContent, "1");
  polls[3].resolve(response({ error: "pair_required" }, 401));
  await settle();
  assert.equal(phone.inbox.hidden, true);
  assert.equal(phone["inbox-files"].children.length, 0);
});

test("incoming files preserve typing and refresh when returning to the page", async () => {
  const polls = [];
  const phone = loadPhone((path, options) => {
    if (path.endsWith("/receipt")) return response({}, 204);
    if (!path.startsWith("/api/inbox")) return response({ name: "PC", device: "iPhone", next: 1, inbox: true });
    return new Promise((resolve) => { polls.push({ options, resolve }); });
  }, pairedStorage());
  await phone.ready;
  phone.type("Đang nhập liệu");
  phone.document.hidden = true;
  phone.document.dispatch("visibilitychange");
  assert.equal(polls[0].options.signal.aborted, true);
  phone.document.hidden = false;
  phone.document.dispatch("visibilitychange");
  const file = { id: "A", name: "Tài liệu.pdf", size: 1000, download: "/api/inbox/A/download/B" };
  polls[1].resolve(response({ version: 1, files: [file] }));
  await settle();
  assert.equal(phone.draft.value, "Đang nhập liệu");
  assert.equal(phone["panel-text"].hidden, false);
  assert.equal(phone["inbox-count"].textContent, "1");
  phone["tab-images"].dispatch("click");
  assert.equal(phone["inbox-files"].children[0].children[2].download, file.name);
});

test("swiping an inbox file right reveals removal and a failed delete can be retried", async () => {
  const polls = [];
  const deletes = [];
  const phone = loadPhone((path, options) => {
    if (path.endsWith("/receipt")) return response({}, 204);
    if (!path.startsWith("/api/inbox")) return response({ name: "PC", device: "Android", next: 1, inbox: true });
    return new Promise((resolve) => {
      const calls = options.method === "DELETE" ? deletes : polls;
      calls.push({ path, options, resolve });
    });
  }, pairedStorage());
  await phone.ready;
  const first = { id: "A", name: "Một.pdf", size: 1000, download: "/api/inbox/A/download/B" };
  const second = { id: "C", name: "Hai.docx", size: 1200, download: "/api/inbox/C/download/D" };
  polls[0].resolve(response({ version: 2, files: [first, second] }));
  await settle();
  const row = phone["inbox-files"].children[0];
  const [actions, card] = row.children;
  actions.offsetWidth = 66;
  const touch = (type, x, y, pointerId = 1) => row.dispatch(type, { pointerId, pointerType: "touch", clientX: x, clientY: y });
  touch("pointerdown", 40, 10);
  touch("pointermove", 48, 125);
  touch("pointerup", 48, 125);
  assert.notEqual(row.dataset.deleteOpen, "true");
  assert.equal(card.style.transform, undefined);
  touch("pointerdown", 40, 10);
  touch("pointermove", 52, 12);
  assert.equal(card.style.transform, "translateX(12px)");
  assert.notEqual(row.dataset.deleteOpen, "true");
  touch("pointermove", 67, 16);
  assert.equal(card.style.transform, "translateX(27px)");
  touch("pointerup", 67, 16);
  assert.equal(row.dataset.deleteOpen, "true");
  assert.equal(card.style.transform, "");
  let blocked = false;
  row.dispatch("click", { detail: 1, preventDefault() { blocked = true; } });
  assert.equal(blocked, true);
  touch("pointerdown", 140, 30);
  touch("pointermove", 111, 32);
  assert.equal(card.style.transform, "translateX(37px)");
  touch("pointercancel", 111, 32);
  assert.equal(card.style.transform, "");
  assert.equal(row.dataset.deleteOpen, "true");
  touch("pointerdown", 140, 30);
  touch("pointermove", 111, 32);
  touch("pointerup", 111, 32);
  assert.equal(row.dataset.deleteOpen, "false");
  touch("pointerdown", 40, 10);
  touch("pointermove", 88, 12);
  touch("pointerup", 88, 12);
  assert.equal(row.dataset.deleteOpen, "true");
  assert.equal(deletes.length, 0);
  const remove = actions.children[0];
  assert.equal(remove.textContent, "Xóa");
  assert.equal(remove["aria-label"], "Xóa Một.pdf");
  let pending = remove.dispatch("click");
  assert.equal(deletes[0].path, "/api/inbox/A");
  assert.equal(deletes[0].options.headers.Authorization, "Bearer " + token);
  assert.equal(remove.disabled, true);
  deletes[0].resolve(response({}, 503));
  await pending;
  assert.equal(remove.disabled, false);
  assert.equal(phone["inbox-count"].textContent, "2");
  assert.match(phone["inbox-status"].textContent, /thử lại/);
  pending = remove.dispatch("click");
  deletes[1].resolve(response({}, 204));
  await pending;
  assert.equal(polls[1].options.signal.aborted, true);
  polls[1].resolve(response({ version: 2, files: [first, second] }));
  await settle();
  assert.equal(polls[2].path, "/api/inbox");
  assert.equal(phone["inbox-count"].textContent, "1");
  const [remaining] = phone["inbox-files"].children;
  assert.equal(remaining.children[2].download, second.name);
});

test("unsupported features keep their tabs with localized explanations", async () => {
  const phone = loadPhone(() => session(1), pairedStorage());
  await phone.ready;
  phone["tab-mouse"].dispatch("click");
  assert.equal(phone["panel-mouse"].hidden, false);
  assert.equal(phone["mouse-unavailable"].hidden, false);
  assert.match(phone["mouse-unavailable"].textContent, /Windows/);
  assert.equal(phone["trackpad-settings"].hidden, true);
  phone["settings-open"].dispatch("click");
  phone.language.dispatch("click");
  assert.equal(phone.labels.tabText.textContent, "Text");
  assert.equal(phone.labels.tabImages.textContent, "Photos");
  assert.equal(phone.labels.tabMouse.textContent, "Mouse");
  assert.equal(phone["phone-tabs"]["aria-label"], "SyncVoice features");
  assert.match(phone["mouse-unavailable"].textContent, /requires a Windows computer/);
  phone["settings-close"].dispatch("click");
  phone["tab-images"].dispatch("click");
  assert.match(phone["images-unavailable"].textContent, /Update the computer app/);
});

test("media volume swipes move one step horizontally and mute follows Windows state", async () => {
  const queued = [], actions = [];
  let volume = 52, muted = false;
  const phone = loadPhone((path, options) => {
    if (path === "/api/session") return response({ name: "PC", device: "Phone", next: 1, media: true });
    if (path === "/api/media") return response({ playback: true, next: 1, volume, muted });
    assert.equal(path, "/api/media/actions");
    const { sequence, action } = JSON.parse(options.body);
    actions.push(action);
    if (action === "volume_up") volume += 2;
    if (action === "volume_down") volume -= 2;
    if (action === "mute" || action === "unmute") muted = action === "mute";
    const result = action.endsWith("mute") ? "mute_changed" : "volume_changed";
    return response({ result, next: sequence + 1, volume, muted });
  }, pairedStorage(), new Map(), { setTimeout(callback, delay) { if (delay === 0) queued.push(callback); } });
  await phone.ready;
  phone["tab-media"].dispatch("click");
  await queued.shift()();
  const area = phone["media-volume-swipe"];
  const gesture = (dx, dy, event = "pointerup") => {
    area.dispatch("pointerdown", { pointerId: 1, isPrimary: true, button: 0, clientX: 100, clientY: 100 });
    return area.dispatch(event, { pointerId: 1, clientX: 100 + dx, clientY: 100 + dy });
  };
  await gesture(5, 0);
  await gesture(30, 60);
  await gesture(60, 0, "pointercancel");
  assert.deepEqual(actions, []);
  await gesture(52, 3);
  assert.equal(phone["media-volume-level"].textContent, "54%");
  await gesture(-52, 3);
  assert.equal(phone["media-volume-level"].textContent, "52%");
  const mute = phone["media-mute"];
  await mute.dispatch("click");
  assert.equal(mute.textContent, "Bật tiếng");
  assert.equal(mute.dataset.muted, "true");
  await mute.dispatch("click");
  assert.equal(mute.textContent, "Tắt tiếng");
  assert.equal(mute.dataset.muted, "false");
  assert.equal(phone["media-volume-level"].textContent, "52%");
  assert.deepEqual(actions, ["volume_up", "volume_down", "mute", "unmute"]);
});

test("tab keyboard navigation restores scroll and stays above the software keyboard", async () => {
  const phone = loadPhone(() => imageSession(), pairedStorage());
  await phone.ready;
  phone.draft.focus();
  phone.viewport.height = 444;
  phone.viewport.dispatch("resize");
  assert.equal(phone.styles.get("--phone-keyboard-inset"), "400px");
  phone.window.scrollY = 180;
  phone["tab-text"].dispatch("keydown", { key: "ArrowRight" });
  assert.equal(phone["panel-images"].hidden, false);
  assert.equal(phone.document.activeElement, phone["tab-images"]);
  assert.equal(phone.styles.get("--phone-keyboard-inset"), "0px");
  assert.equal(phone.window.scrollY, 0);
  phone.window.scrollY = 70;
  phone["tab-images"].dispatch("keydown", { key: "Home" });
  assert.equal(phone["panel-text"].hidden, false);
  assert.equal(phone.window.scrollY, 180);
  phone["tab-text"].dispatch("keydown", { key: "End" });
  assert.equal(phone["panel-media"].hidden, false);
  phone["tab-media"].dispatch("keydown", { key: "ArrowRight" });
  assert.equal(phone["panel-text"].hidden, false);
  phone.viewport.height = 780;
  phone.draft.focus();
  assert.equal(phone.styles.get("--phone-keyboard-inset"), "0px");
});

test("sending an image to the configured folder leaves the text draft intact", async () => {
  const phone = loadPhone((path, request) => {
    if (path === "/api/session") return imageSession(1, false);
    assert.equal(path, "/api/images/1?target=folder&folderRevision=4");
    assert.equal(request.method, "POST");
    assert.equal(request.headers.Authorization, "Bearer " + token);
    assert.equal(request.headers["Content-Type"], undefined);
    assert.equal(request.body.get("file").name, "ảnh.png");
    return response({ result: "saved", next: 2, folder: "Ảnh dự án", filename: "ảnh (2).png" });
  }, pairedStorage());
  await phone.ready;
  assert.equal(phone["image-chat"].hidden, true);
  assert.equal(phone["image-save"].textContent, "Lưu vào Ảnh dự án");
  phone.type("Nội dung trước khi gửi ảnh");
  chooseTestImage(phone);
  assert.match(phone["image-preview"].src, /^blob:/);
  await phone["image-save"].dispatch("click");
  assert.equal(phone.draft.value, "Nội dung trước khi gửi ảnh");
  assert.equal(phone["image-preview"].hidden, true);
  assert.match(phone["image-status"].textContent, /ảnh \(2\)\.png/);
});

test("the same image can be copied for manual paste after the chat focus check fails", async () => {
  const paths = [];
  const phone = loadPhone((path) => {
    if (path === "/api/session") return imageSession();
    paths.push(path);
    return paths.length === 1 ? response({ result: "focus_changed", next: 2 }) :
      response({ result: "clipboard_ready", next: 3 });
  }, pairedStorage());
  await phone.ready;
  chooseTestImage(phone, "image/heic", "camera.heic");
  assert.match(phone["image-status"].textContent, /HEIC/);
  assert.equal(phone["image-chat"].disabled, true);
  chooseTestImage(phone);
  await phone["image-chat"].dispatch("click");
  assert.equal(phone["image-preview"].hidden, false);
  assert.equal(phone["image-copy"].hidden, false);
  await phone["image-copy"].dispatch("click");
  assert.deepEqual(paths, ["/api/images/1?target=chat", "/api/images/2?target=chat&paste=manual"]);
  assert.match(phone["image-status"].textContent, /Ctrl\+V/);
});

test("after lost confirmation a reload checks the same image operation without reuploading", async () => {
  const storage = pairedStorage();
  const first = loadPhone((path) => {
    if (path === "/api/session") return imageSession();
    throw new Error("connection lost after write");
  }, storage);
  await first.ready;
  chooseTestImage(first);
  await first["image-chat"].dispatch("click");
  assert.equal(first["image-check"].hidden, false);
  assert.equal(first["image-save"].disabled, true);
  const second = loadPhone((path, request) => {
    if (path === "/api/session") return imageSession(2);
    assert.equal(path, "/api/images/1");
    assert.equal(request.method, "GET");
    assert.equal(request.body, undefined);
    return response({ result: "paste_requested", next: 2 });
  }, storage);
  await second.ready;
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(second["image-settings"].hidden, false);
  assert.equal(second["image-check"].hidden, true);
  assert.match(second["image-status"].textContent, /Đã yêu cầu dán/);
  assert.equal(storage.has("syncvoice-pending-image"), false);
});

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
  assert.equal(reloaded["quickedit-settings"].hidden, true);
  assert.equal(reloaded["recent-recovery"].hidden, false);
  await reloaded["recent-retry"].dispatch("click");
  assert.deepEqual(edits[0], edits[1]);
  assert.equal(reloaded["recent-retry"].hidden, true);
  assert.equal(reloaded["recent-recovery"].hidden, true);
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

// Keep regression coverage for the preserved pipeline while its public UI is hidden.
function loadPhoneWithCleanup(fetch, storage, preferences = new Map(), browser = {}) {
  return loadPhone(fetch, storage, preferences, { ...browser, showSpeechTools: true });
}

test("restoring the cleanup UI honors its default and previews an intent-preserving draft", async () => {
  const sends = [];
  const phone = loadPhoneWithCleanup((path, options) => {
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
  const phone = loadPhoneWithCleanup(() => session(1), storage);
  await phone.ready;
  const text = " Ừm, dùng type script và api nếu mã lỗi khác 400 ";
  phone.type(text);
  assert.equal(phone["vocabulary-preview"].textContent, "dùng TypeScript và API nếu mã lỗi khác 400.");
  phone["vocabulary-apply"].dispatch("click");
  phone["vocabulary-undo"].dispatch("click");
  assert.equal(phone.draft.value, text);
  const reloaded = loadPhoneWithCleanup(() => session(1), storage);
  await reloaded.ready;
  assert.equal(reloaded.draft.value, text);
});

test("cleanup preference persists and changing it only changes the preview", async () => {
  const storage = pairedStorage();
  const preferences = new Map();
  const phone = loadPhoneWithCleanup(() => session(1), storage, preferences);
  await phone.ready;
  phone.type("ừm, thêm api");
  assert.equal(phone["vocabulary-preview"].textContent, "thêm API.");
  setCleanup(phone, false);
  assert.equal(phone.draft.value, "ừm, thêm api");
  assert.equal(phone["vocabulary-preview"].textContent, "ừm, thêm API");
  const reloaded = loadPhoneWithCleanup(() => session(1), storage, preferences);
  await reloaded.ready;
  assert.equal(reloaded["cleanup-enabled"].checked, false);
  assert.equal(reloaded["vocabulary-preview"].textContent, "ừm, thêm API");
  setCleanup(reloaded, true);
  assert.equal(reloaded["vocabulary-preview"].textContent, "thêm API.");
});

test("cleanup never changes dictation during composition", async () => {
  const phone = loadPhoneWithCleanup(() => session(1), pairedStorage());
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
  const phone = loadPhoneWithCleanup(fetch, storage, preferences);
  await phone.ready;
  phone.type("ừm, thử ba lần, à hai lần thôi nếu timeout");
  phone["vocabulary-apply"].dispatch("click");
  await phone.send.dispatch("click");
  setCleanup(phone, false);
  phone["vocabulary-apply"].dispatch("click");
  assert.equal(phone["vocabulary-review"].hidden, true);
  const reloaded = loadPhoneWithCleanup(fetch, storage, preferences);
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
  const phone = loadPhoneWithCleanup((path, options) => {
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
  const phone = loadPhoneWithCleanup(() => session(1), pairedStorage());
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
  const phone = loadPhoneWithCleanup(() => session(1), pairedStorage());
  await phone.ready;
  phone["vocabulary-entries"].value = "ờm => ORM";
  phone["vocabulary-save"].dispatch("click");
  phone.type("Dùng ờm nếu cần");
  assert.equal(phone["vocabulary-preview"].textContent, "Dùng ORM nếu cần.");
});

test("switching language keeps cleanup configuration, the draft and its suggestion", async () => {
  const phone = loadPhoneWithCleanup(() => session(1), pairedStorage());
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
