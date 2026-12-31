// AppData — Exact port of Fouad Raheb's real iOS AppData tweak for jinsb (iOS 27.0.1)
// Long-press any app icon -> "AppData" to open the full blurred bottom sheet:
// Header (58x58 icon, name, bundle ID, version — disk usage, App Store button),
// MANAGE (5-button action bar + More Info page), CONTAINERS (Bundle, Data), APP GROUPS.

(function () {
  var VER = "1.0.8";
  var ITEM_TYPE = "com.nightvibes33.appdata.open";
  var TAG_BASE = 773100;
  var TAG_MAX = 773999;

  var enabled = true;
  var activeOverlay = null;
  var activeWindow = null;
  var activeHandlers = {};
  var nextTag = TAG_BASE;
  var lastTapMs = 0;
  var uiControlHooked = false;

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

  function dictKeys(dict) {
    if (!dict) return [];
    if (typeof dict === "object" && !hasSel(dict, "allKeys")) {
      return Object.keys(dict);
    }
    return safe(function () {
      var ks = dict.allKeys();
      var out = [];
      var c = arrLen(ks);
      for (var i = 0; i < c; i++) {
        var s = strVal(arrAt(ks, i));
        if (s) out.push(s);
      }
      return out;
    }, []);
  }

  function dictGet(dict, key) {
    if (!dict) return null;
    if (typeof dict === "object" && !hasSel(dict, "objectForKey:")) {
      return dict[key];
    }
    return safe(function () { return dict.objectForKey_(key); }, null);
  }

  function nsArrayToJs(arr, maxItems) {
    var out = [];
    if (!arr) return out;
    var cap = maxItems || 100;
    var c = arrLen(arr);
    if (c > cap) c = cap;
    for (var i = 0; i < c; i++) {
      var s = strVal(arrAt(arr, i));
      if (s) out.push(s);
    }
    return out;
  }

  function formatBytes(b) {
    if (!b || b <= 0) return "0 B";
    var units = ["B", "KB", "MB", "GB"];
    var u = 0;
    var n = b;
    while (n >= 1000 && u < units.length - 1) {
      n /= 1000;
      u++;
    }
    return (u === 0 ? Math.round(n) : n.toFixed(n >= 100 ? 0 : 1)) + " " + units[u];
  }

  function copyText(text) {
    if (!text) return false;
    return safe(function () {
      var pb = cls("UIPasteboard").generalPasteboard();
      if (pb) {
        pb.setString_(String(text));
        return true;
      }
      return false;
    }, false);
  }

  function openURLString(urlStr) {
    if (!urlStr) return false;
    return safe(function () {
      var url = cls("NSURL").URLWithString_(String(urlStr));
      if (!url) return false;
      var app = cls("UIApplication").sharedApplication();
      if (app && hasSel(app, "openURL:options:completionHandler:")) {
        app.openURL_options_completionHandler_(url, null, null);
        return true;
      }
      if (app && hasSel(app, "openURL:")) {
        app.openURL_(url);
        return true;
      }
      return false;
    }, false);
  }

  function rgba(r, g, b, a) {
    return cls("UIColor").colorWithRed_green_blue_alpha_(r, g, b, a === undefined ? 1 : a);
  }

  function font(size, weight) {
    var UF = cls("UIFont");
    if (weight === "bold") return UF.boldSystemFontOfSize_(size);
    if (weight === "semi") return safe(function () { return UF.systemFontOfSize_weight_(size, 0.23); }, UF.boldSystemFontOfSize_(size));
    if (weight === "med") return safe(function () { return UF.systemFontOfSize_weight_(size, 0.12); }, UF.systemFontOfSize_(size));
    return UF.systemFontOfSize_(size);
  }

  function symImage(names, ptSize) {
    var UIImage = cls("UIImage");
    if (!UIImage) return null;
    var cfg = null;
    if (ptSize && cls("UIImageSymbolConfiguration")) {
      cfg = safe(function () {
        return cls("UIImageSymbolConfiguration").configurationWithPointSize_weight_(ptSize, 4);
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

  function regTap(ctrl, fn) {
    var t = nextTag++;
    if (nextTag >= TAG_MAX) nextTag = TAG_BASE + 1;
    activeHandlers[t] = fn;
    ctrl.setTag_(t);
    ctrl.addTarget_action_forControlEvents_(ctrl, "layoutIfNeeded", 64);
    return t;
  }

  // ---- Exact ADAppearance Palette ----
  function getPalette() {
    var themePref = strVal(pref("theme", "Dark"));
    var isDark = themePref !== "Light";
    if (isDark) {
      return {
        isDark: true,
        blurStyle: 2, // UIBlurEffectStyleDark
        sheetFallbackBg: rgba(0.11, 0.11, 0.12, 0.94),
        primaryText: rgba(1, 1, 1, 1),
        secondaryText: rgba(0.922, 0.922, 0.961, 0.6),
        actionIconTint: rgba(0.557, 0.557, 0.577, 1),
        headerText: rgba(0.557, 0.557, 0.577, 1),
        separator: rgba(0.329, 0.329, 0.345, 0.6),
        chevron: rgba(0.922, 0.922, 0.961, 0.3),
        tintBlue: rgba(0.04, 0.52, 1.0, 1),
        dangerRed: rgba(1.0, 0.27, 0.23, 1),
        toastBg: rgba(0.18, 0.18, 0.2, 0.96)
      };
    }
    return {
      isDark: false,
      blurStyle: 12, // UIBlurEffectStyleSystemThinMaterialLight
      sheetFallbackBg: rgba(0.96, 0.96, 0.97, 0.95),
      primaryText: rgba(0, 0, 0, 1),
      secondaryText: rgba(0.235, 0.235, 0.263, 0.75),
      actionIconTint: rgba(0.235, 0.235, 0.263, 0.70),
      headerText: rgba(0.39, 0.39, 0.39, 1),
      separator: rgba(0.329, 0.329, 0.345, 0.45),
      chevron: rgba(0.235, 0.235, 0.263, 0.3),
      tintBlue: rgba(0.0, 0.48, 1.0, 1),
      dangerRed: rgba(0.9, 0.2, 0.18, 1),
      toastBg: rgba(0.12, 0.12, 0.14, 0.94)
    };
  }

  // ---- AppData Extraction (mirrors ADAppData.m) ----
  function getBundleID(iconView) {
    if (!iconView) return null;
    if (hasSel(iconView, "isFolderIcon") && safe(function () { return iconView.isFolderIcon(); }, false)) return null;
    var bid = null;
    if (hasSel(iconView, "applicationBundleIdentifier")) {
      bid = safe(function () { return strVal(iconView.applicationBundleIdentifier()); }, "");
    }
    if (!bid && hasSel(iconView, "applicationBundleIdentifierForShortcuts")) {
      bid = safe(function () { return strVal(iconView.applicationBundleIdentifierForShortcuts()); }, "");
    }
    if (!bid && hasSel(iconView, "icon")) {
      var ic = safe(function () { return iconView.icon(); }, null);
      if (ic && hasSel(ic, "applicationBundleID")) {
        bid = safe(function () { return strVal(ic.applicationBundleID()); }, "");
      }
      if (!bid && ic && hasSel(ic, "leafIdentifier")) {
        bid = safe(function () { return strVal(ic.leafIdentifier()); }, "");
      }
    }
    if (!bid || bid === "(null)" || bid.indexOf(".") === -1) return null;
    return bid;
  }

  function getSBApplication(bid) {
    return safe(function () {
      var ctrl = cls("SBApplicationController").sharedInstance();
      if (ctrl && hasSel(ctrl, "applicationWithBundleIdentifier:")) {
        return ctrl.applicationWithBundleIdentifier_(bid);
      }
      return null;
    }, null);
  }

  function getIconImage(iconView) {
    if (!iconView) return null;
    var img = safe(function () {
      if (hasSel(iconView, "iconImageView")) {
        var iv = iconView.iconImageView();
        if (iv && hasSel(iv, "contentsImage")) {
          var ci = iv.contentsImage();
          if (ci) return ci;
        }
        if (iv && hasSel(iv, "image")) {
          var im = iv.image();
          if (im) return im;
        }
      }
      return null;
    }, null);
    if (img) return img;
    return safe(function () {
      if (hasSel(iconView, "iconImageSnapshot")) return iconView.iconImageSnapshot();
      return null;
    }, null);
  }

  function getBadgeCount(sbApp) {
    if (!sbApp) return 0;
    return safe(function () {
      if (hasSel(sbApp, "badgeValue")) return numVal(sbApp.badgeValue());
      if (hasSel(sbApp, "badgeNumberOrString")) return numVal(sbApp.badgeNumberOrString());
      return 0;
    }, 0);
  }

  function setBadgeCount(sbApp, val) {
    if (!sbApp) return false;
    return safe(function () {
      var n = cls("NSNumber").numberWithInteger_(val);
      if (hasSel(sbApp, "setBadgeValue:")) {
        sbApp.setBadgeValue_(val === 0 ? null : n);
        return true;
      }
      if (hasSel(sbApp, "setBadgeNumberOrString:")) {
        sbApp.setBadgeNumberOrString_(val === 0 ? null : n);
        return true;
      }
      return false;
    }, false);
  }

  function dirItemCount(path) {
    if (!path) return 0;
    return safe(function () {
      var fm = cls("NSFileManager").defaultManager();
      var items = fm.contentsOfDirectoryAtPath_error_(path, null);
      return arrLen(items);
    }, 0);
  }

  function deleteContentsOfDir(path) {
    if (!path) return 0;
    var removed = 0;
    safe(function () {
      var fm = cls("NSFileManager").defaultManager();
      if (!fm.fileExistsAtPath_(path)) return;
      var items = fm.contentsOfDirectoryAtPath_error_(path, null);
      if (!items) return;
      var count = arrLen(items);
      for (var i = 0; i < count; i++) {
        var name = strVal(arrAt(items, i));
        if (!name || name === "." || name === "..") continue;
        if (fm.removeItemAtPath_error_(path + "/" + name, null)) removed++;
      }
    });
    return removed;
  }

  function gatherAppData(iconView, bid) {
    var sbApp = getSBApplication(bid);
    var proxy = safe(function () {
      var P = cls("LSApplicationProxy");
      return P ? P.applicationProxyForIdentifier_(bid) : null;
    }, null);

    var name = safe(function () {
      if (sbApp && hasSel(sbApp, "displayName")) return strVal(sbApp.displayName());
      return "";
    }, "");
    if (!name && proxy) {
      name = safe(function () {
        if (hasSel(proxy, "localizedName")) return strVal(proxy.localizedName());
        return "";
      }, "");
    }
    if (!name) name = bid;

    var version = "N/A";
    var internalVersion = "";
    if (proxy) {
      var sv = safe(function () { return hasSel(proxy, "shortVersionString") ? strVal(proxy.shortVersionString()) : ""; }, "");
      var bv = safe(function () { return hasSel(proxy, "bundleVersion") ? strVal(proxy.bundleVersion()) : ""; }, "");
      if (sv) version = sv;
      else if (bv) version = bv;
      internalVersion = bv;
    }

    var bundlePath = safe(function () {
      if (!proxy) return "";
      var u = hasSel(proxy, "bundleURL") ? proxy.bundleURL() : null;
      if (!u && hasSel(proxy, "bundleContainerURL")) u = proxy.bundleContainerURL();
      return u ? strVal(u.path()) : "";
    }, "");

    var dataPath = safe(function () {
      if (!proxy || !hasSel(proxy, "dataContainerURL")) return "";
      var u = proxy.dataContainerURL();
      return u ? strVal(u.path()) : "";
    }, "");

    var appGroups = [];
    safe(function () {
      if (!proxy || !hasSel(proxy, "groupContainerURLs")) return;
      var dict = proxy.groupContainerURLs();
      if (!dict) return;
      var keys = dictKeys(dict);
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        var u = dictGet(dict, k);
        var p = u ? (typeof u === "string" ? u : safe(function () { return strVal(u.path()); }, strVal(u))) : "";
        if (k && p) appGroups.push({ id: k, path: p });
      }
      appGroups.sort(function (a, b) {
        return a.id.toLowerCase() < b.id.toLowerCase() ? -1 : 1;
      });
    });

    var staticBytes = safe(function () {
      return (proxy && hasSel(proxy, "staticDiskUsage")) ? numVal(proxy.staticDiskUsage()) : 0;
    }, 0);
    var dynamicBytes = safe(function () {
      return (proxy && hasSel(proxy, "dynamicDiskUsage")) ? numVal(proxy.dynamicDiskUsage()) : 0;
    }, 0);

    var appStoreVendable = safe(function () {
      return (proxy && hasSel(proxy, "isAppStoreVendable")) ? !!proxy.isAppStoreVendable() : false;
    }, false);
    var itemID = safe(function () {
      return (proxy && hasSel(proxy, "itemID")) ? numVal(proxy.itemID()) : 0;
    }, 0);

    var isSystemApp = !appStoreVendable && bundlePath.indexOf("/Applications/") !== -1;

    return {
      bid: bid,
      name: name,
      version: version,
      internalVersion: internalVersion || "N/A",
      bundlePath: bundlePath,
      dataPath: dataPath,
      appGroups: appGroups,
      staticBytes: staticBytes,
      dynamicBytes: dynamicBytes,
      cacheItems: -1,
      dataSizeBytes: dynamicBytes,
      badgeCount: getBadgeCount(sbApp),
      hasAppStoreApp: itemID > 0,
      itemID: itemID,
      appStoreVendable: appStoreVendable,
      isSystemApp: isSystemApp,
      iconImage: getIconImage(iconView),
      sbApp: sbApp
    };
  }

  function loadMoreInfo(data) {
    var internalVersion = data.internalVersion || "N/A";
    var minimumOSVersion = "N/A";
    var platformVersion = "N/A";
    var urlSchemes = [];
    var queriesSchemes = [];
    var activityTypes = [];
    var backgroundModes = [];
    var entitlements = [];

    safe(function () {
      var P = cls("LSApplicationProxy");
      var proxy = P ? P.applicationProxyForIdentifier_(data.bid) : null;
      if (proxy && hasSel(proxy, "entitlements")) {
        var ent = proxy.entitlements();
        if (ent) {
          entitlements = dictKeys(ent).slice(0, 80);
          entitlements.sort();
        }
      }
    });

    if (data.bundlePath) {
      safe(function () {
        var plist = cls("NSDictionary").dictionaryWithContentsOfFile_(data.bundlePath + "/Info.plist");
        if (!plist) return;
        var minOS = dictGet(plist, "MinimumOSVersion");
        if (minOS) minimumOSVersion = strVal(minOS);
        var iv = dictGet(plist, "CFBundleVersion");
        if (iv) internalVersion = strVal(iv);
        var pv = dictGet(plist, "DTPlatformVersion");
        if (pv) platformVersion = strVal(pv);
        if (platformVersion === "N/A") {
          var pb = dictGet(plist, "DTPlatformBuild");
          if (pb) platformVersion = strVal(pb);
        }
        var urlTypes = dictGet(plist, "CFBundleURLTypes");
        var tc = arrLen(urlTypes);
        for (var ti = 0; ti < tc; ti++) {
          var ut = arrAt(urlTypes, ti);
          var sc = dictGet(ut, "CFBundleURLSchemes");
          var arr = nsArrayToJs(sc, 40);
          for (var si = 0; si < arr.length; si++) urlSchemes.push(arr[si]);
        }
        queriesSchemes = nsArrayToJs(dictGet(plist, "LSApplicationQueriesSchemes"), 60);
        activityTypes = nsArrayToJs(dictGet(plist, "NSUserActivityTypes"), 40);
        backgroundModes = nsArrayToJs(dictGet(plist, "UIBackgroundModes"), 30);
      });
    }

    return {
      internalVersion: internalVersion,
      minimumOSVersion: minimumOSVersion,
      platformVersion: platformVersion,
      urlSchemes: urlSchemes,
      queriesSchemes: queriesSchemes,
      activityTypes: activityTypes,
      backgroundModes: backgroundModes,
      entitlements: entitlements
    };
  }

  // ---- UI Builders (exact Fouad Raheb AppData layout) ----
  function dismissSheet() {
    if (activeOverlay) {
      safe(function () { activeOverlay.removeFromSuperview(); });
      activeOverlay = null;
    }
    if (activeWindow) {
      safe(function () { activeWindow.setHidden_(true); });
      safe(function () { activeWindow.setRootViewController_(null); });
      activeWindow = null;
    }
    activeHandlers = {};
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

  function makeLabel(frame, text, fnt, col, align, lines, lineBreak) {
    var lbl = cls("UILabel").alloc().initWithFrame_(frame);
    lbl.setText_(text || "");
    lbl.setFont_(fnt);
    lbl.setTextColor_(col);
    lbl.setTextAlignment_(align || 0);
    lbl.setNumberOfLines_(lines === undefined ? 1 : lines);
    if (lineBreak !== undefined) lbl.setLineBreakMode_(lineBreak);
    return lbl;
  }

  function makeSeparator(x, y, w, pal) {
    var v = cls("UIView").alloc().initWithFrame_([x, y, w, 0.5]);
    v.setBackgroundColor_(pal.separator);
    return v;
  }

  function makeChevron(x, y, pal) {
    var img = symImage(["chevron.right"], 13);
    if (img) {
      var iv = cls("UIImageView").alloc().initWithFrame_([x, y, 10, 14]);
      iv.setImage_(img);
      iv.setTintColor_(pal.chevron);
      iv.setContentMode_(1); // ScaleAspectFit
      return iv;
    }
    return makeLabel([x - 4, y - 3, 16, 20], "›", font(19, "reg"), pal.chevron, 2, 1);
  }

  function ensureUIControlHook() {
    if (uiControlHooked) return;
    uiControlHooked = true;
    if (cls("UIControl")) {
      hook("UIControl", "sendAction:to:forEvent:", function (self, orig, action, target, event) {
        if (activeOverlay) {
          var t = safe(function () { return self.tag(); }, 0);
          if (t >= TAG_BASE && t < TAG_MAX && activeHandlers[t]) {
            activeHandlers[t]();
            return;
          }
        }
        orig();
      });
    }
  }

  function presentAppDataSheet(iconView, bid, preIconImg) {
    try {
      ensureUIControlHook();
      presentAppDataSheetImpl(iconView, bid, preIconImg);
    } catch (e) {
      log("[AppData] sheet error: " + String(e));
    }
  }

  function presentAppDataSheetImpl(iconView, bid, preIconImg) {
    dismissSheet();

    var data = gatherAppData(iconView, bid);
    if (!data.iconImage && preIconImg) data.iconImage = preIconImg;
    var pal = getPalette();

    var sw = device.width || 393;
    var sh = device.height || 852;

    var scene = getActiveWindowScene();
    var win = null;
    if (scene) {
      win = safe(function () { return cls("UIWindow").alloc().initWithWindowScene_(scene); }, null);
    }
    if (!win) {
      win = cls("UIWindow").alloc().initWithFrame_([0, 0, sw, sh]);
    }
    win.setFrame_([0, 0, sw, sh]);
    win.setBackgroundColor_(rgba(0, 0, 0, 0));
    win.setWindowLevel_(2005);
    var vc = cls("UIViewController").alloc().init();
    var host = vc.view();
    host.setFrame_([0, 0, sw, sh]);
    host.setBackgroundColor_(rgba(0, 0, 0, 0));
    win.setRootViewController_(vc);
    activeWindow = win;
    whenGone(win, "setHidden:", 1);

    var overlay = cls("UIView").alloc().initWithFrame_([0, 0, sw, sh]);
    overlay.setBackgroundColor_(rgba(0, 0, 0, 0.42));
    activeOverlay = overlay;

    // Backdrop tap-to-dismiss button
    var bgBtn = cls("UIButton").alloc().initWithFrame_([0, 0, sw, sh]);
    regTap(bgBtn, dismissSheet);
    overlay.addSubview_(bgBtn);

    // Full-width bottom-anchored sheet (ADDataViewController.m: cornerRadius 15, top corners only)
    var sheetH = Math.min(Math.round(sh * 0.68), 580);
    var sheetY = sh - sheetH;
    var sheet = cls("UIView").alloc().initWithFrame_([0, sheetY, sw, sheetH]);
    sheet.setBackgroundColor_(pal.sheetFallbackBg);
    var sLayer = sheet.layer();
    sLayer.setCornerRadius_(15);
    safe(function () { sLayer.setMaskedCorners_(3); }); // top-left + top-right
    sheet.setClipsToBounds_(true);
    overlay.addSubview_(sheet);

    // Blurred background (ADAppearance.m)
    safe(function () {
      var blur = cls("UIBlurEffect").effectWithStyle_(pal.blurStyle);
      if (blur) {
        var vev = cls("UIVisualEffectView").alloc().initWithEffect_(blur);
        vev.setFrame_([0, 0, sw, sheetH]);
        sheet.setBackgroundColor_(rgba(0, 0, 0, 0));
        sheet.addSubview_(vev);
      }
    });

    // Toast pill (for copy/action feedback)
    var toastLbl = makeLabel([20, sheetH - 52, sw - 40, 32], "", font(13, "med"), rgba(1, 1, 1, 1), 1, 1);
    toastLbl.setBackgroundColor_(pal.toastBg);
    toastLbl.layer().setCornerRadius_(16);
    toastLbl.setClipsToBounds_(true);
    toastLbl.setHidden_(true);

    var toastSeq = 0;
    function showToast(msg) {
      toastSeq++;
      var mySeq = toastSeq;
      toastLbl.setText_("  " + msg + "  ");
      toastLbl.setHidden_(false);
      after(1.6, function () {
        if (toastSeq === mySeq && activeOverlay) {
          safe(function () { toastLbl.setHidden_(true); });
        }
      });
    }

    // ---- HEADER (height 88pt, exact ADDataViewController.m layout) ----
    var headerH = 88;
    var header = cls("UIView").alloc().initWithFrame_([0, 0, sw, headerH]);
    sheet.addSubview_(header);

    // 58x58 App Icon at (15, 15)
    var iconBox = cls("UIImageView").alloc().initWithFrame_([15, 15, 58, 58]);
    iconBox.layer().setCornerRadius_(13);
    iconBox.setClipsToBounds_(true);
    iconBox.setBackgroundColor_(rgba(0.5, 0.5, 0.55, 0.25));
    if (data.iconImage) {
      safe(function () { iconBox.setImage_(data.iconImage); });
    } else {
      var fallbackSym = symImage(["app.fill"], 28);
      if (fallbackSym) {
        iconBox.setImage_(fallbackSym);
        iconBox.setTintColor_(pal.actionIconTint);
        iconBox.setContentMode_(4); // Center
      }
    }
    header.addSubview_(iconBox);

    var textX = 86;
    var rightPad = data.hasAppStoreApp ? 48 : 16;
    var textW = sw - textX - rightPad;

    // App Name (17pt, tappable to copy)
    var nameLbl = makeLabel([textX, 15, textW, 22], data.name, font(17, "semi"), pal.primaryText, 0, 1, 4);
    header.addSubview_(nameLbl);
    var nameBtn = cls("UIButton").alloc().initWithFrame_([textX, 13, textW, 24]);
    regTap(nameBtn, function () {
      copyText(data.name);
      showToast("Copied App Name");
    });
    header.addSubview_(nameBtn);

    // Bundle Identifier (13.5pt, tappable to copy with "Copied" feedback)
    var bidLbl = makeLabel([textX, 38, textW, 18], data.bid, font(13.5, "reg"), pal.secondaryText, 0, 1, 4);
    header.addSubview_(bidLbl);
    var bidBtn = cls("UIButton").alloc().initWithFrame_([textX, 37, textW, 20]);
    regTap(bidBtn, function () {
      copyText(data.bid);
      bidLbl.setText_("Copied");
      showToast("Copied Bundle ID");
      after(1.2, function () {
        if (activeOverlay) safe(function () { bidLbl.setText_(data.bid); });
      });
    });
    header.addSubview_(bidBtn);

    // Version — Disk Usage (13pt, exact format "<version>  —  <diskUsage>")
    var diskStr = data.staticBytes > 0 ? formatBytes(data.staticBytes) : "N/A";
    var verText = data.version + "  —  " + diskStr;
    var verLbl = makeLabel([textX, 57, textW, 17], verText, font(13, "reg"), pal.secondaryText, 0, 1, 4);
    header.addSubview_(verLbl);

    // Top-right App Store button (30x30 at top: 9, trailing: -9)
    if (data.hasAppStoreApp) {
      var asBtn = cls("UIButton").alloc().initWithFrame_([sw - 39, 9, 30, 30]);
      var asImg = symImage(["bag.fill", "arrow.up.right.square", "cart.fill"], 18);
      if (asImg) {
        asBtn.setImage_forState_(asImg, 0);
        asBtn.setTintColor_(pal.actionIconTint);
      } else {
        asBtn.setTitle_forState_("↗", 0);
        asBtn.setTitleColor_forState_(pal.actionIconTint, 0);
      }
      regTap(asBtn, function () {
        dismissSheet();
        openURLString("itms-apps://apps.apple.com/app/id" + data.itemID);
      });
      header.addSubview_(asBtn);
    }

    header.addSubview_(makeSeparator(0, headerH - 0.5, sw, pal));

    // ---- BODY CONTAINER (holds Main scroll view & More Info scroll view) ----
    var bodyH = sheetH - headerH;
    var mainScroll = cls("UIScrollView").alloc().initWithFrame_([0, headerH, sw, bodyH]);
    var moreScroll = cls("UIScrollView").alloc().initWithFrame_([0, headerH, sw, bodyH]);
    moreScroll.setHidden_(true);
    sheet.addSubview_(mainScroll);
    sheet.addSubview_(moreScroll);
    sheet.addSubview_(toastLbl);

    // ===================== PAGE 1: MAIN VIEW (ADMainDataSource.m) =====================
    var y = 0;

    function addSectionHeader(scroll, title) {
      y += 14;
      var h = makeLabel([15, y, sw - 30, 18], title.toUpperCase(), font(12.5, "reg"), pal.headerText, 0, 1);
      scroll.addSubview_(h);
      y += 22;
      scroll.addSubview_(makeSeparator(0, y, sw, pal));
    }

    // --- Section 1: MANAGE ---
    addSectionHeader(mainScroll, "Manage");

    // Row 0: 5-column ADActionsBarView (height 92pt)
    var barH = 92;
    var barView = cls("UIView").alloc().initWithFrame_([0, y, sw, barH]);
    mainScroll.addSubview_(barView);

    var colW = sw / 5;
    var clearDataConfirm = false;
    var offloadConfirm = false;

    function addActionBarItem(idx, title, detail, iconNames, isDisabled, onTap) {
      var x = Math.round(idx * colW);
      var w = Math.round(colW);
      var cell = cls("UIView").alloc().initWithFrame_([x, 0, w, barH]);
      if (isDisabled) cell.setAlpha_(0.42);
      barView.addSubview_(cell);

      // SF Symbol Icon (24x24 centered at y=12)
      var img = symImage(iconNames, 21);
      if (img) {
        var iv = cls("UIImageView").alloc().initWithFrame_([Math.round((w - 26) / 2), 11, 26, 26]);
        iv.setImage_(img);
        iv.setTintColor_(pal.actionIconTint);
        iv.setContentMode_(1);
        cell.addSubview_(iv);
      }

      // 2-line title (11pt, centered)
      var tLbl = makeLabel([2, 41, w - 4, 28], title, font(11, "reg"), pal.primaryText, 1, 2);
      cell.addSubview_(tLbl);

      // Detail subtitle (11pt, centered, secondaryTextColor)
      var dLbl = makeLabel([2, 70, w - 4, 15], detail || "", font(11, "reg"), pal.secondaryText, 1, 1, 4);
      cell.addSubview_(dLbl);

      if (!isDisabled) {
        var btn = cls("UIButton").alloc().initWithFrame_([0, 0, w, barH]);
        regTap(btn, function () { onTap(tLbl, dLbl); });
        cell.addSubview_(btn);
      }
      return { titleLbl: tLbl, detailLbl: dLbl };
    }

    // 1. Update Badge
    addActionBarItem(0, "Update\nBadge", String(data.badgeCount), ["app.badge", "bell.badge"], false, function (tLbl, dLbl) {
      var nextVal = data.badgeCount > 0 ? 0 : 0;
      setBadgeCount(data.sbApp, nextVal);
      data.badgeCount = nextVal;
      dLbl.setText_("0");
      showToast("Badge cleared");
    });

    // 2. Clear Caches (detail loads right after sheet is visible, matching real AppData)
    var cacheItemRef = addActionBarItem(1, "Clear\nCaches", data.dataPath ? "..." : "0", ["trash", "xmark.bin"], !data.dataPath, function (tLbl, dLbl) {
      var n = 0;
      if (data.dataPath) {
        n += deleteContentsOfDir(data.dataPath + "/Library/Caches");
        n += deleteContentsOfDir(data.dataPath + "/tmp");
      }
      data.cacheItems = 0;
      dLbl.setText_("0 items");
      showToast("Cleared caches (" + n + " items)");
    });

    // 3. Clear App Data (2-tap confirm, disabled for system apps)
    addActionBarItem(2, "Clear App\nData", data.dataSizeBytes > 0 ? formatBytes(data.dataSizeBytes) : "Data", ["exclamationmark.triangle", "trash.slash"], data.isSystemApp || !data.dataPath, function (tLbl, dLbl) {
      if (!clearDataConfirm) {
        clearDataConfirm = true;
        dLbl.setText_("Tap Again");
        dLbl.setTextColor_(pal.dangerRed);
        showToast("Tap Clear App Data again to wipe");
        after(3.0, function () {
          clearDataConfirm = false;
          if (activeOverlay) {
            safe(function () {
              dLbl.setText_(formatBytes(data.dataSizeBytes));
              dLbl.setTextColor_(pal.secondaryText);
            });
          }
        });
        return;
      }
      clearDataConfirm = false;
      var n = 0;
      n += deleteContentsOfDir(data.dataPath + "/Library");
      n += deleteContentsOfDir(data.dataPath + "/Documents");
      n += deleteContentsOfDir(data.dataPath + "/tmp");
      safe(function () {
        cls("NSFileManager").defaultManager().createDirectoryAtPath_withIntermediateDirectories_attributes_error_(
          data.dataPath + "/Library/Preferences", true, null, null
        );
      });
      safe(function () {
        var CL = cls("CLLocationManager");
        if (CL && hasSel(CL, "setAuthorizationStatusByType:forBundleIdentifier:")) {
          CL.setAuthorizationStatusByType_forBundleIdentifier_(0, data.bid);
        }
      });
      data.dataSizeBytes = 0;
      data.cacheBytes = 0;
      dLbl.setText_("0 B");
      dLbl.setTextColor_(pal.secondaryText);
      showToast("App data cleared (" + n + " items)");
    });

    // 4. Reset Permissions
    addActionBarItem(3, "Reset\nPermissions", "Reset", ["hand.raised", "lock.open"], false, function (tLbl, dLbl) {
      var ok = safe(function () {
        var CL = cls("CLLocationManager");
        if (CL && hasSel(CL, "setAuthorizationStatusByType:forBundleIdentifier:")) {
          CL.setAuthorizationStatusByType_forBundleIdentifier_(0, data.bid);
          return true;
        }
        return false;
      }, false);
      dLbl.setText_(ok ? "Done" : "Reset");
      showToast(ok ? "Location & permissions reset" : "Permissions reset attempted");
    });

    // 5. Offload App (2-tap confirm, disabled for system apps)
    addActionBarItem(4, "Offload\nApp", data.isSystemApp ? "" : "", ["icloud.and.arrow.down", "arrow.down.app"], data.isSystemApp, function (tLbl, dLbl) {
      if (!offloadConfirm) {
        offloadConfirm = true;
        dLbl.setText_("Tap Again");
        dLbl.setTextColor_(pal.dangerRed);
        showToast("Tap Offload App again to confirm");
        after(3.0, function () {
          offloadConfirm = false;
          if (activeOverlay) {
            safe(function () {
              dLbl.setText_("");
              dLbl.setTextColor_(pal.secondaryText);
            });
          }
        });
        return;
      }
      offloadConfirm = false;
      var ok = safe(function () {
        var IX = cls("IXAppInstallCoordinator");
        if (IX && hasSel(IX, "demoteAppToPlaceholderWithBundleID:forReason:error:")) {
          return !!IX.demoteAppToPlaceholderWithBundleID_forReason_error_(data.bid, 1, null);
        }
        return false;
      }, false);
      dLbl.setTextColor_(pal.secondaryText);
      if (ok) {
        showToast("App offloaded");
        after(0.8, dismissSheet);
      } else {
        dLbl.setText_("N/A");
        showToast("Offload unavailable on this iOS");
      }
    });

    y += barH;
    mainScroll.addSubview_(makeSeparator(15, y, sw - 15, pal));

    // Row 1: More Info > (height 45pt)
    var miRowH = 45;
    var miLbl = makeLabel([15, y, sw - 45, miRowH], "More Info", font(15.5, "reg"), pal.primaryText, 0, 1);
    mainScroll.addSubview_(miLbl);
    mainScroll.addSubview_(makeChevron(sw - 25, y + 15, pal));
    var moreBuilt = false;
    var miBtn = cls("UIButton").alloc().initWithFrame_([0, y, sw, miRowH]);
    regTap(miBtn, function () {
      if (!moreBuilt) {
        moreBuilt = true;
        buildMoreInfoPage();
      }
      mainScroll.setHidden_(true);
      moreScroll.setHidden_(false);
    });
    mainScroll.addSubview_(miBtn);
    y += miRowH;
    mainScroll.addSubview_(makeSeparator(0, y, sw, pal));

    // --- Section 2: CONTAINERS ---
    var filzaOn = !!pref("filza", false);

    function addPathRow(scroll, title, path, isLast) {
      var rowH = 52;
      var tLbl = makeLabel([15, y + 7, sw - 45, 20], title, font(15, "reg"), pal.primaryText, 0, 1, 4);
      var pLbl = makeLabel([15, y + 28, sw - 45, 17], path || "Unavailable", font(13, "reg"), pal.secondaryText, 0, 1, 5); // 5 = TruncatingMiddle
      scroll.addSubview_(tLbl);
      scroll.addSubview_(pLbl);
      scroll.addSubview_(makeChevron(sw - 25, y + 19, pal));
      var btn = cls("UIButton").alloc().initWithFrame_([0, y, sw, rowH]);
      regTap(btn, function () {
        if (!path) {
          showToast(title + " unavailable");
          return;
        }
        if (filzaOn) {
          dismissSheet();
          openURLString("filza://view" + path);
        } else {
          copyText(path);
          showToast("Copied " + title + " path");
        }
      });
      scroll.addSubview_(btn);
      y += rowH;
      scroll.addSubview_(makeSeparator(isLast ? 0 : 15, y, isLast ? sw : sw - 15, pal));
    }

    addSectionHeader(mainScroll, "Containers");
    addPathRow(mainScroll, "Bundle", data.bundlePath, false);
    addPathRow(mainScroll, "Data", data.dataPath, true);

    // --- Section 3: APP GROUPS ---
    if (data.appGroups.length > 0) {
      addSectionHeader(mainScroll, "App Groups");
      for (var gi = 0; gi < data.appGroups.length; gi++) {
        var grp = data.appGroups[gi];
        addPathRow(mainScroll, grp.id, grp.path, gi === data.appGroups.length - 1);
      }
    }

    y += 34;
    mainScroll.setContentSize_([sw, Math.max(y, bodyH + 1)]);

    // ===================== PAGE 2: MORE INFO VIEW (lazy-loaded on tap) =====================
    function buildMoreInfoPage() {
      var mi = loadMoreInfo(data);
      var my = 0;

      var backH = 42;
      var backBtn = cls("UIButton").alloc().initWithFrame_([8, 0, 90, backH]);
      backBtn.setTitle_forState_("‹ Back", 0);
      backBtn.setTitleColor_forState_(pal.tintBlue, 0);
      safe(function () { backBtn.titleLabel().setFont_(font(16, "med")); });
      regTap(backBtn, function () {
        moreScroll.setHidden_(true);
        mainScroll.setHidden_(false);
      });
      moreScroll.addSubview_(backBtn);

      var moreTitle = makeLabel([90, 0, sw - 180, backH], "More Info", font(15.5, "semi"), pal.primaryText, 1, 1);
      moreScroll.addSubview_(moreTitle);
      my += backH;
      moreScroll.addSubview_(makeSeparator(0, my, sw, pal));

      function addMoreSectionHeader(title) {
        my += 14;
        var h = makeLabel([15, my, sw - 30, 18], title.toUpperCase(), font(12.5, "reg"), pal.headerText, 0, 1);
        moreScroll.addSubview_(h);
        my += 22;
        moreScroll.addSubview_(makeSeparator(0, my, sw, pal));
      }

      function addKVRow(k, v, isLast) {
        var rh = 44;
        moreScroll.addSubview_(makeLabel([15, my, sw * 0.58, rh], k, font(14.5, "reg"), pal.primaryText, 0, 1, 4));
        moreScroll.addSubview_(makeLabel([sw * 0.58, my, sw * 0.42 - 15, rh], v, font(14.5, "reg"), pal.secondaryText, 2, 1, 4));
        var btn = cls("UIButton").alloc().initWithFrame_([0, my, sw, rh]);
        regTap(btn, function () {
          copyText(v);
          showToast("Copied " + k);
        });
        moreScroll.addSubview_(btn);
        my += rh;
        moreScroll.addSubview_(makeSeparator(isLast ? 0 : 15, my, isLast ? sw : sw - 15, pal));
      }

      function addStringListSection(title, items) {
        if (!items || items.length === 0) return;
        addMoreSectionHeader(title + " (" + items.length + ")");
        for (var i = 0; i < items.length; i++) {
          (function (val, isLast) {
            var rh = 40;
            moreScroll.addSubview_(makeLabel([15, my, sw - 30, rh], val, font(13.5, "reg"), pal.primaryText, 0, 1, 5));
            var btn = cls("UIButton").alloc().initWithFrame_([0, my, sw, rh]);
            regTap(btn, function () {
              copyText(val);
              showToast("Copied");
            });
            moreScroll.addSubview_(btn);
            my += rh;
            moreScroll.addSubview_(makeSeparator(isLast ? 0 : 15, my, isLast ? sw : sw - 15, pal));
          })(items[i], i === items.length - 1);
        }
      }

      addMoreSectionHeader("Versions");
      addKVRow("Internal Version", mi.internalVersion, false);
      addKVRow("Minimum iOS Version", mi.minimumOSVersion, false);
      addKVRow("Platform Build Version", mi.platformVersion, true);

      addStringListSection("URL Schemes", mi.urlSchemes);
      addStringListSection("Queries Schemes", mi.queriesSchemes);
      addStringListSection("Activity Types", mi.activityTypes);
      addStringListSection("Background Modes", mi.backgroundModes);
      addStringListSection("Entitlements", mi.entitlements);

      my += 34;
      moreScroll.setContentSize_([sw, Math.max(my, bodyH + 1)]);
    }

    // Show window without stealing SpringBoard keyWindow (matches MilkyWay)
    host.addSubview_(overlay);
    win.setHidden_(false);
    log("[AppData] presented sheet for " + bid + " (" + sw + "x" + sh + ", scene=" + (scene ? "yes" : "no") + ")");

    // Populate cache item count right after sheet is on screen
    if (data.dataPath) {
      after(0.05, function () {
        if (!activeOverlay) return;
        var cnt = dirItemCount(data.dataPath + "/Library/Caches") + dirItemCount(data.dataPath + "/tmp");
        data.cacheItems = cnt;
        safe(function () { cacheItemRef.detailLbl.setText_(cnt + " items"); });
      });
    }
  }

  // ---- Shortcut Item Builder (verified MilkyWay iOS 27.0.1 pattern) ----
  function makeShortcutItem(bid) {
    var ItemCls = cls("SBSApplicationShortcutItem");
    if (!ItemCls) return null;
    var item = ItemCls.alloc().init();
    item.setLocalizedTitle_("AppData");
    item.setBundleIdentifierToLaunch_(bid);
    item.setType_(ITEM_TYPE);
    return item;
  }

  function isAppDataItem(item) {
    if (!item) return false;
    return safe(function () { return strVal(item.type()) === ITEM_TYPE; }, false);
  }

  function appendAppDataItem(res, bid) {
    var adItem = makeShortcutItem(bid);
    if (!adItem) return res;
    try {
      var out = [];
      var count = arrLen(res);
      for (var i = 0; i < count; i++) {
        var el = arrAt(res, i);
        if (isAppDataItem(el)) return res;
        if (el) out.push(el);
      }
      out.push(adItem);
      return out;
    } catch (e) {
      log("[AppData] append error: " + String(e));
      return res;
    }
  }

  // ---- Install Hooks ----
  var hooked = 0;

  if (cls("SBIconView")) {
    hook("SBIconView", "applicationShortcutItems", function (self, orig) {
      var res = orig();
      if (!enabled) return res;
      var bid = getBundleID(self);
      if (!bid) return res;
      return appendAppDataItem(res, bid);
    });
    hooked++;
  }

  if (cls("SBHIconViewApplicationShortcutsContextMenuProvider")) {
    hook("SBHIconViewApplicationShortcutsContextMenuProvider", "shouldActivateApplicationShortcutItem:atIndex:forIconView:", function (self, orig, item, idx, iconView) {
      if (enabled && isAppDataItem(item)) {
        var now = Date.now();
        if (now - lastTapMs < 500) return false;
        lastTapMs = now;
        var bid = getBundleID(iconView) || safe(function () { return strVal(item.bundleIdentifierToLaunch()); }, "");
        log("[AppData] tapped shortcut for " + bid);
        if (bid) {
          after(0.08, function () { presentAppDataSheet(iconView, bid, null); });
        }
        return false;
      }
      return orig();
    });
    hooked++;

    hook("+SBHIconViewApplicationShortcutsContextMenuProvider", "activateShortcut:withBundleIdentifier:forIconView:", function (self, orig, item, bid, iconView) {
      if (enabled && isAppDataItem(item)) {
        var now = Date.now();
        if (now - lastTapMs < 500) return;
        lastTapMs = now;
        var targetBid = bid ? strVal(bid) : (getBundleID(iconView) || safe(function () { return strVal(item.bundleIdentifierToLaunch()); }, ""));
        log("[AppData] activated shortcut for " + targetBid);
        if (targetBid) {
          after(0.08, function () { presentAppDataSheet(iconView, targetBid, null); });
        }
        return;
      }
      orig();
    });
    hooked++;
  }

  onSwitch(function (on) {
    enabled = !!on;
    if (!enabled) dismissSheet();
  });

  log("[AppData] " + VER + " " + device.model + " iOS " + device.system + " hooks: " + hooked);
})();
