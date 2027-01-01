// WAImmortal (Watusi) 2.2.0 for jinsb 2.x ("app": "net.whatsapp.WhatsApp")
// Resident 1:1 port of teebee1337/WAImmortal (MIT):
// official WAImmortal icon & Settings UI, Privacy (65 thread-safe always() hooks),
// Call Confirm, Lock All Chats (passcode blur overlay), Archived Chats (Top/Bottom/Hidden),
// Status Downloader (floating button + action sheet), Voice Note Exporter,
// Save Profile Photos, Tab Bar Hiding, Send Haptics, and Shake to Open.

const VERSION = "2.2.0";
const PREFIX = "wai_js_";
const ARCHIVED_OPTIONS = ["Top", "Bottom", "Hidden"];
const WAI_ICON_B64 = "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";

const SECTIONS = [
  {
    title: "PRIVACY",
    rows: [
      { key: "antiViewOnce",        kind: "switch", tag: 100, def: true,  title: "Anti-View-Once",           sub: "View disappearing photos/videos indefinitely" },
      { key: "anonymousStatus",     kind: "switch", tag: 101, def: true,  title: "Ghost Status Viewing",     sub: "View status updates without sending view receipts" },
      { key: "disableReadReceipts", kind: "switch", tag: 102, def: false, title: "Disable Read Receipts",    sub: "Hide blue ticks when reading messages" },
      { key: "disableTyping",       kind: "switch", tag: 103, def: true,  title: "Disable Typing Indicator", sub: "Hide 'typing...' and 'recording audio...'" },
      { key: "antiRevoke",          kind: "switch", tag: 104, def: true,  title: "Message Anti-Revoke",      sub: "Keep messages deleted by sender" },
      { key: "freezeLastSeen",      kind: "switch", tag: 105, def: false, title: "Freeze Last Seen",         sub: "Stay offline to others while actively chatting" },
      { key: "stealthVoiceNotes",   kind: "switch", tag: 106, def: true,  title: "Voice Note Stealth",       sub: "Listen to voice notes without turning microphone blue" }
    ]
  },
  {
    title: "CALLS & CHATS",
    rows: [
      { key: "callConfirm",          kind: "switch", tag: 400, def: true,  title: "Confirm Calls",          sub: "Ask before starting a voice or video call" },
      { key: "unlimitedPinnedChats", kind: "switch", tag: 401, def: false, title: "Unlimited Pinned Chats", sub: "Bypass local 3-chat pin limit" },
      { key: "bypassForwardLimit",   kind: "switch", tag: 402, def: false, title: "Bypass Forward Limit",   sub: "Bypass local 5-chat forward limit" },
      { key: "lockAllChats",         kind: "switch", tag: 404, def: false, title: "Lock All Chats",         sub: "Require your passcode when opening any conversation" }
    ]
  },
  {
    title: "INTERFACE",
    rows: [
      { key: "hideMetaAIButton",      kind: "switch",    tag: 200, def: true,  title: "Hide Meta AI Button",    sub: "Hide the floating button in Chats" },
      { key: "hideChannelsTab",       kind: "switch",    tag: 201, def: false, title: "Hide Updates Tab",       sub: "Remove Status and Channels from the tab bar" },
      { key: "hideCommunitiesTab",    kind: "switch",    tag: 202, def: false, title: "Hide Communities Tab",   sub: "Remove Communities from the tab bar" },
      { key: "archivedChatsPosition", kind: "segmented", tag: 205, def: 0,     title: "Archived Chats",         sub: "Choose where Archived Chats appear in Chats.", options: ARCHIVED_OPTIONS },
      { key: "sendHaptics",           kind: "switch",    tag: 203, def: true,  title: "Send Haptics",           sub: "Play haptic feedback when sending a message" },
      { key: "shakeToOpen",           kind: "switch",    tag: 204, def: true,  title: "Shake to Open Settings", sub: "Shake your device to open WAImmortal Settings" }
    ]
  },
  {
    title: "MEDIA & SYSTEM",
    rows: [
      { key: "voiceNoteExporter",  kind: "switch", tag: 300, def: true, title: "Voice Note Exporter",   sub: "Save or share voice notes directly to Files & other apps" },
      { key: "statusDownloader",   kind: "switch", tag: 301, def: true, title: "Status Downloader",     sub: "Save status photos, videos & audio via button or menu" },
      { key: "saveProfilePhoto",   kind: "switch", tag: 302, def: true, title: "Save Profile Photos",   sub: "Restore Save & Share and allow screenshots" },
      { key: "hideOSUpdateBanner", kind: "switch", tag: 500, def: true, title: "Hide OS Update Banner", sub: "Suppress OS deprecation banners and expiry checks" }
    ]
  }
];

const ROW_BY_TAG = {};
const ROW_BY_KEY = {};
for (const sec of SECTIONS) {
  for (const r of sec.rows) {
    ROW_BY_TAG[r.tag] = r;
    ROW_BY_KEY[r.key] = r;
  }
}

// Persistent state: NSUserDefaults (in-app UI) synced with jinsb prefs
const state = { chatPasscode: "" };
const ud = () => { try { return cls("NSUserDefaults").standardUserDefaults(); } catch (e) { return null; } };

function parseArchivedPref(val) {
  if (typeof val === "number") return Math.max(0, Math.min(2, val | 0));
  if (typeof val === "string") {
    const idx = ARCHIVED_OPTIONS.indexOf(val);
    if (idx >= 0) return idx;
  }
  return 0;
}

function loadState(preferJinsb) {
  const d = ud();
  for (const key in ROW_BY_KEY) {
    const row = ROW_BY_KEY[key];
    const jp = pref(key);
    if (row.kind === "segmented") {
      let val = jp !== null ? parseArchivedPref(jp) : row.def;
      if (!preferJinsb && d) {
        try {
          const stored = d.objectForKey_(PREFIX + key);
          if (stored !== null && stored !== undefined) val = Math.max(0, Math.min(2, d.integerForKey_(PREFIX + key)));
        } catch (e) {}
      } else if (preferJinsb && d) {
        try { d.setInteger_forKey_(val, PREFIX + key); } catch (e) {}
      }
      state[key] = val;
    } else {
      let val = jp !== null ? !!jp : row.def;
      if (!preferJinsb && d) {
        try {
          const stored = d.objectForKey_(PREFIX + key);
          if (stored !== null && stored !== undefined) val = !!d.boolForKey_(PREFIX + key);
        } catch (e) {}
      } else if (preferJinsb && d) {
        try { d.setBool_forKey_(val, PREFIX + key); } catch (e) {}
      }
      state[key] = val;
    }
  }
  // Chat Lock Passcode
  let pass = "";
  const jPass = pref("chatPasscode");
  if (typeof jPass === "string" && jPass.length) pass = jPass;
  if (!preferJinsb && d) {
    try {
      const s = d.stringForKey_(PREFIX + "chatPasscode");
      if (s && String(s).length) pass = String(s);
    } catch (e) {}
  } else if (preferJinsb && d && pass.length) {
    try { d.setObject_forKey_(pass, PREFIX + "chatPasscode"); } catch (e) {}
  }
  state.chatPasscode = pass;
}

function setChatPasscode(pass) {
  state.chatPasscode = String(pass || "");
  const d = ud();
  if (d) { try { d.setObject_forKey_(state.chatPasscode, PREFIX + "chatPasscode"); } catch (e) {} }
}

function setSetting(key, val) {
  const row = ROW_BY_KEY[key];
  const d = ud();
  if (row && row.kind === "segmented") {
    const iv = Math.max(0, Math.min(2, val | 0));
    state[key] = iv;
    if (d) { try { d.setInteger_forKey_(iv, PREFIX + key); } catch (e) {} }
  } else {
    state[key] = !!val;
    if (d) { try { d.setBool_forKey_(!!val, PREFIX + key); } catch (e) {} }
  }
  applyAll();
}

function resetDefaults() {
  const d = ud();
  for (const key in ROW_BY_KEY) {
    const row = ROW_BY_KEY[key];
    state[key] = row.def;
    if (d) {
      try {
        if (row.kind === "segmented") d.setInteger_forKey_(row.def, PREFIX + key);
        else d.setBool_forKey_(row.def, PREFIX + key);
      } catch (e) {}
    }
  }
  applyAll();
}

