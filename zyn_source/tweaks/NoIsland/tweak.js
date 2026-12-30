// NoIsland 1.0.2 - hides the Dynamic Island windows, layers, pill, and curtain on iOS 27.0.1
// until the next respring. Omits whenGone() intentionally so closing jinsb keeps it hidden.

const CONTAINER_CLASSES = [
  "SBSystemApertureContainerView",
  "SBSystemApertureView",
  "_SBSystemApertureGainMapView"
];

const CURTAIN_CLASSES = [
  "_SBSystemApertureMagiciansCurtainView",
  "SBSystemApertureMagiciansCurtainView"
];

const WINDOW_CLASSES = [
  "SBSystemApertureWindow",
  "SBSystemApertureCurtainWindow"
];

let active = true;
let loggedOnce = false;

function hideViewHard(view, hide) {
  if (!view) return;
  try { view.setHidden_(hide); } catch (e) {}
  try { view.setAlpha_(hide ? 0.0 : 1.0); } catch (e) {}
  try {
    const layer = view.layer();
    if (layer) {
      layer.setHidden_(hide);
      layer.setOpacity_(hide ? 0.0 : 1.0);
    }
  } catch (e) {}
}

function hideTree(root, hide, depth) {
  if (!root || depth > 4) return;
  hideViewHard(root, hide);
  try {
    const subs = root.subviews();
    if (!subs) return;
    for (const s of subs) hideTree(s, hide, depth + 1);
  } catch (e) {}
}

function apply(on) {
  const hideWindow = on && !!pref("hideWindow");
  const hideContainer = on && !!pref("hideContainer");
  const hideCurtain = on && !!pref("hideCurtain");
  const allowRestore = !!pref("restoreOnSwitchOff");

  if (!on && !allowRestore) return;

  let hitContainers = 0;
  let hitCurtains = 0;
  let hitWindows = 0;

  for (const name of WINDOW_CLASSES) {
    if (!cls(name)) continue;
    for (const w of views(name)) {
      hitWindows++;
      if (!loggedOnce) {
        let subNames = [];
        try {
          for (const s of (w.subviews() || [])) subNames.push(String(s.class()));
        } catch (e) {}
        try {
          log("[NoIsland] win", String(w.class()), "frame:", w.frame(), "hidden:", w.isHidden(), "subs:", subNames.join(","));
        } catch (e) {}
      }
      if (hideWindow || (!on && allowRestore)) {
        hideTree(w, hideWindow, 0);
        try { w.setUserInteractionEnabled_(!hideWindow); } catch (e) {}
        try {
          const rvc = w.rootViewController();
          if (rvc && rvc.view()) hideTree(rvc.view(), hideWindow, 0);
        } catch (e) {}
      }
    }
  }

  for (const name of CONTAINER_CLASSES) {
    if (!cls(name)) continue;
    for (const v of views(name)) {
      hitContainers++;
      hideViewHard(v, hideContainer);
    }
  }

  for (const name of CURTAIN_CLASSES) {
    if (!cls(name)) continue;
    for (const v of views(name)) {
      hitCurtains++;
      hideViewHard(v, hideCurtain);
    }
  }

  if (!loggedOnce) {
    loggedOnce = true;
    log("[NoIsland] 1.0.2", device.model, "iOS", device.system,
        "windows:", hitWindows, "containers:", hitContainers, "curtains:", hitCurtains,
        "hideWindow:", hideWindow);
  }
}

function installGuardHooks() {
  for (const name of WINDOW_CLASSES) {
    if (!cls(name)) continue;
    hook(name, "setHidden:", (self, orig, hidden) => {
      if (active && !!pref("hideWindow")) { orig(true); return; }
      orig(hidden);
    });
    hook(name, "setAlpha:", (self, orig, alpha) => {
      if (active && !!pref("hideWindow")) { orig(0.0); return; }
      orig(alpha);
    });
  }

  for (const name of CONTAINER_CLASSES) {
    if (!cls(name)) continue;
    hook(name, "setHidden:", (self, orig, hidden) => {
      if (active && (!!pref("hideContainer") || !!pref("hideWindow"))) { orig(true); return; }
      orig(hidden);
    });
    hook(name, "setAlpha:", (self, orig, alpha) => {
      if (active && (!!pref("hideContainer") || !!pref("hideWindow"))) { orig(0.0); return; }
      orig(alpha);
    });
  }

  for (const name of CURTAIN_CLASSES) {
    if (!cls(name)) continue;
    hook(name, "setHidden:", (self, orig, hidden) => {
      if (active && (!!pref("hideCurtain") || !!pref("hideWindow"))) { orig(true); return; }
      orig(hidden);
    });
    hook(name, "setAlpha:", (self, orig, alpha) => {
      if (active && (!!pref("hideCurtain") || !!pref("hideWindow"))) { orig(0.0); return; }
      orig(alpha);
    });
  }
}

installGuardHooks();
apply(active);

onPrefs(() => apply(active));
onSwitch(state => {
  active = state;
  apply(active);
});

// Re-apply every 2s in case SpringBoard rebuilds aperture layers on unlock/Live Activity
every(2, () => {
  if (active) apply(true);
});
