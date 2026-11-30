<div align="center">

<img src="icons/128.png" width="88" alt="Netlens logo">

# Netlens

**A beautiful network inspector that lives in your browser's side panel.**

See every API call a page makes — status, payload, response and timing — without opening DevTools.

![Manifest V3](https://img.shields.io/badge/Manifest-V3-b5f28a?style=flat-square&labelColor=121512)
![Chrome](https://img.shields.io/badge/Chrome-114%2B-b5f28a?style=flat-square&labelColor=121512&logo=googlechrome&logoColor=white)
![No build step](https://img.shields.io/badge/build-none-b5f28a?style=flat-square&labelColor=121512)
![Dependencies](https://img.shields.io/badge/dependencies-0-b5f28a?style=flat-square&labelColor=121512)
![License: MIT](https://img.shields.io/badge/license-MIT-b5f28a?style=flat-square&labelColor=121512)

<br>

<img src="docs/timeline.jpg" width="270" alt="Timeline of network calls">&nbsp;&nbsp;
<img src="docs/response.jpg" width="270" alt="Request and response detail">&nbsp;&nbsp;
<img src="docs/timing.jpg" width="270" alt="Timing breakdown">

</div>

---

## Why Netlens?

DevTools is powerful, but it's a lot when all you want is *"what did that API return?"*. Netlens sits in Chrome's side panel next to the page, filters out the noise, and shows the calls you actually care about.

- 🎯 **APIs first** — opens on a filter that shows only real API calls (Fetch / XHR / EventSource / WebSocket). Scripts, images, fonts, static `.json`/`.wasm` files and analytics beacons are hidden.
- 🧭 **Timeline view** — every call sits on a time rail with its start offset, duration, size and a colour-coded status node.
- 🫧 **Host bubbles** — one tap to focus on a single domain (`api`, `cdn`, `auth`…). A red dot flags hosts with errors.
- 🔁 **Request → Response card** — method, host, headers and body on one side; status, type and size on the other; total time in between.
- 📦 **Response viewer** — pretty, syntax-highlighted JSON, image previews, plain text and WebSocket messages.
- ⏱️ **Timing breakdown** — queueing, DNS, connect, SSL, request, TTFB and download, as bars.
- 📋 **Copy URL, Copy as cURL, Copy response** — reproduce any call in your terminal in one click.
- 🔎 Search by URL, method or status · type filters · pause · clear · preserve log across navigations.

## Install

> Netlens isn't on the Chrome Web Store yet, so you load it as an unpacked extension. It takes 30 seconds.

1. **Download** — `git clone https://github.com/Sathishram2000/Netlense---Network-call-extension.git` (or *Code → Download ZIP* and unzip).
2. Open **`chrome://extensions`** and switch on **Developer mode** (top right).
3. Click **Load unpacked** and select the cloned folder (the one containing `manifest.json`).
4. Pin Netlens from the 🧩 menu, then click its icon on any page to open the side panel.

Works in Chrome 114+ and other Chromium browsers with side-panel support (Brave, Edge, Arc).

## Usage

| Action | How |
| --- | --- |
| Open the panel | Click the Netlens toolbar icon |
| See everything, not just APIs | Tap **All** in the filter bar |
| Focus on one domain | Tap its bubble; tap again to clear |
| Inspect a call | Click it — the **Response** tab opens first |
| Search | Press <kbd>/</kbd> and type a URL fragment, method (`post`) or status (`404`) |
| Close the detail view | <kbd>Esc</kbd> or the back button |
| Capture from page load | Hit **↻ Reload** in the header |
| Keep calls across navigations | Turn on **Preserve** |

## How it works

Netlens attaches to the active tab with the [`chrome.debugger`](https://developer.chrome.com/docs/extensions/reference/api/debugger) API and listens to the same [Chrome DevTools Protocol](https://chromedevtools.github.io/devtools-protocol/tot/Network/) `Network` events that power the DevTools Network tab. That's what gives it full headers, request bodies, response bodies and timing — things the regular `webRequest` API can't see.

Because of this, Chrome shows a **"Netlens started debugging this browser"** banner while the panel is open. That's expected; closing the panel detaches the debugger and the banner disappears. If you dismiss the banner with *Cancel*, Netlens stops recording and offers a **Reconnect** button.

### Permissions

| Permission | Why |
| --- | --- |
| `debugger` | Read network events, request and response bodies for the tab you're inspecting |
| `sidePanel` | Show the UI in Chrome's side panel |
| `tabs` | Follow the active tab and show its address |

### Privacy

Everything stays in your browser. Netlens has no backend, no analytics and no tracking; captured requests live only in the panel's memory and are gone when you close it or hit Clear. The only outside request the panel makes is loading the Manrope font from Google Fonts.

## Limitations

- Browser pages (`chrome://…`, the Chrome Web Store) can't be inspected — Chrome blocks debuggers there.
- The panel keeps the latest 3,000 requests; older ones are dropped.
- The **APIs** filter is a heuristic. An API whose URL ends in a file extension (e.g. `/data.json`) is treated as a static file — it still appears under **All** and **Fetch/XHR**.

## Project structure

```
manifest.json      Extension manifest (MV3)
background.js      Opens the side panel; detaches the debugger when the panel closes
sidepanel.html     Panel markup
sidepanel.css      All styling (design tokens at the top)
sidepanel.js       Debugger wiring, request store, rendering
util.js            Pure helpers: formatting, cURL builder, JSON highlighter
util.test.mjs      Tests for util.js
icons/             Toolbar icons
docs/              README screenshots
```

No framework, no bundler, no dependencies — edit a file, hit reload on `chrome://extensions`, done.

## Contributing

Contributions are welcome — bug reports, ideas and pull requests.

1. Fork the repo and create a branch: `git checkout -b my-feature`
2. Load your copy as an unpacked extension and make your change
3. Run the tests: `node util.test.mjs` (Node 18+)
4. Open a pull request describing what changed and why — screenshots help for UI changes

Ideas that would be great to have:

- Export captured requests as HAR
- Light theme
- Virtualised list for pages with thousands of requests
- Replay / edit-and-resend a request
- Chrome Web Store listing

When reporting a bug, please include your browser and version, the page (if public) and what you expected to see.

## License

[MIT](LICENSE) © Sathish Ramasamy
