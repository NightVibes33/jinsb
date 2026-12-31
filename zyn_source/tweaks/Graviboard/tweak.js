// Graviboard 2.1.0 — Pure 120Hz Home Screen icon gravity, tilt physics, Dock gravity & Zero-G mode
// Built from scratch for iOS 27 (jinsb) on native UIKit Dynamics (UIDynamicAnimator).
// Zero floating pills, zero UIResponder _cmd-forwarding hooks.

(function () {
  var TAG = "[Graviboard]";

  // ---- State ----
  var enabled = true;
  var active = false;
  var scrolling = false;
  var activeController = null;
  var activeRoot = null;
  var activeList = null;
  var activeDock = null;

  // UIKit Dynamics handles (page + optional dock)
  var pageAnim = null;
  var pageGrav = null;
  var pageColl = null;
  var pageItem = null;

  var dockAnim = null;
  var dockGrav = null;
  var dockColl = null;
  var dockItem = null;

  // Saved resting centers: { view, ox, oy }
  var savedPageIcons = [];
  var savedDockIcons = [];

  // CoreMotion & loop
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

  // ---- Home Screen Discovery (iOS 27 verified, NoTodayView-safe) ----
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
    // 1. Authoritative pointer from SBRootFolderController
    if (controller && hasSel(controller, "currentIconListView")) {
      var clv = safe(function () { return controller.currentIconListView(); }, null);
      if (clv && !safe(function () { return !!clv.isHidden(); }, true)) {
        return clv;
      }
    }
    // 2. Authoritative pointer from SBRootFolderView
    if (root && hasSel(root, "currentIconListView")) {
      var rlv = safe(function () { return root.currentIconListView(); }, null);
      if (rlv && !safe(function () { return !!rlv.isHidden(); }, true)) {
        return rlv;
      }
    }
    // 3. Coordinate-space fallback: convert each list view's bounds into root's window/root coordinates
    //    (immune to NoTodayView insetL=-393 or wrapper views)
    if (!root) return null;
    var lists = safe(function () { return root.iconListViews(); }, null);
    if (!lists) return null;
    var count = arrLen(lists);
    if (count === 0) return null;

    var sw = getScreenWidth();
    var targetCenterX = sw * 0.5;
    var best = null;
    var bestDist = 1e9;
    for (var i = 0; i < count; i++) {
      var lv = arrAt(lists, i);
      if (!lv) continue;
      if (safe(function () { return !!lv.isHidden(); }, true)) continue;
      var b = safe(function () { return lv.bounds(); }, null);
      if (!b || b[2] < 100 || b[3] < 100) continue;
      var rectInRoot = safe(function () { return lv.convertRect_toView_(b, root); }, null);
      if (!rectInRoot || rectInRoot.length < 4) continue;
      var cx = rectInRoot[0] + rectInRoot[2] * 0.5;
      var dist = Math.abs(cx - targetCenterX);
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

  function collectIcons(container) {
    var out = [];
    if (!container) return out;
    var SBIconView = cls("SBIconView");
    var subs = safe(function () { return container.subviews(); }, null);
    if (!subs) return out;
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
    return out;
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

  function applyGravityVector(grav, acc) {
    if (!grav) return;
    if (boolPref("zeroG", false)) {
      safe(function () { grav.setMagnitude_(0.0); });
      return;
    }
    var mag = numPref("magnitude", 1.0, 0.1, 3.0);
    if (!boolPref("useTilt", true) || !acc) {
      safe(function () {
        if (hasSel(grav, "setAngle:magnitude:")) {
          grav.setAngle_magnitude_(Math.PI * 0.5, mag);
        } else {
          grav.setGravityDirection_([0, mag]);
        }
      });
      return;
    }
    // Smooth low-pass filter on accelerometer axes
    smoothAx = smoothAx * 0.48 + acc[0] * 0.52;
    smoothAy = smoothAy * 0.48 + acc[1] * 0.52;

    var gx = smoothAx;
    var gy = -smoothAy;
    var len = Math.sqrt(gx * gx + gy * gy);
    if (len < 0.12) {
      // Nearly flat on a desk: gentle downward pull
      gx = 0;
      gy = 0.45;
      len = 0.45;
    }
    var angle = Math.atan2(gy, gx);
    var scaledMag = mag * Math.min(1.5, Math.max(0.35, len * 1.25));
    safe(function () {
      if (hasSel(grav, "setAngle:magnitude:")) {
        grav.setAngle_magnitude_(angle, scaledMag);
      } else {
        grav.setGravityDirection_([gx * mag, gy * mag]);
      }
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

  // ---- UIKit Dynamics Engine ----
  function applyItemBehaviorPrefs(itemB) {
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

  function buildDynamicsForContainer(container, icons, saveList) {
    var AnimCls = cls("UIDynamicAnimator");
    var GravCls = cls("UIGravityBehavior");
    var CollCls = cls("UICollisionBehavior");
    var ItemCls = cls("UIDynamicItemBehavior");
    if (!AnimCls || !GravCls || !CollCls || !icons.length) return null;

    for (var i = 0; i < icons.length; i++) {
      var v = icons[i];
      safe(function () {
        var l = v.layer();
        l.removeAnimationForKey_("gbSnapX");
        l.removeAnimationForKey_("gbSnapY");
        l.removeAnimationForKey_("gbSnapR");
        v.setTransform_([1, 0, 0, 1, 0, 0]);
      });
      var c = safe(function () { return v.center(); }, [100, 100]);
      saveList.push({ view: v, ox: c[0], oy: c[1] });
    }

    var anim = safe(function () { return AnimCls.alloc().initWithReferenceView_(container); }, null);
    var grav = safe(function () { return GravCls.alloc().initWithItems_(icons); }, null);
    var coll = safe(function () { return CollCls.alloc().initWithItems_(icons); }, null);
    var itemB = ItemCls ? safe(function () { return ItemCls.alloc().initWithItems_(icons); }, null) : null;
    if (!anim || !grav || !coll) return null;

    safe(function () {
      coll.setTranslatesReferenceBoundsIntoBoundary_(true);
      coll.setCollisionMode_(3); // UICollisionBehaviorModeEverything
    });

    if (itemB) applyItemBehaviorPrefs(itemB);
    applyGravityVector(grav, readAccel());

    safe(function () { anim.addBehavior_(coll); });
    if (itemB) safe(function () { anim.addBehavior_(itemB); });
    safe(function () { anim.addBehavior_(grav); });

    // Small initial nudge so icons tumble organically (and float right away in Zero-G)
    if (itemB && hasSel(itemB, "addLinearVelocity:forItem:")) {
      var isZero = boolPref("zeroG", false);
      var rotOk = boolPref("allowsRotation", true);
      var boost = isZero ? 220 : 95;
      for (var k = 0; k < icons.length; k++) {
        var iv = icons[k];
        var vx = (Math.random() - 0.5) * boost;
        var vy = isZero ? ((Math.random() - 0.5) * boost) : -(Math.random() * 40 + 8);
        safe(function () {
          itemB.addLinearVelocity_forItem_([vx, vy], iv);
          if (rotOk && hasSel(itemB, "addAngularVelocity:forItem:")) {
            itemB.addAngularVelocity_forItem_((Math.random() - 0.5) * (isZero ? 3.5 : 1.8), iv);
          }
        });
      }
    }

    return { anim: anim, grav: grav, coll: coll, item: itemB };
  }

  function startGravity(controller) {
    if (!enabled || active || scrolling) return;
    if (!isHomeScreenVisible()) return;

    var root = findVisibleRootFolder();
    if (!root || isRootEditing(root)) return;

    if (controller) activeController = controller;
    var list = findCurrentIconList(root, activeController);
    if (!list) return;

    var pageIcons = collectIcons(list);
    if (!pageIcons.length) return;

    savedPageIcons = [];
    savedDockIcons = [];

    var pDyn = buildDynamicsForContainer(list, pageIcons, savedPageIcons);
    if (!pDyn) {
      savedPageIcons = [];
      return;
    }

    activeRoot = root;
    activeList = list;
    pageAnim = pDyn.anim;
    pageGrav = pDyn.grav;
    pageColl = pDyn.coll;
    pageItem = pDyn.item;

    if (boolPref("includeDock", false)) {
      var dock = findDockIconList(root);
      if (dock) {
        var dIcons = collectIcons(dock);
        if (dIcons.length) {
          var dDyn = buildDynamicsForContainer(dock, dIcons, savedDockIcons);
          if (dDyn) {
            activeDock = dock;
            dockAnim = dDyn.anim;
            dockGrav = dDyn.grav;
            dockColl = dDyn.coll;
            dockItem = dDyn.item;
          }
        }
      }
    }

    active = true;
    var lb = safe(function () { return list.bounds(); }, [0, 0, 0, 0]);
    log(TAG + " active (" + savedPageIcons.length + " icons, " + savedDockIcons.length + " dock, bounds=" + Math.round(lb[2]) + "x" + Math.round(lb[3]) + ")");
  }

  function bounceIcons() {
    if (!active) return;
    fireHaptic(1);
    var rotOk = boolPref("allowsRotation", true);
    function kick(itemB, list) {
      if (!itemB || !list.length) return;
      for (var i = 0; i < list.length; i++) {
        var iv = list[i].view;
        var vx = (Math.random() - 0.5) * 560;
        var vy = -(Math.random() * 520 + 380);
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
    kick(pageItem, savedPageIcons);
    kick(dockItem, savedDockIcons);
  }

  function restoreIconGroup(list, animated) {
    if (!list.length) return;
    var SA = animated ? cls("CASpringAnimation") : null;
    var NSNum = animated ? cls("NSNumber") : null;

    for (var i = 0; i < list.length; i++) {
      var rec = list[i];
      var v = rec.view;
      if (!v) continue;
      safe(function () {
        var curC = v.center();
        var curT = v.transform();
        var dx = (curC && curC.length >= 2) ? (curC[0] - rec.ox) : 0;
        var dy = (curC && curC.length >= 2) ? (curC[1] - rec.oy) : 0;
        var ang = (curT && curT.length >= 2) ? Math.atan2(curT[1], curT[0]) : 0;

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
  }

  function stopGravity(animated) {
    var wasActive = active;
    active = false;

    if (pageAnim) safe(function () { pageAnim.removeAllBehaviors(); });
    if (dockAnim) safe(function () { dockAnim.removeAllBehaviors(); });

    pageAnim = null; pageGrav = null; pageColl = null; pageItem = null;
    dockAnim = null; dockGrav = null; dockColl = null; dockItem = null;

    restoreIconGroup(savedPageIcons, animated);
    restoreIconGroup(savedDockIcons, animated);

    savedPageIcons = [];
    savedDockIcons = [];
    activeRoot = null;
    activeList = null;
    activeDock = null;

    if (wasActive) log(TAG + " stopped (animated=" + !!animated + ")");
  }

  // ---- Safe SpringBoard Lifecycle Hooks ----
  function installHooks() {
    if (hooksInstalled) return;
    hooksInstalled = true;

    if (cls("SBRootFolderController")) {
      safe(function () {
        hook("SBRootFolderController", "viewDidAppear:", function (self, orig, animated) {
          orig();
          after(0.05, function () {
            scrolling = false;
            if (enabled && !active) startGravity(self);
          });
        });
      });

      safe(function () {
        hook("SBRootFolderController", "viewWillDisappear:", function (self, orig, animated) {
          orig();
          after(0.01, function () {
            if (active) stopGravity(false);
          });
        });
      });

      safe(function () {
        hook("SBRootFolderController", "folderViewDidScroll:", function (self, orig, folderView) {
          orig();
          if (active && !scrolling) {
            scrolling = true;
            after(0.01, function () { stopGravity(true); });
          }
        });
      });

      safe(function () {
        hook("SBRootFolderController", "folderViewDidEndScrolling:", function (self, orig, folderView) {
          orig();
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
        applyGravityVector(pageGrav, acc);
        applyGravityVector(dockGrav, acc);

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
      applyItemBehaviorPrefs(pageItem);
      applyItemBehaviorPrefs(dockItem);
      var acc = readAccel();
      applyGravityVector(pageGrav, acc);
      applyGravityVector(dockGrav, acc);

      var wantDock = boolPref("includeDock", false);
      if ((wantDock && !dockAnim) || (!wantDock && dockAnim)) {
        stopGravity(false);
        scheduleRestart();
      }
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

  log(TAG + " loaded v2.1.0 (pure 120Hz UIKit Dynamics)");
})();