// ---------------- Thread-safe always() hook groups ----------------
const groups = {
  freezeLastSeen: [
    ["XMPPConnectionMain", "sendPresenceWithNickname:", 0],
    ["XMPPConnectionMain", "presenceController:presenceDidChangeTo:", 0],
    ["XMPPPresenceController", "sendPresenceWithNickname:", 0],
    ["XMPPPresenceControllerMain", "sendPresence", 0],
    ["XMPPPresenceControllerMain", "sendPresenceWithNickname:", 0],
    ["XMPPPresenceControllerMain", "sendPresenceWithNickname:deviceAvailable:", 0],
    ["XMPPPresenceControllerMain", "reallySendPresenceWithNickname:presence:", 0]
  ],
  disableReadReceipts: [
    ["XMPPConnectionMain", "sendReadReceiptsForMessagesIfNeeded:", 0],
    ["XMPPConnectionMain", "sendReadReceiptsForMessagesIfNeeded:peripheralDeviceOrigin:", 0]
  ],
  disableTyping: [
    ["XMPPPresenceControllerMain", "reportChatState:forJID:needsChatStateUpdate:isMetaAIMentioned:mentionedAgentJID:", 0],
    ["WAChatManager", "changeOutgoingChatState:forJID:", 0],
    ["WAChatManager", "changeOutgoingChatState:forChatJID:", 0],
    ["WAChatManager", "changeOutgoingChatState:forChatJID:needsChatStateUpdate:isMetaAIMentioned:mentionedAgentJID:", 0]
  ],
  anonymousStatus: [
    ["WAStatusViewerViewController", "markCurrentStatusAsViewed", 0],
    ["WAStatusViewerViewController", "markStatusAsViewingIfNeeded:", 0],
    ["XMPPConnectionMain", "sendViewReceiptsForMessagesIfNeeded:", 0],
    ["XMPPConnectionMain", "sendViewReceiptsForMessagesIfNeeded:isStatusReceipt:", 0]
  ],
  stealthVoiceNotes: [
    ["XMPPConnectionMain", "sendPlayedReceiptsForMessages:", 0],
    ["WAMessage", "isEligibleForPlayedReceipts", 0],
    ["WAMessage", "needsSendPlayedReceipt", 0]
  ],
  antiRevoke: [
    ["WAChatStorage", "revokeIncomingMessage:updatedStanzaID:outOfOrder:revokeDate:deferAction:", 0],
    ["WAChatStorage", "revokeIncomingMessage:triggeredByMessageWithID:onDate:outOfOrder:revokedByAdminUserJID:deferAction:", 0],
    ["WADecryptedMessagePayloadMessageProcessorRevoke", "shouldQuietlyIgnoreDisallowedRevokeMessageStanza:input:messageToRevoke:messageRevocationSignal:revokeTooOld:revokePayment:pollAddOptionRevoke:", 1]
  ],
  antiViewOnce: [
    ["WAMessage", "canOpenViewOnceMessages", 1],
    ["WAMessage", "shouldExpireViewOnceContent", 0],
    ["WAMessage", "isViewOnceOpened", 0],
    ["WAMessage", "isViewOnceExpired", 0],
    ["WAMessage", "setViewOnceOpened:", 0],
    ["WAMessage", "markViewOnceMessageExpiredIfPossible", 0],
    ["WAMessage", "setViewOnceDefaultExpiration", 0],
    ["WAMessage", "setViewOnceMessageExpirationDate:postUpdateNotification:", 0],
    ["WAMessage", "restoreStateFromViewOnceToEmphemeral", 0],
    ["WAMessage", "logMessageView", 0],
    ["WAMessage", "markMessageAsPlayedWithXMPPConnection:", 0],
    ["WABlockScreenshotViewProvider", "isProtected", 0],
    ["WABlockScreenshotViewProvider", "setIsProtected:", 0],
    ["WAViewOnceSpLogger", "logWamEventScreenshotAttemptWithIsBlocked:message:", 0],
    ["WAViewOnceSpLogger", "logWamEventScreenRecordingAttemptWithIsBlocked:message:messageType:", 0],
    ["WAViewOnceMessageViewController", "userDidTakeScreenshot:", 0],
    ["WAGenericMediaBrowserViewController", "isProtected", 0],
    ["WAGenericMediaBrowserViewController", "verifyScreenshotProtection", 0],
    ["WAMediaBrowserViewController", "restrictsMediaActions", 0],
    ["WAMediaBrowserViewController", "userDidTakeScreenshot:", 0]
  ],
  saveProfilePhoto: [
    ["WAGroupIconViewController", "isProtected", 0],
    ["WAGroupIconViewController", "showSharePictureButton", 1],
    ["WAGroupIconViewController", "addScreenshotProtectionIfNeeded", 0],
    ["WAGroupIconViewController", "addScreenRecordingProtectionIfNeeded", 0],
    ["WAGroupIconViewController", "verifyScreenshotProtection", 0],
    ["WAGroupIconViewController", "userDidTakeScreenshot:", 0],
    ["WAGroupIconViewController", "showScreenshotBlockedToast", 0],
    ["WAPictureContainerViewControllerV3", "showSharePictureButton", 1],
    ["WAPictureContainerViewControllerV3", "installProfilePictureScreenshotProtectionIfNeeded", 0],
    ["WAPictureContainerViewControllerV3", "profilePictureUserDidTakeScreenshot:", 0],
    ["WAPictureContainerViewController", "showSharePictureButton", 1],
    ["_TtC21WAGroupAndContactInfo24CoverPhotoViewController", "isShareButtonVisible", 1]
  ],
  unlimitedPinnedChats: [
    ["WAChatSession", "canPinLocally", 1],
    ["WAChatSession", "canPin", 1],
    ["WAChatStorage", "canPinChatSession:", 1],
    ["WAChatStorage", "pinnedChatSessionCount", 0],
    ["WAMutableChatSession", "unpinOldPinsIfLimitExceededIn:", 0]
  ],
  bypassForwardLimit: [
    ["WAMessage", "isFrequentlyForwardedFanoutLimited", 0],
    ["WAMessagePresenterHelper", "areMessagesWithinForwardLimit:", 1],
    ["WAForwardPickerViewController", "areMessagesWithinForwardLimit:", 1],
    ["WAForwardPickerViewController", "reachedGroupForwardingLimit", 0],
    ["WAForwardPickerViewController", "showForwardLimitStatusUpsellIfNeeded", 0],
    ["WAForwardPickerViewControllerMain", "forwardPickerDataSourceShouldProhibitFrequentlyForwardedMessage:", 0],
    ["WAForwardPickerViewControllerMain", "configureForFrequentlyForwardedOnNextForward", 0]
  ],
  hideMetaAIButton: [
    ["WAChatListViewController", "setupMetaAIFloatingButton", 0]
  ],
  hideOSUpdateBanner: [
    ["WADeprecationBanner", "isEligible", 0],
    ["WARootViewController", "isBuildExpired", 0],
    ["WhatsAppAppDelegate", "isBuildExpired", 0],
    ["WhatsAppAppDelegate", "setBuildExpiredByServer", 0],
    ["WARootViewControllerInitializationManager", "isBuildExpired", 0],
    ["WARootViewControllerInitializationManager", "setBuildExpiredByServer", 0]
  ]
};

const switches = {};
let totalAlways = 0;
for (const key in groups) {
  switches[key] = groups[key].map(([c, sel, v]) => {
    totalAlways++;
    return always(c, sel, v);
  });
}

// Forward limit returns an integer > 1
hook("WAMessagePresenterHelper", "forwardLimit", (self, orig) => state.bypassForwardLimit ? 999 : orig());
hook("WAForwardPickerViewController", "forwardLimit", (self, orig) => state.bypassForwardLimit ? 999 : orig());

// ---------------- Shared UI & Toast Helpers ----------------
const UIColor = cls("UIColor");
const UIFont = cls("UIFont");
const UIImage = cls("UIImage");
const UISwitch = cls("UISwitch");
const UITableViewCell = cls("UITableViewCell");
const UIBarButtonItem = cls("UIBarButtonItem");

function waGreen() {
  return UIColor.colorWithRed_green_blue_alpha_(37 / 255, 211 / 255, 102 / 255, 1.0);
}

function getKeyWindow() {
  try {
    const app = cls("UIApplication").sharedApplication();
    try {
      const scenes = app.connectedScenes().allObjects();
      for (const sc of scenes) {
        if (sc.activationState && sc.activationState() === 0) {
          const ws = sc.windows ? sc.windows() : [];
          for (const w of ws) { if (w.isKeyWindow && w.isKeyWindow()) return w; }
          if (ws.length) return ws[0];
        }
      }
    } catch (e) {}
    const ws = views("UIWindow");
    return ws.find(w => { try { return w.isKeyWindow(); } catch (e) { return false; } }) || ws[0] || null;
  } catch (e) { return null; }
}

