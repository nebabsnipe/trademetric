/* Checks js/playoffs.js: who is still in, knocked out, on a bye or champion, for Sleeper and ESPN brackets, and that 100%
   and 0% only show when they are certain.  node scripts/test-playoffs.mjs */
import fs from 'node:fs'; import vm from 'node:vm';
const src = fs.readFileSync(new URL('../js/playoffs.js', import.meta.url), 'utf8');
let bad = 0; const eq = (n, a, b) => { const A = JSON.stringify(a), B = JSON.stringify(b); console.log((A === B ? 'ok    ' : 'FAIL  ') + n + (A === B ? '' : `\n        got  ${A}\n        want ${B}`)); if (A !== B) bad++; };
const world = (WEEK, real = {}, extra = {}) => { const c = { WEEK, S: { me: 't1', real: { regWeeks: 14, src: { type: 'sleeper' }, ...real }, teams: Array.from({ length: 12 }, (_, i) => ({ id: 't' + (i + 1), name: 'Team ' + (i + 1) })) }, esc: x => x, REG_WEEKS: 14, teamById: id => ({ id, name: 'Team ' + id.slice(1) }), schedule() {}, ...extra }; vm.createContext(c); vm.runInContext(src + '\n;this.api={poSleeper,poEspn,poSet,poWhere,poNow,poGames,poNoGame,sureIn,sureOut,pctSure,titleOdds,poOdds,poCan,poRounds,poDone}', c); return c; };
const rid = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [i + 1, 't' + (i + 1)])), st = (c, ids) => Object.fromEntries(ids.map(t => [t, c.api.poWhere(t)])), sorted = a => [...a].sort();

/* ---- Sleeper, six teams, seeds 1 and 2 on a bye ---- */
const SB = (o = {}) => [{ r: 1, m: 1, t1: 4, t2: 5, w: null, l: null }, { r: 1, m: 2, t1: 3, t2: 6, w: null, l: null }, { r: 2, m: 3, t1: 1, t2: null, t2_from: { w: 1 }, w: null }, { r: 2, m: 4, t1: 2, t2: null, t2_from: { w: 2 }, w: null },
  { r: 2, m: 5, t1: null, t2: null, t1_from: { l: 1 }, t2_from: { l: 2 }, p: 5 }, { r: 3, m: 6, t1: null, t2: null, t1_from: { w: 3 }, t2_from: { w: 4 }, p: 1 }, { r: 3, m: 7, t1: null, t2: null, t1_from: { l: 3 }, t2_from: { l: 4 }, p: 3 }].map(m => ({ ...m, ...(o[m.m] || {}) }));
