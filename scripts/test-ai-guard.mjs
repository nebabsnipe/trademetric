/* Checks who can spend AI money, and how much (api/_ai_guard.js, api/ai.js, api/news.js?name=).
   Everything outside is faked: no real AI, sign-in, database or news site is called.  node scripts/test-ai-guard.mjs */
import fs from 'node:fs'; import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
process.env.AI_GATEWAY_API_KEY = 'test'; const NOSTORE = process.argv[2] === 'nostore'; if (NOSTORE) delete process.env.SUPABASE_SECRET_KEY; else process.env.SUPABASE_SECRET_KEY = 'sb_' + 'secret_test'; process.env.SUPABASE_URL = 'https://supa.test'; delete process.env.TM_BETA_PRO; delete process.env.VERCEL;
const D = JSON.parse(fs.readFileSync(new URL('../data/nfl.json', import.meta.url))), [, STAR, POS, TEAM] = D.players[0], [, STAR2, , TEAM2] = D.players[1];
let say = [], ai = 0, sent = null, kv = {}, tick = 0, store = true, authDown = false, race = 0;
const rss = n => `<?xml version="1.0"?><rss><channel><item><title>${n} limited in practice with ankle injury</title><link>https://example.com/s</link><description>${n} was limited on Friday with an ankle injury, the team said.</description><pubDate>${new Date(Date.now() - 36e5).toUTCString()}</pubDate></item></channel></rss>`;
globalThis.fetch = async (url, o = {}) => { url = String(url); const R = (b, s = 200) => new Response(typeof b === 'string' ? b : JSON.stringify(b), { status: s }), H = o.headers || {};
  if (url.includes('ai-gateway.vercel.sh')) { ai++; if (say.length) return R({ error: { message: 'no' } }, say.shift()); sent = JSON.parse(o.body); return R({ content: [{ type: 'text', text: url && /news section/.test(JSON.stringify(sent.messages)) ? '[{"i":0,"title":"Written up","summary":"By the AI.","relevant":true}]' : '{"headline":"Start him"}' }] }); }
  if (url.startsWith('https://supa.test/auth/')) { if (authDown) return R('', 503); const m = /^Bearer good-(\w+)$/.exec(H.authorization || ''); return m ? R({ id: 'user-' + m[1] }) : R({ msg: 'bad' }, 401); }
  if (url.includes('/rest/v1/profiles')) return R([{ plan: 'free' }]);
  if (url.includes('/rest/v1/beta_users')) return R([]);
  if (url.includes('/rest/v1/shared_kv')) { if (!store) return R('down', 500); const k = decodeURIComponent((url.match(/key=eq\.([^&]+)/) || [])[1] || '');
    if (!o.method || o.method === 'GET') return R(kv[k] ? [kv[k]] : []);
    const b = JSON.parse(o.body), at = 't' + (++tick);
    if (o.method === 'POST') { if (kv[b.key]) return R('dup', 409); kv[b.key] = { value: b.value, updated_at: at }; return R('', 201); }
    if (race > 0) { race--; kv[k].updated_at = at; return R([]); }                       // someone else wrote first
    const was = decodeURIComponent((url.match(/updated_at=eq\.([^&]+)/) || [])[1] || ''); if (!kv[k] || kv[k].updated_at !== was) return R([]); kv[k] = { value: b.value, updated_at: at }; return R([kv[k]]); }
  if (url.includes('/rest/v1/')) return R([]);
  if (/espn\.com/.test(url)) return R({ articles: [], items: [], feed: [] });
  const q = decodeURIComponent(url).toLowerCase(), n = [STAR, STAR2, 'Made Up Person'].find(x => q.includes(x.toLowerCase())) || STAR; return R(rss(n)); };
const { default: aiRoute } = await import('../api/ai.js'), { default: news } = await import('../api/news.js');
const run = async (h, { method = 'POST', query = {}, body, who } = {}) => { let st = 200, out; const hd = {}, res = { setHeader(k, v) { hd[k.toLowerCase()] = v; }, getHeader: k => hd[k.toLowerCase()], status(c) { st = c; return this; }, json(x) { out = x; return this; }, end() { return this; }, on() { }, once() { } };
  const a = ai; await h({ method, query, body, url: '/x', headers: { host: 'localhost', 'x-forwarded-for': '9.9.9.9', ...(who ? { authorization: 'Bearer ' + who } : {}) } }, res); return { st, out, hd, ai: ai - a }; };
