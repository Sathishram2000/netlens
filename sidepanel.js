import { esc, fmtBytes, fmtMs, toCurl, highlightJson } from './util.js';

const $ = (s) => document.querySelector(s);
const TYPES = [['api', 'APIs'], ['all', 'All'], ['xhr', 'Fetch/XHR'], ['doc', 'Doc'], ['js', 'JS'], ['css', 'CSS'], ['img', 'Img'], ['media', 'Media'], ['font', 'Font'], ['ws', 'WS'], ['other', 'Other']];
const TYPE_KEY = { XHR: 'xhr', Fetch: 'xhr', EventSource: 'xhr', Document: 'doc', Script: 'js', Stylesheet: 'css', Image: 'img', Media: 'media', Font: 'font', WebSocket: 'ws' };
const typeKey = (t) => TYPE_KEY[t] || 'other';
// Analytics/ad beacons are fetches too, but nobody means them by "API calls".
const TRACKERS = /(^|\.)(google-analytics\.com|googletagmanager\.com|doubleclick\.net|googlesyndication\.com|facebook\.(com|net)|hotjar\.(com|io)|clarity\.ms|segment\.(io|com)|mixpanel\.com|sentry\.io|newrelic\.com|nr-data\.net)$/;
const SERVER_EXT = new Set(['php', 'asp', 'aspx', 'jsp', 'cgi', 'do', 'action', 'pl', 'py', 'rb']);
const API_TYPES = new Set(['XHR', 'Fetch', 'EventSource', 'WebSocket']);
function isApi(e) {
  if (!API_TYPES.has(e.type)) return false;
  try {
    const u = new URL(e.url);
    if (TRACKERS.test(u.hostname)) return false;
    // Static files fetched by the app (fonts, wasm, manifests): path ends in a file extension.
    // shortcut: a real API path ending in .json is hidden here too; it still shows under All/Fetch.
    const ext = u.pathname.match(/\.([a-z0-9]{1,5})$/i)?.[1]?.toLowerCase();
    if (ext && !SERVER_EXT.has(ext)) return false;
  } catch {}
  return !/^(image|font|text\/(css|html|javascript)|application\/javascript)/.test(e.mime || '');
}
const MAX = 3000; // oldest requests are dropped beyond this

const state = { host: null, windowId: null, tabId: null, attached: false, paused: false, preserve: false, filter: 'api', q: '', sel: null, tab: 'response', mainFrame: null, lastTs: 0 };
const reqs = new Map();  // requestId -> entry
const extra = new Map(); // requestId -> { req, res } raw headers from *ExtraInfo events
let list = [];

// ── Debugger plumbing ─────────────────────────────────────────
let port;
function connectPort() {
  port = chrome.runtime.connect({ name: 'panel' });
  port.onDisconnect.addListener(() => setTimeout(() => { connectPort(); if (state.attached) port.postMessage({ tabId: state.tabId }); }, 100));
}
connectPort();

const send = (method, params = {}) => chrome.debugger.sendCommand({ tabId: state.tabId }, method, params);

async function attach(tabId, force = false) {
  if (!force && state.attached && state.tabId === tabId) return;
  await detach();
  state.tabId = tabId;
  if (!state.preserve) clearAll();
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  setStatus('', 'Connecting…');
  try {
    await chrome.debugger.attach({ tabId }, '1.3');
  } catch (e) {
    if (!/already attached/i.test(e.message)) {
      const restricted = /^(chrome|edge|about|chrome-extension|devtools):/.test(tab?.url || '') || /webstore|chromewebstore/.test(tab?.url || '');
      return setStatus('error', restricted ? 'Browser pages can’t be inspected' : e.message);
    }
  }
  state.attached = true;
  port.postMessage({ tabId });
  try {
    await send('Network.enable', { maxPostDataSize: 1 << 20 });
    const { frameTree } = await send('Page.getFrameTree');
    state.mainFrame = frameTree.frame.id;
  } catch {}
  setStatus(state.paused ? 'paused' : 'live', host(tab?.url));
}

async function detach() {
  if (!state.attached) return;
  state.attached = false;
  await chrome.debugger.detach({ tabId: state.tabId }).catch(() => {});
}

