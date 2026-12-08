"use strict";

const mediaWords = {
  tabMedia: ["Media", "Media"],
  mediaTitle: ["Điều khiển media", "Media controls"],
  mediaPrevious: ["Bài trước", "Previous"],
  mediaPlayPause: ["Phát / Tạm dừng", "Play / Pause"],
  mediaNext: ["Bài sau", "Next"],
  mediaVolume: ["Âm lượng PC", "PC volume"],
  mediaVolumeDown: ["Giảm âm lượng", "Volume down"],
  mediaVolumeUp: ["Tăng âm lượng", "Volume up"],
  mediaVolumeSwipe: ["Vuốt ← / →", "Swipe ← / →"],
  mediaMute: ["Tắt tiếng", "Mute"],
  mediaUnmute: ["Bật tiếng", "Unmute"],
  mediaMuted: ["Đã tắt tiếng PC.", "PC audio muted."],
  mediaUnmuted: ["Đã bật tiếng PC.", "PC audio unmuted."],
  mediaPairFirst: ["Ghép đôi với máy Windows để điều khiển media.", "Pair with a Windows computer to control media."],
  mediaUnavailable: ["Máy tính này chưa hỗ trợ điều khiển media.", "This computer does not support media controls yet."],
  mediaLoading: ["Đang kết nối điều khiển media…", "Connecting media controls…"],
  mediaOffline: ["Chưa kết nối được với PC. Đang thử lại…", "Could not reach your PC. Reconnecting…"],
  mediaRequested: ["Đã gửi lệnh media tới PC.", "Media command sent to your PC."],
  mediaAppsTitle: ["Ứng dụng trên PC", "Apps on your PC"],
  mediaAppsEmpty: ["Chọn ứng dụng trong SyncVoice trên PC để hiển thị ở đây.", "Select apps in SyncVoice on your PC to show them here."],
  mediaLaunchRequested: ["Đã yêu cầu Windows mở ứng dụng.", "Windows was asked to open the app."],
  mediaAppUnavailable: ["Ứng dụng đã rời danh sách. Kiểm tra mục Ứng dụng Media trên PC.", "The app left the list. Check Media apps on your PC."],
  mediaLaunchFailed: ["Windows chưa mở được ứng dụng. Kiểm tra lối tắt trên PC.", "Windows could not open the app. Check its shortcut on your PC."],
  mediaAdjusted: ["Đã cập nhật âm lượng PC.", "PC volume updated."],
  mediaFailed: ["Windows chưa thực hiện được thao tác này.", "Windows could not perform this action."],
  mediaPending: ["Kiểm tra kết quả trước khi thao tác lại.", "Check the result before trying again."],
  mediaAgain: ["Bạn có thể thực hiện lại thao tác.", "You can try the action again."],
  mediaConflict: ["Phiên điều khiển vừa thay đổi. Hãy thử lại.", "The control session changed. Try again."],
  mediaCheck: ["Kiểm tra lần thao tác", "Check last action"],
};

