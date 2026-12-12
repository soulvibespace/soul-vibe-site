// node tests/booking-slots.test.js — загрузка слотов в booking-modal.js бережёт лимит SimplyBook:
// 503 sb_rate_limited и 429 не ретраятся, остальные чанки после этого не запрашиваются,
// не больше 2 чанков параллельно, один повтор только при временной ошибке.
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'booking-modal.js'), 'utf8');

const between = (a, b) => { const i = src.indexOf(a); const j = src.indexOf(b, i); assert.ok(i > 0 && j > i, a); return src.slice(i, j); };
const fetchSrc = between('async function _fetchSlotsRange(', '// Loads a rolling HORIZON_MONTHS');
const loopSrc  = between('const chunks = _splitRange(start, end);', 'const ok = results');
const splitSrc = between('function _splitRange(start, end) {', '// GA4');
const fmtSrc   = between('function _fmtISO(d) {', '\n  }\n') + '\n  }\n';
const CHUNK_DAYS = Number(/const CHUNK_DAYS = (\d+);/.exec(src)[1]);
const PAR = Number(/const SLOT_CHUNKS_PARALLEL = (\d+);/.exec(src)[1]);

// Окружение: fetch-мок, мгновенный setTimeout (запоминаем паузы).
function load(fetchImpl) {
  const st = { delays: [], calls: [] };
  const make = new Function('fetch', 'setTimeout', 'CHUNK_DAYS', 'SLOT_CHUNKS_PARALLEL', 'console', `
    const API_BASE = 'https://api.test'; let _selectedService = '7'; let _slotsBusy = false;
    ${fmtSrc}
    ${splitSrc}
    ${fetchSrc}
    async function run(start, end) { ${loopSrc}; return { results, busy: _slotsBusy }; }
    return { fetchRange: _fetchSlotsRange, run, split: _splitRange };`);
  const api = make(async (url) => { st.calls.push(url); return fetchImpl(url, st); },
    (fn, ms) => { st.delays.push(ms); fn(); }, CHUNK_DAYS, PAR, { error() {} });
  return { api, st };
}
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

const tests = [];
const t = (name, fn) => tests.push([name, fn]);

t('чанки по 28 дней (окно кэша API, ≤31 у SimplyBook), не больше 2 параллельно', () => {
  assert.strictEqual(CHUNK_DAYS, 28);
  assert.strictEqual(PAR, 2);
  const { api } = load(() => res(200, { slots: [] }));
  const ch = api.split(new Date(2026, 11, 12), new Date(2027, 1, 28));
  assert.strictEqual(ch.length, 3); // 12.12–28.02 = 79 дней → 3 запроса (было 4 по 21 дню)
  assert.deepStrictEqual(ch[0], ['2026-12-12', '2027-01-08']);
});

t('503 sb_rate_limited — без повтора, ошибка busy', async () => {
  const { api, st } = load(() => res(503, { error: 'busy', code: 'sb_rate_limited' }));
  await assert.rejects(api.fetchRange('2026-12-12', '2027-01-08'), e => e.busy === true);
  assert.strictEqual(st.calls.length, 1);
  assert.deepStrictEqual(st.delays, []);
});

t('429 — без повтора, ошибка busy', async () => {
  const { api, st } = load(() => res(429, {}));
  await assert.rejects(api.fetchRange('a', 'b'), e => e.busy === true);
  assert.strictEqual(st.calls.length, 1);
});

t('обычный 503 / 500 / сеть — один повтор через 4 с, всего 2 попытки (было 3)', async () => {
  for (const r of [() => res(503, { error: 'x' }), () => res(500, {}), () => { throw new TypeError('Failed to fetch'); }]) {
    const { api, st } = load(r);
    await assert.rejects(api.fetchRange('a', 'b'), e => !e.busy);
    assert.strictEqual(st.calls.length, 2);
    assert.deepStrictEqual(st.delays, [4000]);
  }
  const { api, st } = load((u, s) => s.calls.length === 1 ? res(502, {}) : res(200, { slots: [{ date: '2026-12-13', time: '10:00' }] }));
  assert.strictEqual((await api.fetchRange('a', 'b')).length, 1);
  assert.strictEqual(st.calls.length, 2);
});

t('после busy остальные чанки не запрашиваются; параллельно ≤2', async () => {
  let inflight = 0, max = 0;
  const { api, st } = load(async (url, s) => {
    const first = s.calls.length === 1;
    inflight++; max = Math.max(max, inflight);
    await new Promise(r => setImmediate(r));
    inflight--;
    return first ? res(503, { code: 'sb_rate_limited' }) : res(200, { slots: [] });
  });
  const out = await api.run(new Date(2026, 11, 12), new Date(2027, 4, 31)); // 6 чанков
  assert.strictEqual(out.busy, true);
  assert.ok(st.calls.length <= 2, `запросов ${st.calls.length}`);
  assert.ok(max <= 2);
  assert.strictEqual(out.results[0].slots, null);
});

t('без ошибок — все чанки загружены, порядок сохранён, параллельно ≤2', async () => {
  let inflight = 0, max = 0;
  const { api, st } = load(async (url) => {
    inflight++; max = Math.max(max, inflight);
    await new Promise(r => setImmediate(r));
    inflight--;
    const from = new URL(url).searchParams.get('from');
    return res(200, { slots: [{ date: from, time: '09:00' }] });
  });
  const out = await api.run(new Date(2026, 11, 12), new Date(2027, 1, 28));
  assert.strictEqual(out.busy, false);
  assert.strictEqual(st.calls.length, 3);
  assert.strictEqual(max, 2);
  assert.deepStrictEqual(out.results.map(r => r.slots[0].date), ['2026-12-12', '2027-01-09', '2027-02-06']);
});

t('текст «запись перегружена» есть на RU и EN в обоих местах', () => {
  assert.strictEqual(src.split('Запись сейчас перегружена').length - 1, 2);
  assert.strictEqual(src.split('Booking is very busy right now').length - 1, 2);
});

(async () => {
  let n = 0;
  for (const [name, fn] of tests) { await fn(); n++; console.log('ok -', name); }
  console.log(`booking-slots: ${n} тестов, все прошли`);
})().catch(e => { console.error(e); process.exit(1); });