function getTopVC() {
  try {
    const win = getKeyWindow();
    let top = win ? win.rootViewController() : null;
    while (top && top.presentedViewController && top.presentedViewController()) {
      const next = top.presentedViewController();
      if (next.isBeingDismissed && next.isBeingDismissed()) break;
      top = next;
    }
    return top;
  } catch (e) { return null; }
}

function showToast(text, isError) {
  try {
    const win = getKeyWindow();
    if (!win) return;
    const old = win.viewWithTag_(998844);
    if (old) old.removeFromSuperview();

    const wb = win.bounds();
    const w = (wb && wb[2] > 0) ? wb[2] : 393;
    const pillW = Math.min(w - 48, 310);
    const pill = cls("UIView").alloc().initWithFrame_([(w - pillW) / 2, 62, pillW, 40]);
    pill.setTag_(998844);
    pill.setBackgroundColor_(isError
      ? UIColor.colorWithRed_green_blue_alpha_(0.78, 0.18, 0.18, 0.94)
      : UIColor.colorWithRed_green_blue_alpha_(0.11, 0.11, 0.13, 0.92));
    pill.layer().setCornerRadius_(20);
    pill.setClipsToBounds_(true);
    pill.setUserInteractionEnabled_(false);

    const lbl = cls("UILabel").alloc().initWithFrame_([16, 0, pillW - 32, 40]);
    lbl.setText_(String(text));
    lbl.setFont_(UIFont.systemFontOfSize_weight_(13.5, 0.23));
    lbl.setTextColor_(UIColor.whiteColor());
    lbl.setTextAlignment_(1);
    pill.addSubview_(lbl);

    win.addSubview_(pill);
    after(2.2, () => {
      try {
        const cur = win.viewWithTag_(998844);
        if (cur) cur.removeFromSuperview();
      } catch (e) {}
    });
  } catch (e) {}
}

// ---------------- Voice Note Exporter & Media Unlock (1:1 Upstream WAMessage) ----------------
let maskViewOnceForSave = false;

function isVoiceOrAudioMessage(msg) {
  if (!msg) return false;
  try { if (msg.isPTT && msg.isPTT()) return true; } catch (e) {}
  try { if (msg.isAudioOrViewOnceAudio && msg.isAudioOrViewOnceAudio()) return true; } catch (e) {}
  return false;
}

function isRealViewOnce(msg) {
  if (!msg) return false;
  const prev = maskViewOnceForSave;
  maskViewOnceForSave = false;
  let r = false;
  try {
    if (msg.isViewOnce && msg.isViewOnce()) r = true;
    else if (msg.isMessageViewOnce && msg.isMessageViewOnce()) r = true;
  } catch (e) {}
  maskViewOnceForSave = prev;
  return r;
}

function shouldUnlockMedia(msg) {
  if (!state.antiViewOnce && !state.voiceNoteExporter) return false;
  if (isRealViewOnce(msg)) return !!state.antiViewOnce;
  return !!state.voiceNoteExporter && isVoiceOrAudioMessage(msg);
}

function resolveFilePath(obj) {
  if (!obj) return null;
  const fm = cls("NSFileManager").defaultManager();
  const check = p => {
    if (!p) return null;
    const s = String(p);
    if (s.length && fm.fileExistsAtPath_(s)) return s;
    return null;
  };
  try { const p = obj.mediaPath && check(obj.mediaPath()); if (p) return p; } catch (e) {}
  try { const p = obj.mediaFilePath && check(obj.mediaFilePath()); if (p) return p; } catch (e) {}
  try {
    const u = obj.mediaFilePathURL ? obj.mediaFilePathURL() : (obj.mediaURL ? obj.mediaURL() : null);
    if (u && u.isFileURL && u.isFileURL()) { const p = check(u.path()); if (p) return p; }
  } catch (e) {}
  try { const p = obj.pjpegTemporaryMediaPath && check(obj.pjpegTemporaryMediaPath()); if (p) return p; } catch (e) {}
  return null;
}

function extractMediaPath(item) {
  if (!item) return null;
  let p = resolveFilePath(item);
  if (p) return p;
  try { if (item.statusModel) { p = resolveFilePath(item.statusModel()); if (p) return p; } } catch (e) {}
  try { if (item.message) { p = resolveFilePath(item.message()); if (p) return p; } } catch (e) {}
  try {
    const fm = cls("NSFileManager").defaultManager();
    const msg = item.message ? item.message() : item;
    const rel = msg && msg.valueForKeyPath_ ? msg.valueForKeyPath_("mediaItem.mediaLocalPath") : null;
    if (rel) {
      const s = String(rel);
      if (s.length && fm.fileExistsAtPath_(s)) return s;
      const miCls = cls("WAMediaItem");
      let ctx = null;
      try { ctx = msg.userContext ? msg.userContext() : null; } catch (e) {}
      if (!ctx) try { ctx = item.userContext ? item.userContext() : null; } catch (e) {}
      if (ctx && miCls && miCls.absolutePathFrom_userContext_) {
        const abs = miCls.absolutePathFrom_userContext_(s, ctx);
        if (abs && String(abs).length && fm.fileExistsAtPath_(String(abs))) return String(abs);
      }
    }
  } catch (e) {}
  return null;
}

function shareMediaFile(path, prefix, presenter) {
  if (!path) {
    showToast("Media isn't downloaded yet", true);
    return;
  }
  try {
    const fm = cls("NSFileManager").defaultManager();
    const nsPath = cls("NSString").stringWithString_(String(path));
    const ext = String(nsPath.pathExtension() || "").toLowerCase();
    const cleanExt = ext.length ? ext : (prefix === "VoiceNote" ? "opus" : "bin");
    const tmpDir = String(cls("NSURL").fileURLWithPath_(String(cls("NSProcessInfo").processInfo().environment().objectForKey_("TMPDIR") || "/tmp")).path() || "/tmp");
    const uuid = String(cls("NSUUID").UUID().UUIDString()).slice(0, 8);
    const dst = tmpDir + "/" + (prefix || "WAImmortal") + "_" + uuid + "." + cleanExt;
    let sharePath = String(path);
    try {
      if (fm.fileExistsAtPath_(dst)) fm.removeItemAtPath_error_(dst, null);
      if (fm.copyItemAtPath_toPath_error_(String(path), dst, null)) sharePath = dst;
    } catch (e) {}

    const url = cls("NSURL").fileURLWithPath_(sharePath);
    const avc = cls("UIActivityViewController").alloc().initWithActivityItems_applicationActivities_([url], null);
    const host = presenter || getTopVC();
    if (!host) { showToast("Couldn't open share sheet", true); return; }
    try {
      const pop = avc.popoverPresentationController();
      if (pop && host.view) {
        const v = host.view();
        pop.setSourceView_(v);
        pop.setSourceRect_([Math.max(0, v.bounds()[2] - 44), 64, 24, 24]);
      }
    } catch (e) {}
    host.presentViewController_animated_completion_(avc, true, null);
  } catch (e) {
    log("[WAI] shareMediaFile: " + e);
    showToast("Couldn't export media", true);
  }
}

hook("WAMessage", "isViewOnce", (self, orig) => (maskViewOnceForSave && state.antiViewOnce) ? false : orig());
hook("WAMessage", "isMessageViewOnce", (self, orig) => (maskViewOnceForSave && state.antiViewOnce) ? false : orig());
hook("WAMessage", "canSaveMedia", (self, orig) => orig() ? true : shouldUnlockMedia(self));
hook("WAMessage", "containsSaveableMedia", (self, orig) => orig() ? true : shouldUnlockMedia(self));
hook("WAMessage", "canForwardMedia", (self, orig) => orig() ? true : shouldUnlockMedia(self));
hook("WAMessage", "canBeForwarded", (self, orig) => orig() ? true : shouldUnlockMedia(self));
hook("WAMessage", "canEverBeForwarded", (self, orig) => orig() ? true : shouldUnlockMedia(self));

hook("WAMessage", "saveableMediaItem", (self, orig) => {
  let res = orig();
  if (res || !shouldUnlockMedia(self)) return res;
  const prev = maskViewOnceForSave;
  maskViewOnceForSave = true;
  try { res = orig(); } finally { maskViewOnceForSave = prev; }
  if (!res) { try { res = self.mediaItem ? self.mediaItem() : null; } catch (e) {} }
  return res;
});

hook("WAMessage", "saveMediaToCameraRoll", (self, orig) => {
  if (state.voiceNoteExporter && isVoiceOrAudioMessage(self)) {
    shareMediaFile(extractMediaPath(self), "VoiceNote", null);
    return;
  }
  if (!shouldUnlockMedia(self)) { orig(); return; }
  const prev = maskViewOnceForSave;
  maskViewOnceForSave = true;
  try { orig(); } finally { maskViewOnceForSave = prev; }
});

