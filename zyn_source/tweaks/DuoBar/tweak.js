// DuoBar (ZYN Fix) v2.0.1 — Original by 34306, iOS 27.0.1 / jinsb 2.6.0 crash fix by NightVibes33 (ZYN)
// Fixes EXC_BAD_ACCESS in AnimationKit / UILabel.layer caused by detaching UILabel's backing CALayer
// via removeFromSuperlayer() and recreating UILabel on every layoutSubviews & 5s timer tick.

const UIView = cls("UIView");
const UIColor = cls("UIColor");
const UIBezierPath = cls("UIBezierPath");
const CALayer = cls("CALayer");
const CAShapeLayer = cls("CAShapeLayer");
const CATransaction = cls("CATransaction");
const UILabel = cls("UILabel");
const UIFont = cls("UIFont");
const NSProcessInfo = cls("NSProcessInfo");

let enabled = true;
let wifiState = 3;
let cellularBars = 4;
let airplaneMode = false;
let batteryPct = 100;
let batteryCharging = false;
let prefEpoch = 0;
let inUpdate = false;

const DEG = d => d * Math.PI / 180.0;
const TAG = 0x44554F;
const TAG_HIDDEN = TAG + 1;
const TAG_LABEL = TAG + 2;
const SHAPE_LAYER_NAME = "duobar_shapes";

for (const old of views("UIView")) {
  try { if (old.tag() === TAG) old.removeFromSuperview(); } catch (e) {}
}

function isKnownGlyph(cn) {
  if (!cn.startsWith("STUIStatusBar")) return false;
  return cn.includes("Battery") || cn.includes("Wifi") || cn.includes("Cellular") || cn.includes("Signal") || cn.includes("AirplaneMode");
}

function isStatusPrefix(cn) {
  return cn.startsWith("STUIStatusBar") || cn.startsWith("_STUIStatusBar") || cn.startsWith("_UIStatusBar") || cn.startsWith("UIStatusBar");
}

function rectUnion(a, b) {
  if (!a) return b;
  const x1 = Math.min(a[0], b[0]);
  const y1 = Math.min(a[1], b[1]);
  const x2 = Math.max(a[0] + a[2], b[0] + b[2]);
  const y2 = Math.max(a[1] + a[3], b[1] + b[3]);
  return [x1, y1, x2 - x1, y2 - y1];
}

function getOrCreateShapeRoot(duo) {
  const root = duo.layer();
  if (!root) return null;
  const subs = root.sublayers() || [];
  for (let i = 0; i < subs.length; i++) {
    try {
      if (String(subs[i].name() || "") === SHAPE_LAYER_NAME) return subs[i];
    } catch (e) {}
  }
  const shapeRoot = CALayer.layer();
  shapeRoot.setName_(SHAPE_LAYER_NAME);
  root.insertSublayer_atIndex_(shapeRoot, 0);
  return shapeRoot;
}

function getOrCreateLabel(duo) {
  let lbl = null;
  try { lbl = duo.viewWithTag_(TAG_LABEL); } catch (e) {}
  if (!lbl) {
    lbl = UILabel.alloc().initWithFrame_([0, 0, 28, 28]);
    lbl.setTag_(TAG_LABEL);
    lbl.setTextAlignment_(1);
    lbl.setUserInteractionEnabled_(false);
    lbl.setHidden_(true);
    duo.addSubview_(lbl);
  }
  return lbl;
}