const ms = (...p) => p.flatMap(([a, b], i) => [{ roster_id: a, matchup_id: b ? i + 1 : null }, ...(b ? [{ roster_id: b, matchup_id: i + 1 }] : [])]);
{ const c = world(15), po = c.api.poSleeper(SB(), rid, { playoff_week_start: 15 }, ms([4, 5], [3, 6], [1], [2], [7, 8])); c.S.real.po = po;
  eq('Sleeper week 15: the six playoff teams', sorted(po.in), ['t1', 't2', 't3', 't4', 't5', 't6']);
  eq('  byes, games and misses', st(c, ['t1', 't2', 't4', 't7']), { t1: 'bye', t2: 'bye', t4: 'alive', t7: 'missed' });
  eq('  a game outside the bracket is a consolation game', po.now.map(g => g[2]), ['title', 'title', 'other']);
  eq('  bye message', /You have a bye this week/.test(c.api.poNoGame()), true); }
{ const c = world(16), po = c.api.poSleeper(SB({ 1: { w: 5, l: 4 }, 2: { w: 3, l: 6 }, 3: { t2: 5 }, 4: { t2: 3 }, 5: { t1: 4, t2: 6 } }), rid, { playoff_week_start: 15 }, ms([1, 5], [2, 3], [4, 6])); c.S.real.po = po;
  eq('Sleeper week 16: round 1 losers are out, not missed', st(c, ['t1', 't2', 't3', 't4', 't5', 't6', 't9']), { t1: 'alive', t2: 'alive', t3: 'alive', t4: 'out', t5: 'alive', t6: 'out', t9: 'missed' });
  eq('  title games and the fifth place game', po.now.map(g => g[2]), ['title', 'title', 'other']);
  eq('  title odds: 0% only for teams that are out', [c.api.titleOdds('t4', 0), c.api.titleOdds('t1', .001), c.api.titleOdds('t1', .999)], ['0%', '<1%', '>99%']); }
{ const c = world(16), po = c.api.poSleeper(SB({ 1: { w: 5, l: 4 }, 2: { w: 3, l: 6 }, 3: { t1: 1, t2: 3 }, 4: { t1: 2, t2: 5 } }), rid, { playoff_week_start: 15 }, ms([1, 3], [2, 5])); c.S.real.po = po;
  eq('Sleeper re-seeded semifinals: the league\'s real pairings are used', [sorted(po.alive), po.now.map(g => g[2])], [['t1', 't2', 't3', 't5'], ['title', 'title']]); }
{ const c = world(18), po = c.api.poSleeper(SB({ 1: { w: 5, l: 4 }, 2: { w: 3, l: 6 }, 3: { t2: 5, w: 1, l: 5 }, 4: { t2: 3, w: 3, l: 2 }, 6: { t1: 1, t2: 3, w: 1, l: 3 } }), rid, { playoff_week_start: 15 }, []); c.S.real.po = po;
  eq('Sleeper season over: champion and the rest', [po.champ, st(c, ['t1', 't3', 't4', 't9']), c.api.titleOdds('t1', 1)], ['t1', { t1: 'champ', t3: 'out', t4: 'out', t9: 'missed' }, '100%']); }
{ const c = world(16); eq('Sleeper two-week rounds', [c.api.poRounds(15, 2, 2), c.api.poRounds(15, 2, 1), c.api.poRounds(15, 3, 0)], [{ 1: [15, 16], 2: [17, 18] }, { 1: [15], 2: [16, 17] }, { 1: [15], 2: [16], 3: [17] }]);
  c.S.real.po = c.api.poSleeper([{ r: 1, m: 1, t1: 1, t2: 4 }, { r: 1, m: 2, t1: 2, t2: 3 }, { r: 2, m: 3, t1_from: { w: 1 }, t2_from: { w: 2 }, p: 1 }], rid, { playoff_week_start: 15, playoff_round_type: 2 }, ms([1, 4], [2, 3]));
  eq('  a two-week round never becomes a one-week matchup', [c.api.poNow().long, c.api.poGames()], [true, []]); }
{ const c = world(16), B = [{ r: 1, m: 1, t1: 1, t2: 4 }, { r: 1, m: 2, t1: 2, t2: 3 }, { r: 2, m: 3, t1_from: { w: 1 }, t2_from: { w: 2 }, p: 1 }], po = c.api.poSleeper(B, rid, { playoff_week_start: 15, playoff_round_type: 2 }, ms([1, 4], [2, 3], [7, 8])); c.S.real.po = po;
  const before = c.api.titleOdds('t1', .6); Object.assign(po.base, { t1: 90, t4: 80, t2: 70, t3: 75 });
  eq('second week of a two-week round: no odds until the first week\'s points are in', [before, c.api.titleOdds('t1', .6)], ['—', '60%']);
  c.S.me = 't7'; eq('  a consolation game in that round is mentioned', /consolation round that lasts two weeks/.test(c.api.poNoGame()), true); }
{ const c = world(15); eq('Sleeper: no bracket yet', [c.api.poSleeper([], rid, {}, []), c.api.poSleeper(null, rid, {}, []), c.api.poWhere('t1')], [null, null, null]);
  c.S.real.po = { wk: 14, in: ['t1'], alive: ['t1'], now: [], tree: {} }; eq('  a bracket read for another week is not used', c.api.poNow(), null); }

{ const c = world(17), po = c.api.poSleeper(SB({ 1: { w: 5, l: 4 }, 2: { w: 3, l: 6 }, 3: { t2: 5 }, 4: { t2: 3 } }), rid, { playoff_week_start: 15 }, ms([1], [5], [2], [3])); c.S.real.po = po;
  eq('between rounds: last week not closed yet, so nobody is told they have a bye', [st(c, ['t1', 't5', 't4']), c.api.titleOdds('t1', 1), c.api.titleOdds('t4', 0)], [{ t1: 'wait', t5: 'wait', t4: 'out' }, '—', '0%']);
  eq('  and the card says so', /waiting for your league to finish/.test(c.api.poNoGame()), true); }
{ const c = world(15), po = c.api.poSleeper([{ r: 1, m: 1, t1: 1, t2: 4 }, { r: 1, m: 2, t1: 2, t2: 3 }, { r: 2, m: 3, t1: { w: 1 }, t2: { w: 2 }, p: 1 }], rid, { playoff_week_start: 15 }, ms([1, 4], [2, 3])); 
  eq('Sleeper: places written inside t1 and t2 are read too', sorted(po.alive), ['t1', 't2', 't3', 't4']);
  eq('Sleeper: a bracket nobody can win is treated as unreadable', c.api.poSleeper([{ r: 1, m: 3, t1: null, t2: null, p: 1 }], rid, {}, []), null); }
{ const c = world(17); c.S.real.po = c.api.poSleeper(SB({ 1: { w: 5, l: 4 }, 2: { w: 3, l: 6 }, 3: { t2: 5, w: 1, l: 5 }, 4: { t2: 3, w: 2, l: 3 } }), rid, { playoff_week_start: 15 }, ms([1, 2])); 
  eq('your season is done only when you are out with no game', [c.api.poDone(), (c.S.me = 't5', c.api.poDone())], [false, true]); }