chrome.debugger.onDetach.addListener((src, reason) => {
  if (src.tabId !== state.tabId) return;
  state.attached = false;
  setStatus('off', reason === 'canceled_by_user' ? 'Inspection cancelled' : 'Disconnected');
});

chrome.debugger.onEvent.addListener((src, method, p) => {
  if (src.tabId !== state.tabId || state.paused) return;
  const h = handlers[method];
  if (!h) return;
  if (p.timestamp) state.lastTs = Math.max(state.lastTs, p.timestamp);
  h(p);
  schedule();
});

const xinfo = (id) => extra.get(id) || (extra.set(id, {}), extra.get(id));

function add(e) {
  reqs.set(e.id, e);
  list.push(e);
  if (list.length > MAX) { const old = list.shift(); reqs.delete(old.id); extra.delete(old.id); }
}

function applyResponse(e, r) {
  Object.assign(e, {
    status: r.status, statusText: r.statusText, resHeaders: r.headers, mime: r.mimeType, protocol: r.protocol,
    remote: r.remoteIPAddress ? `${r.remoteIPAddress}:${r.remotePort}` : '', timing: r.timing,
    cache: r.fromDiskCache ? 'disk cache' : r.fromServiceWorker ? 'service worker' : r.fromPrefetchCache ? 'prefetch cache' : '',
  });
}

const handlers = {
  'Network.requestWillBeSent'(p) {
    const isNav = p.type === 'Document' && p.frameId === state.mainFrame && p.requestId === p.loaderId && !p.redirectResponse;
    if (isNav && !state.preserve) clearAll();
    const prev = reqs.get(p.requestId);
    if (prev && p.redirectResponse) {
      // Same requestId is reused across redirects: freeze the previous hop under a new key.
      applyResponse(prev, p.redirectResponse);
      Object.assign(prev, { end: p.timestamp, done: true, x: { ...prev.x } });
      reqs.delete(p.requestId);
      prev.id = `${p.requestId}:${p.timestamp}`;
      reqs.set(prev.id, prev);
      extra.set(p.requestId, {}); // shortcut: extra-info for redirect hops may land on the wrong hop; fine for display
    }
    add({
      id: p.requestId, url: p.request.url, method: p.request.method, reqHeaders: p.request.headers,
      postData: p.request.postData, hasPostData: p.request.hasPostData, type: p.type || 'Other',
      initiator: p.initiator, start: p.timestamp, wall: p.wallTime, x: xinfo(p.requestId),
    });
    if (isNav) setStatus(state.paused ? 'paused' : 'live', host(p.request.url));
  },
  'Network.requestWillBeSentExtraInfo'(p) { xinfo(p.requestId).req = p.headers; },
  'Network.responseReceivedExtraInfo'(p) { xinfo(p.requestId).res = p.headers; },
  'Network.responseReceived'(p) {
    const e = reqs.get(p.requestId);
    if (!e) return;
    applyResponse(e, p.response);
    e.type = p.type || e.type;
  },
  'Network.dataReceived'(p) {
    const e = reqs.get(p.requestId);
    if (e) e.size = (e.size || 0) + (p.encodedDataLength || 0);
  },
  'Network.loadingFinished'(p) {
    const e = reqs.get(p.requestId);
    if (e) Object.assign(e, { end: p.timestamp, size: p.encodedDataLength, done: true });
  },
  'Network.loadingFailed'(p) {
    const e = reqs.get(p.requestId);
    if (e) Object.assign(e, { end: p.timestamp, done: true, error: p.canceled ? 'canceled' : p.blockedReason ? `blocked: ${p.blockedReason}` : p.errorText });
  },
  // WebSockets don't go through requestWillBeSent
  'Network.webSocketCreated'(p) {
    add({ id: p.requestId, url: p.url, method: 'WS', type: 'WebSocket', initiator: p.initiator, start: state.lastTs, frames: [], x: xinfo(p.requestId) });
  },
  'Network.webSocketWillSendHandshakeRequest'(p) {
    const e = reqs.get(p.requestId);
    if (e) Object.assign(e, { reqHeaders: p.request.headers, wall: p.wallTime, start: p.timestamp });
  },
  'Network.webSocketHandshakeResponseReceived'(p) {
    const e = reqs.get(p.requestId);
    if (e) Object.assign(e, { status: p.response.status, statusText: p.response.statusText, resHeaders: p.response.headers });
  },
  'Network.webSocketFrameSent'(p) { wsFrame(p, true); },
  'Network.webSocketFrameReceived'(p) { wsFrame(p, false); },
  'Network.webSocketClosed'(p) {
    const e = reqs.get(p.requestId);
    if (e) Object.assign(e, { end: p.timestamp, done: true });
  },
  'Network.webSocketFrameError'(p) {
    const e = reqs.get(p.requestId);
    if (e) e.error = p.errorMessage;
  },
};

