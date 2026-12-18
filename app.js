import { METERS, emptyData, parseNum, prevReading, volume, monthVolumes, warnings, merge, toCSV, monthLabel } from './logic.js';
import * as drive from './drive.js';

// ▼▼▼ Pune aici Client ID-ul din Google Cloud Console (vezi README.md) ▼▼▼
const GOOGLE_CLIENT_ID = '125460299080-naqjjjcpspjb05ik4j0eso105lpgpu3b.apps.googleusercontent.com';
// ▲▲▲

const FISA = {
  proprietar: 'Feldiorean Gelu Bogdan', persoane: 4,
  adresa: 'str. Aleea Mimozei, nr. 12, bl. 77, sc. A, ap. 17',
};
const LS_DATA = 'consumApa.data';
const COLORS = { bucatarie: '#1f5f8b', baie: '#e8833a' };
const $ = (s) => document.querySelector(s);

let data = loadData();
let month = currentMonth();
let dirty = false;

function loadData() { try { return JSON.parse(localStorage.getItem(LS_DATA)) || emptyData(); } catch { return emptyData(); } }
function storeData() { try { localStorage.setItem(LS_DATA, JSON.stringify(data)); } catch {} }
function currentMonth() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }
function shift(m, n) { const [y, mo] = m.split('-').map(Number); const d = new Date(y, mo - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }
const nf = (n) => (n === null || n === undefined ? '–' : String(n).replace('.', ','));

function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 2800); }

// ---------- Citire ----------
function renderCitire() {
  $('#monthLabel').textContent = monthLabel(month);
  const r = data.months[month]?.readings || {};
  $('#meters').innerHTML = METERS.map(({ id, name }) => {
    const old = r[id]?.old ?? prevReading(data, month, id);
    return `<div class="meter" data-id="${id}">
      <div class="name">${name}</div>
      <div><label>Index vechi</label><input inputmode="decimal" data-f="old" value="${old ?? ''}"></div>
      <div><label>Index nou</label><input inputmode="decimal" data-f="new" value="${r[id]?.new ?? ''}" placeholder="citește contorul"></div>
      <div class="vol"><span data-vol>–</span><small>volum</small></div>
    </div>`;
  }).join('');
  $('#meters').querySelectorAll('input').forEach((i) => i.addEventListener('input', () => { dirty = true; live(); }));
  dirty = false;
  live();
}

function formReadings() {
  const out = {};
  $('#meters').querySelectorAll('.meter').forEach((el) => {
    out[el.dataset.id] = {
      old: parseNum(el.querySelector('[data-f=old]').value),
      new: parseNum(el.querySelector('[data-f=new]').value),
    };
  });
  return out;
}

function live() {
  const rd = formReadings();
  let total = 0, any = false;
  $('#meters').querySelectorAll('.meter').forEach((el) => {
    const v = volume(rd[el.dataset.id].old, rd[el.dataset.id].new);
    el.querySelector('[data-vol]').textContent = nf(v);
    if (v !== null) { total += v; any = true; }
  });
  $('#total').textContent = any ? `${nf(Math.round(total * 100) / 100)} mc` : '–';
  const tmp = { ...data, months: { ...data.months, [month]: { updatedAt: 0, readings: rd } } };
  $('#warns').innerHTML = warnings(tmp, month).map((w) => `<div class="warn">⚠ ${w}</div>`).join('');
}

async function save() {
  const rd = formReadings();
  if (METERS.every(({ id }) => rd[id].new === null)) { toast('Completează cel puțin un index nou'); return; }
  data.months[month] = { updatedAt: Date.now(), readings: rd };
  storeData(); dirty = false;
  toast('Salvat pe telefon');
  await trySync(true);
  renderAll();
}

// ---------- Sincronizare ----------
let syncing = false;
async function trySync(fromClick = false) {
  if (syncing || !drive.isConfigured(GOOGLE_CLIENT_ID) || !drive.wasConnected()) return setSync();
  if (!navigator.onLine) { setPending(true); return setSync(); }
  syncing = true; setSync('se sincronizează…');
  try {
    if (!drive.isSignedIn()) {
      if (!fromClick) throw new Error('reconectare necesară');
      await drive.signIn(true);
    }
    data = await drive.syncToDrive(data);
    storeData(); setPending(false);
    if (fromClick) toast('Salvat și pe Google Drive');
  } catch (e) {
    setPending(true);
    if (fromClick) toast('Drive: ' + e.message);
  } finally { syncing = false; setSync(); }
}

function setPending(v) { try { localStorage.setItem('consumApa.pending', v ? '1' : ''); } catch {} }
const isPending = () => { try { return !!localStorage.getItem('consumApa.pending'); } catch { return false; } };

