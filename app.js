/* Curious Minds – app shell (screens, plan, players, daily routines, grown-ups). Testable logic lives in core.js (window.CM);
   the hands-on activities and practice questions live in activities.js (window.CMA); the daily routines' data and
   question makers live in routines.js (window.CMR). The Music Studio (formerly Little Notes) is its own page in music/. */
(function () {
  'use strict';
  var CM = window.CM;
  var VERSION = '2.3.0';
  var KEY = window.CMProfiles ? CMProfiles.keyFor('curiousMinds.v1') : 'curiousMinds.v1'; // each child on the device has their own key (profiles.js)
  var TEST = !!window.CM_TEST;
  var TRACK = 30; // lessons per band file

  // =============== State ===============
  function freshState() {
    return {
      v: 1, profile: null, placed: null,
      pos: {}, done: {}, attempts: [], history: {}, log: {},
      whyPos: { 1: 0, 2: 0, 3: 0 }, whyDone: {}, review: [], misses: {},
      homeActs: {}, stickers: [], today: null, missing: {},
      checkin: {}, facts: { level: 0, runs: [] }, words: { level: 0, runs: [] }, reflect: {}, projects: {},
      settings: { days: [1, 2, 3, 4, 5], load: 2, cur: 'AED', off: [], voice: '', sound: 0.8, routines: freshRoutines() },
      installLater: 0, created: Date.now()
    };
  }
  function freshRoutines() { return { checkin: true, facts: true, words: true, move: true, music: true, project: true }; }
  var state;
  function normalise(s) {
    var f = freshState();
    Object.keys(f).forEach(function (k) { if (s[k] === undefined || s[k] === null && f[k] !== null) s[k] = f[k]; });
    Object.keys(f.settings).forEach(function (k) { if (s.settings[k] === undefined) s.settings[k] = f.settings[k]; });
    Object.keys(f.whyPos).forEach(function (k) { if (s.whyPos[k] == null) s.whyPos[k] = 0; });
    s.settings.routines = Object.assign(freshRoutines(), s.settings.routines || {});
    ['facts', 'words'].forEach(function (k) { if (!s[k].runs) s[k].runs = []; });
    // modules added in version 2 start at the child's age level (Arabic at the beginning, for every age)
    if (s.profile) CM.LESSON_MODULES.forEach(function (m) { if (s.pos[m] == null) s.pos[m] = m === 'arabic' ? 0 : (CM.bandForAge(s.profile.age) - 1) * TRACK; });
    return s;
  }
  function load() {
    try { state = JSON.parse(localStorage.getItem(KEY)) || freshState(); } catch (e) { state = freshState(); }
    normalise(state);
  }
  var afterSave = null; // the settings screen keeps its backup code fresh
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} if (afterSave) try { afterSave(); } catch (e) {} }
  load();

  function today() { return window.CM_TODAY || CM.dayKey(new Date()); }
  function age() { return state.profile ? state.profile.age : 7; }
  function ageBand() { return CM.bandForAge(age()); }
  function childName() { return state.profile ? state.profile.name : 'friend'; }

  var BUDDIES = [
    { id: 'cat', em: '🐱', name: 'Kiki', color: '#ffe0b8' }, { id: 'dog', em: '🐶', name: 'Biscuit', color: '#ffecb3' },
    { id: 'bunny', em: '🐰', name: 'Hops', color: '#ffd6ea' }, { id: 'panda', em: '🐼', name: 'Bao', color: '#e6e8ef' },
    { id: 'giraffe', em: '🦒', name: 'Gigi', color: '#fff1bf' }, { id: 'elephant', em: '🐘', name: 'Ellie', color: '#dfe6ff' }
  ];
  function buddy() { var id = state.profile && state.profile.buddy; return BUDDIES.filter(function (b) { return b.id === id; })[0] || BUDDIES[0]; }
  function who(k) {
    if (k === 'buddy' || !k) { var b = buddy(); return { name: b.name, em: b.em, color: b.color, label: '#0f8a7e', pitch: 1.3, rate: 1.03 }; }
    return CM.CAST[k] || CM.CAST.curio;
  }
  // drawn faces (faces.js); the emoji stays as a fallback
  function faceKey(k) { return !k || k === 'buddy' ? buddy().id : CM.CAST[k] ? k : 'curio'; }
  function faceEl(key, em, tag) {
    var f = window.CMFaces && CMFaces.svg(key), el = h(tag || 'span', { class: 'face' + (f ? ' drawn' : '') });
    if (f) el.innerHTML = f; else el.textContent = em; return el;
  }
  function setFace(av, k, ww) {
    var f = window.CMFaces && CMFaces.svg(faceKey(k));
    if (f) { av.innerHTML = f; av.classList.add('hasface'); } else { av.textContent = ww.em; av.classList.remove('hasface'); }
  }
  function textCtx(extra) { return Object.assign({ name: childName(), buddy: buddy().name, cur: state.settings.cur }, extra || {}); }
  function fill(t) { return CM.fillText(t, textCtx()); }
  // display text with tokens (and shapes when the activity engine is there)
  function R(t) {
    if (window.CMA && CMA.rich) { try { return CMA.rich(String(t == null ? '' : t), textCtx()); } catch (e) {} }
    return document.createTextNode(fill(t));
  }

  // =============== Tracks, lesson ids, content ===============
  function pad(n, w) { return ('000' + n).slice(-(w || 2)); }
  function trackId(m, p) { return m + '-' + (Math.floor(p / TRACK) + 1) + '-' + pad(p % TRACK + 1); }
  function parseId(id) { var x = /^([a-z]+)-(\d)-(\d+)$/.exec(id || ''); return x ? { m: x[1], band: +x[2], n: +x[3], file: x[1] + '-' + x[2] } : null; }
  function posOf(m) { return state.pos[m] || 0; }
  function bandOfPos(p) { return Math.min(3, Math.floor(p / TRACK) + 1); }
  function whyBand() { return ageBand(); }
  function whyIdFor(band, p) { return p >= 180 ? null : 'why-' + band + '-' + pad(p + 1, 3); }
  function moduleInfo(m) { return CM.moduleById(m) || CM.MODULES[0]; }
  var BAND_LABEL = { 1: '4–6', 2: '7–8', 3: '9–10' };

  // =============== Family Pass (pass.js): the free version has 10 lessons in each module; replays stay free ===============
  var FP = window.FamilyPass || { locked: function () { return false; }, has: function () { return false; }, settingsCard: function () { return null; }, badge: function () { return ''; }, lockScreen: function () {} };
  var FREE_LESSONS = 10;
  function moduleDoneCount(m) { var n = 0; Object.keys(state.done).forEach(function (id) { var p = parseId(id); if (p && p.m === m && state.done[id]) n++; }); return n; }
  function lessonLocked(id) { if (!FP.locked()) return false; var p = parseId(id); return !!p && !state.done[id] && moduleDoneCount(p.m) >= FREE_LESSONS; }

  var content = {};   // file -> data
  var loading = {};   // file -> promise
  // loadFile('maths-1') -> Promise<{ ok, data, why: 'missing'|'offline' }>
  function loadFile(file) {
    if (content[file]) return Promise.resolve({ ok: true, data: content[file] });
    if (loading[file]) return loading[file];
    var p = fetch('content/' + file + '.json').then(function (res) {
      if (res.ok) return res.json().then(function (d) { content[file] = d; delete state.missing[file]; return { ok: true, data: d }; });
      if (res.status === 404) { state.missing[file] = today(); save(); return { ok: false, why: 'missing' }; }
      return { ok: false, why: 'offline' };
    }).catch(function () { return { ok: false, why: 'offline' }; }).then(function (r) { delete loading[file]; return r; });
    loading[file] = p; return p;
  }
  function knownMissing(file) { return state.missing[file] === today(); }
  function lessonOf(id) {
    var p = parseId(id), d = p && content[p.file];
    return d ? d.lessons.filter(function (l) { return l.id === id; })[0] || null : null;
  }
  function whyOf(id) {
    var b = /^why-(\d)-/.exec(id || ''); var d = b && content['why-' + b[1]];
    return d ? d.items.filter(function (w) { return w.id === id; })[0] || null : null;
  }
  function allFiles() {
    return allLessonFiles().concat(['projects']);
  }
  function allLessonFiles() {
    var f = [];
    CM.LESSON_MODULES.forEach(function (m) { [1, 2, 3].forEach(function (b) { f.push(m + '-' + b); }); });
    [1, 2, 3].forEach(function (b) { f.push('why-' + b); });
    return f;
  }

  // =============== Helpers ===============
  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'style') el.style.cssText = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v);
    });
    (kids || []).forEach(function (c) { if (c == null || c === false) return; el.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c); });
    return el;
  }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, TEST ? 0 : ms); }); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function starsHtml(n, max) { max = max || 3; var s = ''; for (var i = 0; i < max; i++) s += i < n ? '★' : '<span class="off">★</span>'; return s; }
  function starsText(n) { return '★★★'.slice(0, n) + '☆☆☆'.slice(0, 3 - n); }
  function toast(msg, ms, action) {
    var t = h('div', { class: 'toast' }, [msg, action ? h('button', { class: 'toastbtn', text: action.label, onclick: action.fn }) : null]); document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, ms || 2600);
  }
  function confetti() {
    if (TEST) return;
    if (window.Celebrate) { Celebrate.confetti({ n: 110 }); setTimeout(function () { Celebrate.confetti({ n: 70, from: { x: innerWidth / 2, y: innerHeight * 0.4 } }); }, 200); return; }
    var em = ['⭐', '✨', '🎉', '💡', '🎈', '🌟'];
    for (var i = 0; i < 24; i++) (function () {
      var c = h('div', { class: 'confetti', text: pick(em), style: 'left:' + Math.random() * 100 + 'vw;animation-delay:' + Math.random() * .6 + 's' });
      document.body.appendChild(c); setTimeout(function () { c.remove(); }, 3200);
    })();
  }
  function tap(btn) { return new Promise(function (res) { btn.addEventListener('click', function () { res(); }, { once: true }); }); }
  var STOP = { stop: true };
  function guard(tok) { if (!alive(tok)) throw STOP; }
  function fmtDay(k, opts) { try { return CM.parseDay(k).toLocaleDateString('en-GB', opts || { weekday: 'short', day: 'numeric', month: 'short' }); } catch (e) { return k; } }
  var DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var PRAISE = ['Yes! Great job!', 'Brilliant!', 'You got it!', 'Super!', 'Wonderful!', 'Spot on!', 'Nice thinking!'];

  // =============== Sounds (Web Audio, made by the app) ===============
  var actx = null, master;
  function audio() {
    if (!actx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { actx = new AC(); } catch (e) { return null; }
      master = actx.createGain(); master.gain.value = state.settings.sound; master.connect(actx.destination);
      loadFx();
    }
    if (actx.state === 'suspended') try { actx.resume(); } catch (e) {}
    return actx;
  }
  function tone(freq, dur, when, type, vol) {
    var c = audio(); if (!c) return;
    var t = (when || c.currentTime) + 0.005, o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.25, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
  }
  // Recorded sound effects (sfx/*.mp3, made for these apps); the tones below are the fallback until they load
  var FXBUF = {}, fxAsked = false;
  function loadFx() {
    if (fxAsked || TEST || !actx || typeof fetch !== 'function') return; fxAsked = true;
    ['tap', 'pop', 'good', 'bad', 'star', 'coin', 'whoosh', 'done', 'win', 'chest'].forEach(function (n) {
      fetch('sfx/' + n + '.mp3').then(function (r) { return r.ok ? r.arrayBuffer() : null; }).then(function (b) {
        if (b) return new Promise(function (res, rej) { actx.decodeAudioData(b, res, rej); });
      }).then(function (buf) { if (buf) FXBUF[n] = buf; }).catch(function () {});
    });
  }
  function fx(n, vol) {
    var c = audio(); if (!c) return false; loadFx();
    var b = FXBUF[n]; if (!b) return false;
    try { var s = c.createBufferSource(), g = c.createGain(); g.gain.value = vol == null ? 1 : vol; s.buffer = b; s.connect(g); g.connect(master); s.start(); return true; } catch (e) { return false; }
  }
  var SFX = {
    tap: function () { if (fx('tap', 0.7)) return; tone(660, 0.07, 0, 'triangle', 0.12); },
    star: function () { if (!fx('star', 0.8)) SFX.good(); }, coin: function () { if (!fx('coin', 0.8)) SFX.good(); },
    whoosh: function () { fx('whoosh', 0.6); }, pop: function () { if (!fx('pop', 0.7)) SFX.tap(); },
    good: function () { if (fx('good', 0.85)) return; var c = audio(); if (!c) return; tone(784, 0.18, c.currentTime, 'sine', 0.22); tone(1047, 0.3, c.currentTime + 0.1, 'sine', 0.2); },
    bad: function () { if (fx('bad', 0.7)) return; var c = audio(); if (!c) return; tone(247, 0.22, c.currentTime, 'triangle', 0.16); tone(208, 0.3, c.currentTime + 0.12, 'triangle', 0.14); },
    done: function () { if (fx('done', 0.9)) return; var c = audio(); if (!c) return; [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.45, c.currentTime + i * 0.09, 'sine', 0.2); }); }
  };

  // =============== Voice ===============
  var synth = window.speechSynthesis || null;
  var voices = [], speakToken = 0, badVoices = {};
  function scoreVoice(v) {
    if (!/^en/i.test(v.lang)) return -999;
    var n = v.name, s = 0;
    if (/natural|neural/i.test(n)) s += 60;
    if (/online/i.test(n)) s += 20;
    if (/enhanced|premium/i.test(n)) s += 50;
    if (/google/i.test(n)) s += 35;
    if (/samantha|karen|moira|tessa|daniel|serena|ava|allison|susan|kate|martha|siri|aria|jenny|libby|sonia|emma|neerja|prabhat/i.test(n)) s += 25;
    if (/espeak|zira|david|mark|hazel|george|fred|albert|bad news|bells|boing|bubbles|cellos|jester|organ|superstar|trinoids|whisper|wobble|zarvox|junior|ralph|kathy|princess|bahh|deranged|hysterical|good news|grandma|grandpa|rocko|shelley|eddy|flo|reed|sandy/i.test(n)) s -= 45;
    if (/en[-_](GB|US|AU|IE|NZ|CA|IN)/i.test(v.lang)) s += 5;
    if (badVoices[v.name]) s -= 200;
    return s;
  }
  var arVoices = [];
  function loadVoices() {
    if (!synth) return;
    try { var all = synth.getVoices(); voices = all.filter(function (v) { return /^en/i.test(v.lang); }); arVoices = all.filter(function (v) { return /^ar/i.test(v.lang); }); } catch (e) { voices = []; arVoices = []; }
  }
  function arabicVoice() {
    return arVoices.slice().sort(function (a, b) { function sc(v) { return (/natural|neural|online|premium|enhanced/i.test(v.name) ? 50 : 0) + (/google|microsoft|maged|laila|tarik|hamed|zariyah|fatima|hamdan/i.test(v.name) ? 20 : 0) + (/ar[-_](AE|SA)/i.test(v.lang) ? 10 : 0); } return sc(b) - sc(a); })[0] || null;
  }
  // Arabic script runs are read by an Arabic voice when the device has one (and skipped, not mangled, when it has none)
  var AR_RUN = /([\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]+(?:[\s\u060C\u061F]+[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]+)*)/;
  function speechParts(t) {
    var out = [];
    String(t).split(AR_RUN).forEach(function (x, i) {
      if (!x || !x.trim()) return;
      if (i % 2 === 1) out.push({ ar: true, t: x.trim() });
      else splitSentences(x).forEach(function (y) { if (/[A-Za-z0-9]/.test(y)) out.push({ ar: false, t: y }); });
    });
    return out;
  }
  if (synth) { loadVoices(); if (synth.addEventListener) synth.addEventListener('voiceschanged', loadVoices); else synth.onvoiceschanged = loadVoices; }
  function bestVoices() { return voices.slice().sort(function (a, b) { return scoreVoice(b) - scoreVoice(a); }); }
  function chosenVoice() {
    var want = state.settings.voice;
    if (want) { var v = voices.filter(function (x) { return x.name === want && !badVoices[x.name]; })[0]; if (v) return v; }
    return bestVoices()[0] || null;
  }
  function splitSentences(t) { return (t.match(/[^.!?]+[.!?]*\s*/g) || [t]).map(function (s) { return s.trim(); }).filter(Boolean); }
  function stopSpeech() {
    speakToken++; if (synth) try { synth.cancel(); } catch (e) {}
    stopClip();
    document.querySelectorAll('.avatar.talk').forEach(function (a) { a.classList.remove('talk'); });
  }
  // ---------- Recorded natural voices (v2.3) ----------
  // Fixed lines are recorded in advance with a natural voice (Kokoro, free and open source), one voice per character.
  // voice/manifest.json maps "speaker|sentence" (the child's name kept as {name}) to an mp3. The recordings leave the
  // name out, so nothing personal is ever in the audio. Any sentence with no recording uses the device voice.
  // Clips are packed one file per lesson (voice/packs/<lesson id>.vp; tools/voice/pack.py): a small JSON index then mp3 data.
  // A clip's name is sha1("speaker|sentence")[:12]. The lesson's pack loads when the lesson opens; the "app" pack always.
  var VOICE_BASE = 'voice/packs/', VPACKS = {}, VLIST = null, VORDER = [], vAud = null, vStop = null, vUrls = {};
  function vpLoad(name) {
    if (TEST || !name || typeof fetch !== 'function' || !window.crypto || !crypto.subtle) return Promise.resolve(null);
    if (VPACKS[name]) return VPACKS[name];
    if (VLIST && VLIST.indexOf(name) < 0) return Promise.resolve(null);
    VPACKS[name] = fetch(VOICE_BASE + name + '.vp').then(function (r) { return r.ok ? r.arrayBuffer() : null; }).then(function (buf) {
      if (!buf || buf.byteLength < 8) return null;
      var dv = new DataView(buf), n = dv.getUint32(4, true);
      var idx = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n)));
      var pk = { name: name, idx: idx, buf: buf, base: 8 + n };
      VORDER = [pk].concat(VORDER.filter(function (x) { return x.name !== name; })).slice(0, 6); // keep a few packs in memory
      return pk;
    }).catch(function () { return null; });
    VPACKS[name].then(function (pk) { if (!pk) delete VPACKS[name]; });
    return VPACKS[name];
  }
  if (!TEST && typeof fetch === 'function') fetch(VOICE_BASE + 'index.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { VLIST = j; if (j) vpLoad('app'); }).catch(function () {});
  var vWant = null; // the pack the current screen needs; speak() waits briefly for it
  function voicePrep(name) { vWant = name ? vpLoad(name) : null; return vWant; }
  function whyPack(id) { var m = /^why-(\d)-(\d+)$/.exec(id || ''); return m ? 'why-' + m[1] + '-g' + Math.floor((+m[2] - 1) / 10) : null; }
  function vnorm(t) { return String(t).replace(/[‘’]/g, "'").replace(/[“”]/g, '"').split(/\s+/).join(' ').trim().toLowerCase(); }
  function voiceKey(k) { return !k || k === 'buddy' ? 'buddy' : CM.CAST[k] ? k : 'curio'; }
  function recOn() { return !!VLIST && state.settings.recVoice !== false; }
  function sha12(t) {
    return crypto.subtle.digest('SHA-1', new TextEncoder().encode(t)).then(function (d) {
      return Array.prototype.map.call(new Uint8Array(d), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('').slice(0, 12);
    });
  }
  // -> Promise<object URL or null>
  function clipFor(vk, s) {
    var ready = vWant ? Promise.race([vWant, wait(2500)]) : Promise.resolve();
    return ready.then(function () { return sha12(vk + '|' + vnorm(s)); }).then(function (h) {
      if (vUrls[h]) return vUrls[h];
      for (var i = 0; i < VORDER.length; i++) {
        var pk = VORDER[i], e = pk.idx[h];
        if (e) return (vUrls[h] = URL.createObjectURL(new Blob([new Uint8Array(pk.buf, pk.base + e[0], e[1])], { type: 'audio/mpeg' })));
      }
      return null;
    }).catch(function () { return null; });
  }
  function playClip(clip) {
    return new Promise(function (res) {
      if (!vAud) { vAud = new Audio(); vAud.preload = 'auto'; }
      var a = vAud, fin = false, g = setTimeout(function () { end(true); }, 30000);
      function end(ok) { if (fin) return; fin = true; clearTimeout(g); a.onended = a.onerror = null; vStop = null; res(ok); }
      vStop = function () { end(true); };
      a.onended = function () { end(true); }; a.onerror = function () { end(false); };
      a.src = clip; a.volume = 1;
      try { a.playbackRate = age() <= 6 ? 0.94 : 1; } catch (e) {}
      try { var pr = a.play(); if (pr && pr.catch) pr.catch(function () { end(false); }); } catch (e) { end(false); }
    });
  }
  function stopClip() { if (vAud) try { vAud.pause(); } catch (e) {} if (vStop) vStop(); }
  // speak(text, whoKey) -> promise when finished. Text may hold tokens; they are read as words.
  function speak(text, whoKey) {
    var token = ++speakToken, w = who(whoKey);
    if (synth) try { synth.cancel(); } catch (e) {}
    stopClip();
    var said = CM.speechText(text, textCtx());
    function done() { if (token === speakToken) document.querySelectorAll('.avatar.talk').forEach(function (a) { a.classList.remove('talk'); }); }
    if (!said) return Promise.resolve().then(done);
    var rec = recOn(), hasSynth = !!synth && !!(voices.length || synth.getVoices().length);
    if (!rec && !hasSynth) return wait(Math.min(6000, 400 + said.length * 55)).then(done);
    var keyed = rec ? CM.speechText(text, textCtx({ name: '{name}' })) : said, nm = childName(), vk = voiceKey(whoKey);
    var v = hasSynth ? chosenVoice() : null, av = hasSynth ? arabicVoice() : null;
    return speechParts(keyed).reduce(function (p, part) {
      return p.then(function () {
        if (token !== speakToken) return;
        var s = part.t.replace(/\{name\}/g, nm), q = /\?$/.test(s);
        return (rec && !part.ar ? clipFor(vk, part.t) : Promise.resolve(null)).then(function (clip) {
          if (token !== speakToken) return;
          if (window.__voiceLog) window.__voiceLog.push([vk, part.t, !!clip]);
          if (clip) return playClip(clip).then(function (ok) { if (token !== speakToken) return; return ok ? wait(q ? 260 : 160) : device(); });
          return device();
        });
        function device() {
          if (!hasSynth) return wait(Math.min(6000, 400 + s.length * 55));
          if (part.ar && !av) return; // no Arabic voice on this device: the Arabic stays on screen
          return new Promise(function (res) {
            var u = new SpeechSynthesisUtterance(s);
            if (part.ar) { u.voice = av; u.lang = av.lang; }
            else if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'en-GB';
            u.pitch = part.ar ? 1 : Math.max(0.1, Math.min(2, (w.pitch || 1) + (q ? 0.08 : 0)));
            u.rate = (w.rate || 1) * (age() <= 6 ? 0.92 : 0.98) * (part.ar ? 0.85 : 1);
            var finished = false, guardT = setTimeout(function () { fin(); }, 1500 + s.length * 110);
            function fin() { if (finished) return; finished = true; clearTimeout(guardT); setTimeout(res, TEST ? 0 : (q ? 320 : 240)); }
            u.onend = fin;
            u.onerror = function (e) { if (v && e && e.error && e.error !== 'interrupted' && e.error !== 'canceled' && /synthesis|voice|network|not-allowed/.test(e.error)) badVoices[v.name] = 1; fin(); };
            try { synth.speak(u); } catch (e) { fin(); }
          });
        }
      });
    }, Promise.resolve()).then(done);
  }
  // Speech bubble: avatar, name, text, say-again
  function Bubble(whoKey) {
    var w = who(whoKey);
    var av = h('div', { class: 'avatar', style: 'background:' + w.color }); setFace(av, whoKey, w);
    var name = h('div', { class: 'who', text: w.name, style: 'color:' + w.label });
    var txt = h('div', { class: 'txt' });
    var last = { t: '', k: whoKey };
    var again = h('button', { class: 'again', 'aria-label': 'Say it again', text: '🔊', onclick: function () { self.say(last.t, last.k); } });
    var el = h('div', { class: 'bubble' }, [av, h('div', { class: 'speech' }, [name, txt, again])]);
    var self = {
      el: el,
      set: function (t, k) {
        k = k || whoKey; var ww = who(k);
        setFace(av, k, ww); av.style.background = ww.color; name.textContent = ww.name; name.style.color = ww.label;
        txt.innerHTML = ''; txt.appendChild(R(t)); last = { t: t, k: k };
      },
      say: function (t, k) { self.set(t, k); av.classList.add('talk'); return speak(t, k || whoKey); }
    };
    return self;
  }

  // =============== Router ===============
  var root = document.getElementById('app');
  var cur = { name: null, parent: null, leave: [], token: 0 };
  function onLeave(fn) { cur.leave.push(fn); }
  function alive(tok) { return tok === cur.token; }
  function go(name, arg, opts) {
    opts = opts || {};
    if (name === 'lesson' && arg && lessonLocked(arg.id)) {
      var lm = parseId(arg.id);
      FP.lockScreen({ what: 'More ' + moduleInfo(lm.m).name + ' lessons', say: function (t) { speak(t); }, done: function (ok) { if (ok && !lessonLocked(arg.id)) go(name, arg, opts); } });
      return;
    }
    cur.leave.forEach(function (f) { try { f(); } catch (e) {} });
    closeOverlay(); stopSpeech();
    var tok = cur.token + 1;
    cur = { name: name, arg: arg, parent: null, leave: [], token: tok };
    voicePrep(name === 'lesson' && arg ? arg.id : name === 'why' && arg ? whyPack(arg.id) : name === 'project' ? 'projects' : null);
    root.innerHTML = '';
    if (!opts.noPush && name !== 'home' && name !== 'welcome') try { history.pushState({ s: name }, ''); } catch (e) {}
    (SCREENS[name] || SCREENS.home)(arg, tok);
    if (alive(tok)) navBar(cur.name);
    try { window.scrollTo(0, 0); } catch (e) {}
  }
  // Bottom tab bar (phone) / side rail (wide screens) on the main screens
  var TABS = [['home', '🏠', 'Today'], ['modules', '🗺️', 'Learn'], ['music', '🎵', 'Music'], ['project', '🧪', 'Projects'], ['stickers', '🏅', 'Stickers']];
  var TAB_OF = { home: 'home', modules: 'modules', module: 'modules', project: 'project', stickers: 'stickers' };
  var tabbar = null;
  function navBar(name) {
    if (!tabbar) {
      tabbar = h('nav', { class: 'tabbar', 'aria-label': 'Main' }, [h('div', { class: 'tb-brand', 'aria-hidden': 'true' }, [h('span', { class: 'tb-logo', text: '💡' }), h('b', { text: 'Curious Minds' })])]);
      TABS.forEach(function (t) {
        tabbar.appendChild(h('button', { class: 'tb', 'data-s': t[0], onclick: function () { if (t[0] === 'music') return openMusic(''); if (cur.name !== t[0]) go(t[0]); else try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) {} } }, [
          h('span', { class: 'ti', text: t[1] }), h('span', { class: 'tl', text: t[2] })]));
      });
      document.body.appendChild(tabbar);
    }
    var on = TAB_OF[name] || null;
    document.body.classList.toggle('has-tabbar', !!on && !!state.profile);
    Array.prototype.forEach.call(tabbar.querySelectorAll('.tb'), function (b) { var a = b.getAttribute('data-s') === on; b.classList.toggle('on', a); if (a) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  }
  var BACK_SVG = '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  window.addEventListener('popstate', function () {
    if (overlayEl) { closeOverlay(); try { history.pushState({ s: cur.name }, ''); } catch (e) {} return; }
    if (cur.name && cur.name !== 'home' && cur.name !== 'welcome') go(cur.parent || 'home', cur.parentArg, { noPush: true });
  });
  function screen(title, parent, opts) {
    opts = opts || {};
    cur.parent = parent; cur.parentArg = opts.parentArg;
    var top = h('div', { class: 'top' }, [
      parent && TAB_OF[cur.name] !== cur.name ? h('button', { class: 'iconbtn back', 'aria-label': 'Back', html: BACK_SVG, onclick: function () { go(parent, opts.parentArg, { noPush: true }); } }) : null,
      h('h1', { text: title }),
      opts.right || (opts.noStars ? null : h('div', { class: 'pill star', text: '⭐ ' + totalStars() }))
    ]);
    var el = h('div', { class: 'screen ' + (opts.cls || '') }, [top]);
    if (opts.accent) el.style.setProperty('--accent', opts.accent);
    root.appendChild(el);
    return el;
  }

  // =============== Overlays ===============
  var overlayEl = null;
  function closeOverlay() { if (overlayEl) { overlayEl.remove(); overlayEl = null; } }
  function modal(kids, cls) {
    closeOverlay();
    overlayEl = h('div', { class: 'overlay ' + (cls || '') }, [h('div', { class: 'modal' }, kids)]);
    document.body.appendChild(overlayEl); return overlayEl;
  }
  function confirmBox(text, yes) {
    return new Promise(function (res) {
      modal([h('h2', { text: 'Are you sure?' }), h('p', { text: text }),
        h('div', { class: 'row center' }, [
          h('button', { class: 'btn alt', text: 'Cancel', onclick: function () { closeOverlay(); res(false); } }),
          h('button', { class: 'btn red', text: yes || 'Yes', onclick: function () { closeOverlay(); res(true); } })])]);
    });
  }
  // Reward + read-aloud "Remember!" card
  function reward(o) {
    return new Promise(function (res) {
      confetti(); SFX.done();
      var kids = [h('div', { class: 'burst', 'aria-hidden': 'true' }, [h('i', { class: 'rays' }), h('div', { class: 'em', text: o.sticker || '🎉' })]), h('h2', { text: o.title || 'Well done, ' + childName() + '!' })];
      if (o.stars != null) kids.push(h('div', { class: 'bigstars', html: starsHtml(o.stars) }));
      if (o.sticker) kids.push(h('p', { class: 'muted', text: 'New sticker for your book!' }));
      if (o.remember) kids.push(h('div', { class: 'remember' }, [h('span', { class: 'lbl', text: '💡 Remember!' }), R(o.remember)]));
      kids.push(h('button', { class: 'btn green', text: 'Got it! 👍', onclick: function () { stopSpeech(); closeOverlay(); res(); } }));
      modal(kids, 'rewardbox');
      var line = (o.stars === 3 ? 'Three stars! ' : o.stars === 2 ? 'Two stars, well done! ' : o.stars === 1 ? 'You did it! ' : '') + (o.remember ? 'Remember! ' + o.remember : '');
      if (line) speak(line, o.who || 'buddy');
    });
  }

  // =============== Stickers, stars, streak ===============
  var STICKERS = ['🦄', '🌈', '🚀', '🍦', '🐬', '🌟', '🎈', '🦖', '🍩', '🌻', '🐙', '🔭', '🧲', '🪐', '🐝', '🍓', '🪁', '🦋', '🐢', '🌋', '🍉', '🐧', '🧁', '🦁', '🦉', '🐞', '🌵', '🐳', '⚡', '🏆', '🎨', '🧩', '🦜', '🍄', '🌙', '🦕'];
  function giveSticker() {
    var left = STICKERS.filter(function (s) { return state.stickers.indexOf(s) < 0; });
    var s = (left.length ? left : STICKERS)[Math.floor(Math.random() * (left.length || STICKERS.length))];
    state.stickers.push(s); return s;
  }
  function totalStars() { var n = 0; Object.keys(state.done).forEach(function (k) { n += state.done[k]; }); return n; }
  function days() { return state.settings.days && state.settings.days.length ? state.settings.days : [1, 2, 3, 4, 5]; }
  function isSchool(k) { return CM.isSchoolDay(k, days()); }
  function prevSchoolDay(k) { for (var i = 1; i <= 7; i++) { var d = CM.addDays(k, -i); if (isSchool(d)) return d; } return null; }
  function streak() {
    var t = today(), d = isSchool(t) && (state.history[t] || []).length ? t : prevSchoolDay(t), n = 0;
    while (d && (state.history[d] || []).length && n < 999) { n++; d = prevSchoolDay(d); }
    return n;
  }
  function firstSchoolDay(ds) {
    var s = ds.slice().sort(function (a, b) { return a - b; }), best = -1, first = s[0];
    for (var i = 0; i < s.length; i++) { var a = s[i], b = s[(i + 1) % s.length]; var gap = (b - a + 7) % 7 || 7; if (gap > best) { best = gap; first = b; } }
    return first;
  }
  function weekStartOf(k) { return CM.weekStart(k, firstSchoolDay(days())); }
  function logOf(d) { if (!state.log[d]) state.log[d] = { lessons: [], why: null, review: false, home: [] }; return state.log[d]; }
  function peekLog(d) { return state.log[d] || { lessons: [], why: null, review: false, home: [] }; }

  // =============== Daily plan ===============
  function totals() { var t = {}; CM.LESSON_MODULES.forEach(function (m) { t[m] = 3 * TRACK; }); return t; }
  function offModules(pos) {
    var off = (state.settings.off || []).slice();
    CM.LESSON_MODULES.forEach(function (m) { var p = (pos || state.pos)[m] || 0; if (off.indexOf(m) < 0 && knownMissing(m + '-' + bandOfPos(p))) off.push(m); });
    return off;
  }
  function planSig() { return JSON.stringify([days(), state.settings.load, state.settings.off, age()]); }
  // settings changed: plan today again but keep what is already done today
  function replan() { if (state.today) state.today.sig = ''; }
  function dueReview(d) { return CM.reviewDue(state.review, d || today()); }
  function todayPlan(force) {
    var t = today();
    if (!force && state.today && state.today.day === t && state.today.sig === planSig()) return state.today;
    var p = CM.planDay({ today: t, days: days(), load: state.settings.load, pos: state.pos, totals: totals(), history: state.history, off: offModules(), reviewCount: dueReview(t).length });
    var wb = whyBand(), prev = state.today && state.today.day === t ? state.today : null;
    var mods = p.lessons.slice(), ids = mods.map(function (m) { return trackId(m, posOf(m)); });
    if (prev) {
      // re-planned during the day (settings changed): keep what is already done today
      var doneIds = prev.ids.filter(function (id) { return peekLog(t).lessons.indexOf(id) >= 0; });
      var keepM = doneIds.map(function (id) { return parseId(id).m; });
      var rest = mods.map(function (m, i) { return [m, ids[i]]; }).filter(function (x) { return keepM.indexOf(x[0]) < 0; });
      var n = Math.max(doneIds.length, state.settings.load);
      mods = keepM.concat(rest.map(function (x) { return x[0]; })).slice(0, p.school ? n : doneIds.length);
      ids = doneIds.concat(rest.map(function (x) { return x[1]; })).slice(0, mods.length);
    }
    state.today = {
      day: t, sig: planSig(), school: p.school, modules: mods, ids: ids,
      why: prev && prev.why && p.school ? prev.why : p.school ? whyIdFor(wb, state.whyPos[wb] || 0) : null, review: p.review || 0, reviewDay: !!p.reviewDay
    };
    save();
    return state.today;
  }
  // Plans for the school days from..to (inclusive), following today's frozen plan and the current positions.
  function simulate(from, to) {
    var pos = Object.assign({}, state.pos), hist = JSON.parse(JSON.stringify(state.history)), out = [], t = today();
    for (var d = from, guardN = 0; d <= to && guardN < 40; d = CM.addDays(d, 1), guardN++) {
      if (!isSchool(d)) continue;
      if (d < t) { out.push({ day: d, past: true, ids: peekLog(d).lessons }); continue; }
      var ids;
      if (d === t) { var tp = todayPlan(); ids = tp.ids.slice(); tp.modules.forEach(function (m, i) { if (peekLog(t).lessons.indexOf(tp.ids[i]) < 0 && (pos[m] || 0) === parseTrack(tp.ids[i])) pos[m] = (pos[m] || 0) + 1; }); hist[d] = tp.modules.slice(); }
      else {
        var p = CM.planDay({ today: d, days: days(), load: state.settings.load, pos: pos, totals: totals(), history: hist, off: offModules(pos), reviewCount: 0 });
        ids = p.lessons.map(function (m) { var id = trackId(m, pos[m] || 0); pos[m] = (pos[m] || 0) + 1; return id; });
        hist[d] = p.lessons.slice();
      }
      out.push({ day: d, ids: ids });
    }
    return out;
  }
  function parseTrack(id) { var p = parseId(id); return p ? (p.band - 1) * TRACK + p.n - 1 : -1; }

  // =============== Install + share ===============
  var deferredInstall = null;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferredInstall = e; if (cur.name === 'home') go('home', null, { noPush: true }); });
  window.addEventListener('appinstalled', function () { deferredInstall = null; toast('Curious Minds is on your home screen! 🎉'); });
  var ua = navigator.userAgent || '';
  var isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var isIPad = /iPad/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var inApp = /FBAN|FBAV|Instagram|WhatsApp|Line\/|Snapchat|GSA\//.test(ua);
  function standalone() { return (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; }
  function installBanner() {
    if (standalone() || Date.now() < state.installLater) return null;
    if (!deferredInstall && !isIOS) return null;
    return h('div', { class: 'banner' }, [h('div', { class: 'em', text: '📲' }),
      h('div', { class: 'grow' }, [h('b', { text: 'Put Curious Minds on your home screen' }), h('span', { class: 'small muted', text: 'For grown-ups: it then opens like an app and works offline.' })]),
      h('div', { class: 'row' }, [
        h('button', { class: 'btn small green', text: deferredInstall ? 'Install app' : 'Show me how', onclick: doInstall }),
        h('button', { class: 'btn small alt', text: 'Later', onclick: function (e) { state.installLater = Date.now() + 3 * 864e5; save(); e.target.closest('.banner').remove(); } })])]);
  }
  function doInstall() {
    if (deferredInstall) { deferredInstall.prompt(); deferredInstall.userChoice.then(function () { deferredInstall = null; go('home', null, { noPush: true }); }); return; }
    if (isIOS) return iosSteps();
    modal([h('div', { class: 'em', text: '📲' }), h('h2', { text: 'Install Curious Minds' }),
      inApp ? h('p', { class: 'remember small', text: 'First open this page in your phone\'s own browser (Chrome or Safari): tap ⋮ or ••• and choose "Open in browser".' }) : null,
      h('p', { text: 'Open your browser menu (⋮ or …) and choose "Install app" or "Add to Home screen".' }),
      h('button', { class: 'btn', text: 'OK', onclick: closeOverlay })]);
  }
  function iosSteps() {
    var kids = [h('h2', { text: 'Add to Home Screen' })];
    if (inApp) kids.push(h('p', { class: 'remember small', text: 'First open this page in Safari: tap ••• or the compass icon and choose "Open in Safari". iPhones can only add apps from Safari.' }));
    kids.push(
      h('div', { class: 'step' }, [h('div', { class: 'num', text: '1' }), h('div', { class: 'ico', html: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#0a84ff" stroke-width="2"><path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 12v8h14v-8"/></svg>' }), h('div', { text: isIPad ? 'Tap the Share button at the top of Safari.' : 'Tap the Share button at the bottom of Safari.' })]),
      h('div', { class: 'step' }, [h('div', { class: 'num', text: '2' }), h('div', { class: 'ico', text: '➕' }), h('div', { text: 'Scroll down and tap "Add to Home Screen".' })]),
      h('div', { class: 'step' }, [h('div', { class: 'num', text: '3' }), h('div', { class: 'ico', text: '✅' }), h('div', { text: 'Tap "Add". The Curious Minds icon appears on your home screen.' })]),
      h('button', { class: 'btn', text: 'Got it', onclick: closeOverlay }));
    var o = modal(kids, isIPad ? 'ipad' : '');
    if (!inApp) o.appendChild(h('div', { class: 'iosarrow', text: '⬇' }));
  }
  function appUrl() { return location.origin + location.pathname.replace(/index\.html$/, ''); }
  function shareText(title, text, url) {
    var full = text + (url ? ' ' + url : '');
    if (navigator.share) { navigator.share({ title: title, text: text, url: url || undefined }).catch(function () {}); return; }
    modal([h('div', { class: 'em', text: '💌' }), h('h2', { text: title }),
      h('div', { class: 'code', text: full }),
      h('div', { class: 'row center', style: 'margin-top:12px' }, [
        h('a', { class: 'btn green', href: 'https://wa.me/?text=' + encodeURIComponent(full), target: '_blank', rel: 'noopener', text: 'WhatsApp' }),
        h('button', { class: 'btn alt', text: 'Copy', onclick: function () { copyText(full); } })]),
      h('p', {}, [h('button', { class: 'btn small alt', text: 'Close', onclick: closeOverlay })])]);
  }
  function shareApp() { shareText('Curious Minds', 'Curious Minds: a daily learning app for children aged 4 to 10, free to start. Reading, maths, Arabic, science, UAE and world studies, art, music, money, coding, AI and more. No sign-up, no ads, works offline.', appUrl()); }
  function copyText(t) {
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { toast('Copied!'); }, function () { toast('Press and hold the text to copy it.'); });
    else toast('Press and hold the text to copy it.');
  }
  // Grown-ups button: press and hold for 2 seconds
  var HOLD_MS = 2000;
  function holdButton(label, onDone) {
    var b = h('button', { class: 'iconbtn hold', 'aria-label': label, text: '⚙️' }), fillEl = h('i'), timer = null, start = 0;
    b.appendChild(fillEl);
    function now() { return (window.performance && performance.now) ? performance.now() : Date.now(); }
    function down(e) { if (e && e.preventDefault) e.preventDefault(); start = now(); clearInterval(timer); timer = setInterval(function () { var p = (now() - start) / HOLD_MS; fillEl.style.width = Math.min(100, p * 100) + '%'; if (p >= 1) { up(); onDone(); } }, 30); }
    function up() { clearInterval(timer); timer = null; fillEl.style.width = '0'; }
    b.addEventListener('pointerdown', down);
    b.addEventListener('pointerup', function () { if (timer && now() - start < HOLD_MS) toast('Grown-ups: press and hold ⚙️ for 2 seconds'); up(); });
    b.addEventListener('pointerleave', up); b.addEventListener('pointercancel', up);
    b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    return b;
  }

  var SCREENS = {};

  // =============== Welcome + placement ===============
  SCREENS.welcome = function (arg, tok) {
    var el = h('div', { class: 'screen welcome' }); root.appendChild(el);
    var data = { name: '', age: 0, buddy: '' };
    el.appendChild(h('div', { class: 'logo' }, [h('div', { class: 'mark', text: '💡' }), h('h1', { text: 'Curious Minds' }), h('div', { class: 'muted', text: 'A little learning adventure every day' })]));
    var panel = h('div', { class: 'panel' }); el.appendChild(panel);
    function dots(n) { var d = h('div', { class: 'dots' }); for (var i = 1; i <= 4; i++) d.appendChild(h('i', { class: i < n ? 'on' : i === n ? 'cur' : '' })); return d; }
    function step1() {
      panel.innerHTML = '';
      var inp = h('input', { class: 'field', placeholder: 'Your name', maxlength: '16', autocomplete: 'off', value: data.name, 'aria-label': 'Your name' });
      panel.appendChild(dots(1));
      panel.appendChild(h('h2', { text: "Hello! What's your name?" }));
      panel.appendChild(inp);
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') nextBtn.click(); });
      var nextBtn = h('button', { class: 'btn green', text: 'Next ➡️', onclick: function () {
        var n = inp.value.trim().replace(/[<>{}]/g, ''); if (!n) { inp.focus(); toast('Type your name first 🙂'); return; }
        data.name = n.charAt(0).toUpperCase() + n.slice(1); audio(); SFX.tap(); step2(); } });
      panel.appendChild(h('div', { class: 'center', style: 'margin-top:14px' }, [nextBtn]));
      panel.appendChild(h('p', { class: 'small muted', style: 'text-align:center;margin-top:16px' }, [
        'Grown-ups: moving from another device? ', h('a', { href: '#', text: 'Use a backup code', onclick: function (e) { e.preventDefault(); restoreBox(); } })]));
    }
    function step2() {
      panel.innerHTML = '';
      panel.appendChild(dots(2));
      panel.appendChild(h('h2', { text: 'How old are you, ' + data.name + '?' }));
      var ages = h('div', { class: 'ages' });
      [4, 5, 6, 7, 8, 9, 10].forEach(function (a) { ages.appendChild(h('button', { class: 'age', text: String(a), onclick: function () { data.age = a; tone(392 + a * 30, 0.25); step3(); } })); });
      panel.appendChild(ages);
    }
    function step3() {
      panel.innerHTML = '';
      panel.appendChild(dots(3));
      panel.appendChild(h('h2', { text: 'Pick a learning buddy!' }));
      var g = h('div', { class: 'buddies' }), start;
      BUDDIES.forEach(function (b) {
        g.appendChild(h('button', { class: 'buddy', onclick: function () {
          data.buddy = b.id; g.querySelectorAll('.buddy').forEach(function (x) { x.classList.remove('sel'); }); this.classList.add('sel');
          SFX.good(); start.disabled = false; } }, [faceEl(b.id, b.em), b.name]));
      });
      panel.appendChild(g);
      start = h('button', { class: 'btn green', text: 'Next ➡️', disabled: 'disabled', onclick: function () {
        state.profile = { name: data.name, age: data.age, buddy: data.buddy }; save(); step4(); } });
      panel.appendChild(h('div', { class: 'center', style: 'margin-top:14px' }, [start]));
    }
    function step4() {
      panel.innerHTML = '';
      panel.appendChild(dots(4));
      var bub = Bubble('buddy'); panel.appendChild(bub.el);
      bub.say('Hi {name}! I\'m {buddy}. Let\'s play a quick game so I know where to start. Just do your best. It is fine not to know!');
      panel.appendChild(h('div', { class: 'center', style: 'margin-top:10px' }, [h('button', { class: 'btn green', text: 'Start the game 🎲', onclick: function () { placement(tok); } })]));
      panel.appendChild(h('p', { class: 'small muted', style: 'text-align:center;margin-top:16px' }, ['Grown-ups: ', h('a', { href: '#', text: 'skip the check and start at age level', onclick: function (e) { e.preventDefault(); finishPlacement(null); } })]));
    }
    function placement() {
      var areas = Object.keys(CM.PLACEMENT_AREAS), ai = 0, answers = {}, shown = 0;
      var AREA_EM = { reading: '📖', maths: '🔢', science: '🔬', money: '🪙', logic: '🧩' };
      areas.forEach(function (a) { answers[a] = []; });
      function nextQ() {
        if (!alive(tok)) return;
        while (ai < areas.length && !CM.placementNext(data.age, answers[areas[ai]], areas[ai])) ai++;
        if (ai >= areas.length) return finishPlacement(answers);
        var area = areas[ai], nx = CM.placementNext(data.age, answers[area], area), q = CM.PLACEMENT[area][nx.band][nx.idx];
        shown++;
        panel.innerHTML = '';
        panel.appendChild(h('div', { class: 'ptag', text: AREA_EM[area] + ' ' + area.charAt(0).toUpperCase() + area.slice(1) }));
        var bub = Bubble('buddy'); panel.appendChild(bub.el);
        bub.say(q.q);
        var box = h('div', { class: 'pchoices' });
        shuffle(q.c).forEach(function (c) {
          box.appendChild(h('button', { class: 'pchoice', onclick: function () {
            SFX.tap(); answers[area].push({ band: nx.band, right: c === q.a });
            box.querySelectorAll('button').forEach(function (b) { b.disabled = true; }); this.classList.add('picked');
            setTimeout(nextQ, TEST ? 0 : 350);
          } }, [R(c)]));
        });
        panel.appendChild(box);
        panel.appendChild(h('p', { class: 'small muted', style: 'text-align:center;margin-top:12px' }, [h('a', { href: '#', text: 'Grown-ups: skip the rest', onclick: function (e) { e.preventDefault(); finishPlacement(answers); } })]));
      }
      nextQ();
    }
    function finishPlacement(answers) {
      var b = CM.bandForAge(data.age || age()), placed = { day: today(), skipped: !answers };
      Object.keys(CM.PLACEMENT_AREAS).forEach(function (a) { placed[a] = answers && answers[a] && answers[a].length ? CM.placementBand(data.age, answers[a]) : b; });
      state.placed = placed;
      state.pos = {};
      CM.LESSON_MODULES.forEach(function (m) { state.pos[m] = (b - 1) * TRACK; });
      Object.keys(CM.PLACEMENT_AREAS).forEach(function (a) { CM.PLACEMENT_AREAS[a].forEach(function (m) { state.pos[m] = (placed[a] - 1) * TRACK; }); });
      state.pos.arabic = 0; // Arabic starts at the beginning (a grown-up can set a higher level for an Arabic speaker)
      state.facts = { level: CMR.factStart(data.age || age()), runs: [] }; state.words = { level: CMR.wordStart(data.age || age()), runs: [] };
      state.today = null; save();
      panel.innerHTML = '';
      panel.appendChild(h('div', { class: 'em big', text: '🎉' }));
      panel.appendChild(h('h2', { class: 'center', text: 'All set, ' + childName() + '!' }));
      panel.appendChild(h('p', { class: 'center muted', text: answers ? 'Thank you for playing. Your lessons are ready.' : 'Lessons start at the level for age ' + age() + '. You can change levels in Grown-ups.' }));
      panel.appendChild(h('div', { class: 'center', style: 'margin-top:12px' }, [h('button', { class: 'btn green', text: "Let's learn! 🚀", onclick: function () { go('home', { greet: true }); } })]));
      SFX.done();
    }
    step1();
  };

  // =============== Home: Today ===============
  function whoPicker() {
    CMProfiles.markChosen();
    var row = h('div', { class: 'buddies', style: 'display:flex;flex-wrap:wrap;gap:12px;justify-content:center;margin-top:12px' });
    CMProfiles.list().forEach(function (k) {
      var pr = k.profile || { name: 'New child' }, bd = BUDDIES.filter(function (b) { return b.id === pr.buddy; })[0];
      row.appendChild(h('button', { class: 'buddy' + (k.active ? ' sel' : ''), onclick: function () { if (k.active) { closeOverlay(); speak('Hi ' + pr.name + '!'); } else { save(); CMProfiles.switchTo(k.id); } } },
        [h('span', { class: 'em', style: 'font-size:44px', text: bd ? bd.em : '🧒' }), h('b', { text: pr.name })]));
    });
    setTimeout(function () { modal([h('h2', { class: 'center-text', text: 'Who is learning today?' }), row]); speak('Who is learning today?'); }, 0);
  }
  SCREENS.home = function (arg, tok) {
    if (!state.profile) return go('welcome', null, { noPush: true });
    if (window.CMProfiles && CMProfiles.count() > 1 && !CMProfiles.chosen()) whoPicker();
    if (!state.placed) { state.placed = { day: today(), skipped: true }; CM.LESSON_MODULES.forEach(function (m) { if (state.pos[m] == null) state.pos[m] = (ageBand() - 1) * TRACK; }); save(); }
    cur.parent = null;
    var b = buddy(), t = today(), plan = todayPlan(), lg = state.log[t] || { lessons: [], why: null, review: false };
    var el = h('div', { class: 'screen home' }); root.appendChild(el);
    var st = streak();
    var hr = new Date().getHours(), tod = hr < 12 ? 'morning' : hr < 17 ? 'day' : 'evening';
    var ring = h('div', { class: 'ring', role: 'img' });
    el.appendChild(h('section', { class: 'hero tod-' + tod }, [
      h('div', { class: 'sky', 'aria-hidden': 'true' }, [h('i', { class: 'sun' }), h('i', { class: 'cloud c1' }), h('i', { class: 'cloud c2' }), h('i', { class: 'cloud c3' }), h('i', { class: 'hill h1' }), h('i', { class: 'hill h2' })]),
      h('div', { class: 'hero-top' }, [h('div', { class: 'brand' }, [h('span', { class: 'brand-mark', text: '💡' }), h('b', { text: 'Curious Minds' })]), holdButton('Grown-ups', function () { go('grown'); })]),
      h('div', { class: 'hello' }, [
        h('div', { class: 'hero-buddy', style: '--b:' + b.color }, [faceEl(b.id, b.em)]),
        h('div', { class: 'grow' }, [h('div', { class: 'big', text: greeting() + ', ' + childName() + '!' }), h('div', { class: 'muted', text: fmtDay(t, { weekday: 'long', day: 'numeric', month: 'long' }) })]),
        ring]),
      h('div', { class: 'chips' }, [
        h('div', { class: 'chipstat streak', title: 'School days in a row' }, [h('span', { class: 'ce', text: '🔥' }), h('b', { text: String(st) }), h('span', { text: 'streak' })]),
        h('div', { class: 'chipstat' }, [h('span', { class: 'ce', text: '⭐' }), h('b', { text: String(totalStars()) }), h('span', { text: 'stars' })]),
        h('button', { class: 'chipstat', onclick: function () { go('stickers'); } }, [h('span', { class: 'ce', text: '🏅' }), h('b', { text: String(state.stickers.length) }), h('span', { text: 'stickers' })])])
    ]));
    var ban = installBanner(); if (ban) el.appendChild(ban);
    var bub = Bubble('buddy'); el.appendChild(bub.el);
    var due = dueReview(t).length;
    var cards = h('div', { class: 'today' });
    var rt = state.settings.routines;
    var mins = plan.school ? plan.ids.length * 10 + (rt.checkin ? 2 : 0) + (rt.facts ? 2 : 0) + (rt.words ? 2 : 0) + (rt.move ? 1 : 0) + 4 + (due ? 3 : 0) + (rt.music && musicDay(t) ? 10 : 0) + (rt.project ? 10 : 0) : 0;
    el.appendChild(h('div', { class: 'section-title', text: plan.school ? '📅 Today · about ' + (Math.round(mins / 5) * 5) + ' minutes' : '🌈 Free explore' }));
    el.appendChild(cards);
    var doneCount = 0, total = 0;
    function routineCard(o, isDone) { total++; if (isDone) doneCount++; o.done = isDone; cards.appendChild(card(o)); }
    if (plan.school) {
      if (rt.checkin) { var md = moodOf(state.checkin[t]); routineCard({ em: md ? md.em : '☀️', kicker: 'Morning check-in', title: md ? 'Feeling ' + md.t.toLowerCase() : 'How are you feeling today?', color: '#f59e0b', onclick: function () { go('checkin'); } }, !!md); }
      if (due && !lg.review) { total++; cards.appendChild(card({ em: '🔁', kicker: 'Warm-up', title: Math.min(due, plan.review) + ' quick question' + (Math.min(due, plan.review) > 1 ? 's' : ''), sub: plan.reviewDay ? 'Review day: let\'s remember the week' : 'Things that were tricky before', color: '#14b8a6', onclick: function () { go('review', { n: plan.review, warm: true }); } })); }
      else if (lg.review) { total++; doneCount++; cards.appendChild(card({ em: '🔁', kicker: 'Warm-up', title: 'Done', color: '#14b8a6', done: true, onclick: function () { go('review', { n: plan.review, warm: true }); } })); }
      plan.ids.forEach(function (id, i) {
        var m = plan.modules[i], mi = moduleInfo(m), isDone = (lg.lessons || []).indexOf(id) >= 0;
        total++; if (isDone) doneCount++;
        var c = card({ em: mi.em, kicker: 'Lesson ' + (i + 1) + ' · ' + mi.name + (lessonLocked(id) ? ' · ⭐ Pass' : ''), title: (lessonOf(id) || {}).title || 'Loading…', sub: 'Level ' + BAND_LABEL[parseId(id).band] + ' · lesson ' + parseId(id).n + ' of 30', color: mi.color, done: isDone, onclick: function () { go('lesson', { id: id }); } });
        cards.appendChild(c);
        if (i === 0 && rt.move) { var mv = CMR.moveFor(t); routineCard({ em: mv.em, kicker: 'Move break · 1 min', title: mv.t, sub: 'Wake up your body and brain', color: '#22a35a', onclick: function () { go('move'); } }, !!lg.move); }
        loadFile(parseId(id).file).then(function (r) {
          if (!alive(tok)) return;
          if (r.ok) { var L = lessonOf(id); $('.t', c).textContent = L ? L.title : 'Lesson ' + parseId(id).n; }
          else if (r.why === 'missing') { if (plan.ids.length && !c.dataset.replanned) { c.dataset.replanned = '1'; todayPlan(true); go('home', null, { noPush: true }); } }
          else { $('.t', c).textContent = 'Needs the internet once'; c.classList.add('offline'); }
        });
      });
      if (rt.facts) { var fl = CMR.FACT_LEVELS[factLevel() - 1]; routineCard({ em: '⚡', kicker: 'Quick Facts · 2 min', title: fl.name, sub: 'Level ' + fl.n + ' of 9 · fast maths facts', color: '#4f8cff', onclick: function () { go('drill', { kind: 'facts' }); } }, !!lg.facts); }
      if (rt.words) { var wl = CMR.WORD_LEVELS[wordLevel() - 1]; routineCard({ em: '🔤', kicker: 'Sounds and Words · 2 min', title: wl.name, sub: 'Level ' + wl.n + ' of 9 · reading practice', color: '#e8590c', onclick: function () { go('drill', { kind: 'words' }); } }, !!lg.words); }
      if (plan.why) {
        var wDone = lg.why === plan.why; total++; if (wDone) doneCount++;
        var wc = card({ em: '❓', kicker: 'Why of the day', title: 'Loading…', color: '#14b8a6', done: wDone, onclick: function () { go('why', { id: plan.why }); } });
        cards.appendChild(wc);
        loadFile('why-' + whyBand()).then(function (r) {
          if (!alive(tok)) return; var w = whyOf(plan.why);
          $('.t', wc).textContent = r.ok && w ? fill(w.q) : r.why === 'missing' ? 'Coming soon' : 'Needs the internet once';
          if (!r.ok) wc.classList.add('offline');
        });
      }
      if (rt.music && musicDay(t)) routineCard({ em: '🎵', kicker: 'Music time · Music Studio', title: 'Next piano or guitar lesson', sub: 'With Melody and the band', color: '#7c5cff', onclick: function () { openMusic('#next'); } }, musicDone(t));
      if (rt.project) projectCard(cards, tok, function (isDone) { total++; if (isDone) doneCount++; });
    } else {
      cards.appendChild(card({ em: '🧭', kicker: 'No school today', title: 'Free explore', sub: 'Pick any module, replay a lesson or practise', color: '#14b8a6', onclick: function () { go('modules'); } }));
    }
    if (arg && arg.greet) bub.say('Hi {name}! I\'m {buddy}. Here is today\'s plan. Tap the first card to start!');
    else if (plan.school && total && doneCount === total) bub.say(pick(['All done for today, {name}! Amazing work! 🎉', 'You finished today\'s plan! Want to explore more?']));
    else if (plan.school) bub.set(doneCount ? 'Great going! ' + (total - doneCount) + ' more to go today.' : pick(['Ready for today\'s adventure, {name}?', 'Let\'s learn something amazing today!', 'Tap a card to start, {name}!']));
    else bub.set('No school today! You can explore anything you like.');
    setRing(ring, doneCount, total, plan.school);
    var ex = h('div', { class: 'explore' });
    CM.LESSON_MODULES.concat(['music']).forEach(function (m) {
      var mi = moduleInfo(m);
      ex.appendChild(h('button', { class: 'exp', style: '--accent:' + mi.color, onclick: function () { if (m === 'music') openMusic(''); else go('module', { m: m }); } }, [h('span', { class: 'ic', text: mi.em }), h('span', { class: 'nm', text: mi.name.replace(' and ', ' & ') })]));
    });
    el.appendChild(h('div', { class: 'section-title row between' }, [h('span', { text: '🧭 Explore' }), h('button', { class: 'linkbtn', text: 'See all ›', onclick: function () { go('modules'); } })]));
    el.appendChild(ex);
    el.appendChild(h('div', { class: 'tiles' }, [
      tile('🔁', 'Practice', due ? due + ' to practise' : 'All clear!', function () { go('review', { n: 12 }); }, due, 't-practice'),
      tile('🧪', 'Projects', 'Big questions', function () { go('project'); }, 0, 't-project'),
      tile('🎵', 'Music Studio', 'Piano, guitar, songs', function () { openMusic(''); }, 0, 't-music')
    ]));
  };
  function setRing(el, n, t, school) {
    var pct = t ? n / t : 0, C = 2 * Math.PI * 26;
    el.innerHTML = '<svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true"><circle cx="32" cy="32" r="26" class="rt"/><circle cx="32" cy="32" r="26" class="rf" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + (C * (1 - pct)).toFixed(1) + '"/></svg><b>' + (school ? n + '/' + t : '🌈') + '</b>';
    el.setAttribute('aria-label', school ? n + ' of ' + t + ' done today' : 'Free day');
    el.classList.toggle('full', school && t > 0 && n === t);
  }
  function greeting() { var hr = new Date().getHours(); return hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening'; }
  function card(o) {
    return h('button', { class: 'card' + (o.done ? ' done' : ''), style: '--accent:' + o.color, onclick: o.onclick }, [
      h('div', { class: 'em', text: o.em }),
      h('div', { class: 'grow' }, [h('div', { class: 'k', text: o.kicker }), h('div', { class: 't', text: o.title }), o.sub ? h('div', { class: 's', text: o.sub }) : null]),
      h('div', { class: 'tick', 'aria-hidden': 'true', html: o.done ? '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>' : '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>' })]);
  }
  function tile(em, t, s, fn, badge, cls) {
    return h('button', { class: 'tile ' + (cls || ''), onclick: fn }, [
      h('div', { class: 'em', text: em }), h('div', { class: 't', text: t }), h('div', { class: 's', text: s }),
      badge ? h('div', { class: 'badge', text: String(badge) }) : null]);
  }

  // =============== All modules ===============
  var MOD_GROUPS = [['Words and numbers', ['english', 'maths', 'arabic']], ['Science', ['physics', 'chemistry', 'biology', 'earth']], ['Our world and me', ['world', 'life', 'money', 'health', 'feelings']], ['Thinking and making', ['ai', 'coding', 'art', 'music']]];
  function miniRing(pct) {
    var C = 2 * Math.PI * 15;
    return h('div', { class: 'mring', html: '<svg viewBox="0 0 36 36" width="36" height="36" aria-hidden="true"><circle cx="18" cy="18" r="15" class="rt"/><circle cx="18" cy="18" r="15" class="rf" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + (C * (1 - pct)).toFixed(1) + '"/></svg>' });
  }
  SCREENS.modules = function () {
    var el = screen('Learn', 'home', { cls: 'modsscreen' });
    var doneAll = 0; CM.LESSON_MODULES.forEach(function (m) { doneAll += Math.min(3 * TRACK, posOf(m)); });
    el.appendChild(h('div', { class: 'learnhero' }, [h('div', { class: 'lh-em', text: '🗺️' }), h('div', { class: 'grow' }, [h('h2', { text: CM.LESSON_MODULES.length + 1 + ' subjects to explore' }), h('p', { text: 'Each one has 90 lessons in three levels. Tap one to see its path.' })])]));
    MOD_GROUPS.forEach(function (gr) {
      el.appendChild(h('div', { class: 'section-title', text: gr[0] }));
      var g = h('div', { class: 'mods' }); el.appendChild(g);
      gr[1].forEach(function (m) {
        var mi = moduleInfo(m);
        if (m === 'music') {
          var ms = musicStats();
          g.appendChild(h('button', { class: 'mod', style: '--accent:' + mi.color, onclick: function () { openMusic(''); } }, [
            h('div', { class: 'em', text: mi.em }), h('div', { class: 't', text: mi.name }), h('div', { class: 's', text: mi.blurb }),
            h('div', { class: 'lvl', text: ms.lessons ? ms.lessons + ' music lessons done' : 'Opens the studio' })]));
          return;
        }
        var p = posOf(m), off = state.settings.off.indexOf(m) >= 0, finished = p >= 3 * TRACK;
        g.appendChild(h('button', { class: 'mod' + (off ? ' off' : ''), style: '--accent:' + mi.color, onclick: function () { go('module', { m: m }); } }, [
          p > 0 ? miniRing(Math.min(1, p / (3 * TRACK))) : null,
          h('div', { class: 'em', text: mi.em }), h('div', { class: 't', text: mi.name }), h('div', { class: 's', text: mi.blurb }),
          h('div', { class: 'lvl', text: finished ? 'All done! 🏆' : 'Lesson ' + (p % TRACK + 1) + ' of 30' }),
          off ? h('div', { class: 'small muted', text: 'Paused by a grown-up' }) : null]));
      });
    });
  };

  // =============== Module skill map ===============
  SCREENS.module = function (arg, tok) {
    var m = arg.m, mi = moduleInfo(m), p = posOf(m), band = arg.band || Math.min(3, bandOfPos(p));
    var el = screen(mi.name, 'modules', { accent: mi.color, cls: 'modscreen' });
    var pctAll = Math.min(1, p / (3 * TRACK));
    el.appendChild(h('div', { class: 'modhero' }, [h('div', { class: 'mh-em', text: mi.em }), h('div', { class: 'grow' }, [h('p', { text: mi.blurb }),
      h('div', { class: 'mh-bar' }, [h('i', { style: 'width:' + Math.round(pctAll * 100) + '%' })]), h('div', { class: 'small', text: Math.round(pctAll * 100) + '% of the whole path' })])]));
    var tabs = h('div', { class: 'tabs', role: 'tablist' });
    [1, 2, 3].forEach(function (b) { tabs.appendChild(h('button', { class: 'tab' + (b === band ? ' on' : ''), role: 'tab', 'aria-selected': String(b === band), text: 'Ages ' + BAND_LABEL[b], onclick: function () { go('module', { m: m, band: b }, { noPush: true }); } })); });
    el.appendChild(tabs);
    var bub = Bubble(mi.host); el.appendChild(bub.el);
    var body = h('div', { class: 'mapbody' }, [h('p', { class: 'muted center', text: 'Loading…' })]); el.appendChild(body);
    var next = trackId(m, p);
    loadFile(m + '-' + band).then(function (r) {
      if (!alive(tok)) return;
      body.innerHTML = '';
      if (!r.ok) { body.appendChild(missingBox(r.why)); bub.set(r.why === 'missing' ? 'These lessons are still being made. Try another level!' : 'I need the internet once to fetch these lessons.'); return; }
      var d = r.data, doneN = d.lessons.filter(function (l) { return state.done[l.id]; }).length;
      bub.set(doneN ? 'You have done ' + doneN + ' of 30 lessons here. Tap any stone to play!' : 'Tap a stone to start a lesson!');
      var map = h('div', { class: 'map' }); body.appendChild(map);
      var k = 0;
      d.units.forEach(function (u) {
        var ls = d.lessons.filter(function (l) { return l.unit === u.id; });
        if (!ls.length) return;
        var path = h('div', { class: 'path' });
        ls.forEach(function (l) {
          var s = state.done[l.id] || 0, isNext = l.id === next;
          var x = Math.sin(k++ * 0.9).toFixed(2);
          path.appendChild(h('button', { class: 'stone' + (s ? ' done' : '') + (isNext ? ' next' : ''), style: '--x:' + x, 'aria-label': 'Lesson ' + parseId(l.id).n + ': ' + l.title, onclick: function () { go('lesson', { id: l.id, from: 'module', fromArg: { m: m, band: band } }); } }, [
            h('div', { class: 'n', text: String(parseId(l.id).n) }),
            h('div', { class: 'lt', text: l.title }),
            s ? h('div', { class: 'stars', html: starsHtml(s) }) : isNext ? h('div', { class: 'next-tag', text: 'Next' }) : null]));
        });
        map.appendChild(h('div', { class: 'unit' }, [h('div', { class: 'unit-h' }, [h('span', { class: 'uno', text: 'Unit ' + (d.units.indexOf(u) + 1) }), h('b', { text: u.title }), h('span', { class: 'small muted', text: (CM.SKILLS[m] || {})[u.skill] || '' })]), path]));
      });
      // skills with mastery
      var sk = h('div', { class: 'panel skills' }, [h('h2', { text: '🎯 Skills at this level' })]);
      Object.keys(CM.SKILLS[m] || {}).forEach(function (s) {
        var ls = d.lessons.filter(function (l) { return l.skill === s; });
        if (!ls.length) return;
        var got = ls.reduce(function (n, l) { return n + (state.done[l.id] || 0); }, 0), pct = Math.round(got / (3 * ls.length) * 100);
        sk.appendChild(h('div', { class: 'skill' }, [h('div', { class: 'row between' }, [h('span', { text: CM.SKILLS[m][s] }), h('span', { class: 'small muted', text: pct + '%' })]),
          h('div', { class: 'bar' }, [h('i', { style: 'width:' + pct + '%' })])]));
      });
      body.appendChild(sk);
    });
  };
  function missingBox(why) {
    return h('div', { class: 'panel center-text' }, [h('div', { class: 'em big', text: why === 'missing' ? '🛠️' : '📶' }),
      h('h2', { text: why === 'missing' ? 'Coming soon!' : 'Needs the internet once' }),
      h('p', { class: 'muted', text: why === 'missing' ? 'These lessons are still being made. Try another module or level.' : 'You are offline and this part is not saved on this device yet. Connect once, or ask a grown-up to tap "Download all lessons" in Grown-ups.' })]);
  }

  // =============== Shared player bits ===============
  function makeCtx(bub, hostKey, band) {
    return {
      say: function (t, k) { return bub.say(t, k || hostKey); },
      sfx: SFX, cur: state.settings.cur, band: band, name: childName(), buddy: buddy().name, host: hostKey,
      wait: function (ms) { return TEST ? Promise.resolve() : wait(ms); },
      test: TEST,
      onHandle: function (hd) { if (typeof window.CM_ON_HANDLE === 'function') window.CM_ON_HANDLE(hd); }
    };
  }
  function noEngine(host, label) {
    return new Promise(function (res) {
      host.appendChild(h('div', { class: 'panel center-text' }, [h('p', { text: 'This ' + label + ' could not open. Ask a grown-up to reload the app.' }),
        h('button', { class: 'btn', text: 'Skip ▶', onclick: function () { res(null); } })]));
    });
  }
  function runActivity(host, act, ctx) {
    if (!window.CMA || !CMA.activity) return noEngine(host, 'activity').then(function () { return { mistakes: 0, steps: 1 }; });
    try { return Promise.resolve(CMA.activity(host, act, ctx)).then(function (r) { return r || { mistakes: 0, steps: 1 }; }); }
    catch (e) { console.warn(e); host.innerHTML = ''; return noEngine(host, 'activity').then(function () { return { mistakes: 0, steps: 1 }; }); }
  }
  function runQuestion(host, q, ctx) {
    if (!window.CMA || !CMA.question) return noEngine(host, 'question').then(function () { return { right: true, tries: 0, skipped: true }; });
    try { return Promise.resolve(CMA.question(host, q, ctx)).then(function (r) { return r || { right: true, tries: 1 }; }); }
    catch (e) { console.warn(e); host.innerHTML = ''; return noEngine(host, 'question').then(function () { return { right: true, tries: 0, skipped: true }; }); }
  }
  function progressBar() { var i = h('i'); var el = h('div', { class: 'progress', role: 'progressbar' }, [i]); return { el: el, set: function (n, t) { i.style.width = Math.round(n / Math.max(1, t) * 100) + '%'; } }; }
  function nextBtn(label, cls) { return h('button', { class: 'btn ' + (cls || 'go'), text: label || 'Next ▶' }); }
  function addMiss(ref, skill) {
    CM.reviewMiss(state.review, ref, skill, today());
    state.misses[skill] = (state.misses[skill] || 0) + 1;
    if (state.review.length > 150) { state.review.sort(function (a, b) { return a.due < b.due ? -1 : 1; }); state.review = state.review.slice(-150); }
  }

  // =============== Lesson player ===============
  SCREENS.lesson = function (arg, tok) {
    var p = parseId(arg.id); if (!p) return go('home', null, { noPush: true });
    var mi = moduleInfo(p.m);
    var prog = progressBar();
    var el = screen(mi.em + ' ' + mi.name, arg.from || 'home', { parentArg: arg.fromArg, accent: mi.color, cls: 'lesson', right: prog.el });
    var bub = Bubble(mi.host); el.appendChild(bub.el);
    var stage = h('div', { class: 'stage' }); el.appendChild(stage);
    stage.appendChild(h('p', { class: 'muted center', text: 'Loading…' }));
    loadFile(p.file).then(function (r) {
      if (!alive(tok)) return;
      stage.innerHTML = '';
      var L = r.ok && lessonOf(arg.id);
      if (!L) { stage.appendChild(missingBox(r.ok ? 'missing' : r.why)); return; }
      play(L).catch(function (e) { if (e !== STOP) { console.error(e); stage.appendChild(h('p', { class: 'muted', text: 'Something went wrong. Please go back and try again.' })); } });
    });
    async function play(L) {
      var ctx = makeCtx(bub, mi.host, p.band);
      var steps = 3 + L.practice.length + 3, at = 0;
      function step() { prog.set(++at, steps); }
      prog.set(0, steps);
      // 1. Story
      stage.innerHTML = '';
      var scene = h('div', { class: 'scene', text: L.scene || mi.em }); stage.appendChild(scene);
      stage.appendChild(h('h2', { class: 'ltitle', text: L.title }));
      var skip = false, row = h('div', { class: 'row center' }), nb = nextBtn('Next ▶');
      row.appendChild(h('button', { class: 'btn small alt', text: 'Skip story', onclick: function () { skip = true; stopSpeech(); nb.click(); } }));
      row.appendChild(nb); stage.appendChild(row);
      for (var i = 0; i < L.story.length && !skip; i++) {
        bub.say(L.story[i][1], L.story[i][0]);
        await tap(nb); guard(tok); stopSpeech(); SFX.tap();
      }
      step();
      // 2. Goal
      stage.innerHTML = '';
      stage.appendChild(h('div', { class: 'goal' }, [h('div', { class: 'k', text: '🎯 Today' }), h('div', { class: 't' }, [R(L.goal)]),
        h('div', { class: 'ways', 'aria-label': 'How we learn today' }, waysFor(L, p.m).map(function (x) { return h('span', { class: 'way', text: x }); }))]));
      var go1 = nextBtn("Let's go! 🚀"); stage.appendChild(h('div', { class: 'center' }, [go1]));
      bub.say('Today: ' + L.goal);
      await tap(go1); guard(tok); stopSpeech(); step();
      // 3. Hands-on
      stage.innerHTML = '';
      stage.appendChild(h('div', { class: 'phase', text: '🖐️ Hands-on' }));
      var host = h('div', { class: 'cma-host' }); stage.appendChild(host);
      if (L.activity.say) bub.set(L.activity.say);
      var act = await runActivity(host, L.activity, ctx); guard(tok); step();
      // 4. Practice
      var misses = 0, missedIdx = [];
      for (var q = 0; q < L.practice.length; q++) {
        stage.innerHTML = '';
        stage.appendChild(h('div', { class: 'phase', text: '✏️ Practice ' + (q + 1) + ' of ' + L.practice.length }));
        var qh = h('div', { class: 'cma-host' }); stage.appendChild(qh);
        var res = await runQuestion(qh, L.practice[q], ctx); guard(tok);
        if (!res.right && !res.skipped) { misses++; missedIdx.push(q); addMiss(L.id + '#' + q, p.m + '.' + L.skill); save(); }
        step();
      }
      // 5. Reflect (metacognition): how did that feel? Tricky lessons come back sooner in the warm-up.
      stage.innerHTML = '';
      stage.appendChild(h('div', { class: 'phase', text: '🤔 How did that feel?' }));
      var fb = h('div', { class: 'reflect' }); stage.appendChild(fb);
      bub.say('How did that feel, {name}?');
      var feel = await new Promise(function (res2) {
        [['easy', '😀', 'Easy'], ['ok', '🙂', 'OK'], ['tricky', '🤔', 'Tricky']].forEach(function (x) {
          fb.appendChild(h('button', { class: 'feel', onclick: function () { res2(x[0]); } }, [h('span', { class: 'em', text: x[1] }), x[2]]));
        });
      });
      guard(tok); stopSpeech(); SFX.tap();
      state.reflect[L.id] = { f: feel, day: today() };
      if (feel === 'tricky' && !missedIdx.length && L.practice.length) addMiss(L.id + '#' + (L.practice.length - 1), p.m + '.' + L.skill);
      save();
      await bub.say(feel === 'tricky' ? 'Thank you for telling me. Tricky means your brain is growing! We will practise this again soon.' : feel === 'easy' ? 'Brilliant! Can you teach it to someone at home?' : 'Good honest thinking. Practice makes it easier.');
      guard(tok); step();
      // 6. Home activity
      stage.innerHTML = '';
      var hm = L.home || {};
      var homeCard = h('div', { class: 'homecard' }, [
        h('div', { class: 'k', text: '🏠 Try it at home' + (hm.time ? ' · ' + hm.time : '') }),
        h('h2', {}, [R(hm.title || 'Home activity')]),
        hm.materials && hm.materials.length ? h('div', { class: 'mat' }, [h('b', { text: 'You need: ' })].concat(hm.materials.map(function (x, i) { return h('span', { class: 'chip' }, [R(x)]); }))) : null,
        h('ol', { class: 'steps' }, (hm.steps || []).map(function (s) { return h('li', {}, [R(s)]); })),
        hm.safety ? h('div', { class: 'safety' }, [h('b', { text: '⚠️ Safety: ' }), R(hm.safety)]) : null]);
      stage.appendChild(homeCard);
      var did = h('button', { class: 'btn green', text: 'We did it ✅' }), later = h('button', { class: 'btn alt', text: 'Later ⏰' });
      stage.appendChild(h('div', { class: 'row center' }, [later, did]));
      bub.say('Here is something to try at home with a grown-up: ' + (hm.title || ''));
      var homeChoice = await new Promise(function (res2) { did.onclick = function () { res2('done'); }; later.onclick = function () { res2('later'); }; });
      guard(tok); stopSpeech();
      var prevHome = state.homeActs[L.id];
      if (homeChoice === 'done' || !prevHome || prevHome.status !== 'done') state.homeActs[L.id] = { status: homeChoice, day: today() };
      if (homeChoice === 'done') { logOf(today()).home.push(L.id); SFX.good(); }
      step();
      // 6. Finish: stars, sticker, remember
      var items = (act.steps || 1) + L.practice.length, mistakes = (act.mistakes || 0) + misses;
      var stars = CM.starsFor(mistakes, items), before = state.done[L.id] || 0;
      state.done[L.id] = Math.max(before, stars);
      if (state.pos[p.m] == null) state.pos[p.m] = 0;
      if (parseTrack(L.id) === state.pos[p.m]) state.pos[p.m]++;
      var t = today();
      state.history[t] = (state.history[t] || []).concat([p.m]);
      var lg = logOf(t); if (lg.lessons.indexOf(L.id) < 0) lg.lessons.push(L.id);
      state.attempts.push({ id: L.id, day: t, stars: stars, mistakes: mistakes, items: items, missed: missedIdx, skill: p.m + '.' + L.skill, feel: feel });
      if (state.attempts.length > 800) state.attempts = state.attempts.slice(-800);
      var sticker = (!before || (stars === 3 && before < 3)) ? giveSticker() : null;
      save(); step();
      await reward({ stars: stars, sticker: sticker, title: stars === 3 ? 'Amazing, ' + childName() + '!' : 'Well done, ' + childName() + '!', remember: L.remember, who: mi.host });
      guard(tok);
      go(arg.from || 'home', arg.fromArg, { noPush: true });
    }
  };

  // =============== Why player (Curio) ===============
  SCREENS.why = function (arg, tok) {
    var b = /^why-(\d)-/.exec(arg.id || ''); if (!b) return go('home', null, { noPush: true });
    var mi = moduleInfo('why'), band = +b[1];
    var prog = progressBar();
    var el = screen('❓ Why of the day', arg.from || 'home', { parentArg: arg.fromArg, accent: mi.color, cls: 'lesson why', right: prog.el });
    var bub = Bubble('curio'); el.appendChild(bub.el);
    var stage = h('div', { class: 'stage' }); el.appendChild(stage);
    stage.appendChild(h('p', { class: 'muted center', text: 'Loading…' }));
    loadFile('why-' + band).then(function (r) {
      if (!alive(tok)) return;
      stage.innerHTML = '';
      var W = r.ok && whyOf(arg.id);
      if (!W) { stage.appendChild(missingBox(r.ok ? 'missing' : r.why)); return; }
      play(W).catch(function (e) { if (e !== STOP) { console.error(e); stage.appendChild(h('p', { class: 'muted', text: 'Something went wrong. Please go back and try again.' })); } });
    });
    async function play(W) {
      var ctx = makeCtx(bub, 'curio', band), steps = 5, at = 0;
      function step() { prog.set(++at, steps); }
      prog.set(0, steps);
      // question + guesses
      stage.innerHTML = '';
      stage.appendChild(h('div', { class: 'scene', text: W.em || '❓' }));
      stage.appendChild(h('h2', { class: 'ltitle' }, [R(W.q)]));
      stage.appendChild(h('div', { class: 'phase', text: '🤔 What do you think?' }));
      var g = h('div', { class: 'guesses' }); stage.appendChild(g);
      var chosen = new Promise(function (res) {
        (W.think || []).forEach(function (t) { g.appendChild(h('button', { class: 'guess', onclick: function () { this.classList.add('picked'); res(t); } }, [R(t)])); });
        g.appendChild(h('button', { class: 'guess other', onclick: function () { res(null); } }, ['💭 Something else']));
      });
      bub.say(W.q + ' What do you think?');
      await chosen; guard(tok); SFX.tap();
      await bub.say(pick(['Great thinking! Lots of people wonder that.', 'Ooh, interesting idea! Let\'s find out.', 'I love your thinking! Here\'s what scientists found.'])); guard(tok); step();
      // answer, one sentence at a time
      var ans = W.answer || [];
      for (var i = 0; i < ans.length; i++) {
        stage.innerHTML = '';
        stage.appendChild(h('div', { class: 'scene big', text: W.em || '💡' }));
        stage.appendChild(h('div', { class: 'answer' }, ans.slice(0, i + 1).map(function (s, k) { return h('p', { class: k === i ? 'now' : '' }, [R(s)]); })));
        var nb = nextBtn(i === ans.length - 1 ? 'Got it ▶' : 'Next ▶'); stage.appendChild(h('div', { class: 'center' }, [nb]));
        bub.say(ans[i]);
        await tap(nb); guard(tok); stopSpeech();
      }
      step();
      // try it
      stage.innerHTML = '';
      stage.appendChild(h('div', { class: 'homecard' }, [h('div', { class: 'k', text: '🔍 Try it' }), h('p', { class: 'big' }, [R(W.tryit || '')])]));
      var ok = nextBtn('I\'ll try it! 👍'); stage.appendChild(h('div', { class: 'center' }, [ok]));
      bub.say(W.tryit || '');
      await tap(ok); guard(tok); stopSpeech(); step();
      // check question
      var right = true;
      if (W.check) {
        stage.innerHTML = '';
        stage.appendChild(h('div', { class: 'phase', text: '✅ Quick check' }));
        var qh = h('div', { class: 'cma-host' }); stage.appendChild(qh);
        var res = await runQuestion(qh, W.check, ctx); guard(tok);
        right = res.right || res.skipped;
        if (!right) { addMiss(W.id + '#c', 'why.why'); }
      }
      step();
      // remember
      var t = today(), wb = band, lg = logOf(t);
      if (whyIdFor(wb, state.whyPos[wb] || 0) === W.id) state.whyPos[wb] = (state.whyPos[wb] || 0) + 1;
      state.whyDone[W.id] = t; lg.why = W.id;
      var sticker = (Object.keys(state.whyDone).length % 5 === 0) ? giveSticker() : null;
      save(); step();
      await reward({ title: right ? 'Brilliant thinking!' : 'Now you know!', remember: W.remember, sticker: sticker, who: 'curio' });
      guard(tok);
      go(arg.from || 'home', arg.fromArg, { noPush: true });
    }
  };

  // =============== Review (warm-up and practice) ===============
  function refParts(ref) {
    var x = /^(.+)#(\w+)$/.exec(ref || ''); if (!x) return null;
    var w = /^why-(\d)-/.exec(x[1]);
    return w ? { kind: 'why', id: x[1], file: 'why-' + w[1], band: +w[1] } : { kind: 'lesson', id: x[1], idx: +x[2], file: (parseId(x[1]) || {}).file, band: (parseId(x[1]) || {}).band };
  }
  SCREENS.review = function (arg, tok) {
    arg = arg || {};
    var prog = progressBar();
    var el = screen(arg.warm ? '🔁 Warm-up' : '🔁 Practice', 'home', { accent: '#14b8a6', cls: 'lesson review', right: prog.el });
    var bub = Bubble('buddy'); el.appendChild(bub.el);
    var stage = h('div', { class: 'stage' }); el.appendChild(stage);
    var t = today(), due = CM.reviewDue(state.review, t, arg.n || 8);
    if (!due.length) {
      bub.say('Nothing to practise right now. Everything tricky is fixed. Amazing!');
      stage.appendChild(h('div', { class: 'center' }, [h('button', { class: 'btn green', text: '🏠 Home', onclick: function () { go('home', null, { noPush: true }); } })]));
      if (arg.warm) { logOf(t).review = true; save(); }
      return;
    }
    var files = {}; due.forEach(function (it) { var rp = refParts(it.ref); if (rp && rp.file) files[rp.file] = 1; });
    stage.appendChild(h('p', { class: 'muted center', text: 'Loading…' }));
    Promise.all(Object.keys(files).map(loadFile)).then(function () {
      if (!alive(tok)) return;
      var qs = [];
      due.forEach(function (it) {
        var rp = refParts(it.ref); if (!rp) return;
        var q = null, band = rp.band || 1, mod = 'why';
        if (rp.kind === 'why') { var w = whyOf(rp.id); q = w && w.check; }
        else { var L = lessonOf(rp.id); q = L && L.practice[rp.idx]; mod = parseId(rp.id).m; }
        if (q) qs.push({ it: it, q: q, band: band, host: moduleInfo(mod).host });
      });
      play(qs).catch(function (e) { if (e !== STOP) console.error(e); });
    });
    async function play(qs) {
      stage.innerHTML = '';
      if (!qs.length) { bub.say('Your practice questions need the internet once. Try again later!'); stage.appendChild(missingBox('offline')); return; }
      await bub.say(arg.warm ? 'Warm-up time! These were tricky before. Let\'s see if they are easy now.' : 'Welcome to practice! These were tricky before.'); guard(tok);
      var right = 0;
      for (var i = 0; i < qs.length; i++) {
        prog.set(i, qs.length);
        stage.innerHTML = '';
        stage.appendChild(h('div', { class: 'phase', text: 'Question ' + (i + 1) + ' of ' + qs.length }));
        var qh = h('div', { class: 'cma-host' }); stage.appendChild(qh);
        var res = await runQuestion(qh, qs[i].q, makeCtx(bub, qs[i].host, qs[i].band)); guard(tok);
        if (res.skipped) continue;
        if (res.right) { right++; state.review = CM.reviewHit(state.review, qs[i].it.ref, today()); }
        else addMiss(qs[i].it.ref, qs[i].it.skill);
        save();
      }
      prog.set(1, 1);
      if (arg.warm) logOf(today()).review = true;
      save();
      await reward({ title: right === qs.length ? 'All correct!' : 'Practice done!', remember: 'Things we practise become easy. You got ' + right + ' of ' + qs.length + ' right first time!' });
      guard(tok);
      go('home', null, { noPush: true });
    }
  };

  // =============== Sticker book ===============
  SCREENS.stickers = function () {
    var el = screen('Sticker book', 'home');
    el.appendChild(h('div', { class: 'learnhero stickhero' }, [h('div', { class: 'lh-em', text: '🏅' }), h('div', { class: 'grow' }, [h('h2', { text: state.stickers.length + ' of ' + STICKERS.length + ' stickers' }),
      h('div', { class: 'mh-bar' }, [h('i', { style: 'width:' + Math.round(state.stickers.length / STICKERS.length * 100) + '%' })]), h('p', { text: '⭐ ' + totalStars() + ' stars · 🔥 ' + streak() + ' day streak' })])]));
    var bub = Bubble('buddy'); el.appendChild(bub.el);
    bub.set(state.stickers.length ? 'Look at all your stickers, {name}!' : 'Finish a lesson to win your first sticker!');
    var grid = h('div', { class: 'stickers' });
    STICKERS.forEach(function (s) { var has = state.stickers.indexOf(s) >= 0; grid.appendChild(h('div', { class: 'sticker' + (has ? '' : ' empty'), text: has ? s : '?' })); });
    el.appendChild(h('div', { class: 'panel' }, [grid]));
  };

  // =============== Grown-ups ===============
  function grownScreen(title, active) {
    var el = screen('Grown-ups', 'home', { noStars: true, cls: 'grown' });
    var tabs = h('div', { class: 'tabs gtabs noprint' });
    [['grown', '📊 Overview'], ['report', '📝 Weekly report'], ['bench', '🎯 Benchmarks'], ['syllabus', '📚 Syllabus'], ['teach', '🧭 How we teach'], ['settings', '⚙️ Settings']].forEach(function (x) {
      tabs.appendChild(h('button', { class: 'tab' + (x[0] === active ? ' on' : ''), text: x[1], onclick: function () { go(x[0], null, { noPush: true }); } }));
    });
    el.appendChild(tabs);
    return el;
  }
  function weekRange(k) { var s = weekStartOf(k); return { from: s, to: CM.addDays(s, 6) }; }
  function attemptsIn(from, to) {
    var best = {};
    state.attempts.forEach(function (a) { if (a.day >= from && a.day <= to) { if (!best[a.id] || a.stars > best[a.id].stars) best[a.id] = a; } });
    return Object.keys(best).map(function (k) { return best[k]; });
  }
  function weakSpots(n) {
    return Object.keys(state.misses).filter(function (s) { return s !== 'why.why'; }).sort(function (a, b) { return state.misses[b] - state.misses[a]; }).slice(0, n || 5)
      .map(function (s) { var p = s.split('.'); return { skill: s, n: state.misses[s], label: ((CM.SKILLS[p[0]] || {})[p[1]] || p[1]) + ' (' + moduleInfo(p[0]).name + ')' }; });
  }
  function filesFor(ids) { var f = {}; ids.forEach(function (id) { var p = parseId(id); if (p) f[p.file] = 1; }); return Object.keys(f); }
  function lessonLabel(id) { var L = lessonOf(id), p = parseId(id); return (L ? L.title : 'Lesson ' + p.n) + ' (' + moduleInfo(p.m).name + ', ' + BAND_LABEL[p.band] + ' #' + p.n + ')'; }

  SCREENS.grown = function (arg, tok) {
    var el = grownScreen('Overview', 'grown'), t = today(), wk = weekRange(t), plan = todayPlan();
    var body = h('div', { class: 'gbody' }); el.appendChild(body);
    var weekPlan = simulate(wk.from, wk.to), att = attemptsIn(wk.from, wk.to);
    var ids = plan.ids.concat([].concat.apply([], weekPlan.map(function (d) { return d.ids; }))).concat(att.map(function (a) { return a.id; }));
    Promise.all(filesFor(ids).map(loadFile)).then(function () {
      if (!alive(tok)) return;
      function panel(title, kids) { body.appendChild(h('div', { class: 'panel' }, [h('h2', { text: title })].concat(kids))); }
      // today
      panel('📅 Today · ' + fmtDay(t), plan.school ? [h('ul', { class: 'plain' }, plan.ids.map(function (id) {
        return h('li', {}, [(logOf(t).lessons.indexOf(id) >= 0 ? '✅ ' : '⬜ ') + lessonLabel(id)]); }).concat([
        h('li', { text: (logOf(t).why ? '✅ ' : '⬜ ') + 'Why of the day' + (plan.why ? '' : ' (all done!)') }),
        h('li', { text: (logOf(t).review ? '✅ ' : '⬜ ') + 'Warm-up: ' + dueReview(t).length + ' due for review' + (plan.reviewDay ? ' (review day: longer review)' : '') })]))]
        : [h('p', { class: 'muted', text: 'Not a school day. Free explore.' })]);
      // this week
      panel('🗓️ This week · ' + fmtDay(wk.from) + ' – ' + fmtDay(wk.to), [h('table', { class: 'tbl' }, [h('tbody', {}, weekPlan.map(function (d) {
        return h('tr', { class: d.day === t ? 'now' : '' }, [h('th', { text: DOW[CM.parseDay(d.day).getDay()] + ' ' + CM.parseDay(d.day).getDate() }),
          h('td', { text: d.ids.length ? d.ids.map(function (id) { return (d.past || (peekLog(d.day).lessons.indexOf(id) >= 0) ? '✅ ' : '') + moduleInfo(parseId(id).m).em + ' ' + ((lessonOf(id) || {}).title || moduleInfo(parseId(id).m).name); }).join(' · ') : (d.past ? 'No lessons' : '–') })]);
      }))])]);
      // done this week
      var whyN = Object.keys(state.whyDone).filter(function (k) { return state.whyDone[k] >= wk.from && state.whyDone[k] <= wk.to; }).length;
      var homeN = Object.keys(state.homeActs).filter(function (k) { var x = state.homeActs[k]; return x.status === 'done' && x.day >= wk.from && x.day <= wk.to; }).length;
      body.appendChild(h('div', { class: 'stats' }, [stat(att.length, 'lessons'), stat(whyN, 'why questions'), stat(homeN, 'home activities'), stat(streak(), 'day streak')]));
      // daily routines this week
      var wkDays = []; for (var di = 0; di < 7; di++) wkDays.push(CM.addDays(wk.from, di));
      var moods = wkDays.map(function (d) { var m = moodOf(state.checkin[d]); return m ? DOW[CM.parseDay(d).getDay()] + ' ' + m.em : null; }).filter(Boolean);
      function cnt(k) { return wkDays.filter(function (d) { return peekLog(d)[k]; }).length; }
      var musicN = wkDays.filter(musicDone).length;
      var tricky = Object.keys(state.reflect).filter(function (k) { var r = state.reflect[k]; return r.f === 'tricky' && r.day >= wk.from && r.day <= wk.to; });
      panel('🌈 Daily routines this week', [h('ul', { class: 'plain' }, [
        h('li', { text: '☀️ Check-in: ' + (moods.length ? moods.join(' · ') : 'not yet') }),
        h('li', { text: '⚡ Quick Facts: ' + cnt('facts') + ' days · now level ' + factLevel() + ' (' + CMR.FACT_LEVELS[factLevel() - 1].name + ')' }),
        h('li', { text: '🔤 Sounds and Words: ' + cnt('words') + ' days · now level ' + wordLevel() + ' (' + CMR.WORD_LEVELS[wordLevel() - 1].name + ')' }),
        h('li', { text: '🤸 Move breaks: ' + cnt('move') + ' · 🎵 Music days: ' + musicN + ' · 🧪 Project steps: ' + cnt('project') }),
        h('li', { text: '🤔 Felt tricky: ' + (tricky.length ? tricky.map(lessonLabel).join('; ') : 'nothing this week') })]),
        h('p', { class: 'small muted', text: 'A "sad", "worried" or "cross" check-in more than twice in a week is worth a gentle chat.' })]);
      // progress per module
      var pm = h('div', { class: 'progmods' });
      CM.LESSON_MODULES.forEach(function (m) {
        var mi = moduleInfo(m), p = posOf(m), off = state.settings.off.indexOf(m) >= 0;
        pm.appendChild(h('div', { class: 'pmod' + (off ? ' off' : ''), style: '--accent:' + mi.color }, [h('div', { class: 'row between' }, [h('b', { text: mi.em + ' ' + mi.name }), h('span', { class: 'small muted', text: p >= 90 ? 'all levels done' : 'ages ' + BAND_LABEL[bandOfPos(p)] + ' · lesson ' + (p % TRACK + 1) + ' of 30' + (off ? ' · paused' : '') })]),
          h('div', { class: 'bar' }, [h('i', { style: 'width:' + Math.round(Math.min(90, p) / 90 * 100) + '%' })])]));
      });
      var msx = musicStats();
      pm.appendChild(h('div', { class: 'pmod', style: '--accent:' + moduleInfo('music').color }, [h('div', { class: 'row between' }, [h('b', { text: '🎵 Music Studio' }), h('span', { class: 'small muted', text: msx.lessons + ' of ' + msx.total + ' lessons · ' + msx.songs + ' songs played' })]),
        h('div', { class: 'bar' }, [h('i', { style: 'width:' + Math.round(msx.lessons / Math.max(1, msx.total) * 100) + '%' })])]));
      panel('📈 Progress by module', [pm, h('p', { class: 'small muted', text: 'Each module has 3 levels (ages 4–6, 7–8, 9–10) of 30 lessons. The bar shows the whole journey.' })]);
      // weak spots
      var ws = weakSpots(5);
      panel('🎯 Weak spots', ws.length ? [h('ul', { class: 'plain' }, ws.map(function (w) { return h('li', { text: w.label + ' – ' + w.n + ' miss' + (w.n > 1 ? 'es' : '') }); })), h('p', { class: 'small muted', text: 'Missed questions come back in the daily warm-up until they are answered right several times.' })] : [h('p', { class: 'muted', text: 'No weak spots yet. 🎉' })]);
      // home activities
      var acts = Object.keys(state.homeActs), done = acts.filter(function (k) { return state.homeActs[k].status === 'done'; }), later = acts.filter(function (k) { return state.homeActs[k].status === 'later'; });
      Promise.all(filesFor(later.concat(done.slice(-5))).map(loadFile)).then(function () {
        if (!alive(tok)) return;
        panel('🏠 Home activities', [h('p', { text: done.length + ' done in total.' }),
          later.length ? h('div', {}, [h('b', { text: 'Saved for later:' }), h('ul', { class: 'plain' }, later.slice(-8).map(function (id) { var L = lessonOf(id); return h('li', {}, [h('a', { href: '#', text: L && L.home ? fill(L.home.title) : id, onclick: function (e) { e.preventDefault(); showHome(id); } })]); }))]) : h('p', { class: 'muted small', text: 'Nothing saved for later.' })]);
      });
    });
  };
  function stat(n, label) { return h('div', { class: 'stat' }, [h('b', { text: String(n) }), h('span', { text: label })]); }
  function showHome(id) {
    var L = lessonOf(id); if (!L || !L.home) return;
    var hm = L.home;
    modal([h('h2', {}, [R(hm.title)]), h('p', { class: 'muted', text: hm.time || '' }),
      hm.materials ? h('p', {}, [h('b', { text: 'You need: ' }), R(hm.materials.join(', '))]) : null,
      h('ol', { class: 'steps left' }, (hm.steps || []).map(function (s) { return h('li', {}, [R(s)]); })),
      hm.safety ? h('div', { class: 'safety' }, [R('⚠️ ' + hm.safety)]) : null,
      h('div', { class: 'row center' }, [h('button', { class: 'btn alt', text: 'Close', onclick: closeOverlay }),
        h('button', { class: 'btn green', text: 'We did it ✅', onclick: function () { state.homeActs[id] = { status: 'done', day: today() }; logOf(today()).home.push(id); save(); closeOverlay(); go('grown', null, { noPush: true }); } })])]);
  }

  // Weekly report
  function buildReport(wk) {
    var att = attemptsIn(wk.from, wk.to);
    var nextWk = { from: CM.addDays(wk.from, 7), to: CM.addDays(wk.to, 7) };
    var preview = nextWk.to < today() ? [] : simulate(today(), nextWk.to).filter(function (d) { return d.day >= nextWk.from; });
    var whys = Object.keys(state.whyDone).filter(function (k) { return state.whyDone[k] >= wk.from && state.whyDone[k] <= wk.to; });
    var homes = Object.keys(state.homeActs).filter(function (k) { var x = state.homeActs[k]; return x.status === 'done' && x.day >= wk.from && x.day <= wk.to; });
    return { wk: wk, att: att, preview: preview, whys: whys, homes: homes, nextWk: nextWk };
  }
  function reportData(rep) {
    var byMod = {};
    rep.att.forEach(function (a) { var m = parseId(a.id).m; (byMod[m] = byMod[m] || []).push(a); });
    var strong = {}, weak = {};
    rep.att.forEach(function (a) { if (a.stars === 3) strong[a.skill] = (strong[a.skill] || 0) + 1; if (a.missed && a.missed.length) weak[a.skill] = (weak[a.skill] || 0) + a.missed.length; });
    function lab(s) { var p = s.split('.'); return ((CM.SKILLS[p[0]] || {})[p[1]] || p[1]) + ' (' + moduleInfo(p[0]).name + ')'; }
    var strengths = Object.keys(strong).sort(function (a, b) { return strong[b] - strong[a]; }).slice(0, 4).map(lab);
    var practise = Object.keys(weak).sort(function (a, b) { return weak[b] - weak[a]; }).slice(0, 4).map(lab);
    if (!practise.length) practise = weakSpots(3).map(function (w) { return w.label; });
    return { byMod: byMod, strengths: strengths, practise: practise };
  }
  SCREENS.report = function (arg, tok) {
    arg = arg || {};
    var el = grownScreen('Weekly report', 'report');
    var t = today(), wk = weekRange(arg.week || t);
    var nav = h('div', { class: 'row center noprint' }, [
      h('button', { class: 'btn small alt', text: '◀ Last week', onclick: function () { go('report', { week: CM.addDays(wk.from, -7) }, { noPush: true }); } }),
      wk.to < t ? h('button', { class: 'btn small alt', text: 'Next week ▶', onclick: function () { go('report', { week: CM.addDays(wk.from, 7) }, { noPush: true }); } }) : null]);
    el.appendChild(nav);
    var body = h('div', { class: 'report panel' }, [h('p', { class: 'muted', text: 'Loading…' })]); el.appendChild(body);
    var rep = buildReport(wk);
    var ids = rep.att.map(function (a) { return a.id; }).concat([].concat.apply([], rep.preview.map(function (d) { return d.ids; }))).concat(rep.homes);
    var files = filesFor(ids);
    rep.whys.forEach(function (w) { var b = /^why-(\d)/.exec(w); if (b) files.push('why-' + b[1]); });
    Promise.all(files.map(loadFile)).then(function () {
      if (!alive(tok)) return;
      body.innerHTML = '';
      var d = reportData(rep);
      body.appendChild(h('div', { class: 'rhead' }, [h('div', { class: 'em', text: '💡' }), h('div', {}, [h('h2', { text: 'Curious Minds – weekly report' }),
        h('div', { text: childName() + ' (age ' + age() + ') · ' + fmtDay(wk.from, { day: 'numeric', month: 'short' }) + ' – ' + fmtDay(wk.to, { day: 'numeric', month: 'short', year: 'numeric' }) })])]));
      body.appendChild(h('div', { class: 'stats' }, [stat(rep.att.length, 'lessons'), stat(rep.whys.length, 'why questions'), stat(rep.homes.length, 'home activities'), stat(rep.att.reduce(function (n, a) { return n + a.stars; }, 0), 'stars')]));
      function sec(title, kids) { body.appendChild(h('section', {}, [h('h3', { text: title })].concat(kids))); }
      sec('📚 Lessons', Object.keys(d.byMod).length ? Object.keys(d.byMod).map(function (m) {
        return h('div', { class: 'rmod' }, [h('b', { text: moduleInfo(m).em + ' ' + moduleInfo(m).name }), h('ul', { class: 'plain' }, d.byMod[m].map(function (a) { return h('li', {}, [h('span', { class: 'stars', text: starsText(a.stars) }), ' ' + ((lessonOf(a.id) || {}).title || a.id)]); }))]);
      }) : [h('p', { class: 'muted', text: 'No lessons this week.' })]);
      sec('❓ Why questions', rep.whys.length ? [h('ul', { class: 'plain' }, rep.whys.map(function (w) { var W = whyOf(w); return h('li', { text: W ? fill(W.q) : w }); }))] : [h('p', { class: 'muted', text: 'None this week.' })]);
      sec('🏠 Home activities', rep.homes.length ? [h('ul', { class: 'plain' }, rep.homes.map(function (id) { var L = lessonOf(id); return h('li', { text: L && L.home ? fill(L.home.title) : id }); }))] : [h('p', { class: 'muted', text: 'None marked as done this week.' })]);
      sec('💪 Strengths', [h('p', { text: d.strengths.length ? d.strengths.join(', ') : 'Keep going: three-star lessons show up here.' })]);
      sec('🎯 To practise', [h('p', { text: d.practise.length ? d.practise.join(', ') : 'Nothing stands out. Lovely work!' })]);
      sec('🔭 Next week', rep.preview.length ? [h('ul', { class: 'plain' }, rep.preview.map(function (p) { return h('li', { text: DOW[CM.parseDay(p.day).getDay()] + ': ' + p.ids.map(function (id) { return moduleInfo(parseId(id).m).name + ' – ' + ((lessonOf(id) || {}).title || 'lesson ' + parseId(id).n); }).join('; ') }); }))] : [h('p', { class: 'muted', text: 'No school days planned.' })]);
      sec('🔗 Syllabus links', rep.att.length ? rep.att.map(function (a) { var L = lessonOf(a.id); if (!L) return null; return h('div', { class: 'tagrow' }, [h('b', { text: L.title }), tagList(L.tags, 'all')]); }) : [h('p', { class: 'muted', text: 'Syllabus links appear when lessons are done.' })]);
      body.appendChild(h('p', { class: 'small muted', text: 'Made with Curious Minds ' + VERSION + ' on ' + fmtDay(t, { day: 'numeric', month: 'long', year: 'numeric' }) + '. Progress stays on this device.' }));
      el.appendChild(h('div', { class: 'row center noprint' }, [
        h('button', { class: 'btn', text: '🖨️ Print', onclick: function () { try { window.print(); } catch (e) {} } }),
        h('button', { class: 'btn green', text: '📤 Share', onclick: function () { shareText('Weekly report – ' + childName(), reportText(rep, d)); } })]));
    });
  };
  function reportText(rep, d) {
    var lines = ['Curious Minds – ' + childName() + "'s week (" + fmtDay(rep.wk.from, { day: 'numeric', month: 'short' }) + ' – ' + fmtDay(rep.wk.to, { day: 'numeric', month: 'short' }) + ')',
      '📚 ' + rep.att.length + ' lessons, ❓ ' + rep.whys.length + ' why questions, 🏠 ' + rep.homes.length + ' home activities'];
    Object.keys(d.byMod).forEach(function (m) { lines.push(moduleInfo(m).name + ': ' + d.byMod[m].map(function (a) { return ((lessonOf(a.id) || {}).title || a.id) + ' ' + starsText(a.stars); }).join(', ')); });
    if (d.strengths.length) lines.push('💪 Strengths: ' + d.strengths.join(', '));
    if (d.practise.length) lines.push('🎯 To practise: ' + d.practise.join(', '));
    return lines.join('\n');
  }
  var FW = { uae: '🇦🇪 UAE MoE', uk: '🇬🇧 UK', us: '🇺🇸 US', cbse: '🇮🇳 CBSE', ib: '🌍 IB PYP' };
  function tagList(tags, fw) {
    tags = tags || {};
    return h('ul', { class: 'tags' }, Object.keys(FW).filter(function (k) { return (fw === 'all' || fw === k) && tags[k]; }).map(function (k) { return h('li', {}, [h('span', { class: 'fw', text: FW[k] }), ' ' + tags[k]]); }));
  }
  // Syllabus view
  SCREENS.syllabus = function (arg, tok) {
    arg = arg || {};
    var m = arg.m || 'maths', band = arg.band || Math.min(3, bandOfPos(posOf(m))), fw = arg.fw || 'all';
    var el = grownScreen('Syllabus', 'syllabus');
    function re(o) { go('syllabus', Object.assign({ m: m, band: band, fw: fw }, o), { noPush: true }); }
    var mods = h('div', { class: 'chips' });
    CM.LESSON_MODULES.forEach(function (x) { mods.appendChild(h('button', { class: 'chipbtn' + (x === m ? ' on' : ''), style: '--accent:' + moduleInfo(x).color, text: moduleInfo(x).em + ' ' + moduleInfo(x).name, onclick: function () { re({ m: x }); } })); });
    el.appendChild(mods);
    var tabs = h('div', { class: 'tabs' });
    [1, 2, 3].forEach(function (b) { tabs.appendChild(h('button', { class: 'tab' + (b === band ? ' on' : ''), text: 'Ages ' + BAND_LABEL[b], onclick: function () { re({ band: b }); } })); });
    el.appendChild(tabs);
    var fws = h('div', { class: 'chips' });
    [['all', 'All frameworks']].concat(Object.keys(FW).map(function (k) { return [k, FW[k]]; })).forEach(function (x) { fws.appendChild(h('button', { class: 'chipbtn' + (x[0] === fw ? ' on' : ''), text: x[1], onclick: function () { re({ fw: x[0] }); } })); });
    el.appendChild(fws);
    var bi = CM.BANDS[band - 1];
    el.appendChild(h('p', { class: 'small muted', text: 'Ages ' + bi.ages + ' maps to UAE ' + bi.uae + ', UK ' + bi.uk + ', US ' + bi.us + ', CBSE ' + bi.cbse + ', IB ' + bi.ib + ' (UAE grades follow the 31 December age cut-off from 2026-27). KHDA (Dubai) and ADEK (Abu Dhabi) inspect private schools, which follow these frameworks plus the UAE\'s required Arabic, Islamic Education and Social Studies / Moral Education.' }));
    var body = h('div', { class: 'panel syl' }, [h('p', { class: 'muted', text: 'Loading…' })]); el.appendChild(body);
    loadFile(m + '-' + band).then(function (r) {
      if (!alive(tok)) return;
      body.innerHTML = '';
      if (!r.ok) { body.appendChild(missingBox(r.why)); return; }
      r.data.units.forEach(function (u) {
        body.appendChild(h('h3', { text: u.title }));
        r.data.lessons.filter(function (l) { return l.unit === u.id; }).forEach(function (l) {
          body.appendChild(h('div', { class: 'sylrow' }, [h('div', { class: 'row between' }, [h('b', { text: parseId(l.id).n + '. ' + l.title }), state.done[l.id] ? h('span', { class: 'stars', html: starsHtml(state.done[l.id]) }) : null]),
            h('div', { class: 'small muted', text: (CM.SKILLS[m] || {})[l.skill] || '' }), tagList(l.tags, fw)]));
        });
      });
    });
  };

  // Settings
  function backupCode() {
    var s = Object.assign({}, state); delete s.today; delete s.missing;
    var mus = musicState(); if (mus) { mus = Object.assign({}, mus); delete mus.profile; s.music = mus; }
    return CM.encodeBackup(s);
  }
  function restoreFrom(code) {
    var r = CM.decodeBackup(code), d = r.ok ? r.state : null;
    if (!d) return false;
    if (d.music && typeof d.music === 'object') try { localStorage.setItem(MUSIC_KEY, JSON.stringify(d.music)); } catch (e) {}
    var f = freshState(); Object.keys(d).forEach(function (k) { if (k in f) f[k] = d[k]; });
    f.settings = Object.assign(freshState().settings, f.settings || {});
    state = normalise(f); state.today = null; save();
    return true;
  }
  function restoreBox() {
    var ta = h('textarea', { class: 'field', style: 'min-height:90px;font-size:14px;text-align:left', placeholder: 'Paste the backup code here (it starts with CM1-)' });
    var msg = h('p', { class: 'small', style: 'color:#c0392b' });
    modal([h('h2', { text: 'Use a backup code' }), h('p', { class: 'small muted', text: 'This replaces the progress on this device with the progress in the code.' }), ta, msg,
      h('div', { class: 'row center', style: 'margin-top:10px' }, [
        h('button', { class: 'btn alt', text: 'Cancel', onclick: closeOverlay }),
        h('button', { class: 'btn green', text: 'Restore', onclick: function () {
          if (!restoreFrom(ta.value)) { msg.textContent = 'That code doesn\'t look right. Copy the whole code and try again.'; return; }
          closeOverlay(); toast('Welcome back, ' + childName() + '!'); go('home', null, { noPush: true }); } })])]);
  }
  SCREENS.settings = function (arg, tok) {
    var el = grownScreen('Settings', 'settings');
    var set = h('div', { class: 'set' }); el.appendChild(set);
    function panel(title, kids) { var p = h('div', { class: 'panel' }, [h('h2', { text: title })].concat(kids)); set.appendChild(p); return p; }
    function sel(opts, val, onChange, label) {
      var s = h('select', { 'aria-label': label || '' });
      opts.forEach(function (o) { var op = h('option', { value: String(o[0]), text: o[1] }); if (String(o[0]) === String(val)) op.selected = true; s.appendChild(op); });
      if (onChange) s.addEventListener('change', function () { onChange(s.value); });
      return s;
    }
    // Child
    var nameIn = h('input', { class: 'field', maxlength: '16', value: state.profile.name, 'aria-label': 'Name' });
    var ageSel = sel([4, 5, 6, 7, 8, 9, 10].map(function (a) { return [a, String(a) + ' (' + CM.uaeGrade(a) + ')']; }), state.profile.age, null, 'Age');
    var budSel = sel(BUDDIES.map(function (b) { return [b.id, b.em + ' ' + b.name]; }), state.profile.buddy, null, 'Buddy');
    panel('🧒 Child', [h('label', { text: 'Name' }), nameIn, h('label', { text: 'Age' }), ageSel, h('label', { text: 'Learning buddy' }), budSel,
      h('div', { style: 'margin-top:12px' }, [h('button', { class: 'btn small green', text: 'Save', onclick: function () {
        var n = nameIn.value.trim().replace(/[<>{}]/g, ''); if (n) state.profile.name = n;
        state.profile.age = +ageSel.value; state.profile.buddy = budSel.value; replan(); save(); toast('Saved'); } })]),
      h('p', { class: 'small muted', text: 'Name, age and buddy are shared by every module, the Music Studio too. Age sets the level of the daily why questions and the start of the routines; levels of each module are set below.' })]);
    // Family Pass (only shown once the pass is in use, or in preview)
    var fpc = FP.settingsCard(); if (fpc) { fpc.classList.add('panel'); set.appendChild(fpc); }
    // Children on this device (profiles.js)
    if (window.CMProfiles) {
      var kidsBox = h('div');
      var drawKids = function () {
        kidsBox.innerHTML = '';
        CMProfiles.list().forEach(function (k) {
          var pr = k.profile || { name: 'New child' }, bd = BUDDIES.filter(function (b) { return b.id === pr.buddy; })[0];
          kidsBox.appendChild(h('div', { class: 'row', style: 'gap:10px;align-items:center;margin:8px 0' }, [h('span', { style: 'font-size:28px', text: bd ? bd.em : '🧒' }),
            h('b', { style: 'flex:1', text: pr.name + (k.active ? ' (using the app now)' : '') }),
            k.active ? null : h('button', { class: 'btn small', text: 'Switch', onclick: function () { save(); CMProfiles.switchTo(k.id); } }),
            k.active ? null : h('button', { class: 'btn small alt', text: 'Remove', onclick: function () {
              confirmBox('Remove ' + pr.name + ' and all their progress from this device? This cannot be undone.', 'Remove').then(function (ok) { if (ok) { CMProfiles.remove(k.id); drawKids(); } }); } })]));
        });
      };
      drawKids();
      panel('👧🧒 Children on this device', [h('p', { class: 'small muted', text: 'Each child has their own lessons, stickers and Music Studio progress. When there is more than one child, the app asks who is learning when it opens.' }),
        kidsBox, h('button', { class: 'btn small green', text: '➕ Add a child', onclick: function () { save(); CMProfiles.add(); } })]);
    }
    // Daily routines
    var rtBox = h('div', { class: 'modsw' });
    [['checkin', '☀️ Morning check-in (feelings)'], ['facts', '⚡ Quick Facts (maths fluency)'], ['words', '🔤 Sounds and Words (phonics and reading)'], ['move', '🤸 Move break'], ['music', '🎵 Music time (3 days a week)'], ['project', '🧪 Project of the week']].forEach(function (x) {
      var cb = h('input', { type: 'checkbox', 'aria-label': x[1] }); cb.checked = !!state.settings.routines[x[0]];
      cb.addEventListener('change', function () { state.settings.routines[x[0]] = cb.checked; save(); toast('Saved'); });
      rtBox.appendChild(h('label', { class: 'switch' }, [h('span', { text: x[1] }), cb]));
    });
    var fSel = sel(CMR.FACT_LEVELS.map(function (l) { return [l.n, l.n + '. ' + l.name]; }), factLevel(), function (v) { state.facts.level = +v; save(); toast('Saved'); }, 'Quick Facts level');
    var wSel = sel(CMR.WORD_LEVELS.map(function (l) { return [l.n, l.n + '. ' + l.name]; }), wordLevel(), function (v) { state.words.level = +v; save(); toast('Saved'); }, 'Sounds and Words level');
    panel('🌈 Daily routines', [h('p', { class: 'small muted', text: 'Short daily habits around the lessons. Each is a few minutes and can be turned off.' }), rtBox,
      h('label', { text: 'Quick Facts level (moves up and down by itself)' }), fSel, h('label', { text: 'Sounds and Words level (moves up and down by itself)' }), wSel]);
    // Learning plan
    var curSel = sel(Object.keys(CM.CURRENCIES).map(function (k) { return [k, k + ' – ' + CM.CURRENCIES[k].name + ' (' + CM.money(5, k) + ')']; }), state.settings.cur, function (v) { state.settings.cur = v; save(); toast('Money now shows as ' + CM.money(5, v)); }, 'Currency');
    var dayBox = h('div', { class: 'daypick' });
    [1, 2, 3, 4, 5, 6, 0].forEach(function (d) {
      var cb = h('input', { type: 'checkbox', value: String(d), 'aria-label': DOW[d] }); cb.checked = days().indexOf(d) >= 0;
      cb.addEventListener('change', function () {
        var ds = []; dayBox.querySelectorAll('input').forEach(function (x) { if (x.checked) ds.push(+x.value); });
        if (!ds.length) { cb.checked = true; toast('Pick at least one school day'); return; }
        state.settings.days = ds.sort(function (a, b) { return a - b; }); replan(); save(); toast('School days saved');
      });
      dayBox.appendChild(h('label', { class: 'day' }, [cb, h('span', { text: DOW[d] })]));
    });
    var loadSel = sel([[1, '1 lesson'], [2, '2 lessons'], [3, '3 lessons']], state.settings.load, function (v) { state.settings.load = +v; replan(); save(); toast('Saved'); }, 'Lessons per day');
    panel('📅 Learning plan', [h('label', { text: 'Money shows as' }), curSel,
      h('label', { text: 'School days' }), dayBox,
      h('p', { class: 'small muted', text: 'UAE schools run Monday to Friday. The last school day of the week is a review day with a longer warm-up.' }),
      h('label', { text: 'New lessons per school day' }), loadSel,
      h('p', { class: 'small muted', text: 'Each school day also has the why question and a short warm-up of things to practise.' })]);
    // Modules on/off and levels
    var modBox = h('div', { class: 'modsw' });
    CM.LESSON_MODULES.forEach(function (m) {
      var cb = h('input', { type: 'checkbox', 'aria-label': moduleInfo(m).name }); cb.checked = state.settings.off.indexOf(m) < 0;
      cb.addEventListener('change', function () {
        state.settings.off = state.settings.off.filter(function (x) { return x !== m; });
        if (!cb.checked) state.settings.off.push(m);
        if (state.settings.off.length >= CM.LESSON_MODULES.length) { state.settings.off.pop(); cb.checked = true; toast('Keep at least one module on'); }
        replan(); save();
      });
      modBox.appendChild(h('label', { class: 'switch' }, [h('span', { text: moduleInfo(m).em + ' ' + moduleInfo(m).name }), cb]));
    });
    var lvMod = sel(CM.LESSON_MODULES.map(function (m) { return [m, moduleInfo(m).em + ' ' + moduleInfo(m).name]; }), 'maths', function () { syncLv(); }, 'Module');
    var lvBand = sel([[1, 'Ages 4–6'], [2, 'Ages 7–8'], [3, 'Ages 9–10']], 1, null, 'Level');
    var lvN = sel(Array.apply(null, Array(TRACK)).map(function (_, i) { return [i + 1, 'Lesson ' + (i + 1)]; }), 1, null, 'Lesson');
    function syncLv() { var p = Math.min(89, posOf(lvMod.value)); lvBand.value = String(bandOfPos(p)); lvN.value = String(p % TRACK + 1); }
    syncLv();
    panel('🧩 Modules', [h('p', { class: 'small muted', text: 'Turn a module off to leave it out of the daily plan. It stays in All modules.' }), modBox,
      h('label', { text: 'Set a module\'s level' }), lvMod, h('div', { class: 'row', style: 'margin-top:8px' }, [lvBand, lvN]),
      h('div', { style: 'margin-top:10px' }, [h('button', { class: 'btn small green', text: 'Set level', onclick: function () {
        state.pos[lvMod.value] = (+lvBand.value - 1) * TRACK + (+lvN.value - 1); replan(); save();
        toast(moduleInfo(lvMod.value).name + ': next is ages ' + BAND_LABEL[+lvBand.value] + ', lesson ' + lvN.value); } })])]);
    // Sound and voice
    var vol = h('input', { type: 'range', min: '0', max: '1', step: '0.1', value: String(state.settings.sound), style: 'width:100%', 'aria-label': 'Sound volume' });
    vol.addEventListener('change', function () { state.settings.sound = +vol.value; save(); if (master) master.gain.value = state.settings.sound; SFX.good(); });
    var list = bestVoices();
    var vSel = sel([['', 'Best voice (automatic)' + (list[0] ? ': ' + list[0].name : '')]].concat(list.map(function (v) { return [v.name, v.name + ' (' + v.lang + ')']; })), state.settings.voice,
      function (v) { state.settings.voice = v; save(); speak('Hi ' + childName() + '! This is how I sound.', 'buddy'); }, 'Voice');
    var tip = isIOS ? 'iPhone or iPad: Settings → Accessibility → Spoken Content → Voices → English. Download an "Enhanced" or "Premium" voice (for example Ava or Serena), then pick it here.'
      : /Android/i.test(ua) ? 'Android: Settings → search "Text-to-speech" → Preferred engine "Speech Services by Google" → Install voice data → English. Then reopen Curious Minds.'
      : /Edg\//.test(ua) ? 'Microsoft Edge already has natural voices: pick one with "Natural" or "Online" in its name.'
      : 'For the most natural voice, open Curious Minds in Microsoft Edge or Chrome, or install a better voice in your computer\'s speech settings.';
    var recBox = h('input', { type: 'checkbox', style: 'width:auto;min-height:auto;margin-right:8px' }); recBox.checked = state.settings.recVoice !== false;
    recBox.addEventListener('change', function () { state.settings.recVoice = recBox.checked; save(); speak('Hello {name}! I\'m {buddy}. Let\'s learn something amazing!', 'buddy'); });
    var recRow = h('label', { class: 'small', style: 'display:flex;align-items:center;margin:4px 0 12px' }, [recBox, document.createTextNode('Natural recorded voices (recommended). Lines without a recording use the voice below.')]);
    panel('🗣️ Voice and sound', [recRow, !synth ? h('p', { class: 'muted', text: 'This browser can\'t read aloud. Text still shows in the speech bubbles.' }) : h('label', { text: 'Reading voice' }), synth ? vSel : null,
      synth ? h('div', { style: 'margin-top:10px' }, [h('button', { class: 'btn small alt', text: '▶ Test voice', onclick: function () { speak('Hello {name}! I\'m {buddy}. Let\'s learn something amazing!', 'buddy'); } })]) : null,
      h('p', { class: 'small muted', style: 'margin-top:10px', text: '💡 Better voice: ' + tip }),
      h('label', { text: 'Sound effects volume' }), vol]);
    // Offline
    var dlOut = h('p', { class: 'small muted', text: 'Saves every lesson on this device so the app works with no internet.' });
    panel('📥 Offline', [dlOut, h('button', { class: 'btn small green', text: '📥 Download all lessons for offline', onclick: function () { downloadAll(dlOut); } })]);
    // Backup
    var codeEl = h('div', { class: 'code', text: backupCode() });
    afterSave = function () { codeEl.textContent = backupCode(); };
    onLeave(function () { afterSave = null; });
    panel('💾 Backup code', [h('p', { class: 'small muted', text: 'Progress is kept only on this device. Copy this code to move it to another phone or tablet (Welcome screen → "Use a backup code").' }),
      codeEl,
      h('div', { class: 'row', style: 'margin-top:10px' }, [h('button', { class: 'btn small green', text: '📋 Copy code', onclick: function () { copyText(backupCode()); } }),
        h('button', { class: 'btn small alt', text: '♻️ Use a code', onclick: restoreBox })])]);
    // App
    panel('📲 App', [h('div', { class: 'row' }, [
      standalone() ? h('span', { class: 'muted', text: '✅ Installed on this device' }) : h('button', { class: 'btn small green', text: '📲 Install on home screen', onclick: doInstall }),
      h('button', { class: 'btn small alt', text: '💌 Share with parents', onclick: shareApp })]),
      h('p', { class: 'small muted', style: 'margin-top:10px', text: 'Curious Minds ' + VERSION + '. Free, no ads, no sign-up, no tracking. Nothing leaves this device. All sounds and voices are made on the device.' }),
      h('div', { style: 'margin-top:10px' }, [h('button', { class: 'btn small red', text: '🗑️ Start over', onclick: function () {
        confirmBox('This deletes ' + childName() + '\'s progress, stars, stickers and settings on this device. Copy the backup code first if you want to keep them.', 'Delete everything').then(function (ok) {
          if (!ok) return; try { localStorage.removeItem(KEY); } catch (e) {} state = freshState(); go('welcome', null, { noPush: true }); });
      } })])]);
  };
  function downloadAll(out) {
    var files = allFiles(), got = 0, missing = 0, failed = 0, n = 0;
    out.textContent = 'Downloading… 0 of ' + files.length;
    var cachePut = (window.caches && caches.open) ? caches.open('curious-minds-content').catch(function () { return null; }) : Promise.resolve(null);
    return cachePut.then(function (cache) {
      return files.reduce(function (p, f) {
        return p.then(function () {
          var url = 'content/' + f + '.json';
          return fetch(url, { cache: 'no-cache' }).then(function (res) {
            if (res.ok) { got++; var c2 = res.clone(); if (cache) cache.put(url, c2).catch(function () {}); return res.json().then(function (d) { content[f] = d; }); }
            if (res.status === 404) missing++; else failed++;
          }).catch(function () { failed++; }).then(function () { n++; out.textContent = 'Downloading… ' + n + ' of ' + files.length; });
        });
      }, Promise.resolve());
    }).then(function () {
      out.textContent = '✅ ' + got + ' lesson files saved for offline.' + (missing ? ' ' + missing + ' are not ready yet.' : '') + (failed ? ' ' + failed + ' could not download: check the internet and try again.' : '');
      return { got: got, missing: missing, failed: failed };
    });
  }

  // =============== Daily routines (data and question makers in routines.js) ===============
  var CMR = window.CMR;
  function moodOf(id) { return CMR.MOODS.filter(function (m) { return m.id === id; })[0] || null; }
  function factLevel() { if (!state.facts.level) state.facts.level = CMR.factStart(age()); return Math.max(1, Math.min(9, state.facts.level)); }
  function wordLevel() { if (!state.words.level) state.words.level = CMR.wordStart(age()); return Math.max(1, Math.min(9, state.words.level)); }
  // Music Studio (music/) keeps its own saved data; Curious Minds reads it for the plan and the grown-ups' views
  var MUSIC_KEY = window.CMProfiles ? CMProfiles.keyFor('littleNotes.v1') : 'littleNotes.v1';
  function musicState() { try { return JSON.parse(localStorage.getItem(MUSIC_KEY)) || null; } catch (e) { return null; } }
  function musicDone(d) { var m = musicState(); return !!(m && m.log && m.log[d]); }
  function musicStats() {
    var m = musicState() || {};
    return { lessons: Object.keys(m.stars || {}).length, total: m.lessonTotal || 30, songs: Object.keys(m.songs || {}).length, stickers: (m.stickers || []).length };
  }
  // music time on every other school day of the week (Mon, Wed, Fri for a Mon–Fri week)
  function musicDay(d) { var ds = days().slice().sort(function (a, b) { return a - b; }), i = ds.indexOf(CM.parseDay(d).getDay()); return i >= 0 && i % 2 === 0; }
  function openMusic(hash) { stopSpeech(); save(); location.href = 'music/' + (hash || ''); }

  // How this lesson teaches: the blend of approaches, shown as small chips under the goal (for the child and the grown-up)
  var WAYS = {
    sim: '🔬 Predict and test', tenframe: '🧱 Hands-on to picture to number', numberline: '📏 Number line', blocks: '🧱 Hands-on to picture to number', count: '👆 Touch and count',
    fraction: '🍕 Hands-on to picture to number', array: '🧱 Hands-on to picture to number', coins: '🪙 Real money', balance: '⚖️ Balance it', measure: '📏 Measure it', clock: '🕐 Real clock',
    sort: '🧺 Sorting game', picker: '🧺 Choose and check', match: '🔗 Matching game', order: '🔢 Put in order', scenario: '🎭 Role-play choices', robot: '🤖 Code the robot',
    gridmap: '🗺️ Map and move', binary: '💡 Codes', trainer: '🧠 Teach the computer', breathe: '🎈 Calm body', graph: '📊 Make a chart', jug: '🫗 Pour and measure',
    shop: '🛒 Pretend shop', budget: '📒 Plan it', jar: '🫙 Save it', mirror: '🪞 Symmetry'
  };
  function waysFor(L, m) {
    var w = ['📖 Story', WAYS[L.activity && L.activity.type] || '🖐️ Hands-on'];
    if (m === 'english' && L.skill === 'phonics') w.push('🔤 Phonics');
    if (m === 'english' && (L.skill === 'writing' || L.skill === 'speaking')) w.push('🗣️ Talk then write');
    if (m === 'arabic') w.push('🔤 Sounds with harakat');
    if (m === 'life') w.push('🧺 Practical life');
    if (m === 'feelings' || m === 'world') w.push('💛 Kindness and values');
    if (m === 'art') w.push('🎨 Look, then make');
    w.push('✏️ Practice', '🤔 Reflect', '🏠 Home link');
    return w;
  }

  // ---------- Morning check-in (Responsive Classroom morning meeting; CASEL self-awareness)
  SCREENS.checkin = function (arg, tok) {
    var el = screen('☀️ Morning check-in', 'home', { accent: '#f59e0b', cls: 'lesson' });
    var bub = Bubble('buddy'); el.appendChild(bub.el);
    var stage = h('div', { class: 'stage' }); el.appendChild(stage);
    var g = h('div', { class: 'moods' }); stage.appendChild(g);
    bub.say('Good morning, {name}! How are you feeling today?');
    CMR.MOODS.forEach(function (m) {
      g.appendChild(h('button', { class: 'mood', onclick: function () { choose(m); } }, [h('span', { class: 'em', text: m.em }), m.t]));
    });
    function choose(m) {
      if (!alive(tok)) return;
      SFX.tap(); var t = today();
      state.checkin[t] = m.id; logOf(t).checkin = m.id; save();
      stage.innerHTML = '';
      stage.appendChild(h('div', { class: 'scene', text: m.em }));
      var wonder = CMR.WONDERS[CM.hashStr(t) % CMR.WONDERS.length];
      stage.appendChild(h('div', { class: 'homecard' }, [h('div', { class: 'k', text: '💬 Talk about it' }), h('p', { class: 'big', text: wonder })]));
      var row = h('div', { class: 'row center' });
      if (['tired', 'worried', 'sad', 'angry'].indexOf(m.id) >= 0) row.appendChild(h('button', { class: 'btn alt', text: '🎈 Breathe with me', onclick: function () { breathe(); } }));
      row.appendChild(h('button', { class: 'btn green', text: 'Ready to learn ▶', onclick: function () { go('home', null, { noPush: true }); } }));
      stage.appendChild(row);
      bub.say(m.reply + ' ' + wonder + ' Tell a grown-up.');
    }
    function breathe() {
      stage.innerHTML = '';
      var host = h('div', { class: 'cma-host' }); stage.appendChild(host);
      runActivity(host, { type: 'breathe', say: 'Breathe in slowly as the balloon grows. Breathe out slowly as it shrinks.', shape: 'balloon', rounds: 3, inSec: 3, outSec: 4 }, makeCtx(bub, 'buddy', ageBand())).then(function () {
        if (!alive(tok)) return;
        bub.say('Well done. Feelings are like weather: they change. You can tell a grown-up how you feel any time.');
        stage.appendChild(h('div', { class: 'center' }, [h('button', { class: 'btn green', text: 'Ready to learn ▶', onclick: function () { go('home', null, { noPush: true }); } })]));
      });
    }
  };

  // ---------- Quick Facts and Sounds and Words: 6 quick questions at the child's level; the level moves with them
  SCREENS.drill = function (arg, tok) {
    var kind = (arg && arg.kind) === 'words' ? 'words' : 'facts';
    var LV = kind === 'facts' ? CMR.FACT_LEVELS : CMR.WORD_LEVELS, st = state[kind], lv = kind === 'facts' ? factLevel() : wordLevel(), info = LV[lv - 1];
    var hostKey = kind === 'facts' ? 'pip' : 'inky', color = kind === 'facts' ? '#4f8cff' : '#e8590c';
    var prog = progressBar();
    var el = screen(kind === 'facts' ? '⚡ Quick Facts' : '🔤 Sounds and Words', 'home', { accent: color, cls: 'lesson', right: prog.el });
    var bub = Bubble(hostKey); el.appendChild(bub.el);
    var stage = h('div', { class: 'stage' }); el.appendChild(stage);
    var N = 6;
    (async function () {
      stage.appendChild(h('div', { class: 'goal' }, [h('div', { class: 'k', text: '🎯 Level ' + lv + ' of 9' }), h('div', { class: 't', text: info.name })]));
      var go1 = nextBtn('Start ⏱️'); stage.appendChild(h('div', { class: 'center' }, [go1]));
      bub.say(kind === 'facts' ? 'Quick Facts! Answer as fast as you can, but get it right. Ready?' : 'Sounds and Words! Look carefully, read, and tap. Ready?');
      await tap(go1); guard(tok); stopSpeech();
      var right = 0, ms = 0, seen = {};
      for (var i = 0; i < N; i++) {
        var q, tries = 0;
        do { q = kind === 'facts' ? CMR.factQuestion(lv) : CMR.wordQuestion(lv); tries++; } while (seen[q.key] && tries < 12);
        seen[q.key] = 1;
        stage.innerHTML = '';
        stage.appendChild(h('div', { class: 'phase', text: (i + 1) + ' of ' + N }));
        if (q.hear) stage.appendChild(h('div', { class: 'center' }, [h('button', { class: 'btn small alt', text: '🔊 Hear it again', onclick: (function (qq) { return function () { speak(qq.hear, hostKey); }; })(q) })]));
        var qh = h('div', { class: 'cma-host' + (q.big ? ' bigword' : '') }); stage.appendChild(qh);
        var ctx = makeCtx(bub, hostKey, ageBand());
        if (q.hear) { var hq = q; ctx.say = function (t, k) { return t === hq.q ? speak(hq.hear, hostKey) : bub.say(t, k || hostKey); }; }
        var t0 = Date.now();
        var res = await runQuestion(qh, q, ctx); guard(tok);
        ms += Math.min(20000, Date.now() - t0);
        if (res.right) right++;
        prog.set(i + 1, N);
      }
      var t = today();
      st.runs.push({ day: t, level: lv, right: right, n: N, ms: ms });
      if (st.runs.length > 120) st.runs = st.runs.slice(-120);
      var secs = kind === 'facts' ? info.secs + 3 : 8; // reading the question aloud and the feedback take a few seconds
      var nl = CMR.nextLevel(lv, st.runs, 9, secs);
      st.level = nl; logOf(t)[kind] = true; save();
      var msg = nl > lv ? 'Level up! Next time: ' + LV[nl - 1].name + '.' : nl < lv ? 'Let\'s practise ' + LV[nl - 1].name + ' a bit more first.' : right >= N - 1 ? 'Super! One more strong round to level up.' : 'Good practice. Facts get faster every day.';
      await reward({ title: right + ' of ' + N + ' right!', stars: CM.starsFor(N - right, N), remember: msg, who: hostKey });
      guard(tok);
      go('home', null, { noPush: true });
    })().catch(function (e) { if (e !== STOP) console.error(e); });
  };

  // ---------- Move break (short lessons with movement breaks; PE and self-regulation)
  SCREENS.move = function (arg, tok) {
    var t = today(), mv = CMR.moveFor(t, (arg && arg.n) || 0);
    var el = screen('🤸 Move break', 'home', { accent: '#22a35a', cls: 'lesson' });
    var bub = Bubble('buddy'); el.appendChild(bub.el);
    var stage = h('div', { class: 'stage' }); el.appendChild(stage);
    stage.appendChild(h('div', { class: 'scene', text: mv.em }));
    stage.appendChild(h('h2', { class: 'ltitle', text: mv.t }));
    stage.appendChild(h('div', { class: 'homecard' }, [h('p', { class: 'big', text: mv.how })]));
    var ring = h('div', { class: 'timer', text: String(mv.secs) }); stage.appendChild(h('div', { class: 'center' }, [ring]));
    var row = h('div', { class: 'row center' }); stage.appendChild(row);
    var another = h('button', { class: 'btn alt', text: '🔀 Another one', onclick: function () { go('move', { n: ((arg && arg.n) || 0) + 1 }, { noPush: true }); } });
    var start = h('button', { class: 'btn green', text: '▶ Start', onclick: function () { run(); } });
    row.appendChild(another); row.appendChild(start);
    bub.say(mv.t + '! ' + mv.how);
    var timer = null;
    onLeave(function () { if (timer) clearInterval(timer); });
    function run() {
      start.disabled = true; var left = mv.secs; SFX.tap();
      timer = setInterval(function () {
        if (!alive(tok)) { clearInterval(timer); return; }
        left--; ring.textContent = String(Math.max(0, left));
        ring.style.setProperty('--p', String(1 - left / mv.secs));
        if (left <= 0 || TEST) { clearInterval(timer); timer = null; finish(); }
      }, TEST ? 0 : 1000);
    }
    function finish() {
      logOf(t).move = true; save(); SFX.done();
      bub.say('Great moving, {name}! Your brain is awake and ready.');
      row.innerHTML = '';
      row.appendChild(h('button', { class: 'btn green', text: 'Back to learning ▶', onclick: function () { go('home', null, { noPush: true }); } }));
    }
  };

  // ---------- Project of the week (project-based learning; IB PYP units of inquiry; Reggio-style documentation)
  function weekNo(k) { return Math.floor(CM.daysBetween('2026-01-04', weekStartOf(k)) / 7); }
  function projectFor(list, k) {
    var band = ageBand(), mine = list.filter(function (x) { return x.band === band; });
    if (!mine.length) mine = list;
    return mine.length ? mine[((weekNo(k) % mine.length) + mine.length) % mine.length] : null;
  }
  function projectRec(P, k) {
    var wk = weekStartOf(k), rec = state.projects[wk];
    if (!rec || rec.id !== P.id) { rec = state.projects[wk] = { id: P.id, done: P.steps.map(function () { return false; }) }; }
    return rec;
  }
  function projectCard(cards, tok, count) {
    var t = today();
    var c = card({ em: '🧪', kicker: 'Project of the week', title: 'Loading…', color: '#0ea5e9', onclick: function () { go('project'); } });
    cards.appendChild(c);
    loadFile('projects').then(function (r) {
      if (!alive(tok)) return;
      var P = r.ok && projectFor(r.data.projects || [], t);
      if (!P) { c.remove(); return; }
      var rec = projectRec(P, t), n = rec.done.filter(Boolean).length, isDone = !!peekLog(t).project || n === P.steps.length;
      count(isDone);
      $('.em', c).textContent = P.em || '🧪';
      $('.t', c).textContent = P.title;
      var s = c.querySelector('.s') || c.querySelector('.grow').appendChild(h('div', { class: 's' }));
      s.textContent = n === P.steps.length ? 'Finished! Show and tell 🎉' : 'Step ' + (n + 1) + ' of ' + P.steps.length + ' · ' + P.steps[n].k;
      if (isDone) { c.classList.add('done'); $('.tick', c).textContent = '✅'; }
    });
  }
  SCREENS.project = function (arg, tok) {
    var el = screen('🧪 Project of the week', 'home', { accent: '#0ea5e9', cls: 'lesson' });
    var bub = Bubble('curio'); el.appendChild(bub.el);
    var body = h('div', { class: 'stage' }, [h('p', { class: 'muted center', text: 'Loading…' })]); el.appendChild(body);
    loadFile('projects').then(function (r) {
      if (!alive(tok)) return;
      body.innerHTML = '';
      var t = today(), P = r.ok && projectFor(r.data.projects || [], t);
      if (!P) { body.appendChild(missingBox(r.ok ? 'missing' : r.why)); return; }
      var rec = projectRec(P, t); save();
      body.appendChild(h('div', { class: 'scene', text: P.em || '🧪' }));
      body.appendChild(h('h2', { class: 'ltitle', text: P.title }));
      body.appendChild(h('div', { class: 'goal' }, [h('div', { class: 'k', text: '❓ Our big question' }), h('div', { class: 't' }, [R(P.question)]),
        h('div', { class: 'ways' }, [h('span', { class: 'way', text: '🌍 ' + P.theme })].concat((P.modules || []).map(function (m) { var mi = moduleInfo(m); return h('span', { class: 'way', text: mi.em + ' ' + mi.name }); })))]));
      var list = h('ol', { class: 'psteps' }); body.appendChild(list);
      function render() {
        list.innerHTML = '';
        var next = rec.done.indexOf(false);
        P.steps.forEach(function (st, i) {
          var li = h('li', { class: 'pstep' + (rec.done[i] ? ' done' : '') + (i === next ? ' now' : '') }, [
            h('div', { class: 'pk', text: (rec.done[i] ? '✅ ' : '') + st.k }), h('div', {}, [R(st.t)]),
            i === next ? h('button', { class: 'btn small green', text: 'We did this step ✅', onclick: function () { doneStep(i); } }) : null]);
          list.appendChild(li);
        });
        if (next < 0) list.appendChild(h('li', { class: 'pstep share' }, [h('div', { class: 'pk', text: '🎤 Show and tell' }), h('div', {}, [R(P.share)])]));
      }
      function doneStep(i) {
        rec.done[i] = true; logOf(today()).project = true; SFX.good();
        var all = rec.done.every(Boolean);
        var sticker = all ? giveSticker() : null;
        save(); render();
        if (all) reward({ title: 'Project finished!', sticker: sticker, remember: P.share, who: 'curio' });
        else bub.say('Brilliant! Next step: ' + P.steps[i + 1].k + '. ' + P.steps[i + 1].t);
      }
      render();
      var nx = rec.done.indexOf(false);
      bub.say(nx < 0 ? 'You finished this week\'s project! ' + P.share : 'This week we are exploring a big question: ' + P.question + ' Today\'s step: ' + P.steps[nx].k + '. ' + P.steps[nx].t);
      body.appendChild(h('p', { class: 'small muted center', text: 'For grown-ups: one step a day. Let your child lead, ask "What do you notice? What do you wonder?", and keep their drawings and notes together in a project folder.' }));
    });
  };

  // ---------- Grown-ups: how we teach
  SCREENS.teach = function () {
    var el = grownScreen('How we teach', 'teach');
    var body = h('div', { class: 'gbody' }); el.appendChild(body);
    function panel(title, kids) { body.appendChild(h('div', { class: 'panel' }, [h('h2', { text: title })].concat(kids))); }
    panel('🧭 Many ways, woven together', [
      h('p', { text: 'Curious Minds does not bet on one method. Like the best schools, it weaves proven approaches into each other: a story inside a lesson, a game inside the story, practice inside the game, and a real-life task at home. Every piece below comes from the UAE KG1–Grade 3 benchmark (UAE MoE, British, American, CBSE and IB) and its world-recognised teaching methods.' }),
      h('h3', { text: 'Inside every lesson' }),
      h('ol', {}, [
        h('li', { text: '📖 Story with a character (read aloud, dialogic): sparks curiosity and gives words to think with.' }),
        h('li', { text: '🎯 Today: a clear goal (explicit instruction and metacognition: know what you are learning).' }),
        h('li', { text: '🖐️ Hands-on activity with hints (guided play, concrete to pictorial, inquiry: predict, test, explain).' }),
        h('li', { text: '✏️ Practice with instant, specific feedback (formative assessment; mistakes explained, never just "wrong").' }),
        h('li', { text: '🤔 How did that feel? (self-assessment; tricky lessons come back sooner).' }),
        h('li', { text: '🏠 Try it at home (parental engagement; Montessori-style real tasks).' }),
        h('li', { text: '💡 Remember card, stars and stickers (retrieval cue; motivation).' })]),
      h('h3', { text: 'Around the lessons, every school day' }),
      h('ul', {}, [
        h('li', { text: '☀️ Morning check-in: name your feeling and a talk question (social and emotional learning).' }),
        h('li', { text: '🔁 Warm-up: spaced retrieval of things missed before (1, 3, 7, 14 days).' }),
        h('li', { text: '⚡ Quick Facts and 🔤 Sounds and Words: 2-minute fluency routines with levels tied to real benchmarks.' }),
        h('li', { text: '🤸 Move break: one minute of movement between lessons.' }),
        h('li', { text: '❓ Why of the day and 🧪 Project of the week: inquiry and project-based learning across subjects.' }),
        h('li', { text: '🎵 Music time three days a week in the Music Studio.' })])]);
    var tb = h('table', { class: 'tbl methods' }, [h('thead', {}, [h('tr', {}, [h('th', { text: 'Method' }), h('th', { text: 'Where in the app' }), h('th', { text: 'Dose' }), h('th', { text: 'Evidence' })])]),
      h('tbody', {}, CMR.METHODS.map(function (x) { return h('tr', {}, [h('td', {}, [h('b', { text: x.m }), h('div', { class: 'small muted', text: x.pri })]), h('td', { text: x.where }), h('td', { text: x.dose }), h('td', { class: 'small', text: x.ev })]); }))]);
    panel('📚 Methods and where they live', [h('div', { class: 'tblwrap' }, [tb]),
      h('p', { class: 'small muted', text: 'Not in the app on purpose: Islamic Education (taught at school and at home) and handwriting with a pencil (home activities ask for it). Arabic here is a friendly start that sits alongside school Arabic; it does not replace the UAE\'s required Arabic minutes.' })]);
  };

  // ---------- Grown-ups: benchmarks (end-of-year targets by UAE grade)
  SCREENS.bench = function (arg, tok) {
    var el = grownScreen('Benchmarks', 'bench');
    var body = h('div', { class: 'gbody' }); el.appendChild(body);
    function panel(title, kids) { body.appendChild(h('div', { class: 'panel' }, [h('h2', { text: title })].concat(kids))); }
    var g = CM.uaeGrade(age());
    panel('🎓 ' + childName() + ' · age ' + age() + ' · UAE ' + g, [h('p', { class: 'small muted', text: 'UAE grades follow the child\'s age on 31 December (KG1 = 4, KG2 = 5, Grade 1 = 6). "On track" means the level a child is expected to reach by the END of this school year, so working towards it during the year is normal.' })]);
    function ladder(title, LV, lv, runs) {
      var exp = CMR.expectedLevel(LV, g), last = runs.slice(-5), acc = last.length ? Math.round(last.reduce(function (s, r) { return s + r.right; }, 0) / last.reduce(function (s, r) { return s + r.n; }, 0) * 100) : null;
      var status = lv >= exp ? ['✅', 'On track: at or past the end-of-year level'] : lv === exp - 1 ? ['🟡', 'Working towards the end-of-year level'] : ['🟠', 'Needs a boost: do this routine every day for a few weeks'];
      var rows = LV.map(function (l) {
        return h('tr', { class: l.n === lv ? 'now' : '' }, [h('td', { text: (l.n < lv ? '✅ ' : l.n === lv ? '▶ ' : '') + l.n + '. ' + l.name }), h('td', { text: l.grade }), h('td', { class: 'small', text: l.bench })]);
      });
      panel(title, [h('p', {}, [h('b', { text: status[0] + ' ' + status[1] }), ' · now level ' + lv + ', expected by end of ' + g + ': level ' + exp + (acc != null ? ' · last 5 rounds: ' + acc + '% right' : ' · no rounds yet')]),
        h('div', { class: 'tblwrap' }, [h('table', { class: 'tbl' }, [h('thead', {}, [h('tr', {}, [h('th', { text: 'Level' }), h('th', { text: 'Expected by end of' }), h('th', { text: 'Benchmark' })])]), h('tbody', {}, rows)])])]);
    }
    ladder('⚡ Maths facts (Quick Facts)', CMR.FACT_LEVELS, factLevel(), state.facts.runs);
    ladder('🔤 Phonics and reading words (Sounds and Words)', CMR.WORD_LEVELS, wordLevel(), state.words.runs);
    var ref = [
      ['KG1', 'Number: subitise to 5, bonds to 5 and some to 10, doubles (EYFS Good Level of Development)'],
      ['KG2', 'Phonics: 31 of 40 on a Phonics Screening Check style test; 80% of Dolch pre-primer and primer words; add and subtract within 5 fluently; count to 100'],
      ['Grade 1', 'Reading: about 60 words correct a minute by spring (Hasbrouck and Tindal 50th percentile); facts within 10 fluent; ×2, ×5, ×10'],
      ['Grade 2', 'Reading: about 100 words a minute; all sums of two one-digit numbers from memory; ×3, ×4, ×8'],
      ['Grade 3', 'Reading: about 112 words a minute; all tables to 10 × 10 (12 × 12 by Grade 4, England MTC)']
    ];
    panel('📏 What the benchmarks say (UAE KG1–Grade 3)', [h('ul', { class: 'plain' }, ref.map(function (x) { return h('li', {}, [h('b', { text: x[0] + ': ' }), x[1]]); })),
      h('p', { class: 'small muted', text: 'Reading speed needs a grown-up with a timer: ask your child to read an unseen page from a school book for one minute and count the words read correctly. Sources: DfE, CCSS, Hasbrouck and Tindal 2017, NIPUN Bharat, Dolch.' })]);
    var ms = musicStats();
    panel('🎵 Music', [h('p', { text: ms.lessons + ' of ' + ms.total + ' music lessons done, ' + ms.songs + ' songs played, ' + ms.stickers + ' music stickers. UAE schools plan about 45 minutes of music a week; three Music times a week meet that.' })]);
  };

  // =============== Boot ===============
  document.addEventListener('visibilitychange', function () { if (document.hidden) stopSpeech(); });
  if ('serviceWorker' in navigator && location.protocol !== 'file:' && !TEST) {
    var hadController = !!navigator.serviceWorker.controller; // first visit: the worker takes over quietly
    navigator.serviceWorker.register('sw.js').catch(function () {});
    var reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (reloaded || !hadController) return; reloaded = true;
      if (cur.name === 'home' || cur.name === 'welcome') location.reload();
      else toast('A new version is ready.', 8000, { label: 'Reload', fn: function () { location.reload(); } });
    });
  }
  try { history.replaceState({ s: 'root' }, ''); } catch (e) {}
  // hooks for the automated tests (harmless in the app)
  window.CMApp = { go: go, state: function () { return state; }, save: save, today: today, todayPlan: todayPlan, simulate: simulate, streak: streak,
    downloadAll: downloadAll, backupCode: backupCode, restoreFrom: restoreFrom, loadFile: loadFile, VERSION: VERSION, BUDDIES: BUDDIES,
    factLevel: function () { return factLevel(); }, wordLevel: function () { return wordLevel(); }, musicStats: function () { return musicStats(); } };
  go(state.profile ? 'home' : 'welcome', null, { noPush: true });
})();