function wsFrame(p, out) {
  const e = reqs.get(p.requestId);
  if (!e) return;
  e.frames.push({ out, t: p.timestamp, data: p.response.payloadData, op: p.response.opcode });
  e.size = (e.size || 0) + (p.response.payloadData?.length || 0);
  if (e.frames.length > 1000) e.frames.shift();
}

// ── List rendering ────────────────────────────────────────────
let raf = 0;
const schedule = () => { raf ||= requestAnimationFrame(() => { raf = 0; render(); }); };

function host(url) { try { return new URL(url).host; } catch { return url || ''; } }
function nameOf(url) {
  try {
    const u = new URL(url);
    if (u.protocol === 'data:') return url.slice(0, 40);
    const last = u.pathname.split('/').filter(Boolean).pop();
    return (last ? decodeURIComponent(last) : u.host) + u.search;
  } catch { return url; }
}
const statusClass = (e) => e.error ? 'sx' : !e.status ? 'sp' : `s${String(e.status)[0]}`;
const duration = (e) => e.end ? (e.end - e.start) * 1000 : null;

function visible() {
  const q = state.q.trim().toLowerCase();
  return list.filter((e) =>
    (state.filter === 'all' || (state.filter === 'api' ? isApi(e) : typeKey(e.type) === state.filter)) &&
    (!state.host || host(e.url) === state.host) &&
    (!q || e.url.toLowerCase().includes(q) || e.method.toLowerCase() === q || String(e.status || '').startsWith(q)));
}

function render() {
  const rows = visible();
  const listEl = $('#list');
  const stick = listEl.scrollHeight - listEl.scrollTop - listEl.clientHeight < 40;

  const t0 = Math.min(...rows.map((r) => r.start));
  const t1 = Math.max(state.lastTs, ...rows.map((r) => r.end || 0));
  const span = Math.max(t1 - t0, 0.001);

  // shortcut: full re-render per animation frame; fine up to MAX rows, virtualize if it ever lags
  listEl.innerHTML = rows.map((e) => {
    const left = ((e.start - t0) / span) * 100;
    const width = (((e.end || t1) - e.start) / span) * 100;
    const cls = ['row', e.id === state.sel && 'sel', e.error && 'failed', !e.done && 'pending'].filter(Boolean).join(' ');
    const status = e.error ? (e.error === 'canceled' ? 'Canceled' : 'Failed') : e.status ?? '<span class="spinner"></span>';
    return `<div class="${cls}" data-id="${esc(e.id)}">
      <div class="rail"><span class="t">+${fmtMs((e.start - t0) * 1000)}</span><span class="node n-${statusClass(e)}"></span></div>
      <div class="card">
        <div class="l1"><span class="m m-${esc(e.method)}">${esc(e.method)}</span><span class="name">${esc(nameOf(e.url))}</span><span class="amt">${fmtMs(duration(e))}</span></div>
        <div class="l2"><span class="host">${esc(host(e.url))} • ${esc(e.type)} • ${e.cache ? esc(e.cache) : fmtBytes(e.size)}</span><span class="st ${statusClass(e)}">${status}</span></div>
        <div class="wf"><i style="left:${left.toFixed(2)}%;width:${Math.max(width, 0.5).toFixed(2)}%"></i></div>
      </div>
    </div>`;
  }).join('');
  if (!rows.length && list.length) listEl.innerHTML = `<div class="note">No ${state.filter === 'api' ? 'API calls' : 'matching requests'} yet.<br>Tap <b>All</b> to see everything.</div>`;
  if (stick) listEl.scrollTop = listEl.scrollHeight;

  document.body.classList.toggle('is-empty', list.length === 0);
  renderChips();
  renderHosts();

  const bytes = rows.reduce((s, e) => s + (e.size || 0), 0);
  const failed = rows.filter((e) => e.error || e.status >= 400).length;
  const [num, unit] = fmtBytes(bytes).split(' ');
  const [int, frac] = num.split('.');
  $('#stats').innerHTML = `${sparkline(rows, t0, span)}
    <div class="lbl">Total transferred</div>
    <div class="hero">${int}${frac ? `<span class="frac">.${frac}</span>` : ''}<span class="unit">${unit || ''}</span></div>
    <div class="row2"><span class="up">▲ ${rows.length} requests</span>${failed ? `<span class="down">▼ ${failed} failed</span>` : ''}<span class="muted">${rows.length ? fmtMs(span * 1000) : '—'} finish</span></div>`;
  $('#listCount').textContent = rows.length !== list.length ? `${rows.length} of ${list.length}` : `${rows.length} total`;

  if (state.sel && document.body.classList.contains('open')) renderDetailHead();
}

