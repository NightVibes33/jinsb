// AppData — Real iOS AppData tweak ported to jinsb (iOS 27.0.1)
// Long-press any app icon -> "AppData" to view version, disk usage, bundle ID,
// clear badges, clear caches, open App Store page, and copy/open containers.

(function () {
  var VER = "1.0.0";
  var ITEM_TYPE = "com.nightvibes33.appdata.open";
  var TAG_BASE = 773100;
  var TAG_CLOSE = 773100;
  var TAG_COPY_BID = 773101;
  var TAG_CLEAR_BADGE = 773102;
  var TAG_CLEAR_CACHE = 773103;
  var TAG_APPSTORE = 773104;
  var TAG_COPY_ALL = 773105;
  var TAG_BUNDLE_PATH = 773106;
  var TAG_DATA_PATH = 773107;
  var TAG_GROUPS_PATH = 773108;

  var enabled = true;
  var activeOverlay = null;
  var activeState = null;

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

  function formatBytes(b) {
    if (!b || b <= 0) return "0 B";
    var units = ["B", "KB", "MB", "GB"];
    var u = 0;
    var n = b;
    while (n >= 1024 && u < units.length - 1) {
      n /= 1024;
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

  function color(r, g, b, a) {
    return cls("UIColor").colorWithRed_green_blue_alpha_(r / 255, g / 255, b / 255, a === undefined ? 1 : a);
  }

  function font(size, weight) {
    var UF = cls("UIFont");
    if (weight === "bold") return UF.boldSystemFontOfSize_(size);
    if (weight === "semi") return safe(function () { return UF.systemFontOfSize_weight_(size, 0.23); }, UF.boldSystemFontOfSize_(size));
    if (weight === "med") return safe(function () { return UF.systemFontOfSize_weight_(size, 0.12); }, UF.systemFontOfSize_(size));
    if (weight === "mono") return safe(function () { return UF.monospacedSystemFontOfSize_weight_(size, 0.0); }, UF.systemFontOfSize_(size));
    return UF.systemFontOfSize_(size);
  }

  // ---- App info extraction ----
  function getBundleID(iconView) {
    if (!iconView) return null;
    if (hasSel(iconView, "isFolderIcon") && safe(function () { return iconView.isFolderIcon(); }, false)) return null;
    var icon = safe(function () { return iconView.icon(); }, null);
    if (!icon) return null;
    var bid = null;
    if (hasSel(icon, "applicationBundleID")) bid = safe(function () { return icon.applicationBundleID(); }, null);
    if (!bid && hasSel(icon, "application")) {
      var app = safe(function () { return icon.application(); }, null);
      if (app && hasSel(app, "bundleIdentifier")) bid = safe(function () { return app.bundleIdentifier(); }, null);
    }
    if (!bid && hasSel(icon, "leafIdentifier")) {
      var lid = safe(function () { return icon.leafIdentifier(); }, null);
      if (lid && typeof lid === "string" && lid.indexOf(".") !== -1) bid = lid;
    }
    return bid ? String(bid) : null;
  }

  function calcDirSize(path, maxFiles) {
    if (!path) return { bytes: 0, count: 0, readable: false };
    return safe(function () {
      var fm = cls("NSFileManager").defaultManager();
      if (!fm) return { bytes: 0, count: 0, readable: false };
      var items = fm.subpathsAtPath_(path);
      if (!items) return { bytes: 0, count: 0, readable: false };
      var n = Array.isArray(items) ? items.length : numVal(items.count());
      var limit = Math.min(n, maxFiles || 400);
      var total = 0;
      for (var i = 0; i < limit; i++) {
        var rel = Array.isArray(items) ? items[i] : items.objectAtIndex_(i);
        var full = path + "/" + strVal(rel);
        var attrs = fm.attributesOfItemAtPath_error_(full, null);
        if (attrs) {
          var sz = Array.isArray(attrs) ? 0 : (attrs.NSFileSize !== undefined ? attrs.NSFileSize : safe(function () { return numVal(attrs.objectForKey_("NSFileSize")); }, 0));
          total += numVal(sz);
        }
      }
      return { bytes: total, count: n, readable: true };
    }, { bytes: 0, count: 0, readable: false });
  }

  function clearDirContents(path) {
    if (!path) return { removed: 0, failed: 0 };
    return safe(function () {
      var fm = cls("NSFileManager").defaultManager();
      if (!fm) return { removed: 0, failed: 0 };
      var items = fm.contentsOfDirectoryAtPath_error_(path, null);
      if (!items) return { removed: 0, failed: 0 };
      var n = Array.isArray(items) ? items.length : numVal(items.count());
      var removed = 0;
      var failed = 0;
      for (var i = 0; i < n; i++) {
        var name = Array.isArray(items) ? items[i] : items.objectAtIndex_(i);
        var full = path + "/" + strVal(name);
        var ok = fm.removeItemAtPath_error_(full, null);
        if (ok) removed++;
        else failed++;
      }
      return { removed: removed, failed: failed };
    }, { removed: 0, failed: 0 });
  }

  function collectAppInfo(iconView, bid) {
    var icon = safe(function () { return iconView.icon(); }, null);
    var app = null;
    if (icon && hasSel(icon, "application")) app = safe(function () { return icon.application(); }, null);
    if (!app) {
      app = safe(function () {
        var ctrl = cls("SBApplicationController").sharedInstance();
        return ctrl ? ctrl.applicationWithBundleIdentifier_(bid) : null;
      }, null);
    }

    var proxy = safe(function () {
      var P = cls("LSApplicationProxy");
      return P ? P.applicationProxyForIdentifier_(bid) : null;
    }, null);

    var name = "";
    if (app && hasSel(app, "displayName")) name = strVal(safe(function () { return app.displayName(); }, ""));
    if (!name && icon && hasSel(icon, "displayName")) name = strVal(safe(function () { return icon.displayName(); }, ""));
    if (!name && proxy && hasSel(proxy, "localizedName")) name = strVal(safe(function () { return proxy.localizedName(); }, ""));
    if (!name) name = bid;

    var shortVer = proxy && hasSel(proxy, "shortVersionString") ? strVal(safe(function () { return proxy.shortVersionString(); }, "")) : "";
    var buildVer = proxy && hasSel(proxy, "bundleVersion") ? strVal(safe(function () { return proxy.bundleVersion(); }, "")) : "";
    var staticBytes = proxy && hasSel(proxy, "staticDiskUsage") ? numVal(safe(function () { return proxy.staticDiskUsage(); }, 0)) : 0;
    var dynamicBytes = proxy && hasSel(proxy, "dynamicDiskUsage") ? numVal(safe(function () { return proxy.dynamicDiskUsage(); }, 0)) : 0;
    var itemID = proxy && hasSel(proxy, "itemID") ? numVal(safe(function () { return proxy.itemID(); }, 0)) : 0;

    var bundlePath = "";
    if (proxy && hasSel(proxy, "bundleURL")) {
      var bu = safe(function () { return proxy.bundleURL(); }, null);
      if (bu && hasSel(bu, "path")) bundlePath = strVal(safe(function () { return bu.path(); }, ""));
    }
    var dataPath = "";
    if (proxy && hasSel(proxy, "dataContainerURL")) {
      var du = safe(function () { return proxy.dataContainerURL(); }, null);
      if (du && hasSel(du, "path")) dataPath = strVal(safe(function () { return du.path(); }, ""));
    }

    var groupPaths = [];
    if (proxy && hasSel(proxy, "groupContainerURLs")) {
      var gd = safe(function () { return proxy.groupContainerURLs(); }, null);
      if (gd) {
        safe(function () {
          if (hasSel(gd, "allKeys")) {
            var keys = gd.allKeys();
            var kn = Array.isArray(keys) ? keys.length : numVal(keys.count());
            for (var i = 0; i < kn; i++) {
              var k = Array.isArray(keys) ? keys[i] : keys.objectAtIndex_(i);
              var u = gd.objectForKey_(k);
              var p = u && hasSel(u, "path") ? strVal(u.path()) : strVal(u);
              if (p) groupPaths.push({ id: strVal(k), path: p });
            }
          } else if (typeof gd === "object") {
            var ks = Object.keys(gd);
            for (var j = 0; j < ks.length; j++) {
              var val = gd[ks[j]];
              var vp = val && hasSel(val, "path") ? strVal(val.path()) : strVal(val);
              if (vp) groupPaths.push({ id: ks[j], path: vp });
            }
          }
        }, null);
      }
    }

    var badgeText = "";
    if (app && hasSel(app, "badgeValue")) {
      var bv = safe(function () { return app.badgeValue(); }, null);
      if (bv !== null && bv !== undefined && strVal(bv) !== "" && strVal(bv) !== "0") badgeText = strVal(bv);
    }
    if (!badgeText && icon && hasSel(icon, "badgeNumberOrString")) {
      var bn = safe(function () { return icon.badgeNumberOrString(); }, null);
      if (bn !== null && bn !== undefined && strVal(bn) !== "" && strVal(bn) !== "0") badgeText = strVal(bn);
    }

    var cacheBytes = 0;
    var cacheReadable = false;
    if (dataPath) {
      var c1 = calcDirSize(dataPath + "/Library/Caches", 300);
      var c2 = calcDirSize(dataPath + "/tmp", 150);
      cacheBytes = c1.bytes + c2.bytes;
      cacheReadable = c1.readable || c2.readable;
    }

    var iconImg = null;
    if (icon && hasSel(icon, "generateIconImageWithInfo:")) {
      iconImg = safe(function () {
        return icon.generateIconImageWithInfo_([60, 60, device.scale || 3, 13.5]);
      }, null);
    }

    return {
      bid: bid,
      name: name,
      shortVer: shortVer,
      buildVer: buildVer,
      staticBytes: staticBytes,
      dynamicBytes: dynamicBytes,
      cacheBytes: cacheBytes,
      cacheReadable: cacheReadable,
      itemID: itemID,
      bundlePath: bundlePath,
      dataPath: dataPath,
      groupPaths: groupPaths,
      badgeText: badgeText,
      iconImg: iconImg,
      icon: icon,
      app: app,
      iconView: iconView
    };
  }

  // ---- UI helpers ----
  function makeLabel(frame, text, fnt, textColor, align, lines) {
    var lbl = cls("UILabel").alloc().initWithFrame_(frame);
    lbl.setText_(text || "");
    lbl.setFont_(fnt);
    lbl.setTextColor_(textColor);
    if (align !== undefined) lbl.setTextAlignment_(align);
    if (lines !== undefined) lbl.setNumberOfLines_(lines);
    lbl.setLineBreakMode_(4); // NSLineBreakByTruncatingTail
    return lbl;
  }

  function makeButton(frame, tag, bgColor, radius) {
    var btn = cls("UIButton").buttonWithType_(0); // UIButtonTypeCustom
    btn.setFrame_(frame);
    btn.setTag_(tag);
    if (bgColor) btn.setBackgroundColor_(bgColor);
    if (radius) {
      var ly = btn.layer();
      ly.setCornerRadius_(radius);
      ly.setMasksToBounds_(true);
    }
    btn.addTarget_action_forControlEvents_(btn, "layoutIfNeeded", 64); // UIControlEventTouchUpInside
    return btn;
  }

  function dismissSheet() {
    if (activeOverlay) {
      safe(function () { activeOverlay.removeFromSuperview(); }, null);
      activeOverlay = null;
    }
    activeState = null;
  }

  function showToast(msg) {
    if (!activeState || !activeState.toastLabel) return;
    safe(function () {
      activeState.toastLabel.setText_(msg);
      activeState.toastLabel.setAlpha_(1.0);
    }, null);
    after(1.6, function () {
      if (!activeState || !activeState.toastLabel) return;
      safe(function () { activeState.toastLabel.setAlpha_(0.0); }, null);
    });
  }

  function presentAppDataSheet(iconView, bid) {
    dismissSheet();

    var info = collectAppInfo(iconView, bid);
    var host = safe(function () { return iconView ? iconView.window() : null; }, null);
    if (!host) {
      host = safe(function () {
        var ic = cls("SBIconController").sharedInstance();
        return ic ? ic.view() : null;
      }, null);
    }
    if (!host) {
      log("[AppData] no host window for " + bid);
      return;
    }

    var isLight = pref("theme") === "Light";
    var W = device.width || 393;
    var H = device.height || 852;
    var pad = 16;
    var cardW = W - pad * 2;
    var cardH = 448;
    var cardY = H - cardH - 26;

    var textPrimary = isLight ? color(17, 24, 39, 1) : color(248, 250, 252, 1);
    var textSecondary = isLight ? color(75, 85, 99, 1) : color(156, 163, 175, 1);
    var tileBg = isLight ? color(0, 0, 0, 0.06) : color(255, 255, 255, 0.09);
    var rowBg = isLight ? color(0, 0, 0, 0.05) : color(255, 255, 255, 0.07);
    var accent = color(56, 189, 248, 1);
    var danger = color(248, 113, 113, 1);

    // Root overlay container
    var overlay = cls("UIView").alloc().initWithFrame_([0, 0, W, H]);
    overlay.setBackgroundColor_(color(0, 0, 0, 0.42));
    whenGone(overlay, "setHidden:", 1);

    // Fullscreen dismiss backdrop button
    var backdrop = makeButton([0, 0, W, H], TAG_CLOSE, color(0, 0, 0, 0), 0);
    overlay.addSubview_(backdrop);

    // Bottom sheet card
    var card = cls("UIView").alloc().initWithFrame_([pad, cardY, cardW, cardH]);
    card.setBackgroundColor_(isLight ? color(245, 247, 252, 0.92) : color(22, 26, 36, 0.92));
    var cardLayer = card.layer();
    cardLayer.setCornerRadius_(28);
    cardLayer.setMasksToBounds_(true);
    safe(function () {
      cardLayer.setBorderWidth_(1);
      cardLayer.setBorderColor_(isLight ? color(0, 0, 0, 0.08).CGColor() : color(255, 255, 255, 0.12).CGColor());
    }, null);

    // Frosted blur behind card content
    safe(function () {
      var blur = cls("UIBlurEffect").effectWithStyle_(isLight ? 1 : 2); // Light / Dark
      var vev = cls("UIVisualEffectView").alloc().initWithEffect_(blur);
      vev.setFrame_([0, 0, cardW, cardH]);
      card.addSubview_(vev);
    }, null);

    // Grabber pill
    var grabber = cls("UIView").alloc().initWithFrame_([(cardW - 38) / 2, 9, 38, 4]);
    grabber.setBackgroundColor_(isLight ? color(0, 0, 0, 0.22) : color(255, 255, 255, 0.28));
    grabber.layer().setCornerRadius_(2);
    card.addSubview_(grabber);

    // Close button (top-right)
    var closeBtn = makeButton([cardW - 44, 14, 30, 30], TAG_CLOSE, tileBg, 15);
    var closeLbl = makeLabel([0, 0, 30, 30], "✕", font(13, "bold"), textSecondary, 1, 1);
    closeLbl.setUserInteractionEnabled_(false);
    closeBtn.addSubview_(closeLbl);
    card.addSubview_(closeBtn);

    // ---- Header: App Icon + Name + Version/Size ----
    var hx = 18;
    var hy = 26;
    if (info.iconImg) {
      var iv = cls("UIImageView").alloc().initWithFrame_([hx, hy, 56, 56]);
      iv.setImage_(info.iconImg);
      iv.layer().setCornerRadius_(13);
      iv.layer().setMasksToBounds_(true);
      card.addSubview_(iv);
    } else {
      var ph = cls("UIView").alloc().initWithFrame_([hx, hy, 56, 56]);
      ph.setBackgroundColor_(accent);
      ph.layer().setCornerRadius_(13);
      var phLbl = makeLabel([0, 0, 56, 56], (info.name || "A").charAt(0).toUpperCase(), font(24, "bold"), color(255, 255, 255, 1), 1, 1);
      ph.addSubview_(phLbl);
      card.addSubview_(ph);
    }

    var tx = hx + 68;
    var tw = cardW - tx - 50;
    card.addSubview_(makeLabel([tx, hy + 2, tw, 24], info.name, font(19, "bold"), textPrimary, 0, 1));

    var verStr = info.shortVer ? ("v" + info.shortVer + (info.buildVer ? " (" + info.buildVer + ")" : "")) : (info.buildVer ? "Build " + info.buildVer : "iOS App");
    var sizeStr = info.staticBytes > 0 ? ("  •  " + formatBytes(info.staticBytes)) : "";
    card.addSubview_(makeLabel([tx, hy + 26, tw, 18], verStr + sizeStr, font(12.5, "med"), textSecondary, 0, 1));

    // Bundle ID tap-to-copy pill
    var bidBtn = makeButton([hx, hy + 66, cardW - hx * 2, 34], TAG_COPY_BID, rowBg, 10);
    var bidLbl = makeLabel([10, 0, cardW - hx * 2 - 64, 34], info.bid, font(12, "mono"), textPrimary, 0, 1);
    bidLbl.setUserInteractionEnabled_(false);
    var bidCopyLbl = makeLabel([cardW - hx * 2 - 54, 0, 44, 34], "Copy", font(11.5, "semi"), accent, 2, 1);
    bidCopyLbl.setUserInteractionEnabled_(false);
    bidBtn.addSubview_(bidLbl);
    bidBtn.addSubview_(bidCopyLbl);
    card.addSubview_(bidBtn);

    // ---- Manage Actions Row (4 tiles: Clear Badge, Clear Caches, App Store, Copy Info) ----
    var ay = hy + 112;
    var gap = 8;
    var tileW = (cardW - hx * 2 - gap * 3) / 4;
    var tileH = 66;

    function addActionTile(idx, tag, title, subtitle, tint) {
      var x = hx + idx * (tileW + gap);
      var b = makeButton([x, ay, tileW, tileH], tag, tileBg, 14);
      var t = makeLabel([4, 10, tileW - 8, 22], title, font(12, "semi"), tint || textPrimary, 1, 1);
      t.setUserInteractionEnabled_(false);
      var s = makeLabel([4, 34, tileW - 8, 20], subtitle, font(11, "med"), textSecondary, 1, 1);
      s.setUserInteractionEnabled_(false);
      b.addSubview_(t);
      b.addSubview_(s);
      card.addSubview_(b);
      return { btn: b, title: t, sub: s };
    }

    var badgeSub = info.badgeText ? ("Badge: " + info.badgeText) : "No Badge";
    var cacheSub = info.cacheReadable ? formatBytes(info.cacheBytes) : (info.dynamicBytes > 0 ? formatBytes(info.dynamicBytes) : "Caches");
    var storeSub = info.itemID > 0 ? "Open" : "System";

    var badgeTile = addActionTile(0, TAG_CLEAR_BADGE, "Clear Badge", badgeSub, info.badgeText ? accent : textPrimary);
    var cacheTile = addActionTile(1, TAG_CLEAR_CACHE, "Clear Cache", cacheSub, danger);
    var storeTile = addActionTile(2, TAG_APPSTORE, "App Store", storeSub, info.itemID > 0 ? accent : textSecondary);
    var copyTile = addActionTile(3, TAG_COPY_ALL, "Copy Info", "All Data", accent);

    // ---- Storage & Containers Section ----
    var sy = ay + tileH + 14;
    var storageText = "STORAGE  •  App " + formatBytes(info.staticBytes) + "   Data " + formatBytes(info.dynamicBytes);
    card.addSubview_(makeLabel([hx + 2, sy, cardW - hx * 2, 16], storageText, font(11, "semi"), textSecondary, 0, 1));

    var ry = sy + 22;
    var rowH = 44;
    var rowGap = 8;
    var filzaOn = !!pref("filza");
    var actionHint = filzaOn ? "Filza" : "Copy";

    function addContainerRow(index, tag, label, valueText) {
      var y = ry + index * (rowH + rowGap);
      var b = makeButton([hx, y, cardW - hx * 2, rowH], tag, rowBg, 12);
      var l1 = makeLabel([12, 5, cardW - hx * 2 - 66, 16], label, font(12.5, "semi"), textPrimary, 0, 1);
      l1.setUserInteractionEnabled_(false);
      var l2 = makeLabel([12, 22, cardW - hx * 2 - 66, 16], valueText || "Unavailable", font(11, "mono"), textSecondary, 0, 1);
      l2.setUserInteractionEnabled_(false);
      var r = makeLabel([cardW - hx * 2 - 54, 0, 44, rowH], valueText ? actionHint : "—", font(11.5, "semi"), valueText ? accent : textSecondary, 2, 1);
      r.setUserInteractionEnabled_(false);
      b.addSubview_(l1);
      b.addSubview_(l2);
      b.addSubview_(r);
      card.addSubview_(b);
    }

    addContainerRow(0, TAG_BUNDLE_PATH, "Bundle Container", info.bundlePath);
    addContainerRow(1, TAG_DATA_PATH, "Data Container", info.dataPath);
    var groupSummary = info.groupPaths.length > 0
      ? (info.groupPaths.length + " group" + (info.groupPaths.length === 1 ? "" : "s") + " — " + info.groupPaths[0].id)
      : "No App Groups";
    addContainerRow(2, TAG_GROUPS_PATH, "App Groups", info.groupPaths.length > 0 ? groupSummary : "");

    // Toast feedback banner at bottom of card
    var toastLabel = makeLabel([hx, cardH - 26, cardW - hx * 2, 20], "", font(12, "semi"), accent, 1, 1);
    toastLabel.setAlpha_(0.0);
    card.addSubview_(toastLabel);

    overlay.addSubview_(card);
    host.addSubview_(overlay);

    activeOverlay = overlay;
    activeState = {
      info: info,
      bidCopyLbl: bidCopyLbl,
      badgeTile: badgeTile,
      cacheTile: cacheTile,
      toastLabel: toastLabel
    };
    log("[AppData] opened for " + info.bid + " (" + info.name + ")");
  }

  function handleActionTag(tag) {
    if (tag === TAG_CLOSE) {
      dismissSheet();
      return;
    }
    if (!activeState || !activeState.info) return;
    var info = activeState.info;
    var filzaOn = !!pref("filza");

    if (tag === TAG_COPY_BID) {
      copyText(info.bid);
      safe(function () { activeState.bidCopyLbl.setText_("Copied"); }, null);
      showToast("Copied Bundle ID: " + info.bid);
    } else if (tag === TAG_CLEAR_BADGE) {
      var cleared = false;
      if (info.app) {
        if (hasSel(info.app, "setBadgeValue:")) {
          safe(function () { info.app.setBadgeValue_(null); cleared = true; }, null);
        } else if (hasSel(info.app, "setBadgeNumberOrString:")) {
          safe(function () { info.app.setBadgeNumberOrString_(null); cleared = true; }, null);
        }
      }
      if (info.icon && hasSel(info.icon, "setBadge:")) {
        safe(function () { info.icon.setBadge_(null); cleared = true; }, null);
      }
      safe(function () { activeState.badgeTile.sub.setText_("Cleared ✓"); }, null);
      showToast(cleared ? "Badge cleared" : "No active badge");
    } else if (tag === TAG_CLEAR_CACHE) {
      if (!info.dataPath) {
        showToast("No data container for this app");
        return;
      }
      var r1 = clearDirContents(info.dataPath + "/Library/Caches");
      var r2 = clearDirContents(info.dataPath + "/tmp");
      var rem = r1.removed + r2.removed;
      var fail = r1.failed + r2.failed;
      if (rem > 0) {
        safe(function () { activeState.cacheTile.sub.setText_("0 B ✓"); }, null);
        showToast("Cleared " + rem + " cache item" + (rem === 1 ? "" : "s"));
      } else if (fail > 0) {
        safe(function () { activeState.cacheTile.sub.setText_("Protected"); }, null);
        showToast("Caches protected by iOS sandbox");
      } else {
        safe(function () { activeState.cacheTile.sub.setText_("0 B ✓"); }, null);
        showToast("Caches already empty");
      }
    } else if (tag === TAG_APPSTORE) {
      if (info.itemID > 0) {
        var url = "itms-apps://apps.apple.com/app/id" + Math.floor(info.itemID);
        dismissSheet();
        openURLString(url);
      } else {
        showToast("Not an App Store app");
      }
    } else if (tag === TAG_COPY_ALL) {
      var lines = [
        "App: " + info.name,
        "Bundle ID: " + info.bid,
        "Version: " + (info.shortVer || "?") + (info.buildVer ? " (" + info.buildVer + ")" : ""),
        "App Size: " + formatBytes(info.staticBytes),
        "Data Size: " + formatBytes(info.dynamicBytes)
      ];
      if (info.bundlePath) lines.push("Bundle: " + info.bundlePath);
      if (info.dataPath) lines.push("Data: " + info.dataPath);
      if (info.groupPaths.length > 0) {
        lines.push("Groups (" + info.groupPaths.length + "): " + info.groupPaths.map(function (g) { return g.id + " -> " + g.path; }).join(", "));
      }
      copyText(lines.join("\n"));
      showToast("Copied full AppData info");
    } else if (tag === TAG_BUNDLE_PATH) {
      if (!info.bundlePath) { showToast("Bundle path unavailable"); return; }
      if (filzaOn) { dismissSheet(); openURLString("filza://view" + info.bundlePath); }
      else { copyText(info.bundlePath); showToast("Copied Bundle Container path"); }
    } else if (tag === TAG_DATA_PATH) {
      if (!info.dataPath) { showToast("Data path unavailable"); return; }
      if (filzaOn) { dismissSheet(); openURLString("filza://view" + info.dataPath); }
      else { copyText(info.dataPath); showToast("Copied Data Container path"); }
    } else if (tag === TAG_GROUPS_PATH) {
      if (info.groupPaths.length === 0) { showToast("No App Groups"); return; }
      if (filzaOn) { dismissSheet(); openURLString("filza://view" + info.groupPaths[0].path); }
      else {
        var gp = info.groupPaths.map(function (g) { return g.id + ": " + g.path; }).join("\n");
        copyText(gp);
        showToast("Copied " + info.groupPaths.length + " App Group path(s)");
      }
    }
  }

  // ---- Shortcut Item Builder ----
  function makeShortcutItem(bid) {
    var ItemCls = cls("SBSApplicationShortcutItem");
    if (!ItemCls) return null;
    var item = ItemCls.alloc().init();
    item.setType_(ITEM_TYPE);
    item.setLocalizedTitle_("AppData");
    if (bid && hasSel(item, "setBundleIdentifierToLaunch:")) {
      safe(function () { item.setBundleIdentifierToLaunch_(bid); }, null);
    }
    safe(function () {
      var SysIcon = cls("SBSApplicationShortcutSystemIcon");
      if (SysIcon) {
        var ic = null;
        if (hasSel(SysIcon.alloc(), "initWithSystemImageName:")) {
          ic = SysIcon.alloc().initWithSystemImageName_("info.circle");
        } else if (hasSel(SysIcon.alloc(), "initWithType:")) {
          ic = SysIcon.alloc().initWithType_(0);
        }
        if (ic) item.setIcon_(ic);
      }
    }, null);
    return item;
  }

  function isAppDataItem(item) {
    if (!item || !hasSel(item, "type")) return false;
    return safe(function () { return strVal(item.type()) === ITEM_TYPE; }, false);
  }

  // ---- Install Hooks ----
  var hooked = 0;

  if (cls("SBHIconViewApplicationShortcutsContextMenuProvider")) {
    hook("SBHIconViewApplicationShortcutsContextMenuProvider", "effectiveApplicationShortcutItemsForIconView:", function (self, orig, iconView) {
      var res = orig();
      if (!enabled) return res;
      var bid = getBundleID(iconView);
      if (!bid) return res;

      var adItem = makeShortcutItem(bid);
      if (!adItem) return res;

      return safe(function () {
        var mut;
        if (!res) {
          mut = cls("NSMutableArray").array();
        } else if (Array.isArray(res)) {
          mut = cls("NSMutableArray").array();
          for (var i = 0; i < res.length; i++) mut.addObject_(res[i]);
        } else {
          mut = res.mutableCopy();
        }
        // Dedupe if already present
        var count = numVal(mut.count());
        for (var j = 0; j < count; j++) {
          if (isAppDataItem(mut.objectAtIndex_(j))) return mut;
        }
        mut.addObject_(adItem);
        return mut;
      }, res);
    });
    hooked++;

    hook("SBHIconViewApplicationShortcutsContextMenuProvider", "shouldActivateApplicationShortcutItem:atIndex:forIconView:", function (self, orig, item, idx, iconView) {
      if (enabled && isAppDataItem(item)) {
        var bid = getBundleID(iconView);
        if (bid) {
          after(0.08, function () { presentAppDataSheet(iconView, bid); });
        }
        return false; // handled; do not launch app
      }
      return orig();
    });
    hooked++;

    hook("+SBHIconViewApplicationShortcutsContextMenuProvider", "activateShortcut:withBundleIdentifier:forIconView:", function (self, orig, item, bid, iconView) {
      if (enabled && isAppDataItem(item)) {
        var targetBid = bid ? strVal(bid) : getBundleID(iconView);
        if (targetBid) {
          after(0.08, function () { presentAppDataSheet(iconView, targetBid); });
        }
        return;
      }
      orig();
    });
    hooked++;
  }

  // Lightweight button action dispatcher (only intercepts our TAG_BASE..TAG_BASE+19 tags)
  if (cls("UIControl")) {
    hook("UIControl", "sendAction:to:forEvent:", function (self, orig, action, target, event) {
      if (activeOverlay) {
        var t = safe(function () { return self.tag(); }, 0);
        if (t >= TAG_BASE && t < TAG_BASE + 20) {
          handleActionTag(t);
          return;
        }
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