function walkTree(view, host, rightEdgeX, active, state) {
  let subs = null;
  try { subs = view.subviews(); } catch (e) {}
  if (!subs) return;
  for (let i = 0; i < subs.length; i++) {
    const sub = subs[i];
    if (!sub) continue;
    let tag = 0;
    try { tag = sub.tag(); } catch (e) {}
    if (tag === TAG || tag === TAG_LABEL) continue;

    let cn = "";
    try { cn = String(sub.class().description()); } catch (e) { continue; }

    if (cn.includes("SignalView")) {
      try { const c = sub.valueForKey_("activeColor"); if (c) state.sigColor = c; } catch (e) {}
    }
    if (cn.includes("String") || cn.includes("Label")) {
      try { const c = sub.textColor(); if (c) state.lblColor = c; } catch (e) {}
    }

    let r = null;
    try { r = sub.superview().convertRect_toView_(sub.frame(), host); } catch (e) { continue; }
    if (!r) continue;

    const known = isKnownGlyph(cn);
    let childSubs = null;
    try { childSubs = sub.subviews(); } catch (e) {}
    const leaf = (!childSubs || childSubs.length === 0);
    const rightRegion = (r[0] + r[2] / 2.0) > rightEdgeX;
    const match = known || (leaf && rightRegion && isStatusPrefix(cn) && r[2] > 1.0);

    if (match) {
      const wasHiddenByUs = (tag === TAG_HIDDEN);
      if (active) {
        const wasVisible = (!sub.isHidden() && sub.alpha() > 0.02) || wasHiddenByUs;
        if (wasVisible) {
          state.anyVisible = true;
          state.cluster = rectUnion(state.cluster, r);
          if (cn.includes("BatteryView") && r[3] > 1.0) {
            if (!state.battRect || r[3] < state.battRect[3]) state.battRect = r;
          }
        }
        if (!wasHiddenByUs) {
          sub.setHidden_(true);
          sub.setTag_(TAG_HIDDEN);
          whenGone(sub, "setHidden:", 0);
        } else if (!sub.isHidden()) {
          sub.setHidden_(true);
        }
      } else if (wasHiddenByUs) {
        sub.setHidden_(false);
        sub.setTag_(0);
      }
    }
    if (!leaf) walkTree(sub, host, rightEdgeX, active, state);
  }
}