// Requests-over-time area chart for the summary card.
function sparkline(rows, t0, span) {
  if (rows.length < 2) return '';
  const N = 30, bins = new Array(N).fill(0);
  for (const e of rows) bins[Math.min(N - 1, Math.floor(((e.end || e.start) - t0) / span * N))]++;
  for (let i = 1; i < N; i++) bins[i] += bins[i - 1]; // cumulative: requests completed over time
  const max = Math.max(...bins), W = 200, H = 70;
  const pts = bins.map((b, i) => `${(i / (N - 1)) * W},${H - 6 - (b / max) * (H - 16)}`);
  const [lx, ly] = pts[N - 1].split(',');
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><defs><linearGradient id="sg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fdc5e" stop-opacity=".45"/><stop offset="1" stop-color="#8fdc5e" stop-opacity="0"/></linearGradient></defs>
    <path d="M0,${H} L${pts.join(' L')} L${W},${H} Z" fill="url(#sg)"/><polyline points="${pts.join(' ')}" fill="none" stroke="#8fdc5e" stroke-width="1.6" vector-effect="non-scaling-stroke"/><circle cx="${lx}" cy="${ly}" r="4" fill="#c6f7a3" stroke="#090b09" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
}

const hue = (str) => [...str].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
function renderHosts() {
  const by = new Map();
  for (const e of list) {
    const h = host(e.url);
    const g = by.get(h) || { n: 0, bad: 0 };
    g.n++; if (e.error || e.status >= 400) g.bad++;
    by.set(h, g);
  }
  if (state.host && !by.has(state.host)) state.host = null;
  $('#hosts').innerHTML = [...by].sort((a, b) => b[1].n - a[1].n).map(([h, g]) => {
    const parts = h.split('.');
    const label = parts.length > 2 && parts[0] !== 'www' ? parts[0] : parts.at(-2) || h;
    return `<button class="hb ${state.host === h ? 'on' : ''} ${state.host && state.host !== h ? 'off' : ''}" data-h="${esc(h)}" title="${esc(h)}">
      <span class="av" style="--h:${hue(h)}">${esc(label[0]?.toUpperCase() || '?')}${g.bad ? '<i></i>' : ''}</span>
      <span class="hn">${esc(label)}</span><span class="hc">${g.n}</span></button>`;
  }).join('');
}

function renderChips() {
  const counts = { all: list.length };
  for (const e of list) counts[typeKey(e.type)] = (counts[typeKey(e.type)] || 0) + 1;
  counts.api = list.filter(isApi).length;
  $('#chips').innerHTML = TYPES.map(([k, label]) =>
    `<button class="chip ${state.filter === k ? 'on' : ''}" data-f="${k}">${label}${counts[k] ? `<span class="n">${counts[k]}</span>` : ''}</button>`).join('');
}

function clearAll() {
  reqs.clear(); extra.clear(); list = []; state.lastTs = 0;
  closeDetail();
  schedule();
}

// ── Detail drawer ─────────────────────────────────────────────
const current = () => reqs.get(state.sel);

