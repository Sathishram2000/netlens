// Chrome opens the panel from the toolbar icon; Opera has no sidePanel API and uses sidebar_action instead.
chrome.sidePanel?.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});

// The panel tells us which tab it is debugging; when the panel closes, detach so Chrome's
// "is debugging this browser" banner goes away.
chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'panel') return;
  let tabId = null;
  port.onMessage.addListener((m) => { tabId = m.tabId; });
  port.onDisconnect.addListener(() => {
    if (tabId != null) chrome.debugger.detach({ tabId }).catch(() => {});
  });
});
