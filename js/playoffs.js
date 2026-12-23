/* ===== Fantasy playoffs =====
   Once the regular season ends, who is still playing comes from the league's own bracket (Sleeper or ESPN), never from a
   guess. The bracket is read with every league sync and kept on S.real.po:
     wk     the NFL week it was read for
     in     teams that made the playoffs
     alive  teams that can still win the title
     champ  the champion, once the final is over
     now    this week's games [[a, b, 'title' or 'other']]  ('other' = consolation and placement games)
     tree   the games that lead to the title: {id:{a,b,w,wks}}, where a and b are a team or {w:id} (that game's winner)
     fin    the id of the final
     long   this week belongs to a round that lasts more than one week
     base   points already scored in earlier weeks of a longer round {team:points}
   Leagues added by hand have no bracket, so the page says so instead of inventing one. Loaded before app.js. */
const poLast = () => Math.max(1, (S.real && S.real.regWeeks) || 14);
const poWeek = () => !!S && WEEK > poLast();                       /* the fantasy regular season is over */
function poNow() { const po = S && S.real && S.real.po; return poWeek() && po && po.wk === WEEK && po.in && po.in.length ? po : null; }

/* who can still win game id, following winners only */
function poCan(tree, x) { if (x == null) return []; if (typeof x === 'string') return [x]; const g = tree[x.w]; if (!g) return []; if (g.w) return [g.w]; return [...poCan(tree, g.a), ...poCan(tree, g.b)]; }
/* the weeks each round is played. type: 0 = one week a round, 1 = two-week final, 2 = every round two weeks (Sleeper) */
function poRounds(first, n, type) { const out = {}; let w = first; for (let r = 1; r <= n; r++) { const k = type === 2 || (type === 1 && r === n) ? 2 : 1; out[r] = Array.from({ length: k }, (_, i) => w + i); w += k; } return out; }
function poBuild(tree, fin, now, base, field) { const seen = new Set(), all = new Set();
  const walk = x => { if (x == null) return; if (typeof x === 'string') { all.add(x); return; } if (seen.has(x.w)) return; seen.add(x.w); const g = tree[x.w]; if (g) { walk(g.a); walk(g.b); } }; walk({ w: fin });
  const F = tree[fin], keep = {}; seen.forEach(id => { if (tree[id]) keep[id] = tree[id]; });
  const cur = Object.values(keep).find(g => !g.w && g.wks.includes(WEEK));
  return { wk: WEEK, in: [...new Set([...all, ...(field || [])])], alive: [...new Set(poCan(keep, { w: fin }))], champ: (F && F.w) || null, now: now || [], tree: keep, fin, long: !!(cur && cur.wks.length > 1), base: base || {} }; }
/* the second week of a two-week round, and we don't have the first week's points: who is ahead isn't known */
const poNoBase = po => po.long && Object.values(po.tree).some(g => !g.w && g.wks.includes(WEEK) && g.wks[0] < WEEK && [g.a, g.b].flatMap(x => poCan(po.tree, x)).some(t => !(t in po.base)));

/* Sleeper: /winners_bracket lists every game: r round, m id, t1 and t2 teams, w winner, t1_from / t2_from {w or l: game}, p 1 = the final */
function poSleeper(B, rid, settings, ms) { if (!Array.isArray(B)) return null; const F = B.find(m => m && m.p === 1); if (!F) return null;
  const st = settings || {}, rounds = poRounds(+st.playoff_week_start || poLast() + 1, Math.max(...B.map(m => +m.r || 1)), +st.playoff_round_type || 0), tree = {};
  const won = {}; B.forEach(m => { won[m.m] = m.w; });
  /* a side that comes from an earlier game points back at it, unless the league re-seeded and put someone else there */
  const side = (t, from) => { if (t && typeof t === 'object') { from = t; t = null; } return from && from.w != null && (!rid[t] || won[from.w] === t) ? { w: String(from.w) } : rid[t] || null; };
  B.forEach(m => { tree[String(m.m)] = { a: side(m.t1, m.t1_from), b: side(m.t2, m.t2_from), w: rid[m.w] || null, wks: rounds[m.r] || [] }; });
  const g = {}; (ms || []).forEach(m => { if (m.matchup_id != null && rid[m.roster_id]) (g[m.matchup_id] = g[m.matchup_id] || []).push(rid[m.roster_id]); });
  /* everyone who made it: every team in a game that isn't for third place or lower */
  const field = B.filter(m => !(m.p > 1) && !(m.t1_from && m.t1_from.l != null) && !(m.t2_from && m.t2_from.l != null)).flatMap(m => [rid[m.t1], rid[m.t2]]).filter(Boolean);
  const po = poBuild(tree, String(F.m), [], null, field), is = (x, t) => { const c = poCan(po.tree, x); return c.length === 1 && c[0] === t; },
    isT = (a, b) => Object.values(po.tree).some(x => x.wks.includes(WEEK) && (is(x.a, a) && is(x.b, b) || is(x.a, b) && is(x.b, a)));
  po.now = Object.values(g).filter(x => x.length === 2).map(([a, b]) => [a, b, isT(a, b) ? 'title' : 'other']); return po.in.length && (po.champ || po.alive.length) ? po : null; }