function openDetail(id) {
  state.sel = id;
  state.tab = 'response';
  document.body.classList.add('open');
  $('#detail').setAttribute('aria-hidden', 'false');
  renderDetailHead();
  renderTab();
  schedule();
}
function closeDetail() {
  state.sel = null;
  document.body.classList.remove('open');
  $('#detail').setAttribute('aria-hidden', 'true');
}

function renderDetailHead() {
  const e = current();
  if (!e) return closeDetail();
  $('#dName').textContent = nameOf(e.url);
  $('#dUrl').textContent = e.url;
  $('#dUrl').title = e.url;
  const reqH = Object.keys(e.x?.req || e.reqHeaders || {}).length;
  const resH = Object.keys(e.x?.res || e.resHeaders || {}).length;
  const sent = e.postData ? `${fmtBytes(e.postData.length)} body` : e.hasPostData ? 'has body' : 'no body';
  const code = e.error ? `<span class="down">${e.error === 'canceled' ? 'Canceled' : 'Failed'}</span>` : e.status ? `${e.status}<span class="frac"> ${esc(e.statusText || '')}</span>` : '<span class="spinner"></span>';
  $('#dMeta').innerHTML = `
    <div class="fc"><div class="fl"><span>Request</span><span class="m m-${esc(e.method)}">${esc(e.method)}</span></div>
      <div class="fbig">${esc(host(e.url))}</div>
      <div class="fsub">${esc(e.type)} · ${reqH} headers · ${sent}</div></div>
    <div class="farrow"><span class="fa">↓</span><span class="ft">${fmtMs(duration(e))}</span></div>
    <div class="fc"><div class="fl"><span>Response</span><span class="muted">${esc(e.protocol || '')}</span></div>
      <div class="fbig">${code}</div>
      <div class="fsub">${esc(e.mime || '—')} · ${e.cache ? esc(e.cache) : fmtBytes(e.size)} · ${resH} headers</div></div>`;
  for (const b of $('#tabs').children) {
    b.classList.toggle('on', b.dataset.tab === state.tab);
    if (b.dataset.tab === 'response') b.textContent = e.frames ? 'Messages' : 'Response';
  }
  $('#copyRes').hidden = !!e.frames;
}

const kvs = (obj, sort = true) => {
  const entries = Object.entries(obj || {});
  if (sort) entries.sort(([a], [b]) => a.localeCompare(b));
  return entries.length
    ? `<div class="kvs">${entries.map(([k, v]) => `<div class="kv"><span class="k">${esc(k)}</span><span class="v">${esc(v)}</span></div>`).join('')}</div>`
    : '<div class="kvs"><div class="note" style="padding:10px">None</div></div>';
};
const sec = (title, body, count) => `<details class="sec glass" open><summary>${title}${count != null ? `<span class="count">${count}</span>` : ''}</summary>${body}</details>`;

async function renderTab() {
  const e = current();
  if (!e) return;
  const body = $('#dBody');
  const { id } = e, { tab } = state;
  const html = await ({ headers: tabHeaders, payload: tabPayload, response: tabResponse, timing: tabTiming })[tab](e);
  if (state.sel === id && state.tab === tab) body.innerHTML = html; // ignore stale async results
}

function tabHeaders(e) {
  const init = e.initiator ? [e.initiator.type, e.initiator.url || e.initiator.stack?.callFrames?.[0]?.url].filter(Boolean).join(' · ') : '';
  const general = {
    'Request URL': e.url,
    'Request Method': e.method,
    'Status Code': e.error || (e.status ? `${e.status} ${e.statusText || ''}` : 'pending'),
    'Remote Address': e.remote,
    'Protocol': e.protocol,
    'Resource Type': e.type,
    'MIME Type': e.mime,
    'Served From': e.cache,
    'Initiator': init,
    'Started': e.wall ? new Date(e.wall * 1000).toLocaleTimeString([], { hour12: false }) + '.' + String(Math.floor((e.wall % 1) * 1000)).padStart(3, '0') : '',
  };
  for (const k in general) if (!general[k]) delete general[k];
  const res = e.x?.res || e.resHeaders;
  const req = e.x?.req || e.reqHeaders;
  return sec('General', kvs(general, false)) +
    sec('Response Headers', kvs(res), Object.keys(res || {}).length) +
    sec('Request Headers', kvs(req), Object.keys(req || {}).length);
}

