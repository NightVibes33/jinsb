// NoTodayView 1.0.0 - Blocks swiping into the Today View widget page
// on Home Screen and Lock Screen for iOS 27.0.1 (jinsb).

let active = true;
let loggedOnce = false;
const hookedList = [];
const savedOverscroll = new Map();

function safeHook(className, selector, handler) {
  const c = cls(className);
  if (!c) return false;
  try {
    if (!c.instancesRespondToSelector_(selector)) return false;
  } catch (e) {
    return false;
  }
  try {
    hook(className, selector, handler);
    hookedList.push(className + "." + selector);
    return true;
  } catch (e) {
    return false;
  }
}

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

function setOverscrollMask(obj, key, block) {
  if (!obj) return false;
  try {
    if (!obj.respondsToSelector_("setIgnoresOverscrollOnFirstPageOrientations:")) return false;
    if (!savedOverscroll.has(key)) {
      let cur = 30; // UIInterfaceOrientationMaskAll
      try {
        if (obj.respondsToSelector_("ignoresOverscrollOnFirstPageOrientations")) {
          const val = obj.ignoresOverscrollOnFirstPageOrientations();
          if (typeof val === "number" && val > 0) cur = val;
        }
      } catch (e) {}
      savedOverscroll.set(key, cur);
      try { whenGone(obj, "setIgnoresOverscrollOnFirstPageOrientations:", cur); } catch (e) {}
    }
    const target = block ? 0 : savedOverscroll.get(key);
    obj.setIgnoresOverscrollOnFirstPageOrientations_(target);
    return true;
  } catch (e) {
    return false;
  }
}

