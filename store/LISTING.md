# Chrome Web Store submission — copy & paste

Everything below goes into the [Developer Dashboard](https://chrome.google.com/webstore/devconsole). Fields are listed in the order the dashboard shows them.

---

## Package

Upload `store/netlens-<version>.zip` — build it with:

```bash
sh store/build.sh
```

---

## Store listing tab

**Title** (from manifest)
```
Netlens — Network Inspector
```

**Summary** (from manifest, max 132 chars)
```
See every API call a page makes — payloads, responses and timing — in Chrome's side panel, without opening DevTools.
```

**Description**
```
Netlens is a clean, fast network inspector that lives in Chrome's side panel. See every API call a page makes — status, payload, response and timing — right next to the page, without opening DevTools.

━━ APIs FIRST ━━
Netlens opens on an APIs filter that shows only real API calls (Fetch, XHR, EventSource, WebSocket). Scripts, images, fonts, static files and analytics beacons are hidden, so you see what matters. Tap "All" any time to see everything.

━━ FEATURES ━━
• Timeline — every request on a time rail with start offset, duration, size and colour-coded status
• Host bubbles — focus on a single domain with one tap; a red dot flags hosts with errors
• Request → Response card — method, host, headers and body on one side; status, type and size on the other
• Response viewer — syntax-highlighted JSON, image previews, text and WebSocket messages
• Headers & payload — request/response headers, query parameters, form data and JSON bodies
• Timing breakdown — queueing, DNS, connect, SSL, request, waiting (TTFB) and download
• Copy URL, Copy as cURL, Copy response — reproduce any call in your terminal
• Search by URL, method or status, filter by type, pause, clear and preserve across navigations

━━ HOW IT WORKS ━━
Netlens reads the same Chrome DevTools Protocol network events as the DevTools Network tab, using Chrome's debugger API. While the panel is open Chrome shows a "Netlens started debugging this browser" banner — this is expected and disappears when you close the panel.

━━ PRIVATE BY DESIGN ━━
No servers, no accounts, no analytics, no tracking. Captured requests stay in the panel's memory and are cleared when you close it.

━━ OPEN SOURCE ━━
MIT licensed: https://github.com/Sathishram2000/Netlense---Network-call-extension
```

**Category:** `Developer Tools`
**Language:** `English`

**Graphic assets**
| Field | File |
| --- | --- |
| Store icon (128×128) | `icons/128.png` |
| Screenshots (1280×800) | `store/screenshot-1.jpg`, `store/screenshot-2.jpg`, `store/screenshot-3.jpg` |
| Small promo tile (440×280) | `store/promo-small.jpg` |

**Official URL:** _(leave empty unless you own a verified domain)_
**Homepage URL:** `https://github.com/Sathishram2000/Netlense---Network-call-extension`
**Support URL:** `https://github.com/Sathishram2000/Netlense---Network-call-extension/issues`

---

## Privacy practices tab

**Single purpose description**
```
Netlens shows the network requests of the current tab — URLs, headers, payloads, responses and timing — in Chrome's side panel so developers can inspect API calls without opening DevTools.
```

**Permission justification — `debugger`**
```
Netlens attaches to the tab the user is inspecting and listens to Chrome DevTools Protocol "Network" events to display request URLs, headers, request bodies, response bodies and timing in the side panel. This is the extension's core function; the webRequest API cannot provide response bodies or detailed timing. The debugger is attached only while the side panel is open and only to the active tab, and is detached when the panel closes. Only Network.* and Page.getFrameTree commands are used.
```

**Permission justification — `sidePanel`**
```
The extension's entire user interface is displayed in Chrome's side panel, next to the page being inspected.
```

**Permission justification — `tabs`**
```
Used to follow the user's active tab (so the panel inspects the tab they are looking at), reload it on request, and display the inspected page's host name in the panel header.
```

**Are you using remote code?**
```
No, I am not using remote code.
```
_(The Google Fonts stylesheet is CSS, not executable code.)_

**Data usage** — tick these collected-data boxes: **none**.

Netlens displays "Website content" and "Web history"-like data (request URLs and bodies) to the user locally, but does not collect or transmit it. If the reviewer asks, use:
```
Network data is read and displayed locally in the side panel only. It is never stored, transmitted, or shared. Netlens has no backend.
```

**Certify** all three statements:
- ✅ I do not sell or transfer user data to third parties, outside of the approved use cases
- ✅ I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- ✅ I do not use or transfer user data to determine creditworthiness or for lending purposes

**Privacy policy URL**
```
https://github.com/Sathishram2000/Netlense---Network-call-extension/blob/main/PRIVACY.md
```

---

## Distribution tab

- **Visibility:** `Public` (or `Unlisted` to share by link only)
- **Regions:** All regions

---

## Releasing an update later

1. Bump `"version"` in `manifest.json` (e.g. `1.0.1`)
2. `sh store/build.sh`
3. Dashboard → Package → Upload new package → Submit for review