let bad = 0; const ok = (n, c, x = '') => { console.log((c ? 'ok    ' : 'FAIL  ') + n + (c ? '' : '  ' + JSON.stringify(x).slice(0, 300))); if (!c) bad++; };
const ask = (who, prompt = 'Who do I start?', images) => run(aiRoute, { who, body: { prompt, images } }), card = (name, team, who) => run(news, { method: 'GET', who, query: { name, team, pos: POS } });

if (NOSTORE) { const all = await Promise.all(Array.from({ length: 320 }, (_, i) => ask('good-x' + i))); console.log(all.filter(x => x.st === 200).length, ai); process.exit(0); }
let r = await run(aiRoute, { method: 'GET' }); ok('the page can still ask whether the AI is set up', r.st === 200 && r.out.ok === true, r);
r = await ask(); ok('AI, signed out: refused, nothing spent', r.st === 401 && r.out.code === 'signed_out' && !r.ai, r);
r = await ask('fake-token'); ok('AI, made-up sign-in: refused, nothing spent', r.st === 401 && !r.ai, r);
authDown = true; r = await ask('good-down'); ok('AI, sign-in service down: "try again", nothing spent', r.st === 503 && !r.ai, r); authDown = false;
r = await ask('good-ann'); ok('AI, signed in: answered', r.st === 200 && r.out.data && r.out.data.headline === 'Start him' && r.ai === 1, r);
r = await ask('good-ann', 'x'.repeat(12001)); ok('AI, huge request: refused, nothing spent', r.st === 413 && !r.ai, r);
r = await ask('good-ann', 'x'.repeat(5000)); ok('AI, the longest real request still fits', r.st === 200 && r.ai === 1, r);
r = await ask('good-ann', 'read this', [{ media_type: 'image/png', data: 'A'.repeat(100) }, { media_type: 'image/png', data: 'B' }]); ok('AI, one screenshot goes through, extra ones are left out', r.ai === 1 && sent.messages[0].content.filter(c => c.type === 'image').length === 1, r);
r = await ask('good-ann', 'read this', [{ media_type: 'image/png', data: 'A'.repeat(3e6 + 1) }]); ok('AI, oversized picture: refused, nothing spent', r.st === 413 && !r.ai, r);
r = await ask('good-ann', 'read this', 'not a list'); ok('AI, a broken picture list doesn\'t crash it', r.st === 200, r);

let n = 0; for (let i = 0; i < 30; i++) n += (await ask('good-bob')).ai; ok('AI, 20 an hour for one account', n === 20, n);
r = await ask('good-bob'); ok('  and it says why', r.st === 429 && r.out.code === 'rate_limited', r);
r = await ask('good-cat'); ok('  someone else is not held back', r.ai === 1, r);
ok('the daily count is saved, without anyone\'s account id', kv['ai_use:ask'] && kv['ai_use:ask'].value.total === 25 && !/user-|ann|bob/.test(JSON.stringify(kv)), kv);
const K = kv['ai_use:ask'].value, { hash } = await import('../api/_shared.js'), id = w => hash('user-' + w).slice(0, 12);
K.by[id('dan')] = 40; r = await ask('good-dan'); ok('AI, 40 a day for one account, counted across servers', r.st === 429 && r.out.code === 'daily_limit' && !r.ai, r);
race = 2; const t0 = kv['ai_use:ask'].value.total; r = await ask('good-eve'); ok('two servers counting at the same moment: both are counted', r.ai === 1 && kv['ai_use:ask'].value.total === t0 + 1, kv['ai_use:ask']);
race = 99; r = await ask('good-kim'); ok('so many at once that it can\'t be counted: refused, nothing spent', r.st === 429 && !r.ai, r); race = 0;
{ const t1 = kv['ai_use:ask'].value.total, all = await Promise.all(Array.from({ length: 12 }, (_, i) => ask('good-crowd' + i))), spent = ai; const went = all.filter(x => x.st === 200).length; ok('12 people at the same moment: every answer given was counted', kv['ai_use:ask'].value.total === t1 + went && went > 0, [went, t1, kv['ai_use:ask'].value.total]); console.log('      (' + went + ' of 12 answered)'); }
kv['ai_use:ask'].value.total = 300; r = await ask('good-fay'); ok('AI, 300 a day for the whole site', r.st === 429 && r.out.code === 'daily_limit' && !r.ai, r);
kv['ai_use:ask'].value.day = '2020-01-01'; r = await ask('good-fay'); ok('  and it starts again the next day', r.ai === 1 && kv['ai_use:ask'].value.total === 1, kv['ai_use:ask']);
kv['ai_use:ask'].value = { day: '2999-01-01', total: 5, by: {} }; r = await ask('good-gil'); ok('around midnight: a late request never puts yesterday back', r.ai === 1 && kv['ai_use:ask'].value.day === '2999-01-01' && kv['ai_use:ask'].value.total === 6, kv['ai_use:ask']); delete kv['ai_use:ask'];
store = false; r = await ask('good-gus'); ok('shared store down: the AI pauses, nothing is spent uncounted', r.st === 429 && r.out.code === 'rate_limited' && !r.ai, r);
r = await card(STAR2, TEAM2, 'good-gus'); ok('  and player news falls back to plain headlines', r.st === 200 && !r.ai && r.out.items.length === 1, r); store = true;