hook("WAMessage", "saveMediaToCameraRollWithSaver:", (self, orig, saver) => {
  if (state.voiceNoteExporter && isVoiceOrAudioMessage(self)) {
    shareMediaFile(extractMediaPath(self), "VoiceNote", null);
    return;
  }
  if (!shouldUnlockMedia(self)) { orig(saver); return; }
  const prev = maskViewOnceForSave;
  maskViewOnceForSave = true;
  try { orig(saver); } finally { maskViewOnceForSave = prev; }
});

// ---------------- Status Downloader (Floating Button + Action Sheet) ----------------
let activeStatusViewer = null;

function saveCurrentStatus(viewer, explicitMsg) {
  const vc = viewer || activeStatusViewer;
  let item = explicitMsg || null;
  let displayed = null;
  if (vc) {
    try { if (vc.displayedStatus) displayed = vc.displayedStatus(); } catch (e) {}
    if (!item) { try { if (vc.currentStatusItem) item = vc.currentStatusItem(); } catch (e) {} }
  }
  const path = extractMediaPath(item) || extractMediaPath(displayed);
  if (!path) {
    showToast("Status media isn't downloaded yet", true);
    return;
  }
  shareMediaFile(path, "WAStatus", vc || getTopVC());
}

function updateStatusDownloadButton(vc) {
  if (!vc) return;
  try {
    const v = vc.view();
    if (!v) return;
    let btn = v.viewWithTag_(998866);
    if (!state.statusDownloader) {
      if (btn) btn.removeFromSuperview();
      return;
    }
    const b = v.bounds();
    const w = (b && b[2] > 0) ? b[2] : 393;
    const h = (b && b[3] > 0) ? b[3] : 852;
    const btnX = w - 58;
    const btnY = Math.max(110, h - 148);
    if (!btn) {
      btn = cls("UIButton").buttonWithType_(0);
      btn.setTag_(998866);
      btn.setFrame_([btnX, btnY, 42, 42]);
      btn.setBackgroundColor_(UIColor.colorWithRed_green_blue_alpha_(0, 0, 0, 0.52));
      btn.layer().setCornerRadius_(21);
      btn.layer().setBorderWidth_(0.8);
      try { btn.layer().setBorderColor_(UIColor.colorWithWhite_alpha_(1.0, 0.28).CGColor()); } catch (e) {}
      btn.setClipsToBounds_(true);
      btn.setImage_forState_(UIImage.systemImageNamed_("arrow.down.to.line"), 0);
      btn.setTintColor_(UIColor.whiteColor());
      btn.setAccessibilityLabel_("Save Status");
      btn.addTarget_action_forControlEvents_(bridge, "cardDown:", 1);
      btn.addTarget_action_forControlEvents_(bridge, "cardUp:", 64 | 128 | 256);
      btn.addTarget_action_forControlEvents_(bridge, "downloadStatus", 64);
      v.addSubview_(btn);
    } else {
      btn.setFrame_([btnX, btnY, 42, 42]);
      v.bringSubviewToFront_(btn);
    }
  } catch (e) { log("[WAI] statusBtn: " + e); }
}

hook("WAStatusViewerViewController", "addButtonsToActionSheet:forIncomingStatusMessage:", (self, orig, sheet, msg) => {
  orig(sheet, msg);
  activeStatusViewer = self;
  if (!state.statusDownloader || !sheet) return;
  try {
    if (sheet.addButtonWithTitle_image_useBoldText_handler_) {
      sheet.addButtonWithTitle_image_useBoldText_handler_(
        "Save to Photos",
        UIImage.systemImageNamed_("arrow.down.to.line"),
        false,
        callback(() => saveCurrentStatus(self, msg))
      );
    }
  } catch (e) { log("[WAI] statusSheet: " + e); }
});

hook("WAStatusViewerViewController", "viewDidAppear:", (self, orig, anim) => {
  orig(anim);
  activeStatusViewer = self;
  updateStatusDownloadButton(self);
});

hook("WAStatusViewerViewController", "viewDidLayoutSubviews", (self, orig) => {
  orig();
  activeStatusViewer = self;
  updateStatusDownloadButton(self);
});

// ---------------- Lock All Chats (Main-Thread Blur Overlay + Passcode) ----------------
let chatLockGen = 1;
let unlockedGen = 0;
let unlockedSessionDesc = null;
let lockedChatVC = null;
let authPromptOpen = false;

function chatSessionKey(vc) {
  try {
    const s = vc && vc.chatSession ? vc.chatSession() : null;
    if (!s) return null;
    if (s.contactJID) return String(s.contactJID());
    return String(s.description());
  } catch (e) { return null; }
}

function chatNeedsLock(vc) {
  if (!state.lockAllChats || !state.chatPasscode.length) return false;
  const key = chatSessionKey(vc);
  if (!key) return false;
  return unlockedGen !== chatLockGen || unlockedSessionDesc !== key;
}

function removeChatLockOverlay(vc) {
  if (!vc) return;
  try {
    const v = vc.view();
    if (!v) return;
    const ov = v.viewWithTag_(998855);
    if (ov) ov.removeFromSuperview();
  } catch (e) {}
}

function showChatLockOverlay(vc) {
  if (!vc) return;
  try {
    const v = vc.view();
    if (!v) return;
    const b = v.bounds();
    const w = (b && b[2] > 0) ? b[2] : 393;
    const h = (b && b[3] > 0) ? b[3] : 852;
    let ov = v.viewWithTag_(998855);
    if (ov) {
      ov.setFrame_([0, 0, w, h]);
      v.bringSubviewToFront_(ov);
      return;
    }

    const blur = cls("UIBlurEffect").effectWithStyle_(13); // SystemMaterial
    ov = cls("UIVisualEffectView").alloc().initWithEffect_(blur);
    ov.setTag_(998855);
    ov.setFrame_([0, 0, w, h]);
    ov.setAutoresizingMask_(18); // FlexibleWidth | FlexibleHeight

    const content = ov.contentView();
    const cy = Math.floor(h * 0.38);

    const lockImg = cls("UIImageView").alloc().initWithFrame_([(w - 48) / 2, cy - 60, 48, 48]);
    lockImg.setImage_(UIImage.systemImageNamed_("lock.fill"));
    lockImg.setTintColor_(waGreen());
    lockImg.setContentMode_(1);
    content.addSubview_(lockImg);

    const tLbl = cls("UILabel").alloc().initWithFrame_([24, cy, w - 48, 28]);
    tLbl.setText_("Chat Locked");
    tLbl.setFont_(UIFont.systemFontOfSize_weight_(22, 0.4));
    tLbl.setTextColor_(UIColor.labelColor());
    tLbl.setTextAlignment_(1);
    content.addSubview_(tLbl);

    const sLbl = cls("UILabel").alloc().initWithFrame_([24, cy + 32, w - 48, 22]);
    sLbl.setText_("Enter your WAImmortal passcode to unlock");
    sLbl.setFont_(UIFont.systemFontOfSize_(14));
    sLbl.setTextColor_(UIColor.secondaryLabelColor());
    sLbl.setTextAlignment_(1);
    content.addSubview_(sLbl);

    const unlockBtn = cls("UIButton").buttonWithType_(0);
    unlockBtn.setFrame_([(w - 190) / 2, cy + 74, 190, 46]);
    unlockBtn.setBackgroundColor_(waGreen());
    unlockBtn.layer().setCornerRadius_(23);
    unlockBtn.setTitle_forState_("Unlock Chat", 0);
    unlockBtn.setTitleColor_forState_(UIColor.whiteColor(), 0);
    unlockBtn.titleLabel().setFont_(UIFont.systemFontOfSize_weight_(16, 0.3));
    unlockBtn.addTarget_action_forControlEvents_(bridge, "unlockChat", 64);
    content.addSubview_(unlockBtn);

    const backBtn = cls("UIButton").buttonWithType_(0);
    backBtn.setFrame_([(w - 140) / 2, cy + 130, 140, 36]);
    backBtn.setTitle_forState_("Back to Chats", 0);
    backBtn.setTitleColor_forState_(UIColor.secondaryLabelColor(), 0);
    backBtn.titleLabel().setFont_(UIFont.systemFontOfSize_(15));
    backBtn.addTarget_action_forControlEvents_(bridge, "leaveLockedChat", 64);
    content.addSubview_(backBtn);

    v.addSubview_(ov);
    v.bringSubviewToFront_(ov);
  } catch (e) { log("[WAI] chatOverlay: " + e); }
}

