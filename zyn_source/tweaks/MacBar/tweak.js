// MacBar 1.0.0 — macOS-style Liquid Glass Menu Bar & Dock for jinsb (iOS 27+)
// Adapted for SpringBoard JS runtime on iPhone & iPad.
// Features: Floating macOS Menu Bar (Apple menu, live foreground app name, Go menu,
// Spotlight, live Battery & Clock status popover), About This iPhone modal card,
// macOS Dock glass rim & shadow, open-app indicator dots, and optional Hide Home Bar.

(function () {
  var VER = "1.0.0";
  var TAG_BASE = 775100;
  var TAG_MAX = 775980;
  var DOT_TAG = 775990;

  var enabled = true;
  var barWindow = null;
  var barHost = null;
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
  var battIconView = null;
  var currentFrontApp = "Finder";
  var barRect = [10, 54, 373, 28];
  var screenW = 393;
  var screenH = 852;
  var tickGen = 0;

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
      if (img) {
        return safe(function () { return img.imageWithRenderingMode_(2); }, img);
      }
    }
    return null;
  }

  function applyContinuousRadius(view, radius) {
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

  function makeLiquidGlassView(frame, radius, glassStyle, tintColor, fallbackBg, borderColor, interactive) {
    var container = cls("UIView").alloc().initWithFrame_(frame);
    applyContinuousRadius(container, radius);
    var usedGlass = false;
    safe(function () {
      var GlassCls = cls("UIGlassEffect");
      if (!GlassCls) return;
      var eff = hasSel(GlassCls, "effectWithStyle:") ? GlassCls.effectWithStyle_(glassStyle) : GlassCls.alloc().init();
      if (!eff) return;
      if (interactive && hasSel(eff, "setInteractive:")) safe(function () { eff.setInteractive_(true); });
      if (tintColor && hasSel(eff, "setTintColor:")) safe(function () { eff.setTintColor_(tintColor); });
      var vev = cls("UIVisualEffectView").alloc().initWithEffect_(eff);
      vev.setFrame_([0, 0, frame[2], frame[3]]);
      applyContinuousRadius(vev, radius);
      vev.setUserInteractionEnabled_(false);
      container.setBackgroundColor_(rgba(0, 0, 0, 0));
      container.addSubview_(vev);
      usedGlass = true;
    });
    if (!usedGlass) {
      container.setBackgroundColor_(fallbackBg);
    }
    if (borderColor) setBorder(container, 0.7, borderColor);
    return container;
  }

  function getPalette() {
    var themePref = strVal(pref("theme", "Liquid Glass (Dark)"));
    var isLight = themePref === "Liquid Glass (Light)";
    var isClear = themePref === "Clear Glass";
    if (isLight) {
      return {
        glassStyle: 0,
        barTint: rgba(0.95, 0.96, 0.98, 0.58),
        barFallback: rgba(0.95, 0.96, 0.98, 0.86),
        popTint: rgba(0.96, 0.97, 0.99, 0.76),
        popFallback: rgba(0.96, 0.97, 0.99, 0.94),
        border: rgba(0, 0, 0, 0.12),
        sep: rgba(0, 0, 0, 0.10),
        text: rgba(0.06, 0.06, 0.08, 0.96),
        sub: rgba(0.28, 0.28, 0.33, 0.85),
        accent: rgba(0.0, 0.48, 1.0, 1.0),
        danger: rgba(0.90, 0.22, 0.20, 1.0),
        green: rgba(0.18, 0.72, 0.32, 1.0)
      };
    }
    if (isClear) {
      return {
        glassStyle: 1,
        barTint: rgba(0.10, 0.11, 0.15, 0.20),
        barFallback: rgba(0.10, 0.11, 0.15, 0.55),
        popTint: rgba(0.10, 0.11, 0.15, 0.42),
        popFallback: rgba(0.10, 0.11, 0.15, 0.84),
        border: rgba(1, 1, 1, 0.24),
        sep: rgba(1, 1, 1, 0.14),
        text: rgba(1, 1, 1, 0.97),
        sub: rgba(0.84, 0.86, 0.92, 0.82),
        accent: rgba(0.32, 0.66, 1.0, 1.0),
        danger: rgba(1.0, 0.38, 0.36, 1.0),
        green: rgba(0.28, 0.86, 0.45, 1.0)
      };
    }
    return {
      glassStyle: 0,
      barTint: rgba(0.08, 0.09, 0.12, 0.56),
      barFallback: rgba(0.08, 0.09, 0.12, 0.86),
      popTint: rgba(0.10, 0.11, 0.15, 0.74),
      popFallback: rgba(0.10, 0.11, 0.15, 0.94),
      border: rgba(1, 1, 1, 0.18),
      sep: rgba(1, 1, 1, 0.12),
      text: rgba(1, 1, 1, 0.96),
      sub: rgba(0.75, 0.78, 0.84, 0.82),
      accent: rgba(0.28, 0.64, 1.0, 1.0),
      danger: rgba(1.0, 0.36, 0.34, 1.0),
      green: rgba(0.26, 0.85, 0.44, 1.0)
    };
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
      var g = Gen.alloc().initWithStyle_(0);
      g.impactOccurred();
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
        var st = safe(function () { return numVal(sc.activationState()); }, -1);
        if (st === 0) return sc;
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
        return;
      }
      var bc = cls("SBBacklightController");
      if (bc && hasSel(bc, "sharedInstance")) {
        var inst = bc.sharedInstance();
        if (inst && hasSel(inst, "setBacklightFactor:source:")) {
          inst.setBacklightFactor_source_(0.0, 1);
        }
      }
    });
  }

  function triggerSpotlight() {
    var done = safe(function () {
      var ic = cls("SBIconController");
      if (!ic || !hasSel(ic, "sharedInstance")) return false;
      var inst = ic.sharedInstance();
      if (inst && hasSel(inst, "presentSpotlightFromSource:")) {
        inst.presentSpotlightFromSource_(0);
        return true;
      }
      if (inst && hasSel(inst, "searchGesture")) {
        var sg = inst.searchGesture();
        if (sg && hasSel(sg, "revealAnimated:")) {
          sg.revealAnimated_(true);
          return true;
        }
      }
      return false;
    }, false);
    if (!done) {
      openPopover("go");
    }
  }

  function readFrontAppName() {
    return safe(function () {
      var sb = cls("UIApplication").sharedApplication();
      if (sb && hasSel(sb, "_accessibilityFrontMostApplication")) {
        var app = sb._accessibilityFrontMostApplication();
        if (app) {
          var dn = hasSel(app, "displayName") ? strVal(app.displayName()) : "";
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
      var pct = lv >= 0 ? Math.round(lv * 100) : -1;
      return { pct: pct, charging: st === 2 || st === 3, state: st };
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
    var timeStr = h12 + ":" + mm + (showSec ? ":" + ss : "") + " " + ampm;
    if (screenW >= 600) {
      return days[now.getDay()] + " " + months[now.getMonth()] + " " + now.getDate() + "  " + timeStr;
    }
    return timeStr;
  }

  function formatFullDate() {
    var now = new Date();
    var days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    var months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    return days[now.getDay()] + ", " + months[now.getMonth()] + " " + now.getDate();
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
    for (var i = 0; i < items.length; i++) {
      totalH += items[i].sep ? sepH : rowH;
    }
    if (x + w > screenW - 10) x = screenW - w - 10;
    if (x < 10) x = 10;

    var card = makeLiquidGlassView([x, y, w, totalH], 14, pal.glassStyle, pal.popTint, pal.popFallback, pal.border, true);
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
      applyContinuousRadius(btn, 8);
      if (it.sym) {
        var ic = symImage([it.sym], 13.5, 4);
        if (ic) {
          var iv = cls("UIImageView").alloc().initWithFrame_([10, 9, 16, 16]);
          iv.setImage_(ic);
          iv.setTintColor_(it.danger ? pal.danger : (it.accent ? pal.accent : pal.text));
          iv.setContentMode_(1);
          iv.setUserInteractionEnabled_(false);
          btn.addSubview_(iv);
        }
      }
      var lx = it.sym ? 32 : 12;
      var lbl = makeLabel([lx, 0, w - lx - 18, rowH], it.title, font(13.5, it.bold ? "semi" : "med"), it.danger ? pal.danger : pal.text, 0);
      lbl.setUserInteractionEnabled_(false);
      btn.addSubview_(lbl);
      if (it.right) {
        var rl = makeLabel([w - 92, 0, 74, rowH], it.right, font(11.5, "reg"), pal.sub, 2);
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

    popWindow.setFrame_([0, 0, screenW, screenH]);
    popWindow.setHidden_(false);
    popWindow.setUserInteractionEnabled_(true);
    popHost.setFrame_([0, 0, screenW, screenH]);

    var root = cls("UIView").alloc().initWithFrame_([0, 0, screenW, screenH]);
    var scrim = cls("UIButton").alloc().initWithFrame_([0, 0, screenW, screenH]);
    scrim.setBackgroundColor_(rgba(0, 0, 0, 0.34));
    regTap(scrim, popHandlers, function () { dismissPopover(); });
    root.addSubview_(scrim);

    var cardW = Math.min(310, screenW - 36);
    var cardH = 266;
    var cx = Math.round((screenW - cardW) / 2);
    var cy = Math.round((screenH - cardH) / 2);
    var card = makeLiquidGlassView([cx, cy, cardW, cardH], 22, pal.glassStyle, pal.popTint, pal.popFallback, pal.border, true);

    // macOS traffic lights (red closes modal)
    var lights = [
      { col: rgba(1.0, 0.37, 0.34, 1.0), close: true },
      { col: rgba(1.0, 0.74, 0.18, 1.0), close: false },
      { col: rgba(0.16, 0.79, 0.25, 1.0), close: false }
    ];
    for (var i = 0; i < lights.length; i++) {
      var dot = cls("UIButton").alloc().initWithFrame_([14 + i * 18, 14, 12, 12]);
      dot.setBackgroundColor_(lights[i].col);
      applyContinuousRadius(dot, 6);
      if (lights[i].close) {
        regTap(dot, popHandlers, function () { fireHaptic(); dismissPopover(); });
      }
      card.addSubview_(dot);
    }

    var devImg = symImage([screenW >= 600 ? "ipad" : "iphone"], 36, 3);
    if (devImg) {
      var iv = cls("UIImageView").alloc().initWithFrame_([Math.round((cardW - 44) / 2), 34, 44, 44]);
      iv.setImage_(devImg);
      iv.setTintColor_(pal.text);
      iv.setContentMode_(1);
      card.addSubview_(iv);
    }

    var modelTitle = screenW >= 600 ? "iPad" : "iPhone";
    card.addSubview_(makeLabel([16, 84, cardW - 32, 24], modelTitle, font(19, "bold"), pal.text, 1));
    card.addSubview_(makeLabel([16, 108, cardW - 32, 16], "iOS " + strVal(device.system) + "  •  " + strVal(device.model), font(12, "med"), pal.sub, 1));

    var batt = readBattery();
    var battText = batt.pct >= 0 ? (batt.pct + "%" + (batt.charging ? " (Charging)" : "")) : "Unknown";
    var rows = [
      ["Display", Math.round(screenW) + " × " + Math.round(screenH) + " pt"],
      ["Battery", battText],
      ["Active App", currentFrontApp],
      ["MacBar", "v" + VER + "  •  ZYN"]
    ];
    var ry = 138;
    for (var r = 0; r < rows.length; r++) {
      card.addSubview_(makeLabel([20, ry, 92, 22], rows[r][0], font(12.5, "semi"), pal.sub, 2));
      card.addSubview_(makeLabel([122, ry, cardW - 140, 22], rows[r][1], font(12.5, "med"), pal.text, 0));
      ry += 24;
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
      card = buildMenuCard(barRect[0], py, 218, [
        { title: "About This " + (screenW >= 600 ? "iPad" : "iPhone"), sym: "info.circle", onTap: function () { showAboutModal(); } },
        { sep: true },
        { title: "System Settings…", sym: "gearshape", onTap: function () { openApp("com.apple.Preferences", "App-prefs:"); } },
        { title: "App Store…", sym: "bag", onTap: function () { openApp("com.apple.AppStore", "itms-apps://"); } },
        { sep: true },
        { title: "Refresh Dock Style", sym: "dock.rectangle", onTap: function () { styleAllDocks(); } },
        { title: "Lock Screen", sym: "lock.fill", onTap: function () { lockDevice(); } },
        { sep: true },
        { title: "Hide Menu Bar (60s)", sym: "eye.slash", onTap: function () { temporarilyHideBar(60); } }
      ], pal);
    } else if (kind === "go") {
      card = buildMenuCard(barRect[0] + 44, py, 206, [
        { title: "Files", sym: "folder", onTap: function () { openApp("com.apple.DocumentsApp", "shareddocuments://"); } },
        { title: "Safari", sym: "safari", onTap: function () { openApp("com.apple.mobilesafari", "https://"); } },
        { title: "Photos", sym: "photo.on.rectangle", onTap: function () { openApp("com.apple.mobileslideshow", "photos-redirect://"); } },
        { title: "Messages", sym: "message", onTap: function () { openApp("com.apple.MobileSMS", "sms://"); } },
        { title: "Notes", sym: "note.text", onTap: function () { openApp("com.apple.mobilenotes", "mobilenotes://"); } },
        { sep: true },
        { title: "Settings", sym: "gearshape", onTap: function () { openApp("com.apple.Preferences", "App-prefs:"); } }
      ], pal);
    } else if (kind === "status") {
      var batt = readBattery();
      var bStr = batt.pct >= 0 ? (batt.pct + "%" + (batt.charging ? " ⚡" : "")) : "—";
      card = buildMenuCard(screenW - 224, py, 214, [
        { title: formatFullDate(), sym: "calendar", bold: true },
        { title: "Battery", sym: batt.charging ? "battery.100.bolt" : "battery.100", right: bStr },
        { title: "Front App", sym: "macwindow", right: currentFrontApp },
        { sep: true },
        { title: "Wi-Fi & Network…", sym: "wifi", onTap: function () { openApp("com.apple.Preferences", "App-prefs:WIFI"); } },
        { title: "Battery Settings…", sym: "bolt.circle", onTap: function () { openApp("com.apple.Preferences", "App-prefs:BATTERY_USAGE"); } }
      ], pal);
    }

    if (card) root.addSubview_(card);
    popHost.addSubview_(root);
    activePopover = root;
  }

  function temporarilyHideBar(seconds) {
    if (!barWindow) return;
    safe(function () { barWindow.setHidden_(true); });
    after(seconds, function () {
      if (enabled && barWindow) {
        safe(function () { barWindow.setHidden_(false); });
      }
    });
  }

  // ---- Menu Bar Window ----
  function buildMenuBar() {
    getScreenSize();
    ensureUIControlHook();

    var isPad = screenW >= 600;
    var posPref = strVal(pref("barPosition", "Below Island"));
    var topEdge = isPad || posPref === "Top Edge";
    var barH = isPad ? 26 : 28;
    var barX = topEdge ? (isPad ? 0 : 8) : 10;
    var barW = screenW - barX * 2;
    var barY = topEdge ? (isPad ? 0 : 4) : 54;
    barRect = [barX, barY, barW, barH];

    if (!barWindow) {
      var scene = getActiveWindowScene();
      var win = scene ? safe(function () { return cls("UIWindow").alloc().initWithWindowScene_(scene); }, null) : null;
      if (!win) win = cls("UIWindow").alloc().initWithFrame_(barRect);
      if (!win) {
        log("[MacBar] ERROR: failed to create bar UIWindow");
        return;
      }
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
    // Clear existing subviews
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
    var radius = isPad && topEdge ? 0 : Math.round(barH / 2);
    var bg = makeLiquidGlassView([0, 0, barW, barH], radius, pal.glassStyle, pal.barTint, pal.barFallback, pal.border, true);
    barHost.addSubview_(bg);

    // Left: Apple logo button
    var appleBtn = cls("UIButton").alloc().initWithFrame_([6, 0, 28, barH]);
    var appleImg = symImage(["apple.logo"], 13, 6);
    if (appleImg) {
      appleBtn.setImage_forState_(appleImg, 0);
      appleBtn.setTintColor_(pal.text);
    } else {
      appleBtn.setTitle_forState_("", 0);
      appleBtn.setTitleColor_forState_(pal.text, 0);
    }
    regTap(appleBtn, barHandlers, function () { fireHaptic(); openPopover("apple"); });
    bg.addSubview_(appleBtn);

    // Left: Active App Name (bold)
    appNameLbl = makeLabel([34, 0, 106, barH], currentFrontApp, font(12.5, "bold"), pal.text, 0);
    var appBtn = cls("UIButton").alloc().initWithFrame_([34, 0, 106, barH]);
    regTap(appBtn, barHandlers, function () { fireHaptic(); showAboutModal(); });
    bg.addSubview_(appNameLbl);
    bg.addSubview_(appBtn);

    // Left: Go menu button
    var goX = isPad ? 148 : 138;
    var goBtn = cls("UIButton").alloc().initWithFrame_([goX, 0, 34, barH]);
    var goLbl = makeLabel([0, 0, 34, barH], "Go", font(12.5, "med"), pal.text, 1);
    goLbl.setUserInteractionEnabled_(false);
    goBtn.addSubview_(goLbl);
    regTap(goBtn, barHandlers, function () { fireHaptic(); openPopover("go"); });
    bg.addSubview_(goBtn);

    // Right: Clock + Status button
    var clockW = isPad ? 142 : (pref("showSeconds", false) ? 84 : 68);
    var clockX = barW - clockW - 8;
    clockLbl = makeLabel([clockX, 0, clockW, barH], formatClock(!!pref("showSeconds", false)), font(12, "tab"), pal.text, 2);
    bg.addSubview_(clockLbl);

    // Right: Battery %
    var battW = 46;
    var battX = clockX - battW - 2;
    battLbl = makeLabel([battX, 0, battW, barH], "", font(11.5, "tab"), pal.sub, 2);
    bg.addSubview_(battLbl);

    var statusTap = cls("UIButton").alloc().initWithFrame_([battX, 0, barW - battX, barH]);
    regTap(statusTap, barHandlers, function () { fireHaptic(); openPopover("status"); });
    bg.addSubview_(statusTap);

    // Right: Spotlight icon
    var spotX = battX - 26;
    var spotBtn = cls("UIButton").alloc().initWithFrame_([spotX, 0, 26, barH]);
    var spotImg = symImage(["magnifyingglass"], 12.5, 5);
    if (spotImg) {
      spotBtn.setImage_forState_(spotImg, 0);
      spotBtn.setTintColor_(pal.text);
    }
    regTap(spotBtn, barHandlers, function () { fireHaptic(); triggerSpotlight(); });
    bg.addSubview_(spotBtn);

    barWindow.setHidden_(!enabled);
    updateBarStatus();
  }

  function updateBarStatus() {
    if (!enabled) return;
    currentFrontApp = readFrontAppName();
    if (appNameLbl) safe(function () { appNameLbl.setText_(currentFrontApp); });
    if (clockLbl) safe(function () { clockLbl.setText_(formatClock(!!pref("showSeconds", false))); });
    if (battLbl) {
      var b = readBattery();
      var txt = b.pct >= 0 ? (b.pct + "%" + (b.charging ? "⚡" : "")) : "";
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
        if (pref("runningDots", true)) styleAllDocks();
      }
      var interval = pref("showSeconds", false) ? 1.0 : 5.0;
      after(interval, tick);
    }
    after(1.5, tick);
  }

  // ---- macOS Dock Styling & Open App Indicator Dots ----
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

  function updateDockIconDot(iconView, showDots) {
    safe(function () {
      var existing = hasSel(iconView, "viewWithTag:") ? iconView.viewWithTag_(DOT_TAG) : null;
      var running = enabled && showDots && isIconRunning(iconView);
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
        dot.setBackgroundColor_(rgba(1, 1, 1, 0.92));
        applyContinuousRadius(dot, 2.25);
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
    var doRim = enabled && !!pref("macDock", true);
    var doDots = enabled && !!pref("runningDots", true);

    safe(function () {
      var bg = null;
      if (hasSel(dockView, "backgroundView")) bg = dockView.backgroundView();
      else if (hasSel(dockView, "dockBackgroundView")) bg = dockView.dockBackgroundView();
      if (bg) {
        var l = bg.layer();
        if (doRim) {
          l.setBorderWidth_(0.75);
          l.setBorderColor_(rgba(1, 1, 1, 0.26).CGColor());
          l.setShadowColor_(rgba(0, 0, 0, 0.45).CGColor());
          l.setShadowOpacity_(0.32);
          l.setShadowRadius_(14.0);
          l.setShadowOffset_([0, 6]);
        } else {
          l.setBorderWidth_(0.0);
          l.setShadowOpacity_(0.0);
        }
      }
    });

    safe(function () {
      var listView = hasSel(dockView, "dockListView") ? dockView.dockListView() : null;
      if (!listView) return;
      var subs = listView.subviews();
      var n = arrLen(subs);
      for (var i = 0; i < n; i++) {
        var sv = arrAt(subs, i);
        if (sv && hasSel(sv, "icon")) {
          updateDockIconDot(sv, doDots);
        }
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
    for (var i = 0; i < n; i++) {
      walkForDock(arrAt(subs, i), depth + 1);
    }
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

  // Optional Hide Home Bar (from MacHomeBar)
  var pillClasses = ["MTStaticColorPillView", "MTLumaDodgePillView"];
  for (var p = 0; p < pillClasses.length; p++) {
    var pc = pillClasses[p];
    if (cls(pc)) {
      hook(pc, "setHidden:", function (self, orig, hidden) {
        if (enabled && pref("hideHomeBar", false)) {
          orig(true);
          return;
        }
        orig(hidden);
      });
      hook(pc, "setAlpha:", function (self, orig, alpha) {
        if (enabled && pref("hideHomeBar", false)) {
          orig(0.0);
          return;
        }
        orig(alpha);
      });
      hooked += 2;
    }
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

  // Boot cleanly on next runloop tick
  after(0.4, function () {
    buildMenuBar();
    styleAllDocks();
    startTicker();
    log("[MacBar] " + VER + " " + device.model + " iOS " + device.system + " hooks: " + hooked + " bar: " + JSON.stringify(barRect));
  });
})();