/* ESPN: playoff games sit in the schedule with playoffTierType WINNERS_BRACKET. Later rounds appear once they are set, so
   the games still to come are drawn here: highest seed left against the lowest. */
function poEspn(d, rid) { const st = (d.settings && d.settings.scheduleSettings) || {}, rw = +st.matchupPeriodCount || poLast(), per = st.matchupPeriods || {}, wksOf = p => (per[p] || [p]).map(Number);
  const S_ = (d.schedule || []).filter(m => m.home && +m.matchupPeriodId > rw), W = S_.filter(m => m.playoffTierType === 'WINNERS_BRACKET'); if (!W.length) return null;
  const seed = {}; (d.teams || []).forEach(t => { if (rid[t.id]) seed[rid[t.id]] = +t.playoffSeed || 99; });
  const tree = {}, ps = [...new Set(W.map(m => +m.matchupPeriodId))].sort((a, b) => a - b), from = {}; let id = 0, open = [], base = {};
  ps.forEach(p => { open = []; W.filter(m => +m.matchupPeriodId === p).forEach(m => { const a = rid[m.home.teamId], b = m.away && rid[m.away.teamId]; if (!a) return;
      if (!b) { open.push(from[a] || a); return; }                                            /* a bye: straight through to the next round */
      const k = 'g' + ++id, w = m.winner === 'HOME' ? a : m.winner === 'AWAY' ? b : null, wks = wksOf(p); tree[k] = { a: from[a] || a, b: from[b] || b, w, wks };
      if (!w && wks.includes(WEEK) && wks[0] < WEEK) { const pts = x => Object.entries(x.pointsByScoringPeriod || {}).reduce((s, [q, v]) => s + (+q < WEEK ? +v || 0 : 0), 0); const need = wks.filter(q => q < WEEK), has = x => need.every(q => x.pointsByScoringPeriod && x.pointsByScoringPeriod[q] != null); if (has(m.home) && has(m.away)) { base[a] = pts(m.home); base[b] = pts(m.away); } }
      if (w) from[w] = { w: k }; open.push({ w: k }); }); });
  /* teams with a bye that ESPN doesn't list as a game: seeds inside the playoffs that aren't in any bracket game yet */
  const listed = new Set(W.flatMap(m => [rid[m.home.teamId], m.away && rid[m.away.teamId]])), spots = +st.playoffTeamCount || 0;
  if (ps.length === 1) Object.entries(seed).forEach(([t, s]) => { if (s <= spots && !listed.has(t)) open.push(t); });
  const best = x => Math.min(...poCan(tree, x).map(t => seed[t] || 99)); let p = ps[ps.length - 1];
  while (open.length > 1) { p++; const o = open.slice().sort((a, b) => best(a) - best(b)), nx = []; while (o.length > 1) { const k = 'g' + ++id; tree[k] = { a: o.shift(), b: o.pop(), w: null, wks: wksOf(p) }; nx.push({ w: k }); } open = nx.concat(o); }
  const fin = open[0] && open[0].w; if (!fin) return null; const po = poBuild(tree, fin, [], base);
  po.now = S_.filter(m => m.away && wksOf(+m.matchupPeriodId).includes(WEEK)).map(m => [rid[m.home.teamId], rid[m.away.teamId], m.playoffTierType === 'WINNERS_BRACKET' ? 'title' : 'other']).filter(x => x[0] && x[1]);
  return po.in.length ? po : null; }
function poSet(R, po) { if (!R) return false; const was = JSON.stringify(R.po || null); if (po) R.po = po; return JSON.stringify(R.po || null) !== was; }

/* our week can move on before the league has closed last week's games. Until it does, nobody knows who is through */
const poWaiting = po => Object.values(po.tree).some(g => !g.w && g.wks.length && Math.max(...g.wks) < WEEK);
/* where a team stands: champ, alive, bye (alive, no game this week), wait (last week's result isn't in), out (knocked
   out), missed, or null when we can't tell */
function poWhere(t) { const po = poNow(); if (!po) return null; if (po.champ) return po.champ === t ? 'champ' : po.in.includes(t) ? 'out' : 'missed';
  if (!po.in.includes(t)) return 'missed'; if (!po.alive.includes(t)) return 'out'; if (po.now.some(g => g.includes(t))) return 'alive'; return poWaiting(po) || Object.values(po.tree).some(g => !g.w && g.wks.includes(WEEK) && [g.a, g.b].some(x => poCan(po.tree, x).includes(t))) ? 'wait' : 'bye'; }
const PO_TXT = { champ: 'Champion', alive: 'Still in', bye: 'Bye this week', wait: 'Waiting for a result', out: 'Knocked out', missed: 'Missed the playoffs' };
/* this week's games for the schedule, so the matchup card, the game plan and News all work in the playoffs. A round that
   lasts two weeks is left out: a one-week score can't say who is winning it. */
