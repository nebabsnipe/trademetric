/* Checks scripts/save_projections.mjs: the saved number is the number the page shows, and nothing is ever saved or
   changed after a kickoff.  node scripts/test-projections.mjs */
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import vm from 'node:vm';
import { run, loadSite, siteNumbers, easternTime, getFeed } from './save_projections.mjs';
const read = p => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
let bad = 0; const eq = (n, a, b) => { const A = JSON.stringify(a), B = JSON.stringify(b); console.log((A === B ? 'ok    ' : 'FAIL  ') + n + (A === B ? '' : `\n        got  ${A}\n        want ${B}`)); if (A !== B) bad++; };
const appjs = read('../js/app.js'), clone = x => JSON.parse(JSON.stringify(x));

/* ---- today's players on a made-up calendar: one Thursday night game, one Monday night game, the rest Sunday ---- */
const data = JSON.parse(read('../data/nfl.json')), W = data.week, OPP = Object.fromEntries(Object.entries(data.sched).filter(([, w]) => w[W - 1]).map(([t, w]) => [t, w[W - 1]]));
const homes = Object.keys(OPP).filter(t => OPP[t][1]), THU = [homes[0], OPP[homes[0]][0]], MON = [homes[1], OPP[homes[1]][0]], SUN = homes[2];
data.kick = Object.fromEntries(Object.keys(OPP).map(t => [t, THU.includes(t) ? ['Thursday', '2026-12-24', '20:15', 'outdoors'] : MON.includes(t) ? ['Monday', '2026-12-28', '20:15', 'dome'] : ['Sunday', '2026-12-27', '13:00', '']]));
const dataText = JSON.stringify(data), THU_KO = Date.parse('2026-12-25T01:15:00Z'), SUN_KO = Date.parse('2026-12-27T18:00:00Z'), MON_KO = Date.parse('2026-12-29T01:15:00Z'), at = s => Date.parse(s);

/* made-up feeds in the site's own format. `bump` changes every projection, the way they move during the week */
const everyone = [...data.players.map(p => ({ id: p[0], n: p[1], pos: p[2], t: p[3] })), ...data.k.map(p => ({ id: p[0], n: p[1], pos: 'K', t: p[2] }))], ST = ['O', 'Q', 'D', 'IR', '', '', '', '', '', '', ''];
const liveFeed = (state = {}, start = {}) => ({ season: 2026, week: W, injAll: true, live: false, players: [], games: Object.fromEntries(Object.keys(OPP).map((t, i) => [t, { state: state[t] || 'pre', rem: 1, start: new Date(start[t] || (THU.includes(t) ? THU_KO : MON.includes(t) ? MON_KO : SUN_KO)).toISOString(), score: 0, oppScore: 0, opp: OPP[t][0], home: !!OPP[t][1], implied: 17 + i % 13 }])),
  injuries: everyone.map((p, i) => [p.n, p.t, ST[i % ST.length], ST[i % ST.length] ? 'Ankle' : '', null]), notes: everyone.slice(0, 60).map((p, i) => ({ n: p.n, t: p.t, st: 'Questionable', at: new Date().toISOString(), note: i % 2 ? 'He was limited at practice.' : 'He did not practice.', type: i % 3 ? 'Knee' : 'Illness' })) });
const projFeed = (bump = 0) => { const row = f => everyone.filter((p, i) => OPP[p.t] && i % 9).map((p, i) => ({ n: p.n, pos: p.pos, t: p.t, ppr: 3 + i % 17 + bump, s: p.pos === 'K' ? { k39: 1.2, k49: .6, k50: .3, kmiss: .2, xpm: 2 + f + bump / 9, xpmiss: .1 } : { cmp: 0, pyd: p.pos === 'QB' ? 240 + i % 50 + bump : 0, ptd: p.pos === 'QB' ? 1.6 : 0, int: .4, ratt: 5, ryd: 4 + i % 60 + bump, rtd: .3, tgt: 5, rec: 1 + i % 6, recyd: 10 * f + i % 70 + bump, rectd: .2, fl: .1 } }));
  const dst = Object.keys(OPP).map((t, i) => ({ n: null, pos: 'DST', t, ppr: 4 + i % 7 + bump, s: null })); return { season: 2026, week: W, sources: { sleeper: [...row(1.1), ...dst], espn: [...row(.9).slice(0, -40), ...dst] } } };
