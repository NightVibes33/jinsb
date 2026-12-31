// Graviboard 2.0.0 — 120Hz Home Screen icon gravity, collisions, tilt physics & Liquid Glass controls
// Built from scratch for iOS 27 (jinsb) on native UIKit Dynamics (UIDynamicAnimator).
// Zero UIResponder _cmd-forwarding hooks; uses safe SBRootFolderController lifecycle hooks + CoreMotion.

(function () {
  var TAG = "[Graviboard]";
  var PILL_WIN_TAG = 917301;
  var BTN_DROP = 917311;
  var BTN_POP = 917312;
  var BTN_RESET = 917313;

  // ---- State ----
  var enabled = true;
  var active = false;
  var scrolling = false;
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

  // Saved original resting coordinates: { view, ox, oy }
  var savedPageIcons = [];
  var savedDockIcons = [];

  // CoreMotion & timers
  var motionMgr = null;
  var loopStop = null;
  var smoothAx = 0;
  var smoothAy = -1;
  var lastShakeMs = 0;
  var tickCount = 0;
  var pendingRestart = false;

  // Liquid Glass floating pill
  var pillWin = null;
  var pillHost = null;
  var pillGlass = null;
  var btnDrop = null;
  var btnPop = null;
  var btnDivider = null;
  var btnReset = null;

  // Hook guards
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

  function rgba(r, g, b, a) {
    return cls("UIColor").colorWithRed_green_blue_alpha_(r, g, b, a);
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

  function strPref(key, def) {
    var v = safe(function () { return pref(key, def); }, def);
    return (typeof v === "string" && v.length) ? v : def;
  }

  function isAlwaysOn() {
    return strPref("mode", "Always On") === "Always On";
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

  function sysFont(size, semi) {
    var F = cls("UIFont");
    if (semi && hasSel(F, "systemFontOfSize:weight:")) {
      return F.systemFontOfSize_weight_(size, 0.25);
    }
    return F.systemFontOfSize_(size);
  }

  function sfImage(name, ptSize) {
    return safe(function () {
      var UIImage = cls("UIImage");
      var Cfg = cls("UIImageSymbolConfiguration");
      if (Cfg && hasSel(Cfg, "configurationWithPointSize:weight:") && hasSel(UIImage, "systemImageNamed:withConfiguration:")) {
        var c = Cfg.configurationWithPointSize_weight_(ptSize, 6);
        return UIImage.systemImageNamed_withConfiguration_(name, c);
      }
      if (hasSel(UIImage, "systemImageNamed:")) {
        return UIImage.systemImageNamed_(name);
      }
      return null;
    }, null);
  }

  // ---- Screen / Scene / Home Screen Discovery ----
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
        if (!sc || !hasSel(sc, "windows")) continue;
        if (!fallback) fallback = sc;
        if (safe(function () { return sc.activationState(); }, -1) === 0) return sc;
      }
      return fallback;
    }, null);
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
      if (safe(function () { return !!lv.isHidden(); }, true)) continue;
      var fr = safe(function () { return lv.frame(); }, null);
      if (!fr || fr[2] < 100) continue;
      var dist = Math.abs(fr[0] - offX);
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
      log(TAG + " CoreMotion ready");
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

  function computeGravityVector(acc) {
    var mag = numPref("magnitude", 1.0, 0.1, 3.0);
    if (!boolPref("useTilt", true) || !acc) {
      return [0, mag];
    }
    // Smooth low-pass filter on accelerometer axes
    smoothAx = smoothAx * 0.50 + acc[0] * 0.50;
    smoothAy = smoothAy * 0.50 + acc[1] * 0.50;

    var gx = smoothAx * mag * 1.35;
    var gy = -smoothAy * mag * 1.35;

    // Gentle downward bias when phone lies nearly flat on a table
    if (Math.sqrt(smoothAx * smoothAx + smoothAy * smoothAy) < 0.14) {
      gy += 0.35 * mag;
    }
    return [gx, gy];
  }

  function detectShake(acc) {
    if (!boolPref("shakeAction", true) || !acc) return false;
    var now = Date.now();
    if (now - lastShakeMs < 1300) return false;
    var m = Math.sqrt(acc[0] * acc[0] + acc[1] * acc[1] + acc[2] * acc[2]);
    if (m > 2.25) {
      lastShakeMs = now;
      return true;
    }
    return false;
  }

  // ---- UIKit Dynamics Builder (Page or Dock) ----
  function buildDynamicsForContainer(container, icons, saveList) {
    var AnimCls = cls("UIDynamicAnimator");
    var GravCls = cls("UIGravityBehavior");
    var CollCls = cls("UICollisionBehavior");
    var ItemCls = cls("UIDynamicItemBehavior");
    if (!AnimCls || !GravCls || !CollCls || !icons.length) return null;

    // Record exact resting positions before physics touches anything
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
    var grav = safe(function () { return GravCls.alloc().init(); }, null);
    var coll = safe(function () { return CollCls.alloc().init(); }, null);
    var itemB = ItemCls ? safe(function () { return ItemCls.alloc().init(); }, null) : null;
    if (!anim || !grav || !coll) return null;

    for (var j = 0; j < icons.length; j++) {
      var iv = icons[j];
      safe(function () { grav.addItem_(iv); });
      safe(function () { coll.addItem_(iv); });
      if (itemB) safe(function () { itemB.addItem_(iv); });
    }

    var vec = computeGravityVector(readAccel());
    safe(function () { grav.setGravityDirection_(vec); });
    safe(function () {
      coll.setTranslatesReferenceBoundsIntoBoundary_(true);
      coll.setCollisionMode_(3); // UICollisionBehaviorModeEverything
    });

    if (itemB) {
      applyItemBehaviorPrefs(itemB);
    }

    safe(function () { anim.addBehavior_(coll); });
    if (itemB) safe(function () { anim.addBehavior_(itemB); });
    safe(function () { anim.addBehavior_(grav); });

    // Subtle initial scatter so stacked columns tumble organically
    if (itemB && hasSel(itemB, "addLinearVelocity:forItem:")) {
      var rotOk = boolPref("allowsRotation", true);
      for (var k = 0; k < icons.length; k++) {
        var iv2 = icons[k];
        var vx = (Math.random() - 0.5) * 110;
        var vy = -(Math.random() * 45 + 10);
        safe(function () {
          itemB.addLinearVelocity_forItem_([vx, vy], iv2);
          if (rotOk && hasSel(itemB, "addAngularVelocity:forItem:")) {
            itemB.addAngularVelocity_forItem_((Math.random() - 0.5) * 2.0, iv2);
          }
        });
      }
    }

    return { anim: anim, grav: grav, coll: coll, item: itemB };
  }

  function applyItemBehaviorPrefs(itemB) {
    if (!itemB) return;
    var el = numPref("bounce", 0.35, 0.0, 1.0);
    var fr = numPref("friction", 0.15, 0.0, 1.0);
    var res = numPref("resistance", 0.05, 0.0, 1.0);
    var ares = numPref("angularResistance", 0.05, 0.0, 1.0);
    var rot = boolPref("allowsRotation", true);
    safe(function () {
      itemB.setElasticity_(el);
      itemB.setFriction_(fr);
      itemB.setResistance_(res);
      if (hasSel(itemB, "setAngularResistance:")) itemB.setAngularResistance_(ares);
      itemB.setAllowsRotation_(rot);
    });
  }

  function startGravity(withHaptic) {
    if (!enabled || active || scrolling) return;
    if (!isHomeScreenVisible()) return;

    var root = findVisibleRootFolder();
    if (!root || isRootEditing(root)) return;

    var list = findCurrentIconList(root);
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

    // Optional Dock gravity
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
    if (withHaptic) fireHaptic(1);
    updatePillUI();
    log(TAG + " ON (" + savedPageIcons.length + " page, " + savedDockIcons.length + " dock)");
  }

  function popIcons() {
    if (!active) {
      startGravity(true);
      return;
    }
    fireHaptic(2);
    var rotOk = boolPref("allowsRotation", true);
    function popGroup(itemB, list) {
      if (!itemB || !list.length) return;
      for (var i = 0; i < list.length; i++) {
        var iv = list[i].view;
        var vx = (Math.random() - 0.5) * 580;
        var vy = -(Math.random() * 540 + 420);
        var om = (Math.random() - 0.5) * 9.0;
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
    popGroup(pageItem, savedPageIcons);
    popGroup(dockItem, savedDockIcons);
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
          ax.setDuration_(0.50);
          l.addAnimation_forKey_(ax, "gbSnapX");

          var ay = SA.animationWithKeyPath_("transform.translation.y");
          ay.setFromValue_(NSNum.numberWithDouble_(dy));
          ay.setToValue_(NSNum.numberWithDouble_(0.0));
          if (hasSel(ay, "setStiffness:")) ay.setStiffness_(300.0);
          if (hasSel(ay, "setDamping:")) ay.setDamping_(23.0);
          if (hasSel(ay, "setMass:")) ay.setMass_(1.0);
          ay.setDuration_(0.50);
          l.addAnimation_forKey_(ay, "gbSnapY");

          var ar = SA.animationWithKeyPath_("transform.rotation.z");
          ar.setFromValue_(NSNum.numberWithDouble_(ang));
          ar.setToValue_(NSNum.numberWithDouble_(0.0));
          if (hasSel(ar, "setStiffness:")) ar.setStiffness_(300.0);
          if (hasSel(ar, "setDamping:")) ar.setDamping_(23.0);
          if (hasSel(ar, "setMass:")) ar.setMass_(1.0);
          ar.setDuration_(0.50);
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

    if (wasActive && animated) fireHaptic(0);
    updatePillUI();
    if (wasActive) log(TAG + " OFF (animated=" + !!animated + ")");
  }

  // ---- Liquid Glass Floating Control Pill ----
  function makeLiquidGlassView(frame, radius) {
    var box = cls("UIView").alloc().initWithFrame_(frame);
    box.setBackgroundColor_(rgba(0, 0, 0, 0));
    safe(function () {
      var l = box.layer();
      l.setCornerRadius_(radius);
      l.setMasksToBounds_(true);
      if (hasSel(l, "setCornerCurve:")) l.setCornerCurve_("continuous");
    });
    var ok = false;
    safe(function () {
      var G = cls("UIGlassEffect");
      if (!G) return;
      var eff = hasSel(G, "effectWithStyle:") ? G.effectWithStyle_(1) : G.alloc().init();
      if (!eff) return;
      if (hasSel(eff, "setInteractive:")) safe(function () { eff.setInteractive_(true); });
      if (hasSel(eff, "setTintColor:")) safe(function () { eff.setTintColor_(rgba(0.10, 0.11, 0.15, 0.42)); });
      var vev = cls("UIVisualEffectView").alloc().initWithEffect_(eff);
      vev.setFrame_([0, 0, frame[2], frame[3]]);
      vev.setAutoresizingMask_(18);
      vev.setUserInteractionEnabled_(false);
      box.addSubview_(vev);
      ok = true;
    });
    if (!ok) {
      box.setBackgroundColor_(rgba(0.12, 0.13, 0.17, 0.85));
    }
    safe(function () {
      var l = box.layer();
      l.setBorderWidth_(0.75);
      l.setBorderColor_(rgba(1, 1, 1, 0.25).CGColor());
    });
    return box;
  }

  function makePillBtn(frame, title, iconName, tag) {
    var b = cls("UIButton").buttonWithType_(0);
    b.setFrame_(frame);
    b.setTag_(tag);
    b.addTarget_action_forControlEvents_(b, "layoutIfNeeded", 64);
    b.setTitle_forState_(title, 0);
    b.setTitleColor_forState_(rgba(1, 1, 1, 0.96), 0);
    b.setTitleColor_forState_(rgba(1, 1, 1, 0.55), 1);
    safe(function () { b.titleLabel().setFont_(sysFont(12.5, true)); });
    var img = sfImage(iconName, 12.5);
    if (img) {
      safe(function () {
        b.setImage_forState_(img, 0);
        b.setTintColor_(rgba(1, 1, 1, 0.96));
      });
    }
    return b;
  }

  function createPillIfNeeded() {
    if (pillWin && pillHost) return true;
    var scr = getScreenSize();
    var w = 82, h = 32;
    var x = scr[0] - w - 14, y = 60;

    var sc = getActiveWindowScene();
    var win = null;
    if (sc) win = safe(function () { return cls("UIWindow").alloc().initWithWindowScene_(sc); }, null);
    if (!win) win = safe(function () { return cls("UIWindow").alloc().initWithFrame_([x, y, w, h]); }, null);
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

    btnDrop = makePillBtn([0, 0, w, h], " Drop", "arrow.down.circle.fill", BTN_DROP);
    host.addSubview_(btnDrop);

    btnPop = makePillBtn([0, 0, 72, h], " Pop", "sparkles", BTN_POP);
    btnPop.setHidden_(true);
    host.addSubview_(btnPop);

    btnDivider = cls("UIView").alloc().initWithFrame_([72, 8, 0.75, h - 16]);
    btnDivider.setBackgroundColor_(rgba(1, 1, 1, 0.24));
    btnDivider.setHidden_(true);
    host.addSubview_(btnDivider);

    btnReset = makePillBtn([73, 0, 79, h], " Reset", "arrow.counterclockwise", BTN_RESET);
    btnReset.setHidden_(true);
    host.addSubview_(btnReset);

    pillWin = win;
    pillHost = host;
    log(TAG + " pill ready (scene=" + (sc ? 1 : 0) + ")");
    return true;
  }

  function updatePillUI() {
    var want = enabled && boolPref("showPill", true) && isHomeScreenVisible();
    if (!want) {
      if (pillWin) {
        safe(function () {
          pillWin.setUserInteractionEnabled_(false);
          pillWin.setHidden_(true);
        });
      }
      return;
    }
    if (!createPillIfNeeded()) return;

    var scr = getScreenSize();
    var h = 32, y = 60;
    var w = active ? 152 : 82;
    var x = scr[0] - w - 14;

    safe(function () {
      pillWin.setFrame_([x, y, w, h]);
      pillHost.setFrame_([0, 0, w, h]);
      if (pillGlass) pillGlass.setFrame_([0, 0, w, h]);
      if (btnDrop) btnDrop.setHidden_(active);
      if (btnPop) btnPop.setHidden_(!active);
      if (btnDivider) btnDivider.setHidden_(!active);
      if (btnReset) btnReset.setHidden_(!active);
      pillWin.setUserInteractionEnabled_(true);
      pillWin.setHidden_(false);
    });
  }

  // ---- Safe SpringBoard Lifecycle Hooks (ZERO UIResponder hooks) ----
  function installHooks() {
    if (hooksInstalled) return;
    hooksInstalled = true;

    // 1. Pill button tap handler (AppData-proven safe hook)
    safe(function () {
      hook("UIControl", "sendAction:to:forEvent:", function (self, orig, action, target, event) {
        var t = safe(function () { return self.tag(); }, 0);
        if (t === BTN_DROP) {
          after(0.01, function () { startGravity(true); });
          return;
        }
        if (t === BTN_POP) {
          after(0.01, function () { popIcons(); });
          return;
        }
        if (t === BTN_RESET) {
          after(0.01, function () { stopGravity(true); });
          return;
        }
        return orig();
      });
    });

    // 2. Home Screen lifecycle & page-scroll hooks (SBRootFolderController)
    if (cls("SBRootFolderController")) {
      safe(function () {
        hook("SBRootFolderController", "viewDidAppear:", function (self, orig, animated) {
          orig();
          after(0.05, function () {
            scrolling = false;
            updatePillUI();
            if (enabled && isAlwaysOn() && !active) {
              startGravity(false);
            }
          });
        });
      });

      safe(function () {
        hook("SBRootFolderController", "viewWillDisappear:", function (self, orig, animated) {
          orig();
          after(0.01, function () {
            if (active) stopGravity(false);
            updatePillUI();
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
            if (enabled && isAlwaysOn() && !active && isHomeScreenVisible()) {
              startGravity(false);
            }
          });
        });
      });
    }
  }

  // ---- Main 15Hz Tilt + Shake + Guard Loop ----
  function startLoop() {
    if (loopStop) return;
    loopStop = every(0.066, function () {
      if (!enabled) return;
      tickCount++;

      var acc = readAccel();

      // Shake handling: Always On => Pop bounce; Shake/Pill => Toggle gravity
      if (acc && detectShake(acc)) {
        if (isAlwaysOn()) {
          if (active) popIcons();
          else if (isHomeScreenVisible()) startGravity(true);
        } else {
          if (active) stopGravity(true);
          else if (isHomeScreenVisible()) startGravity(true);
        }
        return;
      }

      // Update live tilt gravity vector while active
      if (active) {
        var vec = computeGravityVector(acc);
        if (pageGrav) safe(function () { pageGrav.setGravityDirection_(vec); });
        if (dockGrav) safe(function () { dockGrav.setGravityDirection_(vec); });

        // Periodic safety check (~4x/sec) for lock, app launch, or jiggle-edit mode
        if (tickCount % 4 === 0) {
          if (!isHomeScreenVisible() || isRootEditing(activeRoot)) {
            stopGravity(false);
            return;
          }
        }
      } else {
        // Periodic visibility sync & Always-On auto-start (~2x/sec)
        if (tickCount % 8 === 0) {
          updatePillUI();
          if (isAlwaysOn() && !scrolling && isHomeScreenVisible()) {
            startGravity(false);
          }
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

  function scheduleRestartIfNeeded() {
    if (pendingRestart) return;
    pendingRestart = true;
    after(0.15, function () {
      pendingRestart = false;
      if (enabled && isAlwaysOn() && isHomeScreenVisible()) {
        startGravity(false);
      }
    });
  }

  // ---- Lifecycle ----
  installHooks();
  startMotion();
  startLoop();

  after(0.35, function () {
    updatePillUI();
    if (enabled && isAlwaysOn() && isHomeScreenVisible()) {
      startGravity(false);
    }
  });

  onPrefChange(function () {
    updatePillUI();
    if (active) {
      applyItemBehaviorPrefs(pageItem);
      applyItemBehaviorPrefs(dockItem);
      // If includeDock or mode changed, cleanly restart gravity with new settings
      var wantDock = boolPref("includeDock", false);
      if ((wantDock && !dockAnim) || (!wantDock && dockAnim)) {
        stopGravity(false);
        scheduleRestartIfNeeded();
      }
    } else if (isAlwaysOn() && isHomeScreenVisible()) {
      startGravity(false);
    }
    log(TAG + " prefs updated (mode=" + strPref("mode", "Always On") + ", dock=" + boolPref("includeDock", false) + ", mag=" + numPref("magnitude", 1.0, 0.1, 3.0) + ")");
  });

  onStop(function () {
    enabled = false;
    stopLoop();
    stopGravity(true);
    stopMotion();
    if (pillWin) {
      safe(function () {
        pillWin.setUserInteractionEnabled_(false);
        pillWin.setHidden_(true);
      });
    }
    log(TAG + " stopped");
  });

  log(TAG + " loaded v2.0.0 (120Hz UIKit Dynamics)");
})();
