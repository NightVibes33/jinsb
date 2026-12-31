// NoTodayView 1.0.6 - 100% HOOK-FREE native UIScrollView boundary lock
// Eliminates all SpringBoard hooks (zero keyboard drops, zero app crashes, zero main-thread stalls)
// while hard-stopping Today View on both Home Screen and Lock Screen.

let active = true;
let loggedOnce = false;

// Home Screen saved state
let savedHomeBounces = null;
let savedHomeAlwaysBounceH = null;
let savedHomeInset = null;

// Lock Screen (CoverSheet) saved state
let savedLsBounces = null;
let savedLsAlwaysBounceH = null;
let savedLsInset = null;

function getRootFolderController() {
  try {
    const ic = cls("SBIconController");
    if (!ic) return null;
    const shared = ic.sharedInstance();
    if (!shared) return null;
    try {
      const mgr = shared.iconManager();
      if (mgr && mgr.respondsToSelector_("rootFolderController")) {
        const rfc = mgr.rootFolderController();
        if (rfc) return rfc;
      }
    } catch (e) {}
    try {
      if (shared.respondsToSelector_("_rootFolderController")) {
        return shared._rootFolderController();
      }
    } catch (e) {}
  } catch (e) {}
  return null;
}

function getRootFolderView() {
  const rfc = getRootFolderController();
  if (rfc) {
    try {
      if (rfc.respondsToSelector_("rootFolderView")) {
        const rfv = rfc.rootFolderView();
        if (rfv) return rfv;
      }
    } catch (e) {}
  }
  try {
    const list = views("SBRootFolderView");
    if (list && list.length > 0) return list[0];
  } catch (e) {}
  return null;
}

function getCoverSheetView() {
  try {
    const lsm = cls("SBLockScreenManager");
    if (lsm) {
      const shared = lsm.sharedInstance();
      if (shared && shared.respondsToSelector_("coverSheetViewController")) {
        const csvc = shared.coverSheetViewController();
        if (csvc && csvc.respondsToSelector_("coverSheetView")) {
          const csv = csvc.coverSheetView();
          if (csv) return csv;
        }
      }
    }
  } catch (e) {}
  try {
    const list = views("CSCoverSheetView");
    if (list && list.length > 0) return list[0];
  } catch (e) {}
  return null;
}

function getFirstHomeOffsetX(rfv, sv) {
  try {
    if (rfv && sv && rfv.respondsToSelector_("firstIconPageIndex") && rfv.respondsToSelector_("minimumPageIndex")) {
      const first = rfv.firstIconPageIndex();
      const min = rfv.minimumPageIndex();
      const bounds = sv.bounds();
      const pageW = bounds ? bounds[2] : 0;
      if (typeof first === "number" && typeof min === "number" && first > min && pageW > 0) {
        return (first - min) * pageW;
      }
    }
  } catch (e) {}
  return 0;
}

function hideViewSafe(v, hide) {
  if (!v) return false;
  try {
    v.setHidden_(hide);
    v.setUserInteractionEnabled_(!hide);
    try { whenGone(v, "setHidden:", 0); } catch (e) {}
    try { whenGone(v, "setUserInteractionEnabled:", 1); } catch (e) {}
    return true;
  } catch (e) {
    return false;
  }
}

