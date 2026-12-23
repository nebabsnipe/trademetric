/* Saves the projection the site shows for every player this week, before his game, so our calls can be checked later.
   One file a week: data/projections/2026-w16.json. Runs in .github/workflows/update-data.yml after the data update.
     node scripts/save_projections.mjs

   - The numbers come from the site's own code. js/app.js is loaded here up to the point where the page starts, given
     the same data the page gets, and asked for the number it shows. Nothing is worked out a second time in this file.
   - Rows are kept by team. Each run replaces a team's rows until that team kicks off; from then on they are never
     touched again. A team that kicked off before anything was saved gets no rows: no row is better than a late one.
   - Any doubt (a feed is down, the week doesn't match, a file can't be read) stops the run and leaves the file as it was.
   Tests: node scripts/test-projections.mjs */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const FIELDS = ['id', 'pos', 'status', 'ppr', 'half', 'std'];
const iso = t => new Date(t).toISOString().replace('.000Z', 'Z');

/* ---------- the site's own numbers ---------- */

/* app.js without a browser: the page elements it looks up are stand-ins that accept anything, timers and downloads do nothing */
export function loadSite(appjs, dataText, extra = {}) {
  const end = appjs.indexOf('/* ===== Boot =====');
  if (end < 0) throw new Error('js/app.js has no "Boot" heading any more, so its code can\'t be loaded without starting the page');
  const any = new Proxy(function () {}, { get: (_, k) => k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? function* () {} : any, set: () => true, apply: () => any, construct: () => any });
  const c = { NFL_DATA: JSON.parse(dataText), document: any, navigator: any, location: { hash: '', origin: '' }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    addEventListener() {}, fetch: () => new Promise(() => {}), setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, console, ...extra };
  c.window = c;
  vm.createContext(c);
  vm.runInContext(appjs.slice(0, end), c, { filename: 'js/app.js' });
  return c;
}

/* every player with a game this week: the number his page shows (one decimal, as shown) in full, half and no PPR */
export function siteNumbers({ appjs, dataText, live = null, proj = null }) {
  const c = loadSite(appjs, dataText);
  c.feed = { live, proj };
  return JSON.parse(vm.runInContext(`(() => {
    S = blankState(); setPool();
    if (feed.live) { LIVE = feed.live; liveStatus() }
    if (feed.proj) readProj(feed.proj);
    const out = {};
    for (const k of ['ppr', 'half', 'std']) {
      S.league.sc = { ...PRESETS[k].sc }; recompute();
      POOL.forEach(p => { const g = G[p.id]; if (!g || !g.next) return;
        (out[p.id] = out[p.id] || { id: p.id, pos: p.pos, t: p.t, status: stOf(p.id) || '' })[k] = +f1(g.projNext) });
    }
    return JSON.stringify(Object.values(out).filter(x => [x.ppr, x.half, x.std].every(Number.isFinite)));
  })()`, c));
}

/* ---------- kickoffs ---------- */