const SITE = [async n => n === 'live' ? liveFeed() : projFeed()], feeds = (l, p) => [async n => clone(n === 'live' ? l : p)];

/* ---- saved = shown ----
   "Shown" goes the page's own way: its loaders fetch /api/live and /api/proj, and the number is read out of the row it draws on My Team. */
{ const saved = Object.fromEntries(siteNumbers({ appjs, dataText, live: liveFeed(), proj: projFeed() }).map(x => [x.id, x]));
  const kinds = {}, diff = []; let n = 0, moved = 0;
  for (const k of ['ppr', 'half', 'std']) {
    const c = loadSite(appjs, dataText, { fetch: async u => ({ ok: true, json: async () => String(u).startsWith('/api/live') ? liveFeed() : String(u).startsWith('/api/proj') ? projFeed() : Promise.reject(new Error('not used')) }) });
    const plain = vm.runInContext(`S=blankState();S.league.sc={...PRESETS.${k}.sc};setPool();recompute();Object.fromEntries(POOL.map(p=>[p.id,lprojHtml(p.id)]))`, c);
    await vm.runInContext('loadLive().then(loadProj)', c);
    const shown = vm.runInContext('Object.fromEntries(POOL.map(p=>[p.id,[p.pos,stOf(p.id)||"",lprojHtml(p.id)]]))', c);
    for (const [id, [pos, st, html]] of Object.entries(shown)) { const m = /<b>(-?[\d.]+)<\/b>/.exec(html);
      if (!m) { if (saved[id]) diff.push(id + ' saved but not shown'); continue }
      n++; kinds[pos] = (kinds[pos] || 0) + 1; if (plain[id] !== html) moved++;
      if (!saved[id] || saved[id][k].toFixed(1) !== (+m[1]).toFixed(1) || saved[id].status !== st) diff.push(`${id} ${k}: shown ${m[1]} ${st}, saved ${saved[id] && saved[id][k]} ${saved[id] && saved[id].status}`) } }
  console.log(`      compared ${n} numbers in three scoring types: ${Object.entries(kinds).map(([a, b]) => `${b} ${a}`).join(', ')}. The feeds changed ${moved} of them.`);
  eq('every saved number and injury status is what the page shows', diff.slice(0, 5), []);
  eq('  and the check covers every position and is not trivially true', [Object.keys(kinds).sort(), n > 1500, moved > 500], [['DST', 'K', 'QB', 'RB', 'TE', 'WR'], true, true]); }

