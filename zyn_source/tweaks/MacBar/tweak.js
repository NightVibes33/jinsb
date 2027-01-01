// MacBar 1.1.0 — SpringBoard-native MacStatusBar&Dock behavior & settings for jinsb (iOS 27+)
(function () {
  var VER = "1.1.0";
  var TAG_BASE = 775100;
  var TAG_MAX = 775980;
  var DOT_TAG = 775990;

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
  var barRect = [8, 54, 377, 24];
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
      if (hasSel(l, "setCornerCurve:")) l.setCornerCurve_("continuous");
      view.setClipsToBounds_(true);
    });
  }

  function setBorder(view, width, color) {
    safe(function () {
      var l = view.layer();
      l.setBorderWidth_(width);
      l.setBorderColor_(color.CGColor());
    });
  }

  function makeGlassView(frame, radius, tintColor, fallbackBg, borderColor, useGlass) {
    var container = cls("UIView").alloc().initWithFrame_(frame);
    applyRadius(container, radius);
    var applied = false;
    if (useGlass) {
      safe(function () {
        var GlassCls = cls("UIGlassEffect");
        if (!GlassCls) return;
        var eff = hasSel(GlassCls, "effectWithStyle:") ? GlassCls.effectWithStyle_(0) : GlassCls.alloc().init();
        if (!eff) return;
        if (hasSel(eff, "setInteractive:")) safe(function () { eff.setInteractive_(true); });
        if (tintColor && hasSel(eff, "setTintColor:")) safe(function () { eff.setTintColor_(tintColor); });
        var vev = cls("UIVisualEffectView").alloc().initWithEffect_(eff);
        vev.setFrame_([0, 0, frame[2], frame[3]]);
        applyRadius(vev, radius);
        vev.setUserInteractionEnabled_(false);
        container.setBackgroundColor_(rgba(0, 0, 0, 0));
        container.addSubview_(vev);
        applied = true;
      });
    }
    if (!applied) container.setBackgroundColor_(fallbackBg);
    if (borderColor) setBorder(container, 0.7, borderColor);
    return container;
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

  function getPalette() {
    var op = Math.max(0.0, Math.min(1.0, floatPref("backgroundOpacity", 0.7)));
    var bgMode = strVal(pref("backgroundMode", "Automatic"));
    var off = bgMode === "Off";
    return {
      bgOff: off,
      barTint: off ? rgba(0, 0, 0, 0) : rgba(0.08, 0.09, 0.12, op * 0.78),
      barFallback: off ? rgba(0, 0, 0, 0) : rgba(0.08, 0.09, 0.12, Math.min(0.95, op)),
      popTint: rgba(0.10, 0.11, 0.15, 0.78),
      popFallback: rgba(0.10, 0.11, 0.15, 0.94),
      border: off ? null : rgba(1, 1, 1, 0.18),
      sep: rgba(1, 1, 1, 0.12),
      text: rgba(1, 1, 1, 0.96),
      sub: rgba(0.76, 0.79, 0.85, 0.85),
      accent: rgba(0.28, 0.64, 1.0, 1.0)
    };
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

  function lockDevice() {
    safe(function () {
      var sb = cls("UIApplication").sharedApplication();
      if (hasSel(sb, "_simulateLockButtonPress")) {
        sb._simulateLockButtonPress();
      }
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
      return { pct: lv >= 0 ? Math.round(lv * 100) : -1, charging: st === 2 || st === 3, state: st };
    }, { pct: -1, charging: false, state: 0 });
  }

  function formatClock(showSec) {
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
    var t = h12 + ":" + mm + (showSec ? ":" + ss : "") + " " + ampm;
    if (screenW >= 600) {
      return days[now.getDay()] + " " + months[now.getMonth()] + " " + now.getDate() + "  " + t;
    }
    return t;
  }

  // ---- Popover Window ----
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

  function buildMenuCard(x, y, w, items, pal) {
    var rowH = 34;
    var sepH = 9;
    var padY = 6;
    var totalH = padY * 2;
    for (var i = 0; i < items.length; i++) totalH += items[i].sep ? sepH : rowH;
    if (x + w > screenW - 10) x = screenW - w - 10;
    if (x < 10) x = 10;

    var card = makeGlassView([x, y, w, totalH], 14, pal.popTint, pal.popFallback, rgba(1, 1, 1, 0.18), true);
    var cy = padY;
    for (var j = 0; j < items.length; j++) {
      var it = items[j];
      if (it.sep) {
        var line = cls("UIView").alloc().initWithFrame_([12, cy + 4, w - 24, 0.5]);
        line.setBackgroundColor_(pal.sep);
        card.addSubview_(line);
        cy += sepH;
        continue;
      }
      var btn = cls("UIButton").alloc().initWithFrame_([6, cy, w - 12, rowH]);
      applyRadius(btn, 8);
      if (it.sym) {
        var ic = symImage([it.sym], 13.5, 4);
        if (ic) {
          var iv = cls("UIImageView").alloc().initWithFrame_([10, 9, 16, 16]);
          iv.setImage_(ic);
          iv.setTintColor_(it.accent ? pal.accent : pal.text);
          iv.setContentMode_(1);
          iv.setUserInteractionEnabled_(false);
          btn.addSubview_(iv);
        }
      }
      var lx = it.sym ? 32 : 12;
      var lbl = makeLabel([lx, 0, w - lx - 18, rowH], it.title, font(13.5, it.bold ? "semi" : "med"), pal.text, 0);
      lbl.setUserInteractionEnabled_(false);
      btn.addSubview_(lbl);
      if (it.right) {
        var rl = makeLabel([w - 94, 0, 76, rowH], it.right, font(11.5, "reg"), pal.sub, 2);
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
    var pal = getPalette();
    var classic = strVal(pref("aboutWindowStyle", "Modern")) === "Classic";

    popWindow.setFrame_([0, 0, screenW, screenH]);
    popWindow.setHidden_(false);
    popWindow.setUserInteractionEnabled_(true);
    popHost.setFrame_([0, 0, screenW, screenH]);

    var root = cls("UIView").alloc().initWithFrame_([0, 0, screenW, screenH]);
    var scrim = cls("UIButton").alloc().initWithFrame_([0, 0, screenW, screenH]);
    scrim.setBackgroundColor_(rgba(0, 0, 0, 0.34));
    regTap(scrim, popHandlers, function () { dismissPopover(); });
    root.addSubview_(scrim);

    var isPad = screenW >= 600;
    var modelTitle = isPad ? "iPad" : "iPhone";
    var batt = readBattery();
    var battText = batt.pct >= 0 ? (batt.pct + "%" + (batt.charging ? " (Charging)" : "")) : "Unknown";

    var cardW = classic ? Math.min(350, screenW - 24) : Math.min(296, screenW - 40);
    var cardH = classic ? 186 : 254;
    var cx = Math.round((screenW - cardW) / 2);
    var cy = Math.round((screenH - cardH) / 2);
    var card = makeGlassView([cx, cy, cardW, cardH], 20, pal.popTint, pal.popFallback, rgba(1, 1, 1, 0.20), true);

    var lights = [
      { col: rgba(1.0, 0.37, 0.34, 1.0), close: true },
      { col: rgba(1.0, 0.74, 0.18, 1.0), close: false },
      { col: rgba(0.16, 0.79, 0.25, 1.0), close: false }
    ];
    for (var i = 0; i < lights.length; i++) {
      var dot = cls("UIButton").alloc().initWithFrame_([14 + i * 18, 14, 12, 12]);
      dot.setBackgroundColor_(lights[i].col);
      applyRadius(dot, 6);
      if (lights[i].close) regTap(dot, popHandlers, function () { fireHaptic(); dismissPopover(); });
      card.addSubview_(dot);
    }

    var devImg = symImage([isPad ? "ipad" : "iphone"], classic ? 44 : 36, 3);
    if (classic) {
      if (devImg) {
        var ivc = cls("UIImageView").alloc().initWithFrame_([26, 54, 72, 72]);
        ivc.setImage_(devImg);
        ivc.setTintColor_(pal.text);
        ivc.setContentMode_(1);
        card.addSubview_(ivc);
      }
      card.addSubview_(makeLabel([116, 40, cardW - 130, 24], "iOS " + strVal(device.system), font(18, "bold"), pal.text, 0));
      card.addSubview_(makeLabel([116, 64, cardW - 130, 16], modelTitle + " (" + strVal(device.model) + ")", font(12, "med"), pal.sub, 0));
      card.addSubview_(makeLabel([116, 92, cardW - 130, 18], "Display: " + Math.round(screenW) + " × " + Math.round(screenH) + " pt", font(12, "reg"), pal.text, 0));
      card.addSubview_(makeLabel([116, 114, cardW - 130, 18], "Battery: " + battText, font(12, "reg"), pal.text, 0));
      card.addSubview_(makeLabel([116, 136, cardW - 130, 18], "Active: " + currentFrontApp, font(12, "reg"), pal.text, 0));
    } else {
      if (devImg) {
        var ivm = cls("UIImageView").alloc().initWithFrame_([Math.round((cardW - 44) / 2), 34, 44, 44]);
        ivm.setImage_(devImg);
        ivm.setTintColor_(pal.text);
        ivm.setContentMode_(1);
        card.addSubview_(ivm);
      }
      card.addSubview_(makeLabel([16, 84, cardW - 32, 24], modelTitle, font(19, "bold"), pal.text, 1));
      card.addSubview_(makeLabel([16, 108, cardW - 32, 16], "iOS " + strVal(device.system) + "  •  " + strVal(device.model), font(12, "med"), pal.sub, 1));
      var rows = [
        ["Display", Math.round(screenW) + " × " + Math.round(screenH) + " pt"],
        ["Battery", battText],
        ["Active App", currentFrontApp]
      ];
      var ry = 140;
      for (var r = 0; r < rows.length; r++) {
        card.addSubview_(makeLabel([18, ry, 86, 22], rows[r][0], font(12.5, "semi"), pal.sub, 2));
        card.addSubview_(makeLabel([114, ry, cardW - 130, 22], rows[r][1], font(12.5, "med"), pal.text, 0));
        ry += 26;
      }
    }

    root.addSubview_(card);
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
    var pal = getPalette();

    popWindow.setFrame_([0, 0, screenW, screenH]);
    popWindow.setHidden_(false);
    popWindow.setUserInteractionEnabled_(true);
    popHost.setFrame_([0, 0, screenW, screenH]);

    var root = cls("UIView").alloc().initWithFrame_([0, 0, screenW, screenH]);
    var scrim = cls("UIButton").alloc().initWithFrame_([0, 0, screenW, screenH]);
    scrim.setBackgroundColor_(rgba(0, 0, 0, 0.01));
    regTap(scrim, popHandlers, function () { dismissPopover(); });
    root.addSubview_(scrim);

    var py = barRect[1] + barRect[3] + 6;
    var card = null;

    if (kind === "apple") {
      card = buildMenuCard(barRect[0], py, 214, [
        { title: "About This " + (screenW >= 600 ? "iPad" : "iPhone"), sym: "info.circle", onTap: function () { showAboutModal(); } },
        { sep: true },
        { title: "System Settings…", sym: "gearshape", onTap: function () { openApp("com.apple.Preferences", "App-prefs:"); } },
        { title: "App Store…", sym: "bag", onTap: function () { openApp("com.apple.AppStore", "itms-apps://"); } },
        { sep: true },
        { title: "Lock Screen", sym: "lock.fill", onTap: function () { lockDevice(); } }
      ], pal);
    } else if (kind === "go") {
      card = buildMenuCard(barRect[0] + 42, py, 200, [
        { title: "Files", sym: "folder", onTap: function () { openApp("com.apple.DocumentsApp", "shareddocuments://"); } },
        { title: "Safari", sym: "safari", onTap: function () { openApp("com.apple.mobilesafari", "https://"); } },
        { title: "Photos", sym: "photo.on.rectangle", onTap: function () { openApp("com.apple.mobileslideshow", "photos-redirect://"); } },
        { title: "Messages", sym: "message", onTap: function () { openApp("com.apple.MobileSMS", "sms://"); } },
        { title: "Notes", sym: "note.text", onTap: function () { openApp("com.apple.mobilenotes", "mobilenotes://"); } },
        { sep: true },
        { title: "Settings", sym: "gearshape", onTap: function () { openApp("com.apple.Preferences", "App-prefs:"); } }
      ], pal);
    } else if (kind === "wifi") {
      card = buildMenuCard(screenW - 216, py, 206, [
        { title: "Wi-Fi", sym: "wifi", bold: true },
        { sep: true },
        { title: "Wi-Fi Settings…", sym: "gearshape", onTap: function () { openApp("com.apple.Preferences", "App-prefs:WIFI"); } },
        { title: "Bluetooth Settings…", sym: "dot.radiowaves.left.and.right", onTap: function () { openApp("com.apple.Preferences", "App-prefs:Bluetooth"); } }
      ], pal);
    } else if (kind === "battery") {
      var batt = readBattery();
      var bStr = batt.pct >= 0 ? (batt.pct + "%" + (batt.charging ? " ⚡" : "")) : "—";
      card = buildMenuCard(screenW - 216, py, 206, [
        { title: "Battery", sym: batt.charging ? "battery.100.bolt" : "battery.100", bold: true, right: bStr },
        { title: "Power Source", right: batt.charging ? "Power Adapter" : "Battery" },
        { sep: true },
        { title: "Battery Settings…", sym: "bolt.circle", onTap: function () { openApp("com.apple.Preferences", "App-prefs:BATTERY_USAGE"); } }
      ], pal);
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
        if (barBgView) safe(function () { barBgView.setAlpha_(0.04); });
      }
    });
  }

  function revealAutoHiddenBar() {
    if (!barAutoHidden) return;
    barAutoHidden = false;
    if (barBgView) safe(function () { barBgView.setAlpha_(1.0); });
    scheduleAutoHideBar();
  }

  // ---- Menu Bar Window ----
  function buildMenuBar() {
    getScreenSize();
    ensureUIControlHook();

    var showBar = enabled && !!pref("macStatusBar", true);
    if (!showBar) {
      if (barWindow) safe(function () { barWindow.setHidden_(true); });
      return;
    }

    var isPad = screenW >= 600;
    var szPref = strVal(pref("menuBarSize", "Small"));
    var barH = szPref === "Large" ? 32 : (szPref === "Medium" ? 28 : 24);
    var txtSz = szPref === "Large" ? 13.5 : (szPref === "Medium" ? 12.5 : 11.5);
    var barX = isPad ? 0 : 8;
    var barW = screenW - barX * 2;
    var barY = isPad ? 0 : 54;
    barRect = [barX, barY, barW, barH];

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
    barHost.setFrame_([0, 0, barW, barH]);

    var pal = getPalette();
    var radius = isPad ? 0 : Math.round(barH / 2);
    var bg = makeGlassView([0, 0, barW, barH], radius, pal.barTint, pal.barFallback, pal.border, !pal.bgOff);
    barBgView = bg;
    barHost.addSubview_(bg);

    // Left: Apple logo
    var appleBtn = cls("UIButton").alloc().initWithFrame_([6, 0, 26, barH]);
    var appleImg = symImage(["apple.logo"], txtSz + 1, 6);
    if (appleImg) {
      appleBtn.setImage_forState_(appleImg, 0);
      appleBtn.setTintColor_(pal.text);
    } else {
      appleBtn.setTitle_forState_("", 0);
      appleBtn.setTitleColor_forState_(pal.text, 0);
    }
    regTap(appleBtn, barHandlers, function () {
      revealAutoHiddenBar();
      fireHaptic();
      openPopover("apple");
    });
    bg.addSubview_(appleBtn);

    // Left: Active App Name
    var appW = isPad ? 116 : 92;
    appNameLbl = makeLabel([32, 0, appW, barH], currentFrontApp, font(txtSz, "bold"), pal.text, 0);
    var appBtn = cls("UIButton").alloc().initWithFrame_([32, 0, appW, barH]);
    regTap(appBtn, barHandlers, function () {
      revealAutoHiddenBar();
      fireHaptic();
      showAboutModal();
    });
    bg.addSubview_(appNameLbl);
    bg.addSubview_(appBtn);

    // Left: Go menu
    var goX = 32 + appW + 2;
    var goBtn = cls("UIButton").alloc().initWithFrame_([goX, 0, 30, barH]);
    var goLbl = makeLabel([0, 0, 30, barH], "Go", font(txtSz, "med"), pal.text, 1);
    goLbl.setUserInteractionEnabled_(false);
    goBtn.addSubview_(goLbl);
    regTap(goBtn, barHandlers, function () {
      revealAutoHiddenBar();
      fireHaptic();
      openPopover("go");
    });
    bg.addSubview_(goBtn);

    // Right: Clock
    var rx = barW - 8;
    var showSec = !!pref("showSeconds", false);
    var clockW = isPad ? 142 : (showSec ? 80 : 64);
    rx -= clockW;
    clockLbl = makeLabel([rx, 0, clockW, barH], formatClock(showSec), font(txtSz, "tab"), pal.text, 2);
    bg.addSubview_(clockLbl);

    // Right: Battery menu
    battLbl = null;
    if (pref("batteryMenu", true)) {
      var inside = !!pref("batteryPercentInside", false);
      var bw = inside ? 36 : 42;
      rx -= (bw + 4);
      var bWrap = cls("UIButton").alloc().initWithFrame_([rx, 0, bw, barH]);
      if (inside) {
        var pill = cls("UIView").alloc().initWithFrame_([2, Math.round((barH - 14) / 2), bw - 4, 14]);
        pill.setBackgroundColor_(rgba(1, 1, 1, 0.22));
        applyRadius(pill, 4);
        setBorder(pill, 0.7, rgba(1, 1, 1, 0.55));
        pill.setUserInteractionEnabled_(false);
        battLbl = makeLabel([0, 0, bw - 4, 14], "", font(9.5, "bold"), pal.text, 1);
        battLbl.setUserInteractionEnabled_(false);
        pill.addSubview_(battLbl);
        bWrap.addSubview_(pill);
      } else {
        battLbl = makeLabel([0, 0, bw, barH], "", font(txtSz - 0.5, "tab"), pal.sub, 2);
        battLbl.setUserInteractionEnabled_(false);
        bWrap.addSubview_(battLbl);
      }
      regTap(bWrap, barHandlers, function () {
        revealAutoHiddenBar();
        fireHaptic();
        openPopover("battery");
      });
      bg.addSubview_(bWrap);
    }

    // Right: Wi-Fi menu
    if (pref("wifiMenu", true)) {
      rx -= 24;
      var wfBtn = cls("UIButton").alloc().initWithFrame_([rx, 0, 24, barH]);
      var wfImg = symImage(["wifi"], txtSz, 5);
      if (wfImg) {
        wfBtn.setImage_forState_(wfImg, 0);
        wfBtn.setTintColor_(pal.text);
      }
      regTap(wfBtn, barHandlers, function () {
        revealAutoHiddenBar();
        fireHaptic();
        openPopover("wifi");
      });
      bg.addSubview_(wfBtn);
    }

    // Right: Spotlight
    if (pref("showSpotlight", true)) {
      rx -= 24;
      var spBtn = cls("UIButton").alloc().initWithFrame_([rx, 0, 24, barH]);
      var spImg = symImage(["magnifyingglass"], txtSz, 5);
      if (spImg) {
        spBtn.setImage_forState_(spImg, 0);
        spBtn.setTintColor_(pal.text);
      }
      regTap(spBtn, barHandlers, function () {
        revealAutoHiddenBar();
        fireHaptic();
        triggerSpotlight();
      });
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
    currentFrontApp = readFrontAppName();
    if (appNameLbl) safe(function () { appNameLbl.setText_(currentFrontApp); });
    if (clockLbl) safe(function () { clockLbl.setText_(formatClock(!!pref("showSeconds", false))); });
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
      after(pref("showSeconds", false) ? 1.0 : 5.0, tick);
    }
    after(1.5, tick);
  }

  // ---- Mac-Style Dock ----
  function isIconRunning(iconView) {
    return safe(function () {
      var icon = hasSel(iconView, "icon") ? iconView.icon() : null;
      if (!icon) return false;
      var app = hasSel(icon, "application") ? icon.application() : null;
      if (!app) return false;
      if (hasSel(app, "processState")) {
        var ps = app.processState();
        if (ps && hasSel(ps, "isRunning")) return !!ps.isRunning();
      }
      if (hasSel(app, "isRunning")) return !!app.isRunning();
      return false;
    }, false);
  }

  function bounceIcon(iconView) {
    safe(function () {
      var KA = cls("CAKeyframeAnimation");
      var NSNum = cls("NSNumber");
      if (!KA || !NSNum || !iconView) return;
      var anim = KA.animationWithKeyPath_("transform.translation.y");
      anim.setValues_([
        NSNum.numberWithDouble_(0.0),
        NSNum.numberWithDouble_(-16.0),
        NSNum.numberWithDouble_(0.0),
        NSNum.numberWithDouble_(-7.0),
        NSNum.numberWithDouble_(0.0)
      ]);
      anim.setDuration_(0.48);
      iconView.layer().addAnimation_forKey_(anim, "macDockBounce");
    });
  }

  function updateDockIcon(iconView, showDots, iconScale) {
    safe(function () {
      if (enabled && pref("macDock", true) && Math.abs(iconScale - 1.0) > 0.01) {
        iconView.layer().setValue_forKeyPath_(cls("NSNumber").numberWithDouble_(iconScale), "transform.scale");
      } else {
        iconView.layer().setValue_forKeyPath_(cls("NSNumber").numberWithDouble_(1.0), "transform.scale");
      }
    });

    safe(function () {
      var existing = hasSel(iconView, "viewWithTag:") ? iconView.viewWithTag_(DOT_TAG) : null;
      var running = enabled && pref("macDock", true) && showDots && isIconRunning(iconView);
      if (!running) {
        if (existing) existing.setHidden_(true);
        return;
      }
      var b = iconView.bounds();
      var iw = b && b.length >= 4 ? Number(b[2]) : 60;
      var ih = b && b.length >= 4 ? Number(b[3]) : 60;
      var dotFrame = [Math.round((iw - 4.5) / 2), Math.round(ih + 1), 4.5, 4.5];
      if (!existing) {
        var dot = cls("UIView").alloc().initWithFrame_(dotFrame);
        dot.setTag_(DOT_TAG);
        dot.setBackgroundColor_(rgba(1, 1, 1, 0.94));
        applyRadius(dot, 2.25);
        dot.setUserInteractionEnabled_(false);
        iconView.addSubview_(dot);
      } else {
        existing.setFrame_(dotFrame);
        existing.setHidden_(false);
      }
    });
  }

  function styleDockView(dockView) {
    if (!dockView) return;
    var dockOn = enabled && !!pref("macDock", true);
    var autoHide = dockOn && !!pref("autoHideDock", false);
    var style = strVal(pref("dockStyle", "Default"));
    var bgOp = Math.max(0.0, Math.min(1.0, floatPref("dockBackgroundOpacity", 0.7)));
    var iconScale = floatPref("dockIconSize", 0.85);
    var gap = floatPref("dockBottomGap", 6);
    var showDots = !!pref("openAppIndicators", true);

    safe(function () {
      dockView.setAlpha_(autoHide ? 0.0 : 1.0);
    });

    safe(function () {
      var dy = dockOn ? -(gap - 6) : 0;
      dockView.layer().setValue_forKeyPath_(cls("NSNumber").numberWithDouble_(dy), "transform.translation.y");
    });

    safe(function () {
      var bg = null;
      if (hasSel(dockView, "backgroundView")) bg = dockView.backgroundView();
      else if (hasSel(dockView, "dockBackgroundView")) bg = dockView.dockBackgroundView();
      if (!bg) return;
      var l = bg.layer();
      if (!dockOn) {
        bg.setAlpha_(1.0);
        l.setBorderWidth_(0.0);
        l.setShadowOpacity_(0.0);
        return;
      }
      bg.setAlpha_(bgOp);
      if (style === "Glass Shelf") {
        l.setBorderWidth_(1.0);
        l.setBorderColor_(rgba(1, 1, 1, 0.36).CGColor());
        l.setShadowColor_(rgba(0, 0, 0, 0.55).CGColor());
        l.setShadowOpacity_(0.42);
        l.setShadowRadius_(16.0);
        l.setShadowOffset_([0, 8]);
      } else if (style === "Frosted") {
        l.setBorderWidth_(0.75);
        l.setBorderColor_(rgba(1, 1, 1, 0.22).CGColor());
        l.setShadowColor_(rgba(0, 0, 0, 0.35).CGColor());
        l.setShadowOpacity_(0.28);
        l.setShadowRadius_(12.0);
        l.setShadowOffset_([0, 4]);
      } else {
        l.setBorderWidth_(0.6);
        l.setBorderColor_(rgba(1, 1, 1, 0.24).CGColor());
        l.setShadowOpacity_(0.22);
        l.setShadowRadius_(10.0);
      }
    });

    safe(function () {
      var listView = hasSel(dockView, "dockListView") ? dockView.dockListView() : null;
      if (!listView) return;
      var subs = listView.subviews();
      var n = arrLen(subs);
      for (var i = 0; i < n; i++) {
        var sv = arrAt(subs, i);
        if (sv && hasSel(sv, "icon")) updateDockIcon(sv, showDots, iconScale);
      }
    });
  }

  function walkForDock(view, depth) {
    if (!view || depth > 8) return;
    var cname = safe(function () { return strVal(view.class()); }, "");
    if (cname === "SBDockView" || cname === "SBFloatingDockPlatterView") {
      styleDockView(view);
    }
    var subs = safe(function () { return view.subviews(); }, null);
    var n = arrLen(subs);
    for (var i = 0; i < n; i++) walkForDock(arrAt(subs, i), depth + 1);
  }

  function styleAllDocks() {
    safe(function () {
      var sc = getActiveWindowScene();
      var wins = sc && hasSel(sc, "windows") ? sc.windows() : cls("UIApplication").sharedApplication().windows();
      var n = arrLen(wins);
      for (var i = 0; i < n; i++) {
        var w = arrAt(wins, i);
        if (w && w !== barWindow && w !== popWindow) walkForDock(w, 0);
      }
    });
  }

  // ---- Hooks ----
  var hooked = 0;

  if (cls("SBDockView")) {
    hook("SBDockView", "layoutSubviews", function (self, orig) {
      orig();
      styleDockView(self);
    });
    hooked++;
  }

  // Animate opening applications (Dock icon bounce) & Hide Icon Labels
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

  // MacHomeBar
  var homeBarClasses = ["MTStaticColorPillView", "MTLumaDodgePillView", "SBHomeGrabberView"];
  for (var h = 0; h < homeBarClasses.length; h++) {
    var hc = homeBarClasses[h];
    if (cls(hc)) {
      hook(hc, "setHidden:", function (self, orig, hidden) {
        if (enabled && pref("hideHomeBar", false)) {
          orig(true);
          return;
        }
        orig(hidden);
      });
      hook(hc, "setAlpha:", function (self, orig, alpha) {
        if (enabled && pref("hideHomeBar", false)) {
          orig(0.0);
          return;
        }
        orig(alpha);
      });
      hooked += 2;
    }
  }

  // MacPageDots
  if (cls("SBIconListPageControl")) {
    hook("SBIconListPageControl", "setHidden:", function (self, orig, hidden) {
      if (enabled && pref("hidePageDots", false)) {
        orig(true);
        return;
      }
      orig(hidden);
    });
    hook("SBIconListPageControl", "setAlpha:", function (self, orig, alpha) {
      if (enabled && pref("hidePageDots", false)) {
        orig(0.0);
        return;
      }
      orig(alpha);
    });
    hooked += 2;
  }

  // MacCCGrabber
  if (cls("CCUIHeaderPocketView")) {
    hook("CCUIHeaderPocketView", "setAlpha:", function (self, orig, alpha) {
      if (enabled && pref("hideCCGrabber", true)) {
        orig(0.0);
        return;
      }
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