async function postBody(e) {
  if (e.postData != null || !e.hasPostData) return e.postData;
  try { e.postData = (await send('Network.getRequestPostData', { requestId: e.id })).postData; } catch {}
  return e.postData;
}

async function tabPayload(e) {
  let out = '';
  try {
    const params = [...new URL(e.url).searchParams];
    if (params.length) out += sec('Query String Parameters', kvs(Object.fromEntries(params)), params.length);
  } catch {}
  const body = await postBody(e);
  if (body != null && body !== '') {
    const json = highlightJson(body);
    const ct = Object.entries(e.reqHeaders || {}).find(([k]) => k.toLowerCase() === 'content-type')?.[1] || '';
    if (json) out += sec('Request Payload', `<pre class="code">${json}</pre>`);
    else if (ct.includes('x-www-form-urlencoded')) out += sec('Form Data', kvs(Object.fromEntries(new URLSearchParams(body))));
    else out += sec('Request Payload', `<pre class="code">${esc(body)}</pre>`);
  }
  return out || '<div class="note">No payload for this request</div>';
}

async function responseBody(e) {
  if (e.body) return e.body;
  try { e.body = await send('Network.getResponseBody', { requestId: e.id }); }
  catch (err) { return { error: err.message }; }
  return e.body;
}

async function tabResponse(e) {
  if (e.frames) {
    if (!e.frames.length) return '<div class="note">No messages yet</div>';
    const t0 = e.frames[0].t;
    return sec('Messages', e.frames.map((f) => `<div class="frame"><span class="arr ${f.out ? 'up' : 'down'}">${f.out ? '↑' : '↓'}</span><span class="data">${esc(f.op === 2 ? '[binary]' : f.data.slice(0, 5000))}</span><span class="t">+${fmtMs((f.t - t0) * 1000)}</span></div>`).join(''), e.frames.length);
  }
  if (e.error) return `<div class="note">Request failed: ${esc(e.error)}</div>`;
  if (!e.done) return '<div class="note"><span class="spinner"></span>&nbsp; Waiting for response…</div>';
  if (e.status >= 300 && e.status < 400) return '<div class="note">Redirect — no response body</div>';
  const b = await responseBody(e);
  if (b.error) return `<div class="note">Response body unavailable<br><small>${esc(b.error)}</small></div>`;
  if (!b.body) return '<div class="note">Empty response body</div>';
  if (b.base64Encoded && /^image\//.test(e.mime || '')) {
    return sec('Preview', `<img class="preview-img" alt="" src="data:${esc(e.mime)};base64,${b.body}">`);
  }
  if (b.base64Encoded) return `<div class="note">Binary response (${esc(e.mime || 'unknown type')}, ${fmtBytes(Math.floor(b.body.length * 3 / 4))})</div>`;
  const json = highlightJson(b.body);
  const LIMIT = 300_000;
  const text = b.body.length > LIMIT ? b.body.slice(0, LIMIT) + '\n\n… truncated (use Copy response for the full body)' : b.body;
  return sec(json ? 'JSON' : esc(e.mime || 'Text'), `<pre class="code">${json && b.body.length <= LIMIT ? json : esc(text)}</pre>`, fmtBytes(b.body.length));
}

function tabTiming(e) {
  const total = duration(e);
  const t = e.timing;
  if (!t || !e.end) {
    return sec('Timing', `<div class="tl"><div class="tl-total"><span>Total</span><span>${fmtMs(total)}</span></div></div>`);
  }
  const rel = (ms) => (t.requestTime - e.start) * 1000 + ms; // ms offset from request start
  const phases = [['Queueing', 0, rel(0), '#cbd0dc']];
  const seg = (label, a, b, color) => { if (a >= 0 && b >= a) phases.push([label, rel(a), rel(b), color]); };
  seg('DNS Lookup', t.dnsStart, t.dnsEnd, '#7dd3fc');
  if (t.connectStart >= 0) seg('Connecting', t.connectStart, t.sslStart >= 0 ? t.sslStart : t.connectEnd, '#fcd34d');
  seg('SSL', t.sslStart, t.sslEnd, '#d8b4fe');
  seg('Request Sent', t.sendStart, t.sendEnd, '#93c5fd');
  seg('Waiting (TTFB)', t.sendEnd, t.receiveHeadersEnd, '#86efac');
  phases.push(['Download', rel(t.receiveHeadersEnd), total, '#a78bfa']);
  const max = Math.max(total, 1);
  const rows = phases.map(([label, a, b, color]) => `<div class="tl-row"><span class="lbl">${label}</span>
    <span class="tl-bar"><i style="left:${(a / max) * 100}%;width:${Math.max(((b - a) / max) * 100, 0.5)}%;background:${color}"></i></span>
    <span class="ms">${fmtMs(b - a)}</span></div>`).join('');
  return sec('Request Timing', `<div class="tl">${rows}<div class="tl-total"><span>Total</span><span>${fmtMs(total)}</span></div></div>`);
}

