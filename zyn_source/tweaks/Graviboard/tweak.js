// Graviboard 1.1.0 — Native 120Hz Home Screen icon gravity & collision physics for iOS 27 (jinsb)
// Built on UIKit Dynamics (UIDynamicAnimator + UIGravityBehavior + UICollisionBehavior +
// UIDynamicItemBehavior + UIFieldBehavior), inspired by Kritanta's Gravitation & Conrad Kramer's Graviboard.
// Never mutates SBIconListModel — saves each icon's exact home center and 120Hz spring-snaps back cleanly.

(function () {
  var TAG_LOG = "[Graviboard]";
  var BTN_TAG_DROP = 884101;
  var BTN_TAG_POP = 884102;
  var BTN_TAG_RESET = 884103;
  var PILL_WIN_TAG = 884100;

  var isActive = false;
  var isEnabled = true;

  // Saved original icon state: [{ view, ox, oy }]
  var savedIcons = [];
  var activeRoot = null;
  var activeList = null;
  var activeScroll = null;
  var startScrollX = 0;

  // Native UIKit Dynamics objects (120Hz inside SpringBoard)
  var animator = null;
  var gravityBehavior = null;
  var collisionBehavior = null;
  var itemBehavior = null;
  var fingerField = null;
  var lastFingerMs = 0;

  // Motion & Timers
  var tiltStop = null;
  var watcherStop = null;
  var motionMgr = null;
  var smoothAx = 0;
  var smoothAy = -1;
  var lastShakeMs = 0;
  var lastGuardMs = 0;

  // Floating Liquid Glass Pill
  var pillWindow = null;
  var pillHost = null;
  var pillGlass = null;
  var pillDropBtn = null;
  var pillPopBtn = null;
  var pillResetBtn = null;
  var pillDivider = null;

  var buttonHooked = false;
  var motionHooked = false;
  var touchHooked = false;

  function safe(fn, fb) {
    try {
      return fn();
    } catch (e) {
      return fb;
    }
  }

  function hasSel(obj, selName) {
    if (!obj) return false;
    return safe(function () { return !!obj.respondsToSelector_(selName); }, false);
  }

  function arrLen(a) {
    if (!a) return 0;
    if (typeof a.length === "number") return a.length;
    return safe(function () { return a.count(); }, 0);
  }

  function arrAt(a, i) {
    if (!a) return null;
    if (typeof a.length === "number") return a[i];
    return safe(function () { return a.objectAtIndex_(i); }, null);
  }

  function getPref(key, fallback) {
    var v = safe(function () { return pref(key); }, null);
    return (v === null || v === undefined) ? fallback : v;
  }

  function getGravityMag() {
    var g = getPref("gravity", "Earth");
    if (g === "Moon") return 0.45;
    if (g === "Heavy") return 2.25;
    return 1.15;
  }

  function getElasticity() {
    var b = getPref("bounce", "Medium");
    if (b === "Low") return 0.25;
    if (b === "Super Bouncy") return 0.85;
    return 0.55;
  }

  function rgba(r, g, b, a) {
    return cls("UIColor").colorWithRed_green_blue_alpha_(r, g, b, a);
  }

  function fireHaptic(style) {
    safe(function () {
      var Gen = cls("UIImpactFeedbackGenerator");
      if (!Gen) return;
      var g = Gen.alloc().initWithStyle_(style || 0);
      if (g) {
        if (hasSel(g, "prepare")) g.prepare();
        if (hasSel(g, "impactOccurred")) g.impactOccurred();
      }
    });
  }

  function sysFont(size, weight) {
    var UF = cls("UIFont");
    if (weight === "bold") return UF.boldSystemFontOfSize_(size);
    if (weight === "semi") return safe(function () { return UF.systemFontOfSize_weight_(size, 0.23); }, UF.boldSystemFontOfSize_(size));
    return UF.systemFontOfSize_(size);
  }

  function sfImage(name, size) {
    return safe(function () {
      var UIImg = cls("UIImage");
      var Cfg = cls("UIImageSymbolConfiguration");
      if (Cfg && hasSel(Cfg, "configurationWithPointSize:weight:")) {
        var cfg = Cfg.configurationWithPointSize_weight_(size, 6);
        if (cfg && hasSel(UIImg, "systemImageNamed:withConfiguration:")) {
          return UIImg.systemImageNamed_withConfiguration_(name, cfg);
        }
      }
      if (hasSel(UIImg, "systemImageNamed:")) return UIImg.systemImageNamed_(name);
      return null;
    }, null);
  }

  function makeLiquidGlassView(frame, radius) {
    var container = cls("UIView").alloc().initWithFrame_(frame);
    safe(function () {
      var l = container.layer();
      l.setCornerRadius_(radius);
      l.setMasksToBounds_(true);
      if (hasSel(l, "setCornerCurve:")) l.setCornerCurve_("continuous");
    });
    var usedGlass = false;
    safe(function () {
      var GlassCls = cls("UIGlassEffect");
      if (!GlassCls) return;
      var eff = hasSel(GlassCls, "effectWithStyle:")
        ? GlassCls.effectWithStyle_(1)
        : GlassCls.alloc().init();
      if (!eff) return;
      if (hasSel(eff, "setInteractive:")) safe(function () { eff.setInteractive_(true); });
      if (hasSel(eff, "setTintColor:")) safe(function () { eff.setTintColor_(rgba(0.10, 0.11, 0.15, 0.40)); });
      var vev = cls("UIVisualEffectView").alloc().initWithEffect_(eff);
      vev.setFrame_([0, 0, frame[2], frame[3]]);
      vev.setAutoresizingMask_(18);
      vev.setUserInteractionEnabled_(false);
      container.addSubview_(vev);
      usedGlass = true;
    });
    if (!usedGlass) {
      container.setBackgroundColor_(rgba(0.11, 0.12, 0.16, 0.85));
    }
    safe(function () {
      var l = container.layer();
      l.setBorderWidth_(0.75);
      l.setBorderColor_(rgba(1, 1, 1, 0.26).CGColor());
    });
    return container;
  }

  // ---- Screen / WindowScene / Home Screen Discovery (iOS 27 verified) ----
  function getScreenSize() {
    return safe(function () {
      var b = cls("UIScreen").mainScreen().bounds();
      return [b[2] || 393, b[3] || 852];
    }, [393, 852]);
  }

  function getActiveWindowScene() {
    return safe(function () {
      var app = cls("UIApplication").sharedApplication();
      var scenesSet = app.connectedScenes();
      if (!scenesSet) return null;
      var scenes = hasSel(scenesSet, "allObjects") ? scenesSet.allObjects() : scenesSet;
      var n = arrLen(scenes);
      var fallback = null;
      for (var i = 0; i < n; i++) {
        var sc = arrAt(scenes, i);
        if (!sc) continue;
        if (hasSel(sc, "windows")) {
          if (!fallback) fallback = sc;
          var st = safe(function () { return sc.activationState(); }, -1);
          if (st === 0) return sc;
        }
      }
      return fallback;
    }, null);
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

  function isDeviceLocked() {
    return safe(function () {
      var LSM = cls("SBLockScreenManager");
      if (!LSM) return false;
      var mgr = null;
      if (hasSel(LSM, "sharedInstanceForMainDisplayIfExists")) {
        mgr = LSM.sharedInstanceForMainDisplayIfExists();
      } else if (hasSel(LSM, "sharedInstanceIfExists")) {
        mgr = LSM.sharedInstanceIfExists();
      } else if (hasSel(LSM, "sharedInstance")) {
        mgr = LSM.sharedInstance();
      }
      if (!mgr) return false;
      if (hasSel(mgr, "isUILocked") && mgr.isUILocked()) return true;
      if (hasSel(mgr, "isLockScreenVisible") && mgr.isLockScreenVisible()) return true;
      return false;
    }, false);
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

  function findCurrentIconList(root) {
    if (!root) return null;
    var scroll = safe(function () { return root.scrollView(); }, null);
    var lists = safe(function () { return root.iconListViews(); }, null);
    if (!lists) return null;
    var count = arrLen(lists);
    if (count === 0) return null;

    var offX = scroll ? safe(function () { return scroll.contentOffset()[0]; }, 0) : 0;
    var best = null;
    var bestDist = 1e9;
    for (var i = 0; i < count; i++) {
      var lv = arrAt(lists, i);
      if (!lv) continue;
      var hid = safe(function () { return !!lv.isHidden(); }, true);
      if (hid) continue;
      var fr = safe(function () { return lv.frame(); }, null);
      if (!fr || fr[2] < 100) continue;
      var dist = Math.abs(fr[0] - offX);
      if (dist < bestDist) {
        bestDist = dist;
        best = lv;
      }
    }
    return { list: best, scroll: scroll, scrollX: offX };
  }

  function collectIconViews(container) {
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

  // ---- CoreMotion Accelerometer (Shake + Live Tilt) ----
  function initMotion() {
    if (motionMgr) return;
    safe(function () {
      var CM = cls("CMMotionManager");
      if (!CM) {
        log(TAG_LOG + " CMMotionManager unavailable");
        return;
      }
      var m = CM.alloc().init();
      if (!m) return;
      if (hasSel(m, "isAccelerometerAvailable") && !m.isAccelerometerAvailable()) {
        log(TAG_LOG + " accelerometer unavailable");
        return;
      }
      m.setAccelerometerUpdateInterval_(0.05);
      m.startAccelerometerUpdates();
      motionMgr = m;
      log(TAG_LOG + " CoreMotion accelerometer started");
    });
  }

  function stopMotion() {
    if (!motionMgr) return;
    safe(function () { motionMgr.stopAccelerometerUpdates(); });
    motionMgr = null;
  }

  function readAcceleration() {
    if (!motionMgr) return null;
    return safe(function () {
      var d = motionMgr.accelerometerData();
      if (!d) return null;
      var a = d.acceleration();
      if (!a || a.length < 3) return null;
      return a;
    }, null);
  }

  function checkShake(acc) {
    if (!getPref("shake", true) || !acc) return false;
    var now = Date.now();
    if (now - lastShakeMs < 1400) return false;
    var mag = Math.sqrt(acc[0] * acc[0] + acc[1] * acc[1] + acc[2] * acc[2]);
    if (mag > 2.35) {
      lastShakeMs = now;
      return true;
    }
    return false;
  }

  // ---- Native 120Hz UIKit Dynamics Engine (Kritanta Gravitation architecture) ----
  function startGravity() {
    if (isActive || !isEnabled) return;
    var root = findVisibleRootFolder();
    if (!root) {
      log(TAG_LOG + " start skipped: no visible SBRootFolderView");
      return;
    }
    var editing = safe(function () { return hasSel(root, "isEditing") ? !!root.isEditing() : false; }, false);
    if (editing) return;

    var info = findCurrentIconList(root);
    if (!info || !info.list) {
      log(TAG_LOG + " start skipped: no active SBIconListView");
      return;
    }

    var iconViews = collectIconViews(info.list);
    if (iconViews.length === 0) {
      log(TAG_LOG + " start skipped: 0 SBIconView found on page");
      return;
    }

    var AnimCls = cls("UIDynamicAnimator");
    var GravCls = cls("UIGravityBehavior");
    var CollCls = cls("UICollisionBehavior");
    var ItemCls = cls("UIDynamicItemBehavior");
    if (!AnimCls || !GravCls || !CollCls) {
      log(TAG_LOG + " UIKit Dynamics classes unavailable");
      return;
    }

    activeRoot = root;
    activeList = info.list;
    activeScroll = info.scroll;
    startScrollX = info.scrollX;

    // Save exact resting centers before physics mutates anything (iOS 18-27 free-form safe)
    savedIcons = [];
    for (var i = 0; i < iconViews.length; i++) {
      var v = iconViews[i];
      safe(function () {
        v.layer().removeAnimationForKey_("gbResetX");
        v.layer().removeAnimationForKey_("gbResetY");
        v.layer().removeAnimationForKey_("gbResetR");
        v.setTransform_([1, 0, 0, 1, 0, 0]);
      });
      var c = safe(function () { return v.center(); }, [100, 100]);
      savedIcons.push({ view: v, ox: c[0], oy: c[1] });
    }

    // Create native 120Hz UIDynamicAnimator attached to the active SBIconListView
    var anim = safe(function () { return AnimCls.alloc().initWithReferenceView_(activeList); }, null);
    if (!anim) {
      log(TAG_LOG + " failed to create UIDynamicAnimator");
      savedIcons = [];
      return;
    }

    var grav = safe(function () { return GravCls.alloc().initWithItems_(iconViews); }, null);
    var coll = safe(function () { return CollCls.alloc().initWithItems_(iconViews); }, null);
    var itemB = ItemCls ? safe(function () { return ItemCls.alloc().initWithItems_(iconViews); }, null) : null;

    if (!grav || !coll) {
      log(TAG_LOG + " failed to create gravity/collision behaviors");
      savedIcons = [];
      return;
    }

    var mag = getGravityMag();
    safe(function () { grav.setGravityDirection_([0, mag]); });

    safe(function () {
      coll.setTranslatesReferenceBoundsIntoBoundary_(true);
      coll.setCollisionMode_(3); // UICollisionBehaviorModeEverything
    });

    if (itemB) {
      safe(function () {
        itemB.setElasticity_(getElasticity());
        itemB.setFriction_(0.22);
        itemB.setResistance_(0.10);
        itemB.setAllowsRotation_(true);
      });
    }

    safe(function () { anim.addBehavior_(coll); });
    if (itemB) safe(function () { anim.addBehavior_(itemB); });
    safe(function () { anim.addBehavior_(grav); });

    // Subtle scatter kick so stacked columns tumble naturally instead of dropping straight down
    if (itemB && hasSel(itemB, "addLinearVelocity:forItem:")) {
      for (var k = 0; k < iconViews.length; k++) {
        var iv = iconViews[k];
        var vx = (Math.random() - 0.5) * 140;
        var vy = -(Math.random() * 60 + 15);
        safe(function () {
          itemB.addLinearVelocity_forItem_([vx, vy], iv);
          if (hasSel(itemB, "addAngularVelocity:forItem:")) {
            itemB.addAngularVelocity_forItem_((Math.random() - 0.5) * 2.2, iv);
          }
        });
      }
    }

    // If Finger Gravity is enabled, let touches hit SBIconListView directly while active
    if (getPref("fingerGravity", true)) {
      safe(function () { activeList.setValue_forKey_(false, "deliversTouchesForGesturesToSuperview"); });
    }

    animator = anim;
    gravityBehavior = grav;
    collisionBehavior = coll;
    itemBehavior = itemB;
    fingerField = null;
    isActive = true;
    lastGuardMs = Date.now();

    fireHaptic(1);
    updatePillUI();
    log(TAG_LOG + " 120Hz gravity ON (" + iconViews.length + " icons, mag=" + mag + ")");

    if (tiltStop) {
      safe(function () { tiltStop(); });
      tiltStop = null;
    }
    // Lightweight 15Hz loop: updates tilt gravity vector + checks safety guards
    tiltStop = every(0.066, tickActive);
  }

  function popIcons() {
    if (!isActive || !itemBehavior || !savedIcons.length) return;
    fireHaptic(2);
    for (var i = 0; i < savedIcons.length; i++) {
      var iv = savedIcons[i].view;
      var vx = (Math.random() - 0.5) * 560;
      var vy = -(Math.random() * 520 + 420);
      var om = (Math.random() - 0.5) * 9.0;
      safe(function () {
        if (hasSel(itemBehavior, "addLinearVelocity:forItem:")) {
          itemBehavior.addLinearVelocity_forItem_([vx, vy], iv);
        }
        if (hasSel(itemBehavior, "addAngularVelocity:forItem:")) {
          itemBehavior.addAngularVelocity_forItem_(om, iv);
        }
      });
    }
  }

  function removeFingerField() {
    if (fingerField && animator) {
      safe(function () { animator.removeBehavior_(fingerField); });
    }
    fingerField = null;
  }

  function resetGravity(animated) {
    if (tiltStop) {
      safe(function () { tiltStop(); });
      tiltStop = null;
    }
    var wasActive = isActive;
    isActive = false;

    removeFingerField();

    if (animator) {
      safe(function () { animator.removeAllBehaviors(); });
    }
    animator = null;
    gravityBehavior = null;
    collisionBehavior = null;
    itemBehavior = null;

    if (activeList) {
      safe(function () { activeList.setValue_forKey_(true, "deliversTouchesForGesturesToSuperview"); });
    }

    var SA = animated ? cls("CASpringAnimation") : null;
    var NSNum = animated ? cls("NSNumber") : null;

    for (var i = 0; i < savedIcons.length; i++) {
      var rec = savedIcons[i];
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
          if (hasSel(ax, "setStiffness:")) ax.setStiffness_(290.0);
          if (hasSel(ax, "setDamping:")) ax.setDamping_(22.0);
          if (hasSel(ax, "setMass:")) ax.setMass_(1.0);
          ax.setDuration_(0.55);
          l.addAnimation_forKey_(ax, "gbResetX");

          var ay = SA.animationWithKeyPath_("transform.translation.y");
          ay.setFromValue_(NSNum.numberWithDouble_(dy));
          ay.setToValue_(NSNum.numberWithDouble_(0.0));
          if (hasSel(ay, "setStiffness:")) ay.setStiffness_(290.0);
          if (hasSel(ay, "setDamping:")) ay.setDamping_(22.0);
          if (hasSel(ay, "setMass:")) ay.setMass_(1.0);
          ay.setDuration_(0.55);
          l.addAnimation_forKey_(ay, "gbResetY");

          var ar = SA.animationWithKeyPath_("transform.rotation.z");
          ar.setFromValue_(NSNum.numberWithDouble_(ang));
          ar.setToValue_(NSNum.numberWithDouble_(0.0));
          if (hasSel(ar, "setStiffness:")) ar.setStiffness_(290.0);
          if (hasSel(ar, "setDamping:")) ar.setDamping_(22.0);
          if (hasSel(ar, "setMass:")) ar.setMass_(1.0);
          ar.setDuration_(0.55);
          l.addAnimation_forKey_(ar, "gbResetR");
        }
      });
    }

    savedIcons = [];
    activeRoot = null;
    activeList = null;
    activeScroll = null;

    if (wasActive && animated) fireHaptic(0);
    updatePillUI();
    if (wasActive) log(TAG_LOG + " gravity OFF (animated=" + !!animated + ")");
  }

  function tickActive() {
    if (!isActive || !gravityBehavior) return;
    var now = Date.now();

    // Safety guard every 250ms: auto-reset if user leaves Home Screen, swipes pages, or edits
    if (now - lastGuardMs > 250) {
      lastGuardMs = now;
      if (!isHomeScreenVisible()) {
        resetGravity(false);
        return;
      }
      if (activeScroll) {
        var dragging = safe(function () { return !!activeScroll.isDragging() || !!activeScroll.isDecelerating(); }, false);
        var curX = safe(function () { return activeScroll.contentOffset()[0]; }, startScrollX);
        if (dragging || Math.abs(curX - startScrollX) > 22) {
          resetGravity(true);
          return;
        }
      }
      if (activeRoot) {
        var editing = safe(function () { return hasSel(activeRoot, "isEditing") ? !!activeRoot.isEditing() : false; }, false);
        if (editing) {
          resetGravity(false);
          return;
        }
      }
    }

    // Accelerometer: shake-to-reset + real-time tilt gravity vector
    var acc = readAcceleration();
    if (acc) {
      if (checkShake(acc)) {
        resetGravity(true);
        return;
      }
      var mag = getGravityMag();
      if (getPref("tilt", true)) {
        smoothAx = smoothAx * 0.55 + acc[0] * 0.45;
        smoothAy = smoothAy * 0.55 + acc[1] * 0.45;
        var gx = smoothAx * mag * 1.4;
        var gy = -smoothAy * mag * 1.4;
        if (Math.sqrt(smoothAx * smoothAx + smoothAy * smoothAy) < 0.14) {
          gy += 0.35 * mag;
        }
        safe(function () { gravityBehavior.setGravityDirection_([gx, gy]); });
      } else {
        safe(function () { gravityBehavior.setGravityDirection_([0, mag]); });
      }
    }
  }

  // ---- Hooks (always non-blocking & deferred!) ----
  function ensureButtonHook() {
    if (buttonHooked) return;
    buttonHooked = true;
    safe(function () {
      hook("UIControl", "sendAction:to:forEvent:", function (self, orig, action, target, event) {
        var tag = safe(function () { return self.tag(); }, 0);
        if (tag === BTN_TAG_DROP) {
          after(0.01, function () { startGravity(); });
          return;
        }
        if (tag === BTN_TAG_POP) {
          after(0.01, function () { popIcons(); });
          return;
        }
        if (tag === BTN_TAG_RESET) {
          after(0.01, function () { resetGravity(true); });
          return;
        }
        return orig();
      });
    });
  }

  function ensureMotionHook() {
    if (motionHooked) return;
    motionHooked = true;
    // Hook SBHomeScreenWindow specifically (just like Kritanta's Gravitation) and defer via after()
    safe(function () {
      if (!cls("SBHomeScreenWindow")) {
        log(TAG_LOG + " SBHomeScreenWindow not found (using CoreMotion shake)");
        return;
      }
      hook("SBHomeScreenWindow", "motionEnded:withEvent:", function (self, orig, motion, event) {
        orig();
        if (motion === 1 && isEnabled && getPref("shake", true)) {
          var now = Date.now();
          if (now - lastShakeMs >= 1400) {
            lastShakeMs = now;
            after(0.02, function () {
              if (isActive) resetGravity(true);
              else if (isHomeScreenVisible()) startGravity();
            });
          }
        }
      });
    });
  }

  function ensureTouchHooks() {
    if (touchHooked) return;
    touchHooked = true;
    if (!cls("SBIconListView")) return;

    function applyFingerPoint(selfView, event) {
      if (!isActive || !animator || !activeList || !getPref("fingerGravity", true)) return;
      var now = Date.now();
      if (now - lastFingerMs < 40) return;
      lastFingerMs = now;
      safe(function () {
        var touches = event ? event.allTouches() : null;
        var touch = touches ? touches.anyObject() : null;
        if (!touch) return;
        var pt = touch.locationInView_(activeList);
        if (!pt || pt.length < 2) return;
        if (!fingerField) {
          var FieldCls = cls("UIFieldBehavior");
          if (!FieldCls) return;
          var fld = FieldCls.radialGravityFieldWithPosition_(pt);
          if (!fld) return;
          for (var i = 0; i < savedIcons.length; i++) {
            fld.addItem_(savedIcons[i].view);
          }
          fld.setStrength_(45.0);
          fld.setMinimumRadius_(80.0);
          var RegCls = cls("UIRegion");
          if (RegCls && hasSel(RegCls, "infiniteRegion")) {
            fld.setRegion_(RegCls.infiniteRegion());
          }
          animator.addBehavior_(fld);
          fingerField = fld;
        } else {
          fingerField.setPosition_(pt);
        }
      });
    }

    safe(function () {
      hook("SBIconListView", "touchesBegan:withEvent:", function (self, orig, touches, event) {
        if (!isActive || !getPref("fingerGravity", true)) return orig();
        lastFingerMs = 0;
        applyFingerPoint(self, event);
        return orig();
      });
    });

    safe(function () {
      hook("SBIconListView", "touchesMoved:withEvent:", function (self, orig, touches, event) {
        if (!isActive || !getPref("fingerGravity", true)) return orig();
        applyFingerPoint(self, event);
        return orig();
      });
    });

    safe(function () {
      hook("SBIconListView", "touchesEnded:withEvent:", function (self, orig, touches, event) {
        if (fingerField) removeFingerField();
        return orig();
      });
    });

    safe(function () {
      hook("SBIconListView", "touchesCancelled:withEvent:", function (self, orig, touches, event) {
        if (fingerField) removeFingerField();
        return orig();
      });
    });
  }

  // ---- Floating Liquid Glass Pill (AppData-proven UIWindowScene setup) ----
  function makePillButton(frame, title, iconName, tag) {
    var btn = cls("UIButton").buttonWithType_(0);
    btn.setFrame_(frame);
    btn.setTag_(tag);
    btn.addTarget_action_forControlEvents_(btn, "layoutIfNeeded", 64);
    btn.setTitle_forState_(title, 0);
    btn.setTitleColor_forState_(rgba(1, 1, 1, 0.96), 0);
    btn.setTitleColor_forState_(rgba(1, 1, 1, 0.55), 1);
    safe(function () { btn.titleLabel().setFont_(sysFont(12.5, "semi")); });
    var img = sfImage(iconName, 12.5);
    if (img) {
      safe(function () {
        btn.setImage_forState_(img, 0);
        btn.setTintColor_(rgba(1, 1, 1, 0.96));
      });
    }
    return btn;
  }

  function createPillIfNeeded() {
    if (pillWindow && pillHost) return true;
    ensureButtonHook();
    var scr = getScreenSize();
    var sw = scr[0];
    var w = 82;
    var h = 32;
    var x = sw - w - 14;
    var y = 60;

    var scene = getActiveWindowScene();
    var win = null;
    if (scene) {
      win = safe(function () { return cls("UIWindow").alloc().initWithWindowScene_(scene); }, null);
    }
    if (!win) {
      win = safe(function () { return cls("UIWindow").alloc().initWithFrame_([x, y, w, h]); }, null);
    }
    if (!win) return false;

    win.setFrame_([x, y, w, h]);
    win.setTag_(PILL_WIN_TAG);
    win.setWindowLevel_(2005);
    win.setBackgroundColor_(rgba(0, 0, 0, 0));

    var vc = cls("UIViewController").alloc().init();
    var host = vc.view();
    host.setFrame_([0, 0, w, h]);
    host.setBackgroundColor_(rgba(0, 0, 0, 0));
    win.setRootViewController_(vc);
    win.setHidden_(true);
    whenGone(win, "setHidden:", 1);

    pillGlass = makeLiquidGlassView([0, 0, w, h], h / 2);
    pillGlass.setAutoresizingMask_(18);
    host.addSubview_(pillGlass);

    pillDropBtn = makePillButton([0, 0, w, h], " Drop", "arrow.down.circle.fill", BTN_TAG_DROP);
    host.addSubview_(pillDropBtn);

    pillPopBtn = makePillButton([0, 0, 72, h], " Pop", "sparkles", BTN_TAG_POP);
    pillPopBtn.setHidden_(true);
    host.addSubview_(pillPopBtn);

    pillDivider = cls("UIView").alloc().initWithFrame_([72, 8, 0.75, h - 16]);
    pillDivider.setBackgroundColor_(rgba(1, 1, 1, 0.24));
    pillDivider.setHidden_(true);
    host.addSubview_(pillDivider);

    pillResetBtn = makePillButton([73, 0, 79, h], " Reset", "arrow.counterclockwise", BTN_TAG_RESET);
    pillResetBtn.setHidden_(true);
    host.addSubview_(pillResetBtn);

    pillWindow = win;
    pillHost = host;
    log(TAG_LOG + " pill window ready (scene=" + (scene ? 1 : 0) + ", pos=" + Math.round(x) + "," + y + ")");
    return true;
  }

  function updatePillUI() {
    var shouldShow = isEnabled && (isActive || getPref("showPill", true)) && isHomeScreenVisible();
    if (!shouldShow) {
      if (pillWindow) {
        safe(function () {
          pillWindow.setUserInteractionEnabled_(false);
          pillWindow.setHidden_(true);
        });
      }
      return;
    }

    if (!createPillIfNeeded()) return;

    var scr = getScreenSize();
    var sw = scr[0];
    var h = 32;
    var y = 60;
    var w = isActive ? 152 : 82;
    var x = sw - w - 14;

    safe(function () {
      pillWindow.setFrame_([x, y, w, h]);
      pillHost.setFrame_([0, 0, w, h]);
      if (pillGlass) pillGlass.setFrame_([0, 0, w, h]);
      if (pillDropBtn) pillDropBtn.setHidden_(isActive);
      if (pillPopBtn) pillPopBtn.setHidden_(!isActive);
      if (pillDivider) pillDivider.setHidden_(!isActive);
      if (pillResetBtn) pillResetBtn.setHidden_(!isActive);
      pillWindow.setUserInteractionEnabled_(true);
      pillWindow.setHidden_(false);
    });
  }

  // ---- Idle Watcher (CoreMotion shake + Pill visibility sync) ----
  function startWatcher() {
    if (watcherStop) return;
    var tickCount = 0;
    watcherStop = every(0.20, function () {
      if (!isEnabled) return;
      tickCount++;
      if (!isActive) {
        if (getPref("shake", true)) {
          var acc = readAcceleration();
          if (checkShake(acc) && isHomeScreenVisible()) {
            startGravity();
            return;
          }
        }
        if (tickCount % 3 === 0) {
          updatePillUI();
        }
      }
    });
  }

  function stopWatcher() {
    if (watcherStop) {
      safe(function () { watcherStop(); });
      watcherStop = null;
    }
  }

  // ---- Lifecycle ----
  ensureMotionHook();
  ensureButtonHook();
  ensureTouchHooks();
  initMotion();
  startWatcher();
  after(0.7, function () { updatePillUI(); });

  onPrefs(function () {
    updatePillUI();
    if (isActive && itemBehavior) {
      safe(function () { itemBehavior.setElasticity_(getElasticity()); });
    }
    if (isActive && gravityBehavior && !getPref("tilt", true)) {
      safe(function () { gravityBehavior.setGravityDirection_([0, getGravityMag()]); });
    }
    log(TAG_LOG + " prefs updated (shake=" + getPref("shake", true) + ", pill=" + getPref("showPill", true) + ", tilt=" + getPref("tilt", true) + ", finger=" + getPref("fingerGravity", true) + ")");
  });

  onSwitch(function (on) {
    isEnabled = !!on;
    if (!isEnabled) {
      resetGravity(true);
      stopWatcher();
      stopMotion();
      if (pillWindow) {
        safe(function () {
          pillWindow.setUserInteractionEnabled_(false);
          pillWindow.setHidden_(true);
        });
      }
      log(TAG_LOG + " disabled");
    } else {
      initMotion();
      startWatcher();
      after(0.3, function () { updatePillUI(); });
      log(TAG_LOG + " enabled");
    }
  });

  log(TAG_LOG + " loaded v1.1.0 (UIKit Dynamics 120Hz)");
})();
