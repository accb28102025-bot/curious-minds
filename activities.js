/* Curious Minds – activity engine (window.CMA).
   Renders every activity and practice-question type of the content spec (see curious-minds-dev/validate.js)
   into a host element and resolves a promise when the child is done. Contract: curious-minds-dev/INTERFACE.txt.
   Plain JS, no frameworks, no external assets: drawings are SVG and emoji, sounds are Web Audio.
   Everything works by tapping (select, then tap the place). Every activity and question calls ctx.onHandle({solve, miss})
   so the automated tests can play it through the same code paths a child's taps use. */
(function (root) {
  'use strict';
  var CM = root.CM || (typeof require === 'function' ? require('./core.js') : null);
  var NS = 'http://www.w3.org/2000/svg';
  var uid = 0;
  function D() { return root.document; }
  function noop() {}
  function P(v) { return Promise.resolve(v); }

  // ---------------------------------------------------------------- small helpers
  function h(tag, p, kids) {
    var e = D().createElement(tag);
    if (p) Object.keys(p).forEach(function (k) {
      var v = p[k]; if (v == null || v === false) return;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k === 'html') e.innerHTML = v;
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    });
    add(e, kids);
    return e;
  }
  function add(e, kids) {
    if (kids == null) return e;
    if (!Array.isArray(kids)) kids = [kids];
    kids.forEach(function (c) {
      if (c == null || c === false) return;
      e.appendChild(typeof c === 'string' || typeof c === 'number' ? D().createTextNode(String(c)) : c);
    });
    return e;
  }
  function clear(e) { while (e && e.firstChild) e.removeChild(e.firstChild); return e; }
  function btn(label, cls, fn, attrs) {
    var b = h('button', Object.assign({ type: 'button', class: 'cma-btn' + (cls ? ' ' + cls : '') }, attrs || {}), label);
    if (fn) b.addEventListener('click', function (ev) { if (b.disabled) return; fn(ev); });
    return b;
  }
  function svgEl(tag, attrs) { var e = D().createElementNS(NS, tag); Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); }); return e; }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function shuffledNot(a, same) {
    // shuffle, but never hand back the list in its original (answer) order
    if (a.length < 2) return a.slice();
    for (var k = 0; k < 8; k++) { var s = shuffle(a); if (!same(s)) return s; }
    var r = a.slice(); r.push(r.shift()); return r;
  }
  function range(a, b) { var r = []; for (var i = a; i <= b; i++) r.push(i); return r; }
  function sum(a) { return a.reduce(function (s, x) { return s + x; }, 0); }
  function round(v, d) { var m = Math.pow(10, d == null ? 2 : d); return Math.round(v * m) / m; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function decs(x) { var s = String(x); var i = s.indexOf('.'); return i < 0 ? 0 : Math.min(4, s.length - i - 1); }
  function fmtNum(v, dp) {
    if (dp == null) dp = decs(round(v, 4));
    var s = round(v, dp).toFixed(dp);
    var neg = s[0] === '-'; if (neg) s = s.slice(1);
    var parts = s.split('.');
    if (parts[0].length > 4) parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '−' : '') + parts.join('.');
  }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); }
  function money(v, ctx) { return CM.money(round(v, 2), (ctx && ctx.cur) || 'AED'); }
  function isNumText(t) { return /^\s*-?[0-9]+([.,][0-9]+)?\s*$/.test(String(t)); }
  function plain(t, ctx) { return CM.fillText(String(t == null ? '' : t), ctx || {}).replace(/\{shape:([a-z]+)\}/g, function (_, s) { return CM.SHAPE_NAMES[s] || s; }); }
  // first emoji-ish token of a label like "🐶 dog" (for big pictures)
  function lead(t) { var m = String(t || '').match(/^\s*([^\sA-Za-z0-9{]+)\s/); return m ? m[1] : ''; }

  // ---------------------------------------------------------------- timing, voice, sound
  function wait(ctx, ms) {
    if (!ms || ctx.test) return P();
    if (ctx.wait) return P(ctx.wait(ms));
    return new Promise(function (r) { setTimeout(r, ms); });
  }
  function sfx(ctx, k) { try { if (ctx.sfx && ctx.sfx[k]) ctx.sfx[k](); } catch (e) {} }
  // tween(ctx, ms, fn(t 0..1)) -> promise. No animation in tests or without requestAnimationFrame.
  function tween(ctx, ms, fn) {
    var raf = root.requestAnimationFrame;
    if (ctx.test || !raf || !ms) { fn(1); return P(); }
    return new Promise(function (res) {
      var t0 = null;
      function frame(ts) {
        if (t0 == null) t0 = ts;
        var t = Math.min(1, (ts - t0) / ms);
        try { fn(t); } catch (e) { res(); return; }
        if (t < 1) raf(frame); else res();
      }
      raf(frame);
    });
  }
  function ease(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
  var audio = null;
  function tone(ctx, freq, dur, vol, type) {
    if (ctx.test) return;
    try {
      var AC = root.AudioContext || root.webkitAudioContext; if (!AC) return;
      if (!audio) audio = new AC();
      if (audio.state === 'suspended') audio.resume();
      var t = audio.currentTime + 0.01, o = audio.createOscillator(), g = audio.createGain();
      o.type = type || 'triangle'; o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.2, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(audio.destination); o.start(t); o.stop(t + dur + 0.05);
    } catch (e) {}
  }

  var PRAISE = ['Yes!', 'Brilliant!', 'Spot on!', 'Great work!', 'You got it!', 'Super!', 'Well done!', 'Fantastic!'];
  function praise() { return PRAISE[Math.floor(Math.random() * PRAISE.length)]; }

  // ---------------------------------------------------------------- rich text and shapes
  function rich(text, ctx) {
    ctx = ctx || {};
    var frag = D().createDocumentFragment(), s = String(text == null ? '' : text), re = /\{shape:([a-z]+)\}/g, last = 0, m;
    while ((m = re.exec(s))) {
      if (m.index > last) frag.appendChild(D().createTextNode(CM.fillText(s.slice(last, m.index), ctx)));
      var sp = D().createElement('span');
      sp.className = 'cma-shape'; sp.setAttribute('role', 'img'); sp.setAttribute('aria-label', CM.SHAPE_NAMES[m[1]] || m[1]);
      sp.innerHTML = shapeSVG(m[1], ctx.shapePx || 40);
      frag.appendChild(sp);
      last = re.lastIndex;
    }
    if (last < s.length) frag.appendChild(D().createTextNode(CM.fillText(s.slice(last), ctx)));
    return frag;
  }
  function richEl(tag, cls, text, ctx) { var e = h(tag, { class: cls }); e.appendChild(rich(text, ctx)); return e; }

  function poly(n, r, rot, cx, cy) {
    var pts = [];
    for (var i = 0; i < n; i++) { var a = (rot || 0) + i * 2 * Math.PI / n; pts.push(round((cx || 50) + r * Math.sin(a), 1) + ',' + round((cy || 50) - r * Math.cos(a), 1)); }
    return pts.join(' ');
  }
  function starPts(cx, cy, R, r, n) {
    var pts = [];
    for (var i = 0; i < n * 2; i++) { var rr = i % 2 ? r : R, a = i * Math.PI / n; pts.push(round(cx + rr * Math.sin(a), 1) + ',' + round(cy - rr * Math.cos(a), 1)); }
    return pts.join(' ');
  }
  var SHAPE_COL = { circle: '#ff6b6b', square: '#4f8cff', rectangle: '#2fbf71', triangle: '#ffb020', righttriangle: '#ff8a3d', pentagon: '#b45cff', hexagon: '#14b8a6',
    octagon: '#ef4444', oval: '#ff5c8a', star: '#f5b301', rhombus: '#5b6cff', trapezium: '#1fa2c7', semicircle: '#e0a106', kite: '#d6336c', parallelogram: '#2f9e44',
    cube: '#4f8cff', cuboid: '#ff8a3d', cylinder: '#14b8a6', cone: '#ffb020', sphere: '#ff6b6b', pyramid: '#e0a106', prism: '#b45cff' };
  function shade(hex, f) {
    // f > 0 lighter, f < 0 darker
    var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    function m(c) { return Math.round(f > 0 ? c + (255 - c) * f : c * (1 + f)); }
    return '#' + ((1 << 24) + (m(r) << 16) + (m(g) << 8) + m(b)).toString(16).slice(1);
  }
  function shapeSVG(name, px) {
    px = px || 64;
    var c = SHAPE_COL[name] || '#4f8cff', st = ' stroke="' + shade(c, -0.35) + '" stroke-width="3" stroke-linejoin="round"';
    var lt = shade(c, 0.45), dk = shade(c, -0.25), id = 'cmag' + (++uid), body;
    function pg(pts, fill, extra) { return '<polygon points="' + pts + '" fill="' + fill + '"' + st + (extra || '') + '/>'; }
    switch (name) {
      case 'circle': body = '<circle cx="50" cy="50" r="40" fill="' + c + '"' + st + '/>'; break;
      case 'square': body = '<rect x="14" y="14" width="72" height="72" rx="2" fill="' + c + '"' + st + '/>'; break;
      case 'rectangle': body = '<rect x="5" y="26" width="90" height="48" rx="2" fill="' + c + '"' + st + '/>'; break;
      case 'triangle': body = pg('50,12 90,84 10,84', c); break; // isosceles, no right angle
      case 'righttriangle': body = pg('14,12 14,86 90,86', c) + '<path d="M14 74 H26 V86" fill="none" stroke="#fff" stroke-width="3"/>'; break;
      case 'pentagon': body = pg(poly(5, 42, 0, 50, 54), c); break;
      case 'hexagon': body = pg(poly(6, 42, Math.PI / 6), c); break;
      case 'octagon': body = pg(poly(8, 42, Math.PI / 8), c); break;
      case 'oval': body = '<ellipse cx="50" cy="50" rx="44" ry="28" fill="' + c + '"' + st + '/>'; break;
      case 'star': body = pg(starPts(50, 54, 44, 18, 5), c); break;
      case 'rhombus': body = pg('50,6 84,50 50,94 16,50', c); break;
      case 'trapezium': body = pg('30,24 70,24 93,78 7,78', c); break;
      case 'semicircle': body = '<path d="M7 70 A43 43 0 0 1 93 70 Z" fill="' + c + '"' + st + '/>'; break;
      case 'kite': body = pg('50,5 79,36 50,95 21,36', c); break;
      case 'parallelogram': body = pg('30,24 95,24 70,78 5,78', c); break;
      case 'cube':
        body = pg('50,8 86,27 50,46 14,27', lt) + pg('14,27 50,46 50,92 14,73', c) + pg('50,46 86,27 86,73 50,92', dk); break;
      case 'cuboid':
        body = pg('38,14 94,30 62,46 6,30', lt) + pg('6,30 62,46 62,86 6,70', c) + pg('62,46 94,30 94,70 62,86', dk); break;
      case 'cylinder':
        body = '<defs><linearGradient id="' + id + '" x1="0" x2="1"><stop offset="0" stop-color="' + lt + '"/><stop offset=".55" stop-color="' + c + '"/><stop offset="1" stop-color="' + dk + '"/></linearGradient></defs>' +
          '<path d="M16 22 V78 A34 11 0 0 0 84 78 V22" fill="url(#' + id + ')"' + st + '/>' +
          '<ellipse cx="50" cy="22" rx="34" ry="11" fill="' + lt + '"' + st + '/>'; break;
      case 'cone':
        body = '<defs><linearGradient id="' + id + '" x1="0" x2="1"><stop offset="0" stop-color="' + lt + '"/><stop offset=".5" stop-color="' + c + '"/><stop offset="1" stop-color="' + dk + '"/></linearGradient></defs>' +
          '<path d="M50 6 L86 80 A36 11 0 0 1 14 80 Z" fill="url(#' + id + ')"' + st + '/>' +
          '<path d="M14 80 A36 11 0 0 1 86 80" fill="none" stroke="' + shade(c, -0.35) + '" stroke-width="2" stroke-dasharray="4 4"/>'; break;
      case 'sphere':
        body = '<defs><radialGradient id="' + id + '" cx=".36" cy=".32" r=".75"><stop offset="0" stop-color="#fff"/><stop offset=".25" stop-color="' + lt + '"/><stop offset=".7" stop-color="' + c + '"/><stop offset="1" stop-color="' + dk + '"/></radialGradient></defs>' +
          '<circle cx="50" cy="50" r="41" fill="url(#' + id + ')"' + st + '/>' +
          '<path d="M9 50 A41 12 0 0 0 91 50" fill="none" stroke="' + shade(c, -0.35) + '" stroke-width="2" opacity=".5"/>'; break;
      case 'pyramid': // square-based: the base is a square seen at an angle
        body = '<path d="M12 70 L50 56 L88 70" fill="none" stroke="' + shade(c, -0.35) + '" stroke-width="2" stroke-dasharray="4 4"/>' +
          '<line x1="50" y1="8" x2="50" y2="56" stroke="' + shade(c, -0.35) + '" stroke-width="2" stroke-dasharray="4 4"/>' +
          pg('50,8 12,70 50,86', c) + pg('50,8 50,86 88,70', dk); break;
      case 'prism': // triangular prism
        body = '<path d="M12 86 L48 64 L88 64 M48 64 L68 28" fill="none" stroke="' + shade(c, -0.35) + '" stroke-width="2" stroke-dasharray="4 4"/>' +
          pg('32,50 68,28 88,64 52,86', dk) + pg('12,86 52,86 32,50', lt); break;
      default: body = '<circle cx="50" cy="50" r="40" fill="#ccc"/>';
    }
    return '<svg class="cma-shp" xmlns="' + NS + '" width="' + px + '" height="' + px + '" viewBox="0 0 100 100" aria-hidden="true">' + body + '</svg>';
  }

  // ---------------------------------------------------------------- celebration bits
  function burst(node, ctx, emo) {
    if (ctx.test || !node) return;
    var b = h('span', { class: 'cma-burst', 'aria-hidden': 'true' });
    (emo || ['🎉', '⭐', '✨', '🌟', '🎊']).forEach(function (e, i) { b.appendChild(h('i', { style: '--i:' + i, text: e })); });
    node.appendChild(b);
    setTimeout(function () { if (b.parentNode) b.parentNode.removeChild(b); }, 1300);
  }
  function shake(node, ctx) {
    if (!node || ctx.test) return;
    node.classList.remove('cma-shake'); void node.offsetWidth; node.classList.add('cma-shake');
    setTimeout(function () { node.classList.remove('cma-shake'); }, 500);
  }

  // ---------------------------------------------------------------- speaking queue (one per activity / question)
  function Talker(ctx) {
    var tok = 0;
    function one(t, who) { try { return P(ctx.say ? ctx.say(t, who) : null).catch(noop); } catch (e) { return P(); } }
    return {
      say: function (t, who) { tok++; if (!t) return P(); return one(t, who); },
      seq: function (list) {
        var my = ++tok; list = list.filter(Boolean);
        return list.reduce(function (p, t) { return p.then(function () { if (my === tok) return one(t); }); }, P());
      }
    };
  }
  function promptBox(R, text) {
    var box = h('div', { class: 'cma-prompt' });
    box.appendChild(btn('🔊', 'cma-say', function () { R.say(text); }, { 'aria-label': 'Say it again' }));
    box.appendChild(richEl('div', 'cma-prompt-t', text, R.ctx));
    return box;
  }
  function feedback() {
    var fb = h('div', { class: 'cma-fb', 'aria-live': 'polite' });
    fb.show = function (text, kind, ctx) { clear(fb); fb.className = 'cma-fb' + (kind ? ' cma-fb-' + kind : ''); if (text) fb.appendChild(rich(text, ctx)); };
    return fb;
  }

  // ---------------------------------------------------------------- activity runner
  // R holds the activity's state. Steps are mounted one after another into R.stage; R.cur is the live step,
  // which has solve() and miss() so the test handle can play it.
  function Runner(host, act, ctx) {
    ctx = ctx || {};
    var R = { ctx: ctx, act: act, mistakes: 0, steps: 0, cur: null, finished: false, listeners: [] };
    var talk = Talker(ctx);
    R.say = talk.say; R.seq = talk.seq;
    R.root = h('div', { class: 'cma cma-' + act.type });
    R.top = h('div', { class: 'cma-top' });
    R.stage = h('div', { class: 'cma-stage' });
    R.root.appendChild(R.top); R.root.appendChild(R.stage);
    host.appendChild(R.root);
    function notify() { R.listeners = R.listeners.filter(function (f) { return !f(); }); }
    R.set = function (step) { R.cur = step; notify(); };
    R.waitChange = function (c) {
      return new Promise(function (res) {
        if (R.finished || R.cur !== c) return res();
        R.listeners.push(function () { if (R.finished || R.cur !== c) { res(); return true; } return false; });
      });
    };
    R.handle = {
      solve: function () {
        return new Promise(function (res, rej) {
          var guard = 0;
          (function loop() {
            if (R.finished) return res();
            if (++guard > 500) return rej(new Error('solve made no progress in ' + act.type));
            var c = R.cur;
            if (!c) return R.waitChange(null).then(loop);
            var p; try { p = c.solve(); } catch (e) { return rej(e); }
            P(p).then(function () { return R.waitChange(c); }).then(loop, rej);
          })();
        });
      },
      miss: function () {
        if (R.finished || !R.cur || !R.cur.miss) return P(false);
        try { return P(R.cur.miss()).then(function (v) { return v !== false; }); } catch (e) { return Promise.reject(e); }
      }
    };
    R.progress = function (i, n) {
      clear(R.top);
      if (n > 1) {
        var dots = h('div', { class: 'cma-dots', 'aria-label': 'Task ' + (i + 1) + ' of ' + n });
        for (var k = 0; k < n; k++) dots.appendChild(h('i', { class: k < i ? 'done' : k === i ? 'now' : '' }));
        R.top.appendChild(dots);
      }
    };
    // run steps made by make(i) one after another
    R.run = function (n, make, opts) {
      opts = opts || {};
      return new Promise(function (resolve) {
        var i = 0;
        (function next() {
          if (i >= n) return resolve();
          if (!opts.noDots) R.progress(i, n);
          var step = make(i);
          clear(R.stage); R.stage.appendChild(step.el);
          R.steps++;
          R.set(step);
          step.done.then(function () { i++; next(); });
        })();
      });
    };
    R.finish = function (text) {
      R.finished = true; R.cur = null; notify();
      sfx(ctx, 'done');
      if (text) { R.say(text); }
      return { mistakes: R.mistakes, steps: Math.max(1, R.steps) };
    };
    return R;
  }
  function deferred() { var d = {}; d.promise = new Promise(function (r) { d.resolve = r; }); return d; }

  // A task that the child sets up and then checks (or that checks itself on a tap, with o.btn === false).
  // o: { say, body, check() -> true | hint, toRight(), toWrong() -> false if impossible, reveal: text|fn,
  //      onRight() -> promise (animation), after() -> extra text on success, btn: label|false, praise }
  function checkTask(R, o) {
    var ctx = R.ctx, tries = 0, state = 'open', d = deferred(), nextB = null, subs = 0;
    var wrap = h('div', { class: 'cma-task' });
    if (o.say) wrap.appendChild(promptBox(R, o.say));
    wrap.appendChild(o.body);
    var fb = feedback();
    var row = h('div', { class: 'cma-actions' });
    var checkB = o.btn === false ? null : btn(o.btn || 'Check ✓', 'go', submit);
    if (checkB) row.appendChild(checkB);
    wrap.appendChild(row); wrap.appendChild(fb);
    function submit() {
      subs++;
      if (state !== 'open') return;
      var r;
      try { r = o.check(); } catch (e) { r = 'Try again.'; }
      if (r === true) right();
      else if (r && r.soft != null) { if (r.soft) { fb.show(r.soft, 'info', ctx); R.say(r.soft); } }
      else wrong(r || 'Not quite. Try again.');
    }
    function wrong(hint) {
      tries++; R.mistakes++;
      sfx(ctx, 'bad'); shake(o.body, ctx);
      if (tries >= 3) {
        state = 'reveal';
        try { o.toRight(true); } catch (e) {}
        var rv = typeof o.reveal === 'function' ? o.reveal() : o.reveal;
        var text = 'Here is the answer. ' + (rv || '');
        fb.show(text, 'reveal', ctx); R.say(text);
        if (checkB) checkB.style.display = 'none';
        if (o.lock) o.lock();
        nextB = btn('Next ▶', 'go', function () { if (state !== 'reveal') return; state = 'done'; d.resolve(); });
        row.appendChild(nextB);
        return;
      }
      fb.show(hint, 'bad', ctx); R.say(hint);
    }
    function right() {
      state = 'right';
      if (checkB) checkB.disabled = true;
      if (o.lock) o.lock();
      sfx(ctx, 'good');
      var msg = (o.praise || praise()) + (o.after ? ' ' + o.after() : '');
      fb.show(msg, 'good', ctx);
      burst(wrap, ctx);
      R.say(msg);
      P(o.onRight && o.onRight()).then(function () { return wait(ctx, o.pause || 1300); }).then(function () { state = 'done'; d.resolve(); });
    }
    return {
      el: wrap, done: d.promise, submit: submit, fb: fb, isOpen: function () { return state === 'open'; },
      solve: function () {
        if (state === 'reveal') { nextB.click(); return; }
        if (state !== 'open') return;
        var s0 = subs; o.toRight(false); if (subs === s0) submit();
      },
      miss: function () {
        if (state !== 'open') return false;
        var s0 = subs, m0 = R.mistakes;
        if (o.toWrong() === false) return false;
        if (subs === s0) submit();
        return R.mistakes > m0;
      }
    };
  }

  // ---------------------------------------------------------------- practice questions
  // Q: a small runner for one question. Two wrong answers → show the answer with the explanation and a Next button.
  function question(host, q, ctx) {
    ctx = ctx || {};
    return new Promise(function (resolve) {
      var talk = Talker(ctx), wrongs = 0, state = 'open', nextB = null, finished = false;
      var root = h('div', { class: 'cma cma-q cma-q-' + q.type });
      host.appendChild(root);
      var Q = { ctx: ctx, say: talk.say, root: root };
      if (q.pic) root.appendChild(richEl('div', 'cma-pic', q.pic, Object.assign({}, ctx, { shapePx: 64 })));
      var head = h('div', { class: 'cma-qhead' });
      head.appendChild(btn('🔊', 'cma-say', function () { talk.say(q.q || q.say); }, { 'aria-label': 'Say it again' }));
      head.appendChild(richEl('div', 'cma-qtext', q.q || q.say || '', ctx));
      root.appendChild(head);
      var body = h('div', { class: 'cma-qbody' });
      root.appendChild(body);
      var fb = feedback(), row = h('div', { class: 'cma-actions' });
      root.appendChild(row); root.appendChild(fb);
      talk.say(q.q || q.say);
      var api = {
        row: row, fb: fb,
        wrong: function (why) {
          if (state !== 'open') return;
          wrongs++;
          sfx(ctx, 'bad'); shake(body, ctx);
          if (wrongs >= 2) {
            state = 'reveal';
            W.showAnswer();
            var ex = W.explain ? W.explain() : '';
            var text = (why && why !== ex ? why + ' ' : '') + (ex || '');
            fb.show(text, 'reveal', ctx); talk.say(text);
            if (W.lock) W.lock();
            nextB = btn('Next ▶', 'go', function () { if (state !== 'reveal') return; done(false); });
            row.appendChild(nextB);
          } else { fb.show(why, 'bad', ctx); talk.say(why); }
        },
        right: function (msg) {
          if (state !== 'open') return;
          state = 'right';
          if (W.lock) W.lock();
          sfx(ctx, 'good'); burst(root, ctx);
          var m = praise() + (msg ? ' ' + msg : '');
          fb.show(m, 'good', ctx); talk.say(m);
          wait(ctx, 1200).then(function () { done(wrongs === 0); });
        },
        info: function (t) { fb.show(t, 'info', ctx); talk.say(t); }
      };
      function done(right) { if (finished) return; finished = true; state = 'done'; resolve({ right: right, tries: wrongs + (right || wrongs < 2 ? 1 : 0) }); }
      var W = (QTYPES[q.type] || QTYPES.choice)(body, q, ctx, api, 'question');
      var handle = {
        solve: function () {
          if (state === 'reveal') { nextB.click(); return P(); }
          if (state !== 'open') return P();
          W.toRight(); W.submit && W.submit();
          return P();
        },
        miss: function () {
          if (state !== 'open') return P(false);
          if (W.toWrong() === false) return P(false);
          W.submit && W.submit();
          return P(true);
        }
      };
      if (ctx.onHandle) ctx.onHandle(handle);
    });
  }

  var QTYPES = {};

  // choice: tap an answer. Wrong → its why; numbers are shown in order, words shuffled.
  QTYPES.choice = function (body, q, ctx, api) {
    var list = q.choices.map(function (c, i) { return { c: c, i: i }; });
    if (list.every(function (x) { return isNumText(x.c.t); })) list.sort(function (a, b) { return parseFloat(a.c.t) - parseFloat(b.c.t); });
    else list = shuffle(list);
    var grid = h('div', { class: 'cma-choices' + (list.length > 3 ? ' four' : '') });
    var picked = null;
    list.forEach(function (x) {
      x.b = btn(rich(x.c.t, Object.assign({}, ctx, { shapePx: 52 })), 'cma-choice', function () { if (x.b.disabled) return; picked = x; W.submit(); });
      grid.appendChild(x.b);
    });
    body.appendChild(grid);
    var ok = list.filter(function (x) { return x.c.ok; })[0];
    var W = {
      submit: function () {
        if (!picked) return;
        var x = picked; picked = null;
        if (x.c.ok) { x.b.classList.add('cma-ok'); api.right(x.c.why || ''); }
        else { x.b.classList.add('cma-bad'); x.b.disabled = true; api.wrong(x.c.why || 'Not that one. Look again.'); }
      },
      toRight: function () { picked = ok; },
      toWrong: function () { var w = list.filter(function (x) { return !x.c.ok && !x.b.disabled; })[0]; if (!w) return false; picked = w; },
      showAnswer: function () { ok.b.classList.add('cma-ok'); },
      explain: function () { return ok.c.why || ''; },
      lock: function () { list.forEach(function (x) { x.b.disabled = true; }); }
    };
    return W;
  };

  // keypad used by number questions, the shop's change step and more
  function keypad(opts) {
    opts = opts || {};
    var val = '', wrap = h('div', { class: 'cma-numpad' });
    var disp = h('div', { class: 'cma-display', 'aria-live': 'polite' });
    var unit = opts.unit ? h('span', { class: 'cma-unit', text: opts.unit }) : null;
    var dispRow = h('div', { class: 'cma-disprow' }, [opts.prefix ? h('span', { class: 'cma-unit', text: opts.prefix }) : null, disp, unit]);
    var keys = h('div', { class: 'cma-keys' });
    function show() { disp.textContent = val === '' ? '?' : val.replace('-', '−'); disp.classList.toggle('empty', val === ''); }
    function press(k) {
      if (k === '⌫') val = val.slice(0, -1);
      else if (k === '−') val = val[0] === '-' ? val.slice(1) : '-' + val;
      else if (k === '.') { if (val.indexOf('.') < 0) val = (val === '' || val === '-' ? val + '0' : val) + '.'; }
      else if (val.replace(/[-.]/g, '').length < 9) val = (val === '0' ? '' : val === '-0' ? '-' : val) + k;
      show(); if (opts.onChange) opts.onChange(val);
    }
    ['7', '8', '9', '4', '5', '6', '1', '2', '3', opts.minus === false ? null : '−', '0', opts.decimal === false ? null : '.', '⌫'].forEach(function (k) {
      if (k == null) { keys.appendChild(h('span', { class: 'cma-key blank' })); return; }
      keys.appendChild(btn(k, 'cma-key' + (k === '⌫' ? ' back' : ''), function () { press(k); }, { 'aria-label': k === '⌫' ? 'Delete' : k === '−' ? 'Minus' : k === '.' ? 'Point' : k }));
    });
    var okB = btn(opts.okLabel || '✓', 'cma-key ok go', function () { if (opts.onOk) opts.onOk(); }, { 'aria-label': 'Check' });
    keys.appendChild(okB);
    wrap.appendChild(dispRow); wrap.appendChild(keys);
    show();
    var kb = function (ev) {
      if (!wrap.isConnected) { D().removeEventListener('keydown', kb); return; }
      if (wrap.classList.contains('locked')) return;
      var k = ev.key;
      if (/^[0-9]$/.test(k)) press(k); else if (k === '.' || k === ',') press('.'); else if (k === '-') press('−');
      else if (k === 'Backspace') press('⌫'); else if (k === 'Enter') { if (opts.onOk) opts.onOk(); } else return;
      ev.preventDefault();
    };
    D().addEventListener('keydown', kb);
    return {
      el: wrap, okBtn: okB,
      get: function () { return val; },
      num: function () { if (val === '' || val === '-' || val === '.') return null; var n = parseFloat(val); return isFinite(n) ? n : null; },
      set: function (v) { val = v == null ? '' : String(v); show(); },
      lock: function () { wrap.classList.add('locked'); wrap.querySelectorAll('button').forEach(function (b) { b.disabled = true; }); D().removeEventListener('keydown', kb); },
      unlock: function () { wrap.classList.remove('locked'); wrap.querySelectorAll('button').forEach(function (b) { b.disabled = false; }); },
      destroy: function () { D().removeEventListener('keydown', kb); }
    };
  }
  function sameNum(a, b) { return Math.abs(a - b) < 1e-9; }
  function trapFor(q, v) {
    if (!q.traps) return null;
    var k = Object.keys(q.traps).filter(function (k) { return sameNum(+k, v); })[0];
    return k == null ? null : q.traps[k];
  }

  // number: big on-screen keypad with point and minus
  QTYPES.number = function (body, q, ctx, api) {
    var showAns = h('div', { class: 'cma-answer' });
    var kp = keypad({ onOk: function () { W.submit(); } });
    body.appendChild(kp.el); body.appendChild(showAns);
    var W = {
      submit: function () {
        var v = kp.num();
        if (v == null) { api.info('Type your answer on the number pad, then tap ✓.'); return; }
        if (sameNum(v, q.answer)) { api.right(''); return; }
        var t = trapFor(q, v);
        if (!t) t = 'Not ' + fmtNum(v) + '. ' + (v < q.answer ? 'Try a bigger number.' : 'Try a smaller number.');
        kp.set('');
        api.wrong(t);
      },
      toRight: function () { kp.set(String(q.answer)); },
      toWrong: function () { var k = q.traps ? Object.keys(q.traps)[0] : null; kp.set(k != null ? k : String(q.answer + 1)); },
      showAnswer: function () { kp.set(String(q.answer)); showAns.textContent = '= ' + fmtNum(q.answer); },
      explain: function () { return 'The answer is ' + fmtNum(q.answer) + '. ' + (q.explain || ''); },
      lock: function () { kp.lock(); }
    };
    return W;
  };

  // order: tap cards into numbered slots (a placed card goes back when tapped)
  function orderWidget(body, items, ctx, opts) {
    var n = items.length;
    var cards = items.map(function (t, i) { return { t: t, i: i, slot: -1, locked: false }; });
    var slots = []; for (var k = 0; k < n; k++) slots.push(null);
    var pool = h('div', { class: 'cma-pool' }), slotRow = h('div', { class: 'cma-slots' });
    var order = shuffledNot(cards, function (s) { return s.every(function (c, j) { return c.i === j; }); });
    cards.forEach(function (c) {
      c.el = btn(rich(c.t, ctx), 'cma-card', function () { tap(c); });
    });
    slots.forEach(function (_, j) {
      var s = h('div', { class: 'cma-slot' }, [h('b', { class: 'cma-slotn', text: String(j + 1) })]);
      slotRow.appendChild(s); slots[j] = { el: s, card: null };
    });
    function render() {
      clear(pool);
      order.forEach(function (c) { if (c.slot < 0) pool.appendChild(c.el); });
      slots.forEach(function (s) {
        if (s.card) { if (s.card.el.parentNode !== s.el) s.el.appendChild(s.card.el); s.el.classList.add('full'); }
        else s.el.classList.remove('full');
      });
      pool.classList.toggle('empty', cards.every(function (c) { return c.slot >= 0; }));
      if (opts.onChange) opts.onChange(full());
    }
    function tap(c) {
      if (W.locked || c.locked) return;
      sfx(ctx, 'tap');
      if (c.slot >= 0) { slots[c.slot].card = null; c.slot = -1; }
      else { var j = slots.findIndex(function (s) { return !s.card; }); if (j < 0) return; slots[j].card = c; c.slot = j; }
      render();
    }
    function full() { return slots.every(function (s) { return !!s.card; }); }
    var W = {
      locked: false,
      full: full,
      // returns number of wrong cards, sends them back and locks the right ones
      check: function () {
        var bad = 0;
        slots.forEach(function (s, j) {
          var c = s.card; if (!c) { bad++; return; }
          if (c.i === j) { c.locked = true; c.el.classList.add('cma-ok'); }
          else { bad++; c.el.classList.add('cma-bad'); (function (cc) { setTimeout(function () { cc.el.classList.remove('cma-bad'); }, ctx.test ? 0 : 700); })(c); s.card = null; c.slot = -1; }
        });
        render();
        return bad;
      },
      setRight: function () {
        cards.forEach(function (c) { c.slot = -1; }); slots.forEach(function (s) { s.card = null; });
        cards.forEach(function (c, j) { slots[j].card = c; c.slot = j; c.locked = true; c.el.classList.add('cma-ok'); });
        render();
      },
      // fill the empty slots by tapping cards in the right order (the child's path)
      tapRight: function () {
        slots.forEach(function (s, j) { if (s.card && s.card.i !== j) tap(s.card); });
        var empties = slots.map(function (s, j) { return s.card ? -1 : j; }).filter(function (j) { return j >= 0; });
        empties.forEach(function (j) { var c = cards[j]; if (c.slot < 0) tap(c); });
      },
      tapWrong: function () {
        slots.forEach(function (s) { if (s.card && !s.card.locked) tap(s.card); });
        var free = cards.filter(function (c) { return c.slot < 0; });
        if (free.length < 2) return false;
        // place the free cards in reverse order, so at least one lands in the wrong slot
        free.slice().reverse().forEach(function (c) { tap(c); });
        return true;
      },
      lock: function () { W.locked = true; cards.forEach(function (c) { c.el.disabled = true; }); }
    };
    body.appendChild(slotRow); body.appendChild(pool);
    render();
    return W;
  }
  QTYPES.order = function (body, q, ctx, api) {
    var checkB = btn('Check ✓', 'go', function () { W.submit(); });
    checkB.disabled = true;
    var ow = orderWidget(body, q.items, ctx, { onChange: function (f) { checkB.disabled = !f; } });
    api.row.appendChild(checkB);
    var W = {
      submit: function () {
        if (!ow.full()) { api.info('Put every card in a box first.'); return; }
        var bad = ow.check();
        if (!bad) { checkB.style.display = 'none'; api.right(''); }
        else api.wrong(bad === 1 ? 'One card is in the wrong place. It went back: try it again.' : bad + ' cards are in the wrong places. They went back: try them again.');
      },
      toRight: function () { ow.tapRight(); },
      toWrong: function () { return ow.tapWrong(); },
      showAnswer: function () { ow.setRight(); checkB.style.display = 'none'; },
      explain: function () { return q.explain || ''; },
      lock: function () { ow.lock(); checkB.disabled = true; }
    };
    return W;
  };

  // sort: tap an item, then tap its bin. live:true (activities) checks each move at once.
  function sortWidget(body, data, ctx, opts) {
    var sel = null, W;
    var items = data.items.map(function (it, i) { return { it: it, i: i, bin: -1, locked: false, misses: 0 }; });
    var pool = h('div', { class: 'cma-pool' });
    var binsEl = h('div', { class: 'cma-bins n' + data.bins.length });
    var bins = data.bins.map(function (b, j) {
      var zone = h('div', { class: 'cma-binzone' });
      var el = btn([h('span', { class: 'cma-binhead' }, [h('span', { class: 'cma-binem', text: b.em || '' }), richEl('span', 'cma-binname', b.name, ctx)]), zone], 'cma-bin', function () { tapBin(j); });
      binsEl.appendChild(el);
      return { el: el, zone: zone };
    });
    items.forEach(function (x) {
      x.el = btn(rich(x.it.t, ctx), 'cma-card', function (ev) { if (ev && ev.stopPropagation) ev.stopPropagation(); tapItem(x); });
    });
    shuffle(items).forEach(function (x) { pool.appendChild(x.el); });
    function render() {
      items.forEach(function (x) {
        var home = x.bin < 0 ? pool : bins[x.bin].zone;
        if (x.el.parentNode !== home) home.appendChild(x.el);
        x.el.classList.toggle('cma-sel', sel === x);
      });
      pool.classList.toggle('empty', items.every(function (x) { return x.bin >= 0; }));
      binsEl.classList.toggle('armed', !!sel);
      if (opts.onChange) opts.onChange(items.every(function (x) { return x.bin >= 0; }));
    }
    function tapItem(x) {
      if (W.locked || x.locked) return;
      sfx(ctx, 'tap');
      if (x.bin >= 0) { x.bin = -1; sel = x; }
      else sel = sel === x ? null : x;
      render();
    }
    function tapBin(j) {
      if (W.locked) return;
      if (!sel) { if (opts.nudge) opts.nudge(); return; }
      var x = sel; sel = null;
      if (opts.live) {
        if (x.it.bin === j) { x.bin = j; x.locked = true; x.el.classList.add('cma-ok'); sfx(ctx, 'tap'); render(); if (opts.onPlaced) opts.onPlaced(x); }
        else { x.misses++; render(); x.el.classList.add('cma-bad'); setTimeout(function () { x.el.classList.remove('cma-bad'); }, ctx.test ? 0 : 700); if (opts.onWrong) opts.onWrong(x, j); }
      } else { x.bin = j; render(); }
    }
    W = {
      locked: false, items: items, bins: bins,
      place: function (x) { x.bin = x.it.bin; x.locked = true; x.el.classList.add('cma-ok'); render(); },
      allIn: function () { return items.every(function (x) { return x.bin >= 0; }); },
      check: function () {
        var wrong = items.filter(function (x) { return x.bin !== x.it.bin; });
        items.forEach(function (x) { if (x.bin === x.it.bin) { x.locked = true; x.el.classList.add('cma-ok'); } });
        wrong.forEach(function (x) { x.bin = -1; x.el.classList.add('cma-bad'); (function (xx) { setTimeout(function () { xx.el.classList.remove('cma-bad'); }, ctx.test ? 0 : 900); })(x); });
        render();
        return wrong;
      },
      tapRightOne: function () { var x = items.filter(function (x) { return !x.locked && x.bin !== x.it.bin; })[0]; if (!x) return false; if (x.bin >= 0) tapItem(x); if (sel !== x) tapItem(x); tapBin(x.it.bin); return true; },
      tapRightAll: function () { var n = 0; while (W.tapRightOne() && n++ < 50) {} },
      tapWrongOne: function () {
        var x = items.filter(function (x) { return !x.locked; })[0]; if (!x) return false;
        if (x.bin >= 0) tapItem(x); if (sel !== x) tapItem(x);
        tapBin((x.it.bin + 1) % data.bins.length); return x;
      },
      setRight: function () { items.forEach(function (x) { x.bin = x.it.bin; x.locked = true; x.el.classList.add('cma-ok'); }); sel = null; render(); },
      lock: function () { W.locked = true; items.forEach(function (x) { x.el.disabled = true; }); bins.forEach(function (b) { b.el.disabled = true; }); }
    };
    body.appendChild(pool); body.appendChild(binsEl);
    render();
    return W;
  }
  function itemName(t, ctx) { return plain(t, ctx); }
  QTYPES.sort = function (body, q, ctx, api) {
    var checkB = btn('Check ✓', 'go', function () { W.submit(); });
    checkB.disabled = true;
    var sw = sortWidget(body, q, ctx, { onChange: function (all) { checkB.disabled = !all; }, nudge: function () { api.info('Tap a picture first, then tap where it goes.'); } });
    api.row.appendChild(checkB);
    var W = {
      submit: function () {
        if (!sw.allIn()) { api.info('Sort every card first.'); return; }
        var wrong = sw.check();
        if (!wrong.length) { checkB.style.display = 'none'; api.right(''); return; }
        var x = wrong[0];
        api.wrong((wrong.length > 1 ? wrong.length + ' are in the wrong place. ' : '') + itemName(x.it.t, ctx) + ': ' + x.it.why);
      },
      toRight: function () { sw.tapRightAll(); },
      toWrong: function () {
        // put everything in its right bin except one
        var x = sw.tapWrongOne(); if (!x) return false;
        var guard = 0;
        while (sw.items.some(function (y) { return y.bin < 0; }) && guard++ < 50) { var y = sw.items.filter(function (y) { return y.bin < 0; })[0]; y.el.click(); sw.bins[y.it.bin].el.click(); }
        return true;
      },
      showAnswer: function () { sw.setRight(); checkB.style.display = 'none'; },
      explain: function () { return q.items.map(function (it) { return itemName(it.t, ctx) + ': ' + it.why; }).slice(0, 3).join(' '); },
      lock: function () { sw.lock(); checkB.disabled = true; }
    };
    return W;
  };

  // match: tap one side, then its partner. live:true checks each pair at once.
  var PAIR_COL = ['#4f8cff', '#ff8a3d', '#2fbf71', '#b45cff', '#ff5c8a', '#e0a106'];
  function matchWidget(body, pairs, ctx, opts) {
    var L = pairs.map(function (p, i) { return { t: p[0], i: i, side: 0, mate: null, locked: false }; });
    var Rr = pairs.map(function (p, i) { return { t: p[1], i: i, side: 1, mate: null, locked: false }; });
    var sel = null, W, colors = 0;
    var colL = h('div', { class: 'cma-mcol' }), colR = h('div', { class: 'cma-mcol' });
    L.concat(Rr).forEach(function (x) { x.el = btn(rich(x.t, ctx), 'cma-card cma-mcard', function () { tap(x); }); });
    shuffle(L).forEach(function (x) { colL.appendChild(x.el); });
    shuffledNot(Rr, function (s) { return false; }).forEach(function (x) { colR.appendChild(x.el); });
    function paint(x, col, n) {
      x.el.style.borderColor = col || ''; x.el.style.boxShadow = col ? '0 4px 0 ' + col : '';
      var tag = x.el.querySelector('.cma-tag'); if (tag) tag.parentNode.removeChild(tag);
      if (n) x.el.appendChild(h('b', { class: 'cma-tag', style: 'background:' + col, text: String(n) }));
    }
    function unpair(x) { var m = x.mate; if (!m) return; x.mate = m.mate = null; paint(x); paint(m); }
    function tap(x) {
      if (W.locked || x.locked) return;
      sfx(ctx, 'tap');
      if (x.mate) { unpair(x); sel = x; }
      else if (sel && sel.side !== x.side) { var a = sel; sel = null; pair(a.side === 0 ? a : x, a.side === 0 ? x : a); }
      else sel = sel === x ? null : x;
      L.concat(Rr).forEach(function (y) { y.el.classList.toggle('cma-sel', sel === y); });
    }
    function pair(l, r) {
      if (opts.live) {
        if (l.i === r.i) { lockPair(l, r); if (opts.onPaired) opts.onPaired(l, r); }
        else { [l, r].forEach(function (y) { y.el.classList.add('cma-bad'); setTimeout(function () { y.el.classList.remove('cma-bad'); }, ctx.test ? 0 : 700); }); if (opts.onWrong) opts.onWrong(l, r); }
      } else {
        var c = PAIR_COL[colors++ % PAIR_COL.length]; l.mate = r; r.mate = l; paint(l, c, colors); paint(r, c, colors);
        if (opts.onChange) opts.onChange(L.every(function (y) { return !!y.mate; }));
      }
    }
    function lockPair(l, r) {
      var c = PAIR_COL[l.i % PAIR_COL.length]; l.mate = r; r.mate = l; l.locked = r.locked = true;
      paint(l, c, l.i + 1); paint(r, c, l.i + 1); l.el.classList.add('cma-ok'); r.el.classList.add('cma-ok');
    }
    W = {
      locked: false, L: L, R: Rr,
      allPaired: function () { return L.every(function (y) { return !!y.mate; }); },
      check: function () {
        var bad = L.filter(function (l) { return !l.mate || l.mate.i !== l.i; });
        L.forEach(function (l) { if (l.mate && l.mate.i === l.i) lockPair(l, l.mate); });
        var out = bad.map(function (l) { return [l, l.mate]; });
        bad.forEach(function (l) { if (l.mate) { var m = l.mate; unpair(l); [l, m].forEach(function (y) { y.el.classList.add('cma-bad'); setTimeout(function () { y.el.classList.remove('cma-bad'); }, ctx.test ? 0 : 800); }); } });
        if (opts.onChange) opts.onChange(W.allPaired());
        return out;
      },
      tapRightOne: function () { var l = L.filter(function (l) { return !l.locked && !(l.mate && l.mate.i === l.i); })[0]; if (!l) return false; if (l.mate) tap(l); if (Rr[l.i].mate) tap(Rr[l.i]); sel = null; tap(l); tap(Rr[l.i]); return true; },
      tapRightAll: function () { var n = 0; while (W.tapRightOne() && n++ < 20) {} },
      tapWrongOne: function () {
        var free = L.filter(function (l) { return !l.locked; }); if (!free.length) return false;
        var l = free[0], r = Rr.filter(function (r) { return !r.locked && r.i !== l.i; })[0]; if (!r) return false;
        if (l.mate) tap(l); if (r.mate) tap(r); sel = null; tap(l); tap(r); return [l, r];
      },
      setRight: function () { L.forEach(function (l) { if (l.mate) unpair(l); }); L.forEach(function (l) { lockPair(l, Rr[l.i]); }); },
      lockIdx: function (i) { var l = L[i], r = Rr[i]; if (l.mate) unpair(l); if (r.mate) unpair(r); lockPair(l, r); },
      lock: function () { W.locked = true; L.concat(Rr).forEach(function (y) { y.el.disabled = true; }); }
    };
    body.appendChild(h('div', { class: 'cma-match' }, [colL, colR]));
    return W;
  }
  QTYPES.match = function (body, q, ctx, api) {
    var checkB = btn('Check ✓', 'go', function () { W.submit(); });
    checkB.disabled = true;
    var mw = matchWidget(body, q.pairs, ctx, { onChange: function (all) { checkB.disabled = !all; } });
    api.row.appendChild(checkB);
    var W = {
      submit: function () {
        if (!mw.allPaired()) { api.info('Join every pair first.'); return; }
        var bad = mw.check();
        if (!bad.length) { checkB.style.display = 'none'; api.right(''); return; }
        var p = bad[0];
        api.wrong((bad.length > 1 ? bad.length + ' pairs are mixed up. ' : '') + itemName(p[0].t, ctx) + ' does not go with ' + itemName(p[1].t, ctx) + '. Try again.');
      },
      toRight: function () { mw.tapRightAll(); },
      toWrong: function () {
        // pair everything, but swap two partners
        var free = mw.L.filter(function (l) { return !l.locked; });
        if (free.length < 2) return false;
        free.forEach(function (l) { if (l.mate) l.el.click(); });
        var a = free[0], b = free[1];
        a.el.click(); mw.R[b.i].el.click(); b.el.click(); mw.R[a.i].el.click();
        free.slice(2).forEach(function (l) { l.el.click(); mw.R[l.i].el.click(); });
        return true;
      },
      showAnswer: function () { mw.setRight(); checkB.style.display = 'none'; },
      explain: function () { return q.explain || ''; },
      lock: function () { mw.lock(); checkB.disabled = true; }
    };
    return W;
  };

  var ACT = {};

  // ================================================================ ACTIVITIES (part A)
  // single(R, build): an activity that is one long step. build(done) returns { el, solve, miss }.
  function single(R, build) {
    var d = deferred();
    var st = build(function () { d.resolve(); });
    st.done = d.promise;
    return R.run(1, function () { return st; }, { noDots: true });
  }
  function taskSay(R, a, t, i) { if (i === 0 && a.say) R.seq([a.say, t.say]); else R.say(t.say || (i === 0 ? a.say : '')); }

  // ---------------- sort: tap a card, then its box; each move is checked at once
  ACT.sort = function (host, a, ctx) {
    var R = Runner(host, a, ctx);
    return single(R, function (done) {
      var wrap = h('div', { class: 'cma-task' }), body = h('div'), fb = feedback(), finished = false;
      if (a.say) { wrap.appendChild(promptBox(R, a.say)); R.say(a.say); }
      wrap.appendChild(body); wrap.appendChild(fb);
      var sw = sortWidget(body, a, ctx, {
        live: true,
        nudge: function () { var t = 'Tap a card first, then tap its box.'; fb.show(t, 'info', ctx); R.say(t); },
        onPlaced: function (x) { var t = '✓ ' + itemName(x.it.t, ctx) + ': ' + x.it.why; fb.show(t, 'good', ctx); R.say(x.it.why); end(); },
        onWrong: function (x, j) {
          R.mistakes++; sfx(ctx, 'bad');
          var nm = itemName(x.it.t, ctx), bn = plain(a.bins[j].name, ctx), t;
          if (x.misses >= 3) { sw.place(x); t = nm + ' goes in ' + plain(a.bins[x.it.bin].name, ctx) + '. ' + x.it.why; fb.show(t, 'reveal', ctx); R.say(t); end(); return; }
          t = x.misses === 1 ? nm + ' does not go in ' + bn + '. Think again!' : 'Not ' + bn + '. ' + x.it.why;
          fb.show(t, 'bad', ctx); R.say(t);
        }
      });
      function end() {
        if (finished || !sw.allIn()) return;
        finished = true; sfx(ctx, 'good'); burst(wrap, ctx);
        var t = praise() + ' Everything is sorted.' + (a.explain ? ' ' + a.explain : '');
        fb.show(t, 'good', ctx); R.say(t);
        wait(ctx, 1400).then(done);
      }
      return { el: wrap, solve: function () { sw.tapRightAll(); }, miss: function () { return !!sw.tapWrongOne(); } };
    }).then(function () { return R.finish(); });
  };

  // ---------------- order: tap cards into numbered boxes, then check
  ACT.order = function (host, a, ctx) {
    var R = Runner(host, a, ctx);
    if (a.say) R.say(a.say);
    return R.run(1, function () {
      var body = h('div'), ow;
      var t = checkTask(R, {
        say: a.say, body: body,
        check: function () {
          if (!ow.full()) return { soft: 'Put every card in a box first.' };
          var bad = ow.check();
          return bad ? (bad === 1 ? 'One card is in the wrong place. It went back: where does it go?' : bad + ' cards are in the wrong places. They went back: try again.') : true;
        },
        toRight: function (reveal) { if (reveal) ow.setRight(); else ow.tapRight(); },
        toWrong: function () { return ow.tapWrong(); },
        reveal: a.explain, after: function () { return a.explain || ''; },
        lock: function () { ow.lock(); }
      });
      ow = orderWidget(body, a.items, ctx, {});
      return t;
    }, { noDots: true }).then(function () { return R.finish(); });
  };

  // ---------------- match: tap one side, then its partner; each pair is checked at once
  ACT.match = function (host, a, ctx) {
    var R = Runner(host, a, ctx);
    return single(R, function (done) {
      var wrap = h('div', { class: 'cma-task' }), body = h('div'), fb = feedback(), misses = {}, finished = false;
      if (a.say) { wrap.appendChild(promptBox(R, a.say)); R.say(a.say); }
      wrap.appendChild(body); wrap.appendChild(fb);
      var mw = matchWidget(body, a.pairs, ctx, {
        live: true,
        onPaired: function (l, r) { sfx(ctx, 'tap'); fb.show('✓ ' + itemName(l.t, ctx) + ' → ' + itemName(r.t, ctx), 'good', ctx); end(); },
        onWrong: function (l, r) {
          R.mistakes++; sfx(ctx, 'bad');
          misses[l.i] = (misses[l.i] || 0) + 1;
          var t;
          if (misses[l.i] >= 3) { mw.lockIdx(l.i); t = itemName(l.t, ctx) + ' goes with ' + itemName(a.pairs[l.i][1], ctx) + '.'; fb.show(t, 'reveal', ctx); R.say(t); end(); return; }
          t = itemName(l.t, ctx) + ' and ' + itemName(r.t, ctx) + ' do not go together. Try another.';
          fb.show(t, 'bad', ctx); R.say(t);
        }
      });
      function end() {
        if (finished || !mw.L.every(function (l) { return l.locked; })) return;
        finished = true; sfx(ctx, 'good'); burst(wrap, ctx);
        var t = praise() + ' All matched!' + (a.explain ? ' ' + a.explain : '');
        fb.show(t, 'good', ctx); R.say(t);
        wait(ctx, 1400).then(done);
      }
      return { el: wrap, solve: function () { mw.tapRightAll(); }, miss: function () { return !!mw.tapWrongOne(); } };
    }).then(function () { return R.finish(); });
  };

  // ---------------- scenario: what would you do? Kind/safe/wise choices; a weak choice shows what happens
  ACT.scenario = function (host, a, ctx) {
    var R = Runner(host, a, ctx);
    return R.run(a.scenes.length, function (i) {
      var s = a.scenes[i], d = deferred(), state = 'open', nextB = null;
      var wrap = h('div', { class: 'cma-task cma-scene' });
      wrap.appendChild(richEl('div', 'cma-scene-em', s.em, ctx));
      wrap.appendChild(promptBox(R, s.text));
      if (i === 0 && a.say) R.seq([a.say, s.text]); else R.say(s.text);
      var opts = h('div', { class: 'cma-options' }), fb = feedback(), row = h('div', { class: 'cma-actions' });
      var list = shuffle(s.options.map(function (o) { return { o: o }; }));
      list.forEach(function (x) {
        x.b = btn(rich(x.o.t, ctx), 'cma-choice cma-opt', function () { pick(x); });
        opts.appendChild(x.b);
      });
      wrap.appendChild(opts); wrap.appendChild(fb); wrap.appendChild(row);
      function pick(x) {
        if (state !== 'open' || x.b.disabled) return;
        if (x.o.good) {
          state = 'result'; x.b.classList.add('cma-ok'); sfx(ctx, 'good'); burst(wrap, ctx);
          list.forEach(function (y) { y.b.disabled = true; });
          fb.show('✓ ' + x.o.result, 'good', ctx); R.say(x.o.result);
          nextB = btn('Next ▶', 'go', function () { if (state !== 'result') return; state = 'done'; d.resolve(); });
          row.appendChild(nextB);
        } else {
          R.mistakes++; sfx(ctx, 'bad'); x.b.classList.add('cma-bad'); x.b.disabled = true;
          fb.show(x.o.result, 'bad', ctx); R.say(x.o.result);
        }
      }
      return {
        el: wrap, done: d.promise,
        solve: function () { if (state === 'open') pick(list.filter(function (x) { return x.o.good; })[0]); if (state === 'result') nextB.click(); },
        miss: function () { var w = list.filter(function (x) { return !x.o.good && !x.b.disabled; })[0]; if (!w || state !== 'open') return false; pick(w); return true; }
      };
    }).then(function () { return R.finish(); });
  };

  // ---------------- picker: choose items so every group has what it needs, leave the tricks
  ACT.picker = function (host, a, ctx) {
    var R = Runner(host, a, ctx);
    if (a.say) R.say(a.say);
    return R.run(1, function () {
      var body = h('div', { class: 'cma-picker' });
      var needs = h('div', { class: 'cma-needs' }), grid = h('div', { class: 'cma-pickgrid' });
      var items = shuffle(a.items.map(function (it, i) { return { it: it, i: i, on: false, out: false }; }));
      var max = a.max || items.length, countEl = h('span', { class: 'cma-count' });
      var needEls = a.groups.map(function (g) { var n = h('b'); needs.appendChild(h('div', { class: 'cma-need' }, [h('span', { class: 'cma-needem', text: g.em || '•' }), richEl('span', '', g.name, ctx), n])); return n; });
      needs.appendChild(h('div', { class: 'cma-need total' }, ['🧺 ', countEl]));
      body.appendChild(needs); body.appendChild(grid);
      var t;
      items.forEach(function (x) {
        x.b = btn(rich(x.it.t, ctx), 'cma-card cma-pick', function () { tap(x); });
        grid.appendChild(x.b);
      });
      function picked() { return items.filter(function (x) { return x.on; }); }
      function render() {
        a.groups.forEach(function (g, gi) {
          var n = picked().filter(function (x) { return x.it.group === gi; }).length;
          needEls[gi].textContent = Math.min(n, g.need) + '/' + g.need;
          needEls[gi].parentNode.classList.toggle('met', n >= g.need);
        });
        countEl.textContent = picked().length + '/' + max;
        items.forEach(function (x) { x.b.classList.toggle('cma-sel', x.on); });
      }
      function tap(x) {
        if (!t.isOpen() || x.out) return;
        if (x.it.group === -1) {
          R.mistakes++; sfx(ctx, 'bad'); x.out = true; x.b.classList.add('cma-bad'); x.b.disabled = true;
          var w = itemName(x.it.t, ctx) + ': ' + x.it.why; t.fb.show(w, 'bad', ctx); R.say(x.it.why); return;
        }
        if (!x.on && picked().length >= max) { var m = 'Your basket is full. Tap one to take it out.'; t.fb.show(m, 'info', ctx); R.say(m); return; }
        x.on = !x.on; sfx(ctx, 'tap'); render();
      }
      function setRight() {
        items.forEach(function (x) { if (x.on) tap(x); });
        a.groups.forEach(function (g, gi) { items.filter(function (x) { return x.it.group === gi; }).slice(0, g.need).forEach(function (x) { tap(x); }); });
      }
      t = checkTask(R, {
        say: a.say, body: body, btn: 'Done ✓',
        check: function () {
          var miss = a.groups.map(function (g, gi) { return { g: g, n: g.need - picked().filter(function (x) { return x.it.group === gi; }).length }; }).filter(function (m) { return m.n > 0; });
          if (!miss.length) return true;
          var m = miss[0];
          return 'You still need ' + m.n + ' more from ' + plain(m.g.name, ctx) + '.';
        },
        toRight: setRight,
        toWrong: function () { items.forEach(function (x) { if (x.on) tap(x); }); },
        reveal: a.explain, after: function () { return a.explain || ''; },
        lock: function () { items.forEach(function (x) { x.b.disabled = true; }); }
      });
      render();
      return t;
    }, { noDots: true }).then(function () { return R.finish(); });
  };

  // ---------------- numberline: tap the line (or nudge ◀ ▶) to choose where you land, then Jump
  ACT.numberline = function (host, a, ctx) {
    var R = Runner(host, a, ctx), step = a.step || 1, n = Math.round((a.max - a.min) / step), dp = Math.max(decs(step), decs(a.min));
    function val(k) { return round(a.min + k * step, dp + 2); }
    function idx(v) { return Math.round((v - a.min) / step); }
    var W = 1000, M = 46, Y = 120;
    function X(k) { return M + k / n * (W - 2 * M); }
    // label ticks at round multiples so labels never crowd (…, -10, 0, 10, …)
    var maxLab = Math.max(fmtNum(a.min).length, fmtNum(a.max).length, fmtNum(val(1)).length);
    var room = Math.floor((W - 2 * M) / (maxLab * 15 + 18)), every = 1;
    [1, 2, 5, 10, 20, 25, 50, 100].some(function (k) { every = k; return n / k + 1 <= room; });
    function labelled(k) {
      var q = val(k) / (every * step);
      if (Math.abs(q - Math.round(q)) < 1e-6) return true;
      if (k === 0 || k === n) { for (var j = 1; j < every / 2; j++) { if (labelled(k + (k === 0 ? j : -j))) return false; } return true; }
      return false;
    }
    return R.run(a.tasks.length, function (i) {
      var t = a.tasks[i], sel = t.start != null ? idx(t.start) : null, ans = idx(t.answer);
      var box = h('div', { class: 'cma-nl' });
      var read = h('div', { class: 'cma-nlread' });
      var svg = svgEl('svg', { viewBox: '0 0 ' + W + ' 200', class: 'cma-svg cma-nlsvg', role: 'img', 'aria-label': 'number line from ' + a.min + ' to ' + a.max });
      box.appendChild(read); box.appendChild(svg);
      var nudge = h('div', { class: 'cma-row cma-center' }, [
        btn('◀', 'cma-round', function () { move(-1); }, { 'aria-label': 'Left' }),
        btn('▶', 'cma-round', function () { move(1); }, { 'aria-label': 'Right' })]);
      box.appendChild(nudge);
      function draw(hop) {
        var s = '<line x1="' + M + '" y1="' + Y + '" x2="' + (W - M) + '" y2="' + Y + '" stroke="#1f2544" stroke-width="5" stroke-linecap="round"/>';
        for (var k = 0; k <= n; k++) {
          var lab = labelled(k);
          s += '<line x1="' + X(k) + '" y1="' + (Y - (lab ? 18 : 10)) + '" x2="' + X(k) + '" y2="' + (Y + (lab ? 18 : 10)) + '" stroke="#1f2544" stroke-width="' + (lab ? 4 : 2.5) + '"/>';
          if (lab) s += '<text x="' + X(k) + '" y="' + (Y + 52) + '" text-anchor="middle" font-size="26" font-weight="700" fill="#1f2544">' + fmtNum(val(k)) + '</text>';
        }
        if (t.start != null) s += '<text x="' + X(idx(t.start)) + '" y="' + (Y - 26) + '" text-anchor="middle" font-size="40">🐸</text><circle cx="' + X(idx(t.start)) + '" cy="' + Y + '" r="9" fill="#2fbf71"/>';
        if (hop) s += hop;
        if (sel != null) s += '<g class="cma-pin"><circle cx="' + X(sel) + '" cy="' + Y + '" r="12" fill="var(--accent,#4f8cff)" stroke="#fff" stroke-width="4"/><path d="M' + (X(sel) - 16) + ' ' + (Y - 66) + ' h32 l-16 24 z" fill="var(--accent,#4f8cff)"/></g>';
        svg.innerHTML = s;
        read.textContent = sel == null ? 'Tap the line' : fmtNum(val(sel));
      }
      function move(d) { if (!task.isOpen()) return; sel = clamp((sel == null ? (t.start != null ? idx(t.start) : 0) : sel) + d, 0, n); sfx(ctx, 'tap'); draw(); }
      svg.addEventListener('click', function (ev) {
        if (!task.isOpen()) return;
        var r = svg.getBoundingClientRect(); if (!r.width) return;
        var x = (ev.clientX - r.left) / r.width * W;
        sel = clamp(Math.round((x - M) / (W - 2 * M) * n), 0, n); sfx(ctx, 'tap'); draw();
      });
      function hint() {
        var v = val(sel), dist = Math.abs(sel - ans), j = plural(dist, 'jump');
        if (t.start != null && t.start !== t.answer) {
          var s0 = idx(t.start), dir = ans > s0 ? 1 : -1;
          if (sel === s0) return 'You are still on ' + fmtNum(t.start) + '. Now make the jump!';
          if ((sel - s0) * dir < 0) return 'You landed on ' + fmtNum(v) + '. That is the wrong way: go ' + (dir > 0 ? 'up the line, to the right.' : 'back down the line, to the left.');
          if ((sel - ans) * dir < 0) return 'You landed on ' + fmtNum(v) + ', ' + j + ' short.';
          return 'You landed on ' + fmtNum(v) + ', ' + j + ' too far.';
        }
        return 'You chose ' + fmtNum(v) + '. Look again: it is ' + (dist <= 2 ? 'close, a little ' : '') + (sel < ans ? 'further right.' : 'further left.');
      }
      var task = checkTask(R, {
        say: t.say, body: box, btn: 'Jump! ✓',
        check: function () { if (sel == null) return { soft: 'Tap the line where you land.' }; return sel === ans ? true : hint(); },
        toRight: function () { sel = ans; draw(); },
        toWrong: function () { sel = ans > 0 ? ans - 1 : ans + 1; draw(); },
        reveal: function () { return 'It lands on ' + fmtNum(t.answer) + '.'; },
        onRight: function () {
          if (t.start == null || ctx.test) return;
          var s0 = idx(t.start), hops = Math.abs(ans - s0), per = hops <= 12 ? 1 : hops, k = 0, dir = ans > s0 ? 1 : -1;
          return (function hopOnce() {
            if (k >= hops) return P();
            var a0 = s0 + k * dir, a1 = s0 + Math.min(hops, k + per) * dir; k += per;
            return tween(ctx, 260, function (p) {
              var x = X(a0) + (X(a1) - X(a0)) * p, y = Y - 30 - Math.sin(p * Math.PI) * 60;
              draw('<text x="' + x + '" y="' + y + '" text-anchor="middle" font-size="40">🐸</text>');
            }).then(hopOnce);
          })();
        }
      });
      draw();
      taskSay(R, a, t, i);
      return task;
    }).then(function () { return R.finish(); });
  };

  // ---------------- count: touch each one once, then choose the number
  ACT.count = function (host, a, ctx) {
    var R = Runner(host, a, ctx);
    return R.run(a.tasks.length, function (i) {
      var t = a.tasks[i], counted = 0, picked = null;
      var box = h('div', { class: 'cma-countbox' });
      var field = h('div', { class: 'cma-field' }), choices = h('div', { class: 'cma-choices three' });
      var things = range(1, t.n).map(function () {
        var b = btn(t.em, 'cma-thing', function () { tap(b); }, { style: 'transform:rotate(' + Math.round(Math.random() * 30 - 15) + 'deg)' });
        b.num = 0; field.appendChild(b); return b;
      });
      box.appendChild(field); box.appendChild(choices);
      function tap(b) {
        if (!task.isOpen()) return;
        if (b.num) { task.fb.show('That one is counted already. Find one without a number.', 'info', ctx); return; }
        b.num = ++counted; b.classList.add('done'); b.appendChild(h('b', { class: 'cma-tag', text: String(counted) }));
        sfx(ctx, 'tap'); tone(ctx, 440 + counted * 22, 0.12, 0.12, 'sine');
        if (ctx.say && counted <= 30) R.say(String(counted));
        if (counted === t.n) showChoices();
      }
      function showChoices() {
        clear(choices);
        var opts = [t.n, t.n + 1, t.n > 1 ? t.n - 1 : t.n + 2].sort(function (x, y) { return x - y; });
        opts.forEach(function (v) { choices.appendChild(btn(String(v), 'cma-choice cma-big', function () { picked = v; task.submit(); })); });
        var q = 'How many ' + t.em + ' are there?'; task.fb.show(q, 'info', ctx); R.say(q);
      }
      var task = checkTask(R, {
        say: t.say || a.say || 'Touch each one to count it.', body: box, btn: false,
        check: function () {
          if (picked == null) return { soft: 'Touch each one to count it.' };
          if (picked === t.n) return true;
          var v = picked; picked = null;
          return 'Not ' + v + '. Look at the number on the last one you touched: it says ' + t.n + '.';
        },
        toRight: function () { things.forEach(function (b) { if (!b.num) b.click(); }); picked = t.n; },
        toWrong: function () { things.forEach(function (b) { if (!b.num) b.click(); }); picked = t.n + 1; },
        reveal: function () { return 'There are ' + t.n + '.'; },
        after: function () { return 'There are ' + t.n + '!'; }
      });
      if (i === 0 && a.say && t.say) R.seq([a.say, t.say]); else R.say(t.say || a.say || 'Touch each one to count it.');
      return task;
    }).then(function () { return R.finish(); });
  };

  // ---------------- tenframe: fill counters, see how many more make ten
  ACT.tenframe = function (host, a, ctx) {
    var R = Runner(host, a, ctx);
    return R.run(a.tasks.length, function (i) {
      var t = a.tasks[i], frames = t.target > 10 ? 2 : 1, cap = frames * 10, n = 0;
      var box = h('div', { class: 'cma-tenbox' }), cells = [], show = h('div', { class: 'cma-bignum' });
      var fr = h('div', { class: 'cma-frames' });
      for (var f = 0; f < frames; f++) {
        var g = h('div', { class: 'cma-tenframe' });
        for (var k = 0; k < 10; k++) { (function (idx) { var c = btn('', 'cma-tcell', function () { tap(idx); }, { 'aria-label': 'box ' + (idx + 1) }); cells.push(c); g.appendChild(c); })(f * 10 + k); }
        fr.appendChild(g);
      }
      box.appendChild(fr); box.appendChild(show);
      function render() {
        cells.forEach(function (c, k) { c.classList.toggle('on', k < n); c.innerHTML = k < n ? '<i></i>' : ''; c.classList.remove('gap'); });
        show.textContent = String(n);
      }
      function tap(k) { if (!task.isOpen()) return; n = k < n ? n - 1 : Math.min(cap, n + 1); sfx(ctx, 'tap'); render(); }
      function set(v) { while (n < v) cells[n].click(); while (n > v) cells[0].click(); }
      var task = checkTask(R, {
        say: t.say, body: box,
        check: function () {
          if (n === t.target) return true;
          return n < t.target ? 'You have ' + n + '. We need ' + t.target + ': that is more. Add some counters.' : 'You have ' + n + '. That is too many for ' + t.target + '. Take some away.';
        },
        toRight: function () { set(t.target); },
        toWrong: function () { set(t.target < cap ? t.target + 1 : t.target - 1); },
        reveal: function () { return t.target + ' counters.'; },
        after: function () {
          cells.forEach(function (c, k) { if (k >= n && k < Math.ceil(n / 10) * 10) c.classList.add('gap'); });
          if (t.target < 10) return t.target + ' and ' + (10 - t.target) + ' more make 10.';
          if (t.target === 10) return 'A full ten!';
          if (t.target < 20) return '10 and ' + (t.target - 10) + ' make ' + t.target + '.';
          return 'Two full tens make 20.';
        }
      });
      render();
      taskSay(R, a, t, i);
      return task;
    }).then(function () { return R.finish(); });
  };

  // ---------------- blocks: base-ten blocks (thousands, hundreds, tens, ones)
  var PV = [{ v: 1000, name: 'thousands', one: 'thousand', cls: 'th' }, { v: 100, name: 'hundreds', one: 'hundred', cls: 'hu' }, { v: 10, name: 'tens', one: 'ten', cls: 'te' }, { v: 1, name: 'ones', one: 'one', cls: 'on' }];
  ACT.blocks = function (host, a, ctx) {
    var R = Runner(host, a, ctx);
    return R.run(a.tasks.length, function (i) {
      var t = a.tasks[i];
      var cols = PV.filter(function (p) { return p.v === 1 || p.v <= Math.max(t.target, 10); });
      var cnt = cols.map(function () { return 0; });
      var box = h('div', { class: 'cma-blocks' });
      var colEls = cols.map(function (p, j) {
        var area = h('div', { class: 'cma-barea' }), dig = h('b', { class: 'cma-digit' });
        var el = h('div', { class: 'cma-bcol ' + p.cls }, [
          h('div', { class: 'cma-bhead', text: p.name }),
          h('div', { class: 'cma-row cma-center' }, [btn('−', 'cma-round small', function () { change(j, -1); }, { 'aria-label': 'Take a ' + p.one }), btn('+', 'cma-round small', function () { change(j, 1); }, { 'aria-label': 'Add a ' + p.one })]),
          area, dig]);
        box.appendChild(el);
        return { area: area, dig: dig, p: p };
      });
      function render() {
        colEls.forEach(function (c, j) {
          clear(c.area);
          for (var k = 0; k < cnt[j]; k++) c.area.appendChild(h('i', { class: 'cma-b ' + c.p.cls }));
          c.dig.textContent = String(cnt[j]);
        });
      }
      function change(j, d) { if (!task.isOpen()) return; cnt[j] = clamp(cnt[j] + d, 0, 19); sfx(ctx, 'tap'); render(); }
      function value() { return sum(cnt.map(function (c, j) { return c * cols[j].v; })); }
      function digits(v) { return cols.map(function (c) { return Math.floor(v / c.v) % 10; }); }
      function setTo(target) { var dg = digits(target); cols.forEach(function (_, j) { while (cnt[j] < dg[j]) change(j, 1); while (cnt[j] > dg[j]) change(j, -1); }); }
      var task = checkTask(R, {
        say: t.say, body: box,
        check: function () {
          var v = value(); if (v === t.target) return true;
          var dg = digits(t.target);
          if (cnt.every(function (c) { return c <= 9; })) {
            var j = cnt.findIndex(function (c, k) { return c !== dg[k]; });
            return 'Look at the ' + cols[j].name + ': ' + fmtNum(t.target) + ' has ' + dg[j] + ' ' + (dg[j] === 1 ? cols[j].one : cols[j].name) + ', and you have ' + cnt[j] + '.';
          }
          return 'You built ' + fmtNum(v) + '. We need ' + fmtNum(t.target) + '.';
        },
        toRight: function () { setTo(t.target); },
        toWrong: function () { setTo(t.target); change(cols.length - 1, cnt[cols.length - 1] < 9 ? 1 : -1); },
        reveal: function () { var dg = digits(t.target); return fmtNum(t.target) + ' is ' + cols.map(function (c, j) { return dg[j] + ' ' + (dg[j] === 1 ? c.one : c.name); }).join(', ') + '.'; },
        after: function () { var dg = digits(t.target); return cols.map(function (c, j) { return dg[j] + ' ' + (dg[j] === 1 ? c.one : c.name); }).join(', ') + ' make ' + fmtNum(t.target) + '.'; }
      });
      render();
      taskSay(R, a, t, i);
      return task;
    }).then(function () { return R.finish(); });
  };

  // ---------------- fraction: tap the equal parts to colour them
  function fracParts(shape, parts) {
    // returns list of SVG path/rect strings with data-k
    var out = [];
    if (shape === 'circle') {
      if (parts === 1) return ['<circle cx="100" cy="100" r="88"/>'];
      for (var k = 0; k < parts; k++) {
        var a0 = k / parts * 2 * Math.PI - Math.PI / 2, a1 = (k + 1) / parts * 2 * Math.PI - Math.PI / 2;
        out.push('<path d="M100 100 L' + round(100 + 88 * Math.cos(a0), 2) + ' ' + round(100 + 88 * Math.sin(a0), 2) + ' A88 88 0 ' + (a1 - a0 > Math.PI ? 1 : 0) + ' 1 ' + round(100 + 88 * Math.cos(a1), 2) + ' ' + round(100 + 88 * Math.sin(a1), 2) + ' Z"/>');
      }
      return out;
    }
    if (shape === 'bar') {
      var w = 380 / parts;
      for (var b = 0; b < parts; b++) out.push('<rect x="' + round(10 + b * w, 2) + '" y="60" width="' + round(w, 2) + '" height="80"/>');
      return out;
    }
    var grid = { 4: [2, 2], 6: [2, 3], 8: [2, 4], 9: [3, 3], 12: [3, 4] }[parts] || [1, parts], rr = grid[0], cc = grid[1];
    for (var r = 0; r < rr; r++) for (var c = 0; c < cc; c++) out.push('<rect x="' + round(12 + c * 176 / cc, 2) + '" y="' + round(12 + r * 176 / rr, 2) + '" width="' + round(176 / cc, 2) + '" height="' + round(176 / rr, 2) + '"/>');
    return out;
  }
  ACT.fraction = function (host, a, ctx) {
    var R = Runner(host, a, ctx);
    return R.run(a.tasks.length, function (i) {
      var t = a.tasks[i], on = [];
      for (var k = 0; k < t.parts; k++) on.push(false);
      var box = h('div', { class: 'cma-frac' });
      var vb = t.shape === 'bar' ? '0 0 400 200' : '0 0 200 200';
      var svg = svgEl('svg', { viewBox: vb, class: 'cma-svg cma-fracsvg ' + t.shape, role: 'img', 'aria-label': t.shape + ' cut into ' + t.parts + ' equal parts' });
      var read = h('div', { class: 'cma-fracread' });
      box.appendChild(svg); box.appendChild(read);
      var shapes = fracParts(t.shape, t.parts);
      function render() {
        svg.innerHTML = shapes.map(function (s, k) { return s.replace(/^<(\w+)/, '<$1 data-k="' + k + '" class="cma-part' + (on[k] ? ' on' : '') + '"'); }).join('');
        var c = on.filter(Boolean).length;
        read.innerHTML = '<span class="cma-fr"><b>' + c + '</b><i></i><b>' + t.parts + '</b></span> <span>' + c + ' of ' + t.parts + ' parts coloured</span>';
      }
      svg.addEventListener('click', function (ev) { var k = ev.target && ev.target.getAttribute && ev.target.getAttribute('data-k'); if (k != null) toggle(+k); });
      function toggle(k) { if (!task.isOpen()) return; on[k] = !on[k]; sfx(ctx, 'tap'); render(); }
      function setN(v) { for (var k = 0; k < t.parts; k++) if (on[k] !== (k < v)) toggle(k); }
      var task = checkTask(R, {
        say: t.say, body: box,
        check: function () {
          var c = on.filter(Boolean).length;
          if (c === t.shade) return true;
          return 'You coloured ' + c + ' of the ' + t.parts + ' parts. We need ' + t.shade + ' out of ' + t.parts + '.';
        },
        toRight: function () { setN(t.shade); },
        toWrong: function () { setN(t.shade < t.parts ? t.shade + 1 : t.shade - 1); },
        reveal: function () { return t.shade + ' out of ' + t.parts + ' equal parts.'; },
        after: function () { return t.shade + ' out of ' + t.parts + ' equal parts is ' + t.shade + '/' + t.parts + '.'; }
      });
      render();
      taskSay(R, a, t, i);
      return task;
    }).then(function () { return R.finish(); });
  };

  // ---------------- clock: move the hands with big buttons
  var NUMW = ['twelve', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
  function timeWords(hh, mm) {
    var nx = hh % 12 + 1;
    if (mm === 0) return NUMW[hh] + " o'clock";
    if (mm === 15) return 'quarter past ' + NUMW[hh];
    if (mm === 30) return 'half past ' + NUMW[hh];
    if (mm === 45) return 'quarter to ' + NUMW[nx];
    if (mm < 30) return mm + ' minutes past ' + NUMW[hh];
    return (60 - mm) + ' minutes to ' + NUMW[nx];
  }
  function clockSVG(total) {
    var mm = total % 60, hh = Math.floor(total / 60) % 12, s = '<circle cx="100" cy="100" r="92" fill="#fff" stroke="#1f2544" stroke-width="6"/>';
    for (var k = 0; k < 60; k++) { var an = k * 6 * Math.PI / 180, big = k % 5 === 0; s += '<line x1="' + round(100 + 84 * Math.sin(an), 1) + '" y1="' + round(100 - 84 * Math.cos(an), 1) + '" x2="' + round(100 + (big ? 74 : 80) * Math.sin(an), 1) + '" y2="' + round(100 - (big ? 74 : 80) * Math.cos(an), 1) + '" stroke="#1f2544" stroke-width="' + (big ? 3 : 1.2) + '"/>'; }
    for (var n = 1; n <= 12; n++) { var a2 = n * 30 * Math.PI / 180; s += '<text x="' + round(100 + 60 * Math.sin(a2), 1) + '" y="' + round(100 - 60 * Math.cos(a2) + 7, 1) + '" text-anchor="middle" font-size="19" font-weight="800" fill="#1f2544">' + n + '</text>'; }
    var ha = (hh * 30 + mm * 0.5), ma = mm * 6;
    s += '<line class="cma-hand-h" x1="100" y1="100" x2="100" y2="54" stroke="#e5484d" stroke-width="9" stroke-linecap="round" transform="rotate(' + ha + ' 100 100)"/>';
    s += '<line class="cma-hand-m" x1="100" y1="100" x2="100" y2="26" stroke="#1f2544" stroke-width="6" stroke-linecap="round" transform="rotate(' + ma + ' 100 100)"/>';
    s += '<circle cx="100" cy="100" r="7" fill="#1f2544"/>';
    return s;
  }
  ACT.clock = function (host, a, ctx) {
    var R = Runner(host, a, ctx);
    return R.run(a.tasks.length, function (i) {
      var t = a.tasks[i], target = (t.h % 12) * 60 + t.m, cur = target === 0 ? 180 : 0;
      var box = h('div', { class: 'cma-clock' });
      var svg = svgEl('svg', { viewBox: '0 0 200 200', class: 'cma-svg cma-clocksvg', role: 'img', 'aria-label': 'clock' });
      var dig = h('div', { class: 'cma-digital' });
      box.appendChild(svg);
      box.appendChild(h('div', { class: 'cma-clockbtns' }, [
        h('div', { class: 'cma-handrow hh' }, [h('span', { text: 'Short hand' }), btn('⟲', 'cma-round', function () { turn(-60); }, { 'aria-label': 'hour back' }), btn('⟳', 'cma-round', function () { turn(60); }, { 'aria-label': 'hour on' })]),
        h('div', { class: 'cma-handrow mm' }, [h('span', { text: 'Long hand' }), btn('⟲', 'cma-round', function () { turn(-5); }, { 'aria-label': '5 minutes back' }), btn('⟳', 'cma-round', function () { turn(5); }, { 'aria-label': '5 minutes on' })])]));
      box.appendChild(dig);
      function render() { svg.innerHTML = clockSVG(cur); }
      function turn(d) { if (!task.isOpen()) return; cur = ((cur + d) % 720 + 720) % 720; sfx(ctx, 'tap'); tone(ctx, 1400, 0.03, 0.05, 'square'); render(); }
      function setTo(v) { var g = 0; while (cur !== v && g++ < 300) { var dm = ((v % 60) - (cur % 60) + 60) % 60; if (dm) turn(5); else turn(60); } }
      function where(mm) { return mm === 0 ? '12' : String(mm / 5); }
      var task = checkTask(R, {
        say: t.say, body: box,
        check: function () {
          var hh = Math.floor(cur / 60) % 12, mm = cur % 60;
          if (cur === target) return true;
          if (mm !== t.m) return 'Look at the long minute hand. For ' + timeWords(t.h % 12 || 12, t.m) + ' it points to ' + where(t.m) + '. Yours points to ' + where(mm) + '.';
          return 'The long hand is right! Now the short hour hand: for ' + timeWords(t.h % 12 || 12, t.m) + ' it ' + (t.m === 0 ? 'points to ' + t.h : 'is between ' + t.h + ' and ' + (t.h % 12 + 1)) + '. Yours is near ' + ((hh || 12)) + '.';
        },
        toRight: function () { setTo(target); },
        toWrong: function () { setTo((target + 60) % 720); },
        reveal: function () { return 'This is ' + timeWords(t.h % 12 || 12, t.m) + '.'; },
        after: function () { dig.textContent = (t.h % 12 || 12) + ':' + ('0' + t.m).slice(-2); return 'That is ' + timeWords(t.h % 12 || 12, t.m) + '.'; }
      });
      render();
      taskSay(R, a, t, i);
      return task;
    }).then(function () { return R.finish(); });
  };

  // ---------------- coins: pay an amount with the family's real coins and notes
  var CUR_SYM = { AED: 'AED', GBP: '£', INR: '₹', USD: '$', EUR: '€' };
  var NOTE_COL = ['#7cc4a4', '#8fb3ff', '#f2a65a', '#d58ee8', '#f07f8a', '#6fc7d9', '#c9b458'];
  function pieceSVG(v, cur, isNote, idx) {
    var sym = CUR_SYM[cur] || '', big = String(v);
    if (isNote) {
      var c = NOTE_COL[idx % NOTE_COL.length];
      return '<svg viewBox="0 0 120 64" class="cma-note" aria-hidden="true"><rect x="2" y="2" width="116" height="60" rx="8" fill="' + c + '" stroke="' + shade(c, -0.35) + '" stroke-width="3"/>' +
        '<rect x="10" y="10" width="100" height="44" rx="5" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2"/><circle cx="30" cy="32" r="13" fill="#fff" fill-opacity=".45"/>' +
        '<text x="84" y="42" text-anchor="middle" font-size="' + (big.length > 2 ? 24 : 30) + '" font-weight="900" fill="#1f2544">' + big + '</text><text x="30" y="37" text-anchor="middle" font-size="' + (sym.length > 1 ? 10 : 15) + '" font-weight="800" fill="#1f2544">' + esc(sym) + '</text></svg>';
    }
    var gold = idx % 2 === 0, f = gold ? '#f5c542' : '#cfd6e0', st = gold ? '#b98a12' : '#8c96a3';
    var ring = cur === 'GBP' && v === 2 || cur === 'EUR' && v === 2 ? '<circle cx="32" cy="32" r="19" fill="' + (gold ? '#cfd6e0' : '#f5c542') + '"/>' : '';
    return '<svg viewBox="0 0 64 64" class="cma-coin" aria-hidden="true"><circle cx="32" cy="32" r="29" fill="' + f + '" stroke="' + st + '" stroke-width="3"/>' + ring +
      '<circle cx="32" cy="32" r="23" fill="none" stroke="' + st + '" stroke-opacity=".5" stroke-width="1.5"/><text x="32" y="' + (sym.length > 1 ? 36 : 41) + '" text-anchor="middle" font-size="' + (big.length > 1 ? 20 : 26) + '" font-weight="900" fill="#1f2544">' + big + '</text>' +
      (sym ? '<text x="32" y="' + (sym.length > 1 ? 50 : 22) + '" text-anchor="middle" font-size="' + (sym.length > 1 ? 9 : 11) + '" font-weight="800" fill="#1f2544">' + esc(sym) + '</text>' : '') + '</svg>';
  }
  function greedy(amount, dens) {
    var out = [], rest = amount;
    dens.slice().sort(function (x, y) { return y - x; }).forEach(function (d) { while (rest >= d - 1e-9) { out.push(d); rest = round(rest - d, 2); } });
    return rest < 1e-9 ? out : null;
  }
  function purse(ctx, max, onChange) {
    var cur = ctx.cur || 'AED', C = CM.CURRENCIES[cur] || CM.CURRENCIES.AED;
    var dens = CM.denominations(cur).filter(function (d, k) { return d <= max || k === 0; });
    var tray = [], wrap = h('div', { class: 'cma-purse' });
    var bank = h('div', { class: 'cma-bank' }), trayEl = h('div', { class: 'cma-tray' }), tot = h('div', { class: 'cma-total' });
    var pu = { locked: false, dens: dens, wrap: wrap, buttons: {} };
    dens.forEach(function (d) {
      var isNote = C.notes.indexOf(d) >= 0, idx = (isNote ? C.notes : C.coins).indexOf(d);
      var b = btn('', 'cma-piece' + (isNote ? ' note' : ' coin'), function () { pu.add(d); }, { 'aria-label': 'add ' + CM.money(d, cur) });
      b.innerHTML = pieceSVG(d, cur, isNote, idx);
      pu.buttons[d] = b; bank.appendChild(b);
    });
    function render() {
      clear(trayEl);
      tray.forEach(function (d, k) {
        var isNote = C.notes.indexOf(d) >= 0, idx = (isNote ? C.notes : C.coins).indexOf(d);
        var b = btn('', 'cma-piece small' + (isNote ? ' note' : ' coin'), function () { pu.remove(k); }, { 'aria-label': 'take back ' + CM.money(d, cur) });
        b.innerHTML = pieceSVG(d, cur, isNote, idx); trayEl.appendChild(b);
      });
      if (!tray.length) trayEl.appendChild(h('span', { class: 'cma-hintt', text: 'Tap money to put it here' }));
      tot.textContent = CM.money(pu.total(), cur);
      if (onChange) onChange();
    }
    pu.total = function () { return round(sum(tray), 2); };
    pu.add = function (d) { if (pu.locked || tray.length >= 40) return; tray.push(d); sfx(ctx, 'tap'); tone(ctx, 1500, 0.05, 0.06, 'sine'); render(); };
    pu.remove = function (k) { if (pu.locked) return; tray.splice(k, 1); sfx(ctx, 'tap'); render(); };
    pu.clear = function () { while (tray.length) pu.remove(tray.length - 1); };
    pu.payWith = function (list) { pu.clear(); list.forEach(function (d) { pu.buttons[d] ? pu.buttons[d].click() : pu.add(d); }); };
    pu.make = function (amount) { return greedy(amount, CM.denominations(cur)); };
    wrap.appendChild(h('div', { class: 'cma-traywrap' }, [trayEl, tot]));
    wrap.appendChild(bank);
    render();
    return pu;
  }
  ACT.coins = function (host, a, ctx) {
    var R = Runner(host, a, ctx);
    return R.run(a.tasks.length, function (i) {
      var t = a.tasks[i], box = h('div', { class: 'cma-coins' });
      var pu = purse(ctx, t.target, null);
      box.appendChild(pu.wrap);
      var task = checkTask(R, {
        say: t.say, body: box, btn: 'Pay ✓',
        check: function () {
          var v = pu.total();
          if (!v) return { soft: 'Tap the coins and notes to pay.' };
          if (sameNum(v, t.target)) return true;
          return v > t.target ? 'You put down ' + money(v, ctx) + '. That is ' + money(v - t.target, ctx) + ' too much. Take some back.' : 'You put down ' + money(v, ctx) + '. You need ' + money(t.target - v, ctx) + ' more.';
        },
        toRight: function () { pu.payWith(pu.make(t.target)); },
        toWrong: function () { pu.payWith(pu.make(t.target + 1)); },
        reveal: function () { return pu.make(t.target).map(function (d) { return money(d, ctx); }).join(' + ') + ' = ' + money(t.target, ctx) + '.'; },
        after: function () { return 'You paid ' + money(t.target, ctx) + '.'; },
        lock: function () { pu.locked = true; }
      });
      taskSay(R, a, t, i);
      return task;
    }).then(function () { return R.finish(); });
  };

  // ================================================================ ACTIVITIES (part B)

  // ---------------- shop: fill a basket (exact / within budget), then maybe work out the change
  ACT.shop = function (host, a, ctx) {
    var R = Runner(host, a, ctx), g = a.goal || { kind: 'change' }, items = a.items, basket = [], total = 0;
    function cost(list) { return round(sum(list.map(function (k) { return items[k].price; })), 2); }
    function exactSet(v) {
      var best = null;
      (function rec(i, acc, s) { if (best) return; if (sameNum(s, v)) { best = acc.slice(); return; } if (i >= items.length || s > v + 1e-9) return; acc.push(i); rec(i + 1, acc, round(s + items[i].price, 2)); acc.pop(); rec(i + 1, acc, s); })(0, [], 0);
      return best;
    }
    function cheapest(n) { return items.map(function (it, k) { return k; }).sort(function (x, y) { return items[x].price - items[y].price; }).slice(0, n); }
    var steps = g.kind === 'change' ? 2 : 1;
    if (a.say) R.say(a.say);
    return R.run(steps, function (si) {
      if (si === 0) {
        var box = h('div', { class: 'cma-shop' }), shelf = h('div', { class: 'cma-shelf' });
        var bar = h('div', { class: 'cma-basket' }), bl = h('div', { class: 'cma-bitems' }), bt = h('div', { class: 'cma-total' });
        bar.appendChild(h('span', { class: 'cma-bicon', text: '🧺' })); bar.appendChild(bl); bar.appendChild(bt);
        var goalTxt = g.kind === 'exact' ? 'Spend exactly ' + money(g.value, ctx) : g.kind === 'under' ? 'Buy at least ' + g.min + ' things. You have ' + money(a.budget, ctx) : 'You have ' + money(a.budget, ctx);
        box.appendChild(h('div', { class: 'cma-goalchip', text: goalTxt }));
        var ibtns = items.map(function (it, k) {
          var b = btn([h('span', { class: 'cma-shopem', text: it.em }), h('span', { class: 'cma-shopname', text: plain(it.name, ctx) }), h('b', { class: 'cma-price', text: money(it.price, ctx) })], 'cma-card cma-item', function () { tap(k); });
          shelf.appendChild(b); return b;
        });
        box.appendChild(shelf); box.appendChild(bar);
        function render() {
          total = cost(basket);
          clear(bl); basket.forEach(function (k) { bl.appendChild(h('span', { class: 'cma-bitem', text: items[k].em })); });
          if (!basket.length) bl.appendChild(h('span', { class: 'cma-hintt', text: 'Tap things to buy' }));
          bt.textContent = money(total, ctx);
          bt.classList.toggle('over', total > a.budget + 1e-9);
          ibtns.forEach(function (b, k) { b.classList.toggle('cma-sel', basket.indexOf(k) >= 0); });
        }
        function tap(k) { if (!task.isOpen()) return; var j = basket.indexOf(k); if (j >= 0) basket.splice(j, 1); else basket.push(k); sfx(ctx, 'tap'); render(); }
        function setTo(list) { basket.slice().forEach(function (k) { tap(k); }); list.forEach(function (k) { tap(k); }); }
        var task = checkTask(R, {
          say: a.say, body: box, btn: 'Pay ✓',
          check: function () {
            if (!basket.length) return g.kind === 'under' ? 'Your basket is empty. Buy at least ' + g.min + ' things.' : { soft: 'Tap the things you want to buy.' };
            if (g.kind === 'exact') {
              if (sameNum(total, g.value)) return true;
              return total > g.value ? 'Your basket costs ' + money(total, ctx) + '. That is ' + money(total - g.value, ctx) + ' more than ' + money(g.value, ctx) + '. Take something out.' : 'Your basket costs ' + money(total, ctx) + '. You need to spend ' + money(g.value, ctx) + ': ' + money(g.value - total, ctx) + ' more.';
            }
            if (total > a.budget + 1e-9) return 'Your basket costs ' + money(total, ctx) + ', but you only have ' + money(a.budget, ctx) + '. Take something out.';
            if (g.kind === 'under' && basket.length < g.min) return 'You have ' + plural(basket.length, 'thing') + '. Buy at least ' + g.min + '.';
            return true;
          },
          toRight: function () { setTo(g.kind === 'exact' ? exactSet(g.value) : g.kind === 'under' ? cheapest(g.min) : cheapest(1)); },
          toWrong: function () {
            if (g.kind === 'under') { setTo([]); return; }
            var all = items.map(function (_, k) { return k; });
            if (g.kind === 'exact') { setTo(sameNum(cost(all), g.value) ? [all[0]] : all); return; }
            if (cost(all) <= a.budget) return false;
            setTo(all);
          },
          reveal: function () { return g.kind === 'exact' ? exactSet(g.value).map(function (k) { return items[k].em + ' ' + money(items[k].price, ctx); }).join(' + ') + ' = ' + money(g.value, ctx) + '.' : (a.explain || ''); },
          after: function () { return g.kind === 'change' ? 'Your basket costs ' + money(total, ctx) + '.' : (a.explain || ''); },
          lock: function () { ibtns.forEach(function (b) { b.disabled = true; }); }
        });
        render();
        return task;
      }
      // change step
      var change = round(a.budget - total, 2);
      var box2 = h('div', { class: 'cma-change' });
      box2.appendChild(h('div', { class: 'cma-sum' }, [h('div', { text: '👛 You pay ' + money(a.budget, ctx) }), h('div', { text: '🧺 Basket ' + money(total, ctx) }), h('div', { class: 'cma-strong', text: '🪙 Change = ?' })]));
      var kp = keypad({ minus: false, decimal: decs(a.budget) > 0 || items.some(function (it) { return decs(it.price) > 0; }), onOk: function () { t2.submit(); } });
      box2.appendChild(kp.el);
      var t2 = checkTask(R, {
        say: 'How much change will you get?', body: box2, btn: false,
        check: function () {
          var v = kp.num(); if (v == null) return { soft: 'Type the change on the number pad.' };
          if (sameNum(v, change)) return true;
          kp.set('');
          if (sameNum(v, total)) return 'That is what the basket costs. The change is what you get back from ' + money(a.budget, ctx) + '.';
          return 'Not ' + money(v, ctx) + '. Count up from ' + money(total, ctx) + ' to ' + money(a.budget, ctx) + '.';
        },
        toRight: function () { kp.set(String(change)); },
        toWrong: function () { kp.set(String(round(change + 1, 2))); },
        reveal: function () { return money(a.budget, ctx) + ' − ' + money(total, ctx) + ' = ' + money(change, ctx) + '. ' + (a.explain || ''); },
        after: function () { return 'Your change is ' + money(change, ctx) + '. ' + (a.explain || ''); },
        lock: function () { kp.lock(); }
      });
      R.say('How much change will you get?');
      return t2;
    }, { noDots: steps === 1 }).then(function () { return R.finish(); });
  };

  // ---------------- jar: save each week or buy a treat; reach the goal in time (interest every 4 weeks for band 3)
  function jarSVG(fill, coins) {
    var lv = clamp(fill, 0, 1), top = 196 - lv * 150, s = '<rect x="40" y="30" width="120" height="18" rx="6" fill="#c9a26b" stroke="#8a6a3c" stroke-width="3"/>' +
      '<path d="M46 48 h108 q12 0 12 14 v124 q0 16 -16 16 h-100 q-16 0 -16 -16 v-124 q0 -14 12 -14z" fill="#eaf6ff" stroke="#7aa6c8" stroke-width="4"/>';
    if (lv > 0) s += '<path d="M38 ' + round(top, 1) + ' h124 v' + round(196 - top, 1) + ' q0 6 -12 6 h-100 q-12 0 -12 -6z" fill="#f5c542" stroke="#b98a12" stroke-width="2"/>';
    for (var k = 0; k < Math.min(coins, 14); k++) s += '<circle cx="' + (60 + (k * 37) % 84) + '" cy="' + round(Math.max(top + 10, 190 - k * 9), 1) + '" r="9" fill="#ffd95a" stroke="#b98a12" stroke-width="2"/>';
    s += '<path d="M56 60 v110" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".7"/>';
    return s;
  }
  ACT.jar = function (host, a, ctx) {
    var R = Runner(host, a, ctx), price = a.goal.price, pocket = a.pocket, rate = a.interest || 0;
    return R.run(1, function () {
      var week = 1, saved = 0, treats = 0, spent = 0, log = [];
      var box = h('div', { class: 'cma-jar' });
      var svg = svgEl('svg', { viewBox: '0 0 200 210', class: 'cma-svg cma-jarsvg', role: 'img', 'aria-label': 'savings jar' });
      var info = h('div', { class: 'cma-jarinfo' }), wk = h('div', { class: 'cma-week' }), sv = h('div', { class: 'cma-saved' }), note = h('div', { class: 'cma-note' });
      info.appendChild(h('div', { class: 'cma-goalcard' }, [h('span', { class: 'cma-goalem', text: a.goal.em }), h('b', { text: plain(a.goal.name, ctx) }), h('span', { text: money(price, ctx) })]));
      info.appendChild(wk); info.appendChild(sv); info.appendChild(note);
      box.appendChild(h('div', { class: 'cma-jarrow' }, [svg, info]));
      var choices = h('div', { class: 'cma-jarbtns' });
      var saveB = btn('🐷 Save ' + money(pocket, ctx), 'go cma-big', function () { choose(null); });
      choices.appendChild(saveB);
      var treatBs = a.treats.map(function (tr) { var b = btn(tr.em + ' ' + plain(tr.name, ctx) + ' ' + money(tr.price, ctx), 'cma-treat', function () { choose(tr); }); choices.appendChild(b); return { tr: tr, b: b }; });
      box.appendChild(choices);
      function render() {
        svg.innerHTML = jarSVG(saved / price, Math.round(saved / Math.max(1, pocket)));
        wk.textContent = week <= a.weeks ? 'Week ' + week + ' of ' + a.weeks : 'All ' + a.weeks + ' weeks are over';
        sv.textContent = 'Saved: ' + money(saved, ctx) + ' of ' + money(price, ctx);
        treatBs.forEach(function (x) { x.b.disabled = x.tr.price > pocket + saved; });
      }
      function choose(tr) {
        if (!task.isOpen() || week > a.weeks || saved >= price) return;
        sfx(ctx, 'tap');
        if (tr) { var fromJar = Math.max(0, tr.price - pocket); saved = round(saved + pocket - tr.price, 2); treats++; spent = round(spent + tr.price, 2); log.push(tr.em); note.textContent = tr.em + ' Yum! ' + (tr.price < pocket ? money(pocket - tr.price, ctx) + ' still went in the jar.' : fromJar ? money(fromJar, ctx) + ' came out of the jar.' : ''); }
        else { saved = round(saved + pocket, 2); note.textContent = '🐷 ' + money(pocket, ctx) + ' saved.'; tone(ctx, 1200, 0.08, 0.08, 'sine'); }
        if (rate && week % 4 === 0 && saved > 0) { var add = round(saved * rate / 100, 2); saved = round(saved + add, 2); note.textContent += ' 🏦 The bank added ' + money(add, ctx) + ' interest!'; }
        week++;
        render();
        if (saved >= price - 1e-9 || week > a.weeks) task.submit();
      }
      function reset() { week = 1; saved = 0; treats = 0; spent = 0; log = []; render(); }
      var task = checkTask(R, {
        say: a.say || 'Save or treat? Reach your goal in time.', body: box, btn: false,
        check: function () {
          if (saved >= price - 1e-9) return true;
          if (week <= a.weeks) return { soft: '' };
          var msg = 'Oh no, the weeks ran out! You saved ' + money(saved, ctx) + ', and the ' + plain(a.goal.name, ctx) + ' costs ' + money(price, ctx) + '. You spent ' + money(spent, ctx) + ' on treats. Let\'s try again: save a bit more.';
          reset();
          return msg;
        },
        toRight: function (reveal) {
          if (reveal) { saved = price; render(); return; }
          var g = 0; while (task.isOpen() && saved < price - 1e-9 && g++ < 400) saveB.click();
        },
        toWrong: function () {
          var cheap = treatBs.filter(function (x) { return !x.b.disabled; }).sort(function (x, y) { return y.tr.price - x.tr.price; })[0];
          if (!cheap) return false;
          var g = 0; while (task.isOpen() && week <= a.weeks && g++ < 400) { var c = treatBs.filter(function (x) { return !x.b.disabled; })[0]; if (c) c.b.click(); else saveB.click(); }
          return true;
        },
        reveal: function () { var w = Math.ceil(price / pocket); return 'If you save every week, you reach ' + money(price, ctx) + ' by week ' + w + ' of ' + a.weeks + '. Saving most weeks still leaves room for a treat now and then.'; },
        after: function () { return 'You bought the ' + plain(a.goal.name, ctx) + ' ' + a.goal.em + ' in week ' + (week - 1) + (treats ? ', and still had ' + plural(treats, 'treat') + '!' : '!'); },
        lock: function () { saveB.disabled = true; treatBs.forEach(function (x) { x.b.disabled = true; }); }
      });
      render();
      return task;
    }, { noDots: true }).then(function () { return R.finish(); });
  };

  // ---------------- budget: share a total between jars with rules (at least / up to)
  ACT.budget = function (host, a, ctx) {
    var R = Runner(host, a, ctx), amt = a.cats.map(function () { return 0; });
    if (a.say) R.say(a.say);
    return R.run(1, function () {
      var box = h('div', { class: 'cma-budget' }), leftEl = h('div', { class: 'cma-left' });
      box.appendChild(leftEl);
      var rows = a.cats.map(function (c, j) {
        var v = h('b', { class: 'cma-amt' }), bar = h('i');
        var rule = c.max != null ? (c.min ? 'at least ' + money(c.min, ctx) + ', up to ' + money(c.max, ctx) : 'up to ' + money(c.max, ctx)) : c.min ? 'at least ' + money(c.min, ctx) : 'any amount';
        var row = h('div', { class: 'cma-brow' }, [
          h('span', { class: 'cma-bem', text: c.em || '•' }),
          h('div', { class: 'cma-bname' }, [richEl('b', '', c.name, ctx), h('small', { text: rule }), h('div', { class: 'cma-bbar' }, [bar])]),
          btn('−', 'cma-round small', function () { change(j, -1); }, { 'aria-label': 'less' }), v,
          btn('+', 'cma-round small', function () { change(j, 1); }, { 'aria-label': 'more' }),
          a.total >= 20 ? btn('+5', 'cma-round small alt', function () { change(j, 5); }, { 'aria-label': 'five more' }) : null]);
        box.appendChild(row);
        return { v: v, bar: bar, row: row };
      });
      function left() { return round(a.total - sum(amt), 2); }
      function render() {
        rows.forEach(function (r, j) { r.v.textContent = money(amt[j], ctx); r.bar.style.width = Math.round(amt[j] / a.total * 100) + '%'; });
        leftEl.textContent = 'Left to share: ' + money(left(), ctx);
        leftEl.classList.toggle('zero', left() === 0);
      }
      function change(j, d) {
        if (!task.isOpen()) return;
        if (d > 0) d = Math.min(d, left());
        if (d > 0 && a.cats[j].max != null) d = Math.min(d, a.cats[j].max - amt[j]);
        if (d === 0 && left() === 0) { task.fb.show('Nothing left to share. Take some from another jar first.', 'info', ctx); return; }
        amt[j] = round(clamp(amt[j] + d, 0, a.total), 2); sfx(ctx, 'tap'); render();
      }
      function setTo(list) { list.forEach(function (v, j) { while (amt[j] > v) change(j, -1); }); list.forEach(function (v, j) { var g = 0; while (amt[j] < v && g++ < 999) change(j, 1); }); }
      var task = checkTask(R, {
        say: a.say, body: box, btn: 'Done ✓',
        check: function () {
          for (var j = 0; j < a.cats.length; j++) {
            var c = a.cats[j];
            if (c.min && amt[j] < c.min) return plain(c.name, ctx) + ' needs at least ' + money(c.min, ctx) + '. It has ' + money(amt[j], ctx) + '.';
            if (c.max != null && amt[j] > c.max) return plain(c.name, ctx) + ' can only have up to ' + money(c.max, ctx) + '.';
          }
          if (left() > 0) return 'You still have ' + money(left(), ctx) + ' to share.';
          return true;
        },
        toRight: function () {
          var plan = a.cats.map(function (c) { return c.min || 0; }), rest = round(a.total - sum(plan), 2);
          a.cats.forEach(function (c, j) { var room = c.max == null ? rest : Math.max(0, c.max - plan[j]); var put = Math.min(room, rest); plan[j] = round(plan[j] + put, 2); rest = round(rest - put, 2); });
          setTo(plan);
        },
        toWrong: function () { setTo(a.cats.map(function () { return 0; })); },
        reveal: function () { return a.explain || ''; },
        after: function () { return a.explain || ''; }
      });
      render();
      return task;
    }, { noDots: true }).then(function () { return R.finish(); });
  };

  // ---------------- balance: animated scales; add weights to the right pan until it is level
  function balUnit(a, t) { var s = (a.say || '') + ' ' + (t.say || ''); return /gram/i.test(s) ? ' g' : /newton/i.test(s) ? ' N' : /kilogram|\bkg\b/i.test(s) ? ' kg' : ''; }
  function scalesSVG(left, right, added, ang, unit) {
    var L = sum(left), Rt = sum(right) + sum(added), cx = 200, cy = 70, arm = 140;
    var rad = ang * Math.PI / 180, lx = cx - arm * Math.cos(rad), ly = cy - arm * Math.sin(rad), rx = cx + arm * Math.cos(rad), ry = cy + arm * Math.sin(rad);
    function pan(x, y, list, newOnes) {
      var s = '<line x1="' + round(x, 1) + '" y1="' + round(y, 1) + '" x2="' + round(x - 44, 1) + '" y2="' + round(y + 70, 1) + '" stroke="#8c96a3" stroke-width="2"/><line x1="' + round(x, 1) + '" y1="' + round(y, 1) + '" x2="' + round(x + 44, 1) + '" y2="' + round(y + 70, 1) + '" stroke="#8c96a3" stroke-width="2"/>';
      s += '<path d="M' + round(x - 56, 1) + ' ' + round(y + 70, 1) + ' h112 q-8 22 -56 22 q-48 0 -56 -22z" fill="#c9d4e2" stroke="#7d8aa0" stroke-width="3"/>';
      var all = list.map(function (w) { return [w, 0]; }).concat(newOnes.map(function (w) { return [w, 1]; }));
      var bx = x - 50, by = y + 68;
      all.forEach(function (p, k) {
        var w = p[0], wd = clamp(20 + String(w).length * 9, 26, 50), ht = clamp(18 + Math.log(w + 1) * 4, 20, 40);
        if (bx + wd > x + 54) { bx = x - 50; by -= 40; }
        s += '<g><rect x="' + round(bx, 1) + '" y="' + round(by - ht, 1) + '" width="' + wd + '" height="' + round(ht, 1) + '" rx="5" fill="' + (p[1] ? '#ffb020' : '#6b7194') + '" stroke="#1f2544" stroke-width="1.5"/><text x="' + round(bx + wd / 2, 1) + '" y="' + round(by - ht / 2 + 6, 1) + '" text-anchor="middle" font-size="15" font-weight="800" fill="#fff">' + w + '</text></g>';
        bx += wd + 3;
      });
      return s;
    }
    var s = '<path d="M150 236 h100 l-14 -14 h-72z" fill="#8a6a3c"/><rect x="194" y="70" width="12" height="154" fill="#a77d47"/>';
    s += '<line x1="' + round(lx, 1) + '" y1="' + round(ly, 1) + '" x2="' + round(rx, 1) + '" y2="' + round(ry, 1) + '" stroke="#5b4630" stroke-width="10" stroke-linecap="round"/>';
    s += '<path d="M' + cx + ' 52 l-11 18 h22z" fill="#5b4630"/><circle cx="' + cx + '" cy="' + cy + '" r="7" fill="#ffd95a" stroke="#5b4630" stroke-width="2"/>';
    s += '<path d="M200 40 v10" stroke="' + (Math.abs(ang) < 0.5 ? '#22a35a' : '#e5484d') + '" stroke-width="4"/>';
    s += pan(lx, ly, left, []) + pan(rx, ry, right, added);
    s += '<text x="70" y="30" text-anchor="middle" font-size="20" font-weight="800" fill="#1f2544">' + L + unit + '</text><text x="330" y="30" text-anchor="middle" font-size="20" font-weight="800" fill="#1f2544">' + (Math.abs(ang) < 0.5 || Rt === L ? Rt + unit : '?') + '</text>';
    return s;
  }
  function tiltFor(L, Rt) { return L === Rt ? 0 : clamp((Rt - L) / Math.max(L, Rt, 1) * 30, -14, 14) + (Rt > L ? 2 : -2); }
  ACT.balance = function (host, a, ctx) {
    var R = Runner(host, a, ctx), weights = (a.weights || [1, 2, 5, 10]).slice().sort(function (x, y) { return x - y; });
    return R.run(a.tasks.length, function (i) {
      var t = a.tasks[i], left = t.left || [], right = t.right || [], need = sum(left) - sum(right), unit = balUnit(a, t);
      var once = !!CM.subsetSums(weights)[need];
      var added = [], ang = tiltFor(sum(left), sum(right)), shown = ang;
      var box = h('div', { class: 'cma-balance' });
      var svg = svgEl('svg', { viewBox: '0 0 400 250', class: 'cma-svg cma-balsvg', role: 'img', 'aria-label': 'balance scales' });
      var tray = h('div', { class: 'cma-weights' }), onpan = h('div', { class: 'cma-onpan' });
      box.appendChild(svg);
      box.appendChild(h('div', { class: 'cma-small', text: once ? 'Each weight can be used once. Tap a weight on the right pan to take it off.' : 'You can use a weight more than once. Tap one on the pan to take it off.' }));
      box.appendChild(onpan); box.appendChild(tray);
      var wbs = weights.map(function (w) { var b = btn(w + unit, 'cma-weight', function () { put(w); }, { 'aria-label': 'add ' + w + unit }); tray.appendChild(b); return { w: w, b: b }; });
      function render(animate) {
        var target = tiltFor(sum(left), sum(right) + sum(added));
        clear(onpan);
        added.forEach(function (w, k) { onpan.appendChild(btn(w + unit + ' ✕', 'cma-weight on', function () { take(k); }, { 'aria-label': 'take off ' + w + unit })); });
        wbs.forEach(function (x) { x.b.disabled = once && added.indexOf(x.w) >= 0; });
        var from = shown;
        if (!animate) { shown = target; svg.innerHTML = scalesSVG(left, right, added, target, unit); return; }
        tween(ctx, 450, function (p) { shown = from + (target - from) * ease(p); svg.innerHTML = scalesSVG(left, right, added, shown, unit); });
      }
      function put(w) { if (!task.isOpen() || (once && added.indexOf(w) >= 0)) return; added.push(w); sfx(ctx, 'tap'); tone(ctx, 300 + w % 500, 0.1, 0.1, 'triangle'); render(true); }
      function take(k) { if (!task.isOpen()) return; added.splice(k, 1); sfx(ctx, 'tap'); render(true); }
      function solution() {
        if (!once) return greedy(need, weights) || [];
        var best = null;
        (function rec(j, acc, s) { if (s === need) { if (!best || acc.length < best.length) best = acc.slice(); return; } if (j < 0 || s > need) return; acc.push(weights[j]); rec(j - 1, acc, s + weights[j]); acc.pop(); rec(j - 1, acc, s); })(weights.length - 1, [], 0);
        return best || [];
      }
      function setTo(list) { while (added.length) take(added.length - 1); list.forEach(function (w) { var x = wbs.filter(function (x) { return x.w === w; })[0]; if (x && !x.b.disabled) x.b.click(); else put(w); }); }
      var task = checkTask(R, {
        say: t.say, body: box, btn: 'Check ⚖️',
        check: function () {
          var L = sum(left), Rt = sum(right) + sum(added);
          if (L === Rt) return true;
          if (L > Rt) return 'The left side is still heavier, by ' + (L - Rt) + unit + '. Add more to the right.';
          return 'Too heavy! The right side is heavier by ' + (Rt - L) + unit + '. Take some off.';
        },
        toRight: function () { setTo(solution()); },
        toWrong: function () { setTo([]); },
        reveal: function () { return 'Add ' + solution().join(unit + ' + ') + unit + ' = ' + need + unit + '.'; },
        after: function () { return 'Both sides are ' + sum(left) + unit + '. Balanced!'; },
        lock: function () { wbs.forEach(function (x) { x.b.disabled = true; }); onpan.querySelectorAll('button').forEach(function (b) { b.disabled = true; }); }
      });
      render(false);
      taskSay(R, a, t, i);
      return task;
    }).then(function () { return R.finish(); });
  };

  // ---------------- array: equal rows (exact rows × columns, or any equal rows for a product)
  ACT.array = function (host, a, ctx) {
    var R = Runner(host, a, ctx);
    return R.run(a.tasks.length, function (i) {
      var t = a.tasks[i], rows = 1, cols = 1, em = t.em || null;
      var box = h('div', { class: 'cma-array' });
      var svg = svgEl('svg', { class: 'cma-svg cma-arrsvg', role: 'img', 'aria-label': 'array' });
      var read = h('div', { class: 'cma-arrread' });
      function stepper(label, get, set) {
        var v = h('b', { class: 'cma-amt' });
        var el = h('div', { class: 'cma-stepper' }, [h('span', { text: label }), btn('−', 'cma-round small', function () { set(get() - 1); }, { 'aria-label': label + ' fewer' }), v, btn('+', 'cma-round small', function () { set(get() + 1); }, { 'aria-label': label + ' more' })]);
        el.v = v; return el;
      }
      var sr = stepper('Rows', function () { return rows; }, function (v) { setRC(v, cols); });
      var sc = stepper('In each row', function () { return cols; }, function (v) { setRC(rows, v); });
      box.appendChild(svg); box.appendChild(read); box.appendChild(h('div', { class: 'cma-steppers' }, [sr, sc]));
      function setRC(r, c) { if (!task.isOpen()) return; rows = clamp(r, 1, 12); cols = clamp(c, 1, 12); sfx(ctx, 'tap'); render(); }
      function render() {
        var gr = clamp(Math.max(rows + 1, 4), 4, 12), gc = clamp(Math.max(cols + 1, 6), 6, 12), cs = 40;
        svg.setAttribute('viewBox', '0 0 ' + (gc * cs + 10) + ' ' + (gr * cs + 10));
        var s = '';
        for (var r = 0; r < gr; r++) for (var c = 0; c < gc; c++) {
          var on = r < rows && c < cols, x = 5 + c * cs + cs / 2, y = 5 + r * cs + cs / 2;
          if (on && em) s += '<text x="' + x + '" y="' + (y + 11) + '" text-anchor="middle" font-size="30" data-r="' + r + '" data-c="' + c + '">' + esc(em) + '</text>';
          else s += '<circle cx="' + x + '" cy="' + y + '" r="' + (on ? 15 : 7) + '" fill="' + (on ? 'var(--accent,#4f8cff)' : '#d7dbee') + '" data-r="' + r + '" data-c="' + c + '"/>';
        }
        if (rows > 0) s += '<rect x="2" y="2" width="' + (cols * cs + 6) + '" height="' + (rows * cs + 6) + '" rx="10" fill="none" stroke="var(--accent,#4f8cff)" stroke-width="3" stroke-dasharray="6 5"/>';
        svg.innerHTML = s;
        sr.v.textContent = rows; sc.v.textContent = cols;
        read.textContent = rows + ' row' + (rows === 1 ? '' : 's') + ' of ' + cols + ' = ' + rows * cols;
      }
      svg.addEventListener('click', function (ev) { var e = ev.target; if (!e || !e.getAttribute || e.getAttribute('data-r') == null) return; setRC(+e.getAttribute('data-r') + 1, +e.getAttribute('data-c') + 1); });
      function pair() { if (t.product == null) return [t.rows, t.cols]; var best = null; for (var r = 2; r <= 12; r++) if (t.product % r === 0 && t.product / r >= 2 && t.product / r <= 12) { if (!best || Math.abs(r - t.product / r) < Math.abs(best[0] - best[1])) best = [r, t.product / r]; } return best; }
      var task = checkTask(R, {
        say: t.say, body: box,
        check: function () {
          if (t.product != null) {
            if (rows * cols === t.product && rows >= 2 && cols >= 2) return true;
            if (rows * cols === t.product) return 'That is one long line! Make more than one row, with the same number in each.';
            return 'You made ' + rows + ' rows of ' + cols + ', which is ' + rows * cols + '. We need ' + t.product + ' altogether.';
          }
          if (rows === t.rows && cols === t.cols) return true;
          if (rows === t.cols && cols === t.rows) return 'You made ' + rows + ' rows of ' + cols + '. We need ' + t.rows + ' rows of ' + t.cols + '. Rows go across ↔.';
          if (rows !== t.rows) return 'Count the rows going across: you have ' + rows + ', we need ' + t.rows + '.';
          return 'The rows are right! Now each row needs ' + t.cols + ', and yours have ' + cols + '.';
        },
        toRight: function () { var p = pair(); setRC(p[0], p[1]); },
        toWrong: function () { var p = pair(); if (p[0] !== p[1] && t.product == null) setRC(p[1], p[0]); else setRC(p[0] < 12 ? p[0] + 1 : p[0] - 1, p[1]); },
        reveal: function () { var p = pair(); return p[0] + ' rows of ' + p[1] + ' make ' + p[0] * p[1] + '.'; },
        after: function () { return rows + ' rows of ' + cols + ': ' + rows + ' × ' + cols + ' = ' + rows * cols + '.'; }
      });
      render();
      taskSay(R, a, t, i);
      return task;
    }).then(function () { return R.finish(); });
  };

  // ---------------- graph: build the bar chart from the pictogram, then answer its questions
  function chartSVG(a, vals, ctx) {
    var step = a.step || 1, top = Math.max(5 * step, Math.ceil((Math.max.apply(null, a.data.map(function (d) { return d.value; })) + step) / step) * step);
    var n = a.data.length, W = 120 + n * 110, H = 330, bw = 70, y0 = 270, sc = 240 / top;
    var s = '';
    var lstep = top / step > 12 ? step * Math.ceil(top / step / 10) : step;
    for (var v = 0; v <= top; v += lstep) { var y = y0 - v * sc; s += '<line x1="60" y1="' + round(y, 1) + '" x2="' + (W - 10) + '" y2="' + round(y, 1) + '" stroke="#e6e8f5" stroke-width="2"/><text x="50" y="' + round(y + 7, 1) + '" text-anchor="end" font-size="20" fill="#6b7194">' + v + '</text>'; }
    s += '<line x1="60" y1="' + y0 + '" x2="' + (W - 10) + '" y2="' + y0 + '" stroke="#1f2544" stroke-width="3"/><line x1="60" y1="20" x2="60" y2="' + y0 + '" stroke="#1f2544" stroke-width="3"/>';
    a.data.forEach(function (d, k) {
      var x = 90 + k * 110, hgt = (vals[k] || 0) * sc;
      s += '<rect class="cma-bar" data-k="' + k + '" x="' + x + '" y="' + round(y0 - hgt, 1) + '" width="' + bw + '" height="' + round(Math.max(hgt, 0.01), 1) + '" rx="6" fill="' + PAIR_COL[k % PAIR_COL.length] + '"/>';
      s += '<rect data-k="' + k + '" class="cma-barhit" x="' + (x - 15) + '" y="20" width="' + (bw + 30) + '" height="' + (y0 - 20) + '" fill="transparent"/>';
      s += '<text x="' + (x + bw / 2) + '" y="' + round(y0 - hgt - 8, 1) + '" text-anchor="middle" font-size="22" font-weight="800" fill="#1f2544">' + (vals[k] || 0) + '</text>';
      s += '<text x="' + (x + bw / 2) + '" y="' + (y0 + 34) + '" text-anchor="middle" font-size="30">' + esc(d.em) + '</text><text x="' + (x + bw / 2) + '" y="' + (y0 + 56) + '" text-anchor="middle" font-size="16" fill="#1f2544">' + esc(plain(d.label, ctx)) + '</text>';
    });
    return { svg: s, W: W, H: H, top: top, sc: sc, y0: y0 };
  }
  function pictogram(a, ctx) {
    var step = a.step || 1, box = h('div', { class: 'cma-picto' });
    box.appendChild(richEl('div', 'cma-pictitle', a.title || '', ctx));
    a.data.forEach(function (d) {
      var icons = h('span', { class: 'cma-icons' }); for (var k = 0; k < d.value / step; k++) icons.appendChild(h('i', { text: d.em }));
      if (!d.value) icons.appendChild(h('i', { class: 'none', text: '—' }));
      box.appendChild(h('div', { class: 'cma-picrow' }, [richEl('span', 'cma-piclab', d.label, ctx), icons]));
    });
    if (step > 1) box.appendChild(h('div', { class: 'cma-pickey', text: 'Key: each picture stands for ' + step }));
    return box;
  }
  ACT.graph = function (host, a, ctx) {
    var R = Runner(host, a, ctx), step = a.step || 1, vals = a.data.map(function () { return 0; }), qs = a.questions || [];
    function staticChart() { var c = chartSVG(a, vals, ctx); var s = svgEl('svg', { viewBox: '0 0 ' + c.W + ' ' + c.H, class: 'cma-svg cma-chart', role: 'img', 'aria-label': 'bar chart' }); s.innerHTML = c.svg; return s; }
    if (a.say) R.say(a.say);
    return R.run(1 + qs.length, function (si) {
      if (si === 0) {
        var box = h('div', { class: 'cma-graph' }), svg = svgEl('svg', { class: 'cma-svg cma-chart', role: 'img', 'aria-label': 'bar chart to build' }), ctr = h('div', { class: 'cma-barbtns' });
        box.appendChild(pictogram(a, ctx));
        box.appendChild(h('div', { class: 'cma-charttitle' }, [rich(a.title || '', ctx)]));
        box.appendChild(svg); box.appendChild(ctr);
        var c0;
        a.data.forEach(function (d, k) { ctr.appendChild(h('div', { class: 'cma-barctl' }, [btn('▲', 'cma-round small', function () { setBar(k, vals[k] + step); }, { 'aria-label': plain(d.label, ctx) + ' up' }), btn('▼', 'cma-round small', function () { setBar(k, vals[k] - step); }, { 'aria-label': plain(d.label, ctx) + ' down' })])); });
        function render() { c0 = chartSVG(a, vals, ctx); svg.setAttribute('viewBox', '0 0 ' + c0.W + ' ' + c0.H); svg.innerHTML = c0.svg; ctr.style.maxWidth = ''; }
        function setBar(k, v) { if (!task.isOpen()) return; vals[k] = clamp(v, 0, c0.top); sfx(ctx, 'tap'); render(); }
        svg.addEventListener('click', function (ev) {
          var e = ev.target, k = e && e.getAttribute ? e.getAttribute('data-k') : null; if (k == null) return;
          var r = svg.getBoundingClientRect(); if (!r.height) return;
          var y = (ev.clientY - r.top) / r.height * c0.H, v = Math.round((c0.y0 - y) / c0.sc / step) * step;
          setBar(+k, v);
        });
        var task = checkTask(R, {
          say: a.say || 'Make each bar as tall as its row of pictures.', body: box,
          check: function () {
            var k = a.data.findIndex(function (d, j) { return vals[j] !== d.value; });
            if (k < 0) return true;
            var d = a.data[k];
            return 'Look at the ' + plain(d.label, ctx) + ' bar: it shows ' + vals[k] + ', but the picture has ' + (step > 1 ? (d.value / step) + ' ' + d.em + ', and each one stands for ' + step + '.' : d.value + ' ' + d.em + '.');
          },
          toRight: function () { a.data.forEach(function (d, k) { var g = 0; while (vals[k] !== d.value && g++ < 100) setBar(k, vals[k] + (vals[k] < d.value ? step : -step)); }); },
          toWrong: function () { a.data.forEach(function (d, k) { var g = 0; while (vals[k] !== d.value && g++ < 100) setBar(k, vals[k] + (vals[k] < d.value ? step : -step)); }); setBar(0, a.data[0].value > 0 ? a.data[0].value - step : step); },
          reveal: function () { return 'Each bar is as tall as its row of pictures.'; },
          after: function () { return 'Your bar chart is ready!' + (qs.length ? ' Now let\'s read it.' : ''); },
          lock: function () { ctr.querySelectorAll('button').forEach(function (b) { b.disabled = true; }); }
        });
        render();
        return task;
      }
      // a question about the chart
      var q = qs[si - 1], el = h('div', { class: 'cma-task' }), inner = null, d = deferred();
      el.appendChild(staticChart());
      var qhost = h('div'); el.appendChild(qhost);
      var sub = Object.assign({}, ctx, { onHandle: function (hd) { inner = hd; } });
      question(qhost, q, sub).then(function (r) { R.mistakes += Math.max(0, r.tries - 1); d.resolve(); });
      return { el: el, done: d.promise, solve: function () { return inner && inner.solve(); }, miss: function () { return inner ? inner.miss() : false; } };
    }).then(function () { return R.finish(); });
  };

  // ---------------- measure: read a ruler (cm with mm ticks, halves for band 3)
  ACT.measure = function (host, a, ctx) {
    var R = Runner(host, a, ctx), unit = a.unit || 'cm';
    var half = a.tasks.some(function (t) { return t.len % 1 !== 0; }), st = half ? 0.5 : 1;
    var top = Math.max(10, Math.ceil(Math.max.apply(null, a.tasks.map(function (t) { return t.len; }))) + 2);
    var W = 1000, M = 40, PX = (W - 2 * M) / top, Y = 150;
    return R.run(a.tasks.length, function (i) {
      var t = a.tasks[i], sel = null, col = PAIR_COL[i % PAIR_COL.length];
      var box = h('div', { class: 'cma-measure' }), read = h('div', { class: 'cma-nlread' });
      var svg = svgEl('svg', { viewBox: '0 0 ' + W + ' 250', class: 'cma-svg cma-ruler', role: 'img', 'aria-label': 'ruler in ' + unit });
      box.appendChild(read); box.appendChild(svg);
      box.appendChild(h('div', { class: 'cma-row cma-center' }, [btn('◀', 'cma-round', function () { move(-st); }, { 'aria-label': 'left' }), btn('▶', 'cma-round', function () { move(st); }, { 'aria-label': 'right' })]));
      function draw() {
        var s = '<rect x="' + M + '" y="' + (Y - 46) + '" width="' + round(t.len * PX, 1) + '" height="40" rx="18" fill="' + col + '" opacity=".9"/>' +
          '<text x="' + (M + 8) + '" y="' + (Y - 16) + '" font-size="30">' + esc(t.em) + '</text><text x="' + (M + 48) + '" y="' + (Y - 18) + '" font-size="20" font-weight="800" fill="#fff">' + esc(plain(t.name, ctx)) + '</text>';
        s += '<line x1="' + M + '" y1="' + (Y - 60) + '" x2="' + M + '" y2="' + Y + '" stroke="#1f2544" stroke-width="2" stroke-dasharray="4 4"/>';
        s += '<rect x="' + (M - 20) + '" y="' + Y + '" width="' + (W - 2 * M + 40) + '" height="80" rx="8" fill="#ffe8a3" stroke="#c9a227" stroke-width="3"/>';
        var sub = unit === 'cm' ? 10 : unit === 'm' ? 10 : 2;
        for (var k = 0; k <= top * sub; k++) {
          var x = M + k / sub * PX, big = k % sub === 0, mid = sub === 10 && k % 5 === 0;
          s += '<line x1="' + round(x, 1) + '" y1="' + Y + '" x2="' + round(x, 1) + '" y2="' + (Y + (big ? 30 : mid ? 20 : 11)) + '" stroke="#1f2544" stroke-width="' + (big ? 2.5 : 1) + '"/>';
          if (big) s += '<text x="' + round(x, 1) + '" y="' + (Y + 56) + '" text-anchor="middle" font-size="' + (top > 20 ? 17 : 21) + '" font-weight="700" fill="#1f2544">' + k / sub + '</text>';
        }
        s += '<text x="' + (W - M) + '" y="' + (Y + 76) + '" text-anchor="end" font-size="16" fill="#6b7194">' + esc(unit) + '</text>';
        if (sel != null) { var sx = M + sel * PX; s += '<line x1="' + round(sx, 1) + '" y1="' + (Y - 70) + '" x2="' + round(sx, 1) + '" y2="' + (Y + 34) + '" stroke="#e5484d" stroke-width="4"/><path d="M' + round(sx - 14, 1) + ' ' + (Y - 84) + ' h28 l-14 18z" fill="#e5484d"/>'; }
        svg.innerHTML = s;
        read.textContent = sel == null ? 'Tap the ruler where it ends' : fmtNum(sel) + ' ' + unit;
      }
      function move(d) { if (!task.isOpen()) return; sel = clamp(round((sel == null ? 0 : sel) + d, 2), 0, top); sfx(ctx, 'tap'); draw(); }
      svg.addEventListener('click', function (ev) {
        if (!task.isOpen()) return;
        var r = svg.getBoundingClientRect(); if (!r.width) return;
        var x = (ev.clientX - r.left) / r.width * W;
        sel = clamp(Math.round((x - M) / PX / st) * st, 0, top); sfx(ctx, 'tap'); draw();
      });
      var task = checkTask(R, {
        say: t.say || 'How long is the ' + plain(t.name, ctx) + '? Tap the ruler where it ends.', body: box, btn: 'That\'s it ✓',
        check: function () {
          if (sel == null) return { soft: 'Tap the ruler where the ' + plain(t.name, ctx) + ' ends.' };
          if (sameNum(sel, t.len)) return true;
          var dd = Math.abs(sel - t.len);
          if (sameNum(dd, 0.5)) return 'So close! Look again: the end is half-way between two numbers.';
          return 'Your mark is at ' + fmtNum(sel) + ' ' + unit + '. Follow the end of the ' + plain(t.name, ctx) + ' straight down to the ruler' + (sel > t.len ? ': it stops before your mark.' : ': it goes past your mark.');
        },
        toRight: function () { sel = t.len; draw(); },
        toWrong: function () { sel = t.len + 1; draw(); },
        reveal: function () { return 'It is ' + fmtNum(t.len) + ' ' + unit + ' long.'; },
        after: function () { return 'The ' + plain(t.name, ctx) + ' is ' + fmtNum(t.len) + ' ' + unit + ' long.'; }
      });
      draw();
      if (i === 0 && a.say) R.seq([a.say, t.say]); else R.say(t.say || 'How long is the ' + plain(t.name, ctx) + '?');
      return task;
    }).then(function () { return R.finish(); });
  };

  // ---------------- jug: pour up and down to the right mark (any unit)
  function unitTxt(v, unit) { if (unit === 'cups') return fmtNum(v) + (v === 1 ? ' cup' : ' cups'); if (unit === 'spoons') return fmtNum(v) + (v === 1 ? ' spoon' : ' spoons'); return fmtNum(v) + ' ' + unit; }
  function jugSVG(level, max, step, unit) {
    var n = Math.round(max / step), H = 260, top = 30, bot = top + H, fy = bot - level / max * H, every = n > 10 ? 2 : 1;
    var s = '<path d="M60 ' + (top - 10) + ' h150 l10 -12 h24 l-14 24 v' + (H + 10) + ' q0 14 -14 14 h-142 q-14 0 -14 -14 z" fill="#f3f8ff" stroke="#7aa6c8" stroke-width="5"/>';
    s += '<path d="M220 ' + (top + 30) + ' q50 10 50 60 q0 50 -50 60" fill="none" stroke="#7aa6c8" stroke-width="10" stroke-linecap="round"/>';
    if (level > 0) s += '<path class="cma-water" d="M63 ' + round(fy, 1) + ' q36 -6 72 0 t72 0 v' + round(bot - fy + 9, 1) + ' q0 10 -10 10 h-124 q-10 0 -10 -10 z" fill="#5bb3ff" opacity=".8"/>';
    for (var k = 1; k <= n; k++) {
      var y = bot - k / n * H, lab = k % every === 0 || k === n;
      s += '<line x1="60" y1="' + round(y, 1) + '" x2="' + (lab ? 100 : 82) + '" y2="' + round(y, 1) + '" stroke="#1f2544" stroke-width="' + (lab ? 3 : 2) + '"/>';
      if (lab) s += '<text x="106" y="' + round(y + 7, 1) + '" font-size="19" font-weight="800" fill="#1f2544">' + fmtNum(k * step) + '</text>';
    }
    s += '<text x="140" y="' + (bot - 8) + '" font-size="16" fill="#6b7194" text-anchor="middle">' + esc(unit) + '</text>';
    return s;
  }
  ACT.jug = function (host, a, ctx) {
    var R = Runner(host, a, ctx), unit = a.unit || 'ml', level = 0;
    return R.run(a.tasks.length, function (i) {
      var t = a.tasks[i], shown = level;
      var box = h('div', { class: 'cma-jug' });
      var svg = svgEl('svg', { viewBox: '0 0 300 310', class: 'cma-svg cma-jugsvg', role: 'img', 'aria-label': 'measuring jug' });
      box.appendChild(svg);
      box.appendChild(h('div', { class: 'cma-row cma-center' }, [
        btn('⬇ Pour out', 'cma-pour out', function () { pour(-a.step); }),
        btn('⬆ Pour in', 'cma-pour in', function () { pour(a.step); })]));
      function render(anim) {
        var from = shown, to = level;
        if (!anim) { shown = to; svg.innerHTML = jugSVG(to, a.max, a.step, unit); return; }
        tween(ctx, 300, function (p) { shown = from + (to - from) * ease(p); svg.innerHTML = jugSVG(shown, a.max, a.step, unit); });
      }
      function pour(d) {
        if (!task.isOpen()) return;
        var nv = round(clamp(level + d, 0, a.max), 4);
        if (nv === level) { task.fb.show(d > 0 ? 'The jug is full!' : 'The jug is empty.', 'info', ctx); return; }
        level = nv; sfx(ctx, 'tap'); tone(ctx, 300 + level / a.max * 500, 0.12, 0.08, 'sine'); render(true);
      }
      function setTo(v) { var g = 0; while (level !== v && g++ < 100) pour(level < v ? a.step : -a.step); }
      var task = checkTask(R, {
        say: t.say, body: box, btn: 'Stop ✓',
        check: function () {
          if (sameNum(level, t.target)) return true;
          return 'Your jug shows ' + unitTxt(level, unit) + '. We need ' + unitTxt(t.target, unit) + ': ' + (level < t.target ? 'pour in a little more.' : 'pour a little out.');
        },
        toRight: function () { setTo(t.target); },
        toWrong: function () { setTo(t.target < a.max ? round(t.target + a.step, 4) : round(t.target - a.step, 4)); },
        reveal: function () { return 'The water reaches the ' + unitTxt(t.target, unit) + ' mark.'; },
        after: function () { return 'That is ' + unitTxt(t.target, unit) + '.'; }
      });
      render(false);
      taskSay(R, a, t, i);
      return task;
    }).then(function () { return R.finish(); });
  };

  // ---------------- mirror: colour the reflection across the line down the middle
  ACT.mirror = function (host, a, ctx) {
    var R = Runner(host, a, ctx), n = a.size;
    return R.run(a.tasks.length, function (i) {
      var t = a.tasks[i], on = {}, want = {};
      t.cells.forEach(function (c) { want[c[0] + ',' + (n - 1 - c[1])] = 1; });
      var given = {}; t.cells.forEach(function (c) { given[c[0] + ',' + c[1]] = 1; });
      var box = h('div', { class: 'cma-mirror' }), grid = h('div', { class: 'cma-mgrid', style: 'grid-template-columns:repeat(' + n + ',1fr)' });
      var cells = {};
      for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) {
        (function (r, c) {
          var k = r + ',' + c, left = c < n / 2;
          var el = left ? h('span', { class: 'cma-mcell left' + (given[k] ? ' given' : '') }) : btn('', 'cma-mcell right', function () { toggle(k); }, { 'aria-label': 'row ' + (r + 1) + ' column ' + (c + 1) });
          if (c === n / 2) el.classList.add('edge');
          cells[k] = el; grid.appendChild(el);
        })(r, c);
      }
      box.appendChild(h('div', { class: 'cma-mwrap' }, [grid, h('i', { class: 'cma-mline' })]));
      function render() { Object.keys(cells).forEach(function (k) { if (cells[k].tagName === 'BUTTON') { cells[k].classList.toggle('on', !!on[k]); cells[k].classList.remove('cma-badcell'); } }); }
      function toggle(k) { if (!task.isOpen()) return; if (on[k]) delete on[k]; else on[k] = 1; sfx(ctx, 'tap'); render(); }
      function setTo(set) { Object.keys(cells).forEach(function (k) { if (cells[k].tagName === 'BUTTON' && !!on[k] !== !!set[k]) cells[k].click(); }); }
      var task = checkTask(R, {
        say: t.say, body: box,
        check: function () {
          var extra = Object.keys(on).filter(function (k) { return !want[k]; }), missing = Object.keys(want).filter(function (k) { return !on[k]; });
          if (!extra.length && !missing.length) return true;
          extra.forEach(function (k) { cells[k].classList.add('cma-badcell'); });
          if (extra.length) return (extra.length === 1 ? 'One square is not a reflection' : extra.length + ' squares are not reflections') + ' (marked ✗). Each square must be just as far from the line as its partner.';
          return plural(missing.length, 'square') + ' still ' + (missing.length === 1 ? 'needs' : 'need') + ' colouring. Check each coloured square on the left.';
        },
        toRight: function () { setTo(want); },
        toWrong: function () { setTo({}); },
        reveal: function () { return 'Each square is copied the same distance from the mirror line.'; },
        after: function () { return 'Both sides match, like a mirror!'; },
        lock: function () { Object.keys(cells).forEach(function (k) { cells[k].disabled = true; }); }
      });
      render();
      taskSay(R, a, t, i);
      return task;
    }).then(function () { return R.finish(); });
  };

  // ---------------- gridmap: tap the square (coords mode: columns A, B, C… and rows 1, 2, 3… from the bottom)
  function colLetter(c) { return String.fromCharCode(65 + c); }
  ACT.gridmap = function (host, a, ctx) {
    var R = Runner(host, a, ctx);
    function label(c, r) { return colLetter(c) + (a.rows - r); }
    function placeAt(c, r) { return (a.places || []).filter(function (p) { return p.c === c && p.r === r; })[0]; }
    return R.run(a.tasks.length, function (i) {
      var t = a.tasks[i], sel = null;
      var box = h('div', { class: 'cma-gridmap' + (a.coords ? ' coords' : '') });
      var grid = h('div', { class: 'cma-ggrid', style: 'grid-template-columns:' + (a.coords ? '28px ' : '') + 'repeat(' + a.cols + ',1fr)' });
      var cells = {};
      for (var r = 0; r < a.rows; r++) {
        if (a.coords) grid.appendChild(h('span', { class: 'cma-glab', text: String(a.rows - r) }));
        for (var c = 0; c < a.cols; c++) (function (c, r) {
          var p = placeAt(c, r);
          var el = btn(p ? [h('span', { class: 'cma-gem', text: p.em }), h('small', { text: plain(p.name, ctx) })] : '', 'cma-gcell', function () { sel = { c: c, r: r }; task.submit(); }, { 'aria-label': (a.coords ? label(c, r) + ' ' : '') + (p ? plain(p.name, ctx) : 'square') });
          cells[c + ',' + r] = el; grid.appendChild(el);
        })(c, r);
      }
      if (a.coords) { grid.appendChild(h('span')); for (var c2 = 0; c2 < a.cols; c2++) grid.appendChild(h('span', { class: 'cma-glab', text: colLetter(c2) })); }
      box.appendChild(h('div', { class: 'cma-compass', text: 'N ⬆' }));
      box.appendChild(grid);
      function nameOf(c, r) { var p = placeAt(c, r); return (a.coords ? label(c, r) : '') + (p ? (a.coords ? ', the ' : 'the ') + plain(p.name, ctx) : (a.coords ? '' : 'that square')); }
      var task = checkTask(R, {
        say: t.say, body: box, btn: false,
        check: function () {
          if (!sel) return { soft: '' };
          Object.keys(cells).forEach(function (k) { cells[k].classList.remove('cma-sel', 'cma-badcell'); });
          if (sel.c === t.c && sel.r === t.r) { cells[sel.c + ',' + sel.r].classList.add('cma-ok'); return true; }
          cells[sel.c + ',' + sel.r].classList.add('cma-badcell');
          var dx = sel.c - t.c, dy = sel.r - t.r, parts = [];
          if (dx) parts.push(plural(Math.abs(dx), 'square') + ' too far ' + (dx > 0 ? 'right' : 'left'));
          if (dy) parts.push(plural(Math.abs(dy), 'square') + ' too far ' + (dy > 0 ? 'down' : 'up'));
          return 'You tapped ' + nameOf(sel.c, sel.r) + '. That is ' + parts.join(' and ') + '.';
        },
        toRight: function (reveal) { if (reveal) { cells[t.c + ',' + t.r].classList.add('cma-ok'); return; } cells[t.c + ',' + t.r].click(); },
        toWrong: function () { var c = t.c > 0 ? t.c - 1 : t.c + 1; cells[c + ',' + t.r].click(); },
        reveal: function () { return 'It is ' + nameOf(t.c, t.r) + '.'; },
        after: function () { var p = placeAt(t.c, t.r); return p ? 'You found the ' + plain(p.name, ctx) + '!' : a.coords ? 'That is ' + label(t.c, t.r) + '.' : ''; },
        lock: function () { Object.keys(cells).forEach(function (k) { cells[k].disabled = true; }); }
      });
      taskSay(R, a, t, i);
      return task;
    }).then(function () { return R.finish(); });
  };

  // ================================================================ ACTIVITIES (part C)

  // ---------------- robot: program with arrow / turn blocks (optional repeat), run, bump and gem feedback
  function robotSolve(grid, mode, loops) {
    var g = CM.parseGrid(grid), DIRS = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] }, HEAD = ['up', 'right', 'down', 'left'];
    var gemIdx = {}; g.gems.forEach(function (p, i) { gemIdx[p[0] + ',' + p[1]] = i; });
    var full = (1 << g.gems.length) - 1;
    function key(s) { return s.x + ',' + s.y + ',' + s.hd + ',' + s.m + ',' + s.run + ',' + s.last; }
    var start = { x: g.start[0], y: g.start[1], hd: 1, m: 0, run: 0, last: -1 }, dist = {}, prev = {}, q = [[0, start]], endKey = null;
    dist[key(start)] = 0;
    while (q.length) {
      q.sort(function (a, b) { return a[0] - b[0]; });
      var cur = q.shift(), c = cur[0], s = cur[1], ks = key(s);
      if (dist[ks] < c) continue;
      if (s.x === g.goal[0] && s.y === g.goal[1] && s.m === full) { endKey = ks; break; }
      var moves = mode === 'arrows' ? [0, 1, 2, 3].map(function (d) { return { kind: 'move', d: d, act: HEAD[d] }; })
        : [{ kind: 'move', d: s.hd, act: 'fwd' }, { kind: 'turn', hd: (s.hd + 3) % 4, act: 'left' }, { kind: 'turn', hd: (s.hd + 1) % 4, act: 'right' }];
      moves.forEach(function (mv) {
        var ns, cost;
        if (mv.kind === 'turn') { ns = { x: s.x, y: s.y, hd: mv.hd, m: s.m, run: 0, last: -1 }; cost = 1; }
        else {
          var dd = DIRS[HEAD[mv.d]], nx = s.x + dd[0], ny = s.y + dd[1];
          if (nx < 0 || ny < 0 || nx >= g.w || ny >= g.h || g.walls[nx + ',' + ny]) return;
          var m = s.m; if ((nx + ',' + ny) in gemIdx) m |= 1 << gemIdx[nx + ',' + ny];
          var same = s.last === mv.d;
          cost = loops ? (same ? (s.run === 1 ? 1 : 0) : 1) : 1;
          ns = { x: nx, y: ny, hd: mode === 'arrows' ? mv.d : s.hd, m: m, run: same ? Math.min(2, s.run + 1) : 1, last: mv.d };
        }
        var k = key(ns), nc = c + cost;
        if (dist[k] == null || nc < dist[k]) { dist[k] = nc; prev[k] = [ks, mv.act]; q.push([nc, ns]); }
      });
    }
    if (!endKey) return null;
    var acts = [], k2 = endKey;
    while (prev[k2]) { acts.unshift(prev[k2][1]); k2 = prev[k2][0]; }
    if (!loops) return acts;
    var out = [];
    for (var i = 0; i < acts.length;) {
      var j = i; while (j < acts.length && acts[j] === acts[i]) j++;
      var n = j - i, mv2 = acts[i] !== 'left' && acts[i] !== 'right' || mode === 'arrows';
      if (n >= 2 && mv2) out.push({ repeat: n, body: [acts[i]] }); else for (var z = 0; z < n; z++) out.push(acts[i]);
      i = j;
    }
    return out;
  }
  var RB_ICON = { up: '⬆️', down: '⬇️', left: '⬅️', right: '➡️', fwd: '⬆️', tl: '↰', tr: '↱' };
  function blockLabel(b, mode) { if (mode === 'turns') return b === 'fwd' ? '⬆️ Forward' : b === 'left' ? '↰ Turn left' : '↱ Turn right'; return RB_ICON[b]; }
  function robotSVG(g, rx, ry, hd, got, bump, trail) {
    var cs = 60, s = '';
    for (var y = 0; y < g.h; y++) for (var x = 0; x < g.w; x++) {
      var wall = g.walls[x + ',' + y];
      s += '<rect x="' + (x * cs + 2) + '" y="' + (y * cs + 2) + '" width="' + (cs - 4) + '" height="' + (cs - 4) + '" rx="10" fill="' + (wall ? '#8c6b4f' : '#eef3ff') + '"/>';
      if (wall) s += '<text x="' + (x * cs + 30) + '" y="' + (y * cs + 42) + '" text-anchor="middle" font-size="30">🧱</text>';
    }
    (trail || []).forEach(function (p) { s += '<circle cx="' + (p[0] * cs + 30) + '" cy="' + (p[1] * cs + 30) + '" r="6" fill="#ffb020" opacity=".6"/>'; });
    g.gems.forEach(function (p, i) { if (!got[i]) s += '<text x="' + (p[0] * cs + 30) + '" y="' + (p[1] * cs + 41) + '" text-anchor="middle" font-size="30">💎</text>'; });
    s += '<text x="' + (g.goal[0] * cs + 30) + '" y="' + (g.goal[1] * cs + 42) + '" text-anchor="middle" font-size="32">🏁</text>';
    var cx = rx * cs + 30, cy = ry * cs + 30, ang = [-90, 0, 90, 180][hd];
    s += '<g transform="translate(' + round(cx, 1) + ' ' + round(cy, 1) + ')"><circle r="25" fill="#5b6cff"/><g transform="rotate(' + ang + ')"><path d="M14 -10 L28 0 L14 10 Z" fill="#ffd95a" stroke="#1f2544" stroke-width="2"/></g><text y="11" text-anchor="middle" font-size="30">🤖</text></g>';
    if (bump) s += '<text x="' + round(cx + 20, 1) + '" y="' + round(cy - 14, 1) + '" font-size="30">💥</text>';
    return s;
  }
  ACT.robot = function (host, a, ctx) {
    var R = Runner(host, a, ctx), mode = a.mode === 'turns' ? 'turns' : 'arrows';
    return R.run(a.levels.length, function (li) {
      var lv = a.levels[li], g = CM.parseGrid(lv.grid), prog = [], open = null, busy = false, result = null, max = lv.maxBlocks || 99;
      var box = h('div', { class: 'cma-robot' });
      var svg = svgEl('svg', { viewBox: '0 0 ' + g.w * 60 + ' ' + g.h * 60, class: 'cma-svg cma-robsvg', role: 'img', 'aria-label': 'robot maze' });
      var strip = h('div', { class: 'cma-prog', 'aria-label': 'program' }), count = h('span', { class: 'cma-bcount' });
      var pal = h('div', { class: 'cma-palette' }), runRow = h('div', { class: 'cma-row cma-center' });
      box.appendChild(svg); box.appendChild(h('div', { class: 'cma-progwrap' }, [strip, count])); box.appendChild(pal); box.appendChild(runRow);
      var palette = mode === 'arrows' ? ['left', 'up', 'down', 'right'] : ['left', 'fwd', 'right'];
      var palB = palette.map(function (b) { var el = btn(blockLabel(b, mode), 'cma-block', function () { addBlock(b); }, { 'aria-label': b }); pal.appendChild(el); return el; });
      var repB = null;
      if (a.loops) { repB = btn('🔁 Repeat', 'cma-block rep', function () { if (open) open = null; else addRepeat(); render(); }); pal.appendChild(repB); }
      var runB = btn('▶ Run', 'go', function () { run(); }), undoB = btn('⌫', 'cma-round', function () { undo(); }, { 'aria-label': 'remove last block' }), clrB = btn('🗑', 'cma-round', function () { prog = []; open = null; render(); }, { 'aria-label': 'clear' });
      runRow.appendChild(undoB); runRow.appendChild(clrB); runRow.appendChild(runB);
      function render(rx, ry, hd, got, bump, trail) {
        svg.innerHTML = robotSVG(g, rx == null ? g.start[0] : rx, ry == null ? g.start[1] : ry, hd == null ? 1 : hd, got || {}, bump, trail);
        clear(strip);
        if (!prog.length) strip.appendChild(h('span', { class: 'cma-hintt', text: 'Tap blocks to build the program' }));
        prog.forEach(function (b) {
          if (typeof b === 'object') {
            var rep = h('span', { class: 'cma-repeat' + (open === b ? ' open' : '') });
            rep.appendChild(btn('🔁×' + b.repeat, 'cma-chip', function () { if (busy || !task.isOpen()) return; b.repeat = b.repeat >= 9 ? 2 : b.repeat + 1; render(); }, { 'aria-label': 'repeat ' + b.repeat + ' times, tap to change' }));
            b.body.forEach(function (x) { rep.appendChild(h('span', { class: 'cma-pb', text: blockLabel(x, mode) })); });
            if (open === b) rep.appendChild(h('span', { class: 'cma-pb ghost', text: '…' }));
            strip.appendChild(rep);
          } else strip.appendChild(h('span', { class: 'cma-pb', text: blockLabel(b, mode) }));
        });
        count.textContent = CM.countBlocks(prog) + '/' + max;
        if (repB) repB.textContent = open ? '✔ End repeat' : '🔁 Repeat';
      }
      function full() { if (CM.countBlocks(prog) >= max) { var m = 'Only ' + max + ' blocks fit.' + (a.loops ? ' Try a repeat block!' : ' Remove one first.'); task.fb.show(m, 'info', ctx); R.say(m); return true; } return false; }
      function addBlock(b) { if (busy || !task.isOpen() || full()) return; (open ? open.body : prog).push(b); sfx(ctx, 'tap'); render(); }
      function addRepeat() { if (busy || !task.isOpen() || full()) return; open = { repeat: 2, body: [] }; prog.push(open); sfx(ctx, 'tap'); }
      function undo() {
        if (busy || !task.isOpen()) return;
        if (open && open.body.length) open.body.pop();
        else if (open) { prog.pop(); open = null; }
        else { var last = prog[prog.length - 1]; if (last && typeof last === 'object' && last.body.length) { open = last; last.body.pop(); } else prog.pop(); }
        render();
      }
      function clean(p) { return p.map(function (b) { return typeof b === 'object' ? { repeat: b.repeat, body: clean(b.body) } : b; }).filter(function (b) { return typeof b !== 'object' || b.body.length; }); }
      function run() {
        if (busy || !task.isOpen()) return;
        var p = clean(prog);
        if (!p.length) { var m = 'Add some blocks first, then press Run.'; task.fb.show(m, 'info', ctx); R.say(m); return; }
        open = null; busy = true; runB.disabled = true;
        var res = CM.runRobot(lv.grid, mode, p);
        var path = res.path, got = {}, trail = [];
        var k = 0;
        function stepAnim() {
          if (k >= path.length) return P();
          var pt = path[k], pv = path[Math.max(0, k - 1)];
          g.gems.forEach(function (gp, gi) { if (gp[0] === pt[0] && gp[1] === pt[1]) got[gi] = 1; });
          trail.push([pv[0], pv[1]]);
          k++;
          if (ctx.test) return stepAnim();
          tone(ctx, pt[3] === 'bump' ? 160 : 520 + k * 15, 0.08, 0.07, 'square');
          return tween(ctx, 260, function (q) {
            var x = pv[0] + (pt[0] - pv[0]) * ease(q), y = pv[1] + (pt[1] - pv[1]) * ease(q);
            if (pt[3] === 'bump') { x = pv[0] + Math.sin(q * Math.PI) * 0.15 * ([0, 1, 0, -1][pt[2]]); y = pv[1] + Math.sin(q * Math.PI) * 0.15 * ([-1, 0, 1, 0][pt[2]]); }
            render(x, y, pt[2], got, pt[3] === 'bump' && q > 0.5, trail);
          }).then(stepAnim);
        }
        function fin() {
          var last = path[path.length - 1];
          render(last[0], last[1], last[2], got, !!res.crashed, trail);
          result = res; busy = false; runB.disabled = false;
          task.submit();
          if (!res.ok && !ctx.test) setTimeout(function () { if (task.isOpen() && !busy) render(); }, 1600);
        }
        if (ctx.test) { while (k < path.length) stepAnim(); fin(); } else stepAnim().then(fin);
      }
      var task = checkTask(R, {
        say: lv.say || a.say || 'Program the robot to reach the flag 🏁.', body: box, btn: false,
        check: function () {
          var r = result; result = null;
          if (!r) return { soft: '' };
          if (r.ok) return true;
          var moves = r.path.length - 1;
          if (r.crashed) return 'Bump! The robot hit a wall after ' + plural(Math.max(0, moves - 1), 'step') + '. Find the block that sends it the wrong way.';
          if (!r.atGoal) return 'The robot stopped before the flag 🏁. Count the squares again.';
          return 'You reached the flag, but missed ' + plural(r.gemsTotal - r.gems, 'gem') + ' 💎. Collect them all on the way.';
        },
        toRight: function (reveal) {
          prog = robotSolve(lv.grid, mode, !!a.loops) || []; open = null; render();
          if (reveal) { strip.classList.add('cma-solution'); return; }
          run();
        },
        toWrong: function () {
          var cand = mode === 'arrows' ? ['up', 'left', 'down', 'right'] : ['left', 'right', 'fwd'];
          var bad = cand.filter(function (b) { return !CM.runRobot(lv.grid, mode, [b]).ok; })[0];
          if (!bad) return false;
          prog = [bad]; open = null; render(); run();
        },
        reveal: function () { return 'Here is one program that works. Watch it, then try the next level.'; },
        after: function () { return CM.countBlocks(prog) + ' blocks did it!'; },
        lock: function () { [runB, undoB, clrB].concat(palB).forEach(function (b) { b.disabled = true; }); if (repB) repB.disabled = true; }
      });
      render();
      if (li === 0 && a.say && lv.say) R.seq([a.say, lv.say]); else R.say(lv.say || a.say || 'Program the robot to reach the flag.');
      return task;
    }).then(function () { return R.finish(); });
  };

  // ---------------- binary: flip cards (1, 2, 4, 8…) to make a number
  function dotsSVG(v) {
    var cols = Math.ceil(Math.sqrt(v)), rows = Math.ceil(v / cols), s = '', r = Math.min(9, 60 / cols / 2.4);
    for (var k = 0; k < v; k++) { var cx = 50 + ((k % cols) - (cols - 1) / 2) * (r * 2.4), cy = 52 + (Math.floor(k / cols) - (rows - 1) / 2) * (r * 2.4); s += '<circle cx="' + round(cx, 1) + '" cy="' + round(cy, 1) + '" r="' + round(r, 1) + '" fill="#ffb020"/>'; }
    return s;
  }
  ACT.binary = function (host, a, ctx) {
    var R = Runner(host, a, ctx), bits = a.bits || 4;
    var vals = []; for (var b = bits - 1; b >= 0; b--) vals.push(Math.pow(2, b));
    return R.run(a.tasks.length, function (i) {
      var t = a.tasks[i], up = vals.map(function () { return false; });
      var box = h('div', { class: 'cma-binary' }), row = h('div', { class: 'cma-bcards' }), code = h('div', { class: 'cma-code' });
      var cards = vals.map(function (v, k) {
        var c = btn('', 'cma-bcard', function () { flip(k); }, { 'aria-label': 'card ' + v });
        row.appendChild(c); return c;
      });
      box.appendChild(row); box.appendChild(code);
      function render() {
        cards.forEach(function (c, k) {
          c.classList.toggle('up', up[k]);
          c.innerHTML = up[k] ? '<svg viewBox="0 0 100 110" class="cma-dots">' + dotsSVG(vals[k]) + '</svg><b>' + vals[k] + '</b>' : '<span class="cma-back">?</span><b>' + vals[k] + '</b>';
        });
        code.textContent = up.map(function (u) { return u ? '1' : '0'; }).join(' ');
      }
      function flip(k) { if (!task.isOpen()) return; up[k] = !up[k]; sfx(ctx, 'tap'); render(); }
      function setTo(n) { vals.forEach(function (v, k) { var want = !!(n & v); if (up[k] !== want) cards[k].click(); }); }
      function total() { return sum(vals.filter(function (v, k) { return up[k]; })); }
      var task = checkTask(R, {
        say: t.say || 'Flip cards to make ' + t.target + '.', body: box,
        check: function () {
          var tot = total(); if (tot === t.target) return true;
          var shown = vals.filter(function (v, k) { return up[k]; });
          if (!shown.length) return 'All the cards are face down: that makes 0. Flip some to make ' + t.target + '.';
          return 'Your cards show ' + shown.join(' + ') + ' = ' + tot + '. We need ' + t.target + '. Start with the biggest card that fits.';
        },
        toRight: function () { setTo(t.target); },
        toWrong: function () { setTo(t.target ^ 1); },
        reveal: function () { var sh = vals.filter(function (v) { return t.target & v; }); return (sh.length ? sh.join(' + ') : '0') + ' = ' + t.target + '. In binary that is ' + vals.map(function (v) { return t.target & v ? 1 : 0; }).join('') + '.'; },
        after: function () { var sh = vals.filter(function (v) { return t.target & v; }); return (sh.length > 1 ? sh.join(' + ') + ' = ' + t.target + '. ' : '') + 'In binary, ' + t.target + ' is ' + vals.map(function (v) { return t.target & v ? 1 : 0; }).join('') + '.'; }
      });
      render();
      taskSay(R, a, t, i);
      return task;
    }).then(function () { return R.finish(); });
  };

  // ---------------- trainer: label examples, then test the computer's nearest-neighbour guesses
  ACT.trainer = function (host, a, ctx) {
    var R = Runner(host, a, ctx), trained = [], extra = a.biased ? (a.extra || []) : [];
    var n = a.items.length + 1 + (a.biased ? extra.length + 1 : 0);
    function featBars(it) {
      var w = h('div', { class: 'cma-feats' });
      a.features.forEach(function (f, k) { w.appendChild(h('div', { class: 'cma-feat' }, [richEl('span', '', f, ctx), h('span', { class: 'cma-fbar' }, [h('i', { style: 'width:' + Math.round(it.f[k] * 100) + '%' })])])); });
      return w;
    }
    function shelf() {
      var s = h('div', { class: 'cma-shelf2' });
      a.classes.forEach(function (c, ci) {
        var col = h('div', { class: 'cma-tclass' }, [h('div', { class: 'cma-tch' }, [h('span', { text: c.em }), richEl('b', '', c.name, ctx)])]);
        var ems = h('div', { class: 'cma-tems' });
        trained.filter(function (x) { return x.label === ci; }).forEach(function (x) { ems.appendChild(h('span', { text: x.em, title: x.name })); });
        col.appendChild(ems); s.appendChild(col);
      });
      return s;
    }
    function clue(it) { return a.features.map(function (f, k) { return plain(f, ctx) + ': ' + (it.f[k] >= 0.67 ? 'yes' : it.f[k] <= 0.33 ? 'no' : 'a bit'); }).join(', '); }
    function labelStep(it, first) {
      var picked = null, box = h('div', { class: 'cma-train' });
      box.appendChild(shelf());
      box.appendChild(h('div', { class: 'cma-tcard' }, [h('div', { class: 'cma-tem', text: it.em }), richEl('div', 'cma-tname', it.name, ctx), featBars(it)]));
      var bins = h('div', { class: 'cma-choices' });
      var bs = a.classes.map(function (c, ci) { var b = btn([h('span', { class: 'cma-binem', text: c.em }), rich(c.name, ctx)], 'cma-choice', function () { picked = ci; task.submit(); }); bins.appendChild(b); return b; });
      box.appendChild(bins);
      var say = first ? null : null;
      var task = checkTask(R, {
        say: 'Teach the computer: what is ' + plain(it.name, ctx) + '?', body: box, btn: false, pause: 500, praise: 'Got it!',
        check: function () {
          if (picked == null) return { soft: '' };
          var p = picked; picked = null;
          if (p === it.cls) { trained.push({ f: it.f, label: p, em: it.em, name: plain(it.name, ctx) }); return true; }
          return 'Hmm, is ' + plain(it.name, ctx) + ' really ' + plain(a.classes[p].name, ctx) + '? Look at its clues: ' + clue(it) + '.';
        },
        toRight: function (reveal) { if (reveal) { trained.push({ f: it.f, label: it.cls, em: it.em, name: plain(it.name, ctx) }); return; } bs[it.cls].click(); },
        toWrong: function () { bs[(it.cls + 1) % a.classes.length].click(); },
        reveal: function () { return plain(it.name, ctx) + ' is ' + plain(a.classes[it.cls].name, ctx) + '. Clues: ' + clue(it) + '.'; },
        after: function () { return plain(it.name, ctx) + ' is added to the examples.'; },
        lock: function () { bs.forEach(function (b) { b.disabled = true; }); }
      });
      return task;
    }
    function testStep(final) {
      var d = deferred(), state = 'open', nextB = null;
      var el = h('div', { class: 'cma-task cma-test' });
      el.appendChild(promptBox(R, final ? 'You added new examples. Test the computer again!' : 'Now test the computer! It guesses each new thing by finding the example most like it.'));
      el.appendChild(shelf());
      var row = h('div', { class: 'cma-testrow' }), fb = feedback(), actions = h('div', { class: 'cma-actions' });
      var cards = a.test.map(function (it) { var c = h('div', { class: 'cma-tcard small' }, [h('div', { class: 'cma-tem', text: it.em }), richEl('div', 'cma-tname', it.name, ctx), h('div', { class: 'cma-guess', text: '🤖 ?' })]); row.appendChild(c); return c; });
      el.appendChild(row); el.appendChild(actions); el.appendChild(fb);
      var testB = btn('🤖 Test the computer', 'go', go), goP = null;
      actions.appendChild(testB);
      function go() {
        if (state !== 'open') return goP;
        state = 'testing'; testB.disabled = true;
        var wrong = [];
        return goP = a.test.reduce(function (p, it, k) {
          return p.then(function () {
            var g = CM.knnPredict(trained, it.f), ok = g === it.cls;
            if (!ok) wrong.push(it);
            var gEl = cards[k].querySelector('.cma-guess');
            gEl.textContent = '🤖 ' + (a.classes[g] ? a.classes[g].em + ' ' + plain(a.classes[g].name, ctx) : '?') + (ok ? ' ✓' : ' ✗');
            cards[k].classList.add(ok ? 'cma-ok' : 'cma-bad');
            sfx(ctx, ok ? 'tap' : 'bad');
            return wait(ctx, 450);
          });
        }, P()).then(function () {
          var t;
          if (!wrong.length) { sfx(ctx, 'good'); burst(el, ctx); t = 'The computer got every one right! ' + (a.explain || ''); fb.show(t, 'good', ctx); }
          else {
            t = 'The computer got ' + plural(wrong.length, 'guess', 'guesses') + ' wrong, like ' + plain(wrong[0].name, ctx) + '. Its examples had nothing like it, so it guessed from the wrong ones.' + (extra.length && !final ? ' Let\'s give it more examples.' : ' ' + (a.explain || ''));
            fb.show(t, 'bad', ctx);
          }
          R.say(t);
          state = 'result';
          nextB = btn('Next ▶', 'go', function () { if (state !== 'result') return; state = 'done'; d.resolve(); });
          actions.appendChild(nextB);
        });
      }
      return {
        el: el, done: d.promise,
        solve: function () {
          if (state === 'result') { nextB.click(); return P(); }
          return P(go()).then(function () { if (state === 'result') nextB.click(); });
        },
        miss: function () { return false; }
      };
    }
    if (a.say) R.say(a.say);
    return R.run(n, function (i) {
      if (i < a.items.length) return labelStep(a.items[i], i === 0);
      if (i === a.items.length) return testStep(false);
      if (i < a.items.length + 1 + extra.length) return labelStep(extra[i - a.items.length - 1], false);
      return testStep(true);
    }).then(function () { return R.finish(); });
  };

  // ---------------- breathe: an animated guide (square, balloon or star)
  ACT.breathe = function (host, a, ctx) {
    var R = Runner(host, a, ctx);
    var shape = a.shape || 'balloon', rounds = a.rounds || 3, inS = a.inSec || 4, outS = a.outSec || 4;
    return single(R, function (done) {
      var state = 'ready', el = h('div', { class: 'cma-task cma-breathe' });
      if (a.say) { el.appendChild(promptBox(R, a.say)); R.say(a.say); }
      var svg = svgEl('svg', { viewBox: '0 0 240 240', class: 'cma-svg cma-brsvg', role: 'img', 'aria-label': 'breathing guide' });
      var word = h('div', { class: 'cma-brword', text: 'Ready?' }), rnd = h('div', { class: 'cma-small' });
      el.appendChild(svg); el.appendChild(word); el.appendChild(rnd);
      var actions = h('div', { class: 'cma-actions' }), startB = btn('▶ Start', 'go', start);
      actions.appendChild(startB); el.appendChild(actions);
      function draw(p, phase) {
        // p: 0..1 through the breath (0..0.5 in, 0.5..1 out)
        var s = '';
        if (shape === 'balloon') {
          var sc = phase === 'in' ? 0.55 + 0.45 * p : 1 - 0.45 * p, r = 80 * sc;
          s = '<path d="M120 ' + round(120 + r, 1) + ' q-6 30 4 60" fill="none" stroke="#6b7194" stroke-width="3"/><ellipse cx="120" cy="120" rx="' + round(r * 0.86, 1) + '" ry="' + round(r, 1) + '" fill="#ff8fab" stroke="#d6336c" stroke-width="4"/><path d="M114 ' + round(120 + r, 1) + ' h12 l-6 9z" fill="#d6336c"/><ellipse cx="' + round(120 - r * 0.35, 1) + '" cy="' + round(120 - r * 0.45, 1) + '" rx="' + round(r * 0.13, 1) + '" ry="' + round(r * 0.22, 1) + '" fill="#fff" opacity=".6"/>';
        } else if (shape === 'square') {
          var t = phase === 'in' ? p * 2 : 2 + p * 2, pts = [[40, 200], [40, 40], [200, 40], [200, 200], [40, 200]], seg = Math.min(3, Math.floor(t)), f = t - seg;
          var x = pts[seg][0] + (pts[seg + 1][0] - pts[seg][0]) * f, y = pts[seg][1] + (pts[seg + 1][1] - pts[seg][1]) * f;
          s = '<rect x="40" y="40" width="160" height="160" rx="14" fill="#e8f7ff" stroke="#1fa2c7" stroke-width="6"/><path d="M40 200 V40 H200" fill="none" stroke="#2fbf71" stroke-width="10" stroke-linecap="round" opacity=".35"/><circle cx="' + round(x, 1) + '" cy="' + round(y, 1) + '" r="16" fill="#ffb020" stroke="#fff" stroke-width="4"/>';
        } else {
          var pts2 = starPts(120, 124, 96, 40, 5).split(' ').map(function (q) { return q.split(',').map(Number); }); pts2.push(pts2[0]);
          var tt = (phase === 'in' ? p * 5 : 5 + p * 5), sg = Math.min(9, Math.floor(tt)), ff = tt - sg;
          var sx = pts2[sg][0] + (pts2[sg + 1][0] - pts2[sg][0]) * ff, sy = pts2[sg][1] + (pts2[sg + 1][1] - pts2[sg][1]) * ff;
          s = '<polygon points="' + starPts(120, 124, 96, 40, 5) + '" fill="#fff6d6" stroke="#f5b301" stroke-width="6" stroke-linejoin="round"/><circle cx="' + round(sx, 1) + '" cy="' + round(sy, 1) + '" r="14" fill="#5b6cff" stroke="#fff" stroke-width="4"/>';
        }
        svg.innerHTML = s;
      }
      function phase(name, secs, k) {
        word.textContent = name === 'in' ? 'Breathe in… ' + secs : 'Breathe out… ' + secs;
        R.say(name === 'in' ? 'Breathe in' : 'and out');
        return tween(ctx, secs * 1000, function (p) { draw(p, name); var left = Math.max(1, Math.ceil((1 - p) * secs)); word.textContent = (name === 'in' ? 'Breathe in… ' : 'Breathe out… ') + left; });
      }
      function start() {
        if (state !== 'ready') return;
        state = 'run'; startB.disabled = true;
        var k = 0;
        (function loop() {
          if (k >= rounds) {
            state = 'done'; word.textContent = 'Well done 🌟';
            var t = 'Well done. Notice how your body feels now: calmer and slower.'; R.say(t); sfx(ctx, 'good');
            return wait(ctx, 1500).then(done);
          }
          rnd.textContent = 'Breath ' + (k + 1) + ' of ' + rounds;
          return phase('in', inS, k).then(function () { return phase('out', outS, k); }).then(function () { k++; return loop(); });
        })();
      }
      draw(0, 'in');
      return { el: el, solve: function () { start(); }, miss: function () { return false; } };
    }).then(function () { return R.finish(); });
  };

  // ---------------- sim: predict first, then each challenge, checked with CM.goalMet after every control change
  var SIMDEF = {};
  function simVals(v) { return v.type === 'enum' ? v.values : v.type === 'bool' ? [false, true] : range(v.min, v.max); }
  function nearestGoal(name, st, goal) {
    var sim = CM.SIMS[name], keys = Object.keys(sim.vars), best = null, bd = Infinity;
    (function rec(i, s) {
      if (i === keys.length) {
        if (!CM.goalMet(name, s, goal)) return;
        var d = 0; keys.forEach(function (k) { if (s[k] !== st[k]) { var v = sim.vars[k]; d += 100 + (v.type === 'int' ? Math.abs(s[k] - st[k]) : 1); } });
        if (d < bd) { bd = d; best = Object.assign({}, s); }
        return;
      }
      simVals(sim.vars[keys[i]]).forEach(function (x) { s[keys[i]] = x; rec(i + 1, s); });
    })(0, {});
    return best;
  }
  function simLabel(sim, k) { var d = SIMDEF[sim] || {}; return (d.names && d.names[k]) || k; }
  function simValue(sim, k, v) {
    var d = SIMDEF[sim] || {};
    if (d.fmt && d.fmt[k]) return d.fmt[k](v);
    if (d.vals && d.vals[k] && d.vals[k][String(v)] != null) return d.vals[k][String(v)];
    if (typeof v === 'boolean') return v ? 'Yes' : 'No';
    return String(v);
  }
  // the panel (scene + readouts + controls) is made once and carried from challenge to challenge
  function simPanel(R, a, ctx) {
    var name = a.sim, S = CM.SIMS[name], def = SIMDEF[name] || {}, st = CM.simDefaults(name);
    if (def.start) Object.assign(st, def.start);
    var panel = h('div', { class: 'cma-simpanel cma-sim-' + name });
    var scene = h('div', { class: 'cma-scene' });
    var svg = svgEl('svg', { viewBox: def.vb || '0 0 400 260', class: 'cma-svg cma-simsvg', role: 'img', 'aria-label': name + ' simulation' });
    scene.appendChild(svg);
    var reads = h('div', { class: 'cma-reads', 'aria-live': 'polite' });
    var ctrls = h('div', { class: 'cma-ctrls' });
    panel.appendChild(scene); panel.appendChild(reads); panel.appendChild(ctrls);
    var Pn = { el: panel, st: st, locked: false, onChange: null, controls: {} };
    var prev = null, animTok = 0;
    function render(changedKey) {
      var out = CM.simOut(name, st), tok = ++animTok;
      var live = function () { return tok === animTok && svg.isConnected !== false; };
      try { svg.innerHTML = def.draw ? def.draw(st, out, ctx, 1, prev) : ''; } catch (e) { svg.innerHTML = ''; }
      if (def.anim && !ctx.test && prev) { try { def.anim(svg, st, out, ctx, prev, changedKey, live); } catch (e) {} }
      clear(reads);
      (def.read ? def.read(st, out, ctx) : Object.keys(out).map(function (k) { return [k, String(out[k])]; })).forEach(function (r) { reads.appendChild(h('div', { class: 'cma-read' }, [h('span', { text: r[0] }), h('b', { text: r[1] })])); });
      Object.keys(Pn.controls).forEach(function (k) { Pn.controls[k].sync(); });
      prev = Object.assign({}, st);
    }
    Pn.set = function (k, v) {
      if (Pn.locked) return false;
      var vv = S.vars[k];
      if (vv.type === 'int') v = clamp(v, vv.min, vv.max);
      if (st[k] === v) return false;
      st[k] = v; sfx(ctx, 'tap');
      render(k);
      if (def.onChange) { try { def.onChange(st, CM.simOut(name, st), ctx, k); } catch (e) {} }
      if (Pn.onChange) Pn.onChange(k);
      return true;
    };
    var order = def.order || Object.keys(S.vars);
    order.forEach(function (k) {
      var v = S.vars[k]; if (!v) return;
      if (def.hide && def.hide(k, st)) { /* still built; visibility synced */ }
      var row = h('div', { class: 'cma-ctrl' }, [h('div', { class: 'cma-ctrlname', text: simLabel(name, k) })]);
      var c = { row: row };
      if (v.type === 'enum' || v.type === 'bool' || (v.type === 'int' && v.max - v.min <= 5)) {
        var chips = h('div', { class: 'cma-chips' });
        var bs = simVals(v).map(function (x) { var b = btn(simValue(name, k, x), 'cma-chip', function () { Pn.set(k, x); }); b.val = x; chips.appendChild(b); return b; });
        row.appendChild(chips);
        c.buttons = bs;
        c.press = function (x) { var b = bs.filter(function (b) { return b.val === x; })[0]; if (b) b.click(); };
        c.sync = function () { bs.forEach(function (b) { b.classList.toggle('on', b.val === st[k]); b.setAttribute('aria-pressed', b.val === st[k] ? 'true' : 'false'); }); row.style.display = def.hide && def.hide(k, st) ? 'none' : ''; };
      } else {
        var span = v.max - v.min, big = (def.big && def.big[k]) || (span >= 60 ? 10 : span >= 20 ? 5 : 0);
        var valEl = h('b', { class: 'cma-ctrlval' });
        var parts = [];
        if (big) parts.push(btn('−' + big, 'cma-round small alt', function () { Pn.set(k, st[k] - big); }, { 'aria-label': 'minus ' + big }));
        parts.push(btn('−', 'cma-round small', function () { Pn.set(k, st[k] - 1); }, { 'aria-label': 'less' }));
        parts.push(valEl);
        parts.push(btn('+', 'cma-round small', function () { Pn.set(k, st[k] + 1); }, { 'aria-label': 'more' }));
        if (big) parts.push(btn('+' + big, 'cma-round small alt', function () { Pn.set(k, st[k] + big); }, { 'aria-label': 'plus ' + big }));
        row.appendChild(h('div', { class: 'cma-stepper' }, parts));
        c.buttons = parts.filter(function (p) { return p.tagName === 'BUTTON'; });
        c.press = function (x) {
          var g = 0;
          while (st[k] !== x && g++ < 400) {
            var d = x - st[k];
            var b = big && Math.abs(d) >= big ? parts[d > 0 ? parts.length - 1 : 0] : parts[big ? (d > 0 ? parts.length - 2 : 1) : (d > 0 ? parts.length - 1 : 0)];
            b.click(); if (Pn.locked) break;
          }
        };
        c.sync = function () { valEl.textContent = simValue(name, k, st[k]); row.style.display = def.hide && def.hide(k, st) ? 'none' : ''; };
      }
      Pn.controls[k] = c;
      ctrls.appendChild(row);
    });
    Pn.lock = function (on) { Pn.locked = on; Object.keys(Pn.controls).forEach(function (k) { Pn.controls[k].buttons.forEach(function (b) { b.disabled = on; }); }); };
    Pn.render = render;
    if (def.extra) { try { def.extra(Pn, scene, ctx); } catch (e) {} }
    render();
    return Pn;
  }
  ACT.sim = function (host, a, ctx) {
    var R = Runner(host, a, ctx), name = a.sim, def = SIMDEF[name] || {};
    if (!CM.SIMS[name]) { return single(R, function (done) { var el = h('div', { class: 'cma-task', text: 'This experiment is not ready yet.' }); el.appendChild(btn('Next ▶', 'go', done)); return { el: el, solve: done, miss: function () { return false; } }; }).then(function () { return R.finish(); }); }
    var panel = null, chs = a.challenges || [], hasP = !!a.predict;
    return R.run((hasP ? 1 : 0) + chs.length, function (si) {
      if (hasP && si === 0) {
        var el = h('div', { class: 'cma-task cma-predict' }), inner = null, d = deferred();
        el.appendChild(h('div', { class: 'cma-badge', text: '🔮 Predict first' }));
        var qh = h('div'); el.appendChild(qh);
        var sub = Object.assign({}, ctx, { onHandle: function (hd) { inner = hd; } });
        question(qh, a.predict, sub).then(function (r) { R.mistakes += Math.max(0, r.tries - 1); d.resolve(); });
        return { el: el, done: d.promise, solve: function () { return inner && inner.solve(); }, miss: function () { return inner ? inner.miss() : false; } };
      }
      var ci = si - (hasP ? 1 : 0), c = chs[ci], d2 = deferred(), state = 'open', changes = 0, changed = false;
      if (!panel) panel = simPanel(R, a, ctx);
      panel.lock(false);
      var wrap = h('div', { class: 'cma-task cma-challenge' });
      var head = h('div', { class: 'cma-chead' }, [h('span', { class: 'cma-badge', text: '🧪 Challenge ' + (ci + 1) + ' of ' + chs.length })]);
      wrap.appendChild(head);
      wrap.appendChild(promptBox(R, c.say));
      var fb = feedback();
      wrap.appendChild(fb);
      wrap.appendChild(panel.el);
      var already = CM.goalMet(name, panel.st, c.goal);
      if (ci === 0 && a.say) R.seq([a.say, c.say]); else R.say(c.say);
      if (already) fb.show('It shows that already! Change something, then make it happen again.', 'info', ctx);
      function hint() {
        var tgt = nearestGoal(name, panel.st, c.goal); if (!tgt) return;
        var k = Object.keys(tgt).filter(function (k) { return tgt[k] !== panel.st[k]; })[0]; if (!k) return;
        var t = '💡 Try setting ' + simLabel(name, k).toLowerCase() + ' to ' + simValue(name, k, tgt[k]) + '.';
        fb.show(t, 'info', ctx); R.say(t);
      }
      panel.onChange = function () {
        if (state !== 'open') return;
        changes++; changed = true;
        if (CM.goalMet(name, panel.st, c.goal)) win();
        else if (changes % 6 === 0) hint();
        else fb.show('', '', ctx);
      };
      function win() {
        state = 'won'; panel.lock(true); sfx(ctx, 'good'); burst(wrap, ctx);
        var out = CM.simOut(name, panel.st);
        var t = praise() + ' ' + (def.tell ? def.tell(panel.st, out, ctx) : '');
        fb.show(t, 'good', ctx); R.say(t);
        wait(ctx, 1800).then(function () { panel.onChange = null; d2.resolve(); });
      }
      return {
        el: wrap, done: d2.promise,
        solve: function () {
          if (state !== 'open') return;
          var keys = Object.keys(CM.SIMS[name].vars);
          if (CM.goalMet(name, panel.st, c.goal) && !changed) {
            // change one thing away and back again
            var k = keys.filter(function (k) { return !(def.hide && def.hide(k, panel.st)); })[0] || keys[0], v = panel.st[k], vals = simVals(CM.SIMS[name].vars[k]), other = vals.filter(function (x) { return x !== v; })[0];
            panel.controls[k].press(other);
            if (state === 'open') panel.controls[k].press(v);
            return;
          }
          var tgt = nearestGoal(name, panel.st, c.goal);
          // set controls in an order that avoids hidden ones (e.g. mode before object)
          var ord = (def.order || keys).slice();
          ord.forEach(function (k) { if (state === 'open' && tgt[k] !== panel.st[k]) panel.controls[k].press(tgt[k]); });
        },
        miss: function () { return false; }
      };
    }).then(function () { if (panel) panel.lock(true); return R.finish(); });
  };

  // ================================================================ SIM SCENES (one per CM.SIMS model)
  // Each: names (control labels), vals (value labels), fmt, read(st,out) -> [[label, value]], tell(st,out) -> sentence,
  // draw(st,out,ctx,p) -> svg markup (p = animation progress 0..1), anim(svg,st,out,ctx,prev,key,live) for movement.
  function T(x, y, s, size, extra) { return '<text x="' + round(x, 1) + '" y="' + round(y, 1) + '" font-size="' + (size || 16) + '"' + (extra || '') + '>' + esc(s) + '</text>'; }
  function TC(x, y, s, size, extra) { return T(x, y, s, size, ' text-anchor="middle"' + (extra || '')); }
  function animDraw(svg, ctx, ms, live, fn) { return tween(ctx, ms, function (p) { if (!live()) throw 0; svg.innerHTML = fn(p); }); }
  function first(s) { return String(s).replace(/^[^A-Za-z]+/, ''); }
  function lower(s) { return first(s).toLowerCase(); }

  // ---- ramp
  var GRIP = { ice: 1, wood: 0.7, carpet: 0.4, sand: 0.2 }, SURF_COL = { ice: '#cdefff', wood: '#c8955a', carpet: '#d64550', sand: '#f2d58a' };
  function carSVG(x, y, ang) {
    return '<g transform="translate(' + round(x, 1) + ' ' + round(y, 1) + ') rotate(' + round(ang, 1) + ')"><rect x="-22" y="-22" width="44" height="16" rx="6" fill="#4f8cff" stroke="#1f2544" stroke-width="2"/><path d="M-12 -22 l5 -9 h14 l5 9z" fill="#9cc3ff" stroke="#1f2544" stroke-width="2"/><circle cx="-12" cy="-5" r="6" fill="#1f2544"/><circle cx="12" cy="-5" r="6" fill="#1f2544"/></g>';
  }
  SIMDEF.ramp = {
    names: { surface: 'Surface', height: 'Ramp height' },
    vals: { surface: { ice: '🧊 Ice', wood: '🪵 Wood', carpet: '🟥 Carpet', sand: '🏖️ Sand' } },
    read: function (s, o) { return [['Distance', fmtNum(o.dist) + ' m']]; },
    tell: function (s, o) { return 'On ' + s.surface + ' from height ' + s.height + ', the car rolled ' + fmtNum(o.dist) + ' metres. ' + (s.surface === 'ice' ? 'Ice is smooth, so there is very little friction to slow it.' : s.surface === 'sand' ? 'Sand is rough, so friction stops the car quickly.' : 'A higher ramp gives the car more speed; a rougher surface has more friction.'); },
    draw: function (s, o, ctx, p) {
      p = p == null ? 1 : p;
      var topY = 220 - s.height * 30, bx = 120, scale = 50, end = bx + o.dist * scale;
      var str = '<rect width="400" height="260" fill="#eaf6ff"/><rect y="220" width="400" height="40" fill="' + SURF_COL[s.surface] + '"/>';
      if (s.surface === 'sand') for (var k = 0; k < 40; k++) str += '<circle cx="' + (k * 10 + 4) + '" cy="' + (228 + (k * 7) % 24) + '" r="1.6" fill="#b48a3c"/>';
      if (s.surface === 'carpet') for (var k2 = 0; k2 < 20; k2++) str += '<line x1="' + k2 * 20 + '" y1="222" x2="' + (k2 * 20 + 10) + '" y2="258" stroke="#a8323b" stroke-width="2"/>';
      if (s.surface === 'ice') str += '<path d="M150 232 l30 -4 M250 240 l40 -6" stroke="#fff" stroke-width="3"/>';
      str += '<polygon points="20,220 ' + bx + ',220 20,' + topY + '" fill="#b98a55" stroke="#7a5630" stroke-width="3"/>';
      for (var m = 0; m <= 5; m++) str += '<line x1="' + (bx + m * scale) + '" y1="214" x2="' + (bx + m * scale) + '" y2="226" stroke="#1f2544" stroke-width="2"/>' + TC(bx + m * scale, 250, m + ' m', 13, ' fill="#1f2544"');
      var x, y, ang = 0, slope = Math.atan2(220 - topY, bx - 20) * 180 / Math.PI;
      if (p < 0.3) { var q = p / 0.3; x = 30 + (bx - 30) * q * q; y = topY + (220 - topY) * ((x - 20) / (bx - 20)); ang = slope; }
      else { var q2 = (p - 0.3) / 0.7; x = bx + (end - bx) * (1 - Math.pow(1 - q2, 2)); y = 220; }
      str += carSVG(x, y, ang);
      if (p >= 1) str += '<path d="M' + round(end, 1) + ' 196 v-14" stroke="#e5484d" stroke-width="3"/>' + TC(end, 176, fmtNum(o.dist) + ' m', 15, ' font-weight="800" fill="#e5484d"');
      return str;
    },
    anim: function (svg, s, o, ctx, prev, k, live) { animDraw(svg, ctx, 1300 + o.dist * 150, live, function (p) { return SIMDEF.ramp.draw(s, o, ctx, p); }); }
  };

  // ---- circuit
  var GAPN = { none: '➖ Nothing (wire)', copper: '🟠 Copper wire', steel: '🔩 Steel nail', foil: '✨ Foil', coin: '🪙 Coin', pencil: '✏️ Pencil lead', plastic: '🧴 Plastic', wood: '🪵 Wood', rubber: '🧽 Rubber', glass: '🥛 Glass', paper: '📄 Paper' };
  SIMDEF.circuit = {
    names: { batteries: 'Batteries', bulbs: 'Bulbs', closed: 'Switch', gap: 'In the gap' },
    vals: { closed: { 'false': '🔓 Open', 'true': '🔒 Closed' }, gap: GAPN },
    order: ['batteries', 'bulbs', 'closed', 'gap'],
    read: function (s, o) { return [['Bulb', o.lit ? '💡 On' : '⚫ Off'], ['Brightness', fmtNum(o.bright)], ['Gap', s.gap === 'none' ? 'plain wire' : o.conductor ? 'conductor ✔' : 'insulator ✖']]; },
    tell: function (s, o) {
      var g = lower(GAPN[s.gap]);
      if (o.lit) return 'The circuit is a complete loop, so electricity flows and the bulb lights' + (s.gap !== 'none' ? ': ' + g + ' is a conductor.' : '.') + (s.batteries === 2 && s.bulbs === 1 ? ' Two batteries push harder, so it is brighter.' : s.bulbs === 2 ? ' Two bulbs share the push, so each is dimmer.' : '');
      if (!s.batteries) return 'With no battery there is nothing to push the electricity round.';
      if (!s.closed) return 'The switch is open, so the loop is broken and no electricity flows.';
      return g + ' is an insulator, so electricity cannot flow through it.';
    },
    draw: function (s, o) {
      var lit = o.lit, glow = Math.min(1, o.bright / 2), str = '<rect width="400" height="260" rx="12" fill="#f6f8ff"/>';
      var loop = 'M60 60 H340 V210 H60 Z';
      str += '<path d="' + loop + '" fill="none" stroke="#b5651d" stroke-width="7" stroke-linejoin="round"/>';
      if (lit) str += '<path class="cma-flow" d="' + loop + '" fill="none" stroke="#ffd95a" stroke-width="3" stroke-dasharray="6 14"/>';
      // battery holder on the left side
      str += '<rect x="36" y="95" width="48" height="80" rx="8" fill="#fff" stroke="#6b7194" stroke-width="2" stroke-dasharray="' + (s.batteries ? '0' : '5 4') + '"/>';
      for (var b = 0; b < s.batteries; b++) str += '<rect x="44" y="' + (101 + b * 37) + '" width="32" height="32" rx="5" fill="#2fbf71" stroke="#1f2544" stroke-width="2"/><rect x="54" y="' + (97 + b * 37) + '" width="12" height="5" fill="#1f2544"/>' + TC(60, 124 + b * 37, '+', 16, ' font-weight="900" fill="#fff"');
      // bulbs on the top wire
      var bx = s.bulbs === 1 ? [200] : [160, 240];
      bx.forEach(function (x) {
        if (lit) str += '<circle cx="' + x + '" cy="48" r="' + round(24 + glow * 18, 1) + '" fill="#ffe066" opacity="' + round(0.3 + glow * 0.5, 2) + '"/>';
        str += '<circle cx="' + x + '" cy="44" r="18" fill="' + (lit ? '#fff3a6' : '#e8ecf5') + '" stroke="#6b7194" stroke-width="2"/><rect x="' + (x - 9) + '" y="58" width="18" height="10" fill="#8c96a3"/><path d="M' + (x - 6) + ' 48 q6 -12 12 0" fill="none" stroke="' + (lit ? '#ff8a00' : '#8c96a3') + '" stroke-width="2"/>';
      });
      // switch on the right
      str += '<rect x="330" y="110" width="20" height="56" fill="#f6f8ff"/><circle cx="340" cy="164" r="5" fill="#1f2544"/><circle cx="340" cy="112" r="5" fill="#1f2544"/>';
      str += s.closed ? '<line x1="340" y1="164" x2="340" y2="112" stroke="#1f2544" stroke-width="6" stroke-linecap="round"/>' : '<line x1="340" y1="164" x2="372" y2="124" stroke="#1f2544" stroke-width="6" stroke-linecap="round"/>';
      str += T(352, 186, s.closed ? 'on' : 'off', 13, ' fill="#6b7194"');
      // gap on the bottom wire
      if (s.gap !== 'none') {
        str += '<rect x="160" y="200" width="80" height="22" fill="#f6f8ff"/><circle cx="160" cy="210" r="6" fill="#8c96a3"/><circle cx="240" cy="210" r="6" fill="#8c96a3"/>';
        str += TC(200, 222, GAPN[s.gap].split(' ')[0], 28) + TC(200, 248, first(GAPN[s.gap]), 14, ' fill="#1f2544" font-weight="700"');
      }
      return str;
    }
  };

  // ---- magnets
  var MAGN = { nail: '🔩 Iron nail', paperclip: '📎 Paper clip', pin: '📌 Steel pin', filings: '⚫ Iron filings', can: '🥫 Drinks can', foil: '✨ Foil', copper: '🟠 Copper wire', ring: '💍 Gold ring', ruler: '📏 Plastic ruler', spoon: '🥄 Wooden spoon', rubber: '🧽 Rubber', marble: '🔮 Glass marble' };
  function barMagnet(x, y, left, right) {
    return '<rect x="' + x + '" y="' + y + '" width="50" height="40" fill="' + (left === 'N' ? '#e5484d' : '#4f8cff') + '"/><rect x="' + (x + 50) + '" y="' + y + '" width="50" height="40" fill="' + (right === 'N' ? '#e5484d' : '#4f8cff') + '"/>' +
      TC(x + 25, y + 28, left, 22, ' fill="#fff" font-weight="900"') + TC(x + 75, y + 28, right, 22, ' fill="#fff" font-weight="900"') + '<rect x="' + x + '" y="' + y + '" width="100" height="40" fill="none" stroke="#1f2544" stroke-width="2"/>';
  }
  SIMDEF.magnets = {
    names: { mode: 'Test', object: 'Object', poles: 'Ends facing each other' },
    vals: { mode: { object: '🧲 Objects', poles: '🧲🧲 Two magnets' }, object: MAGN, poles: { 'N-S': 'N and S', 'N-N': 'N and N', 'S-S': 'S and S' } },
    order: ['mode', 'object', 'poles'],
    hide: function (k, s) { return (k === 'object' && s.mode === 'poles') || (k === 'poles' && s.mode === 'object'); },
    read: function (s, o) { return s.mode === 'object' ? [['Magnet pull', o.attract ? '🧲 It sticks!' : 'No pull']] : [['The magnets', o.attract ? 'Pull together' : 'Push apart']]; },
    tell: function (s, o) {
      if (s.mode === 'poles') return o.attract ? 'Opposite poles, N and S, pull together.' : 'Like poles push apart: ' + s.poles.replace('-', ' and ') + ' repel.';
      var n = lower(MAGN[s.object]);
      return o.attract ? 'The ' + n + ' contains iron or steel, so the magnet pulls it.' : 'The ' + n + ' is not magnetic. Magnets only pull iron and steel (and nickel and cobalt)' + (s.object === 'can' || s.object === 'foil' ? ': this one is aluminium.' : s.object === 'ring' ? ': gold is not magnetic.' : '.');
    },
    draw: function (s, o, ctx, p) {
      p = p == null ? 1 : p;
      var str = '<rect width="400" height="260" rx="12" fill="#fbf7ef"/><rect y="200" width="400" height="60" fill="#e9dcc4"/>';
      if (s.mode === 'poles') {
        var lr = s.poles === 'S-S' ? ['N', 'S'] : ['S', 'N'], rl = s.poles === 'N-S' ? ['S', 'N'] : s.poles === 'N-N' ? ['N', 'S'] : ['S', 'N'];
        var gap = o.attract ? 40 - 40 * p : 40 + 60 * p;
        str += barMagnet(60, 140, lr[0], lr[1]) + barMagnet(160 + gap, 140, rl[0], rl[1]);
        if (p >= 1) str += o.attract ? TC(200, 120, '➡ ⬅', 26) + TC(200, 100, 'pull!', 16, ' font-weight="800" fill="#22a35a"') : TC(230, 120, '⬅   ➡', 26) + TC(230, 100, 'push!', 16, ' font-weight="800" fill="#e5484d"');
        return str;
      }
      str += '<path d="M60 90 a50 50 0 0 1 100 0 v80 h-30 v-80 a20 20 0 0 0 -40 0 v80 h-30z" fill="#e5484d" stroke="#1f2544" stroke-width="2"/><rect x="60" y="160" width="30" height="20" fill="#cfd6e0" stroke="#1f2544" stroke-width="2"/><rect x="130" y="160" width="30" height="20" fill="#cfd6e0" stroke="#1f2544" stroke-width="2"/>';
      var x = o.attract ? 300 - 120 * p : 300, em = MAGN[s.object].split(' ')[0];
      if (o.attract && p >= 1) str += '<path d="M165 175 q20 -20 18 -40 M165 185 q30 0 18 -50" fill="none" stroke="#6b7194" stroke-dasharray="3 4" stroke-width="2"/>';
      str += TC(x, 195, em, 40) + TC(300, 236, first(MAGN[s.object]), 15, ' fill="#1f2544" font-weight="700"');
      return str;
    },
    anim: function (svg, s, o, ctx, prev, k, live) { if (o.attract || s.mode === 'poles') animDraw(svg, ctx, 700, live, function (p) { return SIMDEF.magnets.draw(s, o, ctx, ease(p)); }); }
  };

  // ---- floatsink
  var FLN = { apple: '🍎 Apple', cork: '🟤 Cork', stone: '🪨 Stone', coin: '🪙 Coin', duck: '🦆 Rubber duck', key: '🔑 Key', ball: '🔴 Solid rubber ball', boat: '⛵ Clay boat', leaf: '🍃 Leaf', ice: '🧊 Ice cube', egg: '🥚 Egg', grape: '🍇 Grape' };
  SIMDEF.floatsink = {
    names: { object: 'Object', liquid: 'Liquid' },
    vals: { object: FLN, liquid: { water: '💧 Tap water', saltwater: '🧂 Very salty water' } },
    read: function (s, o) { return [['It', o.floats ? 'Floats ⬆' : 'Sinks ⬇']]; },
    tell: function (s, o) {
      var n = lower(FLN[s.object]);
      if (o.floats) return 'The ' + n + ' floats. ' + (s.object === 'boat' ? 'Its hollow shape pushes aside lots of water, which holds it up.' : (s.object === 'egg' || s.object === 'grape') ? 'Salt makes the water denser, so it can hold the ' + n + ' up.' : 'It is lighter than the same amount of water.');
      return 'The ' + n + ' sinks. It is heavier than the same amount of water' + ((s.object === 'egg' || s.object === 'grape') ? ', but very salty water could hold it up.' : s.object === 'ball' ? '. Squashed into a ball, the clay or rubber cannot push aside enough water.' : '.');
    },
    draw: function (s, o, ctx, p) {
      p = p == null ? 1 : p;
      var salt = s.liquid === 'saltwater', str = '<rect width="400" height="260" rx="12" fill="#f4fbff"/>';
      str += '<rect x="70" y="60" width="260" height="180" rx="10" fill="none" stroke="#7aa6c8" stroke-width="5"/>';
      str += '<rect x="73" y="110" width="254" height="127" fill="' + (salt ? '#9fd9c8' : '#a9dcff') + '" opacity=".8"/><path d="M73 110 q32 -6 64 0 t64 0 t64 0 t64 0" fill="none" stroke="#fff" stroke-width="3"/>';
      if (salt) for (var k = 0; k < 14; k++) str += '<rect x="' + (90 + k * 17) + '" y="' + (226 - (k % 3) * 4) + '" width="5" height="5" fill="#fff" opacity=".9" transform="rotate(30 ' + (92 + k * 17) + ' 228)"/>';
      var endY = o.floats ? 118 : 226, y = 40 + (endY - 40) * p, em = FLN[s.object].split(' ')[0];
      str += TC(200, y, em, 46);
      if (p >= 1) str += T(340, o.floats ? 110 : 226, o.floats ? '⬆' : '⬇', 22);
      str += TC(200, 30, first(FLN[s.object]) + ' in ' + (salt ? 'salty water' : 'water'), 15, ' fill="#1f2544" font-weight="700"');
      return str;
    },
    anim: function (svg, s, o, ctx, prev, k, live) { animDraw(svg, ctx, 900, live, function (p) { return SIMDEF.floatsink.draw(s, o, ctx, o.floats ? 1 - Math.pow(1 - p, 3) + Math.sin(p * Math.PI * 3) * 0.03 * (1 - p) : p * p); }); }
  };

  // ---- shadow
  SIMDEF.shadow = {
    names: { distance: 'Torch distance from teddy', lightHeight: 'Torch height' },
    vals: { lightHeight: { low: '⬇ Low', mid: '➡ Middle', high: '⬆ High' } },
    read: function (s, o) { return [['Shadow on the wall', ['', 'tiny', 'small', 'medium', 'big', 'huge'][o.size] + ' (' + o.size + ')'], ['Shadow on the floor', ['', 'short', 'medium', 'long'][o.length]]]; },
    tell: function (s, o) { return 'The torch is ' + s.distance + ' steps away, so the shadow on the wall is ' + ['', 'tiny', 'small', 'medium', 'big', 'huge'][o.size] + ': the closer the light, the bigger the shadow. A ' + (s.lightHeight === 'mid' ? 'middle' : s.lightHeight) + ' torch makes a ' + ['', 'short', 'medium', 'long'][o.length] + ' shadow on the floor.'; },
    draw: function (s, o) {
      var ox = 220, tx = 220 - s.distance * 32, ty = { low: 196, mid: 160, high: 96 }[s.lightHeight];
      var str = '<rect width="400" height="260" rx="12" fill="#2b2f4a"/><rect x="0" y="220" width="400" height="40" fill="#4a4f6e"/><rect x="350" y="20" width="40" height="200" fill="#e9e3d0"/>';
      var sh = o.size * 32;
      str += '<path d="M' + (tx + 14) + ' ' + ty + ' L350 ' + (220 - sh) + ' L350 220 Z" fill="#fff8c4" opacity=".18"/>';
      str += '<rect x="350" y="' + (220 - sh) + '" width="40" height="' + sh + '" fill="#1b1d2e" opacity=".85"/>';
      str += '<path d="M' + (ox + 6) + ' 220 h' + (o.length * 34) + ' l-6 8 h-' + (o.length * 34) + 'z" fill="#1b1d2e" opacity=".8"/>';
      str += TC(ox, 218, '🧸', 46);
      str += '<g transform="translate(' + tx + ' ' + ty + ')"><rect x="-26" y="-9" width="36" height="18" rx="5" fill="#8c96a3"/><path d="M10 -12 h10 v24 h-10z" fill="#ffd95a"/></g>';
      str += '<line x1="' + tx + '" y1="236" x2="' + ox + '" y2="236" stroke="#ffd95a" stroke-width="2" stroke-dasharray="4 4"/>' + TC((tx + ox) / 2, 252, s.distance + ' steps', 13, ' fill="#ffd95a"');
      return str;
    }
  };

  // ---- sound
  function pitchHz(p) { return 196 * Math.pow(2, (p - 1) / 4); }
  SIMDEF.sound = {
    names: { length: 'String length', tension: 'How tight', strength: 'How hard you pluck' },
    vals: { strength: { 1: '🤏 Gently', 2: '👌 Medium', 3: '💪 Hard' } },
    read: function (s, o) { return [['Pitch', (o.pitch >= 7 ? 'high' : o.pitch <= 3 ? 'low' : 'middle') + ' (' + o.pitch + ')'], ['Loudness', ['', 'quiet', 'medium', 'loud'][o.loud]]]; },
    tell: function (s, o) { return 'This string plays a ' + (o.pitch >= 7 ? 'high' : o.pitch <= 3 ? 'low' : 'middle') + ' note. Shorter or tighter strings vibrate faster, which makes a higher pitch. Plucking harder makes bigger vibrations, so the sound is louder.'; },
    draw: function (s, o, ctx, p) {
      p = p == null ? 1 : p;
      var L = 80 + s.length * 50, x0 = 200 - L / 2, x1 = 200 + L / 2, amp = s.strength * 7 * (1 - p), waves = o.pitch, str = '<rect width="400" height="260" rx="12" fill="#fff8ee"/>';
      str += '<rect x="20" y="70" width="360" height="40" rx="12" fill="#c8955a" stroke="#7a5630" stroke-width="3"/>';
      str += '<circle cx="' + x0 + '" cy="90" r="8" fill="#5b4630"/><g transform="rotate(' + s.tension * 25 + ' ' + x1 + ' 90)"><rect x="' + (x1 - 4) + '" y="72" width="8" height="36" rx="3" fill="#5b4630"/></g>';
      var d = 'M' + x0 + ' 90';
      for (var k = 1; k <= 40; k++) { var xx = x0 + L * k / 40; d += ' L' + round(xx, 1) + ' ' + round(90 + Math.sin(k / 40 * Math.PI) * amp * Math.cos(p * 40), 1); }
      str += '<path d="' + d + '" fill="none" stroke="#e0a106" stroke-width="' + (1.5 + s.tension * 0.5) + '"/>';
      var wd = 'M20 190';
      for (var j = 0; j <= 120; j++) { var wx = 20 + j * 3; wd += ' L' + wx + ' ' + round(190 - Math.sin(j / 120 * waves * 2 * Math.PI) * o.loud * 14, 1); }
      str += '<path d="' + wd + '" fill="none" stroke="#5b6cff" stroke-width="3"/>' + T(20, 150, 'sound wave', 13, ' fill="#6b7194"') + T(20, 248, 'more waves = higher pitch, taller waves = louder', 12, ' fill="#6b7194"');
      return str;
    },
    anim: function (svg, s, o, ctx, prev, k, live) { animDraw(svg, ctx, 1000, live, function (p) { return SIMDEF.sound.draw(s, o, ctx, p); }); },
    onChange: function (s, o, ctx) { tone(ctx, pitchHz(o.pitch), 0.9, 0.05 + o.loud * 0.06, 'triangle'); },
    extra: function (Pn, scene, ctx) { scene.appendChild(btn('🎵 Pluck', 'cma-chip pluck', function () { var o = CM.simOut('sound', Pn.st); tone(ctx, pitchHz(o.pitch), 0.9, 0.05 + o.loud * 0.06, 'triangle'); Pn.render('strength'); })); }
  };

  // ---- plant
  SIMDEF.plant = {
    names: { water: 'Water each day', light: 'Light' },
    vals: { water: { 0: '🚫 None', 1: '💧 A little', 2: '💧💧 Just right', 3: '🌊 Too much' }, light: { 0: '🌑 Dark', 1: '🌥️ Dim', 2: '⛅ Bright', 3: '☀️ Sunny' } },
    read: function (s, o) { return [['Health', ['wilted', 'weak', 'OK', 'strong'][o.health]], ['Height', o.height + ' cm'], ['Leaves', o.pale ? 'pale yellow' : o.health ? 'green' : 'brown']]; },
    tell: function (s, o) {
      if (o.health === 3) return 'With the right amount of water and plenty of light, the plant grows tall, green and strong.';
      if (o.pale && s.water) return 'In the dark the plant grows tall and pale, stretching to find light. It cannot make food without light.';
      if (!s.water) return 'Without water the plant wilts and dries out.';
      if (s.water === 3) return 'Too much water drowns the roots, so the plant is weak.';
      if (s.light < 2) return 'With only a little light, the plant grows slowly.';
      return 'A little water keeps it alive, but it needs just the right amount to grow strong.';
    },
    draw: function (s, o, ctx, p) {
      p = p == null ? 1 : p;
      var sky = ['#2b2f4a', '#9aa7bd', '#bfe3ff', '#8fd3ff'][s.light], soil = ['#c9a27a', '#8a6a3c', '#5b4026', '#3d2b1a'][s.water];
      var hgt = (6 + o.height * 8) * (0.25 + 0.75 * p), droop = o.health <= 1 ? 35 : o.health === 2 ? 12 : 0;
      var leaf = o.pale ? '#e8e27a' : o.health === 0 ? '#a37b4f' : o.health === 1 ? '#8fbf6a' : '#2fbf71';
      var str = '<rect width="400" height="260" rx="12" fill="' + sky + '"/>';
      str += s.light ? TC(340, 60, s.light === 1 ? '🌥️' : s.light === 2 ? '⛅' : '☀️', 46) : TC(340, 60, '🌙', 40);
      str += '<path d="M150 190 h100 l-12 60 h-76z" fill="#d9734e" stroke="#a24f31" stroke-width="3"/><rect x="146" y="182" width="108" height="14" rx="4" fill="#e88a62"/>';
      str += '<ellipse cx="200" cy="190" rx="48" ry="7" fill="' + soil + '"/>';
      if (s.water === 3) str += '<ellipse cx="200" cy="189" rx="40" ry="4" fill="#5bb3ff" opacity=".8"/>';
      if (s.water === 0) str += '<path d="M176 189 l6 -3 l4 3 M210 190 l6 -3" stroke="#8a6a3c" stroke-width="1.5" fill="none"/>';
      var top = 186 - hgt;
      str += '<path d="M200 186 Q' + (200 + droop * 0.4) + ' ' + round(186 - hgt / 2, 1) + ' ' + round(200 + droop * 0.6, 1) + ' ' + round(top, 1) + '" fill="none" stroke="' + leaf + '" stroke-width="5" stroke-linecap="round"/>';
      var nl = Math.max(1, Math.min(5, Math.round(hgt / 26)));
      for (var k = 1; k <= nl; k++) {
        var ly = 186 - hgt * k / (nl + 0.4), lx = 200 + droop * 0.6 * (k / nl), side = k % 2 ? 1 : -1;
        str += '<ellipse cx="' + round(lx + side * 16, 1) + '" cy="' + round(ly + droop * 0.25, 1) + '" rx="16" ry="7" fill="' + leaf + '" transform="rotate(' + (side * (droop - 20)) + ' ' + round(lx + side * 16, 1) + ' ' + round(ly, 1) + ')"/>';
      }
      if (s.water && s.light) for (var w = 0; w < s.water; w++) str += TC(110 + w * 18, 170, '💧', 16);
      str += T(14, 26, '📅 Day ' + Math.max(1, Math.round(p * 14)), 16, ' fill="' + (s.light ? '#1f2544' : '#fff') + '" font-weight="800"');
      return str;
    },
    anim: function (svg, s, o, ctx, prev, k, live) { animDraw(svg, ctx, 1500, live, function (p) { return SIMDEF.plant.draw(s, o, ctx, p); }); }
  };

  // ---- states of matter
  var SUBN = { water: '💧 Water', chocolate: '🍫 Chocolate', butter: '🧈 Butter', wax: '🕯️ Wax' }, SUBC = { water: '#7cc8ff', chocolate: '#7b4a2a', butter: '#ffe27a', wax: '#f4efe6' };
  SIMDEF.states = {
    names: { substance: 'Material', temp: 'Temperature' },
    vals: { substance: SUBN },
    fmt: { temp: function (v) { return v + ' °C'; } },
    big: { temp: 10 },
    read: function (s, o) { return [['State', { solid: '🧊 Solid', liquid: '💧 Liquid', gas: '♨️ Gas' }[o.state]], ['Temperature', s.temp + ' °C']]; },
    tell: function (s, o) {
      var n = lower(SUBN[s.substance]), m = CM.MELT[s.substance];
      var base = 'At ' + s.temp + ' °C the ' + n + ' is a ' + o.state + (s.substance === 'water' && o.state === 'solid' ? ': ice.' : s.substance === 'water' && o.state === 'gas' ? ': steam (water vapour).' : '.');
      return base + ' ' + (s.substance === 'water' ? 'Water freezes and melts at 0 °C and boils at 100 °C.' : 'It melts at about ' + m[0] + ' °C.');
    },
    draw: function (s, o) {
      var str = '<rect width="400" height="260" rx="12" fill="' + (s.temp < 0 ? '#e6f4ff' : s.temp > 60 ? '#fff1e6' : '#f7f8fc') + '"/>';
      // thermometer
      var lvl = clamp((s.temp + 30) / 160, 0, 1);
      str += '<rect x="30" y="30" width="22" height="180" rx="11" fill="#fff" stroke="#6b7194" stroke-width="3"/><circle cx="41" cy="220" r="18" fill="#e5484d" stroke="#6b7194" stroke-width="3"/><rect x="36" y="' + round(205 - lvl * 170, 1) + '" width="10" height="' + round(lvl * 170 + 12, 1) + '" fill="#e5484d"/>';
      [-30, 0, 50, 100, 130].forEach(function (t) { var y = 205 - (t + 30) / 160 * 170; str += '<line x1="52" y1="' + round(y, 1) + '" x2="60" y2="' + round(y, 1) + '" stroke="#6b7194" stroke-width="2"/>' + T(63, y + 5, t + '°', 12, ' fill="#6b7194"'); });
      str += TC(41, 252, s.temp + ' °C', 15, ' font-weight="800" fill="#1f2544"');
      // stove / freezer
      if (s.temp > 40) str += TC(250, 248, s.temp > 90 ? '🔥🔥🔥' : '🔥', 26);
      if (s.temp < 0) str += TC(250, 248, '❄️❄️', 22);
      str += '<path d="M170 110 v100 q0 14 14 14 h132 q14 0 14 -14 v-100" fill="none" stroke="#6b7194" stroke-width="5"/><rect x="164" y="104" width="172" height="8" rx="4" fill="#6b7194"/>';
      var c = SUBC[s.substance];
      if (o.state === 'solid') {
        if (s.substance === 'water') str += '<rect x="215" y="152" width="70" height="66" rx="10" fill="#cfeeff" stroke="#7aa6c8" stroke-width="3"/><path d="M228 166 l14 -6" stroke="#fff" stroke-width="4"/>';
        else if (s.substance === 'chocolate') { str += '<rect x="200" y="176" width="100" height="42" rx="4" fill="' + c + '"/>'; for (var k = 1; k < 4; k++) str += '<line x1="' + (200 + k * 25) + '" y1="176" x2="' + (200 + k * 25) + '" y2="218" stroke="#5a3218" stroke-width="2"/>'; }
        else if (s.substance === 'butter') str += '<rect x="210" y="172" width="80" height="46" rx="5" fill="' + c + '" stroke="#d1b040" stroke-width="2"/>';
        else str += '<rect x="232" y="130" width="36" height="88" rx="4" fill="' + c + '" stroke="#cfc6b4" stroke-width="2"/><line x1="250" y1="130" x2="250" y2="118" stroke="#1f2544" stroke-width="2"/>';
      } else if (o.state === 'liquid') {
        str += '<path d="M174 184 q38 -8 76 0 t76 0 v26 q0 10 -10 10 h-132 q-10 0 -10 -10z" fill="' + c + '" opacity=".9"/>';
      } else {
        str += '<path d="M174 200 q38 -6 76 0 t76 0 v10 q0 10 -10 10 h-132 q-10 0 -10 -10z" fill="' + c + '" opacity=".9"/>';
        for (var b = 0; b < 6; b++) str += '<circle class="cma-rise" style="animation-delay:-' + (b * 0.35) + 's" cx="' + (190 + b * 24) + '" cy="200" r="' + (4 + b % 3) + '" fill="#fff" stroke="' + c + '"/>';
        str += '<path class="cma-steam" d="M210 100 q-10 -20 0 -40 q10 -20 0 -40 M250 100 q-10 -20 0 -40 q10 -20 0 -40 M290 100 q-10 -20 0 -40 q10 -20 0 -40" fill="none" stroke="#b8c2d6" stroke-width="5" stroke-linecap="round"/>';
      }
      str += TC(250, 92, first(SUBN[s.substance]) + ': ' + o.state, 17, ' font-weight="800" fill="#1f2544"');
      return str;
    }
  };

  // ---- dissolve
  var SOLN = { salt: '🧂 Salt', sugar: '🍬 Sugar', coffee: '☕ Instant coffee', sand: '🏖️ Sand', flour: '🌾 Flour', chalk: '🖍️ Chalk dust', oil: '🫒 Oil', pepper: '⚫ Pepper' };
  var SOLC = { salt: '#ffffff', sugar: '#fff6d6', coffee: '#6b3e1f', sand: '#d9b26b', flour: '#f4f1ea', chalk: '#eeeeee', oil: '#e8c547', pepper: '#333333' };
  SIMDEF.dissolve = {
    names: { solute: 'Add to the water', water: 'Water', stir: 'Stir' },
    vals: { solute: SOLN, water: { cold: '❄️ Cold', warm: '♨️ Warm' }, stir: { 'false': '✋ No stirring', 'true': '🥄 Stir' } },
    read: function (s, o) { return [['Dissolves?', o.dissolves ? 'Yes ✔' : 'No ✖'], ['Speed', ['—', 'slow', 'faster', 'fastest'][o.speed]]]; },
    tell: function (s, o) {
      var n = lower(SOLN[s.solute]);
      if (o.dissolves) return 'The ' + n + ' dissolves: it breaks into pieces too tiny to see and spreads through the water.' + (o.speed === 3 ? ' Warm water and stirring make it fastest.' : o.speed === 1 ? ' Cold, still water makes it slow.' : '');
      if (s.solute === 'oil') return 'Oil does not dissolve. It floats on top as a separate layer.';
      if (s.solute === 'pepper') return 'Pepper does not dissolve. The bits stay whole and float or sink.';
      return 'The ' + n + ' does not dissolve. The grains stay whole and settle at the bottom, even when stirred.';
    },
    draw: function (s, o, ctx, p) {
      p = p == null ? 1 : p;
      var warm = s.water === 'warm', c = SOLC[s.solute], str = '<rect width="400" height="260" rx="12" fill="#f7f9ff"/>';
      str += '<path d="M120 50 l16 190 h128 l16 -190" fill="' + (warm ? '#ffe9d6' : '#dff1ff') + '" stroke="#7aa6c8" stroke-width="5"/>';
      if (s.solute === 'coffee' && o.dissolves) str += '<path d="M124 90 l13 148 h126 l13 -148z" fill="#6b3e1f" opacity="' + round(0.55 * p, 2) + '"/>';
      str += '<path d="M124 90 h152" stroke="#9cc8ea" stroke-width="3"/>';
      if (warm) str += '<path class="cma-steam" d="M170 40 q-8 -14 0 -28 M200 40 q-8 -14 0 -28 M230 40 q-8 -14 0 -28" stroke="#c9cfdd" stroke-width="4" fill="none" stroke-linecap="round"/>';
      else str += T(290, 70, '❄️', 22);
      if (s.stir) str += '<g transform="rotate(' + round(-15 + 30 * Math.sin(p * 12), 1) + ' 200 60)"><rect x="196" y="30" width="8" height="160" rx="4" fill="#b98a55"/><ellipse cx="200" cy="194" rx="12" ry="18" fill="#b98a55"/></g>';
      for (var k = 0; k < 24; k++) {
        var x = 145 + (k * 37) % 110, y0 = 96 + (k * 13) % 40;
        if (o.dissolves) { var op = Math.max(0, 1 - p * (0.6 + o.speed * 0.4) * 1.1); if (op > 0.02) str += '<circle cx="' + x + '" cy="' + round(y0 + p * 60, 1) + '" r="3.2" fill="' + c + '" stroke="#999" stroke-width=".6" opacity="' + round(op, 2) + '"/>'; }
        else if (s.solute === 'oil') str += '<ellipse cx="' + (200 + (k % 6 - 3) * 18) + '" cy="' + round(86 + (1 - p) * 40 * (k % 2), 1) + '" rx="12" ry="4" fill="' + c + '" opacity=".85"/>';
        else if (s.solute === 'pepper' && k % 2) str += '<circle cx="' + x + '" cy="' + round(92 + (1 - p) * 10, 1) + '" r="2.2" fill="' + c + '"/>';
        else str += '<circle cx="' + x + '" cy="' + round(y0 + (226 - (k % 4) * 4 - y0) * p, 1) + '" r="3.4" fill="' + c + '" stroke="#999" stroke-width=".6"/>';
      }
      str += TC(200, 254, first(SOLN[s.solute]) + (o.dissolves ? (p >= 1 ? ' has dissolved' : ' is dissolving…') : ' does not dissolve'), 15, ' font-weight="800" fill="#1f2544"');
      return str;
    },
    anim: function (svg, s, o, ctx, prev, k, live) { animDraw(svg, ctx, o.dissolves ? 2600 / Math.max(1, o.speed) : 1500, live, function (p) { return SIMDEF.dissolve.draw(s, o, ctx, p); }); }
  };

  // ---- day and night
  var CITYN = { Dubai: '🐪 Dubai', London: '💂 London', Delhi: '🛕 Delhi', 'New York': '🗽 New York', Sydney: '🦘 Sydney', Tokyo: '🗻 Tokyo' };
  function hhmm(hr) { var hh = Math.floor(hr), mm = Math.round((hr - hh) * 60); return ('0' + hh).slice(-2) + ':' + ('0' + mm).slice(-2); }
  SIMDEF.daynight = {
    names: { turn: 'Turn the Earth (London time)', city: 'City' },
    vals: { city: CITYN },
    fmt: { turn: function (v) { return hhmm(v); } },
    big: { turn: 6 },
    order: ['city', 'turn'],
    read: function (s, o) { return [['Time in ' + s.city, hhmm(o.hour)], ['In ' + s.city, o.day ? '☀️ Day' : '🌙 Night']]; },
    tell: function (s, o) { return 'In ' + s.city + ' it is ' + hhmm(o.hour) + ', so it is ' + (o.day ? 'daytime: that side of the Earth faces the Sun.' : 'night: that side of the Earth faces away from the Sun.') + ' The Earth spins once every 24 hours.'; },
    draw: function (s, o) {
      var cx = 260, cy = 130, r = 92, phi = (180 + 15 * (o.hour - 12)) * Math.PI / 180;
      var str = '<rect width="400" height="260" rx="12" fill="#11142a"/>';
      for (var k = 0; k < 30; k++) str += '<circle cx="' + ((k * 53) % 400) + '" cy="' + ((k * 37) % 260) + '" r="1.2" fill="#fff" opacity=".6"/>';
      str += '<circle cx="-20" cy="130" r="70" fill="#ffd54a"/><circle cx="-20" cy="130" r="86" fill="#ffd54a" opacity=".25"/>';
      for (var j = 0; j < 5; j++) str += '<line x1="60" y1="' + (60 + j * 35) + '" x2="150" y2="' + (60 + j * 35) + '" stroke="#ffd54a" stroke-width="3" stroke-dasharray="10 8" opacity=".7"/>';
      str += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="#3a86ff"/>';
      var rot = (s.turn * 15) % 360;
      str += '<g transform="rotate(' + (-rot) + ' ' + cx + ' ' + cy + ')"><path d="M' + (cx - 40) + ' ' + (cy - 60) + ' q30 -10 40 10 q10 30 -20 40 q-30 0 -20 -50z M' + (cx + 20) + ' ' + (cy + 10) + ' q40 -10 45 20 q0 30 -30 30 q-20 -20 -15 -50z M' + (cx - 70) + ' ' + (cy + 20) + ' q20 0 25 20 q-10 20 -25 10z" fill="#2fbf71"/></g>';
      str += '<path d="M' + cx + ' ' + (cy - r) + ' A' + r + ' ' + r + ' 0 0 1 ' + cx + ' ' + (cy + r) + ' Z" fill="#05071a" opacity=".55"/>';
      var mx = cx + r * Math.cos(phi), my = cy - r * Math.sin(phi);
      str += '<line x1="' + cx + '" y1="' + cy + '" x2="' + round(mx, 1) + '" y2="' + round(my, 1) + '" stroke="#fff" stroke-width="2" stroke-dasharray="3 4" opacity=".6"/><circle cx="' + round(mx, 1) + '" cy="' + round(my, 1) + '" r="9" fill="#e5484d" stroke="#fff" stroke-width="3"/>';
      str += TC(round(mx + (Math.cos(phi) * 30), 1), round(my - Math.sin(phi) * 26 + 5, 1), CITYN[s.city].split(' ')[0], 22);
      str += T(10, 248, s.city + ' ' + hhmm(o.hour) + (o.day ? ' ☀️' : ' 🌙'), 16, ' fill="#fff" font-weight="800"');
      str += T(300, 20, 'North Pole view', 12, ' fill="#c9cfdd"');
      return str;
    }
  };

  // ---- moon phases
  function moonPath(cx, cy, r, f) {
    if (f < 0.001 || f > 0.999) return '';
    var waxing = f < 0.5, k = Math.cos(2 * Math.PI * f), rx = Math.abs(k) * r;
    var outer = waxing ? 1 : 0, inner = waxing ? (k > 0 ? 0 : 1) : (k > 0 ? 1 : 0);
    return '<path d="M' + cx + ' ' + (cy - r) + ' A' + r + ' ' + r + ' 0 0 ' + outer + ' ' + cx + ' ' + (cy + r) + ' A' + round(rx, 2) + ' ' + r + ' 0 0 ' + inner + ' ' + cx + ' ' + (cy - r) + ' Z" fill="#fff6c9"/>';
  }
  SIMDEF.moon = {
    names: { day: 'Day of the Moon\'s month' },
    fmt: { day: function (v) { return 'Day ' + v; } },
    big: { day: 7 },
    read: function (s, o) { return [['Moon', o.phase]]; },
    tell: function (s, o) {
      var ph = o.phase;
      return 'On day ' + s.day + ' we see a ' + ph + '. ' + (ph === 'new moon' ? 'The Moon is between the Earth and the Sun, so its lit side faces away from us.' : ph === 'full moon' ? 'The Earth is between the Sun and the Moon, so we see the whole sunlit side.' : /waxing/.test(ph) || ph === 'first quarter' ? 'The lit part we can see is growing each night.' : 'The lit part we can see is shrinking each night.') + ' The Moon makes no light: it reflects sunlight.';
    },
    draw: function (s, o) {
      var idx = CM.MOON.indexOf(o.phase), f = idx / 8, str = '<rect width="400" height="260" rx="12" fill="#11142a"/>';
      for (var k = 0; k < 26; k++) str += '<circle cx="' + ((k * 61) % 400) + '" cy="' + ((k * 43) % 260) + '" r="1.1" fill="#fff" opacity=".55"/>';
      str += '<rect x="0" y="0" width="10" height="260" fill="#ffd54a" opacity=".8"/>' + T(14, 20, '☀️ Sunlight', 12, ' fill="#ffd54a"');
      for (var j = 0; j < 4; j++) str += '<line x1="14" y1="' + (60 + j * 50) + '" x2="40" y2="' + (60 + j * 50) + '" stroke="#ffd54a" stroke-width="2"/>';
      var ex = 120, ey = 130, orb = 70, ang = Math.PI + f * 2 * Math.PI, mx = ex + orb * Math.cos(ang), my = ey - orb * Math.sin(ang);
      str += '<circle cx="' + ex + '" cy="' + ey + '" r="' + orb + '" fill="none" stroke="#5a6080" stroke-dasharray="4 5"/>';
      str += '<circle cx="' + ex + '" cy="' + ey + '" r="22" fill="#3a86ff"/><path d="M' + ex + ' ' + (ey - 22) + ' A22 22 0 0 1 ' + ex + ' ' + (ey + 22) + ' Z" fill="#05071a" opacity=".5"/>' + TC(ex, ey + 44, 'Earth', 12, ' fill="#c9cfdd"');
      str += '<circle cx="' + round(mx, 1) + '" cy="' + round(my, 1) + '" r="12" fill="#3b3f58"/><path d="M' + round(mx, 1) + ' ' + round(my - 12, 1) + ' A12 12 0 0 0 ' + round(mx, 1) + ' ' + round(my + 12, 1) + ' Z" fill="#fff6c9"/>';
      str += '<circle cx="305" cy="120" r="64" fill="#2c3048"/>' + moonPath(305, 120, 64, f) + '<circle cx="305" cy="120" r="64" fill="none" stroke="#5a6080" stroke-width="2"/>';
      str += TC(305, 210, 'What we see', 13, ' fill="#c9cfdd"') + TC(305, 236, o.phase, 18, ' fill="#fff" font-weight="800"');
      return str;
    }
  };

  // ---- seasons
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var SEASON_EM = { winter: '❄️', spring: '🌸', summer: '☀️', autumn: '🍂' }, PLACEN = { London: '💂 London', Sydney: '🦘 Sydney', Dubai: '🐪 Dubai' };
  SIMDEF.seasons = {
    names: { month: 'Month', place: 'Place' },
    vals: { place: PLACEN },
    fmt: { month: function (v) { return MONTHS[v - 1]; } },
    order: ['place', 'month'],
    read: function (s, o) { return [['Season', SEASON_EM[o.season] + ' ' + o.season], ['Daylight', o.daylight + ' hours']]; },
    tell: function (s, o) {
      var why = s.place === 'Sydney' ? 'Sydney is in the southern half of the Earth, so its seasons are the other way round from London.' : s.place === 'Dubai' ? 'Dubai is closer to the equator, so its day length changes less through the year.' : o.season === 'summer' ? 'In summer our half of the Earth leans towards the Sun, so days are long.' : o.season === 'winter' ? 'In winter our half of the Earth leans away from the Sun, so days are short.' : 'In spring and autumn day and night are closer to equal.';
      return 'In ' + MONTHS[s.month - 1] + ', ' + s.place + ' has ' + o.season + ' with about ' + o.daylight + ' hours of daylight. ' + why;
    },
    draw: function (s, o) {
      var th = (180 + (s.month - 6.5) * 30) * Math.PI / 180, ex = 200 + 150 * Math.cos(th), ey = 110 - 60 * Math.sin(th), str = '<rect width="400" height="260" rx="12" fill="#11142a"/>';
      str += '<ellipse cx="200" cy="110" rx="150" ry="60" fill="none" stroke="#5a6080" stroke-dasharray="4 5"/>';
      str += '<circle cx="200" cy="110" r="28" fill="#ffd54a"/><circle cx="200" cy="110" r="38" fill="#ffd54a" opacity=".25"/>';
      var sunSide = ex > 200 ? -1 : 1, r = 22;
      str += '<circle cx="' + round(ex, 1) + '" cy="' + round(ey, 1) + '" r="' + r + '" fill="#3a86ff"/>';
      str += '<path d="M' + round(ex, 1) + ' ' + round(ey - r, 1) + ' A' + r + ' ' + r + ' 0 0 ' + (sunSide > 0 ? 0 : 1) + ' ' + round(ex, 1) + ' ' + round(ey + r, 1) + ' Z" fill="#05071a" opacity=".5"/>';
      var tilt = 23.4 * Math.PI / 180, ax = Math.sin(tilt) * 34, ay = Math.cos(tilt) * 34;
      str += '<line x1="' + round(ex - ax, 1) + '" y1="' + round(ey + ay, 1) + '" x2="' + round(ex + ax, 1) + '" y2="' + round(ey - ay, 1) + '" stroke="#fff" stroke-width="2"/>' + T(ex + ax + 2, ey - ay - 2, 'N', 12, ' fill="#fff"');
      var lat = { London: 51.5, Dubai: 25.2, Sydney: -33.9 }[s.place] * Math.PI / 180, px = ex + Math.sin(lat) * r * Math.sin(tilt) + Math.cos(lat) * 0, py = ey - Math.sin(lat) * r;
      str += '<circle cx="' + round(px + ax * Math.sin(lat) * 0.3, 1) + '" cy="' + round(py, 1) + '" r="5" fill="#e5484d" stroke="#fff" stroke-width="2"/>';
      str += TC(ex, ey + 42, SEASON_EM[o.season] + ' ' + s.place, 15, ' fill="#fff" font-weight="800"');
      // daylight bar: 24 hours, lit part centred on noon
      var x0 = 40, w = 320, dl = o.daylight;
      str += '<rect x="' + x0 + '" y="210" width="' + w + '" height="22" rx="8" fill="#2c3048"/><rect x="' + round(x0 + w * (12 - dl / 2) / 24, 1) + '" y="210" width="' + round(w * dl / 24, 1) + '" height="22" rx="6" fill="#ffd54a"/>';
      str += T(x0, 250, '🌙 midnight', 11, ' fill="#c9cfdd"') + TC(200, 250, '☀️ noon', 11, ' fill="#c9cfdd"') + T(x0 + w - 60, 250, 'midnight 🌙', 11, ' fill="#c9cfdd"') + TC(200, 204, dl + ' hours of daylight in ' + MONTHS[s.month - 1], 13, ' fill="#fff"');
      return str;
    }
  };

  // ---- lever / seesaw
  function leverAngle(o) { return o.tilt === 'left' ? -9 : o.tilt === 'right' ? 9 : 0; }
  SIMDEF.lever = {
    names: { leftWeight: 'Left: weights', leftPos: 'Left: distance from middle', rightWeight: 'Right: weights', rightPos: 'Right: distance from middle' },
    order: ['leftWeight', 'leftPos', 'rightWeight', 'rightPos'],
    read: function (s, o) { return [['Left turning', s.leftWeight + ' × ' + s.leftPos + ' = ' + s.leftWeight * s.leftPos], ['Right turning', s.rightWeight + ' × ' + s.rightPos + ' = ' + s.rightWeight * s.rightPos], ['Seesaw', o.balanced ? '⚖️ Level' : 'tips ' + o.tilt]]; },
    tell: function (s, o) { return o.balanced ? 'Balanced! ' + s.leftWeight + ' × ' + s.leftPos + ' = ' + s.rightWeight + ' × ' + s.rightPos + '. A small weight far from the middle can balance a big weight close in.' : 'It tips ' + o.tilt + ': that side has more turning effect (weight × distance).'; },
    draw: function (s, o, ctx, p, prev) {
      var ang = p && p.v != null ? p.v : leverAngle(o), str = '<rect width="400" height="260" rx="12" fill="#eefaf0"/><rect y="226" width="400" height="34" fill="#9bd39f"/>';
      str += '<path d="M200 170 l-26 56 h52z" fill="#8a6a3c"/>';
      str += '<g transform="rotate(' + round(ang, 2) + ' 200 166)"><rect x="30" y="160" width="340" height="12" rx="6" fill="#c8955a" stroke="#7a5630" stroke-width="2"/>';
      for (var k = 1; k <= 4; k++) { str += TC(200 - k * 40, 186, String(k), 11, ' fill="#7a5630"') + TC(200 + k * 40, 186, String(k), 11, ' fill="#7a5630"'); }
      function stack(x, n, col) { var t = ''; for (var j = 0; j < n; j++) t += '<rect x="' + (x - 15) + '" y="' + (138 - j * 22) + '" width="30" height="20" rx="4" fill="' + col + '" stroke="#1f2544" stroke-width="1.5"/>'; return t; }
      str += stack(200 - s.leftPos * 40, s.leftWeight, '#4f8cff') + stack(200 + s.rightPos * 40, s.rightWeight, '#ff8a3d') + '</g>';
      str += '<circle cx="200" cy="166" r="6" fill="#ffd95a" stroke="#5b4630" stroke-width="2"/>';
      if (o.balanced) str += TC(200, 30, '⚖️ Balanced!', 18, ' font-weight="800" fill="#22a35a"');
      return str;
    },
    anim: function (svg, s, o, ctx, prev, k, live) {
      var a0 = leverAngle(CM.simOut('lever', prev)), a1 = leverAngle(o);
      if (a0 === a1) return;
      animDraw(svg, ctx, 600, live, function (p) { return SIMDEF.lever.draw(s, o, ctx, { v: p >= 1 ? a1 : a0 + (a1 - a0) * ease(p) }); });
    }
  };

  // ---- heart
  var ACTN = { sleep: '😴 Sleep', sit: '🪑 Sit', walk: '🚶 Walk', dance: '💃 Dance', run: '🏃 Run' };
  SIMDEF.heart = {
    names: { activity: 'What are you doing?' },
    vals: { activity: ACTN },
    read: function (s, o) { return [['Heart', o.bpm + ' beats a minute'], ['Breathing', o.breaths + ' breaths a minute']]; },
    tell: function (s, o) { return 'When you ' + s.activity + ', your heart beats about ' + o.bpm + ' times a minute and you take about ' + o.breaths + ' breaths.' + (o.bpm >= 130 ? ' Busy muscles need more oxygen, so the heart pumps faster and you breathe faster.' : o.bpm <= 85 ? ' Resting muscles need less oxygen, so the heart can slow down.' : ''); },
    draw: function (s, o) {
      var str = '<rect width="400" height="260" rx="12" fill="#fff5f5"/>';
      str += '<g class="cma-beat" style="animation-duration:' + round(60 / o.bpm, 3) + 's;transform-origin:130px 120px"><path d="M130 190 C40 130 70 50 130 90 C190 50 220 130 130 190Z" fill="#e5484d" stroke="#a82f33" stroke-width="4"/><path d="M100 90 q-14 10 -10 30" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round" opacity=".5"/></g>';
      str += '<g class="cma-lungs" style="animation-duration:' + round(60 / o.breaths, 3) + 's;transform-origin:300px 110px"><ellipse cx="275" cy="115" rx="26" ry="44" fill="#ff9fb2"/><ellipse cx="325" cy="115" rx="26" ry="44" fill="#ff9fb2"/><path d="M300 60 v40 M300 100 l-18 14 M300 100 l18 14" stroke="#c45c74" stroke-width="5" fill="none" stroke-linecap="round"/></g>';
      str += TC(130, 234, '♥ ' + o.bpm + ' a minute', 18, ' font-weight="800" fill="#a82f33"') + TC(300, 200, '🌬️ ' + o.breaths + ' a minute', 15, ' font-weight="700" fill="#c45c74"');
      str += TC(300, 248, ACTN[s.activity].split(' ')[0], 34);
      return str;
    }
  };

  // ---- germs
  function hand(x, flip) {
    var sx = flip ? -1 : 1;
    return '<g transform="translate(' + x + ' 150) scale(' + sx + ' 1)"><path d="M-40 60 v-60 q0 -10 10 -10 v-40 q0 -10 9 -10 q9 0 9 10 v30 v-45 q0 -10 9 -10 q9 0 9 10 v45 v-38 q0 -10 9 -10 q9 0 9 10 v40 v-28 q0 -9 8 -9 q8 0 8 9 v60 q0 30 -30 40 h-20 q-20 -2 -30 -20z" fill="#f3c9a5" stroke="#c98d64" stroke-width="3"/><path d="M-40 10 q-22 -18 -30 -6 q4 16 30 36" fill="#f3c9a5" stroke="#c98d64" stroke-width="3"/></g>';
  }
  SIMDEF.germs = {
    names: { water: 'Water', soap: 'Soap', seconds: 'Scrub for' },
    vals: { water: { 'false': '🚫 No water', 'true': '🚿 Water' }, soap: { 'false': '🚫 No soap', 'true': '🧼 Soap' } },
    fmt: { seconds: function (v) { return v + ' seconds'; } },
    big: { seconds: 5 },
    read: function (s, o) { return [['Germs left', o.germsLeft + '%'], ['Clean?', o.clean ? '✨ Yes!' : 'Not yet']]; },
    tell: function (s, o) { return o.clean ? 'Soap, water and 20 seconds of scrubbing wash the germs away. That is about two rounds of Happy Birthday!' : !s.water ? 'Without water the germs stay put.' : !s.soap ? 'Water alone leaves lots of germs behind: soap lifts them off your skin.' : 'Scrub for longer: about 20 seconds.'; },
    draw: function (s, o) {
      var str = '<rect width="400" height="260" rx="12" fill="#f2fbff"/>' + hand(150, false) + hand(250, true);
      var n = Math.round(o.germsLeft / 100 * 34);
      for (var k = 0; k < n; k++) { var x = 120 + ((k * 47) % 160), y = 100 + ((k * 29) % 100); str += '<g><circle cx="' + x + '" cy="' + y + '" r="6" fill="#43a047"/><circle cx="' + (x - 2) + '" cy="' + (y - 1) + '" r="1.3" fill="#fff"/><circle cx="' + (x + 2) + '" cy="' + (y - 1) + '" r="1.3" fill="#fff"/><path d="M' + (x - 6) + ' ' + y + ' l-4 -3 M' + (x + 6) + ' ' + y + ' l4 -3" stroke="#43a047" stroke-width="1.5"/></g>'; }
      if (s.water) for (var w = 0; w < 7; w++) str += '<path class="cma-drip" style="animation-delay:-' + w * 0.2 + 's" d="M' + (150 + w * 16) + ' 20 q-4 8 0 12 q4 -4 0 -12z" fill="#5bb3ff"/>';
      if (s.soap) for (var b = 0; b < 9; b++) str += '<circle cx="' + (130 + (b * 31) % 140) + '" cy="' + (120 + (b * 17) % 70) + '" r="' + (5 + b % 4) + '" fill="#fff" stroke="#9cc8ea" opacity=".85"/>';
      var fr = s.seconds / 30;
      str += '<circle cx="355" cy="45" r="26" fill="#fff" stroke="#c9cfdd" stroke-width="4"/>';
      if (fr > 0) str += '<path d="M355 45 L355 19 A26 26 0 ' + (fr > 0.5 ? 1 : 0) + ' 1 ' + round(355 + 26 * Math.sin(fr * 2 * Math.PI), 1) + ' ' + round(45 - 26 * Math.cos(fr * 2 * Math.PI), 1) + ' Z" fill="' + (s.seconds >= 20 ? '#22a35a' : '#ffb020') + '"/>';
      str += TC(355, 90, s.seconds + ' s', 14, ' font-weight="800" fill="#1f2544"');
      if (o.clean) str += TC(200, 40, '✨ Clean! ✨', 22, ' font-weight="800" fill="#22a35a"');
      return str;
    }
  };

  // ---- colours
  var COLN = { red: '🔴 Red', yellow: '🟡 Yellow', blue: '🔵 Blue', green: '🟢 Green' };
  var COLHEX = { red: '#e53935', yellow: '#fdd835', blue: '#1e88e5', green: '#43a047', orange: '#fb8c00', purple: '#8e24aa', brown: '#795548', 'yellow-green': '#9ccc65', teal: '#00897b', cyan: '#00e5ff', magenta: '#ff2bd6', white: '#ffffff' };
  SIMDEF.colours = {
    names: { mode: 'Mix with', c1: 'First colour', c2: 'Second colour' },
    vals: { mode: { paint: '🎨 Paint', light: '🔦 Light' }, c1: COLN, c2: COLN },
    read: function (s, o) { return [['You get', o.mix]]; },
    tell: function (s, o) { return s.c1 === s.c2 ? 'The same colour twice stays ' + o.mix + '.' : s.mode === 'paint' ? s.c1 + ' and ' + s.c2 + ' paint make ' + o.mix + '. Mixing paints soaks up more light, so the colour gets darker.' : s.c1 + ' and ' + s.c2 + ' light make ' + o.mix + '. Mixing light adds colours together, so it gets brighter.'; },
    draw: function (s, o) {
      var id = 'cmacl' + (++uid), c1 = COLHEX[s.c1], c2 = COLHEX[s.c2], m = COLHEX[o.mix] || '#999';
      if (s.mode === 'light') {
        return '<rect width="400" height="260" rx="12" fill="#0c0d18"/><defs><clipPath id="' + id + '"><circle cx="170" cy="120" r="85"/></clipPath></defs>' +
          '<circle cx="170" cy="120" r="85" fill="' + c1 + '" opacity=".95"/><circle cx="240" cy="120" r="85" fill="' + c2 + '" opacity=".95"/><circle cx="240" cy="120" r="85" fill="' + m + '" clip-path="url(#' + id + ')"/>' +
          TC(60, 245, '🔦', 26) + TC(340, 245, '🔦', 26) + TC(205, 245, s.c1 + ' + ' + s.c2 + ' light = ' + o.mix, 15, ' fill="#fff" font-weight="800"');
      }
      return '<rect width="400" height="260" rx="12" fill="#fffaf0"/>' +
        '<ellipse cx="80" cy="90" rx="50" ry="34" fill="' + c1 + '" stroke="#1f2544" stroke-width="2"/><ellipse cx="80" cy="190" rx="50" ry="34" fill="' + c2 + '" stroke="#1f2544" stroke-width="2"/>' +
        TC(160, 145, '➜', 34, ' fill="#6b7194"') + '<path d="M230 80 q60 -30 110 10 q30 40 -10 90 q-50 40 -100 0 q-40 -50 0 -100z" fill="' + m + '" stroke="#1f2544" stroke-width="2"/>' +
        '<rect x="330" y="20" width="10" height="70" rx="4" fill="#b98a55" transform="rotate(30 335 55)"/><path d="M318 82 q8 14 16 6" fill="' + m + '"/>' + TC(285, 245, s.c1 + ' + ' + s.c2 + ' paint = ' + o.mix, 15, ' fill="#1f2544" font-weight="800"');
    }
  };

  // ---- indicator (red-cabbage juice)
  var LIQN = { lemon: '🍋 Lemon juice', vinegar: '🫙 Vinegar', cola: '🥤 Cola', water: '💧 Water', milk: '🥛 Milk', soap: '🧼 Soapy water', bakingsoda: '🧁 Baking soda', toothpaste: '🪥 Toothpaste' };
  var INDC = { red: '#e53950', pink: '#ff6fa8', purple: '#8e44ad', blue: '#3b6fd8', green: '#3fae5a' };
  SIMDEF.indicator = {
    names: { liquid: 'Test this' },
    vals: { liquid: LIQN },
    read: function (s, o) { return [['Cabbage juice turns', o.colour], ['So it is', o.kind === 'base' ? 'a base (alkali)' : o.kind === 'acid' ? 'an acid' : 'neutral']]; },
    tell: function (s, o) { return 'Red-cabbage juice turns ' + o.colour + ' with ' + lower(LIQN[s.liquid]) + ', so it is ' + (o.kind === 'acid' ? 'an acid. Acids taste sour, like lemons.' : o.kind === 'base' ? 'a base, also called an alkali. Many cleaning things are bases.' : 'neutral: not an acid and not a base.'); },
    draw: function (s, o) {
      var c = INDC[o.colour] || '#8e44ad', str = '<rect width="400" height="260" rx="12" fill="#f7f8fc"/>';
      str += '<path d="M150 50 v130 q0 30 30 30 h40 q30 0 30 -30 v-130" fill="#fff" stroke="#7aa6c8" stroke-width="5"/><path d="M153 100 h94 v80 q0 27 -27 27 h-40 q-27 0 -27 -27z" fill="' + c + '"/>';
      str += TC(100, 80, '🥬', 40) + TC(100, 112, 'cabbage juice', 12, ' fill="#6b7194"') + TC(310, 80, LIQN[s.liquid].split(' ')[0], 40) + TC(310, 112, first(LIQN[s.liquid]), 12, ' fill="#6b7194"');
      var gid = 'cmaph' + (++uid);
      str += '<defs><linearGradient id="' + gid + '"><stop offset="0" stop-color="#e53950"/><stop offset=".25" stop-color="#ff6fa8"/><stop offset=".5" stop-color="#8e44ad"/><stop offset=".75" stop-color="#3b6fd8"/><stop offset="1" stop-color="#3fae5a"/></linearGradient></defs>';
      str += '<rect x="40" y="222" width="320" height="16" rx="8" fill="url(#' + gid + ')"/>' + T(40, 254, 'acid', 12, ' fill="#1f2544"') + TC(200, 254, 'neutral', 12, ' fill="#1f2544"') + T(330, 254, 'base', 12, ' fill="#1f2544"');
      var px = { red: 50, pink: 110, purple: 200, blue: 280, green: 345 }[o.colour] || 200;
      str += '<path d="M' + px + ' 218 l-8 -12 h16z" fill="#1f2544"/>';
      return str;
    }
  };

  // ---- parachute
  SIMDEF.parachute = {
    names: { size: 'Parachute size', mass: 'Load' },
    vals: { mass: { 1: '🧸 Light', 2: '🧸🧸 Medium', 3: '🧸🧸🧸 Heavy' } },
    read: function (s, o) { return [['Time to land', fmtNum(o.time) + ' seconds']]; },
    tell: function (s, o) { return 'It took ' + fmtNum(o.time) + ' seconds to land. A bigger parachute traps more air, so air resistance slows it down more. A heavier load falls faster.'; },
    draw: function (s, o, ctx, p) {
      p = p == null ? 1 : p;
      var y = 40 + 170 * p, w = 24 + s.size * 16, str = '<rect width="400" height="260" rx="12" fill="#cfeaff"/><rect y="230" width="400" height="30" fill="#8fd18f"/>';
      str += '<circle cx="60" cy="50" r="16" fill="#fff"/><circle cx="76" cy="46" r="20" fill="#fff"/><circle cx="96" cy="52" r="14" fill="#fff"/>';
      str += '<path d="M' + (200 - w) + ' ' + round(y - 40, 1) + ' q' + w + ' -' + (22 + s.size * 4) + ' ' + (2 * w) + ' 0 z" fill="#ff5c8a" stroke="#c43b74" stroke-width="2"/>';
      str += '<line x1="' + (200 - w) + '" y1="' + round(y - 40, 1) + '" x2="192" y2="' + round(y - 4, 1) + '" stroke="#6b7194"/><line x1="' + (200 + w) + '" y1="' + round(y - 40, 1) + '" x2="208" y2="' + round(y - 4, 1) + '" stroke="#6b7194"/>';
      for (var k = 0; k < s.mass; k++) str += '<rect x="' + (189 + (k - (s.mass - 1) / 2) * 12) + '" y="' + round(y - 4 + k % 2 * 0, 1) + '" width="22" height="18" rx="4" fill="#c8955a" stroke="#7a5630" stroke-width="1.5"/>';
      str += '<circle cx="345" cy="45" r="28" fill="#fff" stroke="#1f2544" stroke-width="3"/><line x1="345" y1="45" x2="' + round(345 + 20 * Math.sin(p * o.time / 10 * 2 * Math.PI), 1) + '" y2="' + round(45 - 20 * Math.cos(p * o.time / 10 * 2 * Math.PI), 1) + '" stroke="#e5484d" stroke-width="3"/>';
      str += TC(345, 95, fmtNum(round(o.time * p, 1)) + ' s', 16, ' font-weight="800" fill="#1f2544"');
      return str;
    },
    anim: function (svg, s, o, ctx, prev, k, live) { animDraw(svg, ctx, o.time * 600, live, function (p) { return SIMDEF.parachute.draw(s, o, ctx, p); }); }
  };

  // ---- spring
  SIMDEF.spring = {
    names: { mass: 'Weights hanging' },
    read: function (s, o) { return [['Stretch', o.stretch + ' cm']]; },
    tell: function (s, o) { return s.mass ? plural(s.mass, 'weight') + ' stretch the spring ' + o.stretch + ' cm. Each weight adds 2 cm, so the stretch grows evenly with the pull.' : 'With no weight the spring rests at its normal length.'; },
    draw: function (s, o, ctx, p) {
      var st2 = p && p.v != null ? p.v : o.stretch, base = 80, len = base + st2 * 8, str = '<rect width="400" height="260" rx="12" fill="#f7f8fc"/><rect x="100" y="16" width="200" height="14" rx="4" fill="#8c96a3"/>';
      var d = 'M200 30', coils = 10;
      for (var k = 0; k < coils * 2; k++) d += ' L' + (k % 2 ? 214 : 186) + ' ' + round(30 + 8 + (k + 0.5) * (len - 16) / (coils * 2), 1);
      d += ' L200 ' + round(30 + len, 1);
      str += '<path d="' + d + '" fill="none" stroke="#5b6cff" stroke-width="4" stroke-linejoin="round"/>';
      var by = 30 + len;
      str += '<line x1="200" y1="' + round(by, 1) + '" x2="200" y2="' + round(by + 8, 1) + '" stroke="#1f2544" stroke-width="3"/>';
      for (var j = 0; j < s.mass; j++) str += '<rect x="182" y="' + round(by + 8 + j * 20, 1) + '" width="36" height="18" rx="4" fill="#ffb020" stroke="#1f2544" stroke-width="1.5"/>';
      // ruler from the rest position
      str += '<rect x="250" y="' + (30 + base) + '" width="34" height="' + 100 + '" fill="#ffe8a3" stroke="#c9a227" stroke-width="2"/>';
      for (var c = 0; c <= 12; c += 2) str += '<line x1="250" y1="' + (30 + base + c * 8) + '" x2="' + (c % 4 ? 258 : 264) + '" y2="' + (30 + base + c * 8) + '" stroke="#1f2544" stroke-width="1.5"/>' + (c % 4 === 0 ? T(266, 34 + base + c * 8, String(c), 11, ' fill="#1f2544"') : '');
      str += '<line x1="214" y1="' + round(by, 1) + '" x2="250" y2="' + round(by, 1) + '" stroke="#e5484d" stroke-width="2" stroke-dasharray="4 3"/>' + T(290, round(by + 5, 1), o.stretch + ' cm', 15, ' font-weight="800" fill="#e5484d"');
      return str;
    },
    anim: function (svg, s, o, ctx, prev, k, live) { var a0 = CM.simOut('spring', prev).stretch, a1 = o.stretch; animDraw(svg, ctx, 900, live, function (p) { var v = a1 + (a0 - a1) * Math.cos(p * Math.PI * 3) * (1 - p); return SIMDEF.spring.draw(s, o, ctx, { v: p >= 1 ? a1 : Math.max(0, v) }); }); }
  };

  // ================================================================ public API
  function activity(host, act, ctx) {
    ctx = ctx || {};
    var fn = ACT[act && act.type];
    if (!fn) {
      var R = Runner(host, act || { type: 'unknown' }, ctx);
      return single(R, function (done) { var el = h('div', { class: 'cma-task' }, [h('p', { text: 'This activity is still being made.' })]); el.appendChild(btn('Next ▶', 'go', done)); return { el: el, solve: done, miss: function () { return false; } }; }).then(function () { return R.finish(); });
    }
    // fn creates its own Runner; hand the handle to the shell straight away
    var p = fn(host, act, ctx);
    return p;
  }
  var CMA = {
    activity: activity,
    question: question,
    rich: rich,
    shapeSVG: shapeSVG,
    types: function () { return Object.keys(ACT); },
    _sims: SIMDEF,
    _robotSolve: robotSolve,
    version: '1.0'
  };
  // every Runner hands its handle to ctx.onHandle once
  var _Runner = Runner;
  Runner = function (host, act, ctx) { var R = _Runner(host, act, ctx); if (ctx && ctx.onHandle) ctx.onHandle(R.handle); return R; };
  if (typeof module !== 'undefined' && module.exports) module.exports = CMA;
  root.CMA = CMA;
})(typeof window !== 'undefined' ? window : this);
