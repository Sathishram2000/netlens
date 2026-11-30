export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function fmtBytes(n) {
  if (n == null || n < 0) return '—';
  if (n < 1024) return `${n} B`;
  const units = ['kB', 'MB', 'GB'];
  let i = -1;
  do { n /= 1024; i++; } while (n >= 1024 && i < units.length - 1);
  return `${n < 10 ? n.toFixed(1) : Math.round(n)} ${units[i]}`;
}

export function fmtMs(ms) {
  if (ms == null || !isFinite(ms) || ms < 0) return '—';
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(ms < 10000 ? 2 : 1)} s`;
}

export function toCurl(url, method, headers, body) {
  const q = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;
  const parts = [`curl ${q(url)}`];
  if (method && method !== 'GET') parts.push(`-X ${method}`);
  for (const [k, v] of Object.entries(headers || {})) if (!k.startsWith(':')) parts.push(`-H ${q(`${k}: ${v}`)}`);
  if (body != null && body !== '') parts.push(`--data-raw ${q(body)}`);
  return parts.join(' \\\n  ');
}

// Pretty-print + syntax-highlight JSON. Returns null when text isn't JSON.
export function highlightJson(text) {
  let v;
  try { v = JSON.parse(text); } catch { return null; }
  if (v === null || typeof v !== 'object') return null;
  return JSON.stringify(v, null, 2).replace(
    /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g,
    (m, str, colon, kw) => {
      if (str) return colon ? `<span class="j-k">${esc(str)}</span>:` : `<span class="j-s">${esc(str)}</span>`;
      if (kw) return `<span class="j-${kw === 'null' ? 'n' : 'b'}">${m}</span>`;
      return `<span class="j-d">${m}</span>`;
    }
  );
}