const poGames = () => { const po = poNow(); return po && !po.long ? po.now.map(g => [g[0], g[1]]) : []; };
/* your season is finished: the league has a champion, or you're out with no game this week */
function poDone() { const po = poNow(); return !!po && (!!po.champ || (['out', 'missed'].includes(poWhere(S.me)) && !po.now.some(g => g.includes(S.me)))); }
/* one line for a week without an opponent on My Team */
function poNoGame(name) { const po = poNow(), w = po && poWhere(S.me), nm = t => esc((teamById(t) || {}).name || 'The winner');
  if (!poWeek()) return `<p class="empty">You don't have an opponent this week.</p>`;
  if (!po) return `<p class="empty">${S.real && S.real.src ? `The regular season is over. We can't see your league's playoff bracket yet, so check ${S.real.src.type === 'espn' ? 'ESPN' : 'Sleeper'} for this week's games.` : `The regular season is over. This league was added by hand, so we can't see its playoff games.`}</p>`;
  if (w === 'champ') return `<p class="empty"><b>You won the title.</b> The season is over.</p>`;
  if (po.champ) return `<p class="empty">The season is over. ${nm(po.champ)} won the title.</p>`;
  const g = po.now.find(x => x.includes(S.me));
  if (po.long && g) { return `<p class="empty">You're playing ${nm(g[0] === S.me ? g[1] : g[0])} in a ${g[2] === 'title' ? '' : 'consolation '}round that lasts two weeks. Your league's app has the combined score.</p>`; }
  if (w === 'wait') return `<p class="empty">We're waiting for your league to finish last week and post the next games. Your opponent shows up here after that.</p>`;
  if (w === 'bye') return `<p class="empty"><b>You have a bye this week.</b> You're through to the next round.</p>`;
  if (w === 'out') return `<p class="empty">You were knocked out of the playoffs, and you don't have a game this week.</p>`;
  return `<p class="empty">You missed the playoffs, and you don't have a game this week.</p>`; }

/* ===== Certain or not =====
   100% and 0% are only shown when nothing can change them. Everything else reads 99% at most and 1% at least. */
function sureIn(t, extra = 0) { const po = poNow(); if (po) return po.in.includes(t); const c = sureCtx(); if (!c || c.spots >= c.ids.length) return false;
  const mine = c.cur(t) + extra, th = c.ids.filter(x => x !== t && c.cur(x) + c.left(x) >= mine);
  /* a division whose teams all trail us still sends its winner */
  const held = c.divs > 1 ? new Set(c.ids.filter(x => c.div[x] !== c.div[t] && !th.some(y => c.div[y] === c.div[x])).map(x => c.div[x])).size : 0;
  return th.length + held < c.spots; }
function sureOut(t, extra = null) { const po = poNow(); if (po) return !po.in.includes(t); const c = sureCtx(); if (!c) return false; /* extra = wins against opponents; in leagues that also play the league average, those extra wins are still possible on top */
  const max = c.cur(t) + (extra == null ? c.left(t) : extra + c.avgLeft), ahead = c.ids.filter(x => x !== t && c.cur(x) > max);
  return ahead.length >= c.spots && (!(c.divs > 1) || ahead.some(x => c.div[x] === c.div[t])); }
/* only a league read from its platform has real results. A league added by hand plays a made-up schedule: never certain */
function sureCtx() { if (!S.real || !S.real.src) return null; const sim = simulate(); if (!sim) return null; const rec = records(), R = S.real || {}, from = sim.P0 + 1, per = R.perWk || 1, L = {}; schedule();
  return { ids: S.teams.map(T => T.id), spots: sim.P, div: R.div || {}, avgLeft: per > 1 ? Math.max(0, REG_WEEKS - sim.P0) : 0, divs: R.div ? new Set(Object.values(R.div)).size : 0, cur: t => rec[t].w + rec[t].t / 2,
    left: t => t in L ? L[t] : (L[t] = (per > 1 ? Math.max(0, REG_WEEKS - sim.P0) : gamesLeft(t, from)) * per) }; }
/* sure: true = certain yes, false = certain no, undefined = still open */
const pctSure = (x, sure) => sure === true ? '100%' : sure === false ? '0%' : x >= .995 ? '>99%' : x < .005 ? '<1%' : Math.round(x * 100) + '%';
const poOdds = (t, x) => pctSure(x, sureIn(t) ? true : sureOut(t) ? false : undefined);
/* past the first playoff week without a bracket, or while last week's games are still open, we can't know who is through,
   so no title odds are shown */
function titleOdds(t, x) { const w = poWhere(t); if ((!w && WEEK > poLast() + 1) || (w && !['champ', 'out', 'missed'].includes(w) && (poWaiting(poNow()) || poNoBase(poNow())))) return '—'; return pctSure(x, w === 'champ' ? true : w === 'out' || w === 'missed' || (!w && sureOut(t)) ? false : undefined); }