/* the schedule's date and New York time -> a moment, or null when the time isn't set yet */
export function easternTime(day, hm) {
  if (!/^\d{4}-\d\d-\d\d$/.test(day || '') || !/^\d\d:\d\d$/.test(hm || '')) return null;
  for (const off of ['-04:00', '-05:00']) {
    const t = Date.parse(`${day}T${hm}:00${off}`);
    if (new Intl.DateTimeFormat('en-GB', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(t) === hm) return t;
  }
  return null;
}

/* kickoff by team, from the schedule and the live scoreboard. If they disagree the earlier one counts. */
export function kickoffs(data, live) {
  const out = {};
  for (const [t, wks] of Object.entries(data.sched)) {
    const g = wks[data.week - 1]; if (!g) continue;
    const k = (data.kick || {})[t] || [], gm = live && live.games[t];
    const at = [easternTime(k[1], k[2]), gm ? Date.parse(gm.start) : NaN].filter(x => x > 0);
    if (at.length) out[t] = { opp: g[0], home: g[1], kickoff: Math.min(...at), started: !!gm && gm.state !== 'pre' };
  }
  return out;
}

/* ---------- the file ---------- */

/* `old`: this week's file so far, or null. A team is locked once its kickoff has passed, by the saved or the current time. */
export function mergeWeek(old, { season, week, games, rows, now }) {
  const teams = {}, before = (old && old.teams) || {}, locked = new Set(), missed = [];
  for (const [t, b] of Object.entries(before)) {
    const g = games[t];
    const past = now >= Date.parse(b.kickoff), early = !past && g && (g.started || now >= g.kickoff);
    if (past || early) locked.add(t);
    /* it kicked off before its planned time: write that down, so a later run can't open the team again */
    teams[t] = early ? { ...b, kickoff: iso(Math.floor(Math.min(now, g.kickoff) / 1000) * 1000) } : b;
  }
  /* someone who changed teams after his game keeps the row from that game */
  const played = new Set([...locked].flatMap(t => before[t].players.map(p => p[0])));
  for (const [t, g] of Object.entries(games)) {
    if (locked.has(t)) continue;
    if (g.started || now >= g.kickoff) { missed.push(t); continue }
    const mine = rows.filter(r => r.t === t && !played.has(r.id));
    if (!mine.some(r => r.ppr > 0)) continue;   // nothing usable for this team: keep what was saved before
    mine.sort((a, b) => b.ppr - a.ppr || (a.id < b.id ? -1 : 1));
    teams[t] = { opp: g.opp, home: g.home, kickoff: iso(g.kickoff), saved: iso(Math.floor(now / 1000) * 1000), players: mine.map(r => FIELDS.map(f => r[f])) };
  }
  return { file: { season, week, fields: FIELDS, teams }, locked: [...locked], missed };
}

/* one player a line, so a day's changes are easy to read in the history */
export function toText(f) {
  const { teams, ...head } = f;
  return JSON.stringify(head).slice(0, -1) + ',"teams":{\n' + Object.keys(teams).sort().map(t => {
    const { players, ...b } = teams[t];
    return `${JSON.stringify(t)}:${JSON.stringify(b).slice(0, -1)},"players":[\n${players.map(p => JSON.stringify(p)).join(',\n')}]}`;
  }).join(',\n') + '}}\n';
}

/* ---------- the live feeds the page also reads ---------- */

/* The same feed code the site runs (api/live.js, api/proj.js), run here. Without the site's keys it only reads. */
async function ownFeed(name, week) {
  const { default: handler } = await import(`../api/${name}.js`);
  let body; const res = { setHeader() {}, status() { return res }, json(o) { body = o; return res } };
  await handler({ query: { week: String(week) }, headers: {}, url: `/api/${name}?week=${week}` }, res);
  return body;
}
/* if that fails (say, this machine is refused), ask the site */
async function siteFeed(name, week) {
  const r = await fetch(`https://www.trademetric.app/api/${name}?week=${week}`, { signal: AbortSignal.timeout(30e3) });
  if (!r.ok) throw new Error('answer ' + r.status);
  return r.json();
}
const late = (p, ms) => { let id; return Promise.race([p, new Promise((_, no) => { id = setTimeout(() => no(new Error('no answer in time')), ms) })]).finally(() => clearTimeout(id)) };

/* first complete answer, else the first one the page could work with, else stop */
export async function getFeed(name, week, usable, complete, from = [ownFeed, siteFeed]) {
  const part = [], why = [];
  for (const f of from) {
    try { const j = await late(f(name, week), 60e3); if (usable(j)) { if (complete(j)) return j; part.push(j) } else why.push((j && j.error) || 'incomplete') }
    catch (e) { why.push(String((e && e.message) || e).slice(0, 160)) }
  }
  if (part.length) return part[0];
  throw new Error(`the ${name} feed can't be used: ${why.join('; ')}`);
}

export async function run({ root = ROOT, clock = Date.now, from, log = console.log } = {}) {
  const dataText = fs.readFileSync(path.join(root, 'data', 'nfl.json'), 'utf8'), data = JSON.parse(dataText), appjs = fs.readFileSync(path.join(root, 'js', 'app.js'), 'utf8');
  const { week } = data, playing = Object.keys(data.sched || {}).filter(t => data.sched[t][week - 1]);
  if (!(week >= 1 && week <= 18) || playing.length < 16 || !(data.players || []).length) throw new Error('data/nfl.json looks wrong');
  /* a season is named after the year it starts in: January games belong to the year before */
  const day = Object.values(data.kick || {}).map(k => k[1]).filter(Boolean).sort()[0] || '';
  const season = +day.slice(0, 4) - (+day.slice(5, 7) <= 2 ? 1 : 0);
  /* every game of the week has kicked off (or the season is over): nothing can change any more, so don't ask the feeds */
  const planned = Object.values(kickoffs(data, null)).map(g => g.kickoff);
  if (planned.length === playing.length && Math.max(...planned) <= clock()) { log(`Week ${week}: every game has kicked off, nothing left to save`); return null }
  const same = j => !!j && j.season === season && j.week === week;
  const live = await getFeed('live', week, j => same(j) && j.games && playing.filter(t => j.games[t]).length >= playing.length * .9 && Array.isArray(j.injuries) && j.injuries.length > 200, j => Array.isArray(j.notes) && j.notes.length > 0, from);
  const proj = await getFeed('proj', week, j => same(j) && Object.values(j.sources || {}).some(x => x.length > 200), j => Object.values(j.sources).filter(x => x.length > 200).length > 1, from);
  const now = clock();   // read after the data is in, so everything used is from before this moment

  const dir = path.join(root, 'data', 'projections'), out = path.join(dir, `${season}-w${String(week).padStart(2, '0')}.json`);
  const oldText = fs.existsSync(out) ? fs.readFileSync(out, 'utf8') : null, old = oldText ? JSON.parse(oldText) : null;
  if (old && (old.season !== season || old.week !== week)) throw new Error(out + ' is for another week');
  const rows = siteNumbers({ appjs, dataText, live, proj }), { file, locked, missed } = mergeWeek(old, { season, week, games: kickoffs(data, live), rows, now });
  const text = toText(file), n = Object.values(file.teams).reduce((a, b) => a + b.players.length, 0);
  if (!n) throw new Error('no numbers came out');
  if (text !== oldText) { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(out + '.tmp', text); fs.renameSync(out + '.tmp', out) }
  log(`Week ${week}: ${n} players in ${path.relative(root, out)}, ${(text.length / 1024).toFixed(0)} KB${text === oldText ? ', no change' : ''}. Teams already playing or done, left alone: ${locked.length}. Too late to save: ${missed.join(', ') || 'none'}.`);
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  run().then(() => process.exit(0), e => { console.log(`::warning title=Projections not saved::${String((e && e.message) || e).replace(/\s+/g, ' ')}`); process.exit(1) });
