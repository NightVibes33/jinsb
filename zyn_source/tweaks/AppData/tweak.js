// AppData — iOS 27 Liquid Glass edition of Fouad Raheb's AppData for jinsb (iOS 27.0.1)
// Long-press any app icon -> "AppData" to open the floating Liquid Glass sheet (no UIBlurEffect):
// Header (58x58 icon, name, bundle ID, version — disk usage, App Store + Close glass pills),
// MANAGE (5-button Liquid Glass action bar + More Info page), CONTAINERS (Bundle, Data), APP GROUPS.

(function () {
  var VER = "1.1.2";
  var ITEM_TYPE = "com.nightvibes33.appdata.open";
  var TAG_BASE = 773100;
  var TAG_MAX = 773999;

  var enabled = true;
  var sheetWindow = null;
  var sheetHost = null;
  var activeOverlay = null;
  var activeHandlers = {};
  var nextTag = TAG_BASE;
  var lastTapMs = 0;
  var uiControlHooked = false;
  var sheetGen = 0;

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

  function cleanStr(s) {
    if (!s || s === "(null)" || s === "<null>" || s === "null") return "";
    return s;
  }

  function urlPath(u) {
    if (!u) return "";
    if (typeof u === "string") {
      if (u.indexOf("file://") === 0) {
        return safe(function () { return decodeURIComponent(u.replace(/^file:\/\//, "").replace(/\/+$/, "")); }, u.replace(/^file:\/\//, ""));
      }
      return cleanStr(u);
    }
    var p = safe(function () { return hasSel(u, "path") ? cleanStr(strVal(u.path())) : ""; }, "");
    if (p) return p;
    var s = safe(function () { return hasSel(u, "absoluteString") ? cleanStr(strVal(u.absoluteString())) : cleanStr(strVal(u)); }, "");
    if (s && s.indexOf("file://") === 0) {
      return safe(function () { return decodeURIComponent(s.replace(/^file:\/\//, "").replace(/\/+$/, "")); }, s.replace(/^file:\/\//, ""));
    }
    return s;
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
        return cls("UIImageSymbolConfiguration").configurationWithPointSize_weight_(ptSize, 5);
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
    var l = view.layer();
    l.setCornerRadius_(radius);
    safe(function () { l.setCornerCurve_("continuous"); });
    view.setClipsToBounds_(true);
  }

  function setBorder(view, width, color) {
    safe(function () {
      var l = view.layer();
      l.setBorderWidth_(width);
      l.setBorderColor_(color.CGColor());
    });
  }

  // ---- iOS 27 Liquid Glass Surface Builder (NO UIBlurEffect) ----
  function makeLiquidGlassView(frame, radius, glassStyle, tintColor, fallbackBg, borderColor, interactive) {
    var container = cls("UIView").alloc().initWithFrame_(frame);
    applyContinuousRadius(container, radius);
    var usedGlass = false;
    safe(function () {
      var GlassCls = cls("UIGlassEffect");
      if (!GlassCls) return;
      var eff = null;
      if (hasSel(GlassCls, "effectWithStyle:")) {
        eff = GlassCls.effectWithStyle_(glassStyle);
      } else {
        eff = GlassCls.alloc().init();
      }
      if (!eff) return;
      if (interactive && hasSel(eff, "setInteractive:")) {
        safe(function () { eff.setInteractive_(true); });
      }
      if (tintColor && hasSel(eff, "setTintColor:")) {
        safe(function () { eff.setTintColor_(tintColor); });
      }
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
    if (borderColor) {
      setBorder(container, 0.75, borderColor);
    }
    return container;
  }

  function regTap(ctrl, fn) {
    var t = nextTag++;
    if (nextTag >= TAG_MAX) nextTag = TAG_BASE + 1;
    activeHandlers[t] = fn;
    ctrl.setTag_(t);
    ctrl.addTarget_action_forControlEvents_(ctrl, "layoutIfNeeded", 64);
    return t;
  }

  // ---- iOS 27 Liquid Glass Palette ----
  function getPalette() {
    var themePref = strVal(pref("theme", "Liquid Glass (Dark)"));
    var isClear = themePref === "Clear Glass";
    var isLight = themePref === "Liquid Glass (Light)" || themePref === "Light";

    if (isClear) {
      return {
        mode: "clear",
        glassStyle: 1, // UIGlassEffectStyleClear
        sheetTint: rgba(0.08, 0.08, 0.11, 0.24),
        sheetFallbackBg: rgba(0.08, 0.09, 0.12, 0.62),
        sheetBorder: rgba(1, 1, 1, 0.34),
        cardBg: rgba(1, 1, 1, 0.10),
        cardBorder: rgba(1, 1, 1, 0.22),
        wellBg: rgba(1, 1, 1, 0.14),
        pillBg: rgba(1, 1, 1, 0.15),
        grabber: rgba(1, 1, 1, 0.42),
        primaryText: rgba(1, 1, 1, 0.98),
        secondaryText: rgba(0.92, 0.93, 0.98, 0.74),
        actionIconTint: rgba(1, 1, 1, 0.92),
        headerText: rgba(0.92, 0.93, 0.98, 0.66),
        separator: rgba(1, 1, 1, 0.16),
        chevron: rgba(1, 1, 1, 0.42),
        tintBlue: rgba(0.24, 0.68, 1.0, 1),
        dangerRed: rgba(1.0, 0.36, 0.32, 1),
        toastBg: rgba(0.10, 0.10, 0.14, 0.88),
        scrim: rgba(0, 0, 0, 0.18)
      };
    }

    if (isLight) {
      return {
        mode: "light",
        glassStyle: 0, // UIGlassEffectStyleRegular
        sheetTint: rgba(0.98, 0.98, 1.0, 0.42),
        sheetFallbackBg: rgba(0.96, 0.97, 0.99, 0.82),
        sheetBorder: rgba(1, 1, 1, 0.68),
        cardBg: rgba(1, 1, 1, 0.38),
        cardBorder: rgba(1, 1, 1, 0.58),
        wellBg: rgba(0, 0, 0, 0.06),
        pillBg: rgba(1, 1, 1, 0.52),
        grabber: rgba(0, 0, 0, 0.24),
        primaryText: rgba(0.05, 0.05, 0.07, 0.96),
        secondaryText: rgba(0.18, 0.18, 0.22, 0.72),
        actionIconTint: rgba(0.10, 0.10, 0.14, 0.86),
        headerText: rgba(0.24, 0.24, 0.28, 0.68),
        separator: rgba(0, 0, 0, 0.10),
        chevron: rgba(0, 0, 0, 0.30),
        tintBlue: rgba(0.0, 0.48, 1.0, 1),
        dangerRed: rgba(0.92, 0.22, 0.18, 1),
        toastBg: rgba(0.10, 0.10, 0.14, 0.90),
        scrim: rgba(0, 0, 0, 0.16)
      };
    }

    // Default: Liquid Glass (Dark)
    return {
      mode: "dark",
      glassStyle: 0, // UIGlassEffectStyleRegular
      sheetTint: rgba(0.07, 0.07, 0.10, 0.48),
      sheetFallbackBg: rgba(0.09, 0.09, 0.12, 0.78),
      sheetBorder: rgba(1, 1, 1, 0.24),
      cardBg: rgba(1, 1, 1, 0.08),
      cardBorder: rgba(1, 1, 1, 0.16),
      wellBg: rgba(1, 1, 1, 0.11),
      pillBg: rgba(1, 1, 1, 0.13),
      grabber: rgba(1, 1, 1, 0.34),
      primaryText: rgba(1, 1, 1, 0.97),
      secondaryText: rgba(0.92, 0.93, 0.97, 0.68),
      actionIconTint: rgba(0.95, 0.96, 1.0, 0.88),
      headerText: rgba(0.88, 0.90, 0.96, 0.58),
      separator: rgba(1, 1, 1, 0.13),
      chevron: rgba(1, 1, 1, 0.34),
      tintBlue: rgba(0.16, 0.60, 1.0, 1),
      dangerRed: rgba(1.0, 0.32, 0.28, 1),
      toastBg: rgba(0.12, 0.12, 0.16, 0.92),
      scrim: rgba(0, 0, 0, 0.22)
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
      var C = cls("SBApplicationController");
      if (!C) return null;
      var ctrl = null;
      if (hasSel(C, "sharedInstanceIfExists")) {
        ctrl = safe(function () { return C.sharedInstanceIfExists(); }, null);
      }
      if (!ctrl && hasSel(C, "sharedInstance")) {
        ctrl = safe(function () { return C.sharedInstance(); }, null);
      }
      if (ctrl && hasSel(ctrl, "applicationWithBundleIdentifier:")) {
        return ctrl.applicationWithBundleIdentifier_(bid);
      }
      return null;
    }, null);
  }

  function getAppRecord(bid) {
    var R = cls("LSApplicationRecord");
    if (!R) return null;
    var rec = safe(function () {
      var a = R.alloc();
      if (a && hasSel(a, "initWithBundleIdentifier:allowPlaceholder:error:")) {
        return a.initWithBundleIdentifier_allowPlaceholder_error_(bid, true, 0);
      }
      return null;
    }, null);
    if (!rec) {
      rec = safe(function () {
        var a = R.alloc();
        if (a && hasSel(a, "initWithBundleIdentifier:error:")) {
          return a.initWithBundleIdentifier_error_(bid, 0);
        }
        return null;
      }, null);
    }
    return rec;
  }

  function scanContainerForBid(rootDir, bid, findAppSubdir) {
    return safe(function () {
      var fm = cls("NSFileManager").defaultManager();
      if (!fm || !fm.fileExistsAtPath_(rootDir)) return "";
      var dirs = fm.contentsOfDirectoryAtPath_error_(rootDir, 0);
      if (!dirs) return "";
      var n = arrLen(dirs);
      var NSDict = cls("NSDictionary");
      for (var i = 0; i < n; i++) {
        var sub = cleanStr(strVal(arrAt(dirs, i)));
        if (!sub || sub.charAt(0) === ".") continue;
        var base = rootDir + "/" + sub;
        var metaPath = base + "/.com.apple.mobile_container_manager.metadata.plist";
        var plist = safe(function () { return NSDict.dictionaryWithContentsOfFile_(metaPath); }, null);
        if (!plist) continue;
        var mid = cleanStr(strVal(dictGet(plist, "MCMMetadataIdentifier")));
        if (mid !== bid) continue;
        if (!findAppSubdir) return base;
        var inner = fm.contentsOfDirectoryAtPath_error_(base, 0);
        var ic = arrLen(inner);
        for (var j = 0; j < ic; j++) {
          var item = cleanStr(strVal(arrAt(inner, j)));
          if (item && item.slice(-4) === ".app") return base + "/" + item;
        }
        return base;
      }
      return "";
    }, "");
  }

  function getIconImage(iconView, bid) {
    var img = null;
    if (iconView) {
      img = safe(function () {
        if (hasSel(iconView, "iconImageView")) {
          var iv = iconView.iconImageView();
          if (iv && hasSel(iv, "contentsImage")) {
            var ci = iv.contentsImage();
            if (ci) return ci;
          }
          if (iv && hasSel(iv, "displayedImage")) {
            var di = iv.displayedImage();
            if (di) return di;
          }
          if (iv && hasSel(iv, "image")) {
            var im = iv.image();
            if (im) return im;
          }
        }
        return null;
      }, null);
      if (img) return img;
      img = safe(function () {
        if (hasSel(iconView, "iconImageSnapshot")) return iconView.iconImageSnapshot();
        return null;
      }, null);
      if (img) return img;
    }
    if (bid) {
      var UIImage = cls("UIImage");
      var sc = device.scale || 3;
      if (UIImage && hasSel(UIImage, "_applicationIconImageForBundleIdentifier:format:scale:")) {
        img = safe(function () {
          return UIImage._applicationIconImageForBundleIdentifier_format_scale_(bid, 2, sc);
        }, null);
        if (img) return img;
        img = safe(function () {
          return UIImage._applicationIconImageForBundleIdentifier_format_scale_(bid, 0, sc);
        }, null);
        if (img) return img;
      }
    }
    return null;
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

  function deleteContentsOfDir(path) {
    if (!path) return 0;
    var removed = 0;
    safe(function () {
      var fm = cls("NSFileManager").defaultManager();
      if (!fm.fileExistsAtPath_(path)) return;
      var items = fm.contentsOfDirectoryAtPath_error_(path, 0);
      if (!items) return;
      var count = arrLen(items);
      for (var i = 0; i < count; i++) {
        var name = strVal(arrAt(items, i));
        if (!name || name === "." || name === "..") continue;
        if (fm.removeItemAtPath_error_(path + "/" + name, 0)) removed++;
      }
    });
    return removed;
  }

  function calcDirSize(dirPath, budget) {
    if (!dirPath) return 0;
    var total = 0;
    safe(function () {
      var fm = cls("NSFileManager").defaultManager();
      if (!fm || !fm.fileExistsAtPath_(dirPath)) return;
      var items = null;
      if (hasSel(fm, "subpathsOfDirectoryAtPath:error:")) {
        items = fm.subpathsOfDirectoryAtPath_error_(dirPath, 0);
      }
      if (!items && hasSel(fm, "contentsOfDirectoryAtPath:error:")) {
        items = fm.contentsOfDirectoryAtPath_error_(dirPath, 0);
      }
      if (!items) return;
      var count = arrLen(items);
      for (var i = 0; i < count; i++) {
        if (budget.count >= budget.max) {
          budget.capped = true;
          return;
        }
        var rel = cleanStr(strVal(arrAt(items, i)));
        if (!rel || rel === "." || rel === "..") continue;
        budget.count++;
        var attrs = safe(function () {
          return fm.attributesOfItemAtPath_error_(dirPath + "/" + rel, 0);
        }, null);
        if (!attrs) continue;
        var ftype = safe(function () {
          return hasSel(attrs, "fileType") ? strVal(attrs.fileType()) : strVal(dictGet(attrs, "NSFileType"));
        }, "");
        if (ftype === "NSFileTypeDirectory") continue;
        var sz = safe(function () {
          return hasSel(attrs, "fileSize") ? numVal(attrs.fileSize()) : numVal(dictGet(attrs, "NSFileSize"));
        }, 0);
        if (sz > 0) total += sz;
      }
    });
    return total;
  }

  function calcCacheSize(dataPath, appGroups) {
    var budget = { count: 0, max: 350, capped: false };
    var bytes = 0;
    if (dataPath) {
      bytes += calcDirSize(dataPath + "/Library/Caches", budget);
      bytes += calcDirSize(dataPath + "/tmp", budget);
    }
    if (appGroups && appGroups.length > 0) {
      for (var i = 0; i < appGroups.length; i++) {
        if (budget.capped) break;
        if (appGroups[i] && appGroups[i].path) {
          bytes += calcDirSize(appGroups[i].path + "/Library/Caches", budget);
        }
      }
    }
    return { bytes: bytes, files: budget.count, capped: budget.capped };
  }

  function extractGroupsFromDict(dict, outList, seen) {
    if (!dict) return;
    safe(function () {
      var keys = dictKeys(dict);
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        if (!k || seen[k]) continue;
        var p = urlPath(dictGet(dict, k));
        if (p) {
          seen[k] = true;
          outList.push({ id: k, path: p });
        }
      }
    });
  }

  function gatherAppData(iconView, bid) {
    var sbApp = getSBApplication(bid);
    var sbInfo = safe(function () {
      return (sbApp && hasSel(sbApp, "info")) ? sbApp.info() : null;
    }, null);
    var rec = getAppRecord(bid);
    var proxy = safe(function () {
      var P = cls("LSApplicationProxy");
      return P ? P.applicationProxyForIdentifier_(bid) : null;
    }, null);

    // 1. Display Name: SBApplication -> SBApplicationInfo -> LSApplicationRecord -> LSApplicationProxy
    var name = "";
    if (!name && sbApp && hasSel(sbApp, "displayName")) {
      name = safe(function () { return cleanStr(strVal(sbApp.displayName())); }, "");
    }
    if (!name && sbInfo && hasSel(sbInfo, "displayName")) {
      name = safe(function () { return cleanStr(strVal(sbInfo.displayName())); }, "");
    }
    if (!name && rec && hasSel(rec, "localizedName")) {
      name = safe(function () { return cleanStr(strVal(rec.localizedName())); }, "");
    }
    if (!name && proxy && hasSel(proxy, "localizedName")) {
      name = safe(function () { return cleanStr(strVal(proxy.localizedName())); }, "");
    }

    // 2. Version & Internal Version
    var shortVer = "";
    var buildVer = "";
    var sources = [rec, sbInfo, proxy];
    for (var si = 0; si < sources.length; si++) {
      var srcObj = sources[si];
      if (!srcObj) continue;
      if (!shortVer && hasSel(srcObj, "shortVersionString")) {
        shortVer = safe(function () { return cleanStr(strVal(srcObj.shortVersionString())); }, "");
      }
      if (!buildVer && hasSel(srcObj, "bundleVersion")) {
        buildVer = safe(function () { return cleanStr(strVal(srcObj.bundleVersion())); }, "");
      }
      if (!buildVer && hasSel(srcObj, "exactBundleVersion")) {
        buildVer = safe(function () { return cleanStr(strVal(srcObj.exactBundleVersion())); }, "");
      }
    }

    // 3. Bundle Path
    var bundlePath = "";
    if (!bundlePath && rec) {
      bundlePath = safe(function () {
        var u = hasSel(rec, "URL") ? rec.URL() : null;
        if (!u && hasSel(rec, "bundleContainerURL")) u = rec.bundleContainerURL();
        return urlPath(u);
      }, "");
    }
    if (!bundlePath && sbInfo) {
      bundlePath = safe(function () {
        var u = hasSel(sbInfo, "bundleURL") ? sbInfo.bundleURL() : null;
        if (!u && hasSel(sbInfo, "bundleContainerURL")) u = sbInfo.bundleContainerURL();
        return urlPath(u);
      }, "");
    }
    if (!bundlePath && proxy) {
      bundlePath = safe(function () {
        var u = hasSel(proxy, "bundleURL") ? proxy.bundleURL() : null;
        if (!u && hasSel(proxy, "bundleContainerURL")) u = proxy.bundleContainerURL();
        return urlPath(u);
      }, "");
    }
    if (!bundlePath && sbApp && hasSel(sbApp, "bundlePath")) {
      bundlePath = safe(function () { return cleanStr(strVal(sbApp.bundlePath())); }, "");
    }
    if (!bundlePath) {
      bundlePath = scanContainerForBid("/private/var/containers/Bundle/Application", bid, true);
    }

    // 4. Data Container Path
    var dataPath = "";
    if (!dataPath && rec && hasSel(rec, "dataContainerURL")) {
      dataPath = safe(function () { return urlPath(rec.dataContainerURL()); }, "");
    }
    if (!dataPath && sbInfo) {
      dataPath = safe(function () {
        var u = hasSel(sbInfo, "dataContainerURL") ? sbInfo.dataContainerURL() : null;
        if (!u && hasSel(sbInfo, "sandboxURL")) u = sbInfo.sandboxURL();
        return urlPath(u);
      }, "");
    }
    if (!dataPath && proxy && hasSel(proxy, "dataContainerURL")) {
      dataPath = safe(function () { return urlPath(proxy.dataContainerURL()); }, "");
    }
    if (!dataPath && sbApp && hasSel(sbApp, "dataContainerPath")) {
      dataPath = safe(function () { return cleanStr(strVal(sbApp.dataContainerPath())); }, "");
    }
    if (!dataPath) {
      dataPath = scanContainerForBid("/private/var/mobile/Containers/Data/Application", bid, false);
    }

    // 5. Info.plist fallback for name / version
    if (bundlePath && (!name || !shortVer || !buildVer)) {
      safe(function () {
        var plist = cls("NSDictionary").dictionaryWithContentsOfFile_(bundlePath + "/Info.plist");
        if (!plist) return;
        if (!name) {
          name = cleanStr(strVal(dictGet(plist, "CFBundleDisplayName"))) ||
                 cleanStr(strVal(dictGet(plist, "CFBundleName")));
        }
        if (!shortVer) shortVer = cleanStr(strVal(dictGet(plist, "CFBundleShortVersionString")));
        if (!buildVer) buildVer = cleanStr(strVal(dictGet(plist, "CFBundleVersion")));
      });
    }
    if (!name) name = bid;
    var version = shortVer || buildVer || "N/A";
    var internalVersion = buildVer || "";

    // 6. App Groups
    var appGroups = [];
    var seenGroups = {};
    if (rec && hasSel(rec, "groupContainerURLs")) {
      extractGroupsFromDict(safe(function () { return rec.groupContainerURLs(); }, null), appGroups, seenGroups);
    }
    if (appGroups.length === 0 && proxy && hasSel(proxy, "groupContainerURLs")) {
      extractGroupsFromDict(safe(function () { return proxy.groupContainerURLs(); }, null), appGroups, seenGroups);
    }
    if (appGroups.length > 1) {
      appGroups.sort(function (a, b) {
        return a.id.toLowerCase() < b.id.toLowerCase() ? -1 : 1;
      });
    }

    // 7. Disk Usage (LSApplicationRecord.diskUsage -> LSApplicationProxy)
    var staticBytes = 0;
    var dynamicBytes = 0;
    if (rec && hasSel(rec, "diskUsage")) {
      safe(function () {
        var du = rec.diskUsage();
        if (!du) return;
        if (hasSel(du, "staticUsage")) staticBytes = numVal(du.staticUsage());
        if (hasSel(du, "dynamicUsage")) dynamicBytes = numVal(du.dynamicUsage());
      });
    }
    if (!staticBytes && proxy && hasSel(proxy, "staticDiskUsage")) {
      staticBytes = safe(function () { return numVal(proxy.staticDiskUsage()); }, 0);
    }
    if (!dynamicBytes && proxy && hasSel(proxy, "dynamicDiskUsage")) {
      dynamicBytes = safe(function () { return numVal(proxy.dynamicDiskUsage()); }, 0);
    }

    // 8. App Store Item ID & System App flag
    var itemID = 0;
    if (rec && hasSel(rec, "iTunesMetadata")) {
      itemID = safe(function () {
        var md = rec.iTunesMetadata();
        return (md && hasSel(md, "storeItemIdentifier")) ? numVal(md.storeItemIdentifier()) : 0;
      }, 0);
    }
    if (!itemID && proxy && hasSel(proxy, "itemID")) {
      itemID = safe(function () { return numVal(proxy.itemID()); }, 0);
    }
    var appStoreVendable = safe(function () {
      if (proxy && hasSel(proxy, "isAppStoreVendable")) return !!proxy.isAppStoreVendable();
      return itemID > 0;
    }, itemID > 0);

    var isSystemApp = safe(function () {
      if (sbInfo && hasSel(sbInfo, "isSystemApplication")) return !!sbInfo.isSystemApplication();
      if (rec && hasSel(rec, "applicationType")) return strVal(rec.applicationType()) === "System";
      return !appStoreVendable && bundlePath.indexOf("/Applications/") !== -1;
    }, false);

    var cacheInfo = calcCacheSize(dataPath, appGroups);
    var dataSizeBytes = dynamicBytes;
    var dataSizeCapped = false;
    if (dataSizeBytes <= 0 && dataPath) {
      var dBudget = { count: 0, max: 350, capped: false };
      dataSizeBytes = calcDirSize(dataPath + "/Library", dBudget) +
                      calcDirSize(dataPath + "/Documents", dBudget) +
                      calcDirSize(dataPath + "/tmp", dBudget);
      dataSizeCapped = dBudget.capped;
      if (dataSizeBytes < cacheInfo.bytes) dataSizeBytes = cacheInfo.bytes;
    }

    var iconImg = getIconImage(iconView, bid);

    log("[AppData] probe " + bid +
      " sb=" + (sbApp ? 1 : 0) +
      " info=" + (sbInfo ? 1 : 0) +
      " rec=" + (rec ? 1 : 0) +
      " proxy=" + (proxy ? 1 : 0) +
      " name=" + name +
      " ver=" + version +
      " bundle=" + (bundlePath ? "ok" : "none") +
      " data=" + (dataPath ? "ok" : "none") +
      " groups=" + appGroups.length +
      " disk=" + staticBytes + "/" + dynamicBytes +
      " cache=" + cacheInfo.bytes + (cacheInfo.capped ? "+" : "") + "(" + cacheInfo.files + ")" +
      " icon=" + (iconImg ? 1 : 0));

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
      dataSizeBytes: dataSizeBytes,
      dataSizeCapped: dataSizeCapped,
      cacheBytes: cacheInfo.bytes,
      cacheCapped: cacheInfo.capped,
      badgeCount: getBadgeCount(sbApp),
      hasAppStoreApp: itemID > 0,
      itemID: itemID,
      appStoreVendable: appStoreVendable,
      isSystemApp: isSystemApp,
      iconImage: iconImg,
      sbApp: sbApp
    };
  }

  function extractEntitlementKeys(entObj) {
    if (!entObj) return [];
    var ks = dictKeys(entObj);
    if (ks.length > 0) return ks;
    // _LSLazyPropertyList on LSApplicationRecord may expose propertyList / dictionary
    var inner = safe(function () {
      if (hasSel(entObj, "propertyList")) return entObj.propertyList();
      if (hasSel(entObj, "dictionary")) return entObj.dictionary();
      return null;
    }, null);
    return inner ? dictKeys(inner) : [];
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

    // Entitlements: LSApplicationRecord -> SBApplicationInfo -> LSApplicationProxy
    safe(function () {
      var rec = getAppRecord(data.bid);
      if (rec && hasSel(rec, "entitlements")) {
        entitlements = extractEntitlementKeys(rec.entitlements());
      }
      if (entitlements.length === 0 && data.sbApp && hasSel(data.sbApp, "info")) {
        var info = data.sbApp.info();
        if (info && hasSel(info, "entitlements")) {
          entitlements = extractEntitlementKeys(info.entitlements());
        }
      }
      if (entitlements.length === 0) {
        var P = cls("LSApplicationProxy");
        var proxy = P ? P.applicationProxyForIdentifier_(data.bid) : null;
        if (proxy && hasSel(proxy, "entitlements")) {
          entitlements = extractEntitlementKeys(proxy.entitlements());
        }
      }
      if (entitlements.length > 0) {
        entitlements = entitlements.slice(0, 80);
        entitlements.sort();
      }
    });

    if (data.bundlePath) {
      safe(function () {
        var plist = cls("NSDictionary").dictionaryWithContentsOfFile_(data.bundlePath + "/Info.plist");
        if (!plist) return;
        var minOS = cleanStr(strVal(dictGet(plist, "MinimumOSVersion")));
        if (minOS) minimumOSVersion = minOS;
        var iv = cleanStr(strVal(dictGet(plist, "CFBundleVersion")));
        if (iv) internalVersion = iv;
        var pv = cleanStr(strVal(dictGet(plist, "DTPlatformVersion")));
        if (pv) platformVersion = pv;
        if (platformVersion === "N/A") {
          var pb = cleanStr(strVal(dictGet(plist, "DTPlatformBuild")));
          if (pb) platformVersion = pb;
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

  // ---- Persistent Single UIWindow (prevents dangling whenGone pointers & leaks) ----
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

  function ensureSheetWindow(sw, sh) {
    if (sheetWindow && sheetHost) return true;
    var scene = getActiveWindowScene();
    var win = null;
    if (scene) {
      win = safe(function () { return cls("UIWindow").alloc().initWithWindowScene_(scene); }, null);
    }
    if (!win) {
      win = cls("UIWindow").alloc().initWithFrame_([0, 0, sw, sh]);
    }
    if (!win) return false;
    win.setFrame_([0, 0, sw, sh]);
    win.setBackgroundColor_(rgba(0, 0, 0, 0));
    win.setWindowLevel_(2005);
    var vc = cls("UIViewController").alloc().init();
    var host = vc.view();
    host.setFrame_([0, 0, sw, sh]);
    host.setBackgroundColor_(rgba(0, 0, 0, 0));
    win.setRootViewController_(vc);
    win.setHidden_(true);
    whenGone(win, "setHidden:", 1);
    sheetWindow = win;
    sheetHost = host;
    return true;
  }

  function dismissSheet() {
    sheetGen++;
    activeHandlers = {};
    if (activeOverlay) {
      safe(function () { activeOverlay.removeFromSuperview(); });
      activeOverlay = null;
    }
    if (sheetWindow) {
      safe(function () { sheetWindow.setHidden_(true); });
    }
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
    var img = symImage(["chevron.right"], 12);
    if (img) {
      var iv = cls("UIImageView").alloc().initWithFrame_([x, y, 10, 14]);
      iv.setImage_(img);
      iv.setTintColor_(pal.chevron);
      iv.setContentMode_(1);
      return iv;
    }
    return makeLabel([x - 4, y - 3, 16, 20], "›", font(19, "reg"), pal.chevron, 2, 1);
  }

  function makeGlassCircleBtn(frame, symNames, fallbackText, pal, onTap) {
    var wrap = cls("UIView").alloc().initWithFrame_(frame);
    applyContinuousRadius(wrap, frame[2] / 2);
    wrap.setBackgroundColor_(pal.pillBg);
    setBorder(wrap, 0.6, pal.cardBorder);

    var btn = cls("UIButton").alloc().initWithFrame_([0, 0, frame[2], frame[3]]);
    var img = symImage(symNames, 15);
    if (img) {
      btn.setImage_forState_(img, 0);
      btn.setTintColor_(pal.primaryText);
    } else {
      btn.setTitle_forState_(fallbackText, 0);
      btn.setTitleColor_forState_(pal.primaryText, 0);
    }
    regTap(btn, onTap);
    wrap.addSubview_(btn);
    return wrap;
  }

  function ensureUIControlHook() {
    if (uiControlHooked) return;
    uiControlHooked = true;
    if (cls("UIControl")) {
      hook("UIControl", "sendAction:to:forEvent:", function (self, orig, action, target, event) {
        if (activeOverlay) {
          var t = safe(function () { return self.tag(); }, 0);
          if (t >= TAG_BASE && t < TAG_MAX && activeHandlers[t]) {
            var fn = activeHandlers[t];
            fn();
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
    var myGen = sheetGen;

    var data = gatherAppData(iconView, bid);
    if (!data.iconImage && preIconImg) data.iconImage = preIconImg;
    var pal = getPalette();

    var sw = device.width || 393;
    var sh = device.height || 852;

    if (!ensureSheetWindow(sw, sh)) return;

    var overlay = cls("UIView").alloc().initWithFrame_([0, 0, sw, sh]);
    overlay.setBackgroundColor_(pal.scrim);
    activeOverlay = overlay;

    // Backdrop tap-to-dismiss button
    var bgBtn = cls("UIButton").alloc().initWithFrame_([0, 0, sw, sh]);
    regTap(bgBtn, dismissSheet);
    overlay.addSubview_(bgBtn);

    // Floating iOS 27 Liquid Glass Sheet (inset 12pt, bottom 14pt, continuous squircle r=38)
    var marginX = 12;
    var bottomGap = 14;
    var sheetW = sw - marginX * 2;
    var sheetH = Math.min(Math.round(sh * 0.68), 590);
    var sheetY = sh - sheetH - bottomGap;

    // Shadow wrapper (masksToBounds=false) so Liquid Glass card floats cleanly
    var shadowWrap = cls("UIView").alloc().initWithFrame_([marginX, sheetY, sheetW, sheetH]);
    shadowWrap.setBackgroundColor_(rgba(0, 0, 0, 0));
    safe(function () {
      var sl = shadowWrap.layer();
      sl.setShadowColor_(rgba(0, 0, 0, 1).CGColor());
      sl.setShadowOpacity_(0.28);
      sl.setShadowRadius_(24);
      sl.setShadowOffset_([0, 8]);
    });
    overlay.addSubview_(shadowWrap);

    var sheet = makeLiquidGlassView(
      [0, 0, sheetW, sheetH],
      38,
      pal.glassStyle,
      pal.sheetTint,
      pal.sheetFallbackBg,
      pal.sheetBorder,
      true
    );
    shadowWrap.addSubview_(sheet);

    // Top Liquid Glass grabber pill
    var grabber = cls("UIView").alloc().initWithFrame_([Math.round((sheetW - 38) / 2), 9, 38, 4.5]);
    applyContinuousRadius(grabber, 2.25);
    grabber.setBackgroundColor_(pal.grabber);
    sheet.addSubview_(grabber);

    // Floating glass toast pill
    var toastLbl = makeLabel([18, sheetH - 48, sheetW - 36, 32], "", font(13, "med"), rgba(1, 1, 1, 1), 1, 1);
    toastLbl.setBackgroundColor_(pal.toastBg);
    applyContinuousRadius(toastLbl, 16);
    setBorder(toastLbl, 0.5, pal.cardBorder);
    toastLbl.setHidden_(true);

    var toastSeq = 0;
    function showToast(msg) {
      toastSeq++;
      var mySeq = toastSeq;
      toastLbl.setText_("  " + msg + "  ");
      toastLbl.setHidden_(false);
      after(1.6, function () {
        if (sheetGen === myGen && toastSeq === mySeq && activeOverlay) {
          safe(function () { toastLbl.setHidden_(true); });
        }
      });
    }

    // ---- HEADER (height 94pt, starting below grabber) ----
    var headerH = 96;
    var header = cls("UIView").alloc().initWithFrame_([0, 0, sheetW, headerH]);
    sheet.addSubview_(header);

    // 58x58 Continuous-Curve App Icon
    var iconBox = cls("UIImageView").alloc().initWithFrame_([18, 22, 58, 58]);
    applyContinuousRadius(iconBox, 14);
    setBorder(iconBox, 0.5, pal.cardBorder);
    iconBox.setBackgroundColor_(pal.wellBg);
    if (data.iconImage) {
      safe(function () { iconBox.setImage_(data.iconImage); });
    } else {
      var fallbackSym = symImage(["app.fill"], 26);
      if (fallbackSym) {
        iconBox.setImage_(fallbackSym);
        iconBox.setTintColor_(pal.actionIconTint);
        iconBox.setContentMode_(4);
      }
    }
    header.addSubview_(iconBox);

    // Top-right Liquid Glass circular buttons: Close (X) and optional App Store
    var rightX = sheetW - 18 - 32;
    var closePill = makeGlassCircleBtn([rightX, 22, 32, 32], ["xmark"], "✕", pal, dismissSheet);
    header.addSubview_(closePill);
    var rightReserve = 18 + 32 + 10;

    if (data.hasAppStoreApp) {
      var asX = rightX - 38;
      var asPill = makeGlassCircleBtn([asX, 22, 32, 32], ["bag.fill", "arrow.up.right.square"], "↗", pal, function () {
        dismissSheet();
        openURLString("itms-apps://apps.apple.com/app/id" + data.itemID);
      });
      header.addSubview_(asPill);
      rightReserve += 38;
    }

    var textX = 88;
    var textW = Math.max(80, sheetW - textX - rightReserve);

    // App Name (17pt semibold, tap to copy)
    var nameLbl = makeLabel([textX, 22, textW, 22], data.name, font(17, "semi"), pal.primaryText, 0, 1, 4);
    header.addSubview_(nameLbl);
    var nameBtn = cls("UIButton").alloc().initWithFrame_([textX, 20, textW, 24]);
    regTap(nameBtn, function () {
      copyText(data.name);
      showToast("Copied App Name");
    });
    header.addSubview_(nameBtn);

    // Bundle Identifier (13pt, tap to copy)
    var bidLbl = makeLabel([textX, 45, textW, 18], data.bid, font(13, "reg"), pal.secondaryText, 0, 1, 4);
    header.addSubview_(bidLbl);
    var bidBtn = cls("UIButton").alloc().initWithFrame_([textX, 44, textW, 20]);
    regTap(bidBtn, function () {
      copyText(data.bid);
      bidLbl.setText_("Copied");
      showToast("Copied Bundle ID");
      after(1.2, function () {
        if (sheetGen === myGen && activeOverlay) safe(function () { bidLbl.setText_(data.bid); });
      });
    });
    header.addSubview_(bidBtn);

    // Version — Disk Usage
    var diskStr = data.staticBytes > 0 ? formatBytes(data.staticBytes) : "N/A";
    var verText = data.version + "  —  " + diskStr;
    var verLbl = makeLabel([textX, 64, textW, 16], verText, font(12.5, "reg"), pal.secondaryText, 0, 1, 4);
    header.addSubview_(verLbl);

    header.addSubview_(makeSeparator(18, headerH - 0.5, sheetW - 36, pal));

    // ---- BODY CONTAINER ----
    var bodyH = sheetH - headerH;
    var mainScroll = cls("UIScrollView").alloc().initWithFrame_([0, headerH, sheetW, bodyH]);
    var moreScroll = cls("UIScrollView").alloc().initWithFrame_([0, headerH, sheetW, bodyH]);
    moreScroll.setHidden_(true);
    sheet.addSubview_(mainScroll);
    sheet.addSubview_(moreScroll);
    sheet.addSubview_(toastLbl);

    var cardX = 14;
    var cardW = sheetW - cardX * 2;

    function makeGlassCard(yPos, h) {
      var card = cls("UIView").alloc().initWithFrame_([cardX, yPos, cardW, h]);
      applyContinuousRadius(card, 22);
      card.setBackgroundColor_(pal.cardBg);
      setBorder(card, 0.6, pal.cardBorder);
      return card;
    }

    // ===================== PAGE 1: MAIN VIEW =====================
    var y = 10;

    function addSectionLabel(scroll, title) {
      var h = makeLabel([22, y, sheetW - 44, 16], title.toUpperCase(), font(11.5, "semi"), pal.headerText, 0, 1);
      scroll.addSubview_(h);
      y += 22;
    }

    // --- Section 1: MANAGE ---
    addSectionLabel(mainScroll, "Manage");

    var barH = 98;
    var moreRowH = 46;
    var manageCard = makeGlassCard(y, barH + moreRowH);
    mainScroll.addSubview_(manageCard);

    var colW = cardW / 5;
    var clearDataConfirm = false;
    var offloadConfirm = false;

    function addActionBarItem(idx, title, detail, iconNames, isDisabled, onTap) {
      var x = Math.round(idx * colW);
      var w = Math.round(colW);
      var cell = cls("UIView").alloc().initWithFrame_([x, 0, w, barH]);
      if (isDisabled) cell.setAlpha_(0.38);
      manageCard.addSubview_(cell);

      // Circular Liquid Glass icon well (38x38)
      var well = cls("UIView").alloc().initWithFrame_([Math.round((w - 38) / 2), 10, 38, 38]);
      applyContinuousRadius(well, 19);
      well.setBackgroundColor_(pal.wellBg);
      setBorder(well, 0.5, pal.cardBorder);
      cell.addSubview_(well);

      var img = symImage(iconNames, 17);
      if (img) {
        var iv = cls("UIImageView").alloc().initWithFrame_([8, 8, 22, 22]);
        iv.setImage_(img);
        iv.setTintColor_(pal.actionIconTint);
        iv.setContentMode_(1);
        well.addSubview_(iv);
      }

      var tLbl = makeLabel([2, 52, w - 4, 26], title, font(10.5, "med"), pal.primaryText, 1, 2);
      cell.addSubview_(tLbl);

      var dLbl = makeLabel([2, 79, w - 4, 14], detail || "", font(10, "reg"), pal.secondaryText, 1, 1, 4);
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
      setBadgeCount(data.sbApp, 0);
      data.badgeCount = 0;
      dLbl.setText_("0");
      showToast("Badge cleared");
    });

    // 2. Clear Caches
    var cacheDetailStr = !data.dataPath
      ? "0 B"
      : (formatBytes(data.cacheBytes) + (data.cacheCapped ? "+" : ""));
    var dataDetailStr = !data.dataPath
      ? "0 B"
      : (data.dataSizeBytes > 0 ? (formatBytes(data.dataSizeBytes) + (data.dataSizeCapped ? "+" : "")) : "0 B");
    var dataActionItem = null;

    var cacheActionItem = addActionBarItem(1, "Clear\nCaches", cacheDetailStr, ["trash", "xmark.bin"], !data.dataPath, function (tLbl, dLbl) {
      var clearedBytes = data.cacheBytes || 0;
      var n = 0;
      if (data.dataPath) {
        n += deleteContentsOfDir(data.dataPath + "/Library/Caches");
        n += deleteContentsOfDir(data.dataPath + "/tmp");
      }
      if (data.appGroups && data.appGroups.length > 0) {
        for (var gi = 0; gi < data.appGroups.length; gi++) {
          if (data.appGroups[gi] && data.appGroups[gi].path) {
            n += deleteContentsOfDir(data.appGroups[gi].path + "/Library/Caches");
          }
        }
      }
      data.cacheBytes = 0;
      data.cacheCapped = false;
      dLbl.setText_("0 B");
      if (data.dataSizeBytes > 0 && clearedBytes > 0) {
        data.dataSizeBytes = Math.max(0, data.dataSizeBytes - clearedBytes);
        if (dataActionItem && dataActionItem.detailLbl) {
          safe(function () { dataActionItem.detailLbl.setText_(formatBytes(data.dataSizeBytes)); });
        }
      }
      showToast("Cleared caches (" + n + " items)");
    });

    // 3. Clear App Data (2-tap confirm)
    dataActionItem = addActionBarItem(2, "Clear App\nData", dataDetailStr, ["exclamationmark.triangle", "trash.slash"], data.isSystemApp || !data.dataPath, function (tLbl, dLbl) {
      if (!clearDataConfirm) {
        clearDataConfirm = true;
        dLbl.setText_("Tap Again");
        dLbl.setTextColor_(pal.dangerRed);
        showToast("Tap Clear App Data again to wipe");
        after(3.0, function () {
          clearDataConfirm = false;
          if (sheetGen === myGen && activeOverlay) {
            safe(function () {
              dLbl.setText_(data.dataSizeBytes > 0 ? (formatBytes(data.dataSizeBytes) + (data.dataSizeCapped ? "+" : "")) : "0 B");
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
          data.dataPath + "/Library/Preferences", true, null, 0
        );
      });
      safe(function () {
        var CL = cls("CLLocationManager");
        if (CL && hasSel(CL, "setAuthorizationStatusByType:forBundleIdentifier:")) {
          CL.setAuthorizationStatusByType_forBundleIdentifier_(0, data.bid);
        }
      });
      data.dataSizeBytes = 0;
      data.dataSizeCapped = false;
      data.cacheBytes = 0;
      data.cacheCapped = false;
      dLbl.setText_("0 B");
      dLbl.setTextColor_(pal.secondaryText);
      if (cacheActionItem && cacheActionItem.detailLbl) {
        safe(function () { cacheActionItem.detailLbl.setText_("0 B"); });
      }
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
      showToast(ok ? "Permissions reset" : "Permissions reset attempted");
    });

    // 5. Offload App (2-tap confirm)
    addActionBarItem(4, "Offload\nApp", "", ["icloud.and.arrow.down", "arrow.down.app"], data.isSystemApp, function (tLbl, dLbl) {
      if (!offloadConfirm) {
        offloadConfirm = true;
        dLbl.setText_("Tap Again");
        dLbl.setTextColor_(pal.dangerRed);
        showToast("Tap Offload App again to confirm");
        after(3.0, function () {
          offloadConfirm = false;
          if (sheetGen === myGen && activeOverlay) {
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
          return !!IX.demoteAppToPlaceholderWithBundleID_forReason_error_(data.bid, 1, 0);
        }
        return false;
      }, false);
      dLbl.setTextColor_(pal.secondaryText);
      if (ok) {
        showToast("App offloaded");
        after(0.8, function () { if (sheetGen === myGen) dismissSheet(); });
      } else {
        dLbl.setText_("N/A");
        showToast("Offload unavailable on this iOS");
      }
    });

    // Hairline divider + More Info row inside the Manage glass card
    manageCard.addSubview_(makeSeparator(14, barH, cardW - 28, pal));
    manageCard.addSubview_(makeLabel([16, barH, cardW - 44, moreRowH], "More Info", font(15, "med"), pal.primaryText, 0, 1));
    manageCard.addSubview_(makeChevron(cardW - 24, barH + 16, pal));
    var moreBuilt = false;
    var miBtn = cls("UIButton").alloc().initWithFrame_([0, barH, cardW, moreRowH]);
    regTap(miBtn, function () {
      if (!moreBuilt) {
        moreBuilt = true;
        buildMoreInfoPage();
      }
      mainScroll.setHidden_(true);
      moreScroll.setHidden_(false);
    });
    manageCard.addSubview_(miBtn);

    y += barH + moreRowH + 16;

    // --- Section 2: CONTAINERS ---
    var filzaOn = !!pref("filza", false);

    function addPathRowsCard(scroll, rows) {
      var rowH = 54;
      var card = makeGlassCard(y, rows.length * rowH);
      scroll.addSubview_(card);
      for (var i = 0; i < rows.length; i++) {
        (function (row, idx) {
          var ry = idx * rowH;
          card.addSubview_(makeLabel([16, ry + 8, cardW - 44, 19], row.title, font(14.5, "med"), pal.primaryText, 0, 1, 4));
          card.addSubview_(makeLabel([16, ry + 29, cardW - 44, 16], row.path || "Unavailable", font(12.5, "reg"), pal.secondaryText, 0, 1, 5));
          card.addSubview_(makeChevron(cardW - 24, ry + 20, pal));
          var btn = cls("UIButton").alloc().initWithFrame_([0, ry, cardW, rowH]);
          regTap(btn, function () {
            if (!row.path) {
              showToast(row.title + " unavailable");
              return;
            }
            if (filzaOn) {
              dismissSheet();
              openURLString("filza://view" + row.path);
            } else {
              copyText(row.path);
              showToast("Copied " + row.title + " path");
            }
          });
          card.addSubview_(btn);
          if (idx < rows.length - 1) {
            card.addSubview_(makeSeparator(16, ry + rowH - 0.5, cardW - 32, pal));
          }
        })(rows[i], i);
      }
      y += rows.length * rowH + 16;
    }

    addSectionLabel(mainScroll, "Containers");
    addPathRowsCard(mainScroll, [
      { title: "Bundle", path: data.bundlePath },
      { title: "Data", path: data.dataPath }
    ]);

    // --- Section 3: APP GROUPS ---
    if (data.appGroups.length > 0) {
      addSectionLabel(mainScroll, "App Groups");
      var grpRows = [];
      for (var gi = 0; gi < data.appGroups.length; gi++) {
        grpRows.push({ title: data.appGroups[gi].id, path: data.appGroups[gi].path });
      }
      addPathRowsCard(mainScroll, grpRows);
    }

    y += 16;
    mainScroll.setContentSize_([sheetW, Math.max(y, bodyH + 1)]);

    // ===================== PAGE 2: MORE INFO VIEW (lazy-loaded) =====================
    function buildMoreInfoPage() {
      var mi = loadMoreInfo(data);
      var my = 10;

      // Liquid Glass Back pill
      var backWrap = cls("UIView").alloc().initWithFrame_([14, my, 82, 32]);
      applyContinuousRadius(backWrap, 16);
      backWrap.setBackgroundColor_(pal.pillBg);
      setBorder(backWrap, 0.6, pal.cardBorder);
      var backBtn = cls("UIButton").alloc().initWithFrame_([0, 0, 82, 32]);
      backBtn.setTitle_forState_("‹ Back", 0);
      backBtn.setTitleColor_forState_(pal.tintBlue, 0);
      safe(function () { backBtn.titleLabel().setFont_(font(14.5, "semi")); });
      regTap(backBtn, function () {
        moreScroll.setHidden_(true);
        mainScroll.setHidden_(false);
      });
      backWrap.addSubview_(backBtn);
      moreScroll.addSubview_(backWrap);

      moreScroll.addSubview_(makeLabel([96, my, sheetW - 192, 32], "More Info", font(15.5, "semi"), pal.primaryText, 1, 1));
      my += 44;

      function addMoreSectionLabel(title) {
        moreScroll.addSubview_(makeLabel([22, my, sheetW - 44, 16], title.toUpperCase(), font(11.5, "semi"), pal.headerText, 0, 1));
        my += 22;
      }

      function addKVCard(pairs) {
        var rh = 44;
        var card = makeGlassCard(my, pairs.length * rh);
        moreScroll.addSubview_(card);
        for (var i = 0; i < pairs.length; i++) {
          (function (p, idx) {
            var ry = idx * rh;
            card.addSubview_(makeLabel([16, ry, cardW * 0.56, rh], p.k, font(14, "med"), pal.primaryText, 0, 1, 4));
            card.addSubview_(makeLabel([cardW * 0.56, ry, cardW * 0.44 - 16, rh], p.v, font(14, "reg"), pal.secondaryText, 2, 1, 4));
            var btn = cls("UIButton").alloc().initWithFrame_([0, ry, cardW, rh]);
            regTap(btn, function () {
              copyText(p.v);
              showToast("Copied " + p.k);
            });
            card.addSubview_(btn);
            if (idx < pairs.length - 1) {
              card.addSubview_(makeSeparator(16, ry + rh - 0.5, cardW - 32, pal));
            }
          })(pairs[i], i);
        }
        my += pairs.length * rh + 16;
      }

      function addStringListCard(title, items) {
        if (!items || items.length === 0) return;
        addMoreSectionLabel(title + " (" + items.length + ")");
        var rh = 40;
        var card = makeGlassCard(my, items.length * rh);
        moreScroll.addSubview_(card);
        for (var i = 0; i < items.length; i++) {
          (function (val, idx) {
            var ry = idx * rh;
            card.addSubview_(makeLabel([16, ry, cardW - 32, rh], val, font(13, "reg"), pal.primaryText, 0, 1, 5));
            var btn = cls("UIButton").alloc().initWithFrame_([0, ry, cardW, rh]);
            regTap(btn, function () {
              copyText(val);
              showToast("Copied");
            });
            card.addSubview_(btn);
            if (idx < items.length - 1) {
              card.addSubview_(makeSeparator(16, ry + rh - 0.5, cardW - 32, pal));
            }
          })(items[i], i);
        }
        my += items.length * rh + 16;
      }

      addMoreSectionLabel("Versions");
      addKVCard([
        { k: "Internal Version", v: mi.internalVersion },
        { k: "Minimum iOS Version", v: mi.minimumOSVersion },
        { k: "Platform Build Version", v: mi.platformVersion }
      ]);

      addStringListCard("URL Schemes", mi.urlSchemes);
      addStringListCard("Queries Schemes", mi.queriesSchemes);
      addStringListCard("Activity Types", mi.activityTypes);
      addStringListCard("Background Modes", mi.backgroundModes);
      addStringListCard("Entitlements", mi.entitlements);

      my += 20;
      moreScroll.setContentSize_([sheetW, Math.max(my, bodyH + 1)]);
    }

    // Show persistent window immediately without stealing keyWindow
    sheetHost.addSubview_(overlay);
    sheetWindow.setHidden_(false);
    log("[AppData] presented Liquid Glass sheet for " + bid + " (" + sheetW + "x" + sheetH + ", mode=" + pal.mode + ")");
  }

  // ---- Shortcut Item Builder ----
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

  // ---- Install Hooks (3 minimal shortcut hooks; UIControl lazy-installed on first open) ----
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
          presentAppDataSheet(iconView, bid, null);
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
          presentAppDataSheet(iconView, targetBid, null);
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