/* ---- ESPN ---- */
const g = (p, a, b, winner = 'UNDECIDED', tier = 'WINNERS_BRACKET', pts) => ({ matchupPeriodId: p, home: { teamId: a, ...(pts ? { pointsByScoringPeriod: pts[0] } : {}) }, ...(b ? { away: { teamId: b, ...(pts ? { pointsByScoringPeriod: pts[1] } : {}) } } : {}), winner, playoffTierType: tier });
const ED = (schedule, o = {}) => ({ settings: { scheduleSettings: { matchupPeriodCount: 14, playoffTeamCount: 6, ...o } }, teams: Array.from({ length: 12 }, (_, i) => ({ id: i + 1, playoffSeed: i + 1 })), schedule: [g(14, 1, 2, 'HOME', 'NONE'), ...schedule] });
{ const c = world(15), po = c.api.poEspn(ED([g(15, 1, null), g(15, 2, null), g(15, 3, 6), g(15, 4, 5), g(15, 7, 8, 'UNDECIDED', 'LOSERS_CONSOLATION_LADDER')]), rid); c.S.real.po = po;
  eq('ESPN week 15, byes listed as one-team games', [sorted(po.in), st(c, ['t1', 't3', 't7'])], [['t1', 't2', 't3', 't4', 't5', 't6'], { t1: 'bye', t3: 'alive', t7: 'missed' }]);
  eq('  consolation game', po.now.filter(x => x[2] === 'other').length, 1); }
{ const c = world(15), po = c.api.poEspn(ED([g(15, 3, 6), g(15, 4, 5)]), rid); c.S.real.po = po;
  eq('ESPN week 15, byes not listed at all', st(c, ['t1', 't2', 't3', 't7']), { t1: 'bye', t2: 'bye', t3: 'alive', t7: 'missed' }); }
{ const c = world(16), po = c.api.poEspn(ED([g(15, 1, null), g(15, 2, null), g(15, 3, 6, 'AWAY'), g(15, 4, 5, 'HOME'), g(16, 1, 6), g(16, 2, 4), g(16, 3, 5, 'UNDECIDED', 'WINNERS_CONSOLATION_LADDER')]), rid); c.S.real.po = po;
  eq('ESPN week 16: losers are out', st(c, ['t1', 't3', 't5', 't6', 't8']), { t1: 'alive', t3: 'out', t5: 'out', t6: 'alive', t8: 'missed' });
  eq('  exactly one final can still be reached', [sorted(po.alive), po.tree[po.fin].wks], [['t1', 't2', 't4', 't6'], [17]]); }
{ const c = world(16), po = c.api.poEspn(ED([g(15, 1, null), g(15, 2, null), g(15, 3, 6, 'AWAY'), g(15, 4, 5, 'HOME')]), rid); c.S.real.po = po;
  eq('ESPN: last week closed but the next games not posted yet: waiting, not a bye', st(c, ['t1', 't2', 't4', 't6', 't3']), { t1: 'wait', t2: 'wait', t4: 'wait', t6: 'wait', t3: 'out' }); }
{ const c = world(18), po = c.api.poEspn(ED([g(15, 3, 6, 'AWAY'), g(15, 4, 5, 'HOME'), g(16, 1, 6, 'HOME'), g(16, 2, 4, 'AWAY'), g(17, 1, 4, 'AWAY')]), rid); c.S.real.po = po;
  eq('ESPN season over', [po.champ, st(c, ['t1', 't4', 't9'])], ['t4', { t1: 'out', t4: 'champ', t9: 'missed' }]); }
{ const c = world(16), po = c.api.poEspn(ED([g(15, 1, 4, 'UNDECIDED', 'WINNERS_BRACKET', [{ 15: 120.5 }, { 15: 90 }]), g(15, 2, 3, 'UNDECIDED', 'WINNERS_BRACKET', [{ 15: 80 }, { 15: 81 }])], { playoffTeamCount: 4, matchupPeriods: { 15: [15, 16], 16: [17, 18] } }), rid); c.S.real.po = po;
  eq('ESPN two-week round keeps the first week\'s points', [po.long, po.base.t1, po.base.t4, po.tree[po.fin].wks], [true, 120.5, 90, [17, 18]]); }
{ const c = world(16), mk = p => c.api.poEspn(ED([g(15, 1, 4, 'UNDECIDED', 'WINNERS_BRACKET', p), g(15, 2, 3, 'UNDECIDED', 'WINNERS_BRACKET', [{ 15: 0 }, { 15: 81 }])], { playoffTeamCount: 4, matchupPeriods: { 15: [15, 16], 16: [17, 18] } }), rid);
  c.S.real.po = mk([{}, { 16: 12 }]); const a = c.api.titleOdds('t1', .6); c.S.real.po = mk([{ 15: 0 }, { 15: 90 }]);
  eq('ESPN two-week round: no odds without the first week\'s points, and a real zero counts', [a, c.api.titleOdds('t1', .6)], ['—', '60%']); }
{ const c = world(15); eq('ESPN: bracket not posted yet', c.api.poEspn(ED([]), rid), null); }

