"use strict";

const phoneNavigationWords = {
  phoneTabs: ["Chức năng SyncVoice", "SyncVoice features"],
  tabText: ["Nhập liệu", "Text"],
  tabImages: ["Ảnh", "Photos"],
  tabMouse: ["Chuột", "Mouse"],
  phoneSettings: ["Cài đặt", "Settings"],
  trackpadFullscreen: ["Mở trackpad toàn màn hình ngang", "Open landscape fullscreen trackpad"],
  trackpadFullscreenHint: ["Toàn màn hình ngang. Chạm ba ngón hoặc dùng Quay lại/Esc để thoát.", "Landscape fullscreen. Touch with three fingers or use Back/Esc to exit."],
  settingsClose: ["Đóng", "Close"],
  settingsLanguage: ["Ngôn ngữ giao diện", "Interface language"],
  imagesPairFirst: ["Ghép đôi với máy tính để gửi tệp.", "Pair with your computer to send files."],
  imagesUnavailable: ["Bản SyncVoice trên máy tính chưa hỗ trợ gửi tệp. Hãy cập nhật ứng dụng trên máy tính.", "This computer's SyncVoice version does not support file transfers. Update the computer app."],
  mousePairFirst: ["Ghép đôi với máy Windows để dùng trackpad.", "Pair with a Windows computer to use the trackpad."],
  mouseUnavailable: ["Trackpad cần máy Windows có phiên bản SyncVoice hỗ trợ điều khiển chuột.", "The trackpad requires a Windows computer with mouse control support in SyncVoice."],
};