say = [402]; r = await ask('good-pay'); ok('free credit used up: says so, no second try', r.st === 429 && r.out.code === 'used_up' && r.ai === 1, r);
say = [429]; r = await ask('good-busy'); ok('AI briefly busy: tried once more, then answered', r.st === 200 && r.ai === 2, r);
say = [429, 429]; r = await ask('good-busy2'); ok('  still busy: says so, and stops there', r.st === 429 && r.out.code === 'rate_limited' && r.ai === 2, r); say = [];
{ const k = process.env.AI_GATEWAY_API_KEY; delete process.env.AI_GATEWAY_API_KEY; r = await ask('good-off'); ok('no pass to the AI (on a computer): says it is off, nothing sent', r.st === 503 && !r.ai, r); process.env.AI_GATEWAY_API_KEY = k; }
r = await card(STAR, TEAM); ok('player news, signed out: refused, nothing spent', r.st === 401 && !r.ai, r);
r = await card(STAR, TEAM, 'good-hal'); ok('player news, signed in: written up', r.st === 200 && r.ai === 1 && r.out.items[0].title === 'Written up', r);
ok('  and never kept in a cache on the way', r.hd['cache-control'] === 'no-store', r.hd);
r = await card(STAR, TEAM, 'good-ivy'); ok('  the next person gets the same copy for free', r.ai === 0 && r.out.items[0].title === 'Written up', r);
r = await card(STAR, 'ZZZ', 'good-ivy'); ok('  changing the team in the address doesn\'t buy another one', r.ai === 0, r);
r = await card('Made Up Person', 'KC', 'good-ivy'); ok('player news, made-up name: plain headlines, nothing spent', r.st === 200 && r.ai === 0 && r.out.ai === false, r);
kv['ai_use:news'].value.by[id('jon')] = 150; r = await card(STAR2, TEAM2, 'good-jon'); ok('player news, past the daily limit: plain headlines, nothing spent', r.st === 200 && !r.ai && r.out.items.length === 1 && r.out.items[0].ai === false, r);
r = await card(STAR2, TEAM2, 'good-ivy'); ok('  that plain copy isn\'t handed to the next person', r.ai === 1 && r.out.items[0].title === 'Written up', r);
r = await run(news, { method: 'GET', query: { league: '1' } }); ok('league news stays open and free', r.st === 200 && !r.ai, r);

{ const c = spawnSync(process.execPath, [fileURLToPath(import.meta.url), 'nostore'], { encoding: 'utf8' }); ok('no store at all (previews): 320 people at once, exactly 300 answered', c.stdout.trim() === '300 300', c.stdout + c.stderr); }

/* the page really sends the sign-in for these two, and only these two */
const plan = fs.readFileSync(new URL('../js/plan.js', import.meta.url), 'utf8'), src = plan.slice(plan.indexOf('async function tmFetch('), plan.indexOf('/* ask the server.')), seen = [];
const mk = (beta, user) => new Function('TM_PLAN', 'tmUser', 'tmToken', 'fetch', src + ';return tmFetch')({ beta }, () => user, async () => 'TOKEN', async (u, o) => { seen.push([u, !!(o && o.headers && o.headers.authorization)]); });
const f = mk(true, { id: 1 }); await f('/api/ai', { method: 'POST', headers: { 'content-type': 'application/json' } }); await f('/api/news?name=X&team=Y'); await f('/api/news?feed=x'); await f('/api/market'); await mk(true, null)('/api/ai');
ok('the page sends the sign-in for AI and player news only (other pages keep their shared cache)', JSON.stringify(seen.map(x => x[1])) === '[true,true,false,false,false]', seen);
console.log(bad ? `\n${bad} FAILED` : '\nAll passed'); process.exit(bad ? 1 : 0);