function setSync(text) {
  const el = $('#sync');
  if (text) { el.textContent = text; return; }
  if (!drive.isConfigured(GOOGLE_CLIENT_ID) || !drive.wasConnected()) el.textContent = 'doar local';
  else if (isPending()) el.textContent = '● nesincronizat';
  else el.textContent = '✓ Drive';
  renderDriveInfo();
}

function renderDriveInfo() {
  const info = $('#driveInfo');
  if (!drive.isConfigured(GOOGLE_CLIENT_ID)) {
    info.textContent = 'Lipsește Client ID-ul Google în app.js (vezi README.md). Până atunci datele se salvează doar pe telefon.';
  } else if (!drive.wasConnected()) {
    info.textContent = `Neconectat. După conectare, aplicația creează folderul „${drive.FOLDER_NAME}” și salvează acolo consum-apa.json și consum-apa.csv.`;
  } else {
    const ls = drive.lastSync();
    info.textContent = `Conectat. Folder: „${drive.FOLDER_NAME}”. Ultima sincronizare: ${ls ? new Date(ls).toLocaleString('ro-RO') : 'niciodată'}.`;
  }
}

// ---------- Istoric ----------
function renderIstoric() {
  const months = Object.keys(data.months).sort();
  if (!months.length) {
    $('#history').innerHTML = '<p class="muted">Încă nu ai salvat nicio lună.</p>';
    $('#chart').innerHTML = '';
    return;
  }
  $('#history').innerHTML = `<table><tr><th>Luna</th><th>Bucătărie</th><th>Baie</th><th>Total</th></tr>${
    months.slice().reverse().map((k) => {
      const v = monthVolumes(data, k);
      return `<tr class="click" data-m="${k}"><td>${monthLabel(k)}</td><td>${nf(v.bucatarie)}</td><td>${nf(v.baie)}</td><td><b>${nf(v.total)}</b></td></tr>`;
    }).join('')}</table>`;
  $('#history').querySelectorAll('tr.click').forEach((tr) => tr.addEventListener('click', () => { month = tr.dataset.m; showTab('citire'); }));
  $('#chart').innerHTML = chartSVG(months.slice(-12));
}

function chartSVG(months) {
  const W = 380, H = 200, L = 28, B = 34, T = 10, R = 4;
  const vols = months.map((k) => monthVolumes(data, k));
  const max = Math.max(1, ...vols.flatMap((v) => METERS.map(({ id }) => Math.max(0, v[id] ?? 0))));
  const step = max <= 5 ? 1 : max <= 10 ? 2 : max <= 25 ? 5 : 10;
  const top = Math.ceil(max / step) * step;
  const y = (v) => T + (H - T - B) * (1 - v / top);
  const gw = (W - L - R) / months.length, bw = Math.min(22, gw * 0.36);
  let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Consum lunar">`;
  for (let v = 0; v <= top; v += step) s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#e3e8ee"/><text x="${L - 6}" y="${y(v) + 4}" font-size="12" text-anchor="end" fill="#6b7785">${v}</text>`;
  months.forEach((k, i) => {
    const cx = L + gw * (i + 0.5);
    METERS.forEach(({ id }, j) => {
      const v = Math.max(0, vols[i][id] ?? 0);
      const x = cx + (j === 0 ? -bw - 1 : 1);
      s += `<rect x="${x}" y="${y(v)}" width="${bw}" height="${y(0) - y(v)}" rx="2" fill="${COLORS[id]}"><title>${monthLabel(k)} – ${id === 'baie' ? 'Baie' : 'Bucătărie'}: ${v} mc</title></rect>`;
    });
    const [yy, mm] = k.split('-');
    s += `<text x="${cx}" y="${H - B + 15}" font-size="12" text-anchor="middle" fill="#6b7785">${mm}</text>`;
    if (i === 0 || mm === '01') s += `<text x="${cx}" y="${H - B + 28}" font-size="11" text-anchor="middle" fill="#9aa5b1">${yy}</text>`;
  });
  return s + '</svg>';
}