function applyHomeScreen(blockHome, hideContainer) {
  const rfv = getRootFolderView();
  if (!rfv) return "no-rfv";

  let sv = null;
  try {
    if (rfv.respondsToSelector_("scrollView")) sv = rfv.scrollView();
  } catch (e) {}

  let info = "";
  if (sv) {
    try {
      if (savedHomeBounces === null) {
        savedHomeBounces = !!sv.bounces();
        try { whenGone(sv, "setBounces:", savedHomeBounces ? 1 : 0); } catch (e) {}
      }
      sv.setBounces_(blockHome ? false : savedHomeBounces);
      info += "b=" + (blockHome ? "0" : "1");
    } catch (e) {}

    try {
      if (sv.respondsToSelector_("setAlwaysBounceHorizontal:")) {
        if (savedHomeAlwaysBounceH === null) {
          savedHomeAlwaysBounceH = !!sv.alwaysBounceHorizontal();
          try { whenGone(sv, "setAlwaysBounceHorizontal:", savedHomeAlwaysBounceH ? 1 : 0); } catch (e) {}
        }
        sv.setAlwaysBounceHorizontal_(blockHome ? false : savedHomeAlwaysBounceH);
      }
    } catch (e) {}

    try {
      const firstX = getFirstHomeOffsetX(rfv, sv);
      if (firstX > 0) {
        if (savedHomeInset === null) {
          savedHomeInset = sv.contentInset() || [0, 0, 0, 0];
        }
        if (blockHome) {
          sv.setContentInset_([savedHomeInset[0], -firstX, savedHomeInset[2], savedHomeInset[3]]);
        } else {
          sv.setContentInset_(savedHomeInset);
        }
        info += ",insetL=" + Math.round(blockHome ? -firstX : savedHomeInset[1]);
      }
    } catch (e) {}
  }

  try {
    if (rfv.respondsToSelector_("setTodayViewPageHidden:")) {
      rfv.setTodayViewPageHidden_(blockHome);
      try { whenGone(rfv, "setTodayViewPageHidden:", 0); } catch (e) {}
    }
  } catch (e) {}

  try {
    if (rfv.respondsToSelector_("leadingCustomView")) {
      const lcv = rfv.leadingCustomView();
      if (lcv) hideViewSafe(lcv, blockHome && hideContainer);
    }
  } catch (e) {}

  return info || "ok";
}

function applyLockScreen(blockLock, hideContainer) {
  const csv = getCoverSheetView();
  if (!csv) return "no-csv";

  let sv = null;
  try {
    if (csv.respondsToSelector_("scrollView")) sv = csv.scrollView();
  } catch (e) {}

  let mainX = 0;
  try {
    if (csv.respondsToSelector_("mainPageView")) {
      const mpv = csv.mainPageView();
      if (mpv) {
        const f = mpv.frame();
        if (f && typeof f[0] === "number" && f[0] > 0) mainX = f[0];
      }
    }
  } catch (e) {}

  let info = "mainX=" + Math.round(mainX);
  if (sv) {
    try {
      if (savedLsBounces === null) {
        savedLsBounces = !!sv.bounces();
        try { whenGone(sv, "setBounces:", savedLsBounces ? 1 : 0); } catch (e) {}
      }
      sv.setBounces_(blockLock ? false : savedLsBounces);
    } catch (e) {}

    try {
      if (sv.respondsToSelector_("setAlwaysBounceHorizontal:")) {
        if (savedLsAlwaysBounceH === null) {
          savedLsAlwaysBounceH = !!sv.alwaysBounceHorizontal();
          try { whenGone(sv, "setAlwaysBounceHorizontal:", savedLsAlwaysBounceH ? 1 : 0); } catch (e) {}
        }
        sv.setAlwaysBounceHorizontal_(blockLock ? false : savedLsAlwaysBounceH);
      }
    } catch (e) {}

    try {
      if (mainX > 0) {
        if (savedLsInset === null) {
          savedLsInset = sv.contentInset() || [0, 0, 0, 0];
        }
        if (blockLock) {
          sv.setContentInset_([savedLsInset[0], -mainX, savedLsInset[2], savedLsInset[3]]);
        } else {
          sv.setContentInset_(savedLsInset);
        }
        info += ",insetL=" + Math.round(blockLock ? -mainX : savedLsInset[1]);
      }
    } catch (e) {}
  }

  if (hideContainer) {
    try {
      if (csv.respondsToSelector_("todayView")) {
        const tv = csv.todayView();
        if (tv) hideViewSafe(tv, blockLock);
      }
    } catch (e) {}
  }

  return info;
}

function apply(on) {
  const blockHome = on && !!pref("blockHomeScreen");
  const blockLock = on && !!pref("blockLockScreen");
  const hideContainer = on && !!pref("hideTodayView");

  const homeInfo = applyHomeScreen(blockHome, hideContainer);
  const lsInfo = applyLockScreen(blockLock, hideContainer);

  if (hideContainer) {
    for (const vName of ["SBTodayView", "SBHomeScreenTodayView"]) {
      if (!cls(vName)) continue;
      for (const v of views(vName)) {
        hideViewSafe(v, blockHome || blockLock);
      }
    }
  }

  if (!loggedOnce) {
    loggedOnce = true;
    log("[NoTodayView] 1.0.6 (zero-hook)", device.model, "iOS", device.system, "home:", homeInfo, "ls:", lsInfo);
  }
}

apply(active);

onPrefs(() => apply(active));
onSwitch(state => {
  active = state;
  apply(active);
});
