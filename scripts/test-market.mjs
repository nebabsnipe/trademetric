// Checks that /api/market never asks for a set of market values more than once every 3 hours, however many
// visitors arrive at once and whatever fails. Uses a pretend source and store. Run: node scripts/test-market.mjs
process.env.SUPABASE_URL = 'https://store.test';
process.env.SUPABASE_SECRET_KEY = 'sb_secret_test';

const H = 3600e3, wait = ms => new Promise(r => setTimeout(r, ms));
const asked = { 1: 0, 2: 0 }, failing = new Set();
let rows = {}, storeDown = false, version = 0, bad = 0;

globalThis.fetch = async (url, o = {}) => {
  const u = String(url), reply = (b, status = 200) => new Response(b === undefined ? '' : JSON.stringify(b), { status });
  if (!u.startsWith('https://store.test')) {
    const set = u.includes('numQbs=2') ? 2 : 1;
    asked[set]++;
    await wait(20);
    return failing.has(set) ? reply({}, 500) : reply(Array.from({ length: 60 }, (_, i) => ({ player: { name: 'P' + i, position: 'RB' }, value: 100 - i })));
  }
  await wait(5);
  if (storeDown) return reply({}, 500);
  if (o.method === 'POST') {
    const b = JSON.parse(o.body);
    if (rows[b.key] && !u.includes('on_conflict')) return reply({}, 409);
    rows[b.key] = b;
    return reply(undefined, 201);
  }
  const key = decodeURIComponent(u.match(/key=eq\.([^&]+)/)[1]), row = rows[key];
  if (o.method === 'PATCH') {
    if (!row || row.updated_at !== decodeURIComponent(u.match(/updated_at=eq\.([^&]+)/)[1])) return reply([]);
    rows[key] = { ...row, ...JSON.parse(o.body), updated_at: 'v' + ++version };
    return reply([rows[key]]);
  }
  return reply(row ? [row] : []);
};

const handler = (await import('../api/market.js')).default;
const call = async () => {
  const r = { h: {}, setHeader(k, v) { this.h[k] = v; }, getHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; }, on() {}, once() {}, end() {} };
  await handler({ method: 'GET', url: '/api/market', headers: {} }, r);
  r.edge = +(r.h['Cache-Control'].match(/s-maxage=(\d+)/) || [])[1];
  return r;
};
const many = () => Promise.all(Array.from({ length: 8 }, call));
const older = (k, ms) => { const v = rows['market:' + k].value; v.tried -= ms; if (v.at) v.at -= ms; };
const is = (one, two) => asked[1] === one && asked[2] === two;
const ok = (what, pass) => { if (!pass) bad++; console.log(`${pass ? 'ok  ' : 'FAIL'} ${what} (asked ${asked[1]}/${asked[2]})`); };

let r, all;
await many();
ok('8 visitors at once with nothing saved: asked once', is(1, 1));
r = await call();
ok('the saved copy is served', is(1, 1) && r.code === 200 && r.body.fc1.length === 60);
older('fc1', 2 * H); r = await call();
ok('2 hours old: not asked, kept at the edge for the hour left', is(1, 1) && r.edge > 3590 && r.edge <= 3600);
older('fc1', 1.1 * H); all = await many();
ok('one set runs out, 8 at once: only that set, once', is(2, 1));
ok('everyone still gets values, old ones held for a minute only', all.every(x => x.body.fc1.length === 60) && all.filter(x => x.edge === 60).length === 7);
older('fc1', 3.1 * H); older('fc2', 3.1 * H); failing.add(2); r = await call();
ok('a set that fails keeps its last values', is(3, 2) && r.body.fc2.length === 60);
failing.clear(); await call();
ok('a failed set is not asked again straight away', is(3, 2));
older('fc2', 3.1 * H); await call();
ok('it is asked again 3 hours later, on its own', is(3, 3));
older('fc1', 3.1 * H); const first = call(); await wait(12); older('fc2', 3.1 * H); await Promise.all([first, call()]); await call();
ok('two servers refreshing different sets do not undo each other', is(4, 4));
storeDown = true; r = await call();
ok('no store: an error, so the page uses the daily copy', is(4, 4) && r.code === 502);
console.log(bad ? `${bad} failed` : 'All passed');
process.exit(bad ? 1 : 0);
