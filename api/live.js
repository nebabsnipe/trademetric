// Live game-day data: scores and game clocks (ESPN), player stats so far (Sleeper)
// and the latest injury designations (Sleeper). Cached at Vercel's edge so every
// visitor shares one fetch per 2-minute window (5 minutes when no game is on).
// Also carries the current betting lines (DraftKings via ESPN) and ESPN's injury notes,
// which include practice participation through the week.

import { sharedOn, statusTrack, statusLog, kvGet, kvPut } from './_shared.js';
import { withSentry } from './_sentry.js';

const TEAM = { WSH: 'WAS', LA: 'LAR', JAC: 'JAX' };
const fix = t => TEAM[t] || t;
const INJ = { Questionable: 'Q', Doubtful: 'D', Out: 'O', IR: 'IR', PUP: 'PUP', Sus: 'SUS', NA: 'O', DNR: '' };

async function j(url) {
  const r = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': 'TradeMetric/1.0' } });
  if (!r.ok) throw new Error(url + ' ' + r.status);
  return r.json();
}

let injCache = { at: 0, data: null };
export async function injuries() {
  if (injCache.data && Date.now() - injCache.at < 5 * 60e3) return injCache.data;
  const all = await j('https://api.sleeper.app/v1/players/nfl');
  const out = [];
  for (const p of Object.values(all)) {
    if (!['QB', 'RB', 'WR', 'TE', 'K'].includes(p.position) || !p.team) continue;
    let st = p.injury_status ? (INJ[p.injury_status] ?? '') : '';
    if (!st && p.status === 'Injured Reserve') st = 'IR';
    // healthy players inside the top 800, and every player with a designation whatever his rank
    // (Sleeper ranks long-term IR players near the bottom), so a player missing from this list is healthy
    if (!st && !(p.search_rank > 0 && p.search_rank <= 800)) continue;
    out.push([p.full_name || `${p.first_name} ${p.last_name}`, fix(p.team), st, st ? (p.injury_body_part || '') : '', p.number != null && p.number !== '' ? +p.number : null]);
  }
  injCache = { at: Date.now(), data: out };
  return out;
}

const SEASON_OVER = /season[- ]ending|out for the (?:rest of the |remainder of the )?season|(?:miss|sidelined for|done for) the (?:rest|remainder) of the (?:\d{4} )?season|done for the (?:\d{4} )?season/i;

/* ESPN injury notes (Rotowire-style), with practice participation through the week */
let noteCache = { at: 0, data: null };
export async function notes() {
  if (noteCache.data && Date.now() - noteCache.at < 60e3) return noteCache.data;
  const d = await j('https://site.api.espn.com/apis/site/v2/sports/football/nfl/injuries');
  const out = [];
  for (const t of d.injuries || []) for (const x of t.injuries || []) {
    const a = x.athlete || {}, pos = a.position && a.position.abbreviation;
    if (pos && !['QB', 'RB', 'WR', 'TE', 'K', 'FB'].includes(pos)) continue;
    const team = fix((a.team && a.team.abbreviation) || '');
    const d = x.details || {}, said = `${x.shortComment || ''} ${x.longComment || ''}`;
    // ret: ESPN's expected return date. se: the note says he's done for the year.
    out.push({ n: a.displayName, t: team, st: x.status || '', at: x.date || null, note: String(x.shortComment || '').slice(0, 300), type: d.type || d.location || '',
      ret: d.returnDate || null, fs: (d.fantasyStatus && d.fantasyStatus.abbreviation) || '', se: SEASON_OVER.test(said) });
  }
  noteCache = { at: Date.now(), data: out };
  return out;
}

/* Injury status history, kept on the server (see api/_shared.js): record what changed since the last look, then
   hand back the last 8 days of changes. Costs two or three quick database calls, at most once every 90 seconds. */
