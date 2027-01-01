// Watusi Lite - Watusi-style WhatsApp tweak for jinsb 2.x ("app": "net.whatsapp.WhatsApp").
// Uses always() for thread-safe hooks across WhatsApp's XMPP/CoreData background queues and main thread.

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
  hideTyping: [
    ["XMPPPresenceControllerMain", "reportChatState:forJID:needsChatStateUpdate:isMetaAIMentioned:mentionedAgentJID:", 0],
    ["WAChatManager", "changeOutgoingChatState:forJID:", 0],
    ["WAChatManager", "changeOutgoingChatState:forChatJID:", 0],
    ["WAChatManager", "changeOutgoingChatState:forChatJID:needsChatStateUpdate:isMetaAIMentioned:mentionedAgentJID:", 0]
  ],
  ghostStatus: [
    ["WAStatusViewerViewController", "markCurrentStatusAsViewed", 0],
    ["WAStatusViewerViewController", "markStatusAsViewingIfNeeded:", 0],
    ["XMPPConnectionMain", "sendViewReceiptsForMessagesIfNeeded:", 0],
    ["XMPPConnectionMain", "sendViewReceiptsForMessagesIfNeeded:isStatusReceipt:", 0]
  ],
  noBlueMic: [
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
  unlimitedPins: [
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
  hideMetaAI: [
    ["WAChatListViewController", "setupMetaAIFloatingButton", 0]
  ]
};

const switches = {};
let totalRegistered = 0;
for (const key in groups) {
  switches[key] = groups[key].map(([c, sel, value]) => {
    totalRegistered++;
    return always(c, sel, value);
  });
}

// Forward limit returns an integer > 1, so handle via main-thread hook()
hook("WAMessagePresenterHelper", "forwardLimit", (self, orig) => {
  return pref("bypassForwardLimit") ? 999 : orig();
});
hook("WAForwardPickerViewController", "forwardLimit", (self, orig) => {
  return pref("bypassForwardLimit") ? 999 : orig();
});

function apply() {
  const active = [];
  for (const key in switches) {
    const on = !!pref(key);
    for (const turn of switches[key]) turn(on);
    if (on) active.push(key);
  }
  log("[WatusiLite] 1.0.0 active (" + active.length + "): " + (active.join(", ") || "none"));
}

apply();
onPrefs(apply);
log("[WatusiLite] 1.0.0 loaded (" + totalRegistered + " thread-safe hooks)");
