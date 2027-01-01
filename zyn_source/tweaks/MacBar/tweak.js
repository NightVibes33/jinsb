// MacBar 2.0.0 — Port of BesiktasliSeba/MacStatusBarAndDock SpringBoard modules for jinsb (iOS 27+)
// Architecture ported directly from:
//  - statusbar/StatusBar.x & MSBDMenuWindow.x: edge-to-edge y=0 Mac menu bar replacing stock status bar
//    (wraps cleanly around the Dynamic Island on iPhone like a MacBook Pro notch) + compact macOS menus + Force Quit
//  - common/DockStyle.h & dock/DockStyle.m: true Mac OS X 10.5–10.9 Glass Shelf (3D trapezoid + bright lip +
//    glowing blue-white open-app lights) & 10.10–10.15 Frosted (6pt corners + blur + 0.5pt border)
//  - dock/RunningIndicator.m: real SBApplicationController.sharedInstance().runningApplications() dots

(function () {
  var VER = "2.0.0";
  var TAG_BASE = 775100;
  var TAG_MAX = 775980;
  var DOT_TAG = 775990;
  var SHELF_TAG = 775991;

  var enabled = true;
  var barWindow = null;
  var barHost = null;
  var barBgView = null;
  var popWindow = null;
  var popHost = null;
  var activePopover = null;
  var activePopoverKind = "";

  var barHandlers = {};
  var popHandlers = {};
  var nextTag = TAG_BASE;
  var uiControlHooked = false;

  var appNameLbl = null;
  var clockLbl = null;
  var battLbl = null;
  var currentFrontApp = "Finder";
  var barRect = [0, 0, 393, 54];
  var screenW = 393;
  var screenH = 852;
  var tickGen = 0;
  var barAutoHidden = false;
  var autoHideGen = 0;

  function safe(fn, fb) {
    try {
      var r = fn();
      return r === undefined ? fb : r;
    } catch (e) {
      return fb;
    }
  }

  function hasSel(obj, sel) {
    if (!obj) return false;
    return safe(function () { return !!obj.respondsToSelector_(sel); }, false);
  }

  function strVal(v) {
    if (v === null || v === undefined) return "";
    if (typeof v === "string") return v;
    if (typeof v === "number" || typeof v === "boolean") return String(v);
    return safe(function () { return String(v.description()); }, "");
  }

  function numVal(v) {
    if (v === null || v === undefined) return 0;
    if (typeof v === "number") return isNaN(v) ? 0 : v;
    return safe(function () { return Number(v.doubleValue()) || 0; }, 0);
  }

  function floatPref(key, defVal) {
    var v = parseFloat(strVal(pref(key, String(defVal))));
    return isNaN(v) ? defVal : v;
  }

  function arrLen(arr) {
    if (!arr) return 0;
    if (Array.isArray(arr)) return arr.length;
    return safe(function () { return numVal(arr.count()); }, 0);
  }

  function arrAt(arr, i) {
    if (!arr) return null;
    if (Array.isArray(arr)) return arr[i];
    return safe(function () { return arr.objectAtIndex_(i); }, null);
  }

  function rgba(r, g, b, a) {
    return cls("UIColor").colorWithRed_green_blue_alpha_(r, g, b, a);
  }

  function font(sz, kind) {
    var UIFont = cls("UIFont");
    if (kind === "bold") return UIFont.boldSystemFontOfSize_(sz);
    if (kind === "semi") return safe(function () { return UIFont.systemFontOfSize_weight_(sz, 0.3); }, UIFont.boldSystemFontOfSize_(sz));
    if (kind === "med") return safe(function () { return UIFont.systemFontOfSize_weight_(sz, 0.23); }, UIFont.systemFontOfSize_(sz));
    if (kind === "tab") return safe(function () { return UIFont.monospacedDigitSystemFontOfSize_weight_(sz, 0.23); }, UIFont.systemFontOfSize_(sz));
    return UIFont.systemFontOfSize_(sz);
  }

  function symImage(names, ptSize, weight) {
    var UIImage = cls("UIImage");
    if (!UIImage) return null;
    var cfg = null;
    if (ptSize && cls("UIImageSymbolConfiguration")) {
      cfg = safe(function () {
        return cls("UIImageSymbolConfiguration").configurationWithPointSize_weight_(ptSize, weight || 5);
      }, null);
    }
    for (var i = 0; i < names.length; i++) {
      var img = safe(function () {
        if (cfg && hasSel(UIImage, "systemImageNamed:withConfiguration:")) {
          return UIImage.systemImageNamed_withConfiguration_(names[i], cfg);
        }
        return UIImage.systemImageNamed_(names[i]);
      }, null);
      if (img) return safe(function () { return img.imageWithRenderingMode_(2); }, img);
    }
    return null;
  }

  function applyRadius(view, radius) {
    safe(function () {
      var l = view.layer();
      l.setCornerRadius_(radius);
      if (radius > 0 && hasSel(l, "setCornerCurve:")) l.setCornerCurve_("continuous");
      view.setClipsToBounds_(radius > 0);
    });
  }

  function setBorder(view, width, color) {
    safe(function () {
      var l = view.layer();
      l.setBorderWidth_(width);
      l.setBorderColor_(color.CGColor());
    });
  }

  function makeBlurSurface(frame, radius, blurStyle, tintCol, borderCol, borderW) {
    var box = cls("UIView").alloc().initWithFrame_(frame);
    applyRadius(box, radius);
    var usedBlur = false;
    safe(function () {
      var eff = cls("UIBlurEffect").effectWithStyle_(blurStyle);
      if (!eff) return;
      var vev = cls("UIVisualEffectView").alloc().initWithEffect_(eff);
      vev.setFrame_([0, 0, frame[2], frame[3]]);
      vev.setUserInteractionEnabled_(false);
      box.addSubview_(vev);
      usedBlur = true;
    });
    if (tintCol) {
      var tv = cls("UIView").alloc().initWithFrame_([0, 0, frame[2], frame[3]]);
      tv.setBackgroundColor_(tintCol);
      tv.setUserInteractionEnabled_(false);
      box.addSubview_(tv);
    } else if (!usedBlur) {
      box.setBackgroundColor_(rgba(0.10, 0.10, 0.12, 0.88));
    }
    if (borderCol && borderW > 0) setBorder(box, borderW, borderCol);
    return box;
  }

  function makeLabel(frame, text, fnt, col, align) {
    var lbl = cls("UILabel").alloc().initWithFrame_(frame);
    lbl.setText_(text || "");
    lbl.setFont_(fnt);
    lbl.setTextColor_(col);
    lbl.setTextAlignment_(align || 0);
    lbl.setNumberOfLines_(1);
    return lbl;
  }

  function ensureUIControlHook() {
    if (uiControlHooked) return;
    uiControlHooked = true;
    if (cls("UIControl")) {
      hook("UIControl", "sendAction:to:forEvent:", function (self, orig, action, target, event) {
        if (enabled) {
          var t = safe(function () { return self.tag(); }, 0);
          if (t >= TAG_BASE && t < TAG_MAX) {
            var fn = popHandlers[t] || barHandlers[t];
            if (fn) {
              fn();
              return;
            }
          }
        }
        orig();
      });
    }
  }

  function regTap(ctrl, map, fn) {
    var t = nextTag++;
    if (nextTag >= TAG_MAX) nextTag = TAG_BASE + 1;
    map[t] = fn;
    ctrl.setTag_(t);
    ctrl.addTarget_action_forControlEvents_(ctrl, "layoutIfNeeded", 64);
    return t;
  }

  function fireHaptic() {
    safe(function () {
      var Gen = cls("UIImpactFeedbackGenerator");
      if (!Gen) return;
      Gen.alloc().initWithStyle_(0).impactOccurred();
    });
  }

  function getActiveWindowScene() {
    var app = safe(function () { return cls("UIApplication").sharedApplication(); }, null);
    if (!app) return null;
    var scenes = safe(function () {
      var cs = app.connectedScenes();
      if (!cs) return [];
      if (Array.isArray(cs)) return cs;
      if (hasSel(cs, "allObjects")) return cs.allObjects();
      return [];
    }, []);
    var fallback = null;
    var n = arrLen(scenes);
    for (var i = 0; i < n; i++) {
      var sc = arrAt(scenes, i);
      if (!sc) continue;
      if (hasSel(sc, "windows")) {
        if (!fallback) fallback = sc;
        if (safe(function () { return numVal(sc.activationState()); }, -1) === 0) return sc;
      }
    }
    return fallback;
  }

  function getScreenSize() {
    var b = safe(function () { return cls("UIScreen").mainScreen().bounds(); }, null);
    if (b && b.length >= 4 && Number(b[2]) > 0 && Number(b[3]) > 0) {
      screenW = Number(b[2]);
      screenH = Number(b[3]);
    }
  }

  function isDeviceLocked() {
    return safe(function () {
      var mgr = cls("SBLockScreenManager");
      if (mgr && hasSel(mgr, "sharedInstance")) {
        var inst = mgr.sharedInstance();
        if (inst && hasSel(inst, "isUILocked")) return !!inst.isUILocked();
      }
      return false;
    }, false);
  }

  // ---- Real Running Applications (from dock/RunningIndicator.m) ----
  function getRunningAppsList() {
    return safe(function () {
      var ctrlCls = cls("SBApplicationController");
      if (!ctrlCls || !hasSel(ctrlCls, "sharedInstance")) return [];
      var ctrl = ctrlCls.sharedInstance();
      if (!ctrl || !hasSel(ctrl, "runningApplications")) return [];
      var arr = ctrl.runningApplications();
      var n = arrLen(arr);
      var out = [];
      for (var i = 0; i < n; i++) {
        var app = arrAt(arr, i);
        if (!app) continue;
        var bid = hasSel(app, "bundleIdentifier") ? strVal(app.bundleIdentifier()) : "";
        var name = hasSel(app, "displayName") ? strVal(app.displayName()) : bid;
        if (bid) out.push({ bid: bid, name: name || bid, app: app });
      }
      return out;
    }, []);
  }

  function getRunningBundleSet() {
    var list = getRunningAppsList();
    var map = {};
    for (var i = 0; i < list.length; i++) map[list[i].bid] = true;
    return map;
  }

  // ---- System Actions ----
  function openApp(bid, fallbackUrl) {
    var ok = safe(function () {
      var ws = cls("LSApplicationWorkspace").defaultWorkspace();
      if (ws && hasSel(ws, "openApplicationWithBundleID:")) {
        return !!ws.openApplicationWithBundleID_(bid);
      }
      return false;
    }, false);
    if (!ok && fallbackUrl) {
      safe(function () {
        var u = cls("NSURL").URLWithString_(fallbackUrl);
        if (u) cls("UIApplication").sharedApplication().openURL_(u);
      });
    }
  }

  function forceQuitApp(appObj) {
    safe(function () {
      if (!appObj) return;
      if (hasSel(appObj, "processState")) {
        var ps = appObj.processState();
        var pid = ps && hasSel(ps, "pid") ? numVal(ps.pid()) : 0;
        if (pid > 0) {
          var sys = cls("FBSystemService");
          if (sys && hasSel(sys, "sharedInstance")) {
            var inst = sys.sharedInstance();
            var bid = hasSel(appObj, "bundleIdentifier") ? strVal(appObj.bundleIdentifier()) : "";
            if (bid && inst && hasSel(inst, "terminateApplication:forReason:andReport:withDescription:")) {
              inst.terminateApplication_forReason_andReport_withDescription_(bid, 5, false, "MacBar Force Quit");
              return;
            }
          }
        }
      }
    });
  }

  function lockDevice() {
    safe(function () {
      var sb = cls("UIApplication").sharedApplication();
      if (hasSel(sb, "_simulateLockButtonPress")) sb._simulateLockButtonPress();
    });
  }

  function triggerSpotlight() {
    var ok = safe(function () {
      var ic = cls("SBIconController");
      if (!ic || !hasSel(ic, "sharedInstance")) return false;
      var inst = ic.sharedInstance();
      if (inst && hasSel(inst, "presentSpotlightFromSource:")) {
        inst.presentSpotlightFromSource_(0);
        return true;
      }
      return false;
    }, false);
    if (!ok) openPopover("go");
  }

  function readFrontAppName() {
    return safe(function () {
      var sb = cls("UIApplication").sharedApplication();
      if (sb && hasSel(sb, "_accessibilityFrontMostApplication")) {
        var app = sb._accessibilityFrontMostApplication();
        if (app && hasSel(app, "displayName")) {
          var dn = strVal(app.displayName());
          if (dn && dn !== "(null)") return dn;
        }
      }
      return "Finder";
    }, "Finder");
  }

  function readBattery() {
    return safe(function () {
      var d = cls("UIDevice").currentDevice();
      if (hasSel(d, "setBatteryMonitoringEnabled:")) d.setBatteryMonitoringEnabled_(true);
      var lv = numVal(d.batteryLevel());
      var st = numVal(d.batteryState());
      return { pct: lv >= 0 ? Math.round(lv * 100) : -1, charging: st === 2 || st === 3 };
    }, { pct: -1, charging: false });
  }

  function formatClock(showSec, compact) {
    var now = new Date();
    var days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    var months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    var h = now.getHours();
    var ampm = h >= 12 ? "PM" : "AM";
    var h12 = h % 12;
    if (h12 === 0) h12 = 12;
    var m = now.getMinutes();
    var s = now.getSeconds();
    var mm = m < 10 ? "0" + m : "" + m;
    var ss = s < 10 ? "0" + s : "" + s;
    if (compact) return h12 + ":" + mm + (showSec ? ":" + ss : "");
    var t = h12 + ":" + mm + (showSec ? ":" + ss : "") + " " + ampm;
    return days[now.getDay()] + " " + months[now.getMonth()] + " " + now.getDate() + "  " + t;
  }

  // ---- Popover Window (macOS compact menus + About + Force Quit) ----
  function ensurePopWindow() {
    if (popWindow && popHost) return true;
    var scene = getActiveWindowScene();
    var win = scene ? safe(function () { return cls("UIWindow").alloc().initWithWindowScene_(scene); }, null) : null;
    if (!win) win = cls("UIWindow").alloc().initWithFrame_([0, 0, screenW, screenH]);
    if (!win) return false;
    win.setFrame_([0, 0, screenW, screenH]);
    win.setBackgroundColor_(rgba(0, 0, 0, 0));
    win.setWindowLevel_(2010);
    var vc = cls("UIViewController").alloc().init();
    var host = vc.view();
    host.setFrame_([0, 0, screenW, screenH]);
    host.setBackgroundColor_(rgba(0, 0, 0, 0));
    win.setRootViewController_(vc);
    win.setHidden_(true);
    whenGone(win, "setHidden:", 1);
    popWindow = win;
    popHost = host;
    return true;
  }

  function dismissPopover() {
    popHandlers = {};
    activePopoverKind = "";
    if (activePopover) {
      safe(function () { activePopover.removeFromSuperview(); });
      activePopover = null;
    }
    if (popWindow) {
      safe(function () { popWindow.setUserInteractionEnabled_(false); });
      safe(function () { popWindow.setHidden_(true); });
      safe(function () { popWindow.setFrame_([0, 0, 0, 0]); });
    }
  }

  function buildMacMenu(x, y, w, items) {
    var rowH = 28;
    var sepH = 9;
    var padY = 5;
    var totalH = padY * 2;
    for (var i = 0; i < items.length; i++) totalH += items[i].sep ? sepH : rowH;
    if (x + w > screenW - 8) x = screenW - w - 8;
    if (x < 8) x = 8;

    // Authentic macOS popover: system thin dark material, 10pt corners, 0.5pt hairline border
    var card = makeBlurSurface([x, y, w, totalH], 10, 18, rgba(0.14, 0.14, 0.16, 0.55), rgba(1, 1, 1, 0.18), 0.5);
    var textCol = rgba(1, 1, 1, 0.95);
    var subCol = rgba(0.75, 0.77, 0.82, 0.82);

    var cy = padY;
    for (var j = 0; j < items.length; j++) {
      var it = items[j];
      if (it.sep) {
        var line = cls("UIView").alloc().initWithFrame_([10, cy + 4, w - 20, 0.5]);
        line.setBackgroundColor_(rgba(1, 1, 1, 0.14));
        card.addSubview_(line);
        cy += sepH;
        continue;
      }
      var btn = cls("UIButton").alloc().initWithFrame_([5, cy, w - 10, rowH]);
      applyRadius(btn, 5);
      var lx = 9;
      if (it.sym) {
        var ic = symImage([it.sym], 12.5, 4);
        if (ic) {
          var iv = cls("UIImageView").alloc().initWithFrame_([8, 7, 14, 14]);
          iv.setImage_(ic);
          iv.setTintColor_(textCol);
          iv.setContentMode_(1);
          iv.setUserInteractionEnabled_(false);
          btn.addSubview_(iv);
          lx = 28;
        }
      }
      var lbl = makeLabel([lx, 0, w - lx - 14, rowH], it.title, font(13, it.bold ? "semi" : "reg"), textCol, 0);
      lbl.setUserInteractionEnabled_(false);
      btn.addSubview_(lbl);
      if (it.right) {
        var rl = makeLabel([w - 92, 0, 74, rowH], it.right, font(11.5, "reg"), subCol, 2);
        rl.setUserInteractionEnabled_(false);
        btn.addSubview_(rl);
      }
      if (it.onTap) {
        (function (fn) {
          regTap(btn, popHandlers, function () {
            fireHaptic();
            dismissPopover();
            fn();
          });
        })(it.onTap);
      }
      card.addSubview_(btn);
      cy += rowH;
    }
    return card;
  }

  function showAboutModal() {
    if (!ensurePopWindow()) return;
    dismissPopover();
    activePopoverKind = "about";
    var classic = strVal(pref("aboutWindowStyle", "Modern")) === "Classic";

    popWindow.setFrame_([0, 0, screenW, screenH]);
    popWindow.setHidden_(false);
    popWindow.setUserInteractionEnabled_(true);
    popHost.setFrame_([0, 0, screenW, screenH]);

    var root = cls("UIView").alloc().initWithFrame_([0, 0, screenW, screenH]);
    var scrim = cls("UIButton").alloc().initWithFrame_([0, 0, screenW, screenH]);
    scrim.setBackgroundColor_(rgba(0, 0, 0, 0.28));
    regTap(scrim, popHandlers, function () { dismissPopover(); });
    root.addSubview_(scrim);

    var isPad = screenW >= 600;
    var modelTitle = isPad ? "iPad" : "iPhone";
    var batt = readBattery();
    var battText = batt.pct >= 0 ? (batt.pct + "%" + (batt.charging ? " (Charging)" : "")) : "Unknown";

    var cardW = classic ? Math.min(346, screenW - 24) : Math.min(280, screenW - 44);
    var cardH = classic ? 178 : 244;
    var cx = Math.round((screenW - cardW) / 2);
    var cy = Math.round((screenH - cardH) / 2);
    var card = makeBlurSurface([cx, cy, cardW, cardH], 14, 18, rgba(0.14, 0.14, 0.16, 0.62), rgba(1, 1, 1, 0.20), 0.5);
    var textCol = rgba(1, 1, 1, 0.96);
    var subCol = rgba(0.76, 0.78, 0.84, 0.82);

    var lights = [
      { col: rgba(1.0, 0.37, 0.34, 1.0), close: true },
      { col: rgba(1.0, 0.74, 0.18, 1.0), close: false },
      { col: rgba(0.16, 0.79, 0.25, 1.0), close: false }
    ];
    for (var i = 0; i < lights.length; i++) {
      var dot = cls("UIButton").alloc().initWithFrame_([12 + i * 18, 12, 12, 12]);
      dot.setBackgroundColor_(lights[i].col);
      applyRadius(dot, 6);
      if (lights[i].close) regTap(dot, popHandlers, function () { fireHaptic(); dismissPopover(); });
      card.addSubview_(dot);
    }

    var devImg = symImage([isPad ? "ipad" : "iphone"], classic ? 42 : 36, 3);
    if (classic) {
      if (devImg) {
        var ivc = cls("UIImageView").alloc().initWithFrame_([24, 52, 68, 68]);
        ivc.setImage_(devImg);
        ivc.setTintColor_(textCol);
        ivc.setContentMode_(1);
        card.addSubview_(ivc);
      }
      card.addSubview_(makeLabel([110, 38, cardW - 124, 24], "iOS " + strVal(device.system), font(18, "bold"), textCol, 0));
      card.addSubview_(makeLabel([110, 62, cardW - 124, 16], modelTitle + " (" + strVal(device.model) + ")", font(12, "med"), subCol, 0));
      card.addSubview_(makeLabel([110, 90, cardW - 124, 18], "Display: " + Math.round(screenW) + " × " + Math.round(screenH) + " pt", font(12, "reg"), textCol, 0));
      card.addSubview_(makeLabel([110, 112, cardW - 124, 18], "Battery: " + battText, font(12, "reg"), textCol, 0));
      card.addSubview_(makeLabel([110, 134, cardW - 124, 18], "Active: " + currentFrontApp, font(12, "reg"), textCol, 0));
    } else {
      if (devImg) {
        var ivm = cls("UIImageView").alloc().initWithFrame_([Math.round((cardW - 44) / 2), 34, 44, 44]);
        ivm.setImage_(devImg);
        ivm.setTintColor_(textCol);
        ivm.setContentMode_(1);
        card.addSubview_(ivm);
      }
      card.addSubview_(makeLabel([16, 84, cardW - 32, 24], modelTitle, font(19, "bold"), textCol, 1));
      card.addSubview_(makeLabel([16, 108, cardW - 32, 16], "iOS " + strVal(device.system) + "  •  " + strVal(device.model), font(12, "med"), subCol, 1));
      var rows = [
        ["Display", Math.round(screenW) + " × " + Math.round(screenH) + " pt"],
        ["Battery", battText],
        ["Active App", currentFrontApp]
      ];
      var ry = 138;
      for (var r = 0; r < rows.length; r++) {
        card.addSubview_(makeLabel([16, ry, 82, 22], rows[r][0], font(12, "semi"), subCol, 2));
        card.addSubview_(makeLabel([108, ry, cardW - 122, 22], rows[r][1], font(12, "reg"), textCol, 0));
        ry += 24;
      }
    }

    root.addSubview_(card);
    popHost.addSubview_(root);
    activePopover = root;
  }

  function showForceQuitMenu() {
    var running = getRunningAppsList();
    var items = [{ title: "Force Quit Applications", bold: true }, { sep: true }];
    var cap = Math.min(running.length, 8);
    if (cap === 0) {
      items.push({ title: "No running apps detected" });
    } else {
      for (var i = 0; i < cap; i++) {
        (function (entry) {
          items.push({
            title: entry.name,
            right: "Quit",
            onTap: function () {
              forceQuitApp(entry.app);
              after(0.4, function () { styleAllDocks(); });
            }
          });
        })(running[i]);
      }
    }
    if (!ensurePopWindow()) return;
    dismissPopover();
    activePopoverKind = "forcequit";
    popWindow.setFrame_([0, 0, screenW, screenH]);
    popWindow.setHidden_(false);
    popWindow.setUserInteractionEnabled_(true);
    popHost.setFrame_([0, 0, screenW, screenH]);
    var root = cls("UIView").alloc().initWithFrame_([0, 0, screenW, screenH]);
    var scrim = cls("UIButton").alloc().initWithFrame_([0, 0, screenW, screenH]);
    scrim.setBackgroundColor_(rgba(0, 0, 0, 0.22));
    regTap(scrim, popHandlers, function () { dismissPopover(); });
    root.addSubview_(scrim);
    root.addSubview_(buildMacMenu(Math.round((screenW - 244) / 2), barRect[3] + 24, 244, items));
    popHost.addSubview_(root);
    activePopover = root;
  }

  function openPopover(kind) {
    if (activePopover && activePopoverKind === kind) {
      dismissPopover();
      return;
    }
    if (!ensurePopWindow()) return;
    dismissPopover();
    activePopoverKind = kind;

    popWindow.setFrame_([0, 0, screenW, screenH]);
    popWindow.setHidden_(false);
    popWindow.setUserInteractionEnabled_(true);
    popHost.setFrame_([0, 0, screenW, screenH]);

    var root = cls("UIView").alloc().initWithFrame_([0, 0, screenW, screenH]);
    var scrim = cls("UIButton").alloc().initWithFrame_([0, 0, screenW, screenH]);
    scrim.setBackgroundColor_(rgba(0, 0, 0, 0.01));
    regTap(scrim, popHandlers, function () { dismissPopover(); });
    root.addSubview_(scrim);

    var py = barRect[1] + barRect[3] + 2;
    var card = null;

    if (kind === "apple") {
      card = buildMacMenu(8, py, 214, [
        { title: "About This " + (screenW >= 600 ? "iPad" : "iPhone"), onTap: function () { showAboutModal(); } },
        { sep: true },
        { title: "System Settings…", onTap: function () { openApp("com.apple.Preferences", "App-prefs:"); } },
        { title: "App Store…", onTap: function () { openApp("com.apple.AppStore", "itms-apps://"); } },
        { sep: true },
        { title: "Force Quit…", onTap: function () { showForceQuitMenu(); } },
        { sep: true },
        { title: "Lock Screen", onTap: function () { lockDevice(); } }
      ]);
    } else if (kind === "go") {
      card = buildMacMenu(36, py, 196, [
        { title: "Files", sym: "folder", onTap: function () { openApp("com.apple.DocumentsApp", "shareddocuments://"); } },
        { title: "Safari", sym: "safari", onTap: function () { openApp("com.apple.mobilesafari", "https://"); } },
        { title: "Photos", sym: "photo", onTap: function () { openApp("com.apple.mobileslideshow", "photos-redirect://"); } },
        { title: "Messages", sym: "message", onTap: function () { openApp("com.apple.MobileSMS", "sms://"); } },
        { title: "Notes", sym: "note.text", onTap: function () { openApp("com.apple.mobilenotes", "mobilenotes://"); } },
        { sep: true },
        { title: "Settings", sym: "gearshape", onTap: function () { openApp("com.apple.Preferences", "App-prefs:"); } }
      ]);
    } else if (kind === "wifi") {
      card = buildMacMenu(screenW - 210, py, 202, [
        { title: "Wi-Fi", sym: "wifi", bold: true },
        { sep: true },
        { title: "Wi-Fi Settings…", onTap: function () { openApp("com.apple.Preferences", "App-prefs:WIFI"); } },
        { title: "Bluetooth Settings…", onTap: function () { openApp("com.apple.Preferences", "App-prefs:Bluetooth"); } }
      ]);
    } else if (kind === "battery") {
      var batt = readBattery();
      var bStr = batt.pct >= 0 ? (batt.pct + "%" + (batt.charging ? " ⚡" : "")) : "—";
      card = buildMacMenu(screenW - 210, py, 202, [
        { title: "Battery", bold: true, right: bStr },
        { title: "Power Source", right: batt.charging ? "Power Adapter" : "Battery" },
        { sep: true },
        { title: "Battery Settings…", onTap: function () { openApp("com.apple.Preferences", "App-prefs:BATTERY_USAGE"); } }
      ]);
    }

    if (card) root.addSubview_(card);
    popHost.addSubview_(root);
    activePopover = root;
  }

  // ---- Auto-Hide Status Bar ----
  function scheduleAutoHideBar() {
    autoHideGen++;
    var myGen = autoHideGen;
    if (!pref("autoHideStatusBar", false)) {
      barAutoHidden = false;
      if (barBgView) safe(function () { barBgView.setAlpha_(1.0); });
      return;
    }
    after(5.0, function () {
      if (myGen !== autoHideGen || !enabled || !pref("autoHideStatusBar", false)) return;
      if (!activePopover) {
        barAutoHidden = true;
        if (barBgView) safe(function () { barBgView.setAlpha_(0.02); });
      }
    });
  }

  function revealAutoHiddenBar() {
    if (!barAutoHidden) return;
    barAutoHidden = false;
    if (barBgView) safe(function () { barBgView.setAlpha_(1.0); });
    scheduleAutoHideBar();
  }

  // ---- Edge-to-Edge Mac Menu Bar at y=0 (MacBook-notch split on iPhone, full strip on iPad) ----
  function buildMenuBar() {
    getScreenSize();
    ensureUIControlHook();

    var showBar = enabled && !!pref("macStatusBar", true);
    if (!showBar) {
      if (barWindow) safe(function () { barWindow.setHidden_(true); });
      return;
    }

    var isPad = screenW >= 600;
    var barH = isPad ? 26 : 54;
    var rowY = isPad ? 0 : 16;
    var rowH = isPad ? 26 : 28;
    barRect = [0, 0, screenW, barH];

    if (!barWindow) {
      var scene = getActiveWindowScene();
      var win = scene ? safe(function () { return cls("UIWindow").alloc().initWithWindowScene_(scene); }, null) : null;
      if (!win) win = cls("UIWindow").alloc().initWithFrame_(barRect);
      if (!win) return;
      win.setBackgroundColor_(rgba(0, 0, 0, 0));
      win.setWindowLevel_(1090);
      var vc = cls("UIViewController").alloc().init();
      var host = vc.view();
      host.setBackgroundColor_(rgba(0, 0, 0, 0));
      win.setRootViewController_(vc);
      whenGone(win, "setHidden:", 1);
      barWindow = win;
      barHost = host;
    }

    barHandlers = {};
    safe(function () {
      var subs = barHost.subviews();
      var n = arrLen(subs);
      for (var i = n - 1; i >= 0; i--) {
        var sv = arrAt(subs, i);
        if (sv) sv.removeFromSuperview();
      }
    });

    barWindow.setFrame_(barRect);
    barHost.setFrame_([0, 0, screenW, barH]);

    var bgMode = strVal(pref("backgroundMode", "Automatic"));
    var op = Math.max(0.0, Math.min(1.0, floatPref("backgroundOpacity", 0.7)));
    var bg;
    if (bgMode === "Off") {
      bg = cls("UIView").alloc().initWithFrame_([0, 0, screenW, barH]);
      bg.setBackgroundColor_(rgba(0, 0, 0, 0));
    } else {
      bg = makeBlurSurface([0, 0, screenW, barH], 0, 18, rgba(0.08, 0.08, 0.10, op * 0.52), null, 0);
      var hairline = cls("UIView").alloc().initWithFrame_([0, barH - 0.5, screenW, 0.5]);
      hairline.setBackgroundColor_(rgba(1, 1, 1, 0.14));
      hairline.setUserInteractionEnabled_(false);
      bg.addSubview_(hairline);
    }
    barBgView = bg;
    barHost.addSubview_(bg);

    var textCol = rgba(1, 1, 1, 0.96);
    var subCol = rgba(0.85, 0.87, 0.92, 0.90);
    var txtSz = isPad ? 13 : 12;

    // LEFT REGION (clears Dynamic Island on iPhone: x = 10..130)
    var appleBtn = cls("UIButton").alloc().initWithFrame_([isPad ? 10 : 12, rowY, 24, rowH]);
    var appleImg = symImage(["apple.logo"], txtSz + 1.5, 6);
    if (appleImg) {
      appleBtn.setImage_forState_(appleImg, 0);
      appleBtn.setTintColor_(textCol);
    } else {
      appleBtn.setTitle_forState_("", 0);
      appleBtn.setTitleColor_forState_(textCol, 0);
    }
    regTap(appleBtn, barHandlers, function () { revealAutoHiddenBar(); fireHaptic(); openPopover("apple"); });
    bg.addSubview_(appleBtn);

    var appX = isPad ? 38 : 37;
    var appW = isPad ? 110 : 66;
    appNameLbl = makeLabel([appX, rowY, appW, rowH], currentFrontApp, font(txtSz, "bold"), textCol, 0);
    var appBtn = cls("UIButton").alloc().initWithFrame_([appX, rowY, appW, rowH]);
    regTap(appBtn, barHandlers, function () { revealAutoHiddenBar(); fireHaptic(); showAboutModal(); });
    bg.addSubview_(appNameLbl);
    bg.addSubview_(appBtn);

    var goX = appX + appW + 2;
    var goBtn = cls("UIButton").alloc().initWithFrame_([goX, rowY, 26, rowH]);
    var goLbl = makeLabel([0, 0, 26, rowH], "Go", font(txtSz, "med"), textCol, 1);
    goLbl.setUserInteractionEnabled_(false);
    goBtn.addSubview_(goLbl);
    regTap(goBtn, barHandlers, function () { revealAutoHiddenBar(); fireHaptic(); openPopover("go"); });
    bg.addSubview_(goBtn);

    // RIGHT REGION (clears Dynamic Island on iPhone: x = 262..381)
    var rx = screenW - (isPad ? 12 : 12);
    var showSec = !!pref("showSeconds", false);
    var clockW = isPad ? 148 : (showSec ? 54 : 38);
    rx -= clockW;
    clockLbl = makeLabel([rx, rowY, clockW, rowH], formatClock(showSec, !isPad), font(txtSz, "tab"), textCol, 2);
    bg.addSubview_(clockLbl);

    battLbl = null;
    if (pref("batteryMenu", true)) {
      var inside = !!pref("batteryPercentInside", false);
      var bw = inside ? 30 : 34;
      rx -= (bw + 3);
      var bWrap = cls("UIButton").alloc().initWithFrame_([rx, rowY, bw, rowH]);
      if (inside) {
        var pill = cls("UIView").alloc().initWithFrame_([1, Math.round((rowH - 13) / 2), bw - 2, 13]);
        pill.setBackgroundColor_(rgba(1, 1, 1, 0.20));
        applyRadius(pill, 3.5);
        setBorder(pill, 0.7, rgba(1, 1, 1, 0.65));
        pill.setUserInteractionEnabled_(false);
        battLbl = makeLabel([0, 0, bw - 2, 13], "", font(9, "bold"), textCol, 1);
        battLbl.setUserInteractionEnabled_(false);
        pill.addSubview_(battLbl);
        bWrap.addSubview_(pill);
      } else {
        battLbl = makeLabel([0, 0, bw, rowH], "", font(txtSz - 0.5, "tab"), subCol, 2);
        battLbl.setUserInteractionEnabled_(false);
        bWrap.addSubview_(battLbl);
      }
      regTap(bWrap, barHandlers, function () { revealAutoHiddenBar(); fireHaptic(); openPopover("battery"); });
      bg.addSubview_(bWrap);
    }

    if (pref("wifiMenu", true)) {
      rx -= 21;
      var wfBtn = cls("UIButton").alloc().initWithFrame_([rx, rowY, 21, rowH]);
      var wfImg = symImage(["wifi"], txtSz - 0.5, 5);
      if (wfImg) {
        wfBtn.setImage_forState_(wfImg, 0);
        wfBtn.setTintColor_(textCol);
      }
      regTap(wfBtn, barHandlers, function () { revealAutoHiddenBar(); fireHaptic(); openPopover("wifi"); });
      bg.addSubview_(wfBtn);
    }

    if (pref("showSpotlight", true)) {
      rx -= 21;
      var spBtn = cls("UIButton").alloc().initWithFrame_([rx, rowY, 21, rowH]);
      var spImg = symImage(["magnifyingglass"], txtSz - 0.5, 5);
      if (spImg) {
        spBtn.setImage_forState_(spImg, 0);
        spBtn.setTintColor_(textCol);
      }
      regTap(spBtn, barHandlers, function () { revealAutoHiddenBar(); fireHaptic(); triggerSpotlight(); });
      bg.addSubview_(spBtn);
    }

    barWindow.setHidden_(false);
    updateBarStatus();
    scheduleAutoHideBar();
  }

  function updateBarStatus() {
    if (!enabled || !pref("macStatusBar", true)) return;
    if (pref("lockHideStatusBar", false) && isDeviceLocked()) {
      if (barWindow) safe(function () { barWindow.setHidden_(true); });
      return;
    } else if (barWindow) {
      safe(function () { barWindow.setHidden_(false); });
    }
    var isPad = screenW >= 600;
    currentFrontApp = readFrontAppName();
    if (appNameLbl) safe(function () { appNameLbl.setText_(currentFrontApp); });
    if (clockLbl) safe(function () { clockLbl.setText_(formatClock(!!pref("showSeconds", false), !isPad)); });
    if (battLbl) {
      var b = readBattery();
      var inside = !!pref("batteryPercentInside", false);
      var txt = b.pct >= 0 ? (inside ? ("" + b.pct) : (b.pct + "%" + (b.charging ? "⚡" : ""))) : "";
      safe(function () { battLbl.setText_(txt); });
    }
  }

  function startTicker() {
    tickGen++;
    var myGen = tickGen;
    function tick() {
      if (myGen !== tickGen) return;
      if (enabled) {
        updateBarStatus();
        if (pref("macDock", true) && pref("openAppIndicators", true)) styleAllDocks();
      }
      after(pref("showSeconds", false) ? 1.0 : 4.0, tick);
    }
    after(1.5, tick);
  }

  // ---- Authentic Mac OS X Glass Shelf & Frosted Dock (from common/DockStyle.h & dock/DockStyle.m) ----
  function buildGlassShelfView(w, h) {
    var shelf = cls("UIView").alloc().initWithFrame_([0, 0, w, h]);
    shelf.setTag_(SHELF_TAG);
    shelf.setUserInteractionEnabled_(false);

    // Exact proportions from MSBDShelfGeometry in common/DockStyle.h
    var depth = Math.min(h * 0.42, Math.max(24, h * 0.36));
    var lip = Math.max(4.0, Math.round(depth * 0.22));
    var bottom = h;
    var front = bottom - lip;
    var top = bottom - depth;
    var backInset = Math.round(depth * 0.85);

    // Trapezoid top surface using CAShapeLayer mask over CAGradientLayer
    safe(function () {
      var path = cls("UIBezierPath").bezierPath();
      path.moveToPoint_([backInset, top]);
      path.addLineToPoint_([w - backInset, top]);
      path.addLineToPoint_([w, front]);
      path.addLineToPoint_([0, front]);
      path.closePath();

      var grad = cls("CAGradientLayer").layer();
      grad.setFrame_([0, 0, w, h]);
      grad.setColors_([
        rgba(0.80, 0.88, 0.98, 0.26).CGColor(),
        rgba(0.93, 0.95, 0.99, 0.48).CGColor(),
        rgba(1.00, 1.00, 1.00, 0.78).CGColor()
      ]);
      grad.setStartPoint_([0.5, top / h]);
      grad.setEndPoint_([0.5, front / h]);

      var mask = cls("CAShapeLayer").layer();
      mask.setPath_(path.CGPath());
      grad.setMask_(mask);
      shelf.layer().addSublayer_(grad);

      // Back edge subtle highlight
      var backLine = cls("UIView").alloc().initWithFrame_([backInset, top, w - backInset * 2, 1.0]);
      backLine.setBackgroundColor_(rgba(1, 1, 1, 0.45));
      shelf.addSubview_(backLine);

      // Front face (silver-gray gradient)
      var face = cls("UIView").alloc().initWithFrame_([0, front, w, lip]);
      var faceGrad = cls("CAGradientLayer").layer();
      faceGrad.setFrame_([0, 0, w, lip]);
      faceGrad.setColors_([
        rgba(0.86, 0.88, 0.92, 0.88).CGColor(),
        rgba(0.55, 0.58, 0.64, 0.78).CGColor()
      ]);
      face.layer().addSublayer_(faceGrad);
      shelf.addSubview_(face);

      // Bright white lip line + dark bottom edge
      var lipLine = cls("UIView").alloc().initWithFrame_([0, front, w, 1.0]);
      lipLine.setBackgroundColor_(rgba(1, 1, 1, 0.95));
      shelf.addSubview_(lipLine);

      var botLine = cls("UIView").alloc().initWithFrame_([0, bottom - 0.5, w, 0.5]);
      botLine.setBackgroundColor_(rgba(0, 0, 0, 0.35));
      shelf.addSubview_(botLine);

      // Soft drop shadow
      var sl = shelf.layer();
      sl.setShadowColor_(rgba(0, 0, 0, 0.55).CGColor());
      sl.setShadowOpacity_(0.40);
      sl.setShadowRadius_(8.0);
      sl.setShadowOffset_([0, 3]);
    });
    return shelf;
  }

  function buildFrostedDockView(w, h, op) {
    // Exact MSBD_FROSTED_CORNER = 6.0 from common/DockStyle.h
    var v = makeBlurSurface([0, 0, w, h], 6.0, 18, rgba(0.12, 0.12, 0.13, 0.42 * op), rgba(1, 1, 1, 0.24), 0.5);
    v.setTag_(SHELF_TAG);
    v.setUserInteractionEnabled_(false);
    return v;
  }

  function getIconBundleID(iconView) {
    return safe(function () {
      var icon = hasSel(iconView, "icon") ? iconView.icon() : null;
      if (!icon) return "";
      var sels = ["applicationBundleID", "bundleIdentifier", "leafIdentifier"];
      for (var i = 0; i < sels.length; i++) {
        if (hasSel(icon, sels[i])) {
          var v = strVal(icon[sels[i]]());
          if (v && v !== "(null)") return v;
        }
      }
      return "";
    }, "");
  }

  function bounceIcon(iconView) {
    safe(function () {
      var KA = cls("CAKeyframeAnimation");
      var NSNum = cls("NSNumber");
      if (!KA || !NSNum || !iconView) return;
      var anim = KA.animationWithKeyPath_("transform.translation.y");
      anim.setValues_([
        NSNum.numberWithDouble_(0.0),
        NSNum.numberWithDouble_(-18.0),
        NSNum.numberWithDouble_(0.0),
        NSNum.numberWithDouble_(-8.0),
        NSNum.numberWithDouble_(0.0)
      ]);
      anim.setDuration_(0.50);
      iconView.layer().addAnimation_forKey_(anim, "macDockBounce");
    });
  }

  function updateDockIcon(iconView, runningSet, showDots, iconScale, isGlassShelf) {
    safe(function () {
      var sc = (enabled && pref("macDock", true)) ? iconScale : 1.0;
      iconView.layer().setValue_forKeyPath_(cls("NSNumber").numberWithDouble_(sc), "transform.scale");
    });

    safe(function () {
      var existing = hasSel(iconView, "viewWithTag:") ? iconView.viewWithTag_(DOT_TAG) : null;
      var bid = getIconBundleID(iconView);
      var running = enabled && pref("macDock", true) && showDots && bid && !!runningSet[bid];
      if (!running) {
        if (existing) existing.setHidden_(true);
        return;
      }
      var b = iconView.bounds();
      var iw = b && b.length >= 4 ? Number(b[2]) : 60;
      var ih = b && b.length >= 4 ? Number(b[3]) : 60;
      var d = Math.max(4.0, iw * 0.045);
      // Glass Shelf: glowing blue-white pill light (MSBDGlassLightSize); Default/Frosted: crisp labelColor dot
      var dw = isGlassShelf ? Math.round(d * 3.0) : d;
      var dh = isGlassShelf ? Math.round(d * 1.4) : d;
      var dotFrame = [Math.round((iw - dw) / 2), Math.round(ih + 2), dw, dh];
      if (!existing) {
        existing = cls("UIView").alloc().initWithFrame_(dotFrame);
        existing.setTag_(DOT_TAG);
        existing.setUserInteractionEnabled_(false);
        iconView.addSubview_(existing);
      } else {
        existing.setFrame_(dotFrame);
        existing.setHidden_(false);
      }
      if (isGlassShelf) {
        existing.setBackgroundColor_(rgba(0.80, 0.93, 1.0, 0.96));
        applyRadius(existing, dh / 2);
        existing.layer().setShadowColor_(rgba(0.45, 0.72, 1.0, 1.0).CGColor());
        existing.layer().setShadowOpacity_(0.95);
        existing.layer().setShadowRadius_(4.5);
        existing.layer().setShadowOffset_([0, 0]);
      } else {
        existing.setBackgroundColor_(cls("UIColor").labelColor());
        applyRadius(existing, d / 2);
        existing.layer().setShadowOpacity_(0.0);
      }
    });
  }

  function styleDockView(dockView, runningSet) {
    if (!dockView) return;
    var dockOn = enabled && !!pref("macDock", true);
    var autoHide = dockOn && !!pref("autoHideDock", false);
    var style = strVal(pref("dockStyle", "Glass Shelf"));
    var bgOp = Math.max(0.0, Math.min(1.0, floatPref("dockBackgroundOpacity", 0.7)));
    var iconScale = floatPref("dockIconSize", 0.85);
    var gap = floatPref("dockBottomGap", 6);
    var showDots = !!pref("openAppIndicators", true);

    safe(function () { dockView.setAlpha_(autoHide ? 0.0 : 1.0); });
    safe(function () {
      var dy = dockOn ? -(gap - 6) : 0;
      dockView.layer().setValue_forKeyPath_(cls("NSNumber").numberWithDouble_(dy), "transform.translation.y");
    });

    safe(function () {
      var bg = hasSel(dockView, "backgroundView") ? dockView.backgroundView() : (hasSel(dockView, "dockBackgroundView") ? dockView.dockBackgroundView() : null);
      var oldShelf = hasSel(dockView, "viewWithTag:") ? dockView.viewWithTag_(SHELF_TAG) : null;
      if (oldShelf) oldShelf.removeFromSuperview();

      if (!dockOn || style === "Default") {
        if (bg) {
          bg.setHidden_(false);
          bg.setAlpha_(dockOn ? bgOp : 1.0);
        }
      } else {
        var refFrame = bg ? bg.frame() : dockView.bounds();
        if (bg) bg.setHidden_(true);
        var w = refFrame && refFrame.length >= 4 ? Number(refFrame[2]) : 365;
        var h = refFrame && refFrame.length >= 4 ? Number(refFrame[3]) : 94;
        var x = refFrame && refFrame.length >= 4 ? Number(refFrame[0]) : 0;
        var y = refFrame && refFrame.length >= 4 ? Number(refFrame[1]) : 0;
        var customBg = style === "Glass Shelf" ? buildGlassShelfView(w, h) : buildFrostedDockView(w, h, bgOp);
        customBg.setFrame_([x, y, w, h]);
        dockView.insertSubview_atIndex_(customBg, 0);
      }
    });

    safe(function () {
      var listView = hasSel(dockView, "dockListView") ? dockView.dockListView() : null;
      if (!listView) return;
      var subs = listView.subviews();
      var n = arrLen(subs);
      var isGlass = dockOn && style === "Glass Shelf";
      for (var i = 0; i < n; i++) {
        var sv = arrAt(subs, i);
        if (sv && hasSel(sv, "icon")) updateDockIcon(sv, runningSet, showDots, iconScale, isGlass);
      }
    });
  }

  function walkForDock(view, depth, runningSet) {
    if (!view || depth > 8) return;
    var cname = safe(function () { return strVal(view.class()); }, "");
    if (cname === "SBDockView" || cname === "SBFloatingDockPlatterView") {
      styleDockView(view, runningSet);
    }
    var subs = safe(function () { return view.subviews(); }, null);
    var n = arrLen(subs);
    for (var i = 0; i < n; i++) walkForDock(arrAt(subs, i), depth + 1, runningSet);
  }

  function styleAllDocks() {
    var runningSet = getRunningBundleSet();
    safe(function () {
      var sc = getActiveWindowScene();
      var wins = sc && hasSel(sc, "windows") ? sc.windows() : cls("UIApplication").sharedApplication().windows();
      var n = arrLen(wins);
      for (var i = 0; i < n; i++) {
        var w = arrAt(wins, i);
        if (w && w !== barWindow && w !== popWindow) walkForDock(w, 0, runningSet);
      }
    });
  }

  // ---- Hooks ----
  var hooked = 0;

  // Hide stock iOS status bar foreground so our y=0 MacStatusBar replaces it cleanly (no double status bar!)
  var sbFgClasses = ["STUIStatusBarForegroundView", "_UIStatusBarForegroundView"];
  for (var s = 0; s < sbFgClasses.length; s++) {
    var sbc = sbFgClasses[s];
    if (cls(sbc)) {
      hook(sbc, "setAlpha:", function (self, orig, alpha) {
        if (enabled && pref("macStatusBar", true)) {
          orig(0.0);
          return;
        }
        orig(alpha);
      });
      hook(sbc, "setHidden:", function (self, orig, hidden) {
        if (enabled && pref("macStatusBar", true)) {
          orig(true);
          return;
        }
        orig(hidden);
      });
      hooked += 2;
    }
  }

  if (cls("SBDockView")) {
    hook("SBDockView", "layoutSubviews", function (self, orig) {
      orig();
      styleDockView(self, getRunningBundleSet());
    });
    hooked++;
  }

  if (cls("SBIconView")) {
    hook("SBIconView", "setLabelHidden:", function (self, orig, hidden) {
      if (enabled && pref("hideIconLabels", false)) {
        orig(true);
        return;
      }
      orig(hidden);
    });
    hooked++;

    hook("SBIconView", "tapGestureDidChange:", function (self, orig, g) {
      if (enabled && pref("macDock", true) && pref("animateOpening", true)) {
        var loc = safe(function () { return strVal(self.location()); }, "");
        if (loc.indexOf("Dock") !== -1) bounceIcon(self);
      }
      orig(g);
    });
    hooked++;
  }

  var homeBarClasses = ["MTStaticColorPillView", "MTLumaDodgePillView", "SBHomeGrabberView"];
  for (var h = 0; h < homeBarClasses.length; h++) {
    var hc = homeBarClasses[h];
    if (cls(hc)) {
      hook(hc, "setHidden:", function (self, orig, hidden) {
        if (enabled && pref("hideHomeBar", false)) { orig(true); return; }
        orig(hidden);
      });
      hook(hc, "setAlpha:", function (self, orig, alpha) {
        if (enabled && pref("hideHomeBar", false)) { orig(0.0); return; }
        orig(alpha);
      });
      hooked += 2;
    }
  }

  if (cls("SBIconListPageControl")) {
    hook("SBIconListPageControl", "setHidden:", function (self, orig, hidden) {
      if (enabled && pref("hidePageDots", false)) { orig(true); return; }
      orig(hidden);
    });
    hook("SBIconListPageControl", "setAlpha:", function (self, orig, alpha) {
      if (enabled && pref("hidePageDots", false)) { orig(0.0); return; }
      orig(alpha);
    });
    hooked += 2;
  }

  if (cls("CCUIHeaderPocketView")) {
    hook("CCUIHeaderPocketView", "setAlpha:", function (self, orig, alpha) {
      if (enabled && pref("hideCCGrabber", true)) { orig(0.0); return; }
      orig(alpha);
    });
    hooked++;
  }

  onSwitch(function (on) {
    enabled = !!on;
    if (!enabled) {
      dismissPopover();
      if (barWindow) safe(function () { barWindow.setHidden_(true); });
      styleAllDocks();
    } else {
      buildMenuBar();
      styleAllDocks();
    }
  });

  after(0.4, function () {
    buildMenuBar();
    styleAllDocks();
    startTicker();
    log("[MacBar] " + VER + " " + device.model + " iOS " + device.system + " hooks: " + hooked + " bar: " + JSON.stringify(barRect));
  });
})();
