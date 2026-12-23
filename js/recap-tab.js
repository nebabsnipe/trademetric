/* Recap tab: the screen people see before they start the recap slideshow.
   A phone-shaped frame in the middle plays the recap's real cards one after another (the recap page itself, opened with
   ?tab=1, so its own top bar with the progress marks, the card counter and the pause button is the real thing).
   Either side sit the neighbouring cards as small live previews, each still on its finished frame. The row always
   follows the card that is playing: when the clip moves on, the whole row slides one step. It can also be moved by
   hand (arrows, sideways scroll, drag or swipe, arrow keys), which pauses the clip on the card that lands in the middle.
   The clip plays by itself once per sign-in. After that it rests on a finished card, and Watch again is the way to replay.
   Under the frame is one see-through button that opens the full slideshow. Until the recap has been watched once the
   frame plays a sample league and the side previews are blurred and locked. Opening the recap unlocks them; the reveal
   plays once the user comes back out of it.
   Drawn by renderProTab (js/offseason.js) through rcTabRender. Styles: css/recap-tab.css. The recap page's side of the
   conversation is in js/recap.js (search for TAB and MINI). */
(function () {
  // The recap's cards, in order (same names as the slideshow's own card list).
  var CARDS = [['leagueTrades', 'League trades'], ['myTrades', 'Your trades'], ['best', 'Best trade'], ['worst', 'Worst trade'], ['defining', 'Defining trade'], ['fleece', 'Biggest fleece'],
    ['waivers', 'Waiver wire'], ['timelapse', 'Season timelapse'], ['bestWeeks', 'Best weeks'], ['beatdown', 'Biggest beatdown'], ['clutch', 'Clutch'], ['share', 'Your recap card']];
  var REPLAY = '<svg class="rc-again-i" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v5h-5"/></svg>';
  var SAVE_I = '<span class="rc-savev-i"><svg class="rc-savev-dl" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 15.5V18a1.5 1.5 0 0 0 1.500 1.500h11A1.500 1.500 0 0 0 19 18v-2.500"/></svg><svg class="rc-savev-ok" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.500 12.500l4.200 4.200L18.500 8"/></svg><i class="rc-savev-ring"></i></span>';
  var VIDEO_I = '<span class="rc-savev-i"><svg class="rc-savev-dl" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6.5" width="12.5" height="11" rx="2"/><path d="M15.5 10.5l5-3v9l-5-3"/></svg><svg class="rc-savev-ok" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.500 12.500l4.200 4.200L18.500 8"/></svg><i class="rc-savev-ring"></i></span>';
  var CLOSE_I = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg>';
  var CHEV = function (d) { return '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>'; };
  var reduce = function () { return window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; };
  var T = { el: null, cards: CARDS, cur: 0, unlocked: false, clip: null, mine: false, fresh: false, noReal: '', inView: true, io: null, paused: false,
    data: null, dataKey: null, drag: null, going: false, wheel: 0, wheelAt: 0, save: null };   // save: the video being made or waiting for one more tap ({ ctl } or { blob, name })
  var SEEN_LS = 'tm-recap-seen';   // this browser's copy of "watched", so the screen does not flash the locked look on load

  function season() { var n = new Date(); return n.getMonth() >= 7 ? n.getFullYear() : n.getFullYear() - 1; }
  function q(sel) { return T.el.querySelector(sel); }
  function qa(sel) { return Array.prototype.slice.call(T.el.querySelectorAll(sel)); }
  function phone() { return window.innerWidth < 700; }
  function isOpen() { return !!document.getElementById('rcx'); }
  function live() { return T.el && T.el.isConnected && document.body.dataset.tab === 'recap' && !T.el.closest('[hidden]'); }

  /* ---------- has this account watched its recap? ----------
     Kept per league and season ("<league id>:<year>") in the account's saved data (S.acct.recapSeen, the same place as the
     other per-account settings), so it follows the user to every device. The slideshow also notes it in this browser. */
  function myLeague() {   // the league the recap opens for: the same choice js/recap.js makes
    try {
      var src = S && S.real && S.real.src;
      if (src && (src.type === 'espn' || src.type === 'sleeper') && src.league) return String(src.league);   // the league on screen
      // otherwise a saved league: ESPN first, then Sleeper
      var ls = (S && S.leagues) || [];
      var e = ls.find(function (x) { return /^espn:/.test(x.key); }) || ls.find(function (x) { return /^sleeper:/.test(x.key); });
      return e ? e.key.split(':')[1] : '';
    } catch (x) { return ''; }
  }
  /* which platform a league id belongs to, so the recap page asks for the right one */
  function srcOf(l) {
    try {
      var src = S && S.real && S.real.src;
      if (src && String(src.league) === String(l)) return src.type;
      var e = ((S && S.leagues) || []).find(function (x) { return x.key.split(':')[1] === String(l); });
      return e ? e.key.split(':')[0] : '';
    } catch (x) { return ''; }
  }
  function seenKey() { return (myLeague() || 'all') + ':' + season(); }   // 'all': no league yet, the unlock still counts for this account
  /* The browser copy is shared by everyone who signs in on this browser, so each entry says whose it is
     ({ t: time, u: user id }) and only counts for that user. Older entries without a user never unlock anything. */
  function uid() { return (typeof USER !== 'undefined' && USER && USER.id) || ''; }
  function localAll() { try { return JSON.parse(localStorage.getItem(SEEN_LS) || '{}') || {}; } catch (e) { return {}; } }
  function localMine(k) { var v = localAll()[k], u = uid(); return !!(u && v && typeof v === 'object' && v.u === u); }
  /* Right after sign-in the saved data on screen can still be the previous user's on this browser, until the account
     loads. Only read or write the account's "watched" list once it is this user's own. */
  function acctReady() { var u = uid(); try { return !!(u && S && (S.owner === u || (typeof CLOUD !== 'undefined' && CLOUD.ready))); } catch (e) { return false; } }
  function acctSeen() { if (!acctReady()) return {}; try { return (typeof acctGet === 'function' && acctGet('recapSeen', null)) || {}; } catch (e) { return {}; } }
  function markSeen(k) {
    var u = uid(); if (!k || !u) return;
    var l = localAll(); if (!localMine(k)) { l[k] = { t: Date.now(), u: u }; try { localStorage.setItem(SEEN_LS, JSON.stringify(l)); } catch (e) {} }
    var a = acctSeen(); if (acctReady() && !a[k] && typeof acctSet === 'function') { var n = {}; for (var x in a) n[x] = a[x]; n[k] = l[k].t || Date.now(); try { acctSet('recapSeen', n); } catch (e) {} }
  }
  function unlockedNow() {
    var k = seenKey(); if (!k) return false;
    var a = !!acctSeen()[k], l = localMine(k);
    if (a !== l && acctReady()) markSeen(k);   // one copy has it and the other does not: bring them level (the browser copy only counts if it is this user's)
    return a || l;
  }

  /* ---------- the clip in the frame ----------
     The sample league until the recap has been watched, then the user's own league. If their own recap cannot load,
     the sample plays instead. */
  function ownLeague() { var l = myLeague(); return T.unlocked && l && T.noReal !== l ? l : ''; }
  function pageFor(l) { var sc = l && srcOf(l); return l ? '&league=' + encodeURIComponent(l) + '&year=' + season() + (sc ? '&src=' + sc : '') : '&sample=1'; }
  function setClip() {
    var f = q('.rc-clip'), l = ownLeague(), p = pageFor(l), u = '/recap?tab=1' + (spent() ? '&still=1' : '') + p; if (!f) return;
    if (T.clip !== p) { T.clip = p; T.mine = false; T.data = null; T.dataKey = null; T.cur = 0; T.paused = T.atRest = spent(); f.removeAttribute('data-on'); f.src = u; badge(); dropMinis(); place(); }
    sync();
  }
  /* The clip plays by itself once per sign-in. The note says whose turn is used up; signing in clears it (js/app.js). */
  var AUTO_LS = 'tm-recap-auto';
  function spent() { if (T.playing) return false; try { return localStorage.getItem(AUTO_LS) === uid(); } catch (e) { return !!T.played; } }
  function spend() { T.played = T.playing = true; try { localStorage.setItem(AUTO_LS, uid()); } catch (e) {} }
  function rest() { if (!T.el) return; if (T.playing) { T.atRest = true; T.playing = false; post({ rc: 'stop' }); T.paused = true; } tapLabel(); }   // the one play is over, or was left: stay still from here on
  function post(msg) { var f = T.el && q('.rc-clip'); try { if (f && f.contentWindow) f.contentWindow.postMessage(msg, location.origin); } catch (e) {} }
  /* the clip only runs while it can be seen: not when the browser tab is hidden, the frame is off screen, another site
     tab is showing or the slideshow is open on top */
  function sync() { post({ rc: 'hold', on: !!(document.hidden || !T.inView || !live() || isOpen() || (T.save && T.save.ctl)) }); }
  function badge() { var b = q('.rc-badge b'); if (b) b.textContent = T.mine ? 'Your league' : 'Sample league'; saveVis(); }
  /* the side previews ask for the recap the clip already loaded, so it is only fetched once (called by js/recap.js) */
  window.rcTabData = function (league) { return T.data && T.dataKey === String(league || '') ? T.data : null; };

  /* ---------- side cards ---------- */
  function sideHtml() {
    return T.cards.map(function (c, i) {
      return '<div class="rc-side" role="button" data-rc-i="' + i + '"><span class="rc-prev"></span>' +
        '</div>';
    }).join('');
  }
  /* the side cards follow the cards the playing recap really has (a recap can leave some out) */
  function setCards(keys) {
    var keep = CARDS.filter(function (c) { return c[0] === 'share' || keys.indexOf(c[0]) >= 0; });
    if (!keep.length || keep.map(function (c) { return c[0]; }).join() === T.cards.map(function (c) { return c[0]; }).join()) return;
    T.cards = keep; T.cur = Math.min(T.cur, keep.length - 1);
    q('.rc-track').innerHTML = sideHtml();
  }
  function dropMinis() { qa('.rc-mini').forEach(function (f) { f.remove(); }); }
  /* how far card i sits from the middle: 0 is the card playing in the frame, -1 the nearest on the left, 1 the nearest on the right.
     The row wraps round, so after the last card comes the first and there is never an empty place. */
  function dist(i) { var n = T.cards.length, d = ((i - T.cur) % n + n) % n; return d > n / 2 ? d - n : d; }
  /* each card near the middle gets a small live copy of itself: the recap page showing just that card, still on its finished frame */
  function minis() {
    if (!T.data) return;
    var reach = phone() ? 1 : 2, tail = pageFor(T.dataKey);
    qa('.rc-side').forEach(function (b, i) {
      if (Math.abs(dist(i)) > reach || b.querySelector('.rc-mini')) return;
      var f = document.createElement('iframe');
      f.className = 'rc-mini'; f.title = ''; f.tabIndex = -1; f.setAttribute('aria-hidden', 'true');
      f.addEventListener('load', function () { setTimeout(function () { f.setAttribute('data-on', ''); }, 200); });
      f.src = '/recap?mini=' + T.cards[i][0] + tail;
      b.querySelector('.rc-prev').appendChild(f);
    });
  }

  function build() {
    T.el.innerHTML = '<div class="rc-tab">' +
      '<h1 class="rc-h">Recap <span>' + season() + '</span></h1>' +
      '<div class="rc-row" tabindex="0" role="group" aria-label="Recap cards. Left and right arrow keys move through them.">' +
        '<button class="rc-arrow" type="button" data-rc-move="-1" aria-label="Previous card">' + CHEV('M14.5 5.5L8 12l6.5 6.5') + '</button>' +
        '<div class="rc-rail">' +
          '<div class="rc-track">' + sideHtml() + '</div>' +
          '<div class="rc-frame">' +
            /* the screen is exactly the recap's own shape (390:844) and the clip fills it edge to edge */
            '<div class="rc-screen"><iframe class="rc-clip" title="" tabindex="-1" aria-hidden="true" loading="eager"></iframe></div>' +
            '<span class="rc-badge"><b></b></span>' +
            /* a see-through layer over the clip: a tap is passed to whatever is under it (the clip's own arrows and pause button, or the card, which pauses) */
            '<button class="rc-tap" type="button" aria-label="Pause the preview"></button>' +
          '</div>' +
        '</div>' +
        '<button class="rc-arrow" type="button" data-rc-move="1" aria-label="Next card">' + CHEV('M9.5 5.5L16 12l-6.5 6.5') + '</button>' +
      '</div>' +
      /* under the frame: Watch again, then (once the recap has been watched) Save photo and a small round Save video */
      '<div class="rc-acts">' +
        '<button class="rc-again" type="button">' + REPLAY + '<span class="rc-again-t"></span></button>' +
        '<span class="rc-saves" hidden>' +
          '<button class="rc-savep" type="button" data-state="idle" aria-label="Save this card as a photo">' + SAVE_I + '<span class="rc-savep-t">Save photo</span></button>' +
          '<span class="rc-savev-w"><button class="rc-savev" type="button" data-state="idle" aria-label="Save video" data-tip="Save video">' + VIDEO_I + '<span class="rc-savev-t"></span></button>' +
            '<button class="rc-savev-x" type="button" aria-label="Cancel saving the video" title="Cancel" hidden>' + CLOSE_I + '</button></span>' +
        '</span>' +
      '</div>' +
      '<div class="rc-vtoast" role="status" aria-live="polite" hidden></div>' +
      '<p class="rc-hint"></p>' +
    '</div>';
    T.cur = 0; T.clip = null; T.data = null; T.dataKey = null; T.paused = false; T.going = false; T.drag = null;
    if (T.save && T.save.ctl) T.save.ctl.cancelled = true; T.save = null;
    var clip = q('.rc-clip'); clip.addEventListener('load', function () { setTimeout(function () { clip.setAttribute('data-on', ''); }, 150); });
    if (T.io) T.io.disconnect();
    T.inView = true; T.io = null;
    if ('IntersectionObserver' in window) { T.io = new IntersectionObserver(function (en) { T.inView = en[en.length - 1].isIntersecting; if (!live()) rest(); sync(); }, { threshold: .01 }); T.io.observe(q('.rc-frame')); }
    bindRow(q('.rc-row'));
    paint();
    setClip();
  }

  /* everything that differs between "not watched yet" and "watched" */
  function paint() {
    var u = T.unlocked, root = q('.rc-tab');
    root.dataset.state = u ? 'unlocked' : 'locked';
    badge();
    q('.rc-again-t').textContent = u ? 'Watch again' : 'Watch your recap';
    q('.rc-hint').textContent = u ? 'Scroll or pick any card to jump in.' : 'Open your recap to unlock every card.';
    saveVis();
    tapLabel();
    place();
  }

  /* where each side card sits. The frame is the middle place of one long row of every card; a card's place, size and
     fade come from how far it is from the middle (shift: how far the row is being dragged, in cards). */
  function place(shift, jump) {
    if (!T.el || !q('.rc-tab')) return;
    var root = q('.rc-tab'), fw = q('.rc-frame').offsetWidth || 260, ph = phone(), gap = ph ? 12 : 20, u = T.unlocked, n = T.cards.length;
    root.style.setProperty('--rc-fs', (fw / 390).toFixed(4));   // the recap is drawn 390 wide and shrunk to the frame
    var x1 = fw / 2 + gap + fw * .39, x2 = x1 + fw * .39 + 16 + fw * .31, x3 = x2 + fw * .5;
    /* place, size, fade and blur at 0, 1, 2 and 3+ cards from the middle */
    var P = [[0, 1, 0, 0], [x1, .78, .34, 0], [x2, .62, ph ? 0 : .14, 1], [x3, .5, 0, 1]];
    T.step = x1; shift = shift || 0;
    qa('.rc-side').forEach(function (b, i) {
      var d = dist(i) + shift, a = Math.min(3, Math.abs(d)), lo = Math.floor(a), hi = Math.min(3, lo + 1), t = a - lo, A = P[lo], B = P[hi];
      var v = [0, 1, 2, 3].map(function (k) { return A[k] + (B[k] - A[k]) * t; });
      var was = +b.dataset.d, now = Math.round(d), far = jump || (was === was && Math.abs(now - was) > 3);   // a card going round the back does not fly across the screen
      if (far) b.style.transition = 'none';
      b.style.setProperty('--x', ((d < 0 ? -1 : 1) * v[0]).toFixed(1) + 'px'); b.style.setProperty('--s', v[1].toFixed(3));
      b.style.setProperty('--o', v[2].toFixed(3)); b.style.setProperty('--b', v[3].toFixed(2) + 'px');
      if (far) { void b.offsetWidth; b.style.transition = ''; }
      b.dataset.d = now;
      var on = now !== 0 && Math.abs(now) <= (ph ? 1 : 2);
      if (on) b.removeAttribute('data-off'); else b.setAttribute('data-off', '');
      b.tabIndex = on && u ? 0 : -1;
      if (on) { b.removeAttribute('aria-hidden'); b.setAttribute('aria-label', (u ? 'Open card ' : 'Locked: card ') + (i + 1) + ' of ' + n + ', ' + T.cards[i][1]); if (u) b.removeAttribute('aria-disabled'); else b.setAttribute('aria-disabled', 'true'); }
      else b.setAttribute('aria-hidden', 'true');
    });
    minis();
  }
  /* move the row by hand: the clip pauses and jumps to the card that is now in the middle */
  function step(k) {
    var n = T.cards.length; if (!k || n < 2) return;
    T.cur = ((T.cur + k) % n + n) % n; T.paused = true;
    post({ rc: 'go', i: T.cur, pause: true });
    place(0, reduce()); tapLabel();
  }
  function tapLabel() { var b = q('.rc-tap'); if (b) b.setAttribute('aria-label', !T.unlocked ? 'Watch your recap' : !T.playing ? 'Open this card' : T.paused ? 'Play the preview' : 'Pause the preview'); }

  /* sideways scroll, drag and swipe on the row */
  function bindRow(row) {
    row.addEventListener('wheel', function (e) {
      var dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
      if (!dx) return;
      e.preventDefault();
      var now = Date.now(); if (now - T.wheelAt < 340) return;   // one card per flick
      T.wheel += dx;
      if (Math.abs(T.wheel) >= 30) { step(T.wheel > 0 ? 1 : -1); T.wheel = 0; T.wheelAt = now; }
    }, { passive: false });
    row.addEventListener('pointerdown', function (e) {
      if ((e.pointerType === 'mouse' && e.button !== 0) || e.target.closest('.rc-arrow')) return;
      T.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, moved: false };
    });
    row.addEventListener('pointermove', function (e) {
      var g = T.drag; if (!g || e.pointerId !== g.id) return;
      g.dx = e.clientX - g.x;
      if (!g.moved) {
        if (Math.abs(g.dx) < 8 || Math.abs(g.dx) < Math.abs(e.clientY - g.y)) return;
        g.moved = true; q('.rc-tab').classList.add('rc-dragging');
        try { row.setPointerCapture(g.id); } catch (x) {}
      }
      place(Math.max(-2.4, Math.min(2.4, g.dx / T.step)));
    });
    function up(e) {
      var g = T.drag; if (!g || e.pointerId !== g.id) return;
      T.drag = null;
      if (!g.moved) return;
      T.dragEnd = Date.now();
      q('.rc-tab').classList.remove('rc-dragging');
      var k = e.type === 'pointercancel' ? 0 : -Math.round(Math.max(-2, Math.min(2, g.dx / (T.step * .7))));   // snaps to the nearest card
      if (k) step(k); else place();
    }
    row.addEventListener('pointerup', up); row.addEventListener('pointercancel', up);
    row.addEventListener('dragstart', function (e) { e.preventDefault(); });
    /* resting the mouse on a side card plays its animation once */
    row.addEventListener('mouseover', function (e) {
      var b = e.target.closest('.rc-side'); if (!b || !T.unlocked || reduce() || (e.relatedTarget && b.contains(e.relatedTarget))) return;
      var f = b.querySelector('.rc-mini'); try { if (f && f.contentWindow) f.contentWindow.postMessage({ rc: 'play' }, location.origin); } catch (x) {}
    });
  }

  /* a tap on the clip goes to whatever sits under it inside the clip: its arrows, its pause button, or the card itself (which pauses) */
  function tapClip(e) {
    if (!T.unlocked) { play(); return; }   // still locked: clicking into the video opens the recap
    var f = q('.rc-clip');
    if (e.detail !== 0) {
      try {
        var r = f.getBoundingClientRect(), k = r.width / 390, el = f.contentDocument.elementFromPoint((e.clientX - r.left) / k, (e.clientY - r.top) / k), b = el && el.closest('[data-act]');
        if (b && (T.playing || b.dataset.act !== 'togglePause')) { b.click(); return; }
      } catch (x) {}
    }
    if (!T.playing) { openAt(T.cur + 1, true); return; }   // at rest: opens this card, the same as a side card does
    post({ rc: 'toggle' });
  }

  /* ---------- Save photo (js/recap-save.js) and Save video (js/recap-video-save.js): the buttons under the frame ----------
     Only for the user's own league, after the recap has been watched: hidden while locked, and never for the sample league.
     Save photo saves the card showing in the frame; Save video is the small round button beside it. Separate code, separate files. */
  function ownData() { return T.unlocked && T.mine && T.data && !T.data.sample ? T.data : null; }
  function saveVis() {
    var w = T.el && q('.rc-saves'); if (!w) return;
    var on = !!(ownData() && window.rcVideoSave && window.rcSave);
    if (on && w.hidden) window.rcSave.warm();
    if (!on && T.save) { if (T.save.ctl) T.save.ctl.cancelled = true; T.save = null; saveSet('idle'); }
    w.hidden = !on; q('.rc-tab').classList.toggle('rc-has-save', on);
  }
  function saveSet(state, text) {
    var b = T.el && q('.rc-savev'); if (!b) return;
    b.dataset.state = state; b.setAttribute('aria-busy', state === 'busy' ? 'true' : 'false');
    q('.rc-savev-t').textContent = text || (state === 'tap' ? 'Tap to save' : '');   // the round button only shows words while it works
    q('.rc-savev-x').hidden = state !== 'busy';
  }
  function vToast(msg) {
    var el = T.el && q('.rc-vtoast'); if (!el) return;
    el.textContent = msg; el.hidden = false; void el.offsetWidth; el.classList.add('rc-on');
    clearTimeout(T.toastT); T.toastT = setTimeout(function () { el.classList.remove('rc-on'); setTimeout(function () { if (!el.classList.contains('rc-on')) el.hidden = true; }, 260); }, 2400);
  }
  function saveDone(how, made) {
    if (how === 'tap') { T.save = made; saveSet('tap'); return; }   // the phone wants a fresh tap before it opens the share sheet
    T.save = null;
    if (how === 'cancelled') { saveSet('idle'); return; }
    saveSet('done'); vToast('Saved');
    setTimeout(function () { if (!T.save) saveSet('idle'); }, 1500);
  }
  function saveFail(e) { T.save = null; saveSet('idle'); vToast("Couldn't save. Try again."); window.rcVideoSave.report(e); }
  function saveVideo() {
    var V = window.rcVideoSave, D = ownData(); if (!V || !D) return;
    if (T.save && T.save.blob) { var made = T.save; V.deliver(made.blob, made.name, 'My ' + D.league.year + ' season recap').then(function (how) { saveDone(how === 'tap' ? 'cancelled' : how, made); }, saveFail); return; }
    if (T.save) return;   // already working: a second click does nothing (the small x cancels)
    var ctl = { cancelled: false }, title = 'My ' + D.league.year + ' season recap';
    T.save = { ctl: ctl }; saveSet('busy', 'Saving… 0%');
    post({ rc: 'hold', on: true });   // the preview rests while the video is made, so the phone has less to do
    V.make(D, { ctl: ctl, progress: function (p) { if (T.save && T.save.ctl === ctl && T.el) q('.rc-savev-t').textContent = 'Saving… ' + Math.round(p * 100) + '%'; } })
      .then(function (made) { if (ctl.cancelled) return; return V.deliver(made.blob, made.name, title).then(function (how) { saveDone(how, made); }); })
      .catch(function (e) { if (ctl.cancelled || (e && e.cancelled)) return; saveFail(e); })
      .then(function () { if (T.el && T.el.isConnected) sync(); });
  }
  /* Save photo: the card in the frame, finished, as a 1080x1920 PNG (the same image as Save card in the slideshow) */
  window.rcShotData = function () { return ownData(); };   // the off-screen copy of the card reuses the recap the frame already loaded
  function photoSet(state) { var b = T.el && q('.rc-savep'); if (!b) return; b.dataset.state = state; b.setAttribute('aria-busy', state === 'busy' ? 'true' : 'false'); q('.rc-savep-t').textContent = state === 'done' ? 'Saved' : 'Save photo'; }
  function savePhoto() {
    var P = window.rcSave, D = ownData(), c = T.cards[T.cur]; if (!P || !D || !c || T.photo) return;   // one at a time
    var n = 0; CARDS.forEach(function (x, i) { if (x[0] === c[0]) n = i + 1; });
    T.photo = true; photoSet('busy');
    if (!T.paused) post({ rc: 'toggle' });   // the clip pauses on the card being saved
    P.card({ key: c[0] })
      .then(function (blob) { return P.deliver(blob, P.name(D.league.year, n, c[0]), 'My ' + D.league.year + ' recap'); })
      .then(function (how) {
        T.photo = false;
        if (how === 'cancelled') { photoSet('idle'); return; }
        photoSet('done'); vToast('Saved');
        setTimeout(function () { if (!T.photo) photoSet('idle'); }, 1500);
      }, function (e) { T.photo = false; photoSet('idle'); vToast("Couldn't save. Try again."); P.report(e, 'tab-' + c[0]); });
  }
  function saveCancel() { if (!T.save || !T.save.ctl) return; T.save.ctl.cancelled = true; T.save = null; saveSet('idle'); sync(); }

  /* open the slideshow on top of the site (the layer is drawn by js/offseason.js) */
  function openAt(card, still) { if (isOpen() || typeof tmoRecapOpen !== 'function') return; rest(); tmoRecapOpen(card || 1, still); sync(); }
  /* opening the recap is what unlocks the side cards: noted the moment it opens (so it does not depend on the recap
     loading), and the reveal plays when the user comes back out of it */
  function play() {
    if (T.going || isOpen()) return;
    T.going = true;
    if (!T.unlocked) { T.watching = true; T.fresh = true; markSeen(seenKey()); }
    openAt(1);
  }

  /* drawn by renderProTab whenever the Recap tab is shown to a signed-in user */
  window.rcTabRender = function (el) {
    T.el = el;
    document.body.classList.add('rc-on');
    var u = unlockedNow();
    if (isOpen() && u && !T.unlocked && el.querySelector('.rc-tab')) return;   // just watched: the unlock plays when the slideshow closes
    if (!el.querySelector('.rc-tab')) { T.unlocked = u; T.user = uid(); T.playing = false; build(); return; }
    if (T.user !== uid()) { T.user = uid(); T.playing = false; T.clip = null; }   // someone else signed in: their own turn
    if (T.atRest && !spent()) T.clip = null;   // signed out and back in: it may play once more
    if (u !== T.unlocked) { T.unlocked = u; paint(); } else place(0, true);
    setClip();
  };
  /* called when the Recap tab shows something else (signed out) */
  window.rcTabOff = function () { document.body.classList.remove('rc-on'); T.el = null; T.playing = false; T.user = ''; };

  /* messages from the recap pages this screen loads (js/recap.js): the clip says what it is playing, which card it is
     on and whether it is paused, and the slideshow says when the last card was reached */
  window.addEventListener('message', function (e) {
    var d = e.data;
    if (e.origin !== location.origin || !d || !T.el || !T.el.isConnected) return;
    var f = q('.rc-clip'), mine = f && e.source === f.contentWindow;
    if (d.rc === 'clip') {
      if (!mine) return;
      if (d.ok && !d.sample && String(d.league) !== ownLeague()) return;   // a late word from the league that was on screen before a switch
      if (d.ok) {
        T.mine = !d.sample; badge();
        T.data = d.data || null; T.dataKey = d.sample ? '' : String(d.league); saveVis();
        if (d.cards) setCards(d.cards);
        dropMinis(); place(0, true); sync();
      }
      else if (ownLeague()) { T.noReal = myLeague(); setClip(); }   // their own recap would not load: the sample plays instead
    } else if (d.rc === 'card') {
      if (!mine || T.drag && T.drag.moved) return;
      T.paused = !!d.paused;
      if (!d.paused && live() && !isOpen() && !T.playing) spend();
      tapLabel();
      if (!d.paused && live() && T.inView && !isOpen()) T.watching = true;   // the video has played on screen: watched "at all"
      if (d.i !== T.cur && d.i >= 0 && d.i < T.cards.length) { T.cur = d.i; place(0, reduce()); }
    } else if (d.rc === 'ended') {
      if (mine) { T.playing = false; T.atRest = true; tapLabel(); }
    } else if (d.rc === 'paused') {
      if (mine) { T.paused = !!d.on; tapLabel(); }
    } else if (d.rc === 'watched' && d.league) {
      var k = d.league + ':' + d.year;
      markSeen(k);
      if (!T.unlocked && k === seenKey()) T.fresh = true;
    }
  });

  /* the one-time unlock, played when the user comes back out of the recap: the cards nearest the frame open first and
     the outer ones follow, each un-blurring, fading up and settling a few pixels into place while its lock fades out */
  function unlock() {
    T.fresh = false; T.noReal = '';
    if (T.unlocked || !T.el || !T.el.isConnected) return;
    markSeen(seenKey());
    rest();   // the video stops where it is
    var root = q('.rc-tab'), sides = qa('.rc-side:not([data-off])'), stepMs = reduce() ? 0 : 140;
    sides.forEach(function (b) { b.style.setProperty('--d', (Math.abs(+b.dataset.d) - 1) * stepMs + 'ms'); });
    var span = reduce() ? 0 : (Math.max.apply(null, sides.map(function (b) { return Math.abs(+b.dataset.d); }).concat(1)) - 1) * stepMs + 800;
    if (span) root.classList.add('rc-revealing');
    T.unlocked = true; paint();
    setTimeout(function () { root.classList.remove('rc-revealing'); qa('.rc-side').forEach(function (b) { b.style.removeProperty('--d'); }); if (live()) setClip(); }, span);   // then their own league takes over the frame, at rest
  }

  /* clicking out of the video at any point, once it has played, unlocks the side cards and pauses it */
  document.addEventListener('pointerdown', function (e) {
    if (!live() || T.unlocked || !T.watching || isOpen() || !q('.rc-tab')) return;
    var t = e.target; if (t.closest && (t.closest('.rc-frame') || t.closest('.rc-again'))) return;
    T.justOpened = Date.now(); unlock();
  }, true);
  document.addEventListener('click', function (e) {
    if (!live()) return;
    var t = e.target;
    if (T.dragEnd && Date.now() - T.dragEnd < 350) return;   // the end of a drag is not a click
    if (t.closest('.rc-again') && T.el.contains(t)) { play(); return; }
    if (t.closest('.rc-savev-x') && T.el.contains(t)) { saveCancel(); return; }
    if (t.closest('.rc-savev') && T.el.contains(t)) { saveVideo(); return; }
    if (t.closest('.rc-savep') && T.el.contains(t)) { savePhoto(); return; }
    if (t.closest('.rc-tap') && T.el.contains(t)) { tapClip(e); return; }
    var mv = t.closest('[data-rc-move]');
    if (mv && T.el.contains(mv)) { step(+mv.dataset.rcMove); return; }
    var c = t.closest('.rc-side');
    if (c && T.el.contains(c) && !c.hasAttribute('data-off')) pick(c);
  });
  /* a side card: opens the slideshow at that card, or gives a small shake while it is still locked */
  function pick(c) {
    if (T.unlocked) { if (T.justOpened && Date.now() - T.justOpened < 700) return; openAt(+c.dataset.rcI + 1, true); return; }
    if (reduce()) return;
    c.classList.remove('rc-shake'); void c.offsetWidth; c.classList.add('rc-shake');
    setTimeout(function () { c.classList.remove('rc-shake'); }, 400);
  }
  document.addEventListener('keydown', function (e) {
    if (e.defaultPrevented || !live() || isOpen() || e.metaKey || e.ctrlKey || e.altKey) return;
    var a = document.activeElement, row = q('.rc-row'), free = !a || a === document.body || a === document.documentElement, inRow = row && a && row.contains(a);
    /* left and right move the row while it has the focus */
    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && inRow) { e.preventDefault(); step(e.key === 'ArrowLeft' ? -1 : 1); return; }
    /* Space pauses and plays the clip, unless a button has the focus */
    if (e.key === ' ' && (free || a === row)) { e.preventDefault(); if (T.playing) post({ rc: 'toggle' }); return; }
    if ((e.key === 'Enter' || e.key === ' ') && a && a.classList && a.classList.contains('rc-side') && T.el.contains(a)) { e.preventDefault(); pick(a); return; }
    /* Enter anywhere on the screen starts the recap, unless another control has the focus */
    if (e.key === 'Enter' && free) { e.preventDefault(); play(); }
  });
  /* back from the slideshow */
  document.addEventListener('tm-recap-close', function () { if (!T.el || !T.el.isConnected) return; T.going = false; if (T.fresh || (!T.unlocked && T.watching)) unlock(); sync(); });
  document.addEventListener('visibilitychange', function () { if (T.el && T.el.isConnected) sync(); });
  var rz = 0;
  window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(function () { if (live()) place(0, true); }, 80); });
})();