// ---------- Fișă A6 ----------
function printFisa() {
  const rd = formReadings();
  const cell = (v) => (v === null || v === undefined ? '' : nf(v));
  let total = 0, any = false;
  const rows = METERS.map(({ id, name }, i) => {
    const v = volume(rd[id].old, rd[id].new);
    if (v !== null) { total += v; any = true; }
    return `<tr><td>${i + 1}</td><td><b>${name}</b></td><td>${cell(rd[id].old)}</td><td>${cell(rd[id].new)}</td><td>${cell(v)}</td></tr>`;
  }).join('');
  const html = `<!DOCTYPE html><html lang="ro"><head><meta charset="UTF-8"><title>Fișă ${monthLabel(month)}</title><style>
    @page { size: 148mm 105mm; margin: 0; }
    * { box-sizing: border-box; }
    body { margin:0; font-family:"Times New Roman", serif; font-size:10pt; color:#000; }
    .f { width:148mm; height:105mm; padding:7mm 9mm; }
    h1 { font-size:12pt; text-align:center; margin:0; }
    .c { text-align:center; } p { margin:1.2mm 0; }
    table { width:100%; border-collapse:collapse; margin-top:1mm; }
    th, td { border:1px solid #000; text-align:center; padding:1mm; height:7.5mm; }
    th { text-decoration:underline; height:auto; }
    .no { margin:4mm; font-family:system-ui; } @media print { .no { display:none; } }
  </style></head><body>
    <div class="no"><button onclick="print()">Tipărește</button></div>
    <div class="f">
      <h1>FIȘĂ PENTRU CITIREA CONTOARELOR</h1>
      <p class="c">LUNA: ${monthLabel(month).toUpperCase()}</p><br>
      <p>Proprietar: ${FISA.proprietar} &nbsp;&nbsp;&nbsp; nr. persoane: ${FISA.persoane}</p>
      <p>Adresă: ${FISA.adresa}</p>
      <p>Asociația de proprietari: ____________________________________</p>
      <p class="c" style="margin-top:3mm"><b><u>APA RECE</u></b></p>
      <table><tr><th>Nr. crt.</th><th>Serie Contor</th><th>Index vechi (mc)</th><th>Index nou (mc)</th><th>Volum</th></tr>
      ${rows}<tr><td colspan="2"><b><u>TOTAL (MC)</u></b></td><td></td><td></td><td><b>${any ? nf(Math.round(total * 100) / 100) : ''}</b></td></tr></table>
    </div></body></html>`;
  const w = window.open('', '_blank');
  if (!w) { toast('Permite ferestrele pop-up pentru fișă'); return; }
  w.document.write(html); w.document.close();
  setTimeout(() => w.print(), 400);
}

// ---------- Setări ----------
async function connect() {
  try {
    await drive.initDrive(GOOGLE_CLIENT_ID);
    await drive.signIn(false);
    toast('Conectat la Google Drive');
    await trySync(true);
    renderAll();
  } catch (e) { toast('Conectare eșuată: ' + e.message); }
}

function exportJSON() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }));
  a.download = `consum-apa-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
}

async function importJSON(file) {
  try {
    const d = JSON.parse(await file.text());
    if (!d || typeof d.months !== 'object') throw new Error('fișier necunoscut');
    data = merge(data, d); storeData(); setPending(true);
    toast('Import reușit'); renderAll(); trySync(false);
  } catch (e) { toast('Import eșuat: ' + e.message); }
}

// ---------- Navigare ----------
function showTab(name) {
  if (dirty && name !== 'citire' && !confirm('Ai modificări nesalvate. Continui fără să salvezi?')) return;
  ['citire', 'istoric', 'setari'].forEach((t) => $(`#tab-${t}`).classList.toggle('hidden', t !== name));
  document.querySelectorAll('nav button').forEach((b) => b.classList.toggle('on', b.dataset.tab === name));
  renderAll();
}

function renderAll() {
  if (!$('#tab-citire').classList.contains('hidden')) renderCitire();
  if (!$('#tab-istoric').classList.contains('hidden')) renderIstoric();
  setSync();
  const c = drive.isConfigured(GOOGLE_CLIENT_ID), w = drive.wasConnected();
  $('#connectBtn').textContent = w ? 'Reconectează' : 'Conectează Google Drive';
  $('#connectBtn').disabled = !c;
  $('#syncBtn').disabled = !c || !w;
  $('#logoutBtn').classList.toggle('hidden', !w);
}

function go(n) {
  if (dirty && !confirm('Ai modificări nesalvate. Continui fără să salvezi?')) return;
  month = shift(month, n); renderCitire();
}

$('#prev').onclick = () => go(-1);
$('#next').onclick = () => go(1);
$('#saveBtn').onclick = save;
$('#printBtn').onclick = printFisa;
$('#connectBtn').onclick = connect;
$('#syncBtn').onclick = () => trySync(true);
$('#logoutBtn').onclick = () => { drive.signOut(); toast('Deconectat'); renderAll(); };
$('#exportBtn').onclick = exportJSON;
$('#importBtn').onclick = () => $('#importFile').click();
$('#importFile').onchange = (e) => e.target.files[0] && importJSON(e.target.files[0]);
document.querySelectorAll('nav button').forEach((b) => (b.onclick = () => showTab(b.dataset.tab)));
window.addEventListener('online', () => trySync(false));

renderAll();
if (drive.isConfigured(GOOGLE_CLIENT_ID) && drive.wasConnected()) drive.initDrive(GOOGLE_CLIENT_ID).then(() => trySync(false)).catch(() => setSync());
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