function promptChatUnlock(vc) {
  if (!vc || authPromptOpen || !chatNeedsLock(vc)) return;
  try {
    authPromptOpen = true;
    const alert = cls("UIAlertController").alertControllerWithTitle_message_preferredStyle_(
      "Unlock Chat",
      "Enter your WAImmortal passcode.",
      1
    );
    alert.addTextFieldWithConfigurationHandler_(callback(() => {}));
    try {
      const tf = alert.textFields()[0];
      if (tf) {
        tf.setSecureTextEntry_(true);
        tf.setPlaceholder_("Passcode");
        tf.setKeyboardType_(4); // NumberPad
      }
    } catch (e) {}
    alert.addAction_(cls("UIAlertAction").actionWithTitle_style_handler_("Cancel", 1, callback(() => {
      authPromptOpen = false;
    })));
    alert.addAction_(cls("UIAlertAction").actionWithTitle_style_handler_("Unlock", 0, callback(() => {
      authPromptOpen = false;
      let entered = "";
      try { entered = String(alert.textFields()[0].text() || ""); } catch (e) {}
      if (entered === state.chatPasscode) {
        unlockedGen = chatLockGen;
        unlockedSessionDesc = chatSessionKey(vc);
        removeChatLockOverlay(vc);
      } else {
        showToast("Incorrect passcode", true);
      }
    })));
    (vc || getTopVC()).presentViewController_animated_completion_(alert, true, null);
  } catch (e) {
    authPromptOpen = false;
    log("[WAI] promptChatUnlock: " + e);
  }
}

function promptSetPasscode(hostVC, onSaved, onCancelled) {
  try {
    const alert = cls("UIAlertController").alertControllerWithTitle_message_preferredStyle_(
      "Set Chat Lock Passcode",
      "Choose a passcode to lock your WhatsApp chats.",
      1
    );
    alert.addTextFieldWithConfigurationHandler_(callback(() => {}));
    try {
      const tf = alert.textFields()[0];
      if (tf) {
        tf.setSecureTextEntry_(true);
        tf.setPlaceholder_("Enter new passcode");
        tf.setKeyboardType_(4);
      }
    } catch (e) {}
    alert.addAction_(cls("UIAlertAction").actionWithTitle_style_handler_("Cancel", 1, callback(() => {
      if (onCancelled) onCancelled();
    })));
    alert.addAction_(cls("UIAlertAction").actionWithTitle_style_handler_("Save", 0, callback(() => {
      let entered = "";
      try { entered = String(alert.textFields()[0].text() || "").trim(); } catch (e) {}
      if (entered.length < 1) {
        showToast("Passcode can't be empty", true);
        if (onCancelled) onCancelled();
        return;
      }
      setChatPasscode(entered);
      showToast("Chat Lock passcode saved", false);
      if (onSaved) onSaved();
    })));
    (hostVC || getTopVC()).presentViewController_animated_completion_(alert, true, null);
  } catch (e) {
    if (onCancelled) onCancelled();
  }
}

hook("WAChatViewController", "setChatSession:", (self, orig, session) => {
  orig(session);
  lockedChatVC = self;
  if (chatNeedsLock(self)) showChatLockOverlay(self);
  else removeChatLockOverlay(self);
});

hook("WAChatViewController", "viewWillAppear:", (self, orig, anim) => {
  orig(anim);
  lockedChatVC = self;
  if (chatNeedsLock(self)) showChatLockOverlay(self);
  else removeChatLockOverlay(self);
});

hook("WAChatViewController", "viewDidAppear:", (self, orig, anim) => {
  orig(anim);
  lockedChatVC = self;
  if (chatNeedsLock(self)) {
    showChatLockOverlay(self);
    promptChatUnlock(self);
  }
});

hook("WhatsAppAppDelegate", "applicationDidEnterBackground:", (self, orig, app) => {
  orig(app);
  if (state.lockAllChats && state.chatPasscode.length) {
    chatLockGen++;
    unlockedSessionDesc = null;
    if (lockedChatVC) showChatLockOverlay(lockedChatVC);
  }
});

// ---------------- Send Haptics ----------------
let lastHapticAt = 0;
function triggerSendHaptic() {
  if (!state.sendHaptics) return;
  const now = Date.now();
  if (now - lastHapticAt < 200) return;
  lastHapticAt = now;
  try {
    const gen = cls("UIImpactFeedbackGenerator").alloc().initWithStyle_(1);
    gen.prepare();
    gen.impactOccurred();
  } catch (e) {}
}
hook("WAChatManager", "sendMessage:", (self, orig, msg) => { orig(msg); triggerSendHaptic(); });
hook("WAMessageSender", "sendMessage:", (self, orig, msg) => { orig(msg); triggerSendHaptic(); });

// ---------------- Archived Chats (Top / Bottom / Hidden) ----------------
let mainChatListVC = null;
let hasArchivedChats = null;
let origChatListFooter = null;

function findTableView(vc) {
  try { if (vc && vc.tableView) { const tv = vc.tableView(); if (tv) return tv; } } catch (e) {}
  return null;
}

function updateArchivedFooter(vc, forceReload) {
  if (!vc) return;
  try {
    const tv = findTableView(vc);
    if (!tv) return;
    const bounds = tv.bounds();
    const width = (bounds && bounds[2] > 0) ? bounds[2] : 393;
    const pos = state.archivedChatsPosition | 0;
    const curFooter = tv.tableFooterView();

    if (pos === 1 && hasArchivedChats !== false) {
      if (!curFooter || !curFooter.tag || curFooter.tag() !== 998877) {
        origChatListFooter = curFooter || null;
        const footer = cls("UIView").alloc().initWithFrame_([0, 0, width, 54]);
        footer.setTag_(998877);
        footer.setBackgroundColor_(UIColor.clearColor());
        footer.setAutoresizingMask_(2);

        const sep = cls("UIView").alloc().initWithFrame_([16, 0, Math.max(80, width - 32), 0.5]);
        sep.setBackgroundColor_(UIColor.separatorColor());
        sep.setAutoresizingMask_(2);
        footer.addSubview_(sep);

        const btn = cls("UIButton").buttonWithType_(0);
        btn.setFrame_([0, 1, width, 53]);
        btn.setAutoresizingMask_(2);
        btn.setBackgroundColor_(UIColor.clearColor());

        const icon = cls("UIImageView").alloc().initWithFrame_([20, 16, 22, 22]);
        icon.setImage_(UIImage.systemImageNamed_("archivebox"));
        icon.setTintColor_(waGreen());
        icon.setContentMode_(1);
        icon.setUserInteractionEnabled_(false);
        btn.addSubview_(icon);

        const lbl = cls("UILabel").alloc().initWithFrame_([54, 15, Math.max(100, width - 90), 24]);
        lbl.setText_("Archived");
        lbl.setFont_(UIFont.systemFontOfSize_weight_(16, 0.23));
        lbl.setTextColor_(UIColor.labelColor());
        lbl.setUserInteractionEnabled_(false);
        btn.addSubview_(lbl);

        const arrow = cls("UIImageView").alloc().initWithFrame_([width - 28, 19, 12, 16]);
        arrow.setImage_(UIImage.systemImageNamed_("chevron.right"));
        arrow.setTintColor_(UIColor.tertiaryLabelColor());
        arrow.setContentMode_(1);
        arrow.setAutoresizingMask_(1);
        arrow.setUserInteractionEnabled_(false);
        btn.addSubview_(arrow);

        btn.addTarget_action_forControlEvents_(bridge, "cardDown:", 1);
        btn.addTarget_action_forControlEvents_(bridge, "cardUp:", 64 | 128 | 256);
        btn.addTarget_action_forControlEvents_(bridge, "openArchivedChats", 64);

        footer.addSubview_(btn);
        tv.setTableFooterView_(footer);
      }
    } else if (curFooter && curFooter.tag && curFooter.tag() === 998877) {
      tv.setTableFooterView_(origChatListFooter || cls("UIView").alloc().initWithFrame_([0, 0, 0, 0]));
      origChatListFooter = null;
    }

    if (forceReload) {
      try { tv.reloadData(); } catch (e) {}
    }
  } catch (e) {
    log("[WAI] updateArchivedFooter: " + e);
  }
}

hook("WAChatListViewController", "shouldShowArchivedChatsRow", (self, orig) => {
  const origVal = !!orig();
  mainChatListVC = self;
  hasArchivedChats = origVal;
  if ((state.archivedChatsPosition | 0) > 0) return false;
  return origVal;
});

hook("WAChatListViewController", "viewDidLayoutSubviews", (self, orig) => {
  orig();
  mainChatListVC = self;
  updateArchivedFooter(self, false);
});