function renderDuo(duo, tint, sz) {
  let lowPower = false;
  try { lowPower = NSProcessInfo.processInfo().isLowPowerModeEnabled(); } catch (e) {}
  const pct = Math.max(0, Math.min(100, Math.round(batteryPct)));
  const lvl = pct / 100.0;
  const charging = batteryCharging;
  const mode = pref("colorMode") || "Adaptive";
  const showPercent = pref("showPercent") !== false;

  let active = tint || UIColor.whiteColor();
  if (mode === "White") active = UIColor.whiteColor();
  if (mode === "Black") active = UIColor.blackColor();

  let tintDesc = "";
  try { tintDesc = String(active.description()); } catch (e) {}

  const key = [prefEpoch, sz, pct, charging, lowPower, wifiState, cellularBars, airplaneMode, mode, showPercent, tintDesc].join("|");
  const shapeRoot = getOrCreateShapeRoot(duo);
  if (!shapeRoot) return;
  const existingShapes = shapeRoot.sublayers() || [];

  let prevKey = "";
  try { prevKey = String(duo.accessibilityIdentifier() || ""); } catch (e) {}
  if (existingShapes.length > 0 && prevKey === key) return;
  try { duo.setAccessibilityIdentifier_(key); } catch (e) {}

  const w = sz, h = sz;
  const s = Math.min(w, h) / 436.0;
  const X = v => w / 2.0 + (v - 237.0) * s;
  const Y = v => h / 2.0 + (v - 211.0) * s;

  const isBlack = (mode === "Black");
  const inactive = isBlack
    ? UIColor.colorWithWhite_alpha_(0.0, 0x38 / 255.0)
    : UIColor.colorWithWhite_alpha_(1.0, 0x55 / 255.0);

  let bcol = active;
  if (charging) bcol = UIColor.colorWithRed_green_blue_alpha_(52 / 255, 199 / 255, 89 / 255, 1);
  else if (lowPower) bcol = UIColor.colorWithRed_green_blue_alpha_(1.0, 204 / 255, 0, 1);
  else if (pct <= 20) bcol = UIColor.colorWithRed_green_blue_alpha_(1.0, 59 / 255, 48 / 255, 1);

  const cx = X(237), cy = Y(211), r = 163.0 * s;
  const ringW = 26.0 * s;

  // Disable implicit CA animations & only mutate our isolated shapeRoot (never touch duo.layer().sublayers / lbl.layer())
  let txStarted = false;
  try {
    if (CATransaction) {
      CATransaction.begin();
      CATransaction.setDisableActions_(true);
      txStarted = true;
    }

    for (let i = existingShapes.length - 1; i >= 0; i--) {
      existingShapes[i].removeFromSuperlayer();
    }

    function addArc(a0, a1, color) {
      const p = UIBezierPath.bezierPathWithArcCenter_radius_startAngle_endAngle_clockwise_([cx, cy], r, DEG(a0), DEG(a1), true);
      const l = CAShapeLayer.layer();
      l.setPath_(p.CGPath());
      l.setStrokeColor_(color.CGColor());
      l.setFillColor_(UIColor.clearColor().CGColor());
      l.setLineWidth_(ringW);
      l.setLineCap_("round");
      shapeRoot.addSublayer_(l);
    }

    const start = 151.5, sweep = 237.0;
    const lbl = getOrCreateLabel(duo);

    if (!showPercent) {
      addArc(start, start + sweep, inactive);
      if (lvl > 0) addArc(start, start + sweep * lvl, bcol);
      if (lbl && !lbl.isHidden()) lbl.setHidden_(true);
    } else {
      const oStart = 151.5, oEnd = 388.5;
      const full = (pct >= 100);
      const leftTopEnd = full ? 231.0 : 236.0;
      const rightTopStart = full ? 309.0 : 304.0;
      addArc(oStart, leftTopEnd, inactive);
      addArc(rightTopStart, oEnd, inactive);

      const progressEnd = oStart + sweep * lvl;
      const leftProgEnd = Math.min(progressEnd, leftTopEnd);
      if (leftProgEnd > oStart) addArc(oStart, leftProgEnd, bcol);
      if (progressEnd > rightTopStart) addArc(rightTopStart, Math.min(progressEnd, oEnd), bcol);

      if (lbl) {
        lbl.setFrame_([0, Y(60) - 55 * s, w, 110 * s]);
        lbl.setText_(String(pct));
        lbl.setFont_(UIFont.systemFontOfSize_weight_(92.0 * s, 0.4));
        lbl.setTextColor_(active);
        if (lbl.isHidden()) lbl.setHidden_(false);
      }
    }

    const dotx = [143, 202, 272, 331];
    const doty = [342, 372, 372, 342];
    const shownCell = airplaneMode ? 0 : cellularBars;
    for (let i = 0; i < 4; i++) {
      const col = (shownCell > i) ? active : inactive;
      const dp = UIBezierPath.bezierPathWithArcCenter_radius_startAngle_endAngle_clockwise_([X(dotx[i]), Y(doty[i])], 18.0 * s, 0, DEG(360), true);
      const dl = CAShapeLayer.layer();
      dl.setPath_(dp.CGPath());
      dl.setFillColor_(col.CGColor());
      shapeRoot.addSublayer_(dl);
    }

    if (wifiState >= 0) {
      const wifiW = 21.0 * s;
      const a1 = UIBezierPath.bezierPath();
      a1.moveToPoint_([X(171), Y(194)]);
      a1.addCurveToPoint_controlPoint1_controlPoint2_([X(304), Y(194)], [X(205), Y(160)], [X(269), Y(160)]);
      const l1 = CAShapeLayer.layer();
      l1.setPath_(a1.CGPath());
      l1.setStrokeColor_((wifiState >= 2 ? active : inactive).CGColor());
      l1.setFillColor_(UIColor.clearColor().CGColor());
      l1.setLineWidth_(wifiW);
      l1.setLineCap_("round");
      shapeRoot.addSublayer_(l1);

      const a2 = UIBezierPath.bezierPath();
      a2.moveToPoint_([X(199), Y(224)]);
      a2.addCurveToPoint_controlPoint1_controlPoint2_([X(277), Y(224)], [X(220), Y(203)], [X(256), Y(203)]);
      const l2 = CAShapeLayer.layer();
      l2.setPath_(a2.CGPath());
      l2.setStrokeColor_((wifiState >= 1 ? active : inactive).CGColor());
      l2.setFillColor_(UIColor.clearColor().CGColor());
      l2.setLineWidth_(wifiW);
      l2.setLineCap_("round");
      shapeRoot.addSublayer_(l2);

      const tp = UIBezierPath.bezierPath();
      tp.moveToPoint_([X(237), Y(238)]);
      tp.addCurveToPoint_controlPoint1_controlPoint2_([X(215), Y(255)], [X(223), Y(238)], [X(215), Y(247)]);
      tp.addCurveToPoint_controlPoint1_controlPoint2_([X(233), Y(279)], [X(215), Y(262)], [X(226), Y(273)]);
      tp.addCurveToPoint_controlPoint1_controlPoint2_([X(242), Y(279)], [X(236), Y(282)], [X(239), Y(282)]);
      tp.addCurveToPoint_controlPoint1_controlPoint2_([X(260), Y(255)], [X(249), Y(273)], [X(260), Y(262)]);
      tp.addCurveToPoint_controlPoint1_controlPoint2_([X(237), Y(238)], [X(260), Y(247)], [X(251), Y(238)]);
      tp.closePath();
      const tl = CAShapeLayer.layer();
      tl.setPath_(tp.CGPath());
      tl.setFillColor_(active.CGColor());
      shapeRoot.addSublayer_(tl);
    } else if (airplaneMode) {
      const YA = v => Y(v - 18.0);
      const p = UIBezierPath.bezierPath();
      p.moveToPoint_([X(237), YA(143)]);
      p.addCurveToPoint_controlPoint1_controlPoint2_([X(225), YA(163)], [X(230), YA(143)], [X(226), YA(151)]);
      p.addLineToPoint_([X(221), YA(205)]);
      p.addLineToPoint_([X(165), YA(239)]);
      p.addCurveToPoint_controlPoint1_controlPoint2_([X(156), YA(257)], [X(157), YA(244)], [X(154), YA(251)]);
      p.addCurveToPoint_controlPoint1_controlPoint2_([X(174), YA(261)], [X(158), YA(263)], [X(166), YA(264)]);
      p.addLineToPoint_([X(221), YA(244)]);
      p.addLineToPoint_([X(220), YA(278)]);
      p.addLineToPoint_([X(196), YA(297)]);
      p.addCurveToPoint_controlPoint1_controlPoint2_([X(193), YA(311)], [X(191), YA(301)], [X(190), YA(307)]);
      p.addCurveToPoint_controlPoint1_controlPoint2_([X(207), YA(312)], [X(196), YA(315)], [X(202), YA(314)]);
      p.addLineToPoint_([X(237), YA(300)]);
      p.addLineToPoint_([X(267), YA(312)]);
      p.addCurveToPoint_controlPoint1_controlPoint2_([X(281), YA(311)], [X(272), YA(314)], [X(278), YA(315)]);
      p.addCurveToPoint_controlPoint1_controlPoint2_([X(278), YA(297)], [X(284), YA(307)], [X(283), YA(301)]);
      p.addLineToPoint_([X(254), YA(278)]);
      p.addLineToPoint_([X(253), YA(244)]);
      p.addLineToPoint_([X(300), YA(261)]);
      p.addCurveToPoint_controlPoint1_controlPoint2_([X(318), YA(257)], [X(308), YA(264)], [X(316), YA(263)]);
      p.addCurveToPoint_controlPoint1_controlPoint2_([X(309), YA(239)], [X(320), YA(251)], [X(317), YA(244)]);
      p.addLineToPoint_([X(253), YA(205)]);
      p.addLineToPoint_([X(249), YA(163)]);
      p.addCurveToPoint_controlPoint1_controlPoint2_([X(237), YA(143)], [X(248), YA(151)], [X(244), YA(143)]);
      p.closePath();
      const al = CAShapeLayer.layer();
      al.setPath_(p.CGPath());
      al.setFillColor_(active.CGColor());
      shapeRoot.addSublayer_(al);
    }
  } finally {
    if (txStarted) {
      try { CATransaction.commit(); } catch (e) {}
    }
  }
}