function phoneNavigation({ language, trackpad, media }) {
  const names = ["text", "images", "mouse", "media"];
  const buttons = names.map((name) => document.querySelector("#tab-" + name));
  const panels = names.map((name) => document.querySelector("#panel-" + name));
  const tabs = document.querySelector("#phone-tabs");
  const settings = document.querySelector("#phone-settings");
  const openSettings = document.querySelector("#settings-open");
  const closeSettings = document.querySelector("#settings-close");
  const imagesNotice = document.querySelector("#images-unavailable");
  const mouseNotice = document.querySelector("#mouse-unavailable");
  const draft = document.querySelector("#draft");
  const scrollPositions = new Map();
  let current = "text";
  let state = {};
  let focusPending = false;
  const fullscreen = trackpadFullscreen({ language, trackpad });

  function editing() {
    const element = document.activeElement;
    return element && !element.readOnly && (element.tagName === "TEXTAREA" || element.isContentEditable ||
      element.tagName === "INPUT" && ["text", "search", "email", "tel", "url", "number", "password"].includes(element.type));
  }

  function keyboardInset() {
    const viewport = window.visualViewport;
    const obscured = viewport && editing() ? window.innerHeight - viewport.height - viewport.offsetTop : 0;
    // Ignore changes in browser chrome height. A software keyboard needs room
    // above both the tab bar and the iPhone home indicator.
    return obscured > 120 ? Math.round(obscured) : 0;
  }

  function syncViewport() {
    document.documentElement.style.setProperty("--phone-keyboard-inset", keyboardInset() + "px");
  }

  function render() {
    tabs.setAttribute("aria-label", language.text("phoneTabs"));
    for (let index = 0; index < names.length; index++) {
      const selected = names[index] === current;
      buttons[index].setAttribute("aria-selected", String(selected));
      buttons[index].tabIndex = selected ? 0 : -1;
      panels[index].hidden = !selected;
    }
    imagesNotice.hidden = Boolean(state.connected && (state.images || state.inbox));
    imagesNotice.textContent = language.text(state.connected ? "imagesUnavailable" : "imagesPairFirst");
    mouseNotice.hidden = Boolean(state.connected && state.trackpad);
    mouseNotice.textContent = language.text(state.connected ? "mouseUnavailable" : "mousePairFirst");
    fullscreen.update(current === "mouse" && Boolean(state.connected && state.trackpad) && !settings.open);
  }

  function focusDraft(onlyIfIdle = false) {
    if (!onlyIfIdle) focusPending = current === "text" && !settings.open;
    if (current !== "text" || settings.open || document.hidden || draft.readOnly || draft.disabled) return;
    if (onlyIfIdle && document.activeElement !== draft && editing()) { focusPending = false; return; }
    // Keep this synchronous on tab clicks so mobile browsers can open the
    // keyboard. Native keyboard dictation still needs its microphone button.
    draft.focus();
    if (document.activeElement === draft) focusPending = false;
  }

  function retryFocus() {
    if (focusPending) focusDraft(true);
  }

  function startMouse() {
    if (current === "mouse" && !settings.open && state.connected && state.trackpad) return trackpad.start();
  }

  function select(name, focusText = true) {
    if (!names.includes(name)) return;
    if (name === current) {
      if (focusText) focusDraft();
      return startMouse();
    }
    focusPending = false;
    // Stop before hiding the pointer surface. This also cancels an activation
    // or motion acknowledgment that is still in flight.
    if (current === "mouse") { fullscreen.update(false); trackpad.setVisible(false); }
    scrollPositions.set(current, window.scrollY || 0);
    if (editing()) document.activeElement.blur();
    current = name;
    render();
    if (name === "images") document.dispatchEvent?.(new Event("syncvoice-inbox-visible"));
    trackpad.setVisible(current === "mouse" && !settings.open);
    media.setVisible(current === "media" && !settings.open);
    window.scrollTo?.(0, scrollPositions.get(current) || 0);
    if (focusText) focusDraft();
    syncViewport();
    return startMouse();
  }

  for (let index = 0; index < names.length; index++) {
    buttons[index].addEventListener("click", () => select(names[index]));
    buttons[index].addEventListener("keydown", (event) => {
      let target;
      if (event.key === "ArrowRight") target = (index + 1) % names.length;
      else if (event.key === "ArrowLeft") target = (index + names.length - 1) % names.length;
      else if (event.key === "Home") target = 0;
      else if (event.key === "End") target = names.length - 1;
      if (target === undefined) return;
      event.preventDefault();
      select(names[target], false);
      buttons[target].focus();
    });
  }

  openSettings.addEventListener("click", () => {
    focusPending = false;
    fullscreen.update(false);
    trackpad.setVisible(false);
    media.setVisible(false);
    if (editing()) document.activeElement.blur();
    settings.showModal();
    syncViewport();
  });
  closeSettings.addEventListener("click", () => settings.close());
  settings.addEventListener("close", () => {
    trackpad.setVisible(current === "mouse");
    media.setVisible(current === "media");
    render();
    if (current === "images") document.dispatchEvent?.(new Event("syncvoice-inbox-visible"));
    openSettings.focus();
    syncViewport();
  });
  for (const event of ["resize", "scroll"]) window.visualViewport?.addEventListener(event, syncViewport);
  window.addEventListener("resize", syncViewport);
  for (const event of ["focus", "pageshow"]) window.addEventListener(event, retryFocus);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) retryFocus(); });
  document.addEventListener("focusin", syncViewport);
  document.addEventListener("focusout", () => { void Promise.resolve().then(syncViewport); });
  language.onChange(render);
  trackpad.setVisible(false);
  render();
  syncViewport();
  return {
    showInbox() {
      if (current !== "text" || settings.open || keyboardInset()) return;
      if (editing() && document.activeElement !== draft) return;
      select("images", false);
    },
    update(info) {
      const justConnected = info.connected && !state.connected;
      const mouseAvailable = info.connected && info.trackpad && !(state.connected && state.trackpad);
      state = info;
      render();
      if (!info.connected) focusPending = false;
      else if (justConnected) focusPending = current === "text" && !settings.open;
      retryFocus();
      if (mouseAvailable) void startMouse();
    },
  };
}

