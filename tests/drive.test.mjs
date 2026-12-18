import { test } from 'node:test';
import assert from 'node:assert/strict';
// mock browser globals
const store = {}; globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } };
store['consumApa.drive'] = JSON.stringify({ token: 't', exp: Date.now() + 3600e3, connected: true });
const files = {}; let n = 0; const calls = [];
globalThis.fetch = async (url, opts = {}) => {
  const u = new URL(url); const m = opts.method || 'GET'; calls.push(m + ' ' + u.pathname);
  const json = (o) => ({ ok: true, status: 200, json: async () => o, text: async () => JSON.stringify(o) });
  if (u.pathname === '/drive/v3/files' && m === 'GET') {
    const q = u.searchParams.get('q'); const name = q.match(/name='(.*?)'/)[1];
    const f = Object.entries(files).find(([, v]) => v.name === name); return json({ files: f ? [{ id: f[0] }] : [] });
  }
  if (u.pathname === '/drive/v3/files' && m === 'POST') { const id = 'f' + ++n; files[id] = JSON.parse(opts.body); return json({ id }); }
  const id = u.pathname.split('/').pop();
  if (u.pathname.startsWith('/drive/v3/files/') && u.searchParams.get('alt') === 'media') return { ok: true, status: 200, text: async () => files[id].content };
  if (u.pathname.startsWith('/drive/v3/files/')) return files[id] ? json({ id, trashed: false }) : { ok: false, status: 404, text: async () => 'nf' };
  if (u.pathname.startsWith('/upload/')) {
    const parts = opts.body.split(/--b\w+/); const meta = JSON.parse(parts[1].split('\r\n\r\n')[1]); const content = parts[2].split('\r\n\r\n').slice(1).join('\r\n\r\n').replace(/\r\n$/, '');
    if (m === 'POST') { const nid = 'f' + ++n; files[nid] = { ...meta, content }; return json({ id: nid }); }
    files[id] = { ...files[id], ...meta, content }; return json({ id });
  }
  throw new Error('unexpected ' + m + url);
};
const drive = await import('../drive.js');

test('sync creeaza folder si fisiere, apoi uneste cu remote', async () => {
  const d1 = { version: 1, months: { '2026-03': { updatedAt: 1, readings: { bucatarie: { old: 947, new: 950 }, baie: { old: 1015, new: 1019 } } } } };
  await drive.syncToDrive(d1);
  const names = Object.values(files).map(f => f.name).sort();
  assert.deepEqual(names, ['Consum Apă – ap. 17', 'consum-apa.csv', 'consum-apa.json']);
  const csv = Object.values(files).find(f => f.name === 'consum-apa.csv').content;
  assert.ok(csv.includes('2026-03;TOTAL;;;7'));
  // a doua sincronizare din alt "telefon" cu alta luna: nu dubleaza fisierele, uneste datele
  const d2 = { version: 1, months: { '2026-04': { updatedAt: 2, readings: { bucatarie: { old: 950, new: 953 }, baie: {} } } } };
  const merged = await drive.syncToDrive(d2);
  assert.deepEqual(Object.keys(merged.months).sort(), ['2026-03', '2026-04']);
  assert.equal(Object.keys(files).length, 3);
});