/* ---- the clock ---- */
const ROOMS = [], room = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'proj-')); ROOMS.push(d); fs.mkdirSync(d + '/data'); fs.mkdirSync(d + '/js'); fs.writeFileSync(d + '/data/nfl.json', dataText); fs.writeFileSync(d + '/js/app.js', appjs); return d; };
const FILE = `/data/projections/2026-w${String(W).padStart(2, '0')}.json`, go = (d, when, from = SITE) => run({ root: d, clock: () => at(when), from, log() {} }), text = d => fs.existsSync(d + FILE) ? fs.readFileSync(d + FILE, 'utf8') : null, file = d => JSON.parse(text(d)), T = (d, t) => JSON.stringify(file(d).teams[t]);
const fails = async f => { try { await f(); return 'saved' } catch (e) { return 'stopped' } };
{ const d = room(); await go(d, '2026-12-23T15:00:00Z'); const wed = file(d), wedT = text(d), thu = THU.map(t => T(d, t)), sun = T(d, SUN);
  eq('before the first kickoff: every team is saved', [Object.keys(wed.teams).length, wed.teams[THU[0]].kickoff, wed.teams[THU[0]].saved], [Object.keys(OPP).length, '2026-12-25T01:15:00Z', '2026-12-23T15:00:00Z']);
  await go(d, '2026-12-23T15:00:00Z'); eq('the same run twice: the same file, byte for byte', text(d) === wedT, true);
  await go(d, '2026-12-25T01:14:59Z', feeds(liveFeed(), projFeed(3))); const last = THU.map(t => T(d, t));
  eq('one second before kickoff: still updated', [last[0] !== thu[0], file(d).teams[THU[0]].saved], [true, '2026-12-25T01:14:59Z']);
  for (const [when, how, st] of [['2026-12-25T01:15:00Z', 'at kickoff, scoreboard not started yet', {}], ['2026-12-25T02:30:00Z', 'during the game', { [THU[0]]: 'in', [THU[1]]: 'in' }], ['2026-12-25T06:00:00Z', 'after the game', { [THU[0]]: 'post', [THU[1]]: 'post' }]]) {
    await go(d, when, feeds(liveFeed(st), projFeed(9))); eq(`${how}: both Thursday teams are frozen, Sunday's move on`, [THU.map(t => T(d, t)).join() === last.join(), T(d, SUN) !== sun, file(d).teams[SUN].saved], [true, true, when]); }
  await go(d, '2026-12-28T12:00:00Z', feeds(liveFeed(), projFeed(20))); eq('Monday morning: only the Monday night teams change', Object.values(file(d).teams).filter(b => b.saved === '2026-12-28T12:00:00Z').length, 2);
  const mon = text(d); await go(d, '2026-12-29T09:00:00Z', [async () => { throw new Error('not asked') }]); eq('all games kicked off: nothing changes and no feed is asked', text(d) === mon, true); }
{ const d = room(); await go(d, '2026-12-25T01:15:30Z'); eq('first run comes after a kickoff: no rows for those two teams, rows for the rest', [THU.map(t => file(d).teams[t] || null), Object.keys(file(d).teams).length], [[null, null], Object.keys(OPP).length - 2]); }
{ const d = room(); await go(d, '2026-12-24T20:00:00Z', feeds(liveFeed({ [THU[0]]: 'in' }), projFeed())); eq('scoreboard says the game is on before its planned time: no rows', file(d).teams[THU[0]] || null, null); }
{ const d = room(), rows = () => JSON.stringify(file(d).teams[THU[0]].players); await go(d, '2026-12-24T15:00:00Z', feeds(liveFeed(), projFeed())); const before = rows();
  await go(d, '2026-12-24T20:00:00Z', feeds(liveFeed({ [THU[0]]: 'in' }), projFeed(5))); await go(d, '2026-12-24T21:00:00Z', feeds(liveFeed(), projFeed(9)));   // on early, then the scoreboard forgets it
  eq('a game that starts early stays locked in later runs, even if the scoreboard changes its mind', [rows() === before, Date.parse(file(d).teams[THU[0]].kickoff) <= at('2026-12-24T20:00:00Z')], [true, true]); }
{ const d = room(), early = Object.fromEntries([SUN, OPP[SUN][0]].map(t => [t, at('2026-12-26T21:30:00Z')])); await go(d, '2026-12-26T22:00:00Z', feeds(liveFeed({}, early), projFeed())); eq('a game moved a day earlier: the earlier kickoff counts', file(d).teams[SUN] || null, null); }
{ const d = room(); await go(d, '2026-12-24T15:00:00Z'); const f = file(d), p = f.teams[THU[0]].players[0], moved = clone(data), m = moved.players.find(x => x[0] === p[0]) || moved.k.find(x => x[0] === p[0]); m[m.length === 8 ? 3 : 2] = SUN; fs.writeFileSync(d + '/data/nfl.json', JSON.stringify(moved));
  await go(d, '2026-12-25T15:00:00Z'); eq('a player who changes teams after his game keeps that one row', Object.entries(file(d).teams).filter(([, b]) => b.players.some(x => x[0] === p[0])).map(([t]) => t), [THU[0]]); }