export const ESPN_ST = s => { s = String(s || '').toLowerCase(); return /injured reserve|^ir$/.test(s) ? 'IR' : /physically unable|pup/.test(s) ? 'PUP' : /suspen/.test(s) ? 'SUS' : /^out$/.test(s) ? 'O' : /doubtful/.test(s) ? 'D' : /questionable|day-to-day/.test(s) ? 'Q' : ''; };
let logCache = { at: 0, data: null };
async function injuryLog(inj, note) {
  if (!sharedOn()) return null;
  if (logCache.data && Date.now() - logCache.at < 90e3) return logCache.data;
  try {
    await Promise.all([
      inj ? statusTrack('sleeper', inj) : null,
      note ? statusTrack('espn', note.map(x => [x.n, x.t, ESPN_ST(x.st), x.type || ''])) : null,
    ]);
    const log = await statusLog(8);
    if (log) logCache = { at: Date.now(), data: log };
    return log;
  } catch { return null; }
}

function oddsOf(c) {
  const o = (c.odds || []).find(x => x && x.overUnder != null) || (c.odds || [])[0];
  if (!o || o.overUnder == null) return null;
  const home = (c.competitors || []).find(x => x.homeAway === 'home'), away = (c.competitors || []).find(x => x.homeAway === 'away');
  if (!home || !away) return null;
  const sp = Math.abs(+o.spread || 0), favAbbr = fix(String(o.details || '').split(' ')[0]);
  const homeFav = o.homeTeamOdds && o.homeTeamOdds.favorite != null ? !!o.homeTeamOdds.favorite : favAbbr === fix(home.team && home.team.abbreviation);
  const total = +o.overUnder;
  // implied points: half the total, plus or minus half the spread
  const h = total / 2 + (homeFav ? sp : -sp) / 2;
  return { [fix(home.team.abbreviation)]: +h.toFixed(1), [fix(away.team.abbreviation)]: +(total - h).toFixed(1), total, line: o.details || '' };
}

/* When the week's last game ended, once every game is final (otherwise null). The page keeps showing the finished
   week (your matchup and final scores) for an hour after this before it moves on to the next week.
   The first server to see the week finished saves the time, so every visitor and device gets the same one. Without
   the shared store, or when nobody was looking as the game ended, it is worked out from the last kickoff instead. */
const HR = 3600e3, doneCache = {};
export async function weekDone(season, week, games, now = Date.now()) {
  const gs = Object.values(games || {});
  if (!gs.length || !gs.every(g => g.state === 'post')) return null;
  const last = Math.max(...gs.map(g => Date.parse(g.start)).filter(Boolean));
  if (!isFinite(last)) return null;
  const key = `weekdone:${season}:${week}`;
  if (doneCache[key]) return doneCache[key];
  let at = null, saved = false;
  if (sharedOn()) {
    try {
      const r = await kvGet(key);
      if (r && r.value && +r.value.at) { at = +r.value.at; saved = true; }
      else if (r && now < last + 4.5 * HR) { at = now; saved = !!(await kvPut(key, { at }, null)); }
    } catch {}
  }
  // a game runs about three and a half hours; a saved time far from that is not trusted
  at = at ? Math.min(Math.max(at, last + 2.5 * HR), last + 4.5 * HR) : last + 3.5 * HR;
  if (saved || now > last + 4.5 * HR) doneCache[key] = at;   // settled: no need to ask the store again
  return at;
}

function gameInfo(board) {
  const events = (board && (board.events || (board.leagues && board.leagues[0] && board.leagues[0].events))) || [];
  const games = {};
  for (const ev of events) {
    const c = ev.competitions && ev.competitions[0];
    if (!c) continue;
    const st = (ev.status && ev.status.type) || {};
    const state = st.state || 'pre';                       // pre | in | post
    const period = (ev.status && ev.status.period) || 0;
    const clock = (ev.status && ev.status.displayClock) || '0:00';
    const [m, s] = clock.split(':').map(Number);
    const elapsed = state === 'post' ? 60 : state === 'pre' ? 0 : Math.min(60, (period - 1) * 15 + (15 - ((m || 0) + (s || 0) / 60)));
    const rem = state === 'post' ? 0 : state === 'pre' ? 1 : Math.max(0, 1 - elapsed / 60);
    let odds = null; try { odds = oddsOf(c); } catch {}
    const teams = (c.competitors || []).map(x => ({ t: fix(x.team && x.team.abbreviation), score: +x.score || 0, home: x.homeAway === 'home' }));
    for (const a of teams) {
      const b = teams.find(x => x !== a) || {};
      games[a.t] = { id: String(ev.id), state, rem: +rem.toFixed(3), detail: st.shortDetail || st.detail || '', start: ev.date, score: a.score, opp: b.t, oppScore: b.score || 0, home: a.home, implied: odds ? odds[a.t] ?? null : null, total: odds ? odds.total : null, line: odds ? odds.line : '' };
    }
  }
  return games;
}

