// WAImmortal (Watusi) 2.0.0 for jinsb 2.x ("app": "net.whatsapp.WhatsApp")
// Ported from teebee1337/WAImmortal (MIT) with full in-app WAImmortal Settings UI,
// thread-safe always() hooks across WhatsApp's XMPP/CoreData queues, tab hiding,
// send haptics, call confirmation, and Shake to Open.

const PREFIX = "wai_js_";
const SECTIONS = [
  {
    title: "PRIVACY",
    rows: [
      { key: "antiViewOnce",        tag: 100, def: true,  title: "Anti-View-Once",           sub: "View disappearing photos/videos indefinitely" },
      { key: "anonymousStatus",     tag: 101, def: true,  title: "Ghost Status Viewing",     sub: "View status updates without sending view receipts" },
      { key: "disableReadReceipts", tag: 102, def: false, title: "Disable Read Receipts",    sub: "Hide blue ticks when reading messages" },
      { key: "disableTyping",       tag: 103, def: true,  title: "Disable Typing Indicator", sub: "Hide 'typing...' and 'recording audio...'" },
      { key: "antiRevoke",          tag: 104, def: true,  title: "Message Anti-Revoke",      sub: "Keep messages deleted by sender" },
      { key: "freezeLastSeen",      tag: 105, def: false, title: "Freeze Last Seen",         sub: "Stay offline to others while actively chatting" },
      { key: "stealthVoiceNotes",   tag: 106, def: true,  title: "Voice Note Stealth",       sub: "Listen to voice notes without turning microphone blue" }
    ]
  },
  {
    title: "CALLS & CHATS",
    rows: [
      { key: "callConfirm",          tag: 400, def: true,  title: "Confirm Calls",          sub: "Ask before starting a voice or video call" },
      { key: "unlimitedPinnedChats", tag: 401, def: false, title: "Unlimited Pinned Chats", sub: "Bypass local 3-chat pin limit" },
      { key: "bypassForwardLimit",   tag: 402, def: false, title: "Bypass Forward Limit",   sub: "Bypass local 5-chat forward limit" }
    ]
  },
  {
    title: "INTERFACE",
    rows: [
      { key: "hideMetaAIButton",   tag: 200, def: true,  title: "Hide Meta AI Button",    sub: "Hide the floating button in Chats" },
      { key: "hideChannelsTab",    tag: 201, def: false, title: "Hide Updates Tab",       sub: "Remove Status and Channels from the tab bar" },
      { key: "hideCommunitiesTab", tag: 202, def: false, title: "Hide Communities Tab",   sub: "Remove Communities from the tab bar" },
      { key: "hideArchivedChats",  tag: 205, def: false, title: "Hide Archived Chats",    sub: "Hide the Archived row from the Chats list" },
      { key: "sendHaptics",        tag: 203, def: true,  title: "Send Haptics",           sub: "Play haptic feedback when sending a message" },
      { key: "shakeToOpen",        tag: 204, def: true,  title: "Shake to Open Settings", sub: "Shake your device to open WAImmortal Settings" }
    ]
  },
  {
    title: "MEDIA & SYSTEM",
    rows: [
      { key: "saveProfilePhoto",   tag: 302, def: true,  title: "Save Profile Photos",   sub: "Restore Save & Share and allow screenshots" },
      { key: "hideOSUpdateBanner", tag: 500, def: true,  title: "Hide OS Update Banner", sub: "Suppress OS deprecation banners and expiry checks" }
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
const state = {};
const ud = () => { try { return cls("NSUserDefaults").standardUserDefaults(); } catch (e) { return null; } };

function loadState(preferJinsb) {
  const d = ud();
  for (const key in ROW_BY_KEY) {
    const defVal = ROW_BY_KEY[key].def;
    const jp = pref(key);
    let val = jp !== null ? !!jp : defVal;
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

function setSetting(key, val) {
  state[key] = !!val;
  const d = ud();
  if (d) {
    try { d.setBool_forKey_(!!val, PREFIX + key); } catch (e) {}
  }
  applyAll();
}

function resetDefaults() {
  const d = ud();
  for (const key in ROW_BY_KEY) {
    state[key] = ROW_BY_KEY[key].def;
    if (d) { try { d.setBool_forKey_(state[key], PREFIX + key); } catch (e) {} }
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
  hideArchivedChats: [
    ["WAChatListViewController", "shouldShowArchivedChatsRow", 0]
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

// ---------------- Top ViewController & Call Confirm ----------------
function getTopVC() {
  try {
    const app = cls("UIApplication").sharedApplication();
    let win = null;
    try {
      const scenes = app.connectedScenes().allObjects();
      for (const sc of scenes) {
        if (sc.activationState && sc.activationState() === 0) {
          const ws = sc.windows ? sc.windows() : [];
          for (const w of ws) { if (w.isKeyWindow && w.isKeyWindow()) { win = w; break; } }
          if (!win && ws.length) win = ws[0];
        }
      }
    } catch (e) {}
    if (!win) {
      const ws = views("UIWindow");
      win = ws.find(w => { try { return w.isKeyWindow(); } catch (e) { return false; } }) || ws[0];
    }
    let top = win ? win.rootViewController() : null;
    while (top && top.presentedViewController && top.presentedViewController()) {
      const next = top.presentedViewController();
      if (next.isBeingDismissed && next.isBeingDismissed()) break;
      top = next;
    }
    return top;
  } catch (e) { return null; }
}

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

// ---------------- In-App WAImmortal Settings Modal UI ----------------
const UIColor = cls("UIColor");
const UIFont = cls("UIFont");
const UIImage = cls("UIImage");
const UISwitch = cls("UISwitch");
const UITableViewCell = cls("UITableViewCell");
const UIBarButtonItem = cls("UIBarButtonItem");

function waGreen() {
  return UIColor.colorWithRed_green_blue_alpha_(37 / 255, 211 / 255, 102 / 255, 1.0);
}

let activeModalNav = null;

const WAIJSSettingsVC = newClass("WAIJSSettingsVC", "UITableViewController", {
  "viewDidLoad": ["v16@0:8", (self, orig) => {
    orig();
    try {
      self.setTitle_("WAImmortal Settings");
      const done = UIBarButtonItem.alloc().initWithBarButtonSystemItem_target_action_(0, self, "waiCloseModal");
      self.navigationItem().setRightBarButtonItem_(done);
      self.tableView().setRowHeight_(-1);
      self.tableView().setEstimatedRowHeight_(58);
    } catch (e) { log("[WAI] modal viewDidLoad: " + e); }
  }],
  "waiCloseModal": ["v16@0:8", (self, orig) => {
    try { self.dismissViewControllerAnimated_completion_(true, null); } catch (e) {}
    activeModalNav = null;
  }],
  "numberOfSectionsInTableView:": ["q24@0:8@16", (self, orig, tv) => SECTIONS.length + 1],
  "tableView:numberOfRowsInSection:": ["q32@0:8@16q24", (self, orig, tv, sec) => {
    if (sec < SECTIONS.length) return SECTIONS[sec].rows.length;
    return 1; // Reset to Defaults
  }],
  "tableView:titleForHeaderInSection:": ["@32@0:8@16q24", (self, orig, tv, sec) => {
    if (sec < SECTIONS.length) return SECTIONS[sec].title;
    return "ACTIONS";
  }],
  "tableView:titleForFooterInSection:": ["@32@0:8@16q24", (self, orig, tv, sec) => {
    if (sec === SECTIONS.length) return "WAImmortal (Watusi) 2.0.0 for jinsb · Changes apply immediately.";
    return null;
  }],
  "tableView:cellForRowAtIndexPath:": ["@32@0:8@16@24", (self, orig, tv, ip) => {
    const sec = ip.section();
    const row = ip.row();
    if (sec === SECTIONS.length) {
      let cell = tv.dequeueReusableCellWithIdentifier_("wai_reset");
      if (!cell) cell = UITableViewCell.alloc().initWithStyle_reuseIdentifier_(0, "wai_reset");
      cell.textLabel().setText_("Reset to Defaults");
      cell.textLabel().setTextColor_(UIColor.systemRedColor());
      cell.textLabel().setTextAlignment_(1);
      cell.setAccessoryView_(null);
      return cell;
    }
    const item = SECTIONS[sec].rows[row];
    let cell = tv.dequeueReusableCellWithIdentifier_("wai_switch");
    if (!cell) cell = UITableViewCell.alloc().initWithStyle_reuseIdentifier_(3, "wai_switch"); // Subtitle style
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
      sw.addTarget_action_forControlEvents_(self, "waiSwitchChanged:", 4096); // UIControlEventValueChanged
      cell.setAccessoryView_(sw);
    }
    sw.setTag_(item.tag);
    sw.setOn_animated_(!!state[item.key], false);
    return cell;
  }],
  "tableView:didSelectRowAtIndexPath:": ["v32@0:8@16@24", (self, orig, tv, ip) => {
    tv.deselectRowAtIndexPath_animated_(ip, true);
    if (ip.section() === SECTIONS.length) {
      resetDefaults();
      try { tv.reloadData(); } catch (e) {}
    }
  }],
  "waiSwitchChanged:": ["v24@0:8@16", (self, orig, sender) => {
    try {
      const item = ROW_BY_TAG[sender.tag()];
      if (item) setSetting(item.key, !!sender.isOn());
    } catch (e) { log("[WAI] switch: " + e); }
  }]
});

function openSettingsModal(presenter) {
  try {
    const host = presenter || getTopVC();
    if (!host) return;
    if (activeModalNav && activeModalNav.presentingViewController && activeModalNav.presentingViewController()) return;
    const vc = WAIJSSettingsVC.alloc().initWithStyle_(2); // UITableViewStyleInsetGrouped
    const nav = cls("UINavigationController").alloc().initWithRootViewController_(vc);
    nav.setModalPresentationStyle_(1); // UIModalPresentationPageSheet
    activeModalNav = nav;
    host.presentViewController_animated_completion_(nav, true, null);
  } catch (e) {
    log("[WAI] openSettingsModal: " + e);
  }
}

// Target bridge for Settings nav button & footer card
const WAIJSBridge = newClass("WAIJSBridge", "NSObject", {
  "openSettings": ["v16@0:8", (self, orig) => openSettingsModal(null)],
  "cardDown:": ["v24@0:8@16", (self, orig, btn) => { try { btn.setAlpha_(0.65); } catch (e) {} }],
  "cardUp:": ["v24@0:8@16", (self, orig, btn) => { try { btn.setAlpha_(1.0); } catch (e) {} }]
});
const bridge = WAIJSBridge.alloc().init();

// ---------------- WhatsApp Settings Injection (Top Bar Shield + Footer Card) ----------------
function injectSettingsUI(vc) {
  try {
    // 1. Top-left shield button (appended after WhatsApp's existing left item)
    const navItem = vc.navigationItem();
    if (navItem) {
      const existing = navItem.leftBarButtonItems() || [];
      const hasShield = existing.some(it => { try { return it.tag() === 99911; } catch (e) { return false; } });
      if (!hasShield) {
        const img = UIImage.systemImageNamed_("shield.lefthalf.filled") || UIImage.systemImageNamed_("shield.fill");
        const btn = UIBarButtonItem.alloc().initWithImage_style_target_action_(img, 0, bridge, "openSettings");
        btn.setTag_(99911);
        btn.setTintColor_(waGreen());
        btn.setAccessibilityLabel_("WAImmortal Settings");
        if (existing.length) {
          navItem.setLeftBarButtonItems_([...existing, btn]);
        } else {
          navItem.setLeftBarButtonItem_(btn);
        }
      }
    }

    // 2. Bottom rounded WAImmortal Settings card in tableFooterView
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
    container.setAutoresizingMask_(2); // FlexibleWidth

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

    // Shield icon
    const icon = cls("UIImageView").alloc().initWithFrame_([14, 16, 30, 30]);
    icon.setImage_(UIImage.systemImageNamed_("shield.lefthalf.filled") || UIImage.systemImageNamed_("shield.fill"));
    icon.setTintColor_(waGreen());
    icon.setContentMode_(1); // ScaleAspectFit
    icon.setUserInteractionEnabled_(false);
    btn.addSubview_(icon);

    // Title
    const titleLbl = cls("UILabel").alloc().initWithFrame_([54, 11, btnW - 86, 21]);
    titleLbl.setText_("WAImmortal Settings");
    titleLbl.setFont_(UIFont.systemFontOfSize_weight_(16, 0.3));
    titleLbl.setTextColor_(UIColor.labelColor());
    titleLbl.setUserInteractionEnabled_(false);
    btn.addSubview_(titleLbl);

    // Subtitle
    const subLbl = cls("UILabel").alloc().initWithFrame_([54, 33, btnW - 86, 17]);
    subLbl.setText_("Privacy, calls, interface and media options");
    subLbl.setFont_(UIFont.systemFontOfSize_(12.5));
    subLbl.setTextColor_(UIColor.secondaryLabelColor());
    subLbl.setUserInteractionEnabled_(false);
    btn.addSubview_(subLbl);

    // Chevron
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
  if (motion === 1 && state.shakeToOpen) {
    openSettingsModal(null);
  }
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
  log("[WAImmortal] 2.0.0 active (" + active.length + "): " + (active.join(", ") || "none"));
}

loadState(false);
applyAll();
onPrefs(() => { loadState(true); applyAll(); });
log("[WAImmortal] 2.0.0 loaded (" + totalAlways + " thread-safe hooks + in-app Settings UI)");
