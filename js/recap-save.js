/* TradeMetric Season Recap: "Save card". One shared function that turns a recap card into a 1080x1920 PNG.
   No libraries. The card is not screenshotted from the screen: the recap page is opened a second time, off screen,
   showing only that card on its finished frame (/recap?shot=<card key>, see js/recap.js), with no top bar or buttons
   and a small TradeMetric footer. That finished card is then drawn by the browser itself onto a canvas, with the
   fonts packed inside so the text always looks right.

   window.rcSave.card({ key })                  -> Promise<Blob>   the PNG of that card
   window.rcSave.name(year, number, key)        -> 'trademetric-recap-2026-03-best-trade.png'
   window.rcSave.deliver(blob, name, title, s)  -> Promise<'shared' | 'saved' | 'cancelled'>   share sheet on phones, download elsewhere
   window.rcSave.report(error, where)           logs a failed save to Sentry
   window.rcSave.warm()                         fetches the fonts ahead of time so the first save is quick */
(function () {
  var W = 1080, H = 1920, CH = 844, CW = CH * W / H;   // the card is drawn 474.75 x 844 and scaled up to 1080 x 1920
  var SLUG = { leagueTrades: 'league-trades', myTrades: 'your-trades', best: 'best-trade', worst: 'worst-trade', defining: 'defining-trade', fleece: 'biggest-fleece',
    waivers: 'waiver-wire', timelapse: 'season-timelapse', bestWeeks: 'best-weeks', beatdown: 'biggest-beatdown', clutch: 'clutch', share: 'recap-card' };

  function name(year, n, key) { return 'trademetric-recap-' + year + '-' + (n < 10 ? '0' : '') + n + '-' + (SLUG[key] || 'card') + '.png'; }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  /* ---------- fonts: the site's own font files, packed into the image so it never falls back to a system font ---------- */
  var sheets = {}, fileCache = {};
  function fontSheet(doc) {
    var link = (doc || document).querySelector('link[rel="stylesheet"][href*="fonts.googleapis.com"]');
    if (!link) return Promise.reject(new Error('recap-save: no font stylesheet'));
    if (sheets[link.href]) return sheets[link.href];
    var fontCss = sheets[link.href] = fetch(link.href).then(function (r) { if (!r.ok) throw new Error('recap-save: fonts ' + r.status); return r.text(); })
      .then(function (css) { return (css.match(/@font-face\s*\{[^}]*\}/g) || []).map(function (b) { return { css: b, url: (/url\(([^)]+)\)/.exec(b) || [])[1], ranges: ranges(b) }; }); });
    fontCss.catch(function () { delete sheets[link.href]; });
    return fontCss;
  }
  // "unicode-range: U+0000-00FF, U+0131" -> [[0,255],[305,305]]; a block with no range covers everything
  function ranges(block) {
    var m = /unicode-range:\s*([^;}]+)/.exec(block); if (!m) return null;
    return m[1].split(',').map(function (s) { var p = s.trim().replace(/^U\+/i, '').split('-'); return [parseInt(p[0], 16), parseInt(p[1] || p[0], 16)]; });
  }
  function covers(face, codes) { return !face.ranges || codes.some(function (c) { return face.ranges.some(function (r) { return c >= r[0] && c <= r[1]; }); }); }
  function dataUrl(url) {
    if (!fileCache[url]) {
      fileCache[url] = fetch(url).then(function (r) { if (!r.ok) throw new Error('recap-save: font file ' + r.status); return r.blob(); })
        .then(function (b) { return new Promise(function (res, rej) { var fr = new FileReader(); fr.onload = function () { res(fr.result); }; fr.onerror = function () { rej(new Error('recap-save: font read')); }; fr.readAsDataURL(b); }); });
      fileCache[url].catch(function () { delete fileCache[url]; });
    }
    return fileCache[url];
  }
  // the @font-face rules needed for this text, with each font file written into the rule itself
  function fontsFor(text, doc) {
    var codes = [], seen = {};
    Array.from(text).forEach(function (ch) { var c = ch.codePointAt(0); if (!seen[c]) { seen[c] = 1; codes.push(c); } });
    return fontSheet(doc).then(function (faces) {
      var need = faces.filter(function (f) { return f.url && covers(f, codes); });
      return Promise.all(need.map(function (f) { return dataUrl(f.url.replace(/["']/g, '')).then(function (d) { return f.css.replace(f.url, '"' + d + '"'); }); }));
    }).then(function (rules) { return rules.join('\n'); });
  }
  function warm() { if (document.querySelector('link[href*="/css/recap.css"]')) fontsFor('TradeMetric trademetric.app 0123456789').catch(function () {}); }   // the recap page only: elsewhere the card page brings its own fonts

  /* ---------- the card, off screen, on its finished frame ---------- */
  function shot(key) {
    return new Promise(function (resolve, reject) {
      var f = document.createElement('iframe'), done = false;
      f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1;
      f.style.cssText = 'position:fixed;left:-10000px;top:0;width:' + CW + 'px;height:' + CH + 'px;border:0;visibility:hidden;pointer-events:none';
      function end(err) { if (done) return; done = true; clearTimeout(timer); window.removeEventListener('message', onMsg); if (err) { f.remove(); reject(err); } else resolve(f); }
      function onMsg(ev) {
        if (ev.source !== f.contentWindow || ev.origin !== location.origin || !ev.data) return;
        if (ev.data.rc === 'shot') end(ev.data.ok ? null : new Error('recap-save: card "' + key + '" has no data'));
        else if (ev.data.rc === 'clip' && ev.data.ok === false) end(new Error('recap-save: card page failed (' + ev.data.code + ')'));
      }
      var timer = setTimeout(function () { end(new Error('recap-save: card page timed out')); }, 15000);
      window.addEventListener('message', onMsg);
      f.src = '/recap?shot=' + encodeURIComponent(key);
      document.body.appendChild(f);
    });
  }

  // The browser draws the finished card (as an SVG picture of the page) onto a 1080x1920 canvas.
  function paint(frame) {
    var doc = frame.contentDocument, root = doc.getElementById('rc-root');
    var css = '';
    Array.prototype.forEach.call(doc.styleSheets, function (s) { try { Array.prototype.forEach.call(s.cssRules, function (r) { css += r.cssText + '\n'; }); } catch (e) {} });   // the font sheet is on another site and is packed separately
    var clone = root.cloneNode(true);
    Array.prototype.forEach.call(clone.querySelectorAll('[hidden],template,script'), function (el) { el.remove(); });
    return fontsFor(clone.textContent, doc).then(function (fonts) {
      var xml = new XMLSerializer().serializeToString(clone);
      var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + CW + ' ' + CH + '">' +
        '<foreignObject x="0" y="0" width="' + CW + '" height="' + CH + '"><div xmlns="http://www.w3.org/1999/xhtml" class="rc-shot" style="width:' + CW + 'px;height:' + CH + 'px">' +
        '<style>' + (fonts + '\n' + css + '\n*{animation:none!important;transition:none!important}').replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</style>' + xml + '</div></foreignObject></svg>';
      return new Promise(function (res, rej) {
        var img = new Image();
        img.onload = function () { res(img); };
        img.onerror = function () { rej(new Error('recap-save: the card picture did not load')); };
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
      });
    }).then(function (img) {
      var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      var x = cv.getContext('2d');
      function draw() { x.fillStyle = '#0d0d0d'; x.fillRect(0, 0, W, H); x.drawImage(img, 0, 0, W, H); }
      draw();
      // Safari reads the packed fonts a moment after the picture loads, so it is drawn a second time
      var again = /^((?!chrome|android|crios|fxios).)*safari/i.test(navigator.userAgent) ? wait(250).then(draw) : Promise.resolve();
      return again.then(function () {
        return new Promise(function (res, rej) { cv.toBlob(function (b) { b && b.size > 20000 ? res(b) : rej(new Error('recap-save: empty image')); }, 'image/png'); });
      });
    });
  }

  function card(o) {
    return shot(o.key).then(function (frame) {
      return paint(frame).then(function (b) { frame.remove(); return b; }, function (e) { frame.remove(); throw e; });
    });
  }

  /* ---------- hand the file over: the share sheet on a phone (save to Photos, post), a download everywhere else ---------- */
  function download(blob, fname) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fname;
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function phone() { return !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches); }
  function deliver(blob, fname, title, alwaysShare) {
    var file = null; try { file = new File([blob], fname, { type: blob.type }); } catch (e) {}
    var can = false; try { can = !!(file && navigator.canShare && navigator.canShare({ files: [file] })); } catch (e) {}
    if (can && (alwaysShare || phone())) {
      return navigator.share({ files: [file], title: title }).then(function () { return 'shared'; }, function (e) {
        if (e && e.name === 'AbortError') return 'cancelled';   // the person closed the share sheet
        download(blob, fname); return 'saved';                  // the phone would not open the sheet: save the file instead
      });
    }
    download(blob, fname); return Promise.resolve('saved');
  }

  // A failed save goes to Sentry. The recap normally opens on top of the site, which is where Sentry is set up.
  function report(err, where) {
    try {
      var S = window.Sentry || (window.parent !== window && window.parent.Sentry);
      if (S && S.captureException) S.captureException(err instanceof Error ? err : new Error(String(err)), { tags: { area: 'recap-save', where: where || 'card' } });
    } catch (e) {}
    if (window.console) console.warn('[recap-save]', err);
  }

  window.rcSave = { card: card, name: name, deliver: deliver, report: report, warm: warm };
})();
