# Netlense — Network call extension

A Chrome side-panel extension that shows every network request on the current page, like the DevTools Network tab, in a clean dark UI.

## Features

- **APIs filter (default)** — only real API calls (Fetch/XHR, EventSource, WebSocket); hides page assets, static files and analytics trackers
- **Timeline** — every call on a time rail with start offset, duration, size and status
- **Host bubbles** — filter by domain with one tap
- **Request → Response detail** — response body (pretty JSON, image preview), headers, payload, and a timing breakdown (DNS, connect, SSL, TTFB, download)
- **Copy** URL, cURL or response
- Search, type filters, pause, clear, preserve log across navigations

## Install

1. Open `chrome://extensions` and turn on **Developer mode**
2. Click **Load unpacked** and select this folder
3. Click the Netlens icon in the toolbar to open the side panel

Works in Chrome and other Chromium browsers (Brave, Edge, Arc).

> Netlens uses the `chrome.debugger` API to read network data, so Chrome shows a "started debugging this browser" banner while the panel is open. Browser pages (`chrome://`, Web Store) can't be inspected.

## Tests

```bash
node util.test.mjs
```
