// NoIsland - hides the Dynamic Island in SpringBoard until the next respring.
// Built for jinsb on iOS 27.0.1+. Intentionally omits whenGone() so closing jinsb
// keeps the island hidden; respringing SpringBoard restores everything to stock.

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

function setViewVisibility(view, hide) {
  if (!view) return;
  try {
    if (view.isHidden() !== hide) view.setHidden_(hide);
  } catch (e) {}
  try {
    const targetAlpha = hide ? 0.0 : 1.0;
    if (Math.abs(Number(view.alpha()) - targetAlpha) > 0.01) {
      view.setAlpha_(targetAlpha);
    }
  } catch (e) {}
}

function collectExtraApertureWindows() {
  const found = [];
  try {
    const app = cls("UIApplication").sharedApplication();
    const scenes = app ? app.connectedScenes() : null;
    if (!scenes) return found;
    const list = scenes.allObjects ? scenes.allObjects() : scenes;
    for (const scene of list || []) {
      let wins = null;
      try { wins = scene.windows(); } catch (e) {}
      for (const win of wins || []) {
        let cname = "";
        try { cname = String(win.class()); } catch (e) {}
        if (cname.indexOf("SystemAperture") !== -1) found.push(win);
      }
    }
  } catch (e) {}
  return found;
}

function apply(on) {
  const hideContainer = on && !!pref("hideContainer");
  const hideCurtain = on && !!pref("hideCurtain");
  const hideWindow = on && !!pref("hideWindow");
  const allowRestore = !!pref("restoreOnSwitchOff");

  // If switched off and user wants respring-only restore, leave hidden views alone.
  if (!on && !allowRestore) return;

  let hitContainers = 0;
  let hitCurtains = 0;
  let hitWindows = 0;

  for (const name of CONTAINER_CLASSES) {
    if (!cls(name)) continue;
    for (const v of views(name)) {
      hitContainers++;
      setViewVisibility(v, hideContainer);
    }
  }

  for (const name of CURTAIN_CLASSES) {
    if (!cls(name)) continue;
    for (const v of views(name)) {
      hitCurtains++;
      setViewVisibility(v, hideCurtain);
    }
  }

  const seenWin = [];
  for (const name of WINDOW_CLASSES) {
    if (!cls(name)) continue;
    for (const w of views(name)) {
      hitWindows++;
      seenWin.push(w);
      setViewVisibility(w, hideWindow);
    }
  }

  if (hideWindow || (!on && allowRestore)) {
    for (const w of collectExtraApertureWindows()) {
      hitWindows++;
      setViewVisibility(w, hideWindow);
    }
  }

  if (!loggedOnce) {
    loggedOnce = true;
    log("[NoIsland]", device.model, "iOS", device.system,
        "containers:", hitContainers, "curtains:", hitCurtains, "windows:", hitWindows);
  }
}

function installGuardHooks() {
  const containerTargets = CONTAINER_CLASSES.filter(c => !!cls(c));
  for (const name of containerTargets) {
    hook(name, "setHidden:", (self, orig, hidden) => {
      if (active && !!pref("hideContainer")) {
        orig(true);
        return;
      }
      orig(hidden);
    });
    hook(name, "setAlpha:", (self, orig, alpha) => {
      if (active && !!pref("hideContainer")) {
        orig(0.0);
        return;
      }
      orig(alpha);
    });
  }

  const curtainTargets = CURTAIN_CLASSES.filter(c => !!cls(c));
  for (const name of curtainTargets) {
    hook(name, "setHidden:", (self, orig, hidden) => {
      if (active && !!pref("hideCurtain")) {
        orig(true);
        return;
      }
      orig(hidden);
    });
    hook(name, "setAlpha:", (self, orig, alpha) => {
      if (active && !!pref("hideCurtain")) {
        orig(0.0);
        return;
      }
      orig(alpha);
    });
  }

  const windowTargets = WINDOW_CLASSES.filter(c => !!cls(c));
  for (const name of windowTargets) {
    hook(name, "setHidden:", (self, orig, hidden) => {
      if (active && !!pref("hideWindow")) {
        orig(true);
        return;
      }
      orig(hidden);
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

// Re-sweep periodically in case SpringBoard rebuilds aperture views after lock/unlock.
every(5, () => {
  if (active) apply(true);
});