function statLine(s, pos) {
  const n = k => +s[k] || 0;
  if (pos === 'K') return {
    k39: n('fgm_0_19') + n('fgm_20_29') + n('fgm_30_39'), k49: n('fgm_40_49'), k50: n('fgm_50p') || (n('fgm_50_59') + n('fgm_60p')),
    kmiss: n('fgmiss'), xpm: n('xpm'), xpmiss: n('xpmiss'),
  };
  if (pos === 'DEF') return {
    dsk: n('def_sack') || n('sack'), dint: n('def_int') || n('int'), dfr: n('def_fum_rec') || n('fum_rec'),
    dtd: n('def_td') + n('def_st_td') + n('st_td'), dsf: n('def_safe') || n('safe'), pa: n('pts_allow'),
  };
  return {
    cmp: n('pass_cmp'), pyd: n('pass_yd'), ptd: n('pass_td'), int: n('pass_int'),
    ratt: n('rush_att'), ryd: n('rush_yd'), rtd: n('rush_td'),
    tgt: n('rec_tgt'), rec: n('rec'), recyd: n('rec_yd'), rectd: n('rec_td'), fl: n('fum_lost'),
  };
}

async function handler(req, res) {
  try {
    const state = await j('https://api.sleeper.app/v1/state/nfl');
    const season = +state.season;
    let week = parseInt((req.query && req.query.week) || state.week, 10);
    if (!(week >= 1 && week <= 18)) week = state.week;
    const pos = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'].map(p => 'position[]=' + p).join('&');
    const [stats, board, inj, note] = await Promise.all([
      j(`https://api.sleeper.com/stats/nfl/${season}/${week}?season_type=regular&${pos}`).catch(() => []),
      j(`https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?seasontype=2&week=${week}&dates=${season}`).catch(() => null),
      injuries().catch(() => null),
      notes().catch(() => null),
    ]);
    const games = gameInfo(board);
    const players = [];
    for (const x of Array.isArray(stats) ? stats : []) {
      const p = x.player || {}, s = x.stats || {};
      const ps = p.position || (x.player_id && /^[A-Z]{2,3}$/.test(x.player_id) ? 'DEF' : null);
      if (!ps || !Object.keys(s).length) continue;
      const team = fix(x.team || p.team || (ps === 'DEF' ? x.player_id : ''));
      players.push({ n: ps === 'DEF' ? null : `${p.first_name || ''} ${p.last_name || ''}`.trim(), pos: ps === 'DEF' ? 'DST' : ps, t: team, s: statLine(s, ps), ppr: +s.pts_ppr || 0 });
    }
    const live = Object.values(games).some(g => g.state === 'in');
    const injLog = await injuryLog(inj, note);
    const doneAt = await weekDone(season, week, games);
    // The page adds a time bucket to the URL (&b=...): 15 seconds while games are on, 1 minute otherwise,
    // so a cached copy is never older than that and every visitor shares the same copy.
    res.setHeader('Cache-Control', `public, max-age=0, s-maxage=${live ? 15 : 60}`);
    return res.status(200).json({ season, week, nflWeek: state.week, updated: new Date().toISOString(), live, games, ...(doneAt ? { doneAt } : {}), players, injuries: inj, injAll: !!inj, notes: note, ...(injLog ? { injLog } : {}) });
  } catch (e) {
    res.setHeader('Cache-Control', 'public, s-maxage=60');
    return res.status(502).json({ error: 'Live data unavailable' });
  }
}

export default withSentry(handler, 'live');