hook("WAChatListViewController", "viewWillAppear:", (self, orig, anim) => {
  orig(anim);
  mainChatListVC = self;
  updateArchivedFooter(self, false);
});

// ---------------- Tab Bar Hiding (Updates / Communities) ----------------
let mainTBC = null;
let originalTabs = null;
let tabSetterDepth = 0;

function tabMeta(vc) {
  let title = "", acc = "", rootName = "";
  try {
    const item = vc.tabBarItem();
    if (item) {
      title = String(item.title() || "");
      acc = String(item.accessibilityIdentifier() || "");
    }
  } catch (e) {}
  try {
    const navCls = cls("UINavigationController");
    if (navCls && vc.isKindOfClass_(navCls)) {
      const vcs = vc.viewControllers();
      if (vcs && vcs.length) rootName = String(vcs[0].description() || "");
    } else {
      rootName = String(vc.description() || "");
    }
  } catch (e) {}
  return { title: title.toLowerCase(), acc: acc.toLowerCase(), root: rootName.toLowerCase() };
}

function isChannelsTab(vc) {
  const m = tabMeta(vc);
  return m.acc.includes("status") || m.acc.includes("updates") || m.acc.includes("channels") ||
         m.title.includes("updates") || m.title.includes("status") || m.title.includes("channels") ||
         m.root.includes("status") || m.root.includes("updates");
}

function isCommunitiesTab(vc) {
  const m = tabMeta(vc);
  return m.acc.includes("communit") || m.title.includes("communit") || m.root.includes("communit");
}

function isChatsTab(vc) {
  const m = tabMeta(vc);
  return m.acc.includes("chats") || m.title.includes("chats") || m.root.includes("chatlist");
}

function isMainTabBar(tbc, list) {
  try {
    const waTBC = cls("WATabBarController");
    if (waTBC && tbc.isKindOfClass_(waTBC)) return true;
  } catch (e) {}
  const arr = list || originalTabs || (tbc ? tbc.viewControllers() : null) || [];
  for (const vc of arr) { if (isChatsTab(vc)) return true; }
  return false;
}

function filterTabs(vcs) {
  if (!vcs || !vcs.length) return vcs;
  if (!state.hideChannelsTab && !state.hideCommunitiesTab) return vcs;
  const kept = vcs.filter(vc => {
    if (state.hideChannelsTab && isChannelsTab(vc)) return false;
    if (state.hideCommunitiesTab && isCommunitiesTab(vc)) return false;
    return true;
  });
  return kept.some(isChatsTab) ? kept : vcs;
}

function refreshMainTabBar() {
  if (!mainTBC) return;
  try {
    if (!originalTabs || !originalTabs.length) {
      const cur = mainTBC.viewControllers();
      if (cur && cur.length) originalTabs = cur.slice();
    }
    if (!originalTabs || !originalTabs.length) return;
    const target = filterTabs(originalTabs);
    tabSetterDepth++;
    try {
      mainTBC.setViewControllers_animated_(target, false);
    } finally {
      tabSetterDepth--;
    }
  } catch (e) {}
}

hook("UITabBarController", "wa_setViewControllers:selectedIndex:", (self, orig, vcs, idx) => {
  if (tabSetterDepth > 0 || !vcs || !vcs.length || !isMainTabBar(self, vcs)) { orig(vcs, idx); return; }
  mainTBC = self;
  originalTabs = vcs.slice();
  const kept = filterTabs(originalTabs);
  let newIdx = idx;
  if (kept.length !== originalTabs.length) {
    const wanted = originalTabs[idx];
    const found = wanted ? kept.findIndex(v => v.isEqual_(wanted)) : -1;
    newIdx = found >= 0 ? found : Math.max(0, kept.findIndex(isChatsTab));
  }
  tabSetterDepth++;
  try { orig(kept, newIdx); } finally { tabSetterDepth--; }
});

hook("UITabBarController", "setViewControllers:animated:", (self, orig, vcs, anim) => {
  if (tabSetterDepth > 0 || !vcs || !vcs.length || !isMainTabBar(self, vcs)) { orig(vcs, anim); return; }
  mainTBC = self;
  originalTabs = vcs.slice();
  const kept = filterTabs(originalTabs);
  tabSetterDepth++;
  try { orig(kept, anim); } finally { tabSetterDepth--; }
});

hook("UITabBarController", "viewDidAppear:", (self, orig, anim) => {
  orig(anim);
  if (isMainTabBar(self, null)) {
    mainTBC = self;
    if (!originalTabs) {
      try { const cur = self.viewControllers(); if (cur && cur.length) originalTabs = cur.slice(); } catch (e) {}
    }
    refreshMainTabBar();
  }
});

// ---------------- Call Confirm ----------------
let bypassCallOnce = false;
function confirmCall(isVideo, proceedFn) {
  const top = getTopVC();
  if (!top) return false;
  try {
    const UIAlertController = cls("UIAlertController");
    const UIAlertAction = cls("UIAlertAction");
    const title = isVideo ? "Confirm Video Call" : "Confirm Voice Call";
    const msg = isVideo ? "Start this WhatsApp video call?" : "Start this WhatsApp voice call?";
    const alert = UIAlertController.alertControllerWithTitle_message_preferredStyle_(title, msg, 1);
    alert.addAction_(UIAlertAction.actionWithTitle_style_handler_("Cancel", 1, null));
    alert.addAction_(UIAlertAction.actionWithTitle_style_handler_("Call", 0, callback(() => {
      bypassCallOnce = true;
      try { proceedFn(); } finally { bypassCallOnce = false; }
    })));
    top.presentViewController_animated_completion_(alert, true, null);
    return true;
  } catch (e) {
    return false;
  }
}

hook("WACallManager", "attemptOutgoingVoiceCallWithParams:completion:", (self, orig, params, completion) => {
  if (!state.callConfirm || bypassCallOnce) { orig(params, completion); return; }
  let isVideo = false;
  try { isVideo = !!(params && params.hasVideo && params.hasVideo()); } catch (e) {}
  if (!confirmCall(isVideo, () => self.call("attemptOutgoingVoiceCallWithParams:completion:", params, completion))) {
    orig(params, completion);
  }
});

hook("WACallManager", "internalAttemptOutgoingVoiceCallWithJIDs:callUISource:withVideo:groupJID:", (self, orig, jids, src, isVideo, gid) => {
  if (!state.callConfirm || bypassCallOnce) { orig(jids, src, isVideo, gid); return; }
  if (!confirmCall(!!isVideo, () => self.call("internalAttemptOutgoingVoiceCallWithJIDs:callUISource:withVideo:groupJID:", jids, src, isVideo, gid))) {
    orig(jids, src, isVideo, gid);
  }
});

// ---------------- Official WAImmortal Icon ----------------
let cachedAppIcon = null;
function waiAppIcon() {
  if (cachedAppIcon) return cachedAppIcon;
  try {
    const data = cls("NSData").alloc().initWithBase64EncodedString_options_(WAI_ICON_B64, 0);
    if (data) {
      const img = UIImage.imageWithData_scale_(data, 3.0);
      if (img) { cachedAppIcon = img; return img; }
    }
  } catch (e) {}
  return UIImage.systemImageNamed_("shield.lefthalf.filled") || UIImage.systemImageNamed_("shield.fill");
}

function makeRoundedIconView(frame, radius, withBorder) {
  const iv = cls("UIImageView").alloc().initWithFrame_(frame);
  iv.setImage_(waiAppIcon());
  iv.setContentMode_(2);
  iv.layer().setCornerRadius_(radius);
  iv.setClipsToBounds_(true);
  if (withBorder) {
    try {
      iv.layer().setBorderWidth_(0.5);
      iv.layer().setBorderColor_(UIColor.separatorColor().CGColor());
    } catch (e) {}
  }
  iv.setUserInteractionEnabled_(false);
  return iv;
}

// ---------------- In-App WAImmortal Settings Modal UI (1:1 Upstream Layout) ----------------
let activeModalNav = null;