function trackpadFullscreen({ language, trackpad }) {
  const button = document.querySelector("#trackpad-fullscreen");
  const pad = document.querySelector("#trackpad-area");
  const panel = document.querySelector("#panel-mouse");
  const root = document.documentElement;
  const historyKey = "syncvoiceTrackpadFullscreen";
  const touches = new Set();
  let eligible = false;
  let expanded = false;
  let generation = 0;
  let nativeObserved = false;
  let locked = false;
  let backPending = false;
  let entering = false;
  let scrollY = 0;
  let panelTabIndex;

  function render() {
    button.hidden = !eligible;
    button.disabled = backPending || entering;
    button.setAttribute("aria-label", language.text("trackpadFullscreen"));
    button.setAttribute("title", language.text("trackpadFullscreenHint"));
  }

  function exitNative() {
    if (document.fullscreenElement === pad) void document.exitFullscreen?.().catch(() => {});
  }

  function close(fromHistory = false) {
    if (!expanded) return;
    expanded = false;
    const marker = generation++;
    // Stop input before resizing the surface, including a captured drag.
    trackpad.setVisible(false);
    touches.clear();
    root.dataset.trackpadExpanded = "false";
    panel.tabIndex = panelTabIndex;
    if (locked) { window.screen?.orientation?.unlock?.(); locked = false; }
    exitNative();
    if (!fromHistory && history.state?.[historyKey] === marker) {
      backPending = true;
      history.back();
    }
    trackpad.setVisible(eligible);
    render();
    if (eligible && !document.hidden) button.focus();
    window.scrollTo?.(0, scrollY);
  }

  async function open() {
    if (!eligible || expanded || entering || backPending || document.hidden) return;
    trackpad.setVisible(false);
    expanded = true;
    entering = true;
    const epoch = ++generation;
    nativeObserved = false;
    scrollY = window.scrollY || 0;
    panelTabIndex = panel.tabIndex;
    panel.tabIndex = -1;
    root.dataset.trackpadExpanded = "true";
    history.pushState({ ...history.state, [historyKey]: epoch }, "");
    pad.focus();
    render();
    try {
      try {
        // Request synchronously from the click, before its user activation ends.
        await pad.requestFullscreen?.({ navigationUI: "hide" });
      } catch { /* iPhone and denied requests use the same viewport-filling layout. */ }
      if (generation !== epoch || !expanded) { exitNative(); return; }
      nativeObserved = document.fullscreenElement === pad;
      const orientation = window.screen?.orientation;
      if (nativeObserved && orientation?.lock) {
        try {
          await orientation.lock("landscape");
          if (generation !== epoch || !expanded) { orientation.unlock?.(); return; }
          locked = true;
        } catch { /* Safari uses the phone's physical orientation. */ }
      }
      if (generation !== epoch || !expanded) return;
      trackpad.setVisible(true);
      await trackpad.start();
    } finally {
      entering = false;
      render();
    }
  }

  button.addEventListener("click", open);
  pad.addEventListener("pointerdown", (event) => {
    if (!expanded || event.pointerType !== "touch") return;
    touches.add(event.pointerId);
    if (touches.size >= 3) { event.preventDefault(); close(); }
  });
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) {
    pad.addEventListener(event, (e) => touches.delete(e.pointerId));
  }
  document.addEventListener("keydown", (event) => {
    if (expanded && event.key === "Escape") { event.preventDefault(); close(); }
  });
  document.addEventListener("fullscreenchange", () => {
    if (!expanded) return;
    if (document.fullscreenElement === pad) nativeObserved = true;
    else if (nativeObserved) close();
  });
  window.addEventListener("popstate", () => {
    backPending = false;
    close(true);
    render();
  });
  trackpad.onStop(() => close());
  language.onChange(render);
  render();
  return { update(value) { eligible = value; if (!eligible) close(); render(); } };
}