function updateBar(self) {
  if (inUpdate) return;
  inUpdate = true;
  try {
    const host = self.foregroundView() || self;
    const win = self.window();
    const d = self.currentData() || self.currentAggregatedData();
    if (d) {
      try {
        const w = d.wifiEntry();
        if (w) wifiState = w.isEnabled() ? w.displayValue() : -1;
      } catch (e) {}
      try {
        const ce = d.cellularEntry();
        if (ce) {
          cellularBars = ce.isEnabled() ? ce.displayValue() : -1;
          if (ce.isEnabled()) airplaneMode = false;
        }
      } catch (e) {}
      try {
        const ae = d.airplaneModeEntry();
        if (ae) airplaneMode = Boolean(ae.isEnabled());
      } catch (e) {}
      try {
        const be = d.mainBatteryEntry();
        if (be) {
          batteryPct = be.capacity();
          const bState = be.state();
          batteryCharging = (bState === 1 || bState === 2);
        }
      } catch (e) {}
    }

    let duo = host.viewWithTag_(TAG);
    if (!duo) {
      duo = UIView.alloc().initWithFrame_([0, 0, 28, 28]);
      duo.setTag_(TAG);
      duo.setUserInteractionEnabled_(false);
      whenGone(duo, "setHidden:", 1);
      host.addSubview_(duo);
      getOrCreateShapeRoot(duo);
      getOrCreateLabel(duo);
    }

    const hb = host.bounds();
    const hbW = hb[2], hbH = hb[3];
    const state = { cluster: null, battRect: null, anyVisible: false, sigColor: null, lblColor: null };
    walkTree(host, host, hbW * 0.52, enabled, state);

    const winVisible = win && !win.isHidden() && win.alpha() > 0.05 && !self.isHidden() && self.alpha() > 0.05;
    const show = Boolean(enabled && state.anyVisible && winVisible);
    if (Boolean(duo.isHidden()) !== !show) {
      duo.setHidden_(!show);
    }
    if (!show) return;

    const anchorH = state.battRect ? state.battRect[3] : (state.cluster ? state.cluster[3] : 13.0);
    const base = Math.max(20.0, Math.min(36.0, anchorH * 2.0));
    const scale = (Number(pref("scale")) || 100) / 100.0;
    const sz = Math.round(Math.max(12.0, Math.min(64.0, base * scale)));
    const addX = Number(pref("offsetX")) || 0;
    const addY = Number(pref("offsetY")) || 0;
    const cy = (state.battRect ? (state.battRect[1] + state.battRect[3] / 2) : (state.cluster ? (state.cluster[1] + state.cluster[3] / 2) : hbH / 2)) - addY;
    const cx = ((state.cluster && state.cluster[2] > 1.0) ? (state.cluster[0] + state.cluster[2] / 2) : (hbW - sz / 2 - 10.0)) + addX;
    const fx = Math.round(cx - sz / 2);
    const fy = Math.round(cy - sz / 2);

    const curFrame = duo.frame();
    if (!curFrame || Math.round(curFrame[0]) !== fx || Math.round(curFrame[1]) !== fy || Math.round(curFrame[2]) !== sz || Math.round(curFrame[3]) !== sz) {
      duo.setFrame_([fx, fy, sz, sz]);
    }

    try {
      const hostSubs = host.subviews();
      if (hostSubs && hostSubs.length > 0 && hostSubs[hostSubs.length - 1].tag() !== TAG) {
        host.bringSubviewToFront_(duo);
      }
    } catch (e) {}

    const tint = state.sigColor || state.lblColor || UIColor.whiteColor();
    renderDuo(duo, tint, sz);
  } catch (e) {} finally {
    inUpdate = false;
  }
}

function refreshAll() {
  for (const bar of views("STUIStatusBar")) {
    try { updateBar(bar); } catch (e) {}
  }
}

after(1.5, () => {
  hook("STUIStatusBarIndicatorAirplaneModeItem", "imageForUpdate:", (self, orig, update) => {
    if (enabled) { airplaneMode = true; return null; }
    return orig();
  });
  hook("STUIStatusBar", "layoutSubviews", (self, orig) => {
    orig();
    updateBar(self);
  });
  refreshAll();
});

onPrefs(() => { prefEpoch++; refreshAll(); });
onSwitch(on => { enabled = on; prefEpoch++; refreshAll(); });
every(5, refreshAll);