const WAIJSSettingsVC = newClass("WAIJSSettingsVC", "UITableViewController", {
  "viewDidLoad": ["v16@0:8", (self, orig) => {
    orig();
    try {
      self.setTitle_("WAImmortal");
      try { self.navigationController().navigationBar().setPrefersLargeTitles_(true); } catch (e) {}
      const done = UIBarButtonItem.alloc().initWithBarButtonSystemItem_target_action_(0, self, "waiCloseModal");
      self.navigationItem().setRightBarButtonItem_(done);
      self.tableView().setRowHeight_(-1);
      self.tableView().setEstimatedRowHeight_(64);

      const bounds = self.view().bounds();
      const width = (bounds && bounds[2] > 0) ? bounds[2] : 393;
      const header = cls("UIView").alloc().initWithFrame_([0, 0, width, 96]);
      header.setBackgroundColor_(UIColor.clearColor());
      header.setAutoresizingMask_(2);

      header.addSubview_(makeRoundedIconView([20, 19, 58, 58], 14.0, true));

      const titleLbl = cls("UILabel").alloc().initWithFrame_([92, 23, Math.max(120, width - 112), 22]);
      titleLbl.setText_("WAImmortal v" + VERSION);
      titleLbl.setFont_(UIFont.systemFontOfSize_weight_(17.0, 0.3));
      titleLbl.setTextColor_(UIColor.labelColor());
      titleLbl.setAutoresizingMask_(2);
      header.addSubview_(titleLbl);

      const subLbl = cls("UILabel").alloc().initWithFrame_([92, 48, Math.max(120, width - 112), 34]);
      subLbl.setText_("Deprecation bypass, privacy & UI suite");
      subLbl.setFont_(UIFont.systemFontOfSize_(13.0));
      subLbl.setTextColor_(UIColor.secondaryLabelColor());
      subLbl.setNumberOfLines_(2);
      subLbl.setAutoresizingMask_(2);
      header.addSubview_(subLbl);

      self.tableView().setTableHeaderView_(header);
    } catch (e) { log("[WAI] modal viewDidLoad: " + e); }
  }],
  "waiCloseModal": ["v16@0:8", (self, orig) => {
    try { self.dismissViewControllerAnimated_completion_(true, null); } catch (e) {}
    activeModalNav = null;
  }],
  "numberOfSectionsInTableView:": ["q24@0:8@16", (self, orig, tv) => SECTIONS.length + 1],
  "tableView:numberOfRowsInSection:": ["q32@0:8@16q24", (self, orig, tv, sec) => {
    if (sec < SECTIONS.length) return SECTIONS[sec].rows.length;
    return 2; // Change Chat Lock Passcode + Reset to Defaults
  }],
  "tableView:heightForRowAtIndexPath:": ["d32@0:8@16@24", (self, orig, tv, ip) => {
    const sec = ip.section();
    if (sec < SECTIONS.length) {
      const item = SECTIONS[sec].rows[ip.row()];
      if (item && item.kind === "segmented") return 108.0;
    }
    return -1.0;
  }],
  "tableView:titleForHeaderInSection:": ["@32@0:8@16q24", (self, orig, tv, sec) => {
    if (sec < SECTIONS.length) return SECTIONS[sec].title;
    return "ACTIONS";
  }],
  "tableView:titleForFooterInSection:": ["@32@0:8@16q24", (self, orig, tv, sec) => {
    if (sec === SECTIONS.length) return "WAImmortal (Watusi) " + VERSION + " for jinsb · Resident in WhatsApp.";
    return null;
  }],
  "tableView:cellForRowAtIndexPath:": ["@32@0:8@16@24", (self, orig, tv, ip) => {
    const sec = ip.section();
    const row = ip.row();
    if (sec === SECTIONS.length) {
      let cell = tv.dequeueReusableCellWithIdentifier_("wai_action");
      if (!cell) cell = UITableViewCell.alloc().initWithStyle_reuseIdentifier_(0, "wai_action");
      cell.setAccessoryView_(null);
      if (row === 0) {
        cell.textLabel().setText_(state.chatPasscode.length ? "Change Chat Lock Passcode" : "Set Chat Lock Passcode");
        cell.textLabel().setTextColor_(waGreen());
        cell.textLabel().setTextAlignment_(1);
      } else {
        cell.textLabel().setText_("Reset to Defaults");
        cell.textLabel().setTextColor_(UIColor.systemRedColor());
        cell.textLabel().setTextAlignment_(1);
      }
      return cell;
    }

    const item = SECTIONS[sec].rows[row];
    if (item.kind === "segmented") {
      let cell = tv.dequeueReusableCellWithIdentifier_("wai_seg");
      const bounds = tv.bounds();
      const cw = Math.max(240, ((bounds && bounds[2] > 0) ? bounds[2] : 393) - 64);
      if (!cell) {
        cell = UITableViewCell.alloc().initWithStyle_reuseIdentifier_(0, "wai_seg");
        cell.setSelectionStyle_(0);
        const cv = cell.contentView();

        const tLbl = cls("UILabel").alloc().initWithFrame_([16, 10, cw, 21]);
        tLbl.setTag_(701);
        tLbl.setFont_(UIFont.systemFontOfSize_weight_(16, 0.23));
        tLbl.setTextColor_(UIColor.labelColor());
        tLbl.setAutoresizingMask_(2);
        cv.addSubview_(tLbl);

        const sLbl = cls("UILabel").alloc().initWithFrame_([16, 33, cw, 18]);
        sLbl.setTag_(702);
        sLbl.setFont_(UIFont.systemFontOfSize_(12.5));
        sLbl.setTextColor_(UIColor.secondaryLabelColor());
        sLbl.setAutoresizingMask_(2);
        cv.addSubview_(sLbl);

        const seg = cls("UISegmentedControl").alloc().initWithItems_(item.options);
        seg.setTag_(703);
        seg.setFrame_([16, 58, cw, 34]);
        seg.setAutoresizingMask_(2);
        seg.addTarget_action_forControlEvents_(self, "waiSegmentChanged:", 4096);
        cv.addSubview_(seg);
      }
      const cv = cell.contentView();
      const tLbl = cv.viewWithTag_(701);
      const sLbl = cv.viewWithTag_(702);
      const seg = cv.viewWithTag_(703);
      if (tLbl) tLbl.setText_(item.title);
      if (sLbl) sLbl.setText_(item.sub);
      if (seg) seg.setSelectedSegmentIndex_(state[item.key] | 0);
      return cell;
    }

    let cell = tv.dequeueReusableCellWithIdentifier_("wai_switch");
    if (!cell) cell = UITableViewCell.alloc().initWithStyle_reuseIdentifier_(3, "wai_switch");
    cell.setSelectionStyle_(0);
    cell.textLabel().setText_(item.title);
    cell.textLabel().setFont_(UIFont.systemFontOfSize_weight_(16, 0.23));
    cell.textLabel().setNumberOfLines_(0);
    cell.detailTextLabel().setText_(item.sub);
    cell.detailTextLabel().setFont_(UIFont.systemFontOfSize_(12.5));
    cell.detailTextLabel().setTextColor_(UIColor.secondaryLabelColor());
    cell.detailTextLabel().setNumberOfLines_(0);

    let sw = cell.accessoryView();
    if (!sw) {
      sw = UISwitch.alloc().init();
      sw.setOnTintColor_(waGreen());
      sw.addTarget_action_forControlEvents_(self, "waiSwitchChanged:", 4096);
      cell.setAccessoryView_(sw);
    }
    sw.setTag_(item.tag);
    sw.setOn_animated_(!!state[item.key], false);
    return cell;
  }],
  "tableView:didSelectRowAtIndexPath:": ["v32@0:8@16@24", (self, orig, tv, ip) => {
    tv.deselectRowAtIndexPath_animated_(ip, true);
    if (ip.section() === SECTIONS.length) {
      if (ip.row() === 0) {
        promptSetPasscode(self, () => { try { tv.reloadData(); } catch (e) {} }, null);
      } else {
        try {
          const alert = cls("UIAlertController").alertControllerWithTitle_message_preferredStyle_(
            "Reset Settings",
            "Reset all WAImmortal settings to their default values?",
            1
          );
          alert.addAction_(cls("UIAlertAction").actionWithTitle_style_handler_("Cancel", 1, null));
          alert.addAction_(cls("UIAlertAction").actionWithTitle_style_handler_("Reset", 2, callback(() => {
            resetDefaults();
            try { tv.reloadData(); } catch (e) {}
          })));
          self.presentViewController_animated_completion_(alert, true, null);
        } catch (e) {
          resetDefaults();
          try { tv.reloadData(); } catch (e2) {}
        }
      }
    }
  }],
  "waiSwitchChanged:": ["v24@0:8@16", (self, orig, sender) => {
    try {
      const item = ROW_BY_TAG[sender.tag()];
      if (!item) return;
      const isOn = !!sender.isOn();
      if (item.key === "lockAllChats" && isOn && !state.chatPasscode.length) {
        promptSetPasscode(
          self,
          () => { setSetting("lockAllChats", true); try { self.tableView().reloadData(); } catch (e) {} },
          () => { try { sender.setOn_animated_(false, true); } catch (e) {} setSetting("lockAllChats", false); }
        );
        return;
      }
      setSetting(item.key, isOn);
    } catch (e) { log("[WAI] switch: " + e); }
  }],
  "waiSegmentChanged:": ["v24@0:8@16", (self, orig, sender) => {
    try {
      setSetting("archivedChatsPosition", sender.selectedSegmentIndex());
    } catch (e) { log("[WAI] segment: " + e); }
  }]
});

