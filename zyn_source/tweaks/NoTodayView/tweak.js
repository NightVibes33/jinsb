// NoTodayView 1.0.2 - Hard-stops swiping past Page 1 into Today View
// Fixes JS proxy identity comparison (uses Obj-C isEqual:) so Page 1 left pan is blocked at touch-down.

let active = true;
let loggedOnce = false;
let loggedBlockOnce = false;
const hookedList = [];
const savedOverscroll = new Map();
let cachedRootFolderView = null;
let cachedRootScrollView = null;

function objEqual(a, b) {
  if (!a || !b) return false;
  try {
    return !!a.isEqual_(b);
  } catch (e) {
    return false;
  }
}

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

function getIconController() {
  try {
    const ic = cls("SBIconController");
    return ic ? ic.sharedInstance() : null;
  } catch (e) {
    return null;
  }
}

function getRootFolderController() {
  const shared = getIconController();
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

function refreshCachedRoot() {
  const rfv = getRootFolderView();
  if (rfv) {
    cachedRootFolderView = rfv;
    try {
      if (rfv.respondsToSelector_("scrollView")) {
        cachedRootScrollView = rfv.scrollView();
      }
    } catch (e) {}
  }
}

function isRootScrollView(sv) {
  if (!sv) return false;
  if (cachedRootScrollView && objEqual(sv, cachedRootScrollView)) return true;
  try {
    const rfvCls = cls("SBRootFolderView");
    let p = sv.superview();
    for (let i = 0; i < 4 && p; i++) {
      if (rfvCls && p.isKindOfClass_(rfvCls)) {
        cachedRootFolderView = p;
        cachedRootScrollView = sv;
        return true;
      }
      p = p.superview();
    }
  } catch (e) {}
  return false;
}

function isOnFirstHomePage(scrollView) {
  const rfv = cachedRootFolderView || getRootFolderView();
  if (rfv) {
    try {
      if (rfv.respondsToSelector_("currentPageIndex") && rfv.respondsToSelector_("firstIconPageIndex")) {
        const cur = rfv.currentPageIndex();
        const first = rfv.firstIconPageIndex();
        if (typeof cur === "number" && typeof first === "number") {
          return cur <= first;
        }
      }
    } catch (e) {}
  }
  try {
    const off = scrollView.contentOffset();
    if (off && typeof off[0] === "number") {
      return off[0] <= 4;
    }
  } catch (e) {}
  return false;
}

function setOverscrollMask(obj, key, block) {
  if (!obj) return false;
  try {
    if (!obj.respondsToSelector_("setIgnoresOverscrollOnFirstPageOrientations:")) return false;
    if (!savedOverscroll.has(key)) {
      let cur = 30;
      try {
        if (obj.respondsToSelector_("ignoresOverscrollOnFirstPageOrientations")) {
          const val = obj.ignoresOverscrollOnFirstPageOrientations();
          if (typeof val === "number") cur = val;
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

function disableOverlayController(ctrl, disable) {
  if (!ctrl) return 0;
  let hits = 0;
  try {
    if (disable && ctrl.respondsToSelector_("setPresentationProgress:")) {
      ctrl.setPresentationProgress_(0.0);
      hits++;
    }
  } catch (e) {}

  if (!!pref("hideTodayView")) {
    for (const vSel of ["viewIfLoaded", "view", "backgroundView", "overlayView"]) {
      try {
        if (!ctrl.respondsToSelector_(vSel)) continue;
        const v = ctrl.call(vSel);
        if (v && hideViewSafe(v, disable)) hits++;
      } catch (e) {}
    }
  }

  for (const grSel of [
    "presentationGestureRecognizer",
    "panGestureRecognizer",
    "dismissalGestureRecognizer",
    "dismissTapGestureRecognizer"
  ]) {
    try {
      if (!ctrl.respondsToSelector_(grSel)) continue;
      const gr = ctrl.call(grSel);
      if (gr && gr.respondsToSelector_("setEnabled:")) {
        gr.setEnabled_(!disable);
        try { whenGone(gr, "setEnabled:", 1); } catch (e) {}
        hits++;
      }
    } catch (e) {}
  }
  return hits;
}

function apply(on) {
  const blockHome = on && !!pref("blockHomeScreen");
  const hideContainer = on && !!pref("hideTodayView");

  refreshCachedRoot();

  let overlayHits = 0;
  let hiddenViews = 0;

  const ic = getIconController();
  const rfc = getRootFolderController();
  const rfv = cachedRootFolderView;

  const owners = [ic, rfc];
  try {
    if (ic && ic.respondsToSelector_("iconManager")) owners.push(ic.iconManager());
  } catch (e) {}

  const ctrlSels = [
    "homeScreenOverlayController",
    "todayViewOverlayController",
    "leadingCustomViewController",
    "todayViewController"
  ];
  for (const owner of owners) {
    if (!owner) continue;
    for (const sel of ctrlSels) {
      try {
        if (!owner.respondsToSelector_(sel)) continue;
        const ctrl = owner.call(sel);
        if (ctrl) overlayHits += disableOverlayController(ctrl, blockHome);
      } catch (e) {}
    }
  }

  if (rfc) {
    setOverscrollMask(rfc, "rfc", blockHome);
    try {
      if (rfc.respondsToSelector_("setTodayViewPageHidden:")) {
        rfc.setTodayViewPageHidden_(blockHome);
        try { whenGone(rfc, "setTodayViewPageHidden:", 0); } catch (e) {}
      }
    } catch (e) {}
  }

  if (rfv) {
    setOverscrollMask(rfv, "rfv", blockHome);
    try {
      if (rfv.respondsToSelector_("setTodayViewPageHidden:")) {
        rfv.setTodayViewPageHidden_(blockHome);
        try { whenGone(rfv, "setTodayViewPageHidden:", 0); } catch (e) {}
      }
    } catch (e) {}
    try {
      if (rfv.respondsToSelector_("leadingCustomView")) {
        const lcv = rfv.leadingCustomView();
        if (lcv && hideViewSafe(lcv, blockHome && hideContainer)) hiddenViews++;
      }
    } catch (e) {}
    if (blockHome) {
      try {
        if (rfv.respondsToSelector_("currentPageIndex") && rfv.respondsToSelector_("firstIconPageIndex")) {
          const cur = rfv.currentPageIndex();
          const first = rfv.firstIconPageIndex();
          if (typeof cur === "number" && typeof first === "number" && cur < first) {
            if (rfv.respondsToSelector_("setCurrentPageIndex:animated:")) {
              rfv.setCurrentPageIndex_animated_(first, false);
            }
          }
        }
      } catch (e) {}
    }
  }

  if (hideContainer) {
    for (const vName of ["SBTodayView", "SBHomeScreenTodayView", "SBHomeScreenOverlayView"]) {
      if (!cls(vName)) continue;
      for (const v of views(vName)) {
        if (hideViewSafe(v, blockHome)) hiddenViews++;
      }
    }
  }

  if (!loggedOnce) {
    loggedOnce = true;
    let pageInfo = "n/a";
    if (rfv) {
      try {
        const cur = rfv.respondsToSelector_("currentPageIndex") ? rfv.currentPageIndex() : "?";
        const first = rfv.respondsToSelector_("firstIconPageIndex") ? rfv.firstIconPageIndex() : "?";
        const min = rfv.respondsToSelector_("minimumPageIndex") ? rfv.minimumPageIndex() : "?";
        pageInfo = "cur=" + cur + ",first=" + first + ",min=" + min;
      } catch (e) {}
    }
    log(
      "[NoTodayView] 1.0.2",
      device.model,
      "iOS",
      device.system,
      "hooks:",
      hookedList.length,
      "pages:",
      pageInfo,
      "overlay:",
      overlayHits,
      "hidden:",
      hiddenViews
    );
  }
}

function installHooks() {
  // 1. HARD STOP on Page 1 left-to-right pan (uses objEqual / UIPanGestureRecognizer check!)
  safeHook("SBIconScrollView", "gestureRecognizerShouldBegin:", (self, orig, gr) => {
    if (active && !!pref("blockHomeScreen") && isRootScrollView(self)) {
      try {
        const pan = self.panGestureRecognizer();
        const panCls = cls("UIPanGestureRecognizer");
        const isPan = (pan && objEqual(gr, pan)) || (panCls && gr && gr.isKindOfClass_(panCls));
        if (isPan && isOnFirstHomePage(self)) {
          const vel = gr.velocityInView_(self);
          const trans = gr.translationInView_(self);
          const vx = vel ? vel[0] : 0;
          const vy = vel ? vel[1] : 0;
          const tx = trans ? trans[0] : 0;
          const ty = trans ? trans[1] : 0;
          const movingRight = (vx > 1) || (tx > 0.5);
          const isHorizontal = (Math.abs(vx) >= Math.abs(vy) * 0.75) || (Math.abs(tx) >= Math.abs(ty) * 0.75);
          if (movingRight && isHorizontal) {
            if (!loggedBlockOnce) {
              loggedBlockOnce = true;
              log("[NoTodayView] hard-stopped Page 1 left swipe! vx:", Math.round(vx), "tx:", Math.round(tx));
            }
            return false;
          }
        }
      } catch (e) {}
    }
    return orig(gr);
  });

  // 2. Kill SBHomeScreenOverlayController Liquid Glass presentation completely
  for (const cName of ["SBHomeScreenOverlayController", "SBHRootSidebarController"]) {
    safeHook(cName, "gestureRecognizerShouldBegin:", (self, orig, gr) => {
      if (active && !!pref("blockHomeScreen")) return false;
      return orig(gr);
    });
    safeHook(cName, "setPresentationProgress:", (self, orig, progress) => {
      if (active && !!pref("blockHomeScreen") && progress > 0) {
        orig(0.0);
        return;
      }
      orig(progress);
    });
    safeHook(cName, "setPresentationProgress:fromLeading:", (self, orig, progress, fromLeading) => {
      if (active && !!pref("blockHomeScreen") && fromLeading && progress > 0) {
        orig(0.0, fromLeading);
        return;
      }
      orig(progress, fromLeading);
    });
    safeHook(cName, "presentAnimated:", (self, orig, animated) => {
      if (active && !!pref("blockHomeScreen")) return;
      orig(animated);
    });
  }

  // 3. Home Screen overscroll & leading custom view hooks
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
    safeHook(cName, "setLeadingCustomViewVisibilityProgress:", (self, orig, p) => {
      if (active && !!pref("blockHomeScreen") && p > 0) {
        orig(0.0);
        return;
      }
      orig(p);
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

  // 4. System-wide Today View policy gate + Lock Screen hooks
  safeHook("SBMainDisplayPolicyAggregator", "allowsCapabilityTodayView", (self, orig) => {
    if (active && (!!pref("blockHomeScreen") || !!pref("blockLockScreen"))) return false;
    return orig();
  });
  safeHook("SBMainDisplayPolicyAggregator", "allowsCapabilityTodayViewWithExplanation:", (self, orig, exp) => {
    if (active && (!!pref("blockHomeScreen") || !!pref("blockLockScreen"))) return false;
    return orig(exp);
  });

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
