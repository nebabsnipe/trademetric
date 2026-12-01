/* TradeMetric Season Recap: "Save video" on the Recap tab. Makes the short recap clip (the scenes drawn by
   js/recap-video.js) into a 1080x1920, 30 frames a second, silent MP4 on the person's own device. Nothing is uploaded.

   It is not recorded while it plays. Every frame is drawn from the clip's clock (t = 0, 1/30s, 2/30s ...) and handed to
   the browser's own H.264 encoder, so a slow phone still gets a smooth video; it just takes a little longer. The MP4
   file is put together by hand at the bottom of this file (no libraries).
   A browser with no built-in encoder falls back to recording the clip while it plays (MP4 where it can, else WebM).

   window.rcVideoSave.make(data, { progress(0..1), ctl: { cancelled } })  -> Promise<{ blob, name }>
   window.rcVideoSave.deliver(blob, name, title)  -> Promise<'shared' | 'saved' | 'cancelled' | 'tap'>
   window.rcVideoSave.report(error)               logs a failed save to Sentry
   Separate from Save card (js/recap-save.js): saving a card never makes the video, and the other way round. */
(function () {
  var W = 1080, H = 1920, FPS = 30, BITRATE = 8e6;
  var VIDEO_JS = '/js/recap-video.js?v=2';
  var FONT_CSS = 'https://fonts.googleapis.com/css2?family=Inter:wght@500;600;700&family=Kanit:ital,wght@1,800;1,900&display=swap';

  function pause() { return new Promise(function (r) { var c = new MessageChannel(); c.port1.onmessage = function () { r(); }; c.port2.postMessage(0); }); }   // lets the page breathe between frames (not slowed down like a timer)
  function cancelled() { var e = new Error('cancelled'); e.cancelled = true; return e; }

  /* the clip's drawing code and its fonts (the main site does not load every weight the clip uses) */
  function drawing() {
    if (window.rcVideo && window.rcVideo.draw) return Promise.resolve();
    return new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = VIDEO_JS;
      s.onload = function () { window.rcVideo && window.rcVideo.draw ? res() : rej(new Error('recap-video-save: drawing code missing')); };
      s.onerror = function () { rej(new Error('recap-video-save: drawing code did not load')); };
      document.head.appendChild(s);
    });
  }
  function fonts() {
    var need = ['italic 800 100px Kanit', 'italic 900 100px Kanit', '700 40px Inter', '600 40px Inter', '500 40px Inter'];
    var sheet = new Promise(function (res) {
      if (document.querySelector('link[data-rc-vfont]')) return res();
      var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = FONT_CSS; l.setAttribute('data-rc-vfont', '');
      l.onload = res; l.onerror = res; document.head.appendChild(l);
    });
    return sheet.then(function () { return Promise.all(need.map(function (f) { return document.fonts.load(f, 'TradeMetric 0123'); })); })
      .then(function () { if (!need.every(function (f) { return document.fonts.check(f, 'TradeMetric 0123'); })) throw new Error('recap-video-save: fonts did not load'); });
  }
  /* the small footer along the bottom of every frame, the same as on a saved card */
  function footer(x) {
    x.save(); x.fillStyle = 'rgba(255,255,255,.4)'; x.font = '700 25px Inter, system-ui, Arial, sans-serif'; try { x.letterSpacing = '4px'; } catch (e) {}
    x.textAlign = 'left'; x.fillText('TRADEMETRIC', 84, H - 54);
    x.textAlign = 'right'; x.fillText('TRADEMETRIC.APP', W - 84 + 4, H - 54);
    x.restore();
  }

  /* ---------- frame by frame, through the browser's own H.264 encoder ---------- */
  function config() {
    if (!window.VideoEncoder || !window.VideoFrame) return Promise.resolve(null);
    var list = ['avc1.640028', 'avc1.4d0028', 'avc1.42E028'], i = 0;
    return (function next() {
      if (i >= list.length) return Promise.resolve(null);
      var c = { codec: list[i++], width: W, height: H, bitrate: BITRATE, framerate: FPS, latencyMode: 'quality', avc: { format: 'avc' } };
      return VideoEncoder.isConfigSupported(c).then(function (r) { return r && r.supported ? c : next(); }, next);
    })();
  }
  function encode(D, cfg, progress, ctl) {
    var SC = window.rcVideo.scenes(D), N = Math.round(SC.total / 1000 * FPS), DUR = Math.round(1e6 / FPS);
    var canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
    var x = canvas.getContext('2d', { alpha: false }), samples = [], desc = null, failed = null;
    var enc = new VideoEncoder({
      output: function (chunk, meta) {
        var b = new Uint8Array(chunk.byteLength); chunk.copyTo(b);
        samples.push({ data: b, key: chunk.type === 'key', ts: chunk.timestamp });
        var d = meta && meta.decoderConfig && meta.decoderConfig.description;
        if (d && !desc) desc = d instanceof ArrayBuffer ? new Uint8Array(d.slice(0)) : new Uint8Array(d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength));
      },
      error: function (e) { failed = e; }
    });
    enc.configure(cfg);
    var stop = function (e) { try { enc.close(); } catch (x2) {} throw e; };
    var i = 0;
    function step() {
      if (ctl.cancelled) stop(cancelled());
      if (failed) stop(failed);
      if (i >= N) return enc.flush().then(function () {
        try { enc.close(); } catch (e) {}
        if (ctl.cancelled) throw cancelled();
        if (failed) throw failed;
        if (!desc || samples.length !== N) throw new Error('recap-video-save: the encoder returned ' + samples.length + ' of ' + N + ' frames');
        progress(1);
        return new Blob([mp4(samples, desc, DUR)], { type: 'video/mp4' });
      });
      window.rcVideo.draw(x, SC, i * 1000 / FPS); footer(x);
      var f = new VideoFrame(canvas, { timestamp: i * DUR, duration: DUR });
      enc.encode(f, { keyFrame: i % FPS === 0 }); f.close();
      i++; progress(i / N * .98);
      var wait = function () { return pause().then(function () { return enc.encodeQueueSize > 3 && !failed && !ctl.cancelled ? wait() : null; }); };
      return wait().then(step);
    }
    return pause().then(step);
  }

  function make(D, o) {
    o = o || {}; var ctl = o.ctl || {}, progress = o.progress || function () {}, year = (D.league && D.league.year) || '';
    return drawing().then(fonts).then(config).then(function (cfg) {
      if (ctl.cancelled) throw cancelled();
      if (cfg) return encode(D, cfg, progress, ctl);
      // no built-in encoder: record the clip while it plays (about 16 seconds)
      if (!window.rcVideo.supported()) throw new Error('recap-video-save: this browser cannot make video');
      var canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
      return window.rcVideo.record(D, canvas, progress, ctl, footer).catch(function (e) { if (ctl.cancelled) throw cancelled(); throw e; });
    }).then(function (blob) { return { blob: blob, name: 'trademetric-recap-' + year + (/mp4/.test(blob.type) ? '.mp4' : '.webm') }; });
  }

  /* ---------- hand the file over: the share sheet on a phone, a download everywhere else ---------- */
  function download(blob, name) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  }
  function deliver(blob, name, title) {
    var file = null; try { file = new File([blob], name, { type: blob.type }); } catch (e) {}
    var can = false; try { can = !!(file && navigator.canShare && navigator.canShare({ files: [file] })); } catch (e) {}
    if (can && window.matchMedia && window.matchMedia('(pointer: coarse)').matches) {
      return navigator.share({ files: [file], title: title }).then(function () { return 'shared'; }, function (e) {
        if (e && e.name === 'AbortError') return 'cancelled';
        if (e && e.name === 'NotAllowedError') return 'tap';   // making the video took longer than the phone allows between a tap and the share sheet: one more tap opens it
        download(blob, name); return 'saved';
      });
    }
    download(blob, name); return Promise.resolve('saved');
  }
  function report(err) {
    try { if (window.Sentry && window.Sentry.captureException) window.Sentry.captureException(err instanceof Error ? err : new Error(String(err)), { tags: { area: 'recap-save', where: 'video' } }); } catch (e) {}
    if (window.console) console.warn('[recap-video-save]', err);
  }

  /* ---------- the MP4 file, written by hand: one H.264 video track, every frame the same length, no sound ---------- */
  function u32(n) { return [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255]; }
  function u16(n) { return [n >>> 8 & 255, n & 255]; }
  function chars(s) { return s.split('').map(function (c) { return c.charCodeAt(0); }); }
  function box(type) {
    var parts = Array.prototype.slice.call(arguments, 1).map(function (p) { return p instanceof Uint8Array ? p : new Uint8Array(p); });
    var size = 8 + parts.reduce(function (n, p) { return n + p.length; }, 0), out = new Uint8Array(size), at = 8;
    out.set(u32(size), 0); out.set(chars(type), 4);
    parts.forEach(function (p) { out.set(p, at); at += p.length; });
    return out;
  }
  var MATRIX = [].concat(u32(0x10000), u32(0), u32(0), u32(0), u32(0x10000), u32(0), u32(0), u32(0), u32(0x40000000));
  function mp4(samples, avcC, frameUs) {
    var n = samples.length, TS = 90000, delta = Math.round(frameUs * TS / 1e6), dur = n * delta, durMs = Math.round(dur / TS * 1000);
    var keys = [], sizes = [], total = 0, offs = [], reorder = false;
    samples.forEach(function (s, i) {
      if (s.key) keys.push(i + 1); sizes.push(s.data.length); total += s.data.length;
      var o = Math.round((s.ts - i * frameUs) * TS / 1e6); offs.push(o); if (o) reorder = true;   // only when the encoder hands frames back out of order
    });
    var ftyp = box('ftyp', chars('isom'), u32(0x200), chars('isomiso2avc1mp41'));
    function moov(dataAt) {
      var stsd = box('stsd', u32(0), u32(1), box('avc1', [0, 0, 0, 0, 0, 0], u16(1), u16(0), u16(0), u32(0), u32(0), u32(0), u16(W), u16(H), u32(0x480000), u32(0x480000), u32(0), u16(1),
        new Uint8Array(32), u16(24), [255, 255], box('avcC', avcC)));
      var stbl = [stsd,
        box('stts', u32(0), u32(1), u32(n), u32(delta)),
        box('stss', u32(0), u32(keys.length), [].concat.apply([], keys.map(u32))),
        box('stsc', u32(0), u32(1), u32(1), u32(n), u32(1)),
        box('stsz', u32(0), u32(0), u32(n), [].concat.apply([], sizes.map(u32))),
        box('stco', u32(0), u32(1), u32(dataAt))];
      if (reorder) stbl.splice(2, 0, box('ctts', [1, 0, 0, 0], u32(n), [].concat.apply([], offs.map(function (o) { return u32(1).concat(u32(o >>> 0)); }))));
      var minf = box('minf', box('vmhd', u32(1), u16(0), u16(0), u16(0), u16(0)), box('dinf', box('dref', u32(0), u32(1), box('url ', u32(1)))), box.apply(null, ['stbl'].concat(stbl)));
      var mdia = box('mdia', box('mdhd', u32(0), u32(0), u32(0), u32(TS), u32(dur), u16(0x55c4), u16(0)), box('hdlr', u32(0), u32(0), chars('vide'), u32(0), u32(0), u32(0), chars('TradeMetric'), [0]), minf);
      var trak = box('trak', box('tkhd', u32(3), u32(0), u32(0), u32(1), u32(0), u32(durMs), u32(0), u32(0), u16(0), u16(0), u16(0), u16(0), MATRIX, u32(W << 16), u32(H << 16)), mdia);
      return box('moov', box('mvhd', u32(0), u32(0), u32(0), u32(1000), u32(durMs), u32(0x10000), u16(0x100), u16(0), u32(0), u32(0), MATRIX, u32(0), u32(0), u32(0), u32(0), u32(0), u32(0), u32(2)), trak);
    }
    // the index goes before the pictures, so the video starts playing straight away wherever it is posted
    var head = ftyp.length + moov(0).length, m = moov(head + 8);
    var out = new Uint8Array(head + 8 + total), at = head + 8;
    out.set(ftyp, 0); out.set(m, ftyp.length); out.set(u32(8 + total), head); out.set(chars('mdat'), head + 4);
    samples.forEach(function (s) { out.set(s.data, at); at += s.data.length; });
    return out;
  }

  window.rcVideoSave = { make: make, deliver: deliver, report: report };
})();