/* ---- certain or not ---- */
const sure = (w, left, spots, real = {}) => { const rec = Object.fromEntries(w.map((x, i) => ['t' + (i + 1), { w: x, l: 0, t: 0, pf: 0 }])), c = world(12, real, { simulate: () => ({ P: spots, P0: 11 }), records: () => rec, gamesLeft: () => left }); c.S.teams = w.map((_, i) => ({ id: 't' + (i + 1), name: 'T' })); return c.api; };
eq('certain in: too few teams can still tie or pass', sure([11, 7, 7, 7, 6, 6, 6, 5], 3, 4).sureIn('t1'), true);
eq('not certain: enough teams can still tie', sure([10, 7, 7, 7, 7, 6, 6, 5], 3, 4).sureIn('t1'), false);
eq('certain out: enough teams already have more wins than possible', [sure([9, 9, 9, 9, 2, 5], 3, 4).sureOut('t5'), sure([9, 9, 9, 5, 2, 5], 3, 4).sureOut('t5')], [true, false]);
{ const div = { t1: 1, t2: 1, t3: 1, t4: 2, t5: 2, t6: 2 };
  eq('divisions: a spot is held for the other division\'s winner', [sure([9, 6, 6, 1, 1, 1], 3, 3).sureIn('t1'), sure([9, 6, 6, 1, 1, 1], 3, 3, { div }).sureIn('t1')], [true, false]);
  eq('divisions: safe without them, not with them', [sure([9, 6, 5, 1, 1, 1], 3, 2).sureIn('t1'), sure([9, 6, 5, 1, 1, 1], 3, 2, { div }).sureIn('t1')], [true, false]);
  eq('divisions: a team that can still win its division is not out', [sure([9, 9, 9, 2, 3, 3], 3, 2).sureOut('t4'), sure([9, 9, 9, 2, 3, 3], 3, 2, { div }).sureOut('t4')], [true, false]); }
{ const a = sure([9, 5, 5, 5], 0, 2); eq('percent text', [a.pctSure(1), a.pctSure(.9951), a.pctSure(.994), a.pctSure(0), a.pctSure(.0049), a.pctSure(.005), a.pctSure(1, true), a.pctSure(.2, false)], ['>99%', '>99%', '99%', '<1%', '<1%', '1%', '100%', '0%']); }
{ const a = sure([6, 10, 10, 10, 10, 3], 3, 4, { perWk: 2 }); eq('leagues that also play the league average: the extra win can still save you', [a.sureOut('t1', 1), a.sureOut('t1', 0), a.sureOut('t6')], [false, true, true]); }
{ const a = sure([11, 7, 7, 7, 6, 6, 6, 5], 3, 4, { src: null }); eq('a league added by hand is never certain', [a.sureIn('t1'), a.sureOut('t8')], [false, false]); }
eq('a league where everyone makes it: never called certain from bad settings', sure([5, 5], 3, 2).sureIn('t1'), false);
console.log(bad ? `\n${bad} FAILED` : '\nAll passed'); process.exit(bad ? 1 : 0);
