/* TradeMetric Season Recap: the slideshow player.
   The player (timing, animation restarts, navigation) is the approved reference's, unchanged;
   the cards are filled from /api/recap. Open as /recap?league=<id>&year=<yyyy>
   (or /recap/<id>/<yyyy>); with no league it uses the signed-in user's current ESPN league. */
(function () {
  var SUPA_URL = 'https://rltmfnmgbfgecbaevfvc.supabase.co', SUPA_KEY = 'sb_publishable_AFX79aKgqorAx3zgOyKatw_o_3_ERWG';
  var root = document.getElementById('rc-root');
  var stage = document.getElementById('rc-stage');
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var AUTOPLAY = !reduce;
  var QS = new URLSearchParams(location.search);
  var REEL = QS.has('reel');            // the designed preview on the site's Recap tab: js/recap-reel.js moves this page's cards around like a short video
  var TAB = QS.has('tab');              // the live clip in the Recap tab's frame (js/recap-tab.js): plays the cards in order once, keeps its top bar, and takes orders from the site
  var STILL = TAB && QS.has('still');   // the clip has already played by itself since this person signed in: open on a finished card and stay there
  var MINI = QS.get('mini');            // a side card's small preview on the Recap tab: one card (by key), still on its finished frame until the site asks it to play once
  var SHOT = QS.get('shot');            // Save card (js/recap-save.js): one card (by key) on its finished frame, off screen, with no top bar and a small footer, ready to be turned into an image
  var DEMO = QS.has('demo') || REEL || TAB || !!MINI || !!SHOT;    // a silent preview in a small frame: plays by itself, nothing in it can be pressed
  var held = false, jumped = false, miniOn = false;   // Recap tab: the site holds the clip while it cannot be seen; a card it jumped to restarts on play; a side preview is playing once
  var SPEED = 1;                        // the reel plays some cards faster than normal
  var EMBED = QS.has('embed') || DEMO;  // shown on top of the site, in a frame
  var side = document.getElementById('rc-side');
  var TITLES = { leagueTrades: 'League trades', myTrades: 'Your trades', best: 'Best trade', worst: 'Worst trade', defining: 'Defining trade', fleece: 'Biggest fleece',
    waivers: 'Waiver wire', timelapse: 'Season timelapse', bestWeeks: 'Best weeks', beatdown: 'Biggest beatdown', clutch: 'Clutch', share: 'Your recap card' };
  // the small preview plays by itself and loops; with "reduce motion" on it stays still on the first card.
  // It has no buttons, card counter or TM mark (only the progress bars along the top): nothing in it can be pressed.
  if (TAB) {   // the Recap tab's clip keeps its bar; the TM mark makes room for the site's league label, and a tap anywhere on the card pauses
    var tm = one('a.rc-k[href="/"]'); if (tm) tm.style.visibility = 'hidden';
    all('[data-act="prev"],[data-act="next"]').forEach(function (el) { if (el.style.position === 'absolute') el.setAttribute('data-act', 'togglePause'); });
  }
  else if (DEMO && !REEL) { all('[data-act]').forEach(function (el) { el.style.visibility = 'hidden'; }); var dc = one('[data-v="counter"]'); if (dc) dc.parentNode.style.visibility = 'hidden'; var dm = one('a.rc-k[href="/"]'); if (dm) dm.style.visibility = 'hidden'; }

  // Every possible card, in order. `on` decides whether this recap has real data for it.
  var ALL = [
    { key: 'leagueTrades', flag: 's1', dur: 5000, glow: ['#7c3aed', '#2563eb'], bg: 'bgAurora' },
    { key: 'myTrades', flag: 's2', dur: 6500, glow: ['#f59e0b', '#7c3aed'], bg: 'bgAurora' },
    { key: 'best', flag: 's3', dur: 7500, glow: ['#22c55e', '#22c55e'], bg: 'bgGrid' },
    { key: 'worst', flag: 's4', dur: 7500, glow: ['#ef4444', '#ef4444'], bg: 'bgGrid' },
    { key: 'defining', flag: 's5', dur: 7000, glow: ['#f59e0b', '#f59e0b'], bg: 'bgGrid' },
    { key: 'fleece', flag: 's6', dur: 7500, glow: ['#ef4444', '#f59e0b'], bg: 'bgGrid' },
    { key: 'waivers', flag: 's7', dur: 10000, glow: ['#22c55e', '#0ea5e9'], bg: 'bgGrid' },
    { key: 'timelapse', flag: 's8', dur: 10000, glow: ['#8b5cf6', '#8b5cf6'], bg: null },
    { key: 'bestWeeks', flag: 's9', dur: 7500, glow: ['rgba(245,158,11,.35)', '#f59e0b'], bg: 'bgStadium' },
    { key: 'beatdown', flag: 'sBeat', dur: 6500, glow: ['rgba(239,68,68,.4)', '#ef4444'], bg: 'bgStadium' },
    { key: 'clutch', flag: 's10', dur: 7000, glow: ['rgba(34,197,94,.3)', '#22c55e'], bg: 'bgStadium' },
    { key: 'share', flag: 's11', dur: 999999, glow: ['#7c3aed', '#7c3aed'], bg: 'bgAurora' }
  ];
  var CARDS = [], LAST = 0, D = null;
  var st = { card: 0, elapsed: 0, paused: false };
  var toastTimer = null, lastCallKey = null, last = 0, running = false;
  var COUNTS = {}, RACE = null, barRows = [], segEls = [], sideEls = [], seen = -1;
  var LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  // Save card: the round button in the top bar. It stays dim until the card on screen has finished animating.
  var COUNT_OF = { leagueTrades: 'n1', myTrades: 'n2', waivers: 'n7', bestWeeks: 'n9', beatdown: 'nBeat' };
  var saveBtn = root.querySelector('[data-act="saveCard"]'), saving = false, waiting = null, doneAt = 0, sToastT = null, sHideT = null, sDoneT = null;

  // ---------- tiny DOM helpers (from the reference; list values are now escaped) ----------
  function all(sel) { return Array.prototype.slice.call(root.querySelectorAll(sel)); }
  function one(sel) { return root.querySelector(sel); }
  function setV(name, val) { all('[data-v="' + name + '"]').forEach(function (el) { val = String(val); if (el.textContent !== val) el.textContent = val; }); }
  function setIf(name, on) { all('[data-if="' + name + '"]').forEach(function (el) { if (el.hidden === on) el.hidden = !on; }); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function renderList(name, items) {
    var tpl = root.querySelector('template[data-for="' + name + '"]');
    var box = tpl.nextElementSibling;
    var html = tpl.innerHTML;
    box.innerHTML = items.map(function (it) {
      return html.replace(/\{\{\s*\w+\.(\w+)\s*\}\}/g, function (m, k) { return esc(it[k]); });
    }).join('');
    return Array.prototype.slice.call(box.children);
  }

  // ---------- maths ----------
  function ord(n) { var s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
  function ease(e, d) { if (reduce) return 1; var x = Math.min(1, Math.max(0, e / d)); return 1 - Math.pow(1 - x, 3); }
  function f1(x) { return (Math.round(x * 10) / 10).toFixed(1); }
  function rec(r) { return r.wins + '–' + r.losses; }
  function cap(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); }
  function lastName(n) { var w = String(n || '').split(' ').filter(function (x) { return !/^(jr\.?|sr\.?|ii|iii|iv|v)$/i.test(x); }); return w.length > 1 ? w[w.length - 1] : (w[0] || ''); }
  function dCls(i) { return 'rc-d' + Math.min(8, Math.max(1, i)); }

  // Grade colours: A and B green, C gold, D and F red
  function gradeTone(g) { g = String(g || ''); return /^[AB]/.test(g) ? ['#4ade80', '74,222,128'] : /^C/.test(g) ? ['#fbbf24', '251,191,36'] : ['#f87171', '248,113,113']; }
  function setStamp(key, grade, big) {
    var el = one('[data-stamp="' + key + '"]'); if (!el) return;
    var t = gradeTone(grade), span = el.firstElementChild;
    span.textContent = grade;
    span.style.color = t[0];
    el.style.borderColor = t[0];
    if (big) {
      span.style.fontSize = grade.length > 1 ? '64px' : '72px';
      el.style.boxShadow = '0 0 40px rgba(' + t[1] + ',.35), inset 0 0 22px rgba(' + t[1] + ',.18)';
    } else el.style.boxShadow = '0 0 ' + (key === 'mgr' ? 22 : 26) + 'px rgba(' + t[1] + ',.3)';
  }

  // ---------- team colors (primary, trim, text), for the team badge beside each player ----------
  var TC = { ARI: ['#97233F', '#FFB612', '#fff'], ATL: ['#A71930', '#000000', '#fff'], BAL: ['#241773', '#9E7C0C', '#fff'], BUF: ['#00338D', '#C60C30', '#fff'], CAR: ['#0085CA', '#101820', '#fff'], CHI: ['#0B162A', '#C83803', '#fff'],
    CIN: ['#FB4F14', '#000000', '#fff'], CLE: ['#311D00', '#FF3C00', '#fff'], DAL: ['#003594', '#869397', '#fff'], DEN: ['#FB4F14', '#002244', '#fff'], DET: ['#0076B6', '#B0B7BC', '#fff'], GB: ['#203731', '#FFB612', '#fff'],
    HOU: ['#03202F', '#A71930', '#fff'], IND: ['#002C5F', '#A2AAAD', '#fff'], JAX: ['#006778', '#D7A22A', '#fff'], KC: ['#E31837', '#FFB81C', '#fff'], LV: ['#000000', '#A5ACAF', '#fff'], LAC: ['#0080C6', '#FFC20E', '#fff'],
    LAR: ['#003594', '#FFA300', '#fff'], MIA: ['#008E97', '#FC4C02', '#fff'], MIN: ['#4F2683', '#FFC62F', '#fff'], NE: ['#002244', '#C60C30', '#fff'], NO: ['#D3BC8D', '#101820', '#101820'], NYG: ['#0B2265', '#A71930', '#fff'],
    NYJ: ['#125740', '#000000', '#fff'], PHI: ['#004C54', '#A5ACAF', '#fff'], PIT: ['#FFB612', '#101820', '#101820'], SF: ['#AA0000', '#B3995D', '#fff'], SEA: ['#002244', '#69BE28', '#fff'], TB: ['#D50A0A', '#34302B', '#fff'],
    TEN: ['#0C2340', '#4B92DB', '#fff'], WAS: ['#5A1414', '#FFB612', '#fff'] };
  var TC_ALT = { WSH: 'WAS', JAC: 'JAX', OAK: 'LV', LA: 'LAR', SD: 'LAC', STL: 'LAR' };
  // adds the badge values (team, c1, c2, ct) to a list item; players with no team get a plain grey "FA"
  function tb(o, team) {
    var t = String(team || '').toUpperCase(); t = TC_ALT[t] || t;
    var c = TC[t] || ['#3a3f47', '#8a919c', '#fff'];
    o.team = TC[t] ? t : 'FA'; o.c1 = c[0]; o.c2 = c[1]; o.ct = c[2]; return o;
  }

  // ---------- fill the cards from the API ----------
  function chips(list, start) { return list.map(function (p, i) { return tb({ pos: p.pos, name: p.name, ppw: f1(p.ptsPerWeekAfter), d: dCls(start + i) }, p.team); }); }
  function tradeChips(t, key) {
    renderList(key + 'Gave', chips(t.gave, 2));
    var gl = one('[data-dl="' + key + 'GotLbl"]');
    gl.className = 'rc-lbl rc-fu ' + dCls(2 + t.gave.length);
    renderList(key + 'Got', chips(t.got, 2 + t.gave.length));
    one('[data-tight="' + key + '"]').classList.toggle('rc-tight', t.gave.length + t.got.length > 4);
  }

  function fill(R) {
    var T = R.trades, me = R.me.teamId, yr = R.league.year, done = R.league.seasonComplete;
    var flags = R.cards || {};
    CARDS = ALL.filter(function (c) { return c.key === 'share' || flags[c.key]; });
    LAST = CARDS.length - 1;
    setV('year', yr);

    // 1 + 2: trade volume
    COUNTS.n1 = [T.leagueTotal, 300, 1800, 0];
    COUNTS.n2 = [T.mine, 500, 900, 0];
    setV('tradesWord', T.leagueTotal === 1 ? 'trade' : 'trades');
    setV('s1Sub', R.league.teamCount + ' managers. ' + R.league.weeksPlayed + ' weeks. Every deal run through the TradeMetric grade.');
    // podium in awards order: 2nd, 1st, 3rd
    var pod = T.podium || [], slots = [1, 0, 2];
    var STEP = [
      { h: 170, bg: 'linear-gradient(#78350f,#3b1d07)', bt: '2px solid #fbbf24', fs: 48, nc: '#fde68a', pt: 10, dIn: 'rc-d6', dRise: 'rc-d5' },
      { h: 120, bg: 'linear-gradient(#3f3f46,#27272a)', bt: '0', fs: 40, nc: '#d4d4d8', pt: 10, dIn: 'rc-d5', dRise: 'rc-d4' },
      { h: 88, bg: 'linear-gradient(#3f3f46,#27272a)', bt: '0', fs: 36, nc: '#d4d4d8', pt: 8, dIn: 'rc-d4', dRise: 'rc-d3' }
    ];
    renderList('podium', slots.map(function (i) {
      var p = pod[i], s = STEP[i];
      if (!p) return { vis: 'hidden', h: s.h, place: '', crown: 'none' };
      var mine = p.isMine, first = i === 0;
      // "you" on 2nd or 3rd keeps the reference's purple step
      var bg = mine && !first ? 'linear-gradient(#312e81,#1e1b4b)' : s.bg, nc = mine && !first ? '#c4b5fd' : s.nc;
      return { vis: 'visible', dIn: s.dIn, dRise: s.dRise, crown: first ? 'block' : 'none',
        av: first ? 60 : 52, avFs: first ? 18 : 16, avBg: mine && !first ? '#1e1b4b' : '#27272a',
        avBd: first ? '#fbbf24' : mine ? '#a78bfa' : '#a1a1aa', avGlow: first ? '0 0 30px rgba(251,191,36,.35)' : 'none',
        ini: p.initials, name: mine ? 'You' : p.teamName, count: p.count + (p.count === 1 ? ' trade' : ' trades'), cc: first ? '#fbbf24' : '#a1a1aa',
        h: s.h, stepBg: bg, stepBt: s.bt, pt: s.pt, fs: s.fs, nc: nc, place: i + 1 };
    }));

    // 3: best trade
    if (T.best) {
      var b = T.best, bt = b.got.slice().sort(function (x, y) { return y.ptsPerWeekAfter - x.ptsPerWeekAfter; })[0];
      setV('bestWeek', b.week);
      tradeChips(b, 'best');
      setStamp('best', b.grade, true);
      setV('bestLine', /^A/.test(b.grade) ? 'You saw something nobody else did.' : /^B/.test(b.grade) ? 'A sharp piece of business.' : 'Your best deal of the year.');
      setV('bestSub', b.lineupDelta > 0 ? '+' + f1(b.lineupDelta) + ' pts/wk to your starting lineup' : bt ? bt.name + ': ' + f1(bt.ptsPerWeekAfter) + ' pts/wk after the deal' : '');
    }
    // 4: worst trade
    if (T.worst) {
      var w = T.worst, wg = w.gave.slice().sort(function (x, y) { return y.ptsPerWeekAfter - x.ptsPerWeekAfter; })[0];
      var wgot = Math.max.apply(null, w.got.map(function (p) { return p.ptsPerWeekAfter; }).concat([0]));
      setV('worstWeek', w.week);
      tradeChips(w, 'worst');
      setStamp('worst', w.grade, true);
      setV('worstSub', wg && wg.ptsPerWeekAfter > wgot + 2 ? "We've all been there. " + lastName(wg.name) + ' went off right after.' : "We've all been there.");
    }
    // 5: defining trade
    if (T.defining) {
      var df = T.defining, meta = function (p) { var o = tb({ name: p.name }, p.team); o.meta = p.pos + ' · ' + o.team; return o; };
      setV('defWeek', df.week);
      renderList('defGave', df.gave.map(meta));
      renderList('defGot', df.got.map(meta));
      setV('defFrom', ord(df.rankBefore));
      setV('defTo', ord(df.rankFinal));
      setV('finishLbl', done ? 'Finish' : 'Now');
      all('[data-rank]').forEach(function (el) { el.style.fontSize = Math.max(df.rankBefore, df.rankFinal) > 9 ? '66px' : '92px'; });   // two-digit places: both still fit side by side
      setV('defLine', df.rankBefore === df.rankFinal ? 'You were ' + ord(df.rankBefore) + ' when you made this deal, and ' + (done ? "that's where you finished." : 'you still are.') : 'You were ' + ord(df.rankBefore) + ' when you made this deal. ' + (done ? 'You finished ' : "You're ") + ord(df.rankFinal) + (done ? '.' : ' now.'));
    }
    // 6: biggest fleece
    if (T.fleece) {
      var fl = T.fleece, pp = function (p) { return tb({ name: p.name, ppw: f1(p.ptsPerWeekAfter) }, p.team); };
      setV('flWeek', fl.week);
      setV('flWinName', fl.winner.isMine ? 'You' : fl.winner.teamName);
      setV('flLoseName', fl.loser.isMine ? 'You' : fl.loser.teamName);
      renderList('flWin', fl.winner.got.map(pp));
      renderList('flLose', fl.loser.got.map(pp));
      setStamp('flWin', fl.winner.grade);
      setStamp('flLose', fl.loser.grade);
      setV('flLine', fl.winner.valueShare >= 65 ? 'Daylight robbery. No refunds.' : 'Closer than it sounds.');
      setV('flWinPct', fl.winner.valueShare);
      setV('flLosePct', fl.loser.valueShare);
      one('[data-bar="fleece"]').style.width = fl.winner.valueShare + '%';
    }
    // 7: waivers
    var WV = R.waivers || {};
    if (WV.myBest) {
      var mb = WV.myBest;
      setV('wName', mb.player.name);
      var wb = tb({}, mb.player.team), wEl = one('[data-tb="wBest"]');
      wEl.textContent = wb.team; wEl.style.setProperty('--c1', wb.c1); wEl.style.setProperty('--c2', wb.c2); wEl.style.setProperty('--ct', wb.ct);
      setV('wMeta', mb.player.pos + ' · Added Week ' + mb.week + (mb.faab != null ? ' · $' + mb.faab + ' FAAB' : ''));
      // my other pickups, smaller, under the best one
      var nx = (WV.myNext || []).slice(0, 3);
      setIf('wNext', nx.length > 0);
      renderList('wNext', nx.map(function (x, i) { return tb({ name: x.player.name, meta: x.player.pos + ' · Wk ' + x.week + (x.faab != null ? ' · $' + x.faab : ''), pts: '+' + f1(x.pointsAfter), cls: 'rc-fu rc-d' + Math.min(8, 7 + i) }, x.player.team); }));
      COUNTS.n7 = [mb.pointsAfter, 900, 1600, 1];
      setV('wRank', '#' + mb.leagueRank + ' waiver add in your league.');
    }
    var top = WV.top5 || [];
    setV('wTopTitle', "Your league's top " + (top.length === 1 ? 'waiver add' : top.length + ' waiver adds'));
    renderList('wTop', top.map(function (x, i) {
      return tb({ rank: i + 1, player: x.player, mgr: x.isMine ? 'You' : x.teamName, wk: x.week, pts: f1(x.pointsAfter), cls: 'rc-fu rc-d' + (i + 1), bg: x.isMine ? 'rgba(34,197,94,.1)' : '#141417', bd: x.isMine ? '#22c55e' : '#2a2a30', rc: i === 0 ? '#4ade80' : '#71717a' }, x.team);
    }));

    // 8: standings timelapse
    buildRace(R);

    // 9: best weeks
    var BW = R.bestWeeks || [];
    if (BW.length) {
      var b1 = BW[0];
      setV('bw1Lbl', 'Week ' + b1.week + ' · ' + (b1.won ? 'Win' : 'Loss'));
      setV('bw1Opp', b1.oppName); setV('bw1OppScore', f1(b1.oppScore));
      one('[data-bw1score]').style.color = b1.won ? '#a1a1aa' : '#f87171';
      COUNTS.n9 = [b1.myScore, 600, 1400, 1];
      setIf('bw1Top', !!b1.topPlayer);
      if (b1.topPlayer) setV('bw1TopLine', b1.topPlayer.name + ' dropped ' + f1(b1.topPlayer.points) + ' for you.');
      renderList('bwRest', BW.slice(1).map(function (g, i) {
        return { d: dCls(4 + i), me: f1(g.myScore), wk: g.week, res: g.won ? 'Win' : 'Loss', wc: g.won ? '#4ade80' : '#f87171', opp: g.oppName, os: f1(g.oppScore), oc: g.won ? '#a1a1aa' : '#f87171' };
      }));
    }
    // 10: beatdown
    if (R.beatdown) {
      var bd = R.beatdown;
      setV('bdWeek', bd.week); setV('bdMe', f1(bd.myScore)); setV('bdOpp', bd.oppName); setV('bdOppScore', f1(bd.oppScore));
      COUNTS.nBeat = [bd.margin, 700, 1500, 1];
      one('[data-bar="beat"]').style.width = Math.max(4, bd.oppScore / bd.myScore * 100).toFixed(1) + '%';
    }
    // 11: clutch
    var CL = R.clutch || {}, cr = CL.closeRecord, er = CL.eliminationRecord, cb = CL.comeback;
    /* only the parts that are actually clutch are shown: a close-game record that isn't a losing one, and at least one elimination win */
    var hasClose = !!(cr && cr.wins + cr.losses > 0 && cr.wins >= cr.losses), hasElim = !!(er && er.wins >= 1);
    var cbs = CL.comebacks && CL.comebacks.length ? CL.comebacks : cb ? [cb] : [];
    setV('clHead', !hasClose && !hasElim && cbs.length ? (cbs.length > 1 ? 'You were never out of it' : 'You came back from the dead') : 'You showed up when it mattered');
    setIf('clMore', cbs.length > 1);
    if (cbs.length > 1) renderList('clMore', cbs.slice(1, 3).map(function (c) { return { week: c.week, deficit: f1(c.deficit), goingInto: c.goingInto, finalMargin: f1(c.finalMargin) }; }));
    setIf('clClose', hasClose); setIf('clElim', hasElim);
    if (hasClose) setV('clCloseRec', rec(cr));
    if (hasElim) setV('clElimRec', rec(er));
    // a lone tile spans the full row
    one('[data-span="clClose"]').style.gridColumn = hasElim ? '' : '1 / -1';
    one('[data-span="clElim"]').style.gridColumn = hasClose ? '' : '1 / -1';
    setIf('clCome', !!cb);
    if (cb) {
      setV('clComeWeek', cb.week);
      setV('clComeLine', 'Down ' + f1(cb.deficit) + ' going into ' + cb.goingInto + '. Won by ' + f1(cb.finalMargin) + '.');
      setIf('clComePlayer', !!cb.player);
      if (cb.player) setV('clComeSub', 'Clutch player: ' + cb.player + ', ' + f1(cb.playerPoints) + (cb.goingInto === 'Monday night' ? ' on MNF' : cb.goingInto === 'Sunday night' ? ' on SNF' : ''));
    }

    // 12: share card
    var S = R.summary || {};
    setV('leagueName', R.league.name);
    setV('avLetter', String(R.me.managerName || R.me.teamName || '?').charAt(0).toUpperCase());
    setV('mgrName', cap(R.me.managerName));
    setV('teamName', R.me.teamName);
    one('[data-stamp="mgr"]').firstElementChild.textContent = S.managerGrade || '–'; // always gold, as in the reference
    setV('smTrades', S.tradesMade); setV('smTradesLbl', S.tradesMade === 1 ? 'trade made' : 'trades made');
    setV('smHigh', f1(S.highScore));
    setV('finalOrd', ord(S.finalStanding)); setV('standingLbl', done ? 'final standing' : 'current standing');
    setIf('smBp', !!S.bestPlayer);
    if (S.bestPlayer) { setV('smBpName', S.bestPlayer.name); setV('smBpPpw', f1(S.bestPlayer.ptsPerWeek)); }
    setIf('smBt', !!S.bestTrade);
    if (S.bestTrade) { setV('smBtLabel', S.bestTrade.label); setV('smBtGrade', S.bestTrade.grade); one('[data-grade-color]').style.color = gradeTone(S.bestTrade.grade)[0]; }
    setIf('smBd', !!S.beatdown);
    if (S.beatdown) { setV('smBdLabel', S.beatdown.label); setV('smBdMargin', f1(S.beatdown.margin)); }
    buildNetwork(R);

    // cover + the card list beside the card
    setV('coverLbl', 'Season Recap · ' + yr);
    setV('coverTeam', R.me.teamName);
    setV('coverLeague', R.league.name);
    setV('coverMeta', CARDS.length + ' cards · about a minute');
    var facts = [{ n: R.league.weeksPlayed, l: R.league.weeksPlayed === 1 ? 'week played' : 'weeks played' }];
    if (T.leagueTotal > 0) facts.push({ n: T.leagueTotal, l: T.leagueTotal === 1 ? 'league trade' : 'league trades' });
    facts.push({ n: 1, l: 'final grade' });
    renderList('coverFacts', facts);
    /* a slim rail beside the card: the card number, up / down buttons, one dot per card, and the card's name next to its dot */
    side.innerHTML = '<b class="rc-rail-n" data-sv="num">01</b>' +
      '<button type="button" class="rc-rail-b" data-rail="prev" aria-label="Previous card" title="Previous card"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 14.500l6-6 6 6"/></svg></button>' +
      '<div class="rc-dots" role="list">' + CARDS.map(function (c, i) { return '<button type="button" role="listitem" data-go="' + i + '" disabled title="' + esc(TITLES[c.key]) + '" aria-label="' + (i + 1) + '. ' + esc(TITLES[c.key]) + '"></button>'; }).join('') + '</div>' +
      '<button type="button" class="rc-rail-b" data-rail="next" aria-label="Next card" title="Next card"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9.500l6 6 6-6"/></svg></button>' +
      '<div class="rc-rail-tip" data-rail-tip><b data-sv="title">' + esc(TITLES[CARDS[0].key]) + '</b><small data-sv="next"></small></div>';
    sideEls = Array.prototype.slice.call(side.querySelectorAll('[data-go]'));

    segEls = renderList('segs', CARDS.map(function () { return { w: '0%' }; })).map(function (s) { return s.firstElementChild; });
  }

  // Trade network: managers on an oval (me at the top), one curved line per trade.
  function buildNetwork(R) {
    var teams = R.standingsByWeek[0].teams.map(function (t) { return t; }), me = R.me.teamId;
    teams.sort(function (a, b) { return (b.teamId === me) - (a.teamId === me); });
    var N = teams.length, idx = {}, cx = 230, cy = 110, rad = 68, pos = [], nodes = [], n;
    for (n = 0; n < N; n++) {
      var a = -Math.PI / 2 + n * (Math.PI * 2 / N), t = teams[n];
      var x = cx + Math.cos(a) * rad * 1.35, y = cy + Math.sin(a) * rad, mine = t.teamId === me;
      idx[t.teamId] = n; pos.push([x, y]);
      var ini = String(t.teamName).replace(/[^\p{L}\p{N}\s]/gu, ' ').trim().split(/\s+/).filter(Boolean).map(function (p) { return p[0]; }).join('').slice(0, 2).toUpperCase() || '?';
      nodes.push({ x: x.toFixed(1), y: y.toFixed(1), s: mine ? 30 : 22, m: mine ? -15 : -11, bg: mine ? '#f5b301' : '#18181b', bd: mine ? '#fde68a' : '#a78bfa', tc: mine ? '#111' : '#ddd6fe',
        ini: ini, d: (0.15 + n * 0.12).toFixed(2) + 's', glow: mine ? '0 0 22px rgba(245,179,1,.6)' : 'none' });
    }
    renderList('nodes', nodes);
    var d = (R.trades.network || []).map(function (p) {
      var A = pos[idx[p[0]]], B = pos[idx[p[1]]]; if (!A || !B) return '';
      var mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2;
      var qx = mx + (cx - mx) * 0.35, qy = my + (cy - my) * 0.35;
      return 'M' + A[0].toFixed(1) + ' ' + A[1].toFixed(1) + ' Q' + qx.toFixed(1) + ' ' + qy.toFixed(1) + ' ' + B[0].toFixed(1) + ' ' + B[1].toFixed(1);
    }).join(' ');
    one('[data-edges]').setAttribute('d', d);
  }

  // Standings race from the real week-by-week table.
  function buildRace(R) {
    var weeks = R.standingsByWeek, me = R.me.teamId, teams = weeks[0].teams;
    var W = weeks.length - 1, at = weeks.map(function (w) { var m = {}; w.teams.forEach(function (t) { m[t.teamId] = t; }); return m; });
    var maxW = Math.max.apply(null, weeks[W].teams.map(function (t) { return t.wins; }).concat([1]));
    RACE = { W: W, at: at, teams: teams, denom: maxW / 0.82, me: me, callouts: R.callouts || [] };
    one('[data-race]').style.height = teams.length * 26 + 'px';
    barRows = renderList('bars', teams.map(function (t) {
      var mine = t.teamId === me, r0 = at[0][t.teamId];
      return { top: (r0.rank - 1) * 26, rank: r0.rank, name: mine ? 'You' : t.teamName, w: 2, col: mine ? '#a78bfa' : '#3f3f46', glow: mine ? '0 0 16px rgba(167,139,250,.7)' : 'none', fw: mine ? 800 : 500, tc: mine ? '#ede9fe' : '#a1a1aa', rec: '0–0' };
    }));
  }

  // ---------- per-frame drawing ----------
  function drawRace(e) {
    var R = RACE; if (!R) return;
    var wf = reduce ? R.W : Math.max(0, Math.min(R.W, (e - 700) / 520));
    var wk = Math.floor(wf), fr = wf - wk, wn = Math.min(R.W, wk + 1);
    barRows.forEach(function (row, i) {
      var id = R.teams[i].teamId, a = R.at[wk][id], b = R.at[wn][id];
      var wv = a.wins + (b.wins - a.wins) * fr;
      var top = (a.rank - 1) * 26 + 'px';
      if (row.style.top !== top) row.style.top = top;
      row.children[0].textContent = a.rank;
      row.children[2].children[0].style.width = Math.max(2, wv / R.denom * 100).toFixed(1) + '%';
      row.children[2].children[1].textContent = a.wins + '–' + a.losses + (a.ties ? '–' + a.ties : '');
    });
    var mine = R.at[wk][R.me];
    setV('raceWeek', wk === 0 ? 'KICKOFF' : 'WEEK ' + wk);
    setV('raceYou', 'You: ' + ord(mine.rank) + ' · ' + mine.wins + '–' + mine.losses);
    var shown = R.callouts.filter(function (x) { return x.week <= wk; }).slice(-2);
    var key = shown.map(function (x) { return x.text; }).join('|');
    if (key !== lastCallKey) { lastCallKey = key; renderList('callouts', shown); }
  }

  function draw() {
    var c = st.card, e = st.elapsed, k = CARDS[c].key;
    segEls.forEach(function (el, i) { el.style.width = i < c ? '100%' : i > c ? '0%' : (i === LAST ? '100%' : Math.min(100, e / CARDS[i].dur * 100).toFixed(1) + '%'); });
    Object.keys(COUNTS).forEach(function (n) { var v = COUNTS[n]; setV(n, (v[0] * ease(e - v[1], v[2])).toFixed(v[3])); });
    if (k === 'waivers') {
      var hasMine = !!D.waivers.myBest, hasTop = D.waivers.top5.length > 0;
      var mineNow = hasMine && (!hasTop || e < ((D.waivers.myNext || []).length ? 5600 : 4200));
      setIf('waiverMine', mineNow); setIf('waiverTop', !mineNow);
    }
    if (k === 'timelapse') drawRace(e);
    saveReady();
  }
  // Save card is dim while the card is still animating. A paused card is not going to move on, so it can be saved straight away
  // (the image is always the finished card, whatever is on screen).
  function saveReady() {
    var w = !st.paused && st.elapsed < doneAt;
    if (saveBtn && w !== waiting) { waiting = w; saveBtn.classList.toggle('rc-wait', w); saveBtn.setAttribute('aria-disabled', w ? 'true' : 'false'); }
  }

  // How long after a card appears it is finished: every entrance animation done, counts at their final number,
  // the stamp landed, the timelapse on its last week, the waiver card on its second view.
  function finishedAt(card) {
    var end = 0;
    if (!reduce) {
      anims().forEach(function (a) { try { var t = a.effect.getComputedTiming(); if (t.iterations !== Infinity && isFinite(t.endTime)) end = Math.max(end, t.endTime); } catch (e) {} });
      var v = COUNTS[COUNT_OF[card.key]]; if (v) end = Math.max(end, v[1] + v[2]);
      if (card.key === 'timelapse' && RACE) end = Math.max(end, 700 + RACE.W * 520 + 450);
    }
    if (card.key === 'waivers' && D.waivers.myBest && D.waivers.top5.length) end = Math.max(end, ((D.waivers.myNext || []).length ? 5600 : 4200) + (reduce ? 0 : 1900));
    return end;
  }

  // Showing a card un-hides it, which restarts all of its CSS animations.
  function show(c) {
    c = Math.max(0, Math.min(LAST, c));
    st.card = c; st.elapsed = 0; lastCallKey = null;
    var card = CARDS[c];
    ALL.forEach(function (x) { setIf(x.flag, x === card); });
    ['bgAurora', 'bgGrid', 'bgStadium'].forEach(function (f) { setIf(f, card.bg === f); });
    root.style.setProperty('--rc-ga', card.glow[0]);
    root.style.setProperty('--rc-gb', card.glow[1]);
    setV('counter', (c + 1) + ' / ' + CARDS.length);
    seen = Math.max(seen, c);
    var tone = /^#/.test(card.glow[1]) ? card.glow[1] : '#a78bfa';
    sideEls.forEach(function (b, i) { b.disabled = false; b.className = i === c ? 'rc-now' : i <= seen ? 'rc-seen' : ''; if (i === c) { b.style.setProperty('--rc-now', tone); b.setAttribute('aria-current', 'true'); } else b.removeAttribute('aria-current'); });
    var sv = function (k, v) { var e = side.querySelector('[data-sv="' + k + '"]'); if (e && e.textContent !== v) { e.textContent = v; e.classList.remove('rc-sv-in'); void e.offsetWidth; e.classList.add('rc-sv-in'); } };
    side.style.setProperty('--rc-now', tone);
    var tip = side.querySelector('[data-rail-tip]'), dot = sideEls[c]; if (tip && dot) tip.style.top = (dot.offsetTop + dot.offsetHeight / 2) + 'px';
    var rb = side.querySelectorAll('[data-rail]'); if (rb[0]) rb[0].disabled = c === 0; if (rb[1]) rb[1].disabled = c === CARDS.length - 1;
    sv('num', (c < 9 ? '0' : '') + (c + 1)); sv('title', TITLES[card.key]); sv('next', CARDS[c + 1] ? 'Next: ' + TITLES[CARDS[c + 1].key] : 'Last card');
    setIf('toast', false);
    doneAt = finishedAt(card);
    draw();
    if (TAB) tellSite({ rc: 'card', i: c, paused: st.paused });
    watched();   // opening the recap is enough: the Recap tab unlocks its side cards once the slideshow is closed
  }
  // Opening the user's own recap counts as "watched": the site's Recap tab unlocks after it closes (js/recap-tab.js).
  // Kept in this browser straight away; the Recap tab saves it to the account.
  var toldWatched = false, UID = '';   // UID: who is signed in, so the browser copy only unlocks the tab for that user
  function watched() {
    if (toldWatched || DEMO || !D || D.sample || !D.league) return;
    toldWatched = true;
    var k = D.league.id + ':' + D.league.year;
    try { var m = JSON.parse(localStorage.getItem('tm-recap-seen') || '{}') || {}; if (UID && !(m[k] && m[k].u === UID)) { m[k] = { t: Date.now(), u: UID }; localStorage.setItem('tm-recap-seen', JSON.stringify(m)); } } catch (e) {}
    tellSite({ rc: 'watched', league: String(D.league.id), year: D.league.year });
  }
  function tellSite(msg) { if (window.parent !== window) { try { window.parent.postMessage(msg, location.origin); } catch (e) {} } }

  function setPaused(p) {
    if (!p && jumped && running) { jumped = false; st.paused = false; show(st.card); }   // a card the site jumped to plays from its start
    st.paused = p;
    if (TAB) tellSite({ rc: 'paused', on: p });
    setIf('paused', p); setIf('playing', !p); saveReady();
    one('[data-act="togglePause"]').setAttribute('aria-label', p ? 'Resume' : 'Pause');
  }

  function toast(msg) { setV('toastText', msg); setIf('toast', true); clearTimeout(toastTimer); toastTimer = setTimeout(function () { setIf('toast', false); }, 2600); }

  var ACTIONS = {
    next: function () { if (st.card < LAST) show(st.card + 1); },
    prev: function () { show(st.card - 1); },
    replay: function () { show(0); },
    togglePause: function () { setPaused(!st.paused); },
    saveCard: function () { if (!waiting) saveCard(CARDS[st.card]); }                   // the round button in the top bar: the card on screen (the last card has no save buttons of its own any more)
  };

  /* ---------- Save card: the image is made by js/recap-save.js; this is the button's states and the small toast ---------- */
  function sToast(msg) {
    var el = one('[data-stoast]'); if (!el) return;
    el.textContent = msg; el.hidden = false; void el.offsetWidth; el.classList.add('rc-on');
    clearTimeout(sToastT); clearTimeout(sHideT);
    sToastT = setTimeout(function () { el.classList.remove('rc-on'); sHideT = setTimeout(function () { el.hidden = true; }, 260); }, 2200);
  }
  function saveState(s) { if (!saveBtn) return; saveBtn.setAttribute('data-state', s); saveBtn.setAttribute('aria-busy', s === 'busy' ? 'true' : 'false'); }
  function saveCard(card, share) {
    if (saving || !D) return;            // one save at a time: a second click while it works does nothing
    saving = true; clearTimeout(sDoneT);
    if (st.card < LAST) setPaused(true);
    saveState('busy');
    var S = window.rcSave, fname = S ? S.name(D.league.year, ALL.indexOf(card) + 1, card.key) : '';
    (S ? S.card({ key: card.key }) : Promise.reject(new Error('recap-save: not loaded')))
      .catch(function (e) { if (card.key !== 'share' || !S) throw e; S.report(e, 'share-card-fallback'); return exportCard(); })   // the last card can still fall back to the older, smaller image
      .then(function (blob) { return S.deliver(blob, fname, 'My ' + D.league.year + ' recap', share); })
      .then(function (how) {
        saving = false;
        if (how === 'cancelled') { saveState('idle'); return; }
        saveState('done'); sToast('Saved');
        sDoneT = setTimeout(function () { saveState('idle'); }, 1500);
      })
      .catch(function (e) { saving = false; saveState('idle'); sToast("Couldn't save. Try again."); if (S) S.report(e, card.key); });
  }
  window.rcShotData = function () { return D; };   // the off-screen copy of a card reuses the recap that is already loaded

  // leaving: tell the site to close the recap (when it is open on top of the site)
  function closeEmbed() { if (EMBED && !DEMO && window.parent !== window) { try { window.parent.postMessage({ rc: 'close' }, location.origin); } catch (e) {} } }
  document.addEventListener('click', function (ev) { if (!ev.target.closest('#rc-root,#rc-side')) closeEmbed(); });
  side.addEventListener('click', function (ev) { var r = ev.target.closest('[data-rail]'); if (r && running && !r.disabled) { ACTIONS[r.getAttribute('data-rail')](); return; } var b = ev.target.closest('[data-go]'); if (b && running) show(+b.getAttribute('data-go')); });
  root.addEventListener('click', function (ev) {
    if (ev.target.closest('[data-start]')) { begin(); return; }
    if (EMBED && ev.target.closest('a[href="/"]')) { ev.preventDefault(); closeEmbed(); return; } // the TM mark closes the recap instead of reloading the site
    var el = ev.target.closest('[data-act]');
    if (el && running && ACTIONS[el.getAttribute('data-act')]) ACTIONS[el.getAttribute('data-act')]();
  });
  document.addEventListener('keydown', function (ev) {
    if (DEMO) return;
    if (ev.key === 'Escape') { closeEmbed(); return; }
    if (!running) { if (onCover && (ev.key === 'Enter' || ev.key === ' ' || ev.key === 'ArrowRight')) { ev.preventDefault(); begin(); } return; }
    if (ev.key === 'ArrowRight') ACTIONS.next();
    else if (ev.key === 'ArrowLeft') ACTIONS.prev();
    else if (ev.key === ' ' && ev.target === document.body) { ev.preventDefault(); ACTIONS.togglePause(); }
  });

  function tick(now) {
    var dt = Math.min(100, now - last) * SPEED; last = now;
    if (!st.paused && !held) {
      var e = st.elapsed + dt;
      if (MINI) { st.elapsed = e; draw(); if (e >= Math.min(CARDS[st.card].dur, 9000)) settle(); }
      else if (TAB && !AUTOPLAY) { if (e < 20000) { st.elapsed = e; draw(); } }
      else if (REEL) { if (e < 60000) { st.elapsed = e; draw(); } }   // the reel decides when the card changes
      else if (TAB && st.card === LAST && e >= 6000) { stopClip(); tellSite({ rc: 'ended' }); }   // plays through once, then rests on the last card
      else if (DEMO && st.card === LAST && e >= 6000) { jumped = false; show(0); }
      else if (AUTOPLAY && st.card < LAST && e >= CARDS[st.card].dur) show(st.card + 1);
      else if (e < 20000) { st.elapsed = e; draw(); }
    }
    requestAnimationFrame(tick);
  }

  // ---------- fit the 390x844 card to the window ----------
  // On a wide screen the card grows to most of the window's height and the card list sits beside it.
  function fit() {
    var vw = window.innerWidth, vh = window.innerHeight;
    var s = Math.min(vw / 390, vh / 844);
    if (DEMO) s = Math.min(vw / 390, vh / 844);
    else if (vw > 500) s = Math.min(1.35, (vh - (EMBED ? 56 : 32)) / 844, (vw - 32) / 390);
    else if (EMBED) s = Math.min((vw - 12) / 390, (vh - 60) / 844); // leaves room for the site's close button above the card
    stage.style.transform = 'scale(' + s.toFixed(4) + ')';
    stage.style.margin = ((844 * s - 844) / 2) + 'px ' + ((390 * s - 390) / 2) + 'px';
    var sw = 48;
    var wide = !DEMO && sideReady && vw >= 760 && vw >= 390 * s + sw + 16 + 32 + 340;   // room for the card's name beside the rail
    side.hidden = !wide;
    if (wide) { side.style.width = sw + 'px'; side.style.height = ''; }
  }
  var sideReady = false, onCover = false;
  window.addEventListener('resize', fit); fit();

  // ---------- share card -> PNG, the older way (drawn by hand on a canvas): only used if js/recap-save.js cannot make the image ----------
  function parseShadow(s) {
    // "rgba(245, 179, 1, 0.6) 0px 0px 22px 0px" -> outer glow only
    if (!s || s === 'none' || /inset/.test(s.split(/,(?![^(]*\))/)[0])) return null;
    var m = s.match(/^(rgba?\([^)]*\)|#\w+)\s+(-?[\d.]+)px\s+(-?[\d.]+)px\s+([\d.]+)px/);
    return m ? { color: m[1], blur: +m[4] } : null;
  }
  function rrect(ctx, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function boxOf(el, base) {
    // layout box relative to the card, ignoring animation transforms and the window scaling
    var x = 0, y = 0, n = el;
    while (n && n !== base) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; }
    return { x: x, y: y, w: el.offsetWidth, h: el.offsetHeight };
  }
  function rotOf(el) { var m = /rotate\((-?[\d.]+)deg\)/.exec(el.style.transform || ''); return m ? +m[1] * Math.PI / 180 : 0; }
  function exportCard() {
    var card = one('[data-share-card]');
    return document.fonts.ready.then(function () {
      var PAD = 20, SC = 3, W = card.offsetWidth, H = card.offsetHeight;
      var cv = document.createElement('canvas'); cv.width = (W + PAD * 2) * SC; cv.height = (H + PAD * 2) * SC;
      var ctx = cv.getContext('2d');
      ctx.scale(SC, SC); ctx.fillStyle = '#0d0d0d'; ctx.fillRect(0, 0, W + PAD * 2, H + PAD * 2);
      ctx.translate(PAD, PAD);
      var cardBox = card.getBoundingClientRect(), k = cardBox.width / W; // window scale
      function drawEl(el, clip) {
        if (el.hidden || el.tagName === 'TEMPLATE') return;
        var cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') return;
        if (cs.display === 'contents') { Array.prototype.forEach.call(el.childNodes, function (c) { if (c.nodeType === 1) drawEl(c, clip); else if (c.nodeType === 3) drawText(c, el, clip); }); return; }
        var b = el === card ? { x: 0, y: 0, w: W, h: H } : boxOf(el, card);
        ctx.save();
        var rot = rotOf(el);
        if (rot) { ctx.translate(b.x + b.w / 2, b.y + b.h / 2); ctx.rotate(rot); ctx.translate(-(b.x + b.w / 2), -(b.y + b.h / 2)); }
        if (el.tagName === 'svg') {
          var path = el.querySelector('path[data-edges]');
          if (path && path.getAttribute('d')) { ctx.translate(b.x, b.y); ctx.strokeStyle = 'rgba(167,139,250,.5)'; ctx.lineWidth = 1.1; ctx.stroke(new Path2D(path.getAttribute('d'))); }
          ctx.restore(); return;
        }
        var r = parseFloat(cs.borderTopLeftRadius) || 0; if (/%/.test(cs.borderTopLeftRadius)) r = b.w / 2;
        var bg = cs.backgroundColor, bw = parseFloat(cs.borderTopWidth) || 0;
        var sh = parseShadow(cs.boxShadow);
        if (sh) { ctx.save(); ctx.shadowColor = sh.color; ctx.shadowBlur = sh.blur; rrect(ctx, b.x, b.y, b.w, b.h, r); ctx.fillStyle = bg !== 'rgba(0, 0, 0, 0)' ? bg : 'rgba(0,0,0,0.01)'; ctx.fill(); ctx.restore(); }
        if (bg && bg !== 'rgba(0, 0, 0, 0)') { rrect(ctx, b.x, b.y, b.w, b.h, r); ctx.fillStyle = bg; ctx.fill(); }
        if (bw > 0 && cs.borderTopStyle !== 'none') { rrect(ctx, b.x + bw / 2, b.y + bw / 2, b.w - bw, b.h - bw, Math.max(0, r - bw / 2)); ctx.strokeStyle = cs.borderTopColor; ctx.lineWidth = bw; ctx.stroke(); }
        if (cs.overflow === 'hidden') { rrect(ctx, b.x, b.y, b.w, b.h, r); ctx.clip(); }
        var rotated = rot ? b : null;
        Array.prototype.forEach.call(el.childNodes, function (c) { if (c.nodeType === 1) drawEl(c, rotated || clip); else if (c.nodeType === 3) drawText(c, el, rotated || clip); });
        ctx.restore();
      }
      function drawText(node, parent, rotBox) {
        var txt = node.textContent.replace(/\s+/g, ' '); if (!txt.trim()) return;
        var cs = getComputedStyle(parent);
        if (cs.textTransform === 'uppercase') txt = txt.toUpperCase();
        var range = document.createRange(); range.selectNodeContents(node);
        var rects = range.getClientRects(); if (!rects.length) return;
        var rr = rects[0];
        ctx.save();
        ctx.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
        if ('letterSpacing' in ctx && cs.letterSpacing !== 'normal') ctx.letterSpacing = cs.letterSpacing;
        ctx.fillStyle = cs.color; ctx.textBaseline = 'middle';
        var x, y, maxW;
        if (rotBox) { // text inside the rotated grade stamp: centre it
          ctx.textAlign = 'center'; x = rotBox.x + rotBox.w / 2; y = rotBox.y + rotBox.h / 2; maxW = 999;
        } else {
          // position from the live layout, mapped back to unscaled card coordinates
          x = (rr.left - cardBox.left) / k; y = (rr.top - cardBox.top + rr.height / 2) / k;
          // clip ellipsis text to its container
          var box = parent; while (box && getComputedStyle(box).display === 'inline') box = box.parentElement;
          maxW = box ? (box.getBoundingClientRect().right - rr.left) / k : 999;
        }
        if (rects.length > 1) { // wrapped onto more lines: draw each line from its own rect (word by word)
          var words = txt.trim().split(' '), line = '', li = 0;
          words.forEach(function (wd) {
            var test = line ? line + ' ' + wd : wd;
            var lr = rects[li]; var lw = lr ? lr.width / k : 999;
            if (ctx.measureText(test).width > lw + 1 && line) { ctx.fillText(line, (rects[li].left - cardBox.left) / k, (rects[li].top - cardBox.top + rects[li].height / 2) / k); li++; line = wd; }
            else line = test;
          });
          var L = rects[Math.min(li, rects.length - 1)];
          ctx.fillText(line, (L.left - cardBox.left) / k, (L.top - cardBox.top + L.height / 2) / k);
          ctx.restore(); return;
        }
        if (ctx.measureText(txt).width > maxW + 1) { while (txt.length > 1 && ctx.measureText(txt + '…').width > maxW) txt = txt.slice(0, -1); txt = txt.trimEnd() + '…'; }
        ctx.fillText(txt, x, y);
        ctx.restore();
      }
      drawEl(card, null);
      return new Promise(function (res, rej) { cv.toBlob(function (b) { b ? res(b) : rej(new Error('blob')); }, 'image/png'); });
    });
  }

  // ---------- load: sign-in, owner check, data ----------
  function gate(title, msg, link, linkText, lbl) {
    setIf('gate', true); setIf('gateLoading', false);
    setV('gateLbl', lbl || 'Season Recap'); setV('gateTitle', title);
    setIf('gateMsg', !!msg); setV('gateMsg', msg || '');
    setIf('gateBtn', !!link);
    if (link) { var a = one('[data-gate-link]'); a.href = link; a.textContent = linkText; a.target = EMBED && link !== location.href ? '_top' : ''; }
  }
  function params() {
    var q = new URLSearchParams(location.search), m = location.pathname.match(/\/recap\/(\d+)(?:\/(\d{4}))?/);
    var now = new Date(), season = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1;
    var src = q.get('src');
    return { league: q.get('league') || (m && m[1]) || '', year: +(q.get('year') || (m && m[2]) || season), src: src === 'espn' || src === 'sleeper' ? src : '', dev: q.get('dev'), sample: q.has('sample') };
  }
  function espnCreds() { try { var c = JSON.parse(localStorage.getItem('tm-espn-login') || 'null'); return c && c.s2 && c.swid ? c : null; } catch (e) { return null; } }

  async function load() {
    var p = params();
    // on the Recap tab the clip loads the recap once and the side previews reuse it
    if (SHOT) { var sd = null; try { sd = window.parent !== window && window.parent.rcShotData && window.parent.rcShotData(); } catch (e) {} if (sd) return sd; throw { code: 'upstream' }; }
    if (MINI) { try { var pd = window.parent !== window && window.parent.rcTabData && window.parent.rcTabData(p.sample ? '' : p.league); if (pd) return pd; } catch (e) {} }
    // sample recap: a made-up league, so anyone can see what a recap looks like
    if (p.sample) {
      var sr = await fetch('/data/recap-sample.json');
      if (!sr.ok) throw { code: 'upstream' };
      return sr.json();
    }
    // local testing only: build straight from the league's public data for a given team
    if (p.dev && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
      window.process = window.process || { env: {} };
      var mod = await import('/api/_recap.js');
      return p.src === 'sleeper' ? mod.buildSleeperRecap({ league: p.league, year: p.year, rosterId: +p.dev }) : mod.buildRecap({ league: p.league, year: p.year, teamId: +p.dev });
    }
    var sb;
    try { var lib = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm'); sb = lib.createClient(SUPA_URL, SUPA_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, flowType: 'implicit' } }); }
    catch (e) { throw { code: 'upstream' }; }
    var ses = (await sb.auth.getSession()).data.session;
    if (!ses) throw { code: 'sign_in' };
    UID = ses.user && ses.user.id || '';
    if (!p.league) { // no league in the address: the signed-in user's league on screen, else a saved one (ESPN first, then Sleeper)
      var row = (await sb.from('user_state').select('state').maybeSingle()).data;
      var S = row && row.state, src = S && S.real && S.real.src;
      if (src && (src.type === 'espn' || src.type === 'sleeper') && src.league) { p.league = String(src.league); p.src = src.type; }
      else {
        var ls = (S && S.leagues) || [];
        var e2 = ls.find(function (x) { return /^espn:/.test(x.key); }) || ls.find(function (x) { return /^sleeper:/.test(x.key); });
        if (e2) { p.league = e2.key.split(':')[1]; p.src = e2.key.split(':')[0]; }
      }
      if (!p.league) throw { code: src ? 'unsupported' : 'no_league' };
    }
    var creds = p.src === 'sleeper' ? null : espnCreds();   // ESPN login codes only ever go with an ESPN league
    var r = await fetch('/api/recap?league=' + encodeURIComponent(p.league) + '&year=' + p.year + (p.src ? '&src=' + p.src : ''), {
      method: creds ? 'POST' : 'GET',
      headers: Object.assign({ Authorization: 'Bearer ' + ses.access_token }, creds ? { 'content-type': 'application/json' } : {}),
      body: creds ? JSON.stringify({ s2: creds.s2, swid: creds.swid }) : undefined
    });
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok) throw { code: j.code || 'upstream' };
    return j;
  }

  // The recap opens on a cover; Start (or Enter) plays the cards.
  function start(R) {
    D = R;
    fill(R);
    sideReady = true; fit();
    setIf('gate', false);
    // the Recap tab's small preview: say which league is playing and which cards it has
    if (DEMO) tellSite({ rc: 'clip', ok: true, sample: !!R.sample, league: String(R.league.id), year: R.league.year, cards: CARDS.map(function (c) { return c.key; }), data: TAB ? R : undefined });
    if (REEL && window.rcReel) return reel();
    if (SHOT) return shot();
    if (MINI) { var mi = 0; CARDS.forEach(function (c, i) { if (c.key === MINI) mi = i; }); running = true; show(mi); settle(); last = performance.now(); requestAnimationFrame(tick); return; }
    var s = parseInt((location.hash.match(/card=(\d+)/) || [])[1], 10); // #card=6 jumps to card 6
    if (DEMO || s) return begin(s);
    onCover = true;
    root.style.setProperty('--rc-ga', '#7c3aed'); root.style.setProperty('--rc-gb', '#f59e0b');
    setIf('bgAurora', true); setIf('cover', true);
  }
  // The reel (js/recap-reel.js) drives the same cards: it asks for the cover or a card, moves the clock and sets the speed.
  function reel() {
    function showCover() {
      ALL.forEach(function (x) { setIf(x.flag, false); });
      setIf('ready', false); setIf('bgGrid', false); setIf('bgStadium', false); setIf('bgAurora', true);
      root.style.setProperty('--rc-ga', '#7c3aed'); root.style.setProperty('--rc-gb', '#f59e0b');
      setIf('cover', false); void root.offsetWidth; setIf('cover', true);
    }
    running = true; setPaused(false); last = performance.now(); requestAnimationFrame(tick);
    window.rcReel.run({
      root: root, stage: stage, year: D.league.year, reduce: reduce,
      cards: CARDS.map(function (c) { return { key: c.key, title: TITLES[c.key], dur: c.dur }; }),
      cover: showCover,
      show: function (i) { setIf('cover', false); setIf('ready', true); show(i); },
      seek: function (ms) { st.elapsed = ms; draw(); },
      speed: function (k) { SPEED = k; }
    });
  }
  /* ---------- Recap tab (js/recap-tab.js): the clip and the side previews take orders from the site ---------- */
  function anims() { return root.getAnimations ? root.getAnimations({ subtree: true }) : []; }
  function freeze() { anims().forEach(function (a) { try { if (a.effect.getComputedTiming().iterations === Infinity) a.pause(); else a.finish(); } catch (e) {} }); }
  // a card on its finished frame: counts at their final value, every animation done, nothing looping
  function settle() { miniOn = false; st.paused = true; st.elapsed = 20000; draw(); freeze(); requestAnimationFrame(freeze); }
  // the clip is done playing by itself: it rests on a finished card and its pause button goes (the site's Watch again button is the way to replay)
  function stopClip() { settle(); jumped = true; setIf('paused', true); setIf('playing', false); one('[data-act="togglePause"]').style.visibility = 'hidden'; tellSite({ rc: 'paused', on: true }); }
  if (TAB || MINI) window.addEventListener('message', function (ev) {
    var d = ev.data; if (ev.origin !== location.origin || ev.source !== window.parent || !d || !running) return;
    if (TAB && d.rc === 'go') { var gi = Math.max(0, Math.min(LAST, +d.i || 0)); if (d.pause) { st.paused = true; show(gi); st.elapsed = 20000; draw(); jumped = true; setIf('paused', true); setIf('playing', false); tellSite({ rc: 'paused', on: true }); } else { jumped = false; show(gi); } }
    else if (TAB && d.rc === 'stop') stopClip();
    else if (TAB && d.rc === 'toggle') ACTIONS.togglePause();
    else if (TAB && d.rc === 'hold') held = !!d.on;
    else if (MINI && d.rc === 'play' && !miniOn && !reduce) { var c = CARDS[st.card]; miniOn = true; setIf(c.flag, false); void root.offsetWidth; st.paused = false; show(st.card); }
  });
  /* ---------- Save card: this page, off screen, as one finished card (js/recap-save.js turns it into the image) ---------- */
  function shot() {
    var si = -1; CARDS.forEach(function (c, i) { if (c.key === SHOT) si = i; });
    if (si < 0) { tellSite({ rc: 'shot', ok: false }); return; }
    running = true; st.paused = true; show(si); st.elapsed = 20000; draw();
    var ft = document.createElement('div'); ft.className = 'rc-shot-foot'; ft.innerHTML = '<span>TradeMetric</span><span>trademetric.app</span>';
    root.appendChild(ft);
    var still = function () {
      anims().forEach(function (a) {
        try {
          if (a.effect.getComputedTiming().iterations !== Infinity) a.finish();
          else { a.pause(); if (a.animationName === 'rc-beam') a.currentTime = 894; }   // the moving highlight on a "you got" chip, stopped in the middle of the chip
        } catch (e) {}
      });
    };
    // the image is drawn without animations, so where each animation ended is written onto the element itself
    var bake = function () {
      var list = [];
      anims().forEach(function (a) { var t = a.effect && a.effect.target; if (!t || t.nodeType !== 1) return; var cs = getComputedStyle(t); list.push([t, cs.transform, cs.opacity, cs.backgroundPosition, cs.strokeDashoffset]); });
      list.forEach(function (x) { var s = x[0].style; s.transform = x[1]; s.opacity = x[2]; s.backgroundPosition = x[3]; s.strokeDashoffset = x[4]; });
    };
    still();
    (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(function () {
      setTimeout(function () { draw(); still(); bake(); tellSite({ rc: 'shot', ok: true }); }, 60);
    });
  }
  function begin(s) {
    if (running) return;
    onCover = false; setIf('cover', false); setIf('ready', true);
    running = true;
    setPaused(STILL);
    // Save card shows on your own recap only: never on the Recap tab's small previews, and never for the made-up sample league
    if (saveBtn && !DEMO && D && (!D.sample || LOCAL)) { saveBtn.hidden = false; if (window.rcSave) window.rcSave.warm(); }
    show(s ? s - 1 : 0);
    if (STILL) stopClip();
    // a card picked on the Recap tab opens finished and paused, so it doesn't play the rest of the recap by itself
    else if (s && /[#&]still/.test(location.hash)) { jumped = true; settle(); setIf('paused', true); setIf('playing', false); saveReady(); one('[data-act="togglePause"]').setAttribute('aria-label', 'Resume'); }
    last = performance.now();
    requestAnimationFrame(tick);
    // local testing only: jump to card c (1-based) at time ms, paused, for screenshots
    if (LOCAL) window.__rcSeek = function (c, ms) { setPaused(true); show(c - 1); st.elapsed = ms; draw(); };
  }

  load().then(start).catch(function (e) {
    var c = (e && e.code) || 'upstream';
    if (DEMO) tellSite({ rc: 'clip', ok: false, code: c });
    if (c === 'sign_in') gate('Sign in to see your recap', 'Your Season Recap is private to your account.', '/#signin', 'Sign in');
    else if (c === 'not_owner') gate('Not your recap', 'This recap belongs to another account. Sign in with the account that imported this league.', '/', 'Back to TradeMetric');
    else if (c === 'private') gate('Private league', 'Import this league on TradeMetric with your ESPN codes on this device, then open your recap again.', '/#welcome', 'Import league');
    else if (c === 'unsupported') gate('ESPN and Sleeper leagues only, for now', 'Season Recap works with ESPN and Sleeper leagues. More platforms are coming.', '/', 'Back to TradeMetric');
    else if (c === 'no_league') gate('No league yet', 'Import your league on TradeMetric, then come back for your recap.', '/#welcome', 'Import league');
    else if (c === 'not_found' || c === 'team_not_found') gate('League not found', "We couldn't find that league for this season.", '/', 'Back to TradeMetric');
    else gate("Couldn't load your recap", 'Something went wrong on our side. Try again in a minute.', location.href, 'Try again');
  });
})();