/* ---- trouble: stop, and leave the file alone ---- */
{ const d = room(); await go(d, '2026-12-23T15:00:00Z'); const good = text(d), now = '2026-12-24T15:00:00Z', src = d + '/data/nfl.json', tries = {};
  tries.feedDown = await fails(() => go(d, now, [async () => { throw new Error('down') }])); tries.wrongWeek = await fails(() => go(d, now, feeds({ ...liveFeed(), week: W - 1 }, projFeed()))); tries.wrongSeason = await fails(() => go(d, now, feeds(liveFeed(), { ...projFeed(), season: 2025 })));
  tries.noProjections = await fails(() => go(d, now, feeds(liveFeed(), { error: 'x' }))); fs.writeFileSync(src, dataText.slice(0, 5000)); tries.cutData = await fails(() => go(d, now)); fs.writeFileSync(src, '{}'); tries.emptyData = await fails(() => go(d, now)); fs.rmSync(src); tries.noData = await fails(() => go(d, now)); fs.writeFileSync(src, dataText);
  fs.writeFileSync(d + '/js/app.js', appjs.replace('/* ===== Boot =====', '/* moved')); tries.siteCodeMoved = await fails(() => go(d, now)); fs.writeFileSync(d + '/js/app.js', appjs);
  eq('missing or broken data, feeds down or for another week: it stops', [...new Set(Object.values(tries))], ['stopped']); eq('  and the saved file is untouched', [text(d) === good, fs.readdirSync(d + '/data/projections').length], [true, 1]);
  fs.writeFileSync(d + FILE, good.slice(0, 900)); eq('a damaged week file is not overwritten', [await fails(() => go(d, now)), text(d) === good.slice(0, 900)], ['stopped', true]); }
eq('second feed is used when the first fails, a half answer only when there is no better one', await Promise.all([getFeed('x', 1, j => j.a, j => j.b, [async () => { throw 1 }, async () => ({ a: 1, b: 1 })]), getFeed('x', 1, j => j.a, j => j.b, [async () => ({ a: 1 }), async () => ({ a: 2, b: 1 })]), getFeed('x', 1, j => j.a, j => j.b, [async () => ({ a: 1 }), async () => ({})])]), [{ a: 1, b: 1 }, { a: 2, b: 1 }, { a: 1 }]);
eq('kickoff times: London morning in summer time, Christmas, not set yet', [easternTime('2026-10-04', '09:30'), easternTime('2026-12-25', '13:00')].map(t => new Date(t).toISOString()).concat(easternTime('2027-01-10', '')), ['2026-10-04T13:30:00.000Z', '2026-12-25T18:00:00.000Z', null]);

/* ---- only public facts go in the file ---- */
{ const d = room(); await go(d, '2026-12-23T15:00:00Z'); const f = file(d), known = new Map([...data.players.map(p => [p[0], p[2] + p[3]]), ...data.k.map(p => [p[0], 'K' + p[2]]), ...data.dst.map(x => ['dst-' + x[0].toLowerCase(), 'DST' + x[0]])]);
  eq('the file holds only these facts', [Object.keys(f), Object.keys(f.teams[SUN]), f.fields], [['season', 'week', 'fields', 'teams'], ['opp', 'home', 'kickoff', 'saved', 'players'], ['id', 'pos', 'status', 'ppr', 'half', 'std']]);
  eq('  and only players already in data/nfl.json, each once', [Object.entries(f.teams).flatMap(([t, b]) => b.players.filter(p => known.get(p[0]) !== p[1] + t || p.length !== 6)), new Set(Object.values(f.teams).flatMap(b => b.players.map(p => p[0]))).size === Object.values(f.teams).reduce((a, b) => a + b.players.length, 0)], [[], true]); }
ROOMS.forEach(d => fs.rmSync(d, { recursive: true }));
console.log(bad ? `\n${bad} failed` : '\nAll good'); process.exit(bad ? 1 : 0);