// ── UI wiring ─────────────────────────────────────────────────
function setStatus(kind, text) {
  const el = $('#status');
  el.className = `status ${kind}`;
  $('#statusText').textContent = kind === 'paused' ? `Paused · ${text}` : text;
  $('#reconnect').hidden = kind !== 'off';
}

let toastTimer;
async function copy(text, msg = 'Copied to clipboard') {
  await navigator.clipboard.writeText(text);
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 1400);
}

$('#list').addEventListener('click', (ev) => {
  const row = ev.target.closest('.row');
  if (row) openDetail(row.dataset.id);
});
$('#hosts').addEventListener('click', (ev) => {
  const b = ev.target.closest('.hb');
  if (b) { state.host = state.host === b.dataset.h ? null : b.dataset.h; schedule(); }
});
$('#chips').addEventListener('click', (ev) => {
  const c = ev.target.closest('.chip');
  if (c) { state.filter = c.dataset.f; schedule(); }
});
$('#q').addEventListener('input', (ev) => { state.q = ev.target.value; schedule(); });
$('#preserve').addEventListener('change', (ev) => { state.preserve = ev.target.checked; });
$('#clear').addEventListener('click', clearAll);
$('#pause').addEventListener('click', () => {
  state.paused = !state.paused;
  document.body.classList.toggle('paused', state.paused);
  $('#pause').title = state.paused ? 'Resume recording' : 'Pause recording';
  if (state.attached) chrome.tabs.get(state.tabId).then((t) => setStatus(state.paused ? 'paused' : 'live', host(t.url)));
});
const reload = () => state.tabId && chrome.tabs.reload(state.tabId);
$('#reload').addEventListener('click', reload);
$('#emptyReload').addEventListener('click', reload);
$('#reconnect').addEventListener('click', () => attach(state.tabId, true));
$('#back').addEventListener('click', () => { closeDetail(); schedule(); });
$('#tabs').addEventListener('click', (ev) => {
  const b = ev.target.closest('button');
  if (!b) return;
  state.tab = b.dataset.tab;
  renderDetailHead();
  renderTab();
});
$('#copyUrl').addEventListener('click', () => copy(current().url, 'URL copied'));
$('#copyCurl').addEventListener('click', async () => {
  const e = current();
  copy(toCurl(e.url, e.method, e.x?.req || e.reqHeaders, await postBody(e)), 'cURL copied');
});
$('#copyRes').addEventListener('click', async () => {
  const b = await responseBody(current());
  if (b?.body) copy(b.body, 'Response copied');
});
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && document.body.classList.contains('open')) { closeDetail(); schedule(); }
  if (ev.key === '/' && document.activeElement !== $('#q')) { ev.preventDefault(); $('#q').focus(); }
});

// Follow the active tab of this window.
chrome.tabs.onActivated.addListener(({ tabId, windowId }) => { if (windowId === state.windowId) attach(tabId); });
chrome.tabs.onRemoved.addListener((tabId) => { if (tabId === state.tabId) { state.attached = false; setStatus('off', 'Tab closed'); } });
addEventListener('pagehide', () => { detach(); });

(async () => {
  const win = await chrome.windows.getCurrent();
  state.windowId = win.id;
  const [tab] = await chrome.tabs.query({ active: true, windowId: win.id });
  render();
  if (tab) attach(tab.id);
})();
