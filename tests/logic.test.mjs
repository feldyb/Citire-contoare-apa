import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseNum, prevReading, volume, warnings, merge, toCSV, emptyData } from '../logic.js';

const mk = (months) => ({ version: 1, months });
const m = (b, a, upd = 1) => ({ updatedAt: upd, readings: { bucatarie: b, baie: a } });

test('prevReading', () => {
  const d = mk({ '2026-03': m({ old: 947, new: 950 }, { old: 1015, new: 1019 }) });
  assert.equal(prevReading(d, '2026-04', 'bucatarie'), 950);
  assert.equal(prevReading(d, '2026-05', 'baie'), 1019);
  assert.equal(prevReading(d, '2026-03', 'bucatarie'), null);
  assert.equal(prevReading(emptyData(), '2026-03', 'baie'), null);
});

test('volume si parseNum', () => {
  assert.equal(volume(947, 950), 3);
  assert.equal(volume(1015, 1019), 4);
  assert.equal(volume(null, 950), null);
  assert.equal(volume(10.1, 10.3), 0.2);
  assert.equal(parseNum('947,5'), 947.5);
  assert.equal(parseNum(' '), null);
  assert.equal(parseNum('abc'), null);
});

test('warnings', () => {
  const d1 = mk({ '2026-03': m({ old: 950, new: 940 }, { old: 1, new: 2 }) });
  assert.ok(warnings(d1, '2026-03').some(w => w.includes('mai mic')));
  const d2 = mk({
    '2026-01': m({ old: 0, new: 3 }, { old: 0, new: 3 }),
    '2026-02': m({ old: 3, new: 6 }, { old: 3, new: 6 }),
    '2026-03': m({ old: 6, new: 9 }, { old: 6, new: 9 }),
    '2026-04': m({ old: 9, new: 19 }, { old: 9, new: 12 }),
  });
  assert.ok(warnings(d2, '2026-04').some(w => w.includes('dublul')));
  assert.equal(warnings(d2, '2026-03').length, 0);
});

test('merge', () => {
  const a = mk({ '2026-03': m({ old: 1, new: 2 }, {}, 5), '2026-01': m({}, {}, 1) });
  const b = mk({ '2026-03': m({ old: 1, new: 3 }, {}, 9), '2026-02': m({}, {}, 1) });
  const r = merge(a, b);
  assert.equal(r.months['2026-03'].readings.bucatarie.new, 3);
  assert.deepEqual(Object.keys(r.months).sort(), ['2026-01', '2026-02', '2026-03']);
  assert.equal(merge(a, null).months['2026-03'].readings.bucatarie.new, 2);
});

test('toCSV', () => {
  const d = mk({ '2026-03': m({ old: 947, new: 950 }, { old: 1015, new: 1019 }) });
  const lines = toCSV(d).trim().split('\n');
  assert.equal(lines[0], 'Luna;Contor;Index vechi;Index nou;Volum');
  assert.ok(lines.includes('2026-03;Bucătărie;947;950;3'));
  assert.ok(lines.includes('2026-03;TOTAL;;;7'));
});