function phoneMedia({ language, request, token, unauthorized }) {
  const get = (name) => document.querySelector("#media-" + name);
  const notice = get("notice"), controls = get("controls"), status = get("status"), check = get("check");
  const playback = get("playback"), volume = get("volume"), level = get("volume-level");
  const previous = get("previous"), playPause = get("play-pause"), nextTrack = get("next");
  const volumeDown = get("volume-down"), volumeUp = get("volume-up");
  const volumeSwipe = get("volume-swipe"), mute = get("mute");
  const appsCard = get("apps-card"), appsEmpty = get("apps-empty"), appsList = get("apps");
  const appTiles = new Map();
  let renderedApps = "", iconRequests = null;
  let connected = false, supported = false, visible = false;
  let info = null, next = 1, pending = null, busy = false;
  let generation = 0, actionVersion = 0, poll = null, loading = false;
  let message = "", messageState = "";
  let swipe = null;

  function render() {
    const enabled = connected && supported;
    const locked = busy || pending !== null;
    notice.hidden = Boolean(enabled && info);
    notice.textContent = language.text(!connected ? "mediaPairFirst" : !supported ? "mediaUnavailable" : "mediaLoading");
    const volumeAvailable = Number.isInteger(info?.volume);
    controls.hidden = !enabled || !(info?.playback || volumeAvailable);
    playback.hidden = !info?.playback;
    volume.hidden = !volumeAvailable;
    previous.disabled = playPause.disabled = nextTrack.disabled = !enabled || !info?.playback || locked;
    volumeDown.disabled = !enabled || !volumeAvailable || locked || info.volume <= 0;
    volumeUp.disabled = !enabled || !volumeAvailable || locked || info.volume >= 100;
    volumeDown.setAttribute("aria-label", language.text("mediaVolumeDown"));
    volumeUp.setAttribute("aria-label", language.text("mediaVolumeUp"));
    const percent = volumeAvailable ? info.volume + "%" : "";
    if (level.textContent !== percent) level.textContent = percent;
    const muteAvailable = volumeAvailable && typeof info.muted === "boolean";
    mute.hidden = !muteAvailable;
    mute.disabled = !enabled || !muteAvailable || locked;
    mute.dataset.muted = String(Boolean(info?.muted));
    mute.textContent = language.text(info?.muted ? "mediaUnmute" : "mediaMute");
    renderApps(enabled, locked);
    check.hidden = !enabled || pending === null;
    check.disabled = busy;
    const text = language.text(message);
    if (status.textContent !== text) status.textContent = text;
    status.hidden = !text;
    status.dataset.state = messageState;
  }

  async function loadIcon(id, tile, signal) {
    try {
      const response = await fetch("/api/media/apps/" + id + "/icon", {
        headers: { Authorization: "Bearer " + token() }, credentials: "omit", cache: "no-store", signal,
      });
      if (!response.ok || response.headers.get("Content-Type") !== "image/png") return;
      const blob = await response.blob();
      if (signal.aborted || appTiles.get(id) !== tile) return;
      tile.url = URL.createObjectURL(blob);
      tile.image.src = tile.url;
      tile.image.hidden = false;
      tile.initial.hidden = true;
    } catch {
      // Keep the initial visible while Windows has no icon for this entry.
    }
  }

  function renderApps(enabled, locked) {
    const apps = enabled && Array.isArray(info?.apps) ? info.apps : null;
    appsCard.hidden = !apps;
    appsEmpty.hidden = !apps || apps.length !== 0;
    const key = JSON.stringify(apps);
    if (key !== renderedApps) {
      renderedApps = key;
      iconRequests?.abort();
      iconRequests = new AbortController();
      for (const tile of appTiles.values()) {
        if (tile.url) URL.revokeObjectURL(tile.url);
      }
      appTiles.clear();
      appsList.replaceChildren(...(apps ?? []).map((app) => {
        const row = document.createElement("li");
        const button = document.createElement("button");
        const image = document.createElement("img");
        const initial = document.createElement("span");
        const label = document.createElement("span");
        button.className = "media-app";
        button.type = "button";
        image.alt = "";
        image.hidden = true;
        initial.className = "media-app-initial";
        initial.setAttribute("aria-hidden", "true");
        initial.textContent = [...app.name][0]?.toUpperCase() ?? "•";
        label.textContent = app.name;
        button.append(initial, image, label);
        button.addEventListener("click", () => { if (!button.disabled) return send("launch_app", app.id); });
        row.append(button);
        const tile = { button, image, initial };
        appTiles.set(app.id, tile);
        void loadIcon(app.id, tile, iconRequests.signal);
        return row;
      }));
    }
    for (const tile of appTiles.values()) tile.button.disabled = locked || !enabled;
  }

  function schedule(delay = 0) {
    clearTimeout(poll);
    poll = null;
    if (visible && !document.hidden && connected && supported && !loading) {
      poll = setTimeout(refresh, delay);
    }
  }

  async function refresh() {
    if (!visible || !connected || busy) { schedule(3000); return; }
    loading = true;
    const version = generation;
    const lastAction = actionVersion;
    try {
      const { status, data } = await request("/api/media");
      if (version !== generation) return;
      if (status === 401) { unauthorized(); return; }
      if (status !== 200 || !Number.isSafeInteger(data.next)) throw new Error("media status unavailable");
      if (lastAction !== actionVersion) return;
      info = data;
      next = Math.max(next, data.next);
      if (message === "mediaOffline") message = messageState = "";
    } catch {
      if (version === generation && pending === null) {
        message = "mediaOffline";
        messageState = "error";
      }
    } finally {
      if (version === generation) {
        loading = false;
        render();
        schedule(3000);
      }
    }
  }

  async function send(action, appId) {
    if (!connected || !supported || busy || (action && pending !== null)) return;
    const version = generation;
    const sequence = pending ?? next;
    pending = sequence;
    busy = true;
    actionVersion++;
    message = messageState = "";
    render();
    try {
      const { status, data } = action ? await request("/api/media/actions", { sequence, action, appId }) :
        await request("/api/media/actions/" + sequence);
      if (version !== generation) return;
      if (status === 401) { unauthorized(); return; }
      if (!Number.isSafeInteger(data.next)) throw new Error("media receipt unavailable");
      const outcomes = {
        requested: "mediaRequested", volume_changed: "mediaAdjusted", unavailable: "mediaFailed",
        mute_changed: data.muted ? "mediaMuted" : "mediaUnmuted",
        not_started: "mediaAgain", conflict: "mediaConflict", processing: "mediaPending",
        launch_requested: "mediaLaunchRequested", launch_failed: "mediaLaunchFailed", app_unavailable: "mediaAppUnavailable",
      };
      if (!Object.hasOwn(outcomes, data.result)) throw new Error("unknown media result");
      next = Math.max(next, data.next);
      if (data.result !== "processing") pending = null;
      if (info && Number.isInteger(data.volume)) info.volume = data.volume;
      if (info && typeof data.muted === "boolean") info.muted = data.muted;
      message = outcomes[data.result];
      messageState = ["unavailable", "conflict", "launch_failed", "app_unavailable"].includes(data.result) ? "error" : "ready";
    } catch {
      if (version === generation) {
        message = "mediaPending";
        messageState = "error";
      }
    } finally {
      if (version === generation) {
        busy = false;
        render();
      }
    }
  }

  for (const [button, action] of [[previous, "previous"], [playPause, "play_pause"], [nextTrack, "next"],
    [volumeDown, "volume_down"], [volumeUp, "volume_up"]]) {
    button.addEventListener("click", () => { if (!button.disabled) return send(action); });
  }
  mute.addEventListener("click", () => { if (!mute.disabled) return send(info.muted ? "unmute" : "mute"); });
  volumeSwipe.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0 || volumeDown.disabled && volumeUp.disabled) return;
    swipe = { id: event.pointerId, x: event.clientX, y: event.clientY };
    volumeSwipe.setPointerCapture?.(event.pointerId);
  });
  volumeSwipe.addEventListener("pointerup", (event) => {
    if (!swipe || event.pointerId !== swipe.id) return;
    const dx = event.clientX - swipe.x, dy = event.clientY - swipe.y;
    swipe = null;
    if (Math.abs(dx) < 26 || Math.abs(dx) <= Math.abs(dy) * 1.25) return;
    const button = dx > 0 ? volumeUp : volumeDown;
    if (!button.disabled) return send(dx > 0 ? "volume_up" : "volume_down");
  });
  for (const event of ["pointercancel", "lostpointercapture"]) {
    volumeSwipe.addEventListener(event, ({ pointerId }) => { if (swipe?.id === pointerId) swipe = null; });
  }
  check.addEventListener("click", () => { if (pending !== null) return send(); });
  document.addEventListener("visibilitychange", () => schedule());
  language.onChange(render);
  render();
  return {
    update(paired, capability) {
      if (connected === paired && supported === capability) return;
      connected = paired;
      supported = capability;
      generation++;
      info = null;
      swipe = null;
      next = 1;
      pending = null;
      busy = loading = false;
      message = messageState = "";
      render();
      schedule();
    },
    setVisible(value) {
      if (visible === value) return;
      visible = value;
      schedule();
    },
  };
}
