import assert from 'node:assert/strict';
import { esc, fmtBytes, fmtMs, toCurl, highlightJson } from './util.js';
assert.equal(esc('<a href="x">\'&'), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;');
assert.equal(fmtBytes(512), '512 B');
assert.equal(fmtBytes(1536), '1.5 kB');
assert.equal(fmtBytes(5 * 1024 * 1024), '5.0 MB');
assert.equal(fmtMs(12.4), '12 ms');
assert.equal(fmtMs(1234), '1.23 s');
assert.equal(fmtMs(null), '—');
assert.equal(toCurl("https://a.io/x?q=it's", 'POST', { ':authority': 'a.io', 'content-type': 'application/json' }, '{"a":1}'),
  "curl 'https://a.io/x?q=it'\\''s' \\\n  -X POST \\\n  -H 'content-type: application/json' \\\n  --data-raw '{\"a\":1}'");
assert.equal(highlightJson('not json'), null);
assert.equal(highlightJson('42'), null);
const h = highlightJson('{"k":"<b>","n":1.5,"t":true,"z":null}');
assert.ok(h.includes('<span class="j-k">&quot;k&quot;</span>:'));
assert.ok(h.includes('&lt;b&gt;') && !h.includes('<b>'));
assert.ok(h.includes('<span class="j-d">1.5</span>') && h.includes('j-b') && h.includes('j-n'));
console.log('util tests passed');
