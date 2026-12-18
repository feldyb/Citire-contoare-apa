// Logica pură: fără DOM, fără rețea.
export const METERS = [
  { id: 'bucatarie', name: 'Bucătărie' },
  { id: 'baie', name: 'Baie' },
];

export const emptyData = () => ({ version: 1, months: {} });

export function parseNum(s) {
  if (s === null || s === undefined) return null;
  const t = String(s).trim().replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

const round2 = (n) => Math.round(n * 100) / 100;

export function volume(oldIdx, newIdx) {
  if (oldIdx === null || oldIdx === undefined || newIdx === null || newIdx === undefined) return null;
  return round2(newIdx - oldIdx);
}

const sortedMonths = (data) => Object.keys(data?.months || {}).sort();

export function prevReading(data, month, meter) {
  const prev = sortedMonths(data).filter((k) => k < month).reverse();
  for (const k of prev) {
    const v = data.months[k]?.readings?.[meter]?.new;
    if (v !== null && v !== undefined) return v;
  }
  return null;
}

export function monthVolumes(data, month) {
  const r = data.months[month]?.readings || {};
  const out = {};
  let total = 0, any = false;
  for (const { id } of METERS) {
    const v = volume(r[id]?.old ?? null, r[id]?.new ?? null);
    out[id] = v;
    if (v !== null) { total += v; any = true; }
  }
  out.total = any ? round2(total) : null;
  return out;
}

export function warnings(data, month) {
  const w = [];
  const r = data.months[month]?.readings || {};
  const prev = sortedMonths(data).filter((k) => k < month).slice(-6);
  for (const { id, name } of METERS) {
    const o = r[id]?.old, n = r[id]?.new;
    if (o != null && n != null && n < o) w.push(`${name}: index nou mai mic decât cel vechi (contor schimbat sau greșeală?)`);
    const v = volume(o ?? null, n ?? null);
    const hist = prev.map((k) => monthVolumes(data, k)[id]).filter((x) => x !== null && x > 0);
    if (v !== null && hist.length >= 2) {
      const avg = hist.reduce((a, b) => a + b, 0) / hist.length;
      if (v > 2 * avg) w.push(`${name}: consum ${v} mc, peste dublul mediei (${round2(avg)} mc) – verifică pierderi`);
    }
  }
  return w;
}

export function merge(local, remote) {
  const out = emptyData();
  for (const src of [local, remote]) {
    for (const [k, v] of Object.entries(src?.months || {})) {
      if (!out.months[k] || (v.updatedAt || 0) > (out.months[k].updatedAt || 0)) out.months[k] = v;
    }
  }
  return out;
}

const fmt = (n) => (n === null || n === undefined ? '' : String(n));

export function toCSV(data) {
  const lines = ['Luna;Contor;Index vechi;Index nou;Volum'];
  for (const k of sortedMonths(data)) {
    const r = data.months[k].readings || {};
    const vols = monthVolumes(data, k);
    for (const { id, name } of METERS) lines.push([k, name, fmt(r[id]?.old), fmt(r[id]?.new), fmt(vols[id])].join(';'));
    lines.push([k, 'TOTAL', '', '', fmt(vols.total)].join(';'));
  }
  return lines.join('\n') + '\n';
}

const LUNI = ['Ianuarie', 'Februarie', 'Martie', 'Aprilie', 'Mai', 'Iunie', 'Iulie', 'August', 'Septembrie', 'Octombrie', 'Noiembrie', 'Decembrie'];
export function monthLabel(month) {
  const [y, m] = month.split('-').map(Number);
  return `${LUNI[m - 1]} ${y}`;
}
