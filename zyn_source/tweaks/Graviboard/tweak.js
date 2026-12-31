// Graviboard 2.2.0 — Full-screen 120Hz Home Screen icon gravity, tilt physics, Dock collisions & Zero-G mode
// Built from scratch for iOS 27 (jinsb) using a unified UIView physics stage + UIKit Dynamics.
// Zero floating pills, zero UIResponder _cmd-forwarding hooks.

(function () {
  var TAG = "[Graviboard]";

  // ---- State ----
  var enabled = true;
  var active = false;
  var scrolling = false;
  var activeController = null;
  var activeRoot = null;

  // Unified physics stage & UIKit Dynamics handles
  var stageOverlay = null;
  var animator = null;
  var gravityB = null;
  var collisionB = null;
  var itemB = null;

  // Saved icon records: { view, parent, ox, oy }
  var savedIcons = [];

  // CoreMotion & timers
  var motionMgr = null;
  var loopStop = null;
  var smoothAx = 0;
  var smoothAy = -1;
  var lastShakeMs = 0;
  var tickCount = 0;
  var pendingRestart = false;
  var hooksInstalled = false;

  // ---- Safe helpers ----
  function safe(fn, fallback) {
    try { return fn(); } catch (e) { return fallback; }
  }

  function hasSel(obj, selName) {
    if (!obj) return false;
    return safe(function () { return !!obj.respondsToSelector_(selName); }, false);
  }

  function arrLen(a) {
    if (!a) return 0;
    if (typeof a.length === "number") return a.length;
    return safe(function () { return Number(a.count()) || 0; }, 0);
  }

  function arrAt(a, idx) {
    if (!a) return null;
    if (typeof a.length === "number") return a[idx];
    return safe(function () { return a.objectAtIndex_(idx); }, null);
  }

  function numPref(key, def, lo, hi) {
    var v = safe(function () { return Number(pref(key, def)); }, def);
    if (isNaN(v)) v = def;
    if (v < lo) v = lo;
    if (v > hi) v = hi;
    return v;
  }

  function boolPref(key, def) {
    var v = safe(function () { return pref(key, def); }, def);
    if (v === undefined || v === null) return def;
    return !!v;
  }

  function fireHaptic(style) {
    safe(function () {
      var Gen = cls("UIImpactFeedbackGenerator");
      if (!Gen) return;
      var g = Gen.alloc().initWithStyle_(style);
      if (hasSel(g, "prepare")) g.prepare();
      if (hasSel(g, "impactOccurred")) g.impactOccurred();
    });
  }

  // ---- Home Screen Discovery ----
  function getScreenWidth() {
    return safe(function () { return cls("UIScreen").mainScreen().bounds()[2] || 393; }, 393);
  }

  function isDeviceLocked() {
    return safe(function () {
      var LSM = cls("SBLockScreenManager");
      if (!LSM) return false;
      var mgr = null;
      if (hasSel(LSM, "sharedInstanceForMainDisplayIfExists")) mgr = LSM.sharedInstanceForMainDisplayIfExists();
      else if (hasSel(LSM, "sharedInstanceIfExists")) mgr = LSM.sharedInstanceIfExists();
      else if (hasSel(LSM, "sharedInstance")) mgr = LSM.sharedInstance();
      if (!mgr) return false;
      if (hasSel(mgr, "isUILocked") && mgr.isUILocked()) return true;
      if (hasSel(mgr, "isLockScreenVisible") && mgr.isLockScreenVisible()) return true;
      return false;
    }, false);
  }

  function findVisibleRootFolder() {
    var roots = safe(function () { return views("SBRootFolderView"); }, null);
    if (!roots || !roots.length) return null;
    for (var i = 0; i < roots.length; i++) {
      var r = roots[i];
      if (!r) continue;
      var win = safe(function () { return r.window(); }, null);
      if (!win) continue;
      var hidden = safe(function () { return !!win.isHidden() || !!r.isHidden(); }, true);
      var alpha = safe(function () { return r.alpha(); }, 0);
      if (!hidden && alpha > 0.05) return r;
    }
    return null;
  }

  function isHomeScreenVisible() {
    if (isDeviceLocked()) return false;
    var inApp = safe(function () {
      var app = cls("UIApplication").sharedApplication();
      if (app && hasSel(app, "_accessibilityFrontMostApplication")) {
        return !!app._accessibilityFrontMostApplication();
      }
      return false;
    }, false);
    if (inApp) return false;
    return !!findVisibleRootFolder();
  }

  function isRootEditing(root) {
    if (!root) return false;
    return safe(function () { return hasSel(root, "isEditing") ? !!root.isEditing() : false; }, false);
  }

  function findCurrentIconList(root, controller) {
    if (controller && hasSel(controller, "currentIconListView")) {
      var clv = safe(function () { return controller.currentIconListView(); }, null);
      if (clv && !safe(function () { return !!clv.isHidden(); }, true)) return clv;
    }
    if (root && hasSel(root, "currentIconListView")) {
      var rlv = safe(function () { return root.currentIconListView(); }, null);
      if (rlv && !safe(function () { return !!rlv.isHidden(); }, true)) return rlv;
    }
    if (!root) return null;
    var lists = safe(function () { return root.iconListViews(); }, null);
    if (!lists) return null;
    var count = arrLen(lists);
    if (count === 0) return null;

    var sw = getScreenWidth();
    var targetCX = sw * 0.5;
    var best = null;
    var bestDist = 1e9;
    for (var i = 0; i < count; i++) {
      var lv = arrAt(lists, i);
      if (!lv) continue;
      if (safe(function () { return !!lv.isHidden(); }, true)) continue;
      var b = safe(function () { return lv.bounds(); }, null);
      if (!b || b[2] < 100 || b[3] < 100) continue;
      var rInRoot = safe(function () { return lv.convertRect_toView_(b, root); }, null);
      if (!rInRoot || rInRoot.length < 4) continue;
      var cx = rInRoot[0] + rInRoot[2] * 0.5;
      var dist = Math.abs(cx - targetCX);
      if (dist < bestDist) {
        bestDist = dist;
        best = lv;
      }
    }
    return best;
  }

  function findDockIconList(root) {
    if (!root) return null;
    return safe(function () {
      if (hasSel(root, "dockListView")) {
        var dl = root.dockListView();
        if (dl) return dl;
      }
      if (hasSel(root, "dockView")) {
        var dv = root.dockView();
        if (dv && hasSel(dv, "dockListView")) return dv.dockListView();
      }
      return null;
    }, null);
  }

  function collectIcons(container, out) {
    if (!container) return;
    var SBIconView = cls("SBIconView");
    var subs = safe(function () { return container.subviews(); }, null);
    if (!subs) return;
    var n = arrLen(subs);
    for (var i = 0; i < n; i++) {
      var v = arrAt(subs, i);
      if (!v) continue;
      var isIcon = false;
      if (SBIconView) {
        isIcon = safe(function () { return !!v.isKindOfClass_(SBIconView); }, false);
      }
      if (!isIcon) {
        var desc = safe(function () { return String(v.description()); }, "");
        if (desc.indexOf("SBIconView") >= 0) isIcon = true;
      }
      if (!isIcon) continue;
      var hid = safe(function () { return !!v.isHidden(); }, true);
      var alp = safe(function () { return v.alpha(); }, 0);
      var b = safe(function () { return v.bounds(); }, null);
      if (!hid && alp > 0.05 && b && b[2] >= 24 && b[3] >= 24) {
        out.push(v);
      }
    }
  }

  // ---- CoreMotion Accelerometer (Tilt + Shake) ----
  function startMotion() {
    if (motionMgr) return;
    safe(function () {
      var CM = cls("CMMotionManager");
      if (!CM) return;
      var m = CM.alloc().init();
      if (!m) return;
      if (hasSel(m, "isAccelerometerAvailable") && !m.isAccelerometerAvailable()) return;
      m.setAccelerometerUpdateInterval_(0.04);
      m.startAccelerometerUpdates();
      motionMgr = m;
      log(TAG + " CoreMotion started");
    });
  }

  function stopMotion() {
    if (!motionMgr) return;
    safe(function () { motionMgr.stopAccelerometerUpdates(); });
    motionMgr = null;
  }

  function readAccel() {
    if (!motionMgr) return null;
    return safe(function () {
      var d = motionMgr.accelerometerData();
      if (!d) return null;
      var a = d.acceleration();
      if (!a || a.length < 3) return null;
      return a;
    }, null);
  }

  function updateGravityFromTilt(acc) {
    if (!gravityB) return;
    if (boolPref("zeroG", false)) {
      safe(function () { gravityB.setMagnitude_(0.0); });
      return;
    }
    var mag = numPref("magnitude", 1.0, 0.1, 3.0);
    if (!boolPref("useTilt", true) || !acc) {
      safe(function () {
        gravityB.setAngle_(Math.PI * 0.5);
        gravityB.setMagnitude_(mag);
      });
      return;
    }

    smoothAx = smoothAx * 0.48 + acc[0] * 0.52;
    smoothAy = smoothAy * 0.48 + acc[1] * 0.52;

    var gx = smoothAx;
    var gy = -smoothAy;
    var len = Math.sqrt(gx * gx + gy * gy);
    var angle = (len < 0.12) ? (Math.PI * 0.5) : Math.atan2(gy, gx);
    var effMag = (len < 0.12) ? (mag * 0.45) : (mag * Math.min(1.4, Math.max(0.4, len * 1.2)));

    safe(function () {
      gravityB.setAngle_(angle);
      gravityB.setMagnitude_(effMag);
    });
  }

  function detectShake(acc) {
    if (!boolPref("shakeBounce", true) || !acc) return false;
    var now = Date.now();
    if (now - lastShakeMs < 1100) return false;
    var m = Math.sqrt(acc[0] * acc[0] + acc[1] * acc[1] + acc[2] * acc[2]);
    if (m > 2.25) {
      lastShakeMs = now;
      return true;
    }
    return false;
  }

  // ---- Unified Full-Screen UIKit Dynamics Stage ----
  function applyItemPrefs() {
    if (!itemB) return;
    var el = numPref("bounce", 0.35, 0.0, 1.0);
    var fr = numPref("friction", 0.12, 0.0, 1.0);
    var res = numPref("resistance", 0.02, 0.0, 1.0);
    var ares = numPref("angularResistance", 0.02, 0.0, 1.0);
    var rot = boolPref("allowsRotation", true);
    safe(function () {
      itemB.setElasticity_(el);
      itemB.setFriction_(fr);
      itemB.setResistance_(res);
      if (hasSel(itemB, "setAngularResistance:")) itemB.setAngularResistance_(ares);
      itemB.setAllowsRotation_(rot);
    });
  }

  function startGravity(controller) {
    if (!enabled || active || scrolling) return;
    if (!isHomeScreenVisible()) return;

    var root = findVisibleRootFolder();
    if (!root || isRootEditing(root)) return;

    if (controller) activeController = controller;
    var list = findCurrentIconList(root, activeController);
    if (!list) return;

    var items = [];
    collectIcons(list, items);
    var pageCount = items.length;
    if (boolPref("includeDock", false)) {
      var dock = findDockIconList(root);
      if (dock) collectIcons(dock, items);
    }
    if (!items.length) return;

    var AnimCls = cls("UIDynamicAnimator");
    var GravCls = cls("UIGravityBehavior");
    var CollCls = cls("UICollisionBehavior");
    var ItemCls = cls("UIDynamicItemBehavior");
    var UIView = cls("UIView");
    if (!AnimCls || !GravCls || !CollCls || !UIView) return;

    // Create full-screen physics stage inside SBRootFolderView (above list & dock, non-blocking)
    var rb = safe(function () { return root.bounds(); }, [0, 0, 393, 852]);
    var overlay = safe(function () { return UIView.alloc().initWithFrame_(rb); }, null);
    if (!overlay) return;
    safe(function () {
      overlay.setBackgroundColor_(cls("UIColor").clearColor());
      overlay.setUserInteractionEnabled_(false);
      overlay.setClipsToBounds_(false);
      root.addSubview_(overlay);
    });
    whenGone(overlay, "removeFromSuperview", 0);

    // Move icons onto the full-screen physics stage at their exact screen coordinates
    savedIcons = [];
    var stageItems = [];
    for (var i = 0; i < items.length; i++) {
      var v = items[i];
      var parent = safe(function () { return v.superview(); }, null);
      if (!parent) continue;
      safe(function () {
        var l = v.layer();
        l.removeAnimationForKey_("gbSnapX");
        l.removeAnimationForKey_("gbSnapY");
        l.removeAnimationForKey_("gbSnapR");
        v.setTransform_([1, 0, 0, 1, 0, 0]);
      });
      var origC = safe(function () { return v.center(); }, null);
      if (!origC || origC.length < 2) continue;
      var stageC = safe(function () { return parent.convertPoint_toView_(origC, overlay); }, origC);

      savedIcons.push({ view: v, parent: parent, ox: origC[0], oy: origC[1] });
      safe(function () {
        overlay.addSubview_(v);
        v.setCenter_(stageC);
      });
      stageItems.push(v);
    }

    if (!stageItems.length) {
      safe(function () { overlay.removeFromSuperview(); });
      return;
    }

    var anim = safe(function () { return AnimCls.alloc().initWithReferenceView_(overlay); }, null);
    var coll = safe(function () { return CollCls.alloc().initWithItems_(stageItems); }, null);
    var grav = safe(function () { return GravCls.alloc().initWithItems_(stageItems); }, null);
    var ib = ItemCls ? safe(function () { return ItemCls.alloc().initWithItems_(stageItems); }, null) : null;

    if (!anim || !coll || !grav) {
      stageOverlay = overlay;
      stopGravity(false);
      return;
    }

    safe(function () {
      coll.setTranslatesReferenceBoundsIntoBoundary_(true);
      coll.setCollisionMode_(3); // UICollisionBehaviorModeEverything
    });

    stageOverlay = overlay;
    animator = anim;
    gravityB = grav;
    collisionB = coll;
    itemB = ib;
    activeRoot = root;

    applyItemPrefs();
    updateGravityFromTilt(readAccel());

    safe(function () { anim.addBehavior_(coll); });
    if (ib) safe(function () { anim.addBehavior_(ib); });
    safe(function () { anim.addBehavior_(grav); });

    // Gentle initial scatter (or float impulse in Zero-G)
    if (ib && hasSel(ib, "addLinearVelocity:forItem:")) {
      var isZero = boolPref("zeroG", false);
      var rotOk = boolPref("allowsRotation", true);
      var boost = isZero ? 220 : 85;
      for (var k = 0; k < stageItems.length; k++) {
        var iv = stageItems[k];
        var vx = (Math.random() - 0.5) * boost;
        var vy = isZero ? ((Math.random() - 0.5) * boost) : -(Math.random() * 35 + 8);
        safe(function () {
          ib.addLinearVelocity_forItem_([vx, vy], iv);
          if (rotOk && hasSel(ib, "addAngularVelocity:forItem:")) {
            ib.addAngularVelocity_forItem_((Math.random() - 0.5) * (isZero ? 3.5 : 1.6), iv);
          }
        });
      }
    }

    active = true;
    log(TAG + " active (" + pageCount + " page, " + (stageItems.length - pageCount) + " dock, stage=" + Math.round(rb[2]) + "x" + Math.round(rb[3]) + ")");
  }

  function bounceIcons() {
    if (!active || !itemB || !savedIcons.length) return;
    fireHaptic(1);
    var rotOk = boolPref("allowsRotation", true);
    for (var i = 0; i < savedIcons.length; i++) {
      var iv = savedIcons[i].view;
      var vx = (Math.random() - 0.5) * 580;
      var vy = -(Math.random() * 540 + 400);
      var om = (Math.random() - 0.5) * 8.5;
      safe(function () {
        if (hasSel(itemB, "addLinearVelocity:forItem:")) {
          itemB.addLinearVelocity_forItem_([vx, vy], iv);
        }
        if (rotOk && hasSel(itemB, "addAngularVelocity:forItem:")) {
          itemB.addAngularVelocity_forItem_(om, iv);
        }
      });
    }
  }

  function stopGravity(animated) {
    var wasActive = active;
    active = false;

    if (animator) safe(function () { animator.removeAllBehaviors(); });
    animator = null;
    gravityB = null;
    collisionB = null;
    itemB = null;

    var SA = animated ? cls("CASpringAnimation") : null;
    var NSNum = animated ? cls("NSNumber") : null;

    for (var i = 0; i < savedIcons.length; i++) {
      var rec = savedIcons[i];
      var v = rec.view;
      var parent = rec.parent;
      if (!v || !parent) continue;
      safe(function () {
        var curStageC = v.center();
        var curT = v.transform();
        var curParentC = (stageOverlay && curStageC && curStageC.length >= 2)
          ? safe(function () { return stageOverlay.convertPoint_toView_(curStageC, parent); }, [rec.ox, rec.oy])
          : [rec.ox, rec.oy];
        var dx = curParentC[0] - rec.ox;
        var dy = curParentC[1] - rec.oy;
        var ang = (curT && curT.length >= 2) ? Math.atan2(curT[1], curT[0]) : 0;

        parent.addSubview_(v);
        v.setTransform_([1, 0, 0, 1, 0, 0]);
        v.setCenter_([rec.ox, rec.oy]);

        if (animated && SA && NSNum && (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5 || Math.abs(ang) > 0.01)) {
          var l = v.layer();

          var ax = SA.animationWithKeyPath_("transform.translation.x");
          ax.setFromValue_(NSNum.numberWithDouble_(dx));
          ax.setToValue_(NSNum.numberWithDouble_(0.0));
          if (hasSel(ax, "setStiffness:")) ax.setStiffness_(300.0);
          if (hasSel(ax, "setDamping:")) ax.setDamping_(23.0);
          if (hasSel(ax, "setMass:")) ax.setMass_(1.0);
          ax.setDuration_(0.45);
          l.addAnimation_forKey_(ax, "gbSnapX");

          var ay = SA.animationWithKeyPath_("transform.translation.y");
          ay.setFromValue_(NSNum.numberWithDouble_(dy));
          ay.setToValue_(NSNum.numberWithDouble_(0.0));
          if (hasSel(ay, "setStiffness:")) ay.setStiffness_(300.0);
          if (hasSel(ay, "setDamping:")) ay.setDamping_(23.0);
          if (hasSel(ay, "setMass:")) ay.setMass_(1.0);
          ay.setDuration_(0.45);
          l.addAnimation_forKey_(ay, "gbSnapY");

          var ar = SA.animationWithKeyPath_("transform.rotation.z");
          ar.setFromValue_(NSNum.numberWithDouble_(ang));
          ar.setToValue_(NSNum.numberWithDouble_(0.0));
          if (hasSel(ar, "setStiffness:")) ar.setStiffness_(300.0);
          if (hasSel(ar, "setDamping:")) ar.setDamping_(23.0);
          if (hasSel(ar, "setMass:")) ar.setMass_(1.0);
          ar.setDuration_(0.45);
          l.addAnimation_forKey_(ar, "gbSnapR");
        }
      });
    }

    if (stageOverlay) {
      safe(function () { stageOverlay.removeFromSuperview(); });
      stageOverlay = null;
    }

    savedIcons = [];
    activeRoot = null;
    if (wasActive) log(TAG + " stopped (animated=" + !!animated + ")");
  }

  // ---- Safe SpringBoard Lifecycle Hooks ----
  function installHooks() {
    if (hooksInstalled) return;
    hooksInstalled = true;

    if (cls("SBRootFolderController")) {
      safe(function () {
        hook("SBRootFolderController", "viewDidAppear:", function (self, orig, animated) {
          orig(animated);
          after(0.05, function () {
            scrolling = false;
            if (enabled && !active) startGravity(self);
          });
        });
      });

      safe(function () {
        hook("SBRootFolderController", "viewWillDisappear:", function (self, orig, animated) {
          orig(animated);
          after(0.01, function () {
            if (active) stopGravity(false);
          });
        });
      });

      safe(function () {
        hook("SBRootFolderController", "folderViewDidScroll:", function (self, orig, folderView) {
          orig(folderView);
          if (active && !scrolling) {
            scrolling = true;
            after(0.01, function () { stopGravity(true); });
          }
        });
      });

      safe(function () {
        hook("SBRootFolderController", "folderViewDidEndScrolling:", function (self, orig, folderView) {
          orig(folderView);
          after(0.08, function () {
            scrolling = false;
            if (enabled && !active && isHomeScreenVisible()) {
              startGravity(self);
            }
          });
        });
      });
    }
  }

  // ---- 15Hz Tilt + Shake + Guard Loop ----
  function startLoop() {
    if (loopStop) return;
    loopStop = every(0.066, function () {
      if (!enabled) return;
      tickCount++;

      var acc = readAccel();

      if (active) {
        if (acc && detectShake(acc)) {
          bounceIcons();
        }
        updateGravityFromTilt(acc);

        if (tickCount % 4 === 0) {
          if (!isHomeScreenVisible() || isRootEditing(activeRoot)) {
            stopGravity(false);
            return;
          }
        }
      } else {
        if (tickCount % 8 === 0 && !scrolling && isHomeScreenVisible()) {
          startGravity(activeController);
        }
      }
    });
  }

  function stopLoop() {
    if (loopStop) {
      safe(function () { loopStop(); });
      loopStop = null;
    }
  }

  function scheduleRestart() {
    if (pendingRestart) return;
    pendingRestart = true;
    after(0.12, function () {
      pendingRestart = false;
      if (enabled && isHomeScreenVisible()) startGravity(activeController);
    });
  }

  // ---- Lifecycle ----
  installHooks();
  startMotion();
  startLoop();

  after(0.35, function () {
    if (enabled && isHomeScreenVisible()) startGravity(null);
  });

  onPrefChange(function () {
    if (active) {
      applyItemPrefs();
      updateGravityFromTilt(readAccel());
      // Restart cleanly if Include Dock changed
      stopGravity(false);
      scheduleRestart();
    } else if (isHomeScreenVisible()) {
      startGravity(activeController);
    }
  });

  onStop(function () {
    enabled = false;
    stopLoop();
    stopGravity(true);
    stopMotion();
    log(TAG + " unloaded");
  });

  log(TAG + " loaded v2.2.0 (full-screen 120Hz physics stage)");
})();
