# Netlens Privacy Policy

_Last updated: 30 November 2026_

Netlens is a browser extension that shows the network requests of the tab you are inspecting, in Chrome's side panel. This policy explains what data it touches and what it does with it.

## Summary

**Netlens does not collect, store, transmit, sell or share any personal or browsing data.** It has no servers, no accounts, no analytics and no tracking.

## What Netlens reads

When you open the Netlens side panel, it attaches to the active tab using Chrome's `debugger` API and reads that tab's network activity: request URLs, methods, headers, request bodies, response headers, response bodies and timing information.

This data:

- is shown only to you, inside the side panel;
- is kept only in the panel's memory while it is open;
- is deleted when you click **Clear**, navigate away (unless **Preserve** is on), or close the panel;
- is never written to disk, synced, or sent anywhere.

Netlens reads data only from the tab you are inspecting, only while the panel is open. Closing the panel detaches the debugger.

## Clipboard

When you click **Copy URL**, **Copy as cURL** or **Copy response**, Netlens writes that text to your clipboard. It never reads from your clipboard.

## Third parties

Netlens sends no data to any third party. The only network request the extension itself makes is loading the Manrope typeface stylesheet from Google Fonts (`fonts.googleapis.com`) to style the panel; this request contains no information about the pages you inspect. See [Google's privacy policy](https://policies.google.com/privacy).

## Permissions

| Permission | Purpose |
| --- | --- |
| `debugger` | Read network events, request and response bodies of the inspected tab |
| `sidePanel` | Display the Netlens interface in Chrome's side panel |
| `tabs` | Follow the active tab and display its address |

## Changes

If this policy changes, the updated version will be published in this repository with a new date.

## Contact

Questions or concerns: open an issue at <https://github.com/Sathishram2000/Netlense---Network-call-extension/issues>.