function toggleTodayViewHidden(obj, hide) {
  if (!obj) return false;
  let touched = false;
  try {
    if (obj.respondsToSelector_("setTodayViewPageHidden:")) {
      obj.setTodayViewPageHidden_(hide);
      try { whenGone(obj, "setTodayViewPageHidden:", 0); } catch (e) {}
      touched = true;
    }
  } catch (e) {}
  return touched;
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

function toggleOverlayGestures(rfc, disable) {
  if (!rfc) return 0;
  let count = 0;
  const controllerSelectors = [
    "todayViewOverlayController",
    "leadingCustomViewController",
    "todayViewController"
  ];
  for (const sel of controllerSelectors) {
    try {
      if (!rfc.respondsToSelector_(sel)) continue;
      const ctrl = rfc.call(sel);
      if (!ctrl) continue;

      if (!!pref("hideTodayView")) {
        try {
          if (ctrl.respondsToSelector_("viewIfLoaded")) {
            const v = ctrl.viewIfLoaded();
            if (v && hideViewSafe(v, disable)) count++;
          } else if (ctrl.respondsToSelector_("view")) {
            const v = ctrl.view();
            if (v && hideViewSafe(v, disable)) count++;
          }
        } catch (e) {}
      }

      const grSelectors = [
        "presentationGestureRecognizer",
        "panGestureRecognizer",
        "dismissalGestureRecognizer"
      ];
      for (const grSel of grSelectors) {
        try {
          if (!ctrl.respondsToSelector_(grSel)) continue;
          const gr = ctrl.call(grSel);
          if (gr && gr.respondsToSelector_("setEnabled:")) {
            gr.setEnabled_(!disable);
            try { whenGone(gr, "setEnabled:", 1); } catch (e) {}
            count++;
          }
        } catch (e) {}
      }
    } catch (e) {}
  }
  return count;
}

function apply(on) {
  const blockHome = on && !!pref("blockHomeScreen");
  const hideContainer = on && !!pref("hideTodayView");

  let rfcHit = 0;
  let rfvHit = 0;
  let hiddenViews = 0;
  let overlayHits = 0;

  const rfc = getRootFolderController();
  if (rfc) {
    if (setOverscrollMask(rfc, "rfc", blockHome)) rfcHit++;
    if (toggleTodayViewHidden(rfc, blockHome)) rfcHit++;
    overlayHits += toggleOverlayGestures(rfc, blockHome);
    try {
      if (rfc.respondsToSelector_("rootFolderView")) {
        const rfv = rfc.rootFolderView();
        if (rfv) {
          if (setOverscrollMask(rfv, "rfc_rfv", blockHome)) rfvHit++;
          if (toggleTodayViewHidden(rfv, blockHome)) rfvHit++;
          if (rfv.respondsToSelector_("leadingCustomView")) {
            const lcv = rfv.leadingCustomView();
            if (lcv && hideViewSafe(lcv, blockHome && hideContainer)) hiddenViews++;
          }
        }
      }
    } catch (e) {}
  }

  let idx = 0;
  for (const rfv of views("SBRootFolderView")) {
    idx++;
    if (setOverscrollMask(rfv, "rfv_" + idx, blockHome)) rfvHit++;
    if (toggleTodayViewHidden(rfv, blockHome)) rfvHit++;
    try {
      if (rfv.respondsToSelector_("leadingCustomView")) {
        const lcv = rfv.leadingCustomView();
        if (lcv && hideViewSafe(lcv, blockHome && hideContainer)) hiddenViews++;
      }
    } catch (e) {}
  }

  if (hideContainer) {
    for (const vName of ["SBTodayView", "SBHomeScreenTodayView", "SBHWidgetSheetView"]) {
      if (!cls(vName)) continue;
      for (const v of views(vName)) {
        if (hideViewSafe(v, blockHome)) hiddenViews++;
      }
    }
  }

  if (!loggedOnce) {
    loggedOnce = true;
    log(
      "[NoTodayView] 1.0.0",
      device.model,
      "iOS",
      device.system,
      "hooks:",
      hookedList.length,
      "[" + hookedList.slice(0, 8).join(", ") + "]",
      "rfc:",
      rfcHit,
      "rfv:",
      rfvHit,
      "overlay:",
      overlayHits,
      "hidden:",
      hiddenViews
    );
  }
}

function installHooks() {
  // Home Screen overscroll / leading custom view hooks
  for (const cName of ["SBRootFolderControllerConfiguration", "SBRootFolderController", "SBRootFolderView"]) {
    safeHook(cName, "ignoresOverscrollOnFirstPageOrientations", (self, orig) => {
      if (active && !!pref("blockHomeScreen")) return 0;
      return orig();
    });
  }

  for (const cName of ["SBRootFolderController", "SBRootFolderView", "SBIconController", "SBHIconManager"]) {
    safeHook(cName, "isTodayViewPageHidden", (self, orig) => {
      if (active && !!pref("blockHomeScreen")) return true;
      return orig();
    });
    safeHook(cName, "isTodayViewAllowed", (self, orig) => {
      if (active && !!pref("blockHomeScreen")) return false;
      return orig();
    });
    safeHook(cName, "allowsTodayView", (self, orig) => {
      if (active && !!pref("blockHomeScreen")) return false;
      return orig();
    });
    safeHook(cName, "isTodayViewSupported", (self, orig) => {
      if (active && !!pref("blockHomeScreen")) return false;
      return orig();
    });
    safeHook(cName, "canShowLeadingCustomView", (self, orig) => {
      if (active && !!pref("blockHomeScreen")) return false;
      return orig();
    });
    safeHook(cName, "shouldShowLeadingCustomView", (self, orig) => {
      if (active && !!pref("blockHomeScreen")) return false;
      return orig();
    });
    safeHook(cName, "setLeadingCustomViewVisible:animated:", (self, orig, visible, animated) => {
      if (active && !!pref("blockHomeScreen") && visible) return;
      orig(visible, animated);
    });
    safeHook(cName, "setTodayViewVisible:animated:", (self, orig, visible, animated) => {
      if (active && !!pref("blockHomeScreen") && visible) return;
      orig(visible, animated);
    });
    safeHook(cName, "presentTodayViewOverlayAnimated:", (self, orig, animated) => {
      if (active && !!pref("blockHomeScreen")) return;
      orig(animated);
    });
  }

  // System-wide Today View policy gate (Home Screen + Lock Screen)
  safeHook("SBMainDisplayPolicyAggregator", "allowsCapabilityTodayView", (self, orig) => {
    if (active && (!!pref("blockHomeScreen") || !!pref("blockLockScreen"))) return false;
    return orig();
  });
  safeHook("SBMainDisplayPolicyAggregator", "allowsCapabilityTodayViewWithExplanation:", (self, orig, exp) => {
    if (active && (!!pref("blockHomeScreen") || !!pref("blockLockScreen"))) return false;
    return orig(exp);
  });

  // Lock Screen Today View hooks
  for (const cName of ["CSCoverSheetViewController", "CSCoverSheetViewControllerBase", "CSMainPageView"]) {
    safeHook(cName, "isTodayViewAllowed", (self, orig) => {
      if (active && !!pref("blockLockScreen")) return false;
      return orig();
    });
    safeHook(cName, "canShowTodayView", (self, orig) => {
      if (active && !!pref("blockLockScreen")) return false;
      return orig();
    });
    safeHook(cName, "_canShowTodayView", (self, orig) => {
      if (active && !!pref("blockLockScreen")) return false;
      return orig();
    });
    safeHook(cName, "presentTodayViewAnimated:", (self, orig, animated) => {
      if (active && !!pref("blockLockScreen")) return;
      orig(animated);
    });
  }

  // Hide Today View controller view if anything still tries to appear
  for (const cName of ["SBTodayViewController", "SBHomeScreenTodayViewController"]) {
    safeHook(cName, "viewWillAppear:", (self, orig, animated) => {
      orig(animated);
      if (active && !!pref("hideTodayView")) {
        try {
          const v = self.view();
          if (v) hideViewSafe(v, true);
        } catch (e) {}
      }
    });
  }
}

installHooks();
apply(active);

onPrefs(() => apply(active));
onSwitch(state => {
  active = state;
  apply(active);
});

every(5, () => {
  if (active) apply(true);
});
