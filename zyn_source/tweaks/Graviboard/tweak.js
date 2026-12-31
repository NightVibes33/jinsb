// Graviboard 1.0.0 — Real-time 2D gravity & collision physics for iOS 27 Home Screen icons
// ZYN (NightVibes33/jinsb)
// Never mutates SBIconListModel — transforms only visual SBIconView layers and 120Hz spring-snaps home.

(function () {
  var TAG_LOG = "[Graviboard]";
  var BTN_TAG_DROP = 884101;
  var BTN_TAG_POP = 884102;
  var BTN_TAG_RESET = 884103;
  var PILL_WIN_TAG = 884100;

  var isActive = false;
  var isEnabled = true;
  var bodies = [];
  var activeRoot = null;
  var activeList = null;
  var activeScroll = null;
  var startScrollX = 0;
  var listW = 393;
  var listH = 700;
  var minYBound = 10;
  var maxYBound = 680;
  var padX = 12;

  var physicsStop = null;
  var watcherStop = null;
  var motionMgr = null;
  var motionReady = false;
  var smoothAx = 0;
  var smoothAy = -1;
  var lastShakeMs = 0;
  var lastGuardMs = 0;
  var lastStepMs = 0;

  var pillWindow = null;
  var pillGlass = null;
  var pillDropBtn = null;
  var pillPopBtn = null;
  var pillResetBtn = null;
  var pillDivider = null;
  var buttonHooked = false;
  var motionHooked = false;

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

  function getPref(key, fallback) {
    var v = safe(function () { return pref(key); }, null);
    return (v === null || v === undefined) ? fallback : v;
  }

  function getGravityScale() {
    var g = getPref("gravity", "Earth");
    if (g === "Moon") return 420;
    if (g === "Heavy") return 2100;
    return 1200;
  }

  function getRestitution() {
    var b = getPref("bounce", "Medium");
    if (b === "Low") return 0.28;
    if (b === "Super Bouncy") return 0.82;
    return 0.56;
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
    if (weight === "med") return safe(function () { return UF.systemFontOfSize_weight_(size, 0.12); }, UF.systemFontOfSize_(size));
    return UF.systemFontOfSize_(size);
  }

  function sfImage(name, size) {
    return safe(function () {
      var UIImg = cls("UIImage");
      var Cfg = cls("UIImageSymbolConfiguration");
      if (Cfg && hasSel(Cfg, "configurationWithPointSize_weight:")) {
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
      if (hasSel(eff, "setTintColor:")) safe(function () { eff.setTintColor_(rgba(0.10, 0.11, 0.14, 0.42)); });
      var vev = cls("UIVisualEffectView").alloc().initWithEffect_(eff);
      vev.setFrame_([0, 0, frame[2], frame[3]]);
      vev.setAutoresizingMask_(18);
      vev.setUserInteractionEnabled_(false);
      container.addSubview_(vev);
      usedGlass = true;
    });
    if (!usedGlass) {
      container.setBackgroundColor_(rgba(0.11, 0.12, 0.15, 0.84));
    }
    safe(function () {
      var l = container.layer();
      l.setBorderWidth_(0.75);
      l.setBorderColor_(rgba(1, 1, 1, 0.24).CGColor());
    });
    return container;
  }

  // ---- Screen / Scene / Home Screen Discovery ----
  function getScreenSize() {
    return safe(function () {
      var b = cls("UIScreen").mainScreen().bounds();
      return [b[2] || 393, b[3] || 852];
    }, [393, 852]);
  }

  function findActiveScene() {
    return safe(function () {
      var app = cls("UIApplication").sharedApplication();
      var scenes = app.connectedScenes();
      if (!scenes) return null;
      var arr = hasSel(scenes, "allObjects") ? scenes.allObjects() : scenes;
      var count = arr ? arr.count() : 0;
      var fallback = null;
      for (var i = 0; i < count; i++) {
        var sc = arr.objectAtIndex_(i);
        if (!sc) continue;
        var cname = safe(function () { return String(sc.class()); }, "");
        if (cname.indexOf("WindowScene") >= 0) {
          var st = safe(function () { return sc.activationState(); }, -1);
          if (st === 0) return sc;
          if (!fallback) fallback = sc;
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

  function isHomeScreenVisible() {
    var root = findVisibleRootFolder();
    if (!root) return false;
    // Check if device is locked or cover sheet is up
    var locked = safe(function () {
      var LSM = cls("SBLockScreenManager");
      if (!LSM) return false;
      var mgr = hasSel(LSM, "sharedInstanceIfExists") ? LSM.sharedInstanceIfExists() : LSM.sharedInstance();
      if (!mgr) return false;
      if (hasSel(mgr, "isUILocked") && mgr.isUILocked()) return true;
      if (hasSel(mgr, "isLockScreenVisible") && mgr.isLockScreenVisible()) return true;
      return false;
    }, false);
    if (locked) return false;
    var inApp = safe(function () {
      var app = cls("UIApplication").sharedApplication();
      if (app && hasSel(app, "_accessibilityFrontMostApplication")) {
        return !!app._accessibilityFrontMostApplication();
      }
      return false;
    }, false);
    if (inApp) return false;
    return true;
  }

  function findCurrentIconList(root) {
    if (!root) return null;
    var scroll = safe(function () { return root.scrollView(); }, null);
    var lists = safe(function () { return root.iconListViews(); }, null);
    if (!lists) return null;
    var count = safe(function () { return lists.count(); }, 0);
    if (count === 0) return null;

    var offX = scroll ? safe(function () { return scroll.contentOffset()[0]; }, 0) : 0;
    var best = null;
    var bestDist = 1e9;
    for (var i = 0; i < count; i++) {
      var lv = lists.objectAtIndex_(i);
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

  function collectIconViews(container, out) {
    if (!container) return;
    var subs = safe(function () { return container.subviews(); }, null);
    if (!subs) return;
    var n = safe(function () { return subs.count(); }, 0);
    for (var i = 0; i < n; i++) {
      var v = subs.objectAtIndex_(i);
      if (!v) continue;
      var cname = safe(function () { return String(v.class()); }, "");
      if (cname.indexOf("IconView") >= 0) {
        var hid = safe(function () { return !!v.isHidden(); }, true);
        var alp = safe(function () { return v.alpha(); }, 0);
        var b = safe(function () { return v.bounds(); }, null);
        if (!hid && alp > 0.05 && b && b[2] >= 24 && b[3] >= 24) {
          out.push(v);
        }
      }
    }
  }

  // ---- CoreMotion Accelerometer (Shake + Tilt) ----
  function initMotion() {
    if (motionMgr) return;
    safe(function () {
      var CM = cls("CMMotionManager");
      if (!CM) {
        log(TAG_LOG + " CMMotionManager not available");
        return;
      }
      var m = CM.alloc().init();
      if (!m) return;
      if (hasSel(m, "isAccelerometerAvailable") && !m.isAccelerometerAvailable()) {
        log(TAG_LOG + " accelerometer not available");
        return;
      }
      m.setAccelerometerUpdateInterval_(0.05);
      m.startAccelerometerUpdates();
      motionMgr = m;
      motionReady = true;
      log(TAG_LOG + " CoreMotion accelerometer started");
    });
  }

  function stopMotion() {
    if (!motionMgr) return;
    safe(function () { motionMgr.stopAccelerometerUpdates(); });
    motionMgr = null;
    motionReady = false;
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
    if (!getPref("shake", true)) return false;
    if (!acc) return false;
    var now = Date.now();
    if (now - lastShakeMs < 1400) return false;
    var mag = Math.sqrt(acc[0] * acc[0] + acc[1] * acc[1] + acc[2] * acc[2]);
    if (mag > 2.35) {
      lastShakeMs = now;
      return true;
    }
    return false;
  }

  // ---- Physics Engine ----
  function startGravity() {
    if (isActive || !isEnabled) return;
    var root = findVisibleRootFolder();
    if (!root) {
      log(TAG_LOG + " no visible SBRootFolderView");
      return;
    }
    var editing = safe(function () { return hasSel(root, "isEditing") ? !!root.isEditing() : false; }, false);
    if (editing) return;

    var info = findCurrentIconList(root);
    if (!info || !info.list) {
      log(TAG_LOG + " no active SBIconListView");
      return;
    }

    activeRoot = root;
    activeList = info.list;
    activeScroll = info.scroll;
    startScrollX = info.scrollX;

    var lb = safe(function () { return activeList.bounds(); }, [0, 0, 393, 700]);
    listW = lb[2] > 100 ? lb[2] : 393;
    listH = lb[3] > 200 ? lb[3] : 700;
    minYBound = 6;
    maxYBound = listH - 8;

    var iconViews = [];
    collectIconViews(activeList, iconViews);

    if (getPref("includeDock", false)) {
      var dockList = safe(function () {
        if (hasSel(root, "dockListView")) return root.dockListView();
        if (hasSel(root, "dockIconListView")) return root.dockIconListView();
        return null;
      }, null);
      if (dockList) {
        collectIconViews(dockList, iconViews);
      }
    }

    if (iconViews.length === 0) {
      log(TAG_LOG + " 0 icons found on current page");
      return;
    }

    bodies = [];
    for (var i = 0; i < iconViews.length; i++) {
      var v = iconViews[i];
      // Reset to identity first so center/bounds are clean
      safe(function () {
        v.layer().removeAnimationForKey_("gbResetX");
        v.layer().removeAnimationForKey_("gbResetY");
        v.layer().removeAnimationForKey_("gbResetR");
        v.setTransform_([1, 0, 0, 1, 0, 0]);
      });
      var c = safe(function () { return v.center(); }, [100, 100]);
      var b = safe(function () { return v.bounds(); }, [0, 0, 64, 78]);
      var rad = Math.max(24, Math.min(b[2], b[3]) * 0.44);
      bodies.push({
        view: v,
        ox: c[0],
        oy: c[1],
        r: rad,
        dx: 0,
        dy: 0,
        vx: (Math.random() - 0.5) * 140,
        vy: -Math.random() * 90 - 20,
        angle: 0,
        omega: (Math.random() - 0.5) * 2.4,
        lastDx: 9999,
        lastDy: 9999,
        lastAng: 9999
      });
    }

    isActive = true;
    lastStepMs = Date.now();
    lastGuardMs = lastStepMs;
    fireHaptic(1);
    updatePillUI();
    log(TAG_LOG + " gravity ON (" + bodies.length + " icons, bounds " + Math.round(listW) + "x" + Math.round(listH) + ")");

    if (physicsStop) {
      safe(function () { physicsStop(); });
      physicsStop = null;
    }
    physicsStop = every(0.033, stepPhysics);
  }

  function popIcons() {
    if (!isActive || !bodies.length) return;
    fireHaptic(2);
    for (var i = 0; i < bodies.length; i++) {
      var b = bodies[i];
      b.vx += (Math.random() - 0.5) * 520;
      b.vy = -(Math.random() * 480 + 360);
      b.omega += (Math.random() - 0.5) * 10.0;
    }
  }

  function resetGravity(animated) {
    if (physicsStop) {
      safe(function () { physicsStop(); });
      physicsStop = null;
    }
    var wasActive = isActive;
    isActive = false;

    var SA = animated ? cls("CASpringAnimation") : null;
    var NSNum = animated ? cls("NSNumber") : null;

    for (var i = 0; i < bodies.length; i++) {
      var b = bodies[i];
      var v = b.view;
      if (!v) continue;
      safe(function () {
        v.setTransform_([1, 0, 0, 1, 0, 0]);
        if (animated && SA && NSNum) {
          var l = v.layer();
          var ax = SA.animationWithKeyPath_("transform.translation.x");
          ax.setFromValue_(NSNum.numberWithDouble_(b.dx));
          ax.setToValue_(NSNum.numberWithDouble_(0.0));
          if (hasSel(ax, "setStiffness:")) ax.setStiffness_(290.0);
          if (hasSel(ax, "setDamping:")) ax.setDamping_(22.0);
          if (hasSel(ax, "setMass:")) ax.setMass_(1.0);
          ax.setDuration_(0.55);
          l.addAnimation_forKey_(ax, "gbResetX");

          var ay = SA.animationWithKeyPath_("transform.translation.y");
          ay.setFromValue_(NSNum.numberWithDouble_(b.dy));
          ay.setToValue_(NSNum.numberWithDouble_(0.0));
          if (hasSel(ay, "setStiffness:")) ay.setStiffness_(290.0);
          if (hasSel(ay, "setDamping:")) ay.setDamping_(22.0);
          if (hasSel(ay, "setMass:")) ay.setMass_(1.0);
          ay.setDuration_(0.55);
          l.addAnimation_forKey_(ay, "gbResetY");

          var ar = SA.animationWithKeyPath_("transform.rotation.z");
          ar.setFromValue_(NSNum.numberWithDouble_(b.angle));
          ar.setToValue_(NSNum.numberWithDouble_(0.0));
          if (hasSel(ar, "setStiffness:")) ar.setStiffness_(290.0);
          if (hasSel(ar, "setDamping:")) ar.setDamping_(22.0);
          if (hasSel(ar, "setMass:")) ar.setMass_(1.0);
          ar.setDuration_(0.55);
          l.addAnimation_forKey_(ar, "gbResetR");
        }
      });
    }

    bodies = [];
    activeRoot = null;
    activeList = null;
    activeScroll = null;

    if (wasActive && animated) fireHaptic(0);
    updatePillUI();
    if (wasActive) log(TAG_LOG + " gravity OFF (reset animated=" + !!animated + ")");
  }

  function stepPhysics() {
    if (!isActive || !bodies.length) return;
    var now = Date.now();
    var rawDt = (now - lastStepMs) / 1000.0;
    lastStepMs = now;
    if (rawDt <= 0 || rawDt > 0.08) rawDt = 0.033;

    // Periodic auto-reset guard (every 220ms)
    if (now - lastGuardMs > 220) {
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

    // Accelerometer: shake check + live tilt gravity
    var G = getGravityScale();
    var gx = 0;
    var gy = G;
    var acc = readAcceleration();
    if (acc) {
      if (checkShake(acc)) {
        resetGravity(true);
        return;
      }
      if (getPref("tilt", true)) {
        smoothAx = smoothAx * 0.62 + acc[0] * 0.38;
        smoothAy = smoothAy * 0.62 + acc[1] * 0.38;
        gx = smoothAx * G;
        gy = -smoothAy * G;
        // If phone is flat on a desk, keep gentle downward pull so icons don't freeze mid-air
        if (Math.sqrt(smoothAx * smoothAx + smoothAy * smoothAy) < 0.16) {
          gy += 0.35 * G;
        }
      }
    }

    var e = getRestitution();
    var subSteps = 2;
    var dt = rawDt / subSteps;
    var n = bodies.length;
    var damping = 0.996;
    var angDamp = 0.985;

    for (var s = 0; s < subSteps; s++) {
      // 1. Integrate velocities & positions
      for (var i = 0; i < n; i++) {
        var b = bodies[i];
        b.vx = (b.vx + gx * dt) * damping;
        b.vy = (b.vy + gy * dt) * damping;
        b.omega *= angDamp;

        b.dx += b.vx * dt;
        b.dy += b.vy * dt;
        b.angle += b.omega * dt;

        // World position
        var x = b.ox + b.dx;
        var y = b.oy + b.dy;

        // Wall collisions
        var minX = padX + b.r;
        var maxX = listW - padX - b.r;
        var minY = minYBound + b.r;
        var maxY = maxYBound - b.r;

        if (x < minX) {
          b.dx = minX - b.ox;
          if (b.vx < 0) b.vx = -b.vx * e;
          b.vy *= 0.90;
          b.omega -= b.vy * 0.0025;
        } else if (x > maxX) {
          b.dx = maxX - b.ox;
          if (b.vx > 0) b.vx = -b.vx * e;
          b.vy *= 0.90;
          b.omega += b.vy * 0.0025;
        }

        if (y < minY) {
          b.dy = minY - b.oy;
          if (b.vy < 0) b.vy = -b.vy * e;
          b.vx *= 0.90;
          b.omega += b.vx * 0.0025;
        } else if (y > maxY) {
          b.dy = maxY - b.oy;
          if (b.vy > 0) b.vy = -b.vy * e;
          b.vx *= 0.88;
          b.omega += b.vx * 0.003;
          if (Math.abs(b.vy) < 14) b.vy = 0;
          if (Math.abs(b.vx) < 8) b.vx = 0;
        }
      }

      // 2. Icon-on-icon circle collisions
      for (var i = 0; i < n; i++) {
        var a = bodies[i];
        var ax = a.ox + a.dx;
        var ay = a.oy + a.dy;
        for (var j = i + 1; j < n; j++) {
          var c = bodies[j];
          var cx = c.ox + c.dx;
          var cy = c.oy + c.dy;
          var rx = cx - ax;
          var ry = cy - ay;
          var minDist = a.r + c.r;
          var distSq = rx * rx + ry * ry;
          if (distSq < minDist * minDist) {
            var dist = Math.sqrt(distSq);
            var nx, ny;
            if (dist < 0.001) {
              nx = 1;
              ny = 0;
              dist = 0.001;
            } else {
              nx = rx / dist;
              ny = ry / dist;
            }
            var overlap = (minDist - dist) * 0.52;
            a.dx -= nx * overlap;
            a.dy -= ny * overlap;
            c.dx += nx * overlap;
            c.dy += ny * overlap;
            ax -= nx * overlap;
            ay -= ny * overlap;

            // Relative velocity along normal
            var rvx = c.vx - a.vx;
            var rvy = c.vy - a.vy;
            var velAlongNormal = rvx * nx + rvy * ny;
            if (velAlongNormal < 0) {
              var imp = -(1 + e) * velAlongNormal * 0.5;
              a.vx -= imp * nx;
              a.vy -= imp * ny;
              c.vx += imp * nx;
              c.vy += imp * ny;

              // Tangential spin coupling
              var tx = -ny;
              var ty = nx;
              var tang = rvx * tx + rvy * ty;
              a.omega -= tang * 0.0018;
              c.omega += tang * 0.0018;
            }
          }
        }
      }
    }

    // 3. Push transforms only for bodies that visibly moved
    for (var i = 0; i < n; i++) {
      var b = bodies[i];
      if (
        Math.abs(b.dx - b.lastDx) > 0.35 ||
        Math.abs(b.dy - b.lastDy) > 0.35 ||
        Math.abs(b.angle - b.lastAng) > 0.008
      ) {
        b.lastDx = b.dx;
        b.lastDy = b.dy;
        b.lastAng = b.angle;
        var cs = Math.cos(b.angle);
        var sn = Math.sin(b.angle);
        (function (view, a0, b0, c0, d0, tx0, ty0) {
          safe(function () {
            view.setTransform_([a0, b0, c0, d0, tx0, ty0]);
          });
        })(b.view, cs, sn, -sn, cs, b.dx, b.dy);
      }
    }
  }

  // ---- Floating Liquid Glass Pill (sized strictly to pill bounds — zero screen blocking) ----
  function ensureButtonHook() {
    if (buttonHooked) return;
    buttonHooked = true;
    safe(function () {
      hook("UIControl", "sendAction:to:forEvent:", function (self, orig, action, target, event) {
        var tag = safe(function () { return self.tag(); }, 0);
        if (tag === BTN_TAG_DROP) {
          startGravity();
          return;
        }
        if (tag === BTN_TAG_POP) {
          popIcons();
          return;
        }
        if (tag === BTN_TAG_RESET) {
          resetGravity(true);
          return;
        }
        return orig();
      });
    });
  }

  function ensureMotionHook() {
    if (motionHooked) return;
    motionHooked = true;
    safe(function () {
      hook("UIWindow", "motionEnded:withEvent:", function (self, orig, motion, event) {
        orig();
        if (motion === 1 && isEnabled && getPref("shake", true)) {
          var now = Date.now();
          if (now - lastShakeMs >= 1200 && isHomeScreenVisible()) {
            lastShakeMs = now;
            if (isActive) resetGravity(true);
            else startGravity();
          }
        }
      });
    });
  }

  function makePillButton(frame, title, iconName, tag) {
    var btn = cls("UIButton").buttonWithType_(0);
    btn.setFrame_(frame);
    btn.setTag_(tag);
    btn.addTarget_action_forControlEvents_(btn, "layoutIfNeeded", 64);
    btn.setTitle_forState_(title, 0);
    btn.setTitleColor_forState_(rgba(1, 1, 1, 0.95), 0);
    btn.setTitleColor_forState_(rgba(1, 1, 1, 0.55), 1);
    safe(function () { btn.titleLabel().setFont_(sysFont(12.5, "semi")); });
    var img = sfImage(iconName, 12.5);
    if (img) {
      safe(function () {
        btn.setImage_forState_(img, 0);
        btn.setTintColor_(rgba(1, 1, 1, 0.95));
        if (hasSel(btn, "setImageEdgeInsets:")) btn.setImageEdgeInsets_([0, -4, 0, 4]);
      });
    }
    return btn;
  }

  function createPillIfNeeded() {
    if (pillWindow) return;
    ensureButtonHook();
    var scr = getScreenSize();
    var sw = scr[0];
    var w = 82;
    var h = 32;
    var x = sw - w - 14;
    var y = 60;

    var scene = findActiveScene();
    var win = null;
    if (scene && hasSel(cls("UIWindow").alloc(), "initWithWindowScene:")) {
      win = cls("UIWindow").alloc().initWithWindowScene_(scene);
    } else {
      win = cls("UIWindow").alloc().initWithFrame_([x, y, w, h]);
    }
    if (!win) return;
    win.setFrame_([x, y, w, h]);
    win.setTag_(PILL_WIN_TAG);
    win.setWindowLevel_(1050);
    win.setBackgroundColor_(cls("UIColor").clearColor());
    safe(function () { win.setClipsToBounds_(false); });

    var vc = cls("UIViewController").alloc().init();
    var rv = vc.view();
    rv.setFrame_([0, 0, w, h]);
    rv.setBackgroundColor_(cls("UIColor").clearColor());
    win.setRootViewController_(vc);

    pillGlass = makeLiquidGlassView([0, 0, w, h], h / 2);
    pillGlass.setAutoresizingMask_(18);
    rv.addSubview_(pillGlass);

    pillDropBtn = makePillButton([0, 0, w, h], " Drop", "arrow.down.circle.fill", BTN_TAG_DROP);
    rv.addSubview_(pillDropBtn);

    pillPopBtn = makePillButton([0, 0, 72, h], " Pop", "sparkles", BTN_TAG_POP);
    pillPopBtn.setHidden_(true);
    rv.addSubview_(pillPopBtn);

    pillDivider = cls("UIView").alloc().initWithFrame_([72, 8, 0.75, h - 16]);
    pillDivider.setBackgroundColor_(rgba(1, 1, 1, 0.22));
    pillDivider.setHidden_(true);
    rv.addSubview_(pillDivider);

    pillResetBtn = makePillButton([73, 0, 79, h], " Reset", "arrow.counterclockwise", BTN_TAG_RESET);
    pillResetBtn.setHidden_(true);
    rv.addSubview_(pillResetBtn);

    pillWindow = win;
    updatePillUI();
  }

  function destroyPill() {
    if (!pillWindow) return;
    safe(function () {
      pillWindow.setUserInteractionEnabled_(false);
      pillWindow.setHidden_(true);
      pillWindow.setFrame_([0, 0, 0, 0]);
      pillWindow.setRootViewController_(null);
    });
    pillWindow = null;
    pillGlass = null;
    pillDropBtn = null;
    pillPopBtn = null;
    pillResetBtn = null;
    pillDivider = null;
  }

  function updatePillUI() {
    var shouldShow = isEnabled && (isActive || getPref("showPill", true)) && isHomeScreenVisible();
    if (!shouldShow) {
      if (pillWindow) {
        safe(function () {
          pillWindow.setHidden_(true);
          pillWindow.setUserInteractionEnabled_(false);
        });
      }
      return;
    }

    createPillIfNeeded();
    if (!pillWindow) return;

    var scr = getScreenSize();
    var sw = scr[0];
    var h = 32;
    var y = 60;
    var w = isActive ? 152 : 82;
    var x = sw - w - 14;

    safe(function () {
      pillWindow.setFrame_([x, y, w, h]);
      var rv = pillWindow.rootViewController().view();
      rv.setFrame_([0, 0, w, h]);
      if (pillGlass) pillGlass.setFrame_([0, 0, w, h]);
      if (pillDropBtn) pillDropBtn.setHidden_(isActive);
      if (pillPopBtn) pillPopBtn.setHidden_(!isActive);
      if (pillDivider) pillDivider.setHidden_(!isActive);
      if (pillResetBtn) pillResetBtn.setHidden_(!isActive);
      pillWindow.setUserInteractionEnabled_(true);
      pillWindow.setHidden_(false);
    });
  }

  // ---- Idle Watcher (5Hz shake check + pill visibility sync) ----
  function startWatcher() {
    if (watcherStop) return;
    var tickCount = 0;
    watcherStop = every(0.18, function () {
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
  initMotion();
  startWatcher();
  after(0.6, function () { updatePillUI(); });

  onPrefs(function () {
    updatePillUI();
    log(TAG_LOG + " prefs updated (shake=" + getPref("shake", true) + ", tilt=" + getPref("tilt", true) + ", gravity=" + getPref("gravity", "Earth") + ", bounce=" + getPref("bounce", "Medium") + ")");
  });

  onSwitch(function (on) {
    isEnabled = !!on;
    if (!isEnabled) {
      resetGravity(true);
      stopWatcher();
      stopMotion();
      destroyPill();
      log(TAG_LOG + " disabled");
    } else {
      initMotion();
      startWatcher();
      after(0.3, function () { updatePillUI(); });
      log(TAG_LOG + " enabled");
    }
  });

  log(TAG_LOG + " loaded v1.0.0");
})();