function openSettingsModal(presenter) {
  try {
    const host = presenter || getTopVC();
    if (!host) return;
    if (activeModalNav && activeModalNav.presentingViewController && activeModalNav.presentingViewController()) return;
    const vc = WAIJSSettingsVC.alloc().initWithStyle_(2);
    const nav = cls("UINavigationController").alloc().initWithRootViewController_(vc);
    nav.setModalPresentationStyle_(1);
    activeModalNav = nav;
    host.presentViewController_animated_completion_(nav, true, null);
  } catch (e) {
    log("[WAI] openSettingsModal: " + e);
  }
}

// Target bridge for Settings nav button, footer card, Archived Chats, Status Download & Chat Lock
const WAIJSBridge = newClass("WAIJSBridge", "NSObject", {
  "openSettings": ["v16@0:8", (self, orig) => openSettingsModal(null)],
  "openArchivedChats": ["v16@0:8", (self, orig) => {
    try { if (mainChatListVC && mainChatListVC.showAllArchivedChats) mainChatListVC.showAllArchivedChats(); } catch (e) {}
  }],
  "downloadStatus": ["v16@0:8", (self, orig) => saveCurrentStatus(activeStatusViewer, null)],
  "unlockChat": ["v16@0:8", (self, orig) => promptChatUnlock(lockedChatVC)],
  "leaveLockedChat": ["v16@0:8", (self, orig) => {
    try {
      if (lockedChatVC && lockedChatVC.navigationController && lockedChatVC.navigationController()) {
        lockedChatVC.navigationController().popViewControllerAnimated_(true);
      }
    } catch (e) {}
  }],
  "cardDown:": ["v24@0:8@16", (self, orig, btn) => { try { btn.setAlpha_(0.65); } catch (e) {} }],
  "cardUp:": ["v24@0:8@16", (self, orig, btn) => { try { btn.setAlpha_(1.0); } catch (e) {} }]
});
const bridge = WAIJSBridge.alloc().init();

// ---------------- WhatsApp Settings Injection (Top Bar App Icon + Footer Card) ----------------
function injectSettingsUI(vc) {
  try {
    const navItem = vc.navigationItem();
    if (navItem) {
      const existing = navItem.leftBarButtonItems() || [];
      const hasBtn = existing.some(it => { try { return it.tag() === 99911; } catch (e) { return false; } });
      if (!hasBtn) {
        const navBtn = cls("UIButton").buttonWithType_(0);
        navBtn.setFrame_([0, 0, 28, 28]);
        navBtn.addSubview_(makeRoundedIconView([1, 1, 26, 26], 6.5, true));
        navBtn.addTarget_action_forControlEvents_(bridge, "cardDown:", 1);
        navBtn.addTarget_action_forControlEvents_(bridge, "cardUp:", 64 | 128 | 256);
        navBtn.addTarget_action_forControlEvents_(bridge, "openSettings", 64);
        navBtn.setAccessibilityLabel_("WAImmortal Settings");

        const item = UIBarButtonItem.alloc().initWithCustomView_(navBtn);
        item.setTag_(99911);
        if (existing.length) navItem.setLeftBarButtonItems_([...existing, item]);
        else navItem.setLeftBarButtonItem_(item);
      }
    }

    const tv = vc.tableView ? vc.tableView() : null;
    if (!tv) return;
    const curFooter = tv.tableFooterView();
    if (curFooter && curFooter.tag && curFooter.tag() === 99912) return;

    const bounds = tv.bounds();
    const width = (bounds && bounds[2] > 0) ? bounds[2] : 393;
    const isDark = (() => { try { return tv.traitCollection().userInterfaceStyle() === 2; } catch (e) { return true; } })();
    const nativeH = (curFooter && curFooter.frame) ? Math.max(0, curFooter.frame()[3]) : 0;

    if (curFooter) tv.setTableFooterView_(null);

    const cardH = 62;
    const btnY = nativeH + 12;
    const totalH = btnY + cardH + 20;

    const container = cls("UIView").alloc().initWithFrame_([0, 0, width, totalH]);
    container.setTag_(99912);
    container.setBackgroundColor_(UIColor.clearColor());
    container.setAutoresizingMask_(2);

    if (curFooter) {
      curFooter.setFrame_([0, 0, width, nativeH]);
      container.addSubview_(curFooter);
    }

    const btnW = Math.max(120, width - 32);
    const btn = cls("UIButton").buttonWithType_(0);
    btn.setFrame_([16, btnY, btnW, cardH]);
    btn.setAutoresizingMask_(2);
    btn.setBackgroundColor_(isDark
      ? UIColor.colorWithRed_green_blue_alpha_(23 / 255, 23 / 255, 23 / 255, 1.0)
      : UIColor.whiteColor());
    btn.layer().setCornerRadius_(14.0);
    btn.setClipsToBounds_(true);

    btn.addSubview_(makeRoundedIconView([14, 16, 30, 30], 7.5, true));

    const titleLbl = cls("UILabel").alloc().initWithFrame_([54, 11, btnW - 86, 21]);
    titleLbl.setText_("WAImmortal Settings");
    titleLbl.setFont_(UIFont.systemFontOfSize_weight_(16, 0.3));
    titleLbl.setTextColor_(UIColor.labelColor());
    titleLbl.setUserInteractionEnabled_(false);
    btn.addSubview_(titleLbl);

    const subLbl = cls("UILabel").alloc().initWithFrame_([54, 33, btnW - 86, 17]);
    subLbl.setText_("Privacy, calls, interface and media options");
    subLbl.setFont_(UIFont.systemFontOfSize_(12.5));
    subLbl.setTextColor_(UIColor.secondaryLabelColor());
    subLbl.setUserInteractionEnabled_(false);
    btn.addSubview_(subLbl);

    const arrow = cls("UIImageView").alloc().initWithFrame_([btnW - 24, 23, 12, 16]);
    arrow.setImage_(UIImage.systemImageNamed_("chevron.right"));
    arrow.setTintColor_(UIColor.tertiaryLabelColor());
    arrow.setContentMode_(1);
    arrow.setUserInteractionEnabled_(false);
    btn.addSubview_(arrow);

    btn.addTarget_action_forControlEvents_(bridge, "cardDown:", 1);
    btn.addTarget_action_forControlEvents_(bridge, "cardUp:", 64 | 128 | 256);
    btn.addTarget_action_forControlEvents_(bridge, "openSettings", 64);

    container.addSubview_(btn);
    tv.setTableFooterView_(container);
  } catch (e) {
    log("[WAI] injectSettingsUI: " + e);
  }
}

hook("WASettingsViewController", "viewDidLoad", (self, orig) => { orig(); injectSettingsUI(self); });
hook("WASettingsViewController", "viewWillAppear:", (self, orig, anim) => { orig(anim); injectSettingsUI(self); });
hook("WASettingsViewController", "viewDidAppear:", (self, orig, anim) => { orig(anim); injectSettingsUI(self); });

// ---------------- Shake to Open Settings ----------------
hook("UIWindow", "motionEnded:withEvent:", (self, orig, motion, event) => {
  orig(motion, event);
  if (motion === 1 && state.shakeToOpen) openSettingsModal(null);
});

// ---------------- Apply all active switches ----------------
function applyAll() {
  const active = [];
  for (const key in switches) {
    const on = !!state[key];
    for (const turn of switches[key]) turn(on);
    if (on) active.push(key);
  }
  refreshMainTabBar();
  if (mainChatListVC) updateArchivedFooter(mainChatListVC, true);
  if (activeStatusViewer) updateStatusDownloadButton(activeStatusViewer);
  if (lockedChatVC) {
    if (chatNeedsLock(lockedChatVC)) showChatLockOverlay(lockedChatVC);
    else removeChatLockOverlay(lockedChatVC);
  }
  log("[WAImmortal] " + VERSION + " active (" + active.length + "): " + (active.join(", ") || "none") +
      " | archived=" + (ARCHIVED_OPTIONS[state.archivedChatsPosition | 0] || "Top"));
}

loadState(false);
applyAll();
onPrefs(() => { loadState(true); applyAll(); });
log("[WAImmortal] " + VERSION + " loaded (" + totalAlways + " thread-safe hooks + Status Downloader + Voice Note Exporter + Chat Lock)");
