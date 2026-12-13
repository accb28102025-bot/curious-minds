/* Curious Minds – Music Studio module (merged from the Little Notes app, Dec 2026).
   Runs as its own page (music/index.html) inside the Curious Minds app, so its code, styles and saved data stay separate.
   The child's profile (name, age, buddy) and voice come from Curious Minds; music progress is saved under littleNotes.v1
   (the same key Little Notes used, so a child's old stars carry over) and is included in the Curious Minds backup code.
   Testable logic lives in music-core.js (window.LN). */
(function () {
  'use strict';
  var LN = window.LN;
  var VERSION = '2.2.0';
  var KEY = window.CMProfiles ? CMProfiles.keyFor('littleNotes.v1') : 'littleNotes.v1'; // the child chosen in Curious Minds (profiles.js)

  // =============== State ===============
  function freshState() {
    return { v: 1, profile: null, stars: {}, songs: {}, games: { hl: 0, copy: 2, rhythm: 0 }, stickers: [], practice: [],
      settings: { music: true, voice: '', staff: 'auto', sound: 0.9 }, installLater: 0, log: {}, created: Date.now() };
  }
  var state;
  function load() {
    try { state = JSON.parse(localStorage.getItem(KEY)) || freshState(); } catch (e) { state = freshState(); }
    var f = freshState();
    Object.keys(f).forEach(function (k) { if (state[k] === undefined) state[k] = f[k]; });
    Object.keys(f.settings).forEach(function (k) { if (state.settings[k] === undefined) state.settings[k] = f.settings[k]; });
    Object.keys(f.games).forEach(function (k) { if (state.games[k] === undefined) state.games[k] = f.games[k]; });
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }
  load();
  // Shared profile: name, age, buddy, voice and volume come from Curious Minds (one child profile for the whole app).
  var CM_KEY = window.CMProfiles ? CMProfiles.keyFor('curiousMinds.v1') : 'curiousMinds.v1';
  function cmState() { try { return JSON.parse(localStorage.getItem(CM_KEY)) || null; } catch (e) { return null; } }
  function syncProfile() {
    var c = cmState();
    if (!c || !c.profile) return false;
    state.profile = { name: c.profile.name, age: c.profile.age, buddy: c.profile.buddy };
    if (c.settings) { if (c.settings.voice != null) state.settings.voice = c.settings.voice; if (c.settings.sound != null) state.settings.sound = Math.max(0.2, c.settings.sound); }
    save(); return true;
  }
  // no Curious Minds profile yet (opened by a direct link): set up the child in the main app first
  if (!syncProfile() && !window.LN_TEST) { location.replace('../'); return; }
  function dayKey() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function logMusic() { if (!state.log) state.log = {}; var k = dayKey(); state.log[k] = (state.log[k] || 0) + 1; save(); }
  function backToHub() { stopSpeech(); stopMusic(); if (mic.on) stopMic(); location.href = '../'; }
  function age() { return state.profile ? state.profile.age : 6; }
  function staffOn() { var s = state.settings.staff; return s === 'on' || (s === 'auto' && age() >= 7); }
  function childName() { return state.profile ? state.profile.name : 'friend'; }
  function fill(t) { return t.replace(/\{name\}/g, childName()).replace(/\{buddy\}/g, buddy().name); }

  var BUDDIES = [
    { id: 'cat', em: '🐱', name: 'Kiki', color: '#ffd6a5' }, { id: 'dog', em: '🐶', name: 'Biscuit', color: '#ffe8b0' },
    { id: 'bunny', em: '🐰', name: 'Hops', color: '#ffd1e8' }, { id: 'dino', em: '🦖', name: 'Rex', color: '#c8f7c5' },
    { id: 'unicorn', em: '🦄', name: 'Sparkle', color: '#e9d5ff' }, { id: 'panda', em: '🐼', name: 'Bao', color: '#e5e7eb' },
    { id: 'giraffe', em: '🦒', name: 'Gigi', color: '#fff1bf' }, { id: 'elephant', em: '🐘', name: 'Ellie', color: '#dfe6ff' }
  ];
  function buddy() { var id = state.profile && state.profile.buddy; return BUDDIES.filter(function (b) { return b.id === id; })[0] || BUDDIES[0]; }
  var CAST = {
    melody: { name: 'Melody', em: '🐭', color: '#ffd1e8', label: '#d63384', pitch: 1.25, rate: 0.98 },
    strummy: { name: 'Strummy', em: '🦊', color: '#ffe0b8', label: '#d46a00', pitch: 1.02, rate: 1 },
    bongo: { name: 'Bongo', em: '🐻', color: '#f1d3b5', label: '#8a4b16', pitch: 0.82, rate: 0.95 },
    tweet: { name: 'Tweet', em: '🐦', color: '#c9f0ff', label: '#0b84b8', pitch: 1.6, rate: 1.08 },
    rumble: { name: 'Rumble', em: '🐋', color: '#d8dcff', label: '#3c46b8', pitch: 0.62, rate: 0.88 }
  };
  function who(k) {
    if (k === 'buddy') { var b = buddy(); return { name: b.name, em: b.em, color: b.color, label: '#22a35a', pitch: 1.3, rate: 1.03 }; }
    return CAST[k] || CAST.melody;
  }
  var STICKERS = ['🦄', '🌈', '🚀', '🍦', '🐬', '🌟', '🎈', '🦖', '🍩', '🌻', '🐙', '🎸', '🎹', '🥁', '🐝', '🍓', '🪁', '🦋', '🐢', '🎺', '🍉', '🐧', '🧁', '🦁'];
  function giveSticker() {
    var left = STICKERS.filter(function (s) { return state.stickers.indexOf(s) < 0; });
    var s = (left.length ? left : STICKERS)[Math.floor(Math.random() * (left.length || STICKERS.length))];
    state.stickers.push(s); save(); return s;
  }
  function totalStars() {
    var n = 0; Object.keys(state.stars).forEach(function (k) { n += state.stars[k]; });
    Object.keys(state.songs).forEach(function (k) { n += state.songs[k]; }); return n;
  }

  // Practice corner: things the child missed, asked again until right twice
  function addPractice(item) {
    var key = JSON.stringify(item);
    var found = state.practice.filter(function (p) { return p.key === key; })[0];
    if (found) found.need = 2; else state.practice.push({ key: key, item: item, need: 2, at: Date.now() });
    if (state.practice.length > 30) state.practice.shift();
    save();
  }
  function practiceDone(key) {
    state.practice.forEach(function (p) { if (p.key === key) p.need--; });
    state.practice = state.practice.filter(function (p) { return p.need > 0; }); save();
  }

  // =============== Helpers ===============
  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'style') el.style.cssText = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v);
    });
    (kids || []).forEach(function (c) { if (c == null) return; el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function starsHtml(n, max) { max = max || 3; var s = ''; for (var i = 0; i < max; i++) s += i < n ? '★' : '<span class="off">★</span>'; return s; }
  function toast(msg, ms) {
    var t = h('div', { class: 'toast', text: msg }); document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, ms || 2600);
  }
  function confetti() {
    var em = ['🎵', '🎶', '⭐', '✨', '🎉', '💜', '🎈'];
    for (var i = 0; i < 26; i++) (function (i) {
      var c = h('div', { class: 'confetti', text: pick(em), style: 'left:' + Math.random() * 100 + 'vw;animation-delay:' + Math.random() * .6 + 's' });
      document.body.appendChild(c); setTimeout(function () { c.remove(); }, 3200);
    })(i);
  }
  var PRAISE = ['Yes! Great job!', 'Brilliant!', 'You got it!', 'Super!', 'Wonderful!', 'Hooray!', 'Spot on!', 'Nice one!'];

  // =============== Audio ===============
  var actx = null, master, sfx, musicBus;
  function audio() {
    if (!actx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      actx = new AC();
      master = actx.createGain(); master.gain.value = state.settings.sound; master.connect(actx.destination);
      sfx = actx.createGain(); sfx.gain.value = 1; sfx.connect(master);
      musicBus = actx.createGain(); musicBus.gain.value = 0; musicBus.connect(master);
    }
    if (actx.state === 'suspended') actx.resume();
    return actx;
  }
  var quietUntil = 0; // mic ignores the app's own sounds
  function piano(midi, dur, when, vol) {
    var c = audio(); if (!c) return;
    dur = dur || 1.4; vol = vol == null ? 0.5 : vol;
    var t = (when || c.currentTime) + 0.005, f = LN.midiToFreq(midi);
    var g = c.createGain(), lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = Math.min(9000, f * 9);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(vol * 0.35, t + 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    lp.connect(g); g.connect(sfx);
    [[1, 'triangle', 1], [2, 'sine', 0.35], [3, 'sine', 0.12], [4, 'sine', 0.05]].forEach(function (p) {
      var o = c.createOscillator(), og = c.createGain();
      o.type = p[1]; o.frequency.value = f * p[0]; og.gain.value = p[2];
      o.connect(og); og.connect(lp); o.start(t); o.stop(t + dur + 0.05);
    });
    quietUntil = Math.max(quietUntil, performance.now() + ((t - c.currentTime) + Math.min(dur, 0.9)) * 1000);
  }
  var pluckCache = {};
  function pluck(midi, when, vol) {
    var c = audio(); if (!c) return;
    var key = midi + '@' + c.sampleRate, buf = pluckCache[key];
    if (!buf) {
      var sr = c.sampleRate, f = LN.midiToFreq(midi), N = Math.round(sr / f), len = Math.floor(sr * 2.2);
      buf = c.createBuffer(1, len, sr); var d = buf.getChannelData(0), ring = new Float32Array(N), p = 0, i;
      for (i = 0; i < N; i++) ring[i] = (Math.random() * 2 - 1) * (i < N / 2 ? 1 : 0.6);
      var damp = 0.996 - (midi - 40) * 0.00004;
      for (i = 0; i < len; i++) { var a = ring[p], b = ring[(p + 1) % N]; d[i] = a; ring[p] = damp * 0.5 * (a + b); p = (p + 1) % N; }
      pluckCache[key] = buf;
    }
    var src = c.createBufferSource(), g = c.createGain(), lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 4200;
    src.buffer = buf; g.gain.value = vol == null ? 0.55 : vol;
    src.connect(lp); lp.connect(g); g.connect(sfx); src.start(when || 0);
    quietUntil = Math.max(quietUntil, performance.now() + 900);
  }
  function drum(when, accent) {
    var c = audio(); if (!c) return; var t = when || c.currentTime;
    var o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(accent ? 180 : 150, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.18);
    g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    o.connect(g); g.connect(sfx); o.start(t); o.stop(t + 0.3);
    var len = Math.floor(c.sampleRate * 0.05), nb = c.createBuffer(1, len, c.sampleRate), nd = nb.getChannelData(0);
    for (var i = 0; i < len; i++) nd[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var n = c.createBufferSource(), ng = c.createGain(); n.buffer = nb; ng.gain.value = 0.25; n.connect(ng); ng.connect(sfx); n.start(t);
  }
  function tick(when, hi) {
    var c = audio(); if (!c) return; var t = when || c.currentTime;
    var o = c.createOscillator(), g = c.createGain(); o.type = 'square'; o.frequency.value = hi ? 1500 : 1000;
    g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05); o.connect(g); g.connect(sfx); o.start(t); o.stop(t + 0.06);
  }
  function chime() { var c = audio(); if (!c) return; [84, 88, 91].forEach(function (m, i) { piano(m, 0.6, c.currentTime + i * 0.08, 0.25); }); }
  function boop() {
    var c = audio(); if (!c) return; var t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(330, t); o.frequency.exponentialRampToValueAtTime(220, t + 0.2);
    g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3); o.connect(g); g.connect(sfx); o.start(t); o.stop(t + 0.32);
  }

  // Light background music: a soft pentatonic lullaby, only on menus, ducked while anyone talks
  var music = { on: false, timer: null, step: 0, next: 0 };
  var PROG = [[48, 60, 64, 67, 72], [45, 57, 60, 64, 69], [41, 57, 60, 65, 69], [43, 55, 59, 62, 67]];
  var MELO = [76, 74, 72, 74, 76, 79, 76, 74, 72, 69, 72, 74, 76, 74, 72, 72];
  function musicLevel() { return speaking ? 0.012 : 0.05; }
  function startMusic() {
    if (!state.settings.music || music.on || mic.on) return;
    var c = audio(); if (!c) return;
    music.on = true; music.next = c.currentTime + 0.1;
    musicBus.gain.cancelScheduledValues(c.currentTime); musicBus.gain.setTargetAtTime(musicLevel(), c.currentTime, 0.6);
    music.timer = setInterval(function () {
      var spb = 60 / 76 / 2;
      while (music.next < c.currentTime + 0.4) {
        var bar = Math.floor(music.step / 8) % 4, beat = music.step % 8, ch = PROG[bar];
        var nt = c.createOscillator(), g = c.createGain(), t = music.next;
        nt.type = 'sine'; nt.frequency.value = LN.midiToFreq(beat === 0 ? ch[0] : ch[1 + (beat % 4)]);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(beat === 0 ? 0.5 : 0.28, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + spb * 2.5);
        nt.connect(g); g.connect(musicBus); nt.start(t); nt.stop(t + spb * 2.6);
        if (beat % 2 === 0 && music.step % 32 >= 16) {
          var m = c.createOscillator(), mg = c.createGain(); m.type = 'triangle';
          m.frequency.value = LN.midiToFreq(MELO[(music.step / 2) % 16]);
          mg.gain.setValueAtTime(0.0001, t); mg.gain.exponentialRampToValueAtTime(0.22, t + 0.03); mg.gain.exponentialRampToValueAtTime(0.0001, t + spb * 1.8);
          m.connect(mg); mg.connect(musicBus); m.start(t); m.stop(t + spb * 2);
        }
        music.step++; music.next += spb;
      }
    }, 120);
  }
  function stopMusic() {
    if (!music.on) return; music.on = false; clearInterval(music.timer);
    if (actx) { musicBus.gain.cancelScheduledValues(actx.currentTime); musicBus.gain.setTargetAtTime(0, actx.currentTime, 0.15); }
  }
  function duck() { if (music.on && actx) musicBus.gain.setTargetAtTime(musicLevel(), actx.currentTime, 0.2); }

  // =============== Voice ===============
  var synth = window.speechSynthesis || null;
  var voices = [], speaking = false, speakToken = 0, badVoices = {};
  function scoreVoice(v) {
    if (!/^en/i.test(v.lang)) return -999;
    var n = v.name, s = 0;
    if (/natural|neural/i.test(n)) s += 60;
    if (/online/i.test(n)) s += 20;
    if (/enhanced|premium/i.test(n)) s += 50;
    if (/google/i.test(n)) s += 35;
    if (/samantha|karen|moira|tessa|daniel|serena|ava|allison|susan|kate|martha|siri|aria|jenny|libby|sonia|emma/i.test(n)) s += 25;
    if (/espeak|zira|david|mark|hazel|george|fred|albert|bad news|bells|boing|bubbles|cellos|jester|organ|superstar|trinoids|whisper|wobble|zarvox|junior|ralph|kathy|princess|bahh|deranged|hysterical|good news|grandma|grandpa|rocko|shelley|eddy|flo|reed|sandy/i.test(n)) s -= 45;
    if (/en[-_](GB|US|AU|IE|NZ|CA)/i.test(v.lang)) s += 5;
    if (badVoices[v.name]) s -= 200;
    return s;
  }
  function loadVoices() { if (!synth) return; voices = synth.getVoices().filter(function (v) { return /^en/i.test(v.lang); }); }
  if (synth) { loadVoices(); if (synth.addEventListener) synth.addEventListener('voiceschanged', loadVoices); else synth.onvoiceschanged = loadVoices; }
  function bestVoices() { return voices.slice().sort(function (a, b) { return scoreVoice(b) - scoreVoice(a); }); }
  function chosenVoice() {
    var want = state.settings.voice;
    if (want) { var v = voices.filter(function (x) { return x.name === want && !badVoices[x.name]; })[0]; if (v) return v; }
    return bestVoices()[0] || null;
  }
  function splitSentences(t) { return (t.match(/[^.!?]+[.!?]*\s*/g) || [t]).map(function (s) { return s.trim(); }).filter(Boolean); }
  function stopSpeech() { speakToken++; speaking = false; if (synth) try { synth.cancel(); } catch (e) {} duck(); document.querySelectorAll('.avatar.talk').forEach(function (a) { a.classList.remove('talk'); }); }
  // speak(text, whoKey) -> promise when finished
  function speak(text, whoKey) {
    var token = ++speakToken, w = who(whoKey);
    if (synth) try { synth.cancel(); } catch (e) {}
    var parts = splitSentences(text);
    speaking = true; duck();
    function done() { if (token === speakToken) { speaking = false; duck(); document.querySelectorAll('.avatar.talk').forEach(function (a) { a.classList.remove('talk'); }); } }
    if (!synth || !voices.length && !synth.getVoices().length) {
      return wait(Math.min(6000, 400 + text.length * 55)).then(done);
    }
    var v = chosenVoice();
    return parts.reduce(function (p, s) {
      return p.then(function () {
        if (token !== speakToken) return;
        return new Promise(function (res) {
          var u = new SpeechSynthesisUtterance(s);
          if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'en-GB';
          var q = /\?$/.test(s);
          u.pitch = Math.max(0.1, Math.min(2, w.pitch + (q ? 0.08 : 0)));
          u.rate = w.rate * (age() <= 5 ? 0.92 : 0.98);
          var finished = false, guard = setTimeout(function () { fin(); }, 1500 + s.length * 110);
          function fin() { if (finished) return; finished = true; clearTimeout(guard); setTimeout(res, q ? 320 : 240); }
          u.onend = fin;
          u.onerror = function (e) { if (v && e && e.error && /synthesis|voice|network|not-allowed/.test(e.error) && e.error !== 'interrupted' && e.error !== 'canceled') badVoices[v.name] = 1; fin(); };
          try { synth.speak(u); } catch (e) { fin(); }
        });
      });
    }, Promise.resolve()).then(done);
  }

  // Speech bubble component
  function Bubble(whoKey) {
    var w = who(whoKey);
    var av = h('div', { class: 'avatar', text: w.em, style: 'background:' + w.color });
    var name = h('div', { class: 'who', text: w.name, style: 'color:' + w.label });
    var txt = h('div', { class: 'txt' });
    var last = { t: '', k: whoKey };
    var again = h('button', { class: 'again', 'aria-label': 'Say it again', text: '🔊', onclick: function () { self.say(last.t, last.k); } });
    var el = h('div', { class: 'bubble' }, [av, h('div', { class: 'speech' }, [name, txt, again])]);
    var self = {
      el: el,
      set: function (t, k) {
        k = k || whoKey; var ww = who(k);
        av.textContent = ww.em; av.style.background = ww.color; name.textContent = ww.name; name.style.color = ww.label;
        txt.textContent = fill(t); last = { t: t, k: k };
      },
      say: function (t, k) {
        self.set(t, k); av.classList.add('talk');
        return speak(fill(t), k || whoKey);
      }
    };
    return self;
  }

  // =============== Microphone (real piano) ===============
  var mic = { on: false, stream: null, src: null, an: null, timer: null, tracker: null, onNote: null, onFrame: null, data: null };
  function micSupported() { return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && window.isSecureContext !== false; }
  function startMic(onNote, onFrame) {
    var c = audio();
    if (!c || !micSupported()) return Promise.reject({ name: 'NotSupported' });
    stopMusic();
    mic.onNote = onNote; mic.onFrame = onFrame;
    if (mic.on) return Promise.resolve();
    return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }).then(function (stream) {
      mic.stream = stream; mic.src = c.createMediaStreamSource(stream);
      mic.an = c.createAnalyser(); mic.an.fftSize = 2048; mic.src.connect(mic.an);
      mic.data = new Float32Array(mic.an.fftSize); mic.tracker = new LN.PitchTracker({ minRms: 0.008 }); mic.on = true;
      mic.timer = setInterval(function () {
        if (!mic.on) return;
        if (mic.an.getFloatTimeDomainData) mic.an.getFloatTimeDomainData(mic.data);
        else { var b = new Uint8Array(mic.data.length); mic.an.getByteTimeDomainData(b); for (var i = 0; i < b.length; i++) mic.data[i] = (b[i] - 128) / 128; }
        if (speaking || performance.now() < quietUntil) { mic.tracker.reset(); if (mic.onFrame) mic.onFrame(null, true); return; }
        var r = mic.tracker.feed(mic.data, c.sampleRate);
        if (mic.onFrame) mic.onFrame(r, false);
        if (r && r.onset && mic.onNote) mic.onNote(r.midi, r);
      }, 45);
    });
  }
  function stopMic() {
    if (!mic.on) return; mic.on = false; clearInterval(mic.timer);
    try { mic.src.disconnect(); } catch (e) {}
    mic.stream.getTracks().forEach(function (t) { t.stop(); }); mic.stream = null;
  }

  // =============== Keyboard component ===============
  function kbRange() {
    var w = Math.min(window.innerWidth, 1100);
    if (w < 520) return [60, 72];
    if (w < 820) return [60, 76];
    return [55, 84];
  }
  function Keyboard(opts) {
    opts = opts || {};
    var range = opts.range || kbRange(), lo = range[0], hi = range[1];
    var el = h('div', { class: 'keyboard' }), keys = {};
    var whites = []; for (var m = lo; m <= hi; m++) if (!LN.isBlack(m)) whites.push(m);
    var wpct = 100 / whites.length;
    whites.forEach(function (m) {
      var L = LN.letterOf(m), col = LN.COLORS[L];
      var k = h('div', { class: 'wkey', 'data-m': m }, [
        h('div', { class: 'band', style: 'background:' + col }),
        opts.labels === false ? null : h('div', { class: 'lab', text: L, style: 'background:' + col }),
        L === 'C' && opts.octaves ? h('div', { class: 'oct', text: m === 60 ? 'middle' : '' }) : null
      ]);
      el.appendChild(k); keys[m] = k;
    });
    whites.forEach(function (m, i) {
      if (m + 1 <= hi && LN.isBlack(m + 1)) {
        var b = h('div', { class: 'bkey', 'data-m': m + 1, style: 'left:calc(' + ((i + 1) * wpct) + '% - ' + (wpct * 0.3) + '%);width:' + (wpct * 0.6) + '%' });
        el.appendChild(b); keys[m + 1] = b;
      }
    });
    function press(m) {
      var k = keys[m]; if (!k) return;
      k.classList.add('down'); setTimeout(function () { k.classList.remove('down'); }, 180);
      if (!opts.silent) piano(m);
      if (self.onPress) self.onPress(m);
    }
    el.addEventListener('pointerdown', function (e) {
      var t = e.target.closest('[data-m]'); if (!t) return;
      e.preventDefault(); press(parseInt(t.getAttribute('data-m'), 10));
    });
    var self = {
      el: el, lo: lo, hi: hi, onPress: opts.onPress || null, press: press,
      has: function (m) { return !!keys[m]; },
      light: function (ms) { Object.keys(keys).forEach(function (k) { keys[k].classList.remove('lit'); }); [].concat(ms || []).forEach(function (m) { if (keys[m]) keys[m].classList.add('lit'); }); },
      mark: function (m, cls, ms) { var k = keys[m]; if (!k) return; k.classList.add(cls); setTimeout(function () { k.classList.remove(cls); }, ms || 500); },
      flash: function (m) { var k = keys[m]; if (!k) return; k.classList.add('down'); setTimeout(function () { k.classList.remove('down'); }, 260); },
      // position of a key relative to the keyboard, in px
      rect: function (m) {
        var k = keys[m]; if (!k) return null; var a = el.getBoundingClientRect(), b = k.getBoundingClientRect();
        return { x: b.left - a.left, w: b.width };
      },
      // same letter within this keyboard (closest to middle C)
      sameLetter: function (m) { var best = null; Object.keys(keys).forEach(function (k) { k = +k; if (LN.pc(k) === LN.pc(m) && (best === null || Math.abs(k - 62) < Math.abs(best - 62))) best = k; }); return best; }
    };
    return self;
  }

  // =============== Staff (from age 7) ===============
  function Staff(midi) {
    var W = 230, H = 130, top = 35, sp = 12;
    var svg = '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="note on the staff">';
    for (var i = 0; i < 5; i++) svg += '<line x1="12" x2="' + (W - 12) + '" y1="' + (top + i * sp) + '" y2="' + (top + i * sp) + '" stroke="#2b2350" stroke-width="2"/>';
    svg += '<text x="16" y="' + (top + 4 * sp + 10) + '" font-size="70" font-family="Noto Music, Bravura, Segoe UI Symbol, Apple Symbols, serif" fill="#2b2350">𝄞</text>';
    if (midi != null) {
      var pos = LN.whiteIndex(midi) - LN.whiteIndex(64), y = top + 4 * sp - pos * sp / 2, x = 140;
      for (var p = -2; p >= pos; p -= 2) svg += '<line x1="' + (x - 16) + '" x2="' + (x + 16) + '" y1="' + (top + 4 * sp - p * sp / 2) + '" y2="' + (top + 4 * sp - p * sp / 2) + '" stroke="#2b2350" stroke-width="2"/>';
      for (p = 10; p <= pos; p += 2) svg += '<line x1="' + (x - 16) + '" x2="' + (x + 16) + '" y1="' + (top + 4 * sp - p * sp / 2) + '" y2="' + (top + 4 * sp - p * sp / 2) + '" stroke="#2b2350" stroke-width="2"/>';
      svg += '<ellipse cx="' + x + '" cy="' + y + '" rx="8.5" ry="6.5" transform="rotate(-20 ' + x + ' ' + y + ')" fill="#2b2350"/>';
      var up = pos < 4;
      svg += '<line x1="' + (up ? x + 7.5 : x - 7.5) + '" x2="' + (up ? x + 7.5 : x - 7.5) + '" y1="' + y + '" y2="' + (up ? y - 36 : y + 36) + '" stroke="#2b2350" stroke-width="2.2"/>';
    }
    svg += '</svg>';
    return h('div', { class: 'staffbox', html: svg });
  }

  // =============== Guitar component ===============
  // Vertical guitar: thick string on the left. Tap the top bar for open strings, a fret box for a note,
  // and swipe or tap the body to strum.
  function Guitar(opts) {
    opts = opts || {};
    var FRETS = 4, mode = opts.mode || 'note', placed = {}, muted = opts.muted || [];
    var wrap = h('div', { class: 'guitar' });
    var neck = h('div', { class: 'neck' });
    var openRow = h('div', { class: 'gopen' }), nut = h('div', { class: 'nut' });
    neck.appendChild(openRow); neck.appendChild(nut);
    var rows = [];
    for (var f = 1; f <= FRETS; f++) {
      var r = h('div', { class: 'frow', 'data-f': f }, [h('span', { class: 'fnum', text: f })]);
      if (f === 3) r.appendChild(h('div', { class: 'inlay' }));
      rows.push(r); neck.appendChild(r);
    }
    var body = h('div', { class: 'body' }, [h('div', { class: 'hint', text: opts.strumHint || 'Swipe here to strum' })]);
    wrap.appendChild(neck); wrap.appendChild(body);
    wrap.style.paddingLeft = '26px';
    function xPct(i) { return 10 + i * 16; }
    var strEls = [], bodyStr = [], names = [], cols = [];
    LN.STRINGS.forEach(function (s, i) {
      var wpx = 6.5 - i * 0.9;
      var st = h('div', { class: 'gstr', style: 'left:' + xPct(i) + '%;width:' + wpx + 'px' });
      neck.appendChild(st); strEls.push(st);
      var bs = h('div', { class: 'gstr', style: 'left:' + xPct(i) + '%;width:' + wpx + 'px;bottom:26%' });
      body.appendChild(bs); bodyStr.push(bs);
      var nm = h('div', { class: 'gname', text: s.name === 'e' ? 'E' : s.name, style: 'left:' + xPct(i) + '%;background:' + LN.COLORS[s.name.toUpperCase()] });
      openRow.appendChild(nm); names.push(nm);
      var col = h('div', { class: 'gcol', 'data-s': i, style: 'left:' + (xPct(i) - 8) + '%;width:16%' });
      neck.appendChild(col); cols.push(col);
    });
    var dots = {};
    function dotPos(s, fret) { // in neck coordinates
      var row = rows[fret - 1]; return { left: xPct(s) + '%', top: (row.offsetTop + row.offsetHeight / 2 - 2) + 'px' };
    }
    function setDot(s, fret, cls, label) {
      if (dots[s]) { dots[s].remove(); delete dots[s]; }
      if (!fret) return;
      var p = dotPos(s, fret), d = h('div', { class: 'gdot ' + (cls || ''), text: label || '', style: 'left:' + p.left + ';top:' + p.top });
      neck.appendChild(d); if (cls !== 'fade') dots[s] = d; else setTimeout(function () { d.remove(); }, 1300);
    }
    var ghosts = [];
    function showGhosts(frets) {
      ghosts.forEach(function (g) { g.remove(); }); ghosts = [];
      (frets || []).forEach(function (f, s) {
        if (f > 0) { var p = dotPos(s, f), g = h('div', { class: 'gdot ghost', text: '', style: 'left:' + p.left + ';top:' + p.top }); neck.appendChild(g); ghosts.push(g); }
      });
    }
    function vib(s) { [strEls[s], bodyStr[s]].forEach(function (e) { e.classList.remove('vib'); void e.offsetWidth; e.classList.add('vib'); }); }
    function sound(s, fret, when) { pluck(LN.STRINGS[s].midi + fret, when); vib(s); }
    function setMuted(list) { muted = list || []; names.forEach(function (n, i) { n.classList.toggle('x', muted.indexOf(i) >= 0); n.textContent = muted.indexOf(i) >= 0 ? '✕' : (LN.STRINGS[i].name === 'e' ? 'E' : LN.STRINGS[i].name); }); }
    setMuted(muted);
    function tapAt(e) {
      var rect = neck.getBoundingClientRect(), x = e.clientX - rect.left, y = e.clientY - rect.top;
      var pct = x / rect.width * 100, s = Math.round((pct - 10) / 16); s = Math.max(0, Math.min(5, s));
      var fret = 0;
      rows.forEach(function (r, i) { if (y >= r.offsetTop && y < r.offsetTop + r.offsetHeight) fret = i + 1; });
      return { s: s, fret: fret };
    }
    neck.addEventListener('pointerdown', function (e) {
      e.preventDefault(); var t = tapAt(e);
      if (mode === 'chord') {
        if (t.fret === 0 || placed[t.s] === t.fret) { delete placed[t.s]; setDot(t.s, 0); sound(t.s, 0); }
        else { placed[t.s] = t.fret; setDot(t.s, t.fret, '', ''); sound(t.s, t.fret); }
        if (self.onPlace) self.onPlace(t.s, placed[t.s] || 0, placed);
      } else {
        sound(t.s, t.fret);
        if (t.fret) setDot(t.s, t.fret, 'fade');
        if (self.onNote) self.onNote(t.s, t.fret);
      }
    });
    // strumming
    var strum = null;
    function strX(i) { var r = body.getBoundingClientRect(); return r.left + 26 * 0 + r.width * xPct(i) / 100; }
    body.addEventListener('pointerdown', function (e) {
      e.preventDefault(); try { body.setPointerCapture(e.pointerId); } catch (x) {}
      strum = { x: e.clientX, played: {}, count: 0, t0: performance.now() };
    });
    body.addEventListener('pointermove', function (e) {
      if (!strum) return;
      var a = Math.min(strum.x, e.clientX), b = Math.max(strum.x, e.clientX);
      for (var i = 0; i < 6; i++) { var sx = strX(i); if (sx >= a && sx <= b && !strum.played[i]) { strum.played[i] = 1; strum.count++; if (muted.indexOf(i) < 0) sound(i, placed[i] || 0); } }
      strum.x = e.clientX;
    });
    function endStrum() {
      if (!strum) return; var s = strum; strum = null;
      if (s.count === 0) self.strumAll(); // a tap strums everything
      else if (self.onStrum) self.onStrum(Object.assign({}, placed), s.count);
    }
    body.addEventListener('pointerup', endStrum); body.addEventListener('pointercancel', endStrum);
    var self = {
      el: wrap, onNote: null, onPlace: null, onStrum: null,
      setMode: function (m) { mode = m; },
      clear: function () { placed = {}; Object.keys(dots).forEach(function (s) { setDot(+s, 0); }); },
      placed: function () { return Object.assign({}, placed); },
      setMuted: setMuted, showGhosts: showGhosts,
      lightString: function (i) { names.forEach(function (n, k) { n.classList.toggle('lit', k === i); }); },
      strumAll: function () {
        var c = audio(); if (!c) return; var t = c.currentTime;
        for (var i = 0, k = 0; i < 6; i++) if (muted.indexOf(i) < 0) { sound(i, placed[i] || 0, t + k * 0.035); k++; }
        if (self.onStrum) self.onStrum(Object.assign({}, placed), 6);
      },
      playChord: function (name) {
        var c = audio(); if (!c) return; var ch = LN.CHORDS[name], t = c.currentTime, k = 0;
        ch.frets.forEach(function (f, i) { if (f >= 0) { sound(i, f, t + k * 0.04); k++; } });
      }
    };
    return self;
  }

  // =============== Router ===============
  var root = document.getElementById('app');
  var cur = { name: null, parent: null, leave: [], token: 0 };
  function onLeave(fn) { cur.leave.push(fn); }
  function alive(tok) { return tok === cur.token; }
  // Family Pass (../pass.js): the free version has the first 3 piano lessons, the first 3 guitar lessons and the first 3 songs
  var FP = window.FamilyPass || { locked: function () { return false; }, lockScreen: function () {} };
  function musicLocked(name, arg) {
    if (!FP.locked()) return false;
    if (name === 'lesson') { var L = lessonById(arg); if (!L || state.stars[L.id]) return false; return LESSONS.filter(function (l) { return l.kind === L.kind; }).indexOf(L) >= 3; }
    if (name === 'song') { var i = LN.SONGS.map(function (s) { return s.id; }).indexOf(arg && arg.id); return i >= 3 && !state.songs[arg.id]; }
    return false;
  }
  function go(name, arg, opts) {
    opts = opts || {};
    if (musicLocked(name, arg)) { FP.lockScreen({ what: name === 'song' ? 'This song' : 'This lesson', say: function (t) { speak(t); }, done: function (ok) { if (ok && !musicLocked(name, arg)) go(name, arg, opts); } }); return; }
    cur.leave.forEach(function (f) { try { f(); } catch (e) {} });
    closeOverlay();
    stopSpeech();
    var tok = cur.token + 1;
    cur = { name: name, arg: arg, parent: null, leave: [], token: tok };
    root.innerHTML = '';
    if (!opts.noPush && name !== 'home' && name !== 'welcome') try { history.pushState({ s: name }, ''); } catch (e) {}
    (SCREENS[name] || SCREENS.home)(arg, tok);
    window.scrollTo(0, 0);
  }
  window.addEventListener('popstate', function () {
    if (overlayEl) { closeOverlay(); try { history.pushState({ s: cur.name }, ''); } catch (e) {} return; }
    if (cur.name && cur.name !== 'home' && cur.name !== 'welcome') go(cur.parent || 'home', cur.parentArg, { noPush: true });
  });
  function screen(title, parent, opts) {
    opts = opts || {};
    cur.parent = parent; cur.parentArg = opts.parentArg;
    var top = h('div', { class: 'top' }, [
      parent ? h('button', { class: 'iconbtn back', 'aria-label': 'Back', html: '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>', onclick: function () { go(parent, opts.parentArg, { noPush: true }); } }) : null,
      h('h1', { text: title }),
      opts.noStars ? null : h('div', { class: 'pill', text: '⭐ ' + totalStars() })
    ]);
    var el = h('div', { class: 'screen' }, [top]);
    root.appendChild(el);
    if (opts.music) startMusic(); else stopMusic();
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
          h('button', { class: 'btn pink', text: yes || 'Yes', onclick: function () { closeOverlay(); res(true); } })])]);
    });
  }
  // Reward + read-aloud "Remember!" card
  function reward(o) {
    if (o.stars != null) logMusic();
    return new Promise(function (res) {
      confetti(); chime();
      var kids = [h('div', { class: 'em', text: o.sticker || '🎉' }), h('h2', { text: o.title || 'Well done, ' + childName() + '!' })];
      if (o.stars != null) kids.push(h('div', { class: 'bigstars', html: starsHtml(o.stars) }));
      if (o.sticker) kids.push(h('p', { class: 'muted', text: 'New sticker for your book!' }));
      if (o.remember) kids.push(h('div', { class: 'remember' }, [h('span', { class: 'lbl', text: '💡 Remember!' }), fill(o.remember)]));
      kids.push(h('button', { class: 'btn green', text: 'Got it! 👍', onclick: function () { stopSpeech(); closeOverlay(); res(); } }));
      modal(kids);
      var line = (o.stars === 3 ? 'Three stars! ' : o.stars === 2 ? 'Two stars, well done! ' : o.stars === 1 ? 'You did it! ' : '') + (o.remember ? 'Remember! ' + fill(o.remember) : '');
      if (line) speak(line, o.who || 'buddy');
    });
  }
  function starsFor(mistakes, items) { var r = mistakes / Math.max(1, items); return r <= 0.15 ? 3 : r <= 0.5 ? 2 : 1; }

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
    return null; // installing is offered by the main Curious Minds screen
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
      h('p', { text: 'Open your browser menu (⋮ or …) and choose "Install app" or "Add to Home screen".' }),
      h('button', { class: 'btn', text: 'OK', onclick: closeOverlay })]);
  }
  function iosSteps() {
    var kids = [h('h2', { text: 'Add to Home Screen' })];
    if (inApp) kids.push(h('p', { class: 'remember', style: 'font-size:17px', text: 'First open this page in Safari: tap ••• or the compass icon and choose "Open in Safari". iPhones can only add apps from Safari.' }));
    kids.push(
      h('div', { class: 'step' }, [h('div', { class: 'num', text: '1' }), h('div', { class: 'ico', html: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#0a84ff" stroke-width="2"><path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 12v8h14v-8"/></svg>' }), h('div', { text: isIPad ? 'Tap the Share button at the top of Safari.' : 'Tap the Share button at the bottom of Safari.' })]),
      h('div', { class: 'step' }, [h('div', { class: 'num', text: '2' }), h('div', { class: 'ico', text: '➕' }), h('div', { text: 'Scroll down and tap "Add to Home Screen".' })]),
      h('div', { class: 'step' }, [h('div', { class: 'num', text: '3' }), h('div', { class: 'ico', text: '✅' }), h('div', { text: 'Tap "Add". The Curious Minds icon appears on your home screen.' })]),
      h('button', { class: 'btn', text: 'Got it', onclick: closeOverlay }));
    var o = modal(kids, isIPad ? 'ipad' : '');
    if (!inApp) o.appendChild(h('div', { class: 'iosarrow', text: '⬇' }));
  }
  function shareApp() {
    var url = location.origin + location.pathname.replace(/index\.html$/, '');
    url = url.replace(/music\/$/, '');
    var text = 'Curious Minds: a free learning app for children aged 4 to 10, with reading, maths, science, Arabic, music and more. No sign-up, no ads, works offline.';
    if (navigator.share) { navigator.share({ title: 'Curious Minds', text: text, url: url }).catch(function () {}); return; }
    modal([h('div', { class: 'em', text: '💌' }), h('h2', { text: 'Share with parents' }),
      h('div', { class: 'code', text: url }),
      h('div', { class: 'row center', style: 'margin-top:12px' }, [
        h('a', { class: 'btn green', href: 'https://wa.me/?text=' + encodeURIComponent(text + ' ' + url), target: '_blank', rel: 'noopener', text: 'WhatsApp' }),
        h('button', { class: 'btn alt', text: 'Copy link', onclick: function () { copyText(url); } })]),
      h('p', {}, [h('button', { class: 'btn small alt', text: 'Close', onclick: closeOverlay })])]);
  }
  function copyText(t) {
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { toast('Copied!'); }, function () { toast('Press and hold the text to copy it.'); });
    else toast('Press and hold the text to copy it.');
  }

  // Grown-ups button: press and hold for 2 seconds
  function holdButton(label, onDone) {
    var b = h('button', { class: 'iconbtn hold', 'aria-label': label, text: '⚙️' }), fillEl = h('i'), timer = null, start = 0;
    b.appendChild(fillEl);
    function down(e) { e.preventDefault(); start = performance.now(); timer = setInterval(function () { var p = (performance.now() - start) / 1800; fillEl.style.width = Math.min(100, p * 100) + '%'; if (p >= 1) { up(); onDone(); } }, 30); }
    function up() { clearInterval(timer); timer = null; fillEl.style.width = '0'; }
    b.addEventListener('pointerdown', down); b.addEventListener('pointerup', function () { if (timer && performance.now() - start < 1800) toast('Grown-ups: press and hold ⚙️'); up(); });
    b.addEventListener('pointerleave', up); b.addEventListener('pointercancel', up);
    return b;
  }

  var SCREENS = {};

  // =============== Welcome ===============
  SCREENS.welcome = function () {
    if (!window.LN_TEST) { location.replace('../'); return; } // the child is set up once, in the main app
    stopMusic();
    var el = h('div', { class: 'screen' }); root.appendChild(el);
    var data = { name: '', age: 0, buddy: '' };
    el.appendChild(h('div', { class: 'logo' }, [h('div', { class: 'mark', text: '🎹' }), h('h1', { text: 'Music Studio' }), h('div', { class: 'muted', text: 'Piano, guitar and songs for little musicians' })]));
    var panel = h('div', { class: 'panel' }); el.appendChild(panel);
    function step1() {
      panel.innerHTML = '';
      var inp = h('input', { class: 'field', placeholder: 'Your name', maxlength: '16', autocomplete: 'off', value: data.name });
      panel.appendChild(h('h2', { text: "Hello! What's your name?" }));
      panel.appendChild(inp);
      panel.appendChild(h('div', { class: 'center', style: 'margin-top:14px' }, [h('button', { class: 'btn green', text: 'Next ➡️', onclick: function () {
        var n = inp.value.trim().replace(/[<>]/g, ''); if (!n) { inp.focus(); toast('Type your name first 🙂'); return; }
        data.name = n.charAt(0).toUpperCase() + n.slice(1); audio(); step2(); } })]));
      panel.appendChild(h('p', { class: 'small muted', style: 'text-align:center;margin-top:16px' }, [
        'Grown-ups: moving from another device? ', h('a', { href: '#', text: 'Use a backup code', onclick: function (e) { e.preventDefault(); restoreBox(); } })]));
    }
    function step2() {
      panel.innerHTML = '';
      panel.appendChild(h('h2', { text: 'How old are you, ' + data.name + '?' }));
      var ages = h('div', { class: 'ages' });
      [4, 5, 6, 7, 8].forEach(function (a) { ages.appendChild(h('button', { class: 'age', text: String(a), onclick: function () { data.age = a; piano(55 + a * 2, 0.8); step3(); } })); });
      panel.appendChild(ages);
    }
    function step3() {
      panel.innerHTML = '';
      panel.appendChild(h('h2', { text: 'Pick a music buddy!' }));
      var g = h('div', { class: 'buddies' });
      BUDDIES.forEach(function (b) {
        g.appendChild(h('button', { class: 'buddy', onclick: function () {
          data.buddy = b.id; g.querySelectorAll('.buddy').forEach(function (x) { x.classList.remove('sel'); }); this.classList.add('sel');
          piano(72, 0.5); start.disabled = false; } }, [h('span', { class: 'em', text: b.em }), b.name]));
      });
      panel.appendChild(g);
      var start = h('button', { class: 'btn green', text: "Let's play! 🎵", disabled: 'disabled', onclick: function () {
        state.profile = { name: data.name, age: data.age, buddy: data.buddy }; save();
        go('home', { greet: true });
      } });
      panel.appendChild(h('div', { class: 'center', style: 'margin-top:14px' }, [start]));
    }
    step1();
  };

  // =============== Home ===============
  SCREENS.home = function (arg) {
    if (!state.profile) return go('welcome');
    cur.parent = null;
    var b = buddy();
    var el = h('div', { class: 'screen' }); root.appendChild(el);
    startMusic();
    el.appendChild(h('section', { class: 'mhero' }, [
      h('div', { class: 'mh-notes', 'aria-hidden': 'true' }, [h('i', { text: '♪' }), h('i', { text: '♫' }), h('i', { text: '♩' }), h('i', { text: '♬' }), h('i', { text: '♪' })]),
      h('div', { class: 'mh-top' }, [
        h('button', { class: 'hubback', 'aria-label': 'Back to Curious Minds', onclick: backToHub, html: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg><span>All learning</span>' }),
        h('div', { class: 'grow' }),
        h('div', { class: 'pill', text: '⭐ ' + totalStars() }),
        holdButton('Grown-ups settings', function () { go('settings'); })]),
      h('div', { class: 'hello' }, [
        h('div', { class: 'avatar', text: b.em, style: 'background:' + b.color }),
        h('div', { class: 'grow' }, [h('div', { class: 'big', text: 'Music Studio' }), h('div', { class: 'muted', text: b.name + ' and ' + childName() + ' are ready to make music' })])])
    ]));
    var ban = installBanner(); if (ban) el.appendChild(ban);
    var bub = Bubble('buddy'); el.appendChild(bub.el);
    var next = nextLesson();
    var tip = pick(TIPS);
    if (arg && arg.greet) {
      bub.say('Hi {name}! I\'m {buddy}, your music buddy. Let\'s start with the piano. Tap the piano!');
    } else bub.set(next ? 'Next up: ' + next.title + '. ' + tip : tip);
    var pc = state.practice.length;
    var tiles = h('div', { class: 'tiles' }, [
      tile('🎹', 'Piano', lessonCount('piano'), 'c1', function () { go('pianoHub'); }, next && next.kind === 'piano'),
      tile('🎸', 'Guitar', lessonCount('guitar'), 'c2', function () { go('guitarHub'); }, next && next.kind === 'guitar'),
      tile('🎤', 'My real piano', 'Play and I listen', 'c3', function () { go('listenHub'); }),
      tile('🎶', 'Songs', LN.SONGS.length + ' songs', 'c4', function () { go('songs'); }),
      tile('🎲', 'Games', 'Ears, memory, rhythm', 'c5', function () { go('games'); }),
      tile('📺', 'Stories', 'Meet the band', 'c6', function () { go('stories'); }),
      tile('🧩', 'Practice corner', pc ? pc + ' to try again' : 'All clear!', 'c7', function () { go('practice'); }, false, pc),
      tile('📒', 'Sticker book', state.stickers.length + ' stickers', 'c3', function () { go('stickers'); })
    ]);
    el.appendChild(tiles);
  };
  function tile(em, t, s, cls, fn, isNext, badge) {
    return h('button', { class: 'tile ' + cls, onclick: fn }, [
      h('div', { class: 'em', text: em }), h('div', { class: 't', text: t }), h('div', { class: 's', text: s }),
      isNext ? h('div', { class: 'next-tag', text: 'Next' }) : null, badge ? h('div', { class: 'badge', text: String(badge) }) : null]);
  }
  var TIPS = [
    'Did you know? A piano has 88 keys!', 'Tip: sit up tall and keep your fingers curved, like holding a bubble.',
    'Did you know? Guitar strings wiggle so fast you can\'t see them.', 'Tip: clap along to any song you hear today.',
    'Did you know? The music alphabet only has seven letters.', 'Tip: hum a note, then find it on the piano.',
    'Did you know? High notes wiggle fast, low notes wiggle slowly.'];

  // =============== Lessons ===============
  function T(kb, L) { return kb.sameLetter(LN.parseNote(L + '4')); }
  function letterStep(kb, L, say) {
    return { say: say || 'Can you find ' + L + '?', want: function (e) { return LN.letterOf(e.m) === L; },
      hint: function (e) { return LN.explainNote(T(kb, L), e.m); }, show: function () { return T(kb, L); }, practice: { t: 'note', L: L } };
  }
  function letterSteps(kb, list) { return list.map(function (L, i) { return letterStep(kb, L, i === 0 ? 'Find ' + L + '.' : pick(['Now find ' + L + '.', 'Can you find ' + L + '?', 'Where is ' + L + '?', 'Tap ' + L + '.'])); }); }

  var LESSONS = [
    { id: 'p1', kind: 'piano', em: '⬛', title: 'Black and white keys', who: 'melody',
      intro: ['Hi {name}! I\'m Melody, and I love the piano.', 'Look at the black keys. They sit in little groups.', 'Some groups have two black keys, like bunny ears. Some have three, like a crown.'],
      build: function () {
        function grp(n, say) { return { say: say, want: function (e) { return LN.blackGroupOf(e.m) === n; },
          hint: function (e) { return !LN.isBlack(e.m) ? 'That was a white key. Look for the black keys sitting together in ' + (n === 2 ? 'twos.' : 'threes.') : n === 2 ? 'That one is in a group of three. Find two black keys side by side, like bunny ears.' : 'That one is in a group of two. Find three black keys together, like a crown.'; } }; }
        return [grp(2, 'Tap a black key in a group of two.'), grp(3, 'Now tap a black key in a group of three.'), grp(2, 'Bunny ears again! A group of two.'), grp(3, 'And the crown! A group of three.')];
      },
      remember: 'Black keys come in groups of two and three. Two are like bunny ears, three are like a crown.' },
    { id: 'p2', kind: 'piano', em: '🍓', title: 'Find C', who: 'melody',
      intro: ['Now let\'s meet C. C is a very important note.', 'Find the two black keys. C lives just to the left of them, like a little door.'],
      build: function (kb) { return [letterStep(kb, 'C', 'Find a C.'), letterStep(kb, 'C', 'Find another C!'), letterStep(kb, 'C', 'One more C. Any C you like.')]; },
      remember: 'C lives just to the left of the two black keys. It\'s red, like a strawberry.' },
    { id: 'p3', kind: 'piano', em: '🐦', title: 'High and low', who: 'melody',
      intro: [['tweet', 'Hi, I\'m Tweet! I sing high and tiny.', [84, 88]], ['rumble', 'And I\'m Rumble. I sing low and big.', [36, 40]], ['melody', 'On the piano, high notes live on the right side. Low notes live on the left.']],
      build: function (kb) {
        var mid = (kb.lo + kb.hi) / 2, ref = [];
        var whites = []; for (var m = kb.lo + 2; m <= kb.hi - 2; m++) if (!LN.isBlack(m)) whites.push(m);
        function rel(up) { var r = pick(whites); return { light: r, say: up ? 'I lit up a key. Tap a key that is higher.' : 'Now tap a key that is lower than the glowing one.',
          onStart: function () { piano(r); }, want: function (e) { return up ? e.m > r : e.m < r; },
          hint: function (e) { return e.m === r ? 'That\'s the same key. Go ' + (up ? 'right' : 'left') + ' to go ' + (up ? 'higher.' : 'lower.') : 'That one is ' + (up ? 'lower' : 'higher') + '. ' + (up ? 'Higher is to the right, where Tweet sings.' : 'Lower is to the left, where Rumble sings.'); },
          practice: { t: 'hl', a: r, b: up ? r + 5 : r - 5 } }; }
        return [
          { say: 'Tap a high note, on Tweet\'s side.', who: 'tweet', want: function (e) { return e.m > mid; }, hint: function () { return 'That one is on the low side. Go further right for Tweet.'; } },
          { say: 'Now a low note, on Rumble\'s side.', who: 'rumble', want: function (e) { return e.m < mid; }, hint: function () { return 'That one is on the high side. Go further left for Rumble.'; } },
          rel(true), rel(false), rel(true)];
      },
      remember: 'The right side is high, like Tweet. The left side is low, like Rumble.' },
    { id: 'p4', kind: 'piano', em: '🍊', title: 'C, D and E', who: 'melody',
      intro: ['C has two friends next door: D and E.', 'D sits in the middle of the two black keys. E is just to their right.'],
      build: function (kb) { return letterSteps(kb, ['C', 'D', 'E', 'E', 'D', 'C']); },
      remember: 'C, D and E sit around the two black keys: left, middle and right.' },
    { id: 'p5', kind: 'piano', em: '🍀', title: 'F and G', who: 'melody',
      intro: ['Now look at the three black keys.', 'F is just to their left. G is the first white key inside them.'],
      build: function (kb) { return letterSteps(kb, ['F', 'G', 'F', 'E', 'G', 'F']); },
      remember: 'F is just left of the three black keys. G comes right after F.' },
    { id: 'p6', kind: 'piano', em: '🫐', title: 'A and B', who: 'melody',
      intro: ['Two more notes and you know them all!', 'A is the second white key inside the three black keys. B is just to their right.'],
      build: function (kb) { return letterSteps(kb, ['A', 'B', 'A', 'G', 'B', 'C']); },
      remember: 'A and B finish the music rainbow. After B, we start again at C!' },
    { id: 'p7', kind: 'piano', em: '🌈', title: 'Rainbow walk', who: 'melody',
      intro: ['Let\'s walk up the whole rainbow, one key at a time.', 'Start on C and go right.'],
      build: function (kb) { var L = ['C', 'D', 'E', 'F', 'G', 'A', 'B'], out = [], base = T(kb, 'C');
        L.concat(['C']).forEach(function (l, i) { var m = i < 7 ? base + [0, 2, 4, 5, 7, 9, 11][i] : base + 12; if (!kb.has(m)) m = T(kb, l);
          out.push({ say: i === 0 ? 'Start on C.' : 'Next: ' + l + '.', want: function (e) { return LN.letterOf(e.m) === l; }, hint: function (e) { return LN.explainNote(m, e.m); }, show: function () { return m; }, practice: { t: 'note', L: l } }); });
        return out; },
      remember: 'The music alphabet is only seven letters: C, D, E, F, G, A, B. Then it starts again.' },
    { id: 'p8', kind: 'piano', em: '🎼', title: 'Notes on the staff', who: 'melody', staff: true,
      intro: ['Big musicians read notes on five lines called a staff.', 'Middle C sits below the staff on its own little line.', 'Each line and each space is the next white key.'],
      build: function (kb) { return [60, 64, 67, 62, 65, 69, 71, 72].filter(function (m) { return kb.has(m); }).map(function (m) {
        var L = LN.letterOf(m);
        return { staff: m, say: 'Which key is this note?', want: function (e) { return LN.letterOf(e.m) === L; },
          hint: function (e) { return 'This note is ' + L + '. ' + LN.explainNote(m, e.m); }, show: function () { return m; }, practice: { t: 'staff', m: m } }; }); },
      remember: 'Each line and space on the staff is a note. Going up the staff means going up the piano.' },

    { id: 'g1', kind: 'guitar', em: '🎸', title: 'Meet the guitar', who: 'strummy',
      intro: ['Hi {name}! I\'m Strummy, and this is my guitar.', 'It has six strings. The thick ones on the left sound low. The thin ones on the right sound high.'],
      build: function () { function s(i, say) { return { say: say, want: function (e) { return e.s === i; }, hint: function (e) { return LN.explainString(i, e.s); }, practice: { t: 'string', s: i } }; }
        return [s(0, 'Tap the thickest string. It sounds low, like Rumble.'), s(5, 'Now tap the thinnest string. It sounds high, like Tweet.'), s(0, 'Back to the thick one!'), s(5, 'And the thin one again.')]; },
      remember: 'A guitar has six strings. Thick strings sound low, thin strings sound high.' },
    { id: 'g2', kind: 'guitar', em: '🧨', title: 'String names', who: 'strummy',
      intro: ['Each string has a name. Say it with me: Eddie Ate Dynamite, Good Bye Eddie!', 'That\'s E, A, D, G, B, E, from thick to thin.'],
      build: function () { var order = [1, 2, 3, 4].concat(shuffle([0, 1, 2, 3, 4, 5]).slice(0, 2));
        return order.map(function (i) { return { lightString: i, say: 'Tap the ' + LN.stringLabel(i) + ' string.', want: function (e) { return e.s === i; }, hint: function (e) { return LN.explainString(i, e.s); }, practice: { t: 'string', s: i } }; }); },
      remember: 'Eddie Ate Dynamite, Good Bye Eddie: E, A, D, G, B, E.' },
    { id: 'g3', kind: 'guitar', em: '🪜', title: 'Frets go higher', who: 'strummy',
      intro: ['The little lines across the neck are called frets.', 'Press a string behind a fret and it sings a little higher.'],
      build: function () { function f(s, n, say) { return { say: say, want: function (e) { return e.s === s && e.f === n; },
          hint: function (e) { return e.s !== s ? LN.explainString(s, e.s) : 'Right string! Now tap ' + (n === 0 ? 'up in the name bar, with no fret.' : 'in box number ' + n + '.'); } }; }
        return [f(5, 0, 'Tap the thin E string up in the name bar. That plays it open.'), f(5, 1, 'Now tap the thin E in fret box 1.'), f(5, 2, 'Fret box 2. Hear it climb?'), f(5, 3, 'Fret box 3. That note is a G!'), f(0, 0, 'Now the thick E, open.'), f(0, 3, 'Thick E, fret box 3. Another G, but low like Rumble.')]; },
      remember: 'Every fret makes the note a little higher.' },
    { id: 'g4', kind: 'guitar', em: '🌙', title: 'E minor chord', who: 'strummy', chords: ['Em'],
      intro: ['Let\'s play a real chord! A chord is lots of strings sounding together.', 'For E minor, put a finger on the A string and the D string, both in fret box 2. Tap the glowing spots.'],
      build: function () { return chordSteps('Em'); },
      remember: 'E minor: two fingers in fret box 2, on the A and D strings. Then strum all six.' },
    { id: 'g5', kind: 'guitar', em: '☀️', title: 'Easy G and C', who: 'strummy', chords: ['G', 'C'],
      intro: ['Here are two one-finger chords, made just for small hands.', 'We skip the strings with a cross. Only strum the others.'],
      build: function () { return chordSteps('G').concat(chordSteps('C')); },
      remember: 'Easy G: one finger on the thin E in box 3. Easy C: one finger on the B string in box 1.' },
    { id: 'g6', kind: 'guitar', em: '🔀', title: 'Chord switch', who: 'strummy', chords: ['Em', 'G', 'C'],
      intro: ['Guitar players switch chords all the time.', 'I\'ll show a chord card. Make the shape, then strum!'],
      build: function () { var seq = ['Em', 'G', 'C', 'G', 'Em', 'C'], out = [];
        seq.forEach(function (c) { out.push({ chord: c, say: LN.CHORDS[c].label + '! Make the shape and strum.', strumStep: true, want: function (e) { return e.strum && LN.checkChordShape(c, e.placed).ok; }, hint: function (e) { return chordHint(c, e.placed); } }); });
        return out; },
      remember: 'Lift your fingers, move them to the new spots, then strum. Practice makes it smooth!' }
  ];
  function chordHint(c, placed) {
    var r = LN.checkChordShape(c, placed || {});
    if (r.missing.length) return 'Almost! Put a finger on the ' + LN.stringLabel(r.missing[0]) + ' string in box ' + LN.CHORDS[c].frets[r.missing[0]] + '. Look for the glowing spot.';
    if (r.extra.length) return 'One finger is on the wrong spot, on the ' + LN.stringLabel(r.extra[0]) + ' string. Tap it to lift it off.';
    return 'Now strum!';
  }
  function chordSteps(c) {
    var ch = LN.CHORDS[c];
    return [
      { chord: c, say: 'Put your fingers on the glowing spots for ' + ch.label + '.', soft: true,
        want: function (e) { return e.place && LN.checkChordShape(c, e.placed).ok; }, hint: function (e) { return e.place ? null : chordHint(c, e.placed); } },
      { chord: c, strumStep: true, say: 'Great fingers! Now strum. Swipe across the strings, or tap the body.',
        want: function (e) { return e.strum && LN.checkChordShape(c, e.placed).ok; }, hint: function (e) { return e.strum ? chordHint(c, e.placed) : null; } }];
  }
  function lessonById(id) { return LESSONS.filter(function (l) { return l.id === id; })[0]; }
  function lessonsOf(kind) { return LESSONS.filter(function (l) { return l.kind === kind && (!l.staff || staffOn()); }); }
  function lessonCount(kind) { var all = lessonsOf(kind), done = all.filter(function (l) { return state.stars[l.id]; }).length; return done + ' of ' + all.length + ' lessons'; }
  function nextLesson() { var all = lessonsOf('piano').concat(lessonsOf('guitar')); return all.filter(function (l) { return !state.stars[l.id]; })[0] || null; }

  function lessonHub(kind, title) {
    var el = screen(title, 'home', { music: true });
    var list = lessonsOf(kind), nx = list.filter(function (l) { return !state.stars[l.id]; })[0];
    var bub = Bubble(kind === 'piano' ? 'melody' : 'strummy'); el.appendChild(bub.el);
    bub.set(nx ? 'Tap ' + nx.title + ' to start.' : 'You finished every lesson! Play freely, or try for three stars.');
    var tiles = h('div', { class: 'tiles' });
    tiles.appendChild(tile(kind === 'piano' ? '🎹' : '🎸', 'Free play', 'Play anything', 'c4', function () { go(kind === 'piano' ? 'pianoFree' : 'guitarFree'); }));
    list.forEach(function (l, i) {
      var s = state.stars[l.id] || 0;
      var t = h('button', { class: 'tile c' + ((i % 6) + 1) + (s ? ' done' : ''), onclick: function () { go('lesson', l.id); } }, [
        h('div', { class: 'em', text: l.em }), h('div', { class: 't', text: l.title }), h('div', { class: 'stars', html: starsHtml(s) }),
        l === nx ? h('div', { class: 'next-tag', text: 'Next' }) : null]);
      tiles.appendChild(t);
    });
    if (kind === 'piano' && !staffOn()) tiles.appendChild(h('div', { class: 'tile', style: 'opacity:.6' }, [h('div', { class: 'em', text: '🎼' }), h('div', { class: 't', text: 'Notes on the staff' }), h('div', { class: 'lock-tag', text: 'Opens at age 7' })]));
    el.appendChild(tiles);
  }
  SCREENS.pianoHub = function () { lessonHub('piano', 'Piano'); };
  SCREENS.guitarHub = function () { lessonHub('guitar', 'Guitar'); };

  SCREENS.lesson = function (id, tok) {
    var L = lessonById(id); if (!L) return go('home');
    var hub = L.kind === 'piano' ? 'pianoHub' : 'guitarHub';
    var el = screen(L.title, hub);
    var bub = Bubble(L.who); el.appendChild(bub.el);
    var dotsEl = h('div', { class: 'dots' }); el.appendChild(dotsEl);
    var extra = h('div'); el.appendChild(extra);
    var inst, kb = null, gt = null, waiter = null;
    if (L.kind === 'piano') { kb = Keyboard({ octaves: true }); inst = h('div', { class: 'kbwrap' }, [kb.el]); kb.onPress = function (m) { if (waiter) waiter({ m: m }); }; }
    else {
      gt = Guitar({ mode: L.chords ? 'chord' : 'note' }); inst = gt.el;
      gt.onNote = function (s, f) { if (waiter) waiter({ s: s, f: f }); };
      gt.onPlace = function (s, f, placed) { if (waiter) waiter({ place: true, placed: placed }); };
      gt.onStrum = function (placed) { if (waiter) waiter({ strum: true, placed: placed }); };
    }
    el.appendChild(inst);
    var steps = L.build(kb), mistakes = 0;
    steps.forEach(function () { dotsEl.appendChild(h('i')); });
    function dots(i) { [].forEach.call(dotsEl.children, function (d, k) { d.className = k < i ? 'on' : k === i ? 'cur' : ''; }); }
    (async function run() {
      dots(0);
      for (var j = 0; j < L.intro.length; j++) {
        if (!alive(tok)) return;
        var line = L.intro[j];
        if (Array.isArray(line)) { if (line[2]) line[2].forEach(function (m, k) { piano(m, 1, audio() && audio().currentTime + k * 0.35); }); await bub.say(line[1], line[0]); }
        else await bub.say(line);
      }
      for (var i = 0; i < steps.length; i++) {
        if (!alive(tok)) return;
        var st = steps[i], misses = 0; dots(i);
        extra.innerHTML = '';
        if (st.staff != null) extra.appendChild(Staff(st.staff));
        if (st.chord) { extra.appendChild(h('div', { class: 'center' }, [h('div', { class: 'chordcard', html: LN.CHORDS[st.chord].label + '<small>' + LN.CHORDS[st.chord].mood + '</small>' })]));
          gt.setMuted(LN.CHORDS[st.chord].frets.map(function (f, k) { return f < 0 ? k : -1; }).filter(function (k) { return k >= 0; }));
          gt.showGhosts(LN.CHORDS[st.chord].frets); }
        if (gt && st.lightString != null) gt.lightString(st.lightString);
        if (kb) kb.light(st.light != null ? st.light : []);
        if (st.onStart) st.onStart();
        bub.say(st.say, st.who);
        await new Promise(function (res) {
          waiter = function (ev) {
            if (gt && !L.chords && ev.strum) return; // strumming is just for fun in string lessons
            if (st.want(ev)) {
              waiter = null; chime(); if (kb && ev.m != null) kb.mark(ev.m, 'good', 600);
              bub.say(pick(PRAISE), 'buddy'); setTimeout(res, 900); return;
            }
            var hint = st.hint ? st.hint(ev) : null;
            if (st.soft && !hint) return; // exploring, not a mistake
            if (st.soft && ev.place) return;
            if (hint === null) return;
            misses++; mistakes++; boop();
            if (kb && ev.m != null) kb.mark(ev.m, 'bad', 600);
            if (st.practice) addPractice(st.practice);
            bub.say(hint || 'Not quite. Try again!');
            if (misses >= 1 && st.show && kb) kb.light(st.show());
            if (misses >= 2 && gt && st.chord) gt.showGhosts(LN.CHORDS[st.chord].frets);
          };
        });
        if (gt && st.strumStep) { gt.clear(); gt.showGhosts([]); }
        if (gt) gt.lightString(-1);
      }
      if (!alive(tok)) return;
      dots(steps.length);
      var stars = starsFor(mistakes, steps.length), first = !state.stars[L.id];
      state.stars[L.id] = Math.max(state.stars[L.id] || 0, stars); save();
      await reward({ stars: stars, sticker: first ? giveSticker() : null, remember: L.remember, who: L.who });
      if (alive(tok)) go(hub, null, { noPush: true });
    })();
    onLeave(function () { waiter = null; });
  };

  // Free play
  SCREENS.pianoFree = function () {
    var el = screen('Piano free play', 'pianoHub');
    var bub = Bubble('melody'); el.appendChild(bub.el);
    var big = h('div', { class: 'bignote', text: '🎵' }); el.appendChild(big);
    var kb = Keyboard({ octaves: true }); el.appendChild(h('div', { class: 'kbwrap' }, [kb.el]));
    bub.say('Play anything you like! Every key has its own colour.');
    kb.onPress = function (m) { var L = LN.letterOf(m); big.textContent = L || '♯'; big.style.background = L ? LN.COLORS[L] : '#2b2350'; big.classList.add('hit'); setTimeout(function () { big.classList.remove('hit'); }, 120); };
  };
  SCREENS.guitarFree = function () {
    var el = screen('Guitar free play', 'guitarHub');
    var bub = Bubble('strummy'); el.appendChild(bub.el);
    var row = h('div', { class: 'row center', style: 'margin-bottom:6px' });
    var gt = Guitar({ mode: 'note' });
    ['Em', 'G', 'C'].forEach(function (c) { row.appendChild(h('button', { class: 'btn small alt', text: LN.CHORDS[c].label, onclick: function () { gt.clear(); gt.setMode('chord'); var f = LN.CHORDS[c].frets; gt.showGhosts(f); gt.setMuted(f.map(function (x, k) { return x < 0 ? k : -1; }).filter(function (k) { return k >= 0; })); bub.say('Tap the glowing spots, then strum!'); } })); });
    row.appendChild(h('button', { class: 'btn small alt', text: 'Clear', onclick: function () { gt.clear(); gt.showGhosts([]); gt.setMuted([]); gt.setMode('note'); } }));
    el.appendChild(row); el.appendChild(gt.el);
    bub.say('Tap a string to pluck it, or swipe the body to strum. Try a chord button too!');
  };

  // =============== Real piano (microphone) ===============
  var micState = 'unknown'; // unknown | on | refused | unsupported
  function micErrorPanel(err, onScreen) {
    var name = err && err.name, msg;
    if (name === 'NotSupported' || !micSupported()) msg = 'This browser can\'t use the microphone here. Open Curious Minds in Safari or Chrome (not inside WhatsApp or Instagram), or install it to the home screen.';
    else if (name === 'NotFoundError' || name === 'OverconstrainedError') msg = 'I couldn\'t find a microphone on this device.';
    else msg = 'The microphone was not allowed. Grown-ups: tap the ⓐA or 🔒 icon next to the web address, set Microphone to Allow, then try again.';
    return h('div', { class: 'panel' }, [h('h2', { text: '🙉 I can\'t hear yet' }), h('p', { text: msg }),
      h('div', { class: 'row' }, [h('button', { class: 'btn', text: 'Try again', onclick: function () { go('listenHub', null, { noPush: true }); } }),
        h('button', { class: 'btn alt', text: '🎹 Play on the screen piano', onclick: onScreen })])]);
  }
  SCREENS.listenHub = function () {
    var el = screen('My real piano', 'home');
    var bub = Bubble('melody'); el.appendChild(bub.el);
    var body = h('div'); el.appendChild(body);
    function menu() {
      body.innerHTML = '';
      bub.say('I can hear you! Pick a game.');
      body.appendChild(h('div', { class: 'tiles' }, [
        tile('👂', 'What note is that?', 'Play any key', 'c3', function () { go('noteFinder'); }),
        tile('🎯', 'Play the note I ask', '8 notes', 'c1', function () { go('noteAsk'); }),
        tile('🎶', 'Play a song', 'Songs on your piano', 'c4', function () { go('songs', 'mic'); })]));
      body.appendChild(h('p', { class: 'small muted', text: 'Tip: put the phone or tablet on the music stand. Play one key at a time, nice and clearly, in a quiet room.' }));
    }
    if (micState === 'on') return menu();
    bub.say('Have a real piano or keyboard? I can listen and help you play it!');
    body.appendChild(h('div', { class: 'panel' }, [
      h('h2', { text: '🎤 Turn on listening' }),
      h('p', { text: 'For grown-ups: the Music Studio listens through the microphone only while a listening screen is open. Nothing is recorded, saved or sent anywhere. Single notes work best; chords come later.' }),
      h('div', { class: 'row' }, [h('button', { class: 'btn green', text: 'Turn on listening', onclick: function () {
        startMic(function () {}).then(function () { micState = 'on'; menu(); }, function (err) { micState = 'refused'; body.innerHTML = ''; body.appendChild(micErrorPanel(err, function () { go('pianoFree'); })); bub.say('I can\'t hear you yet. A grown-up can help, or play on the screen piano.'); });
      } }), h('button', { class: 'btn alt', text: 'Use the screen piano', onclick: function () { go('pianoFree'); } })])]));
  };
  function needMic(back) {
    return startMic(function () {}).then(function () { micState = 'on'; return true; }, function (err) {
      micState = 'refused'; var el = root.querySelector('.screen'); el.appendChild(micErrorPanel(err, function () { go('pianoFree'); })); return false; });
  }
  SCREENS.noteFinder = function (a, tok) {
    var el = screen('What note is that?', 'listenHub');
    var bub = Bubble('melody'); el.appendChild(bub.el);
    var big = h('div', { class: 'bignote', text: '?' }), meter = h('div', { class: 'meter', text: 'Listening…' });
    el.appendChild(big); el.appendChild(meter);
    var kb = Keyboard({ silent: true }); el.appendChild(h('div', { class: 'kbwrap' }, [kb.el]));
    bub.say('Play any key on your piano, and I\'ll show you its name.').then(function () {
      if (!alive(tok)) return;
      needMic().then(function (ok) {
        if (!ok || !alive(tok)) return;
        startMic(function (m) {
          var L = LN.SHARP[LN.pc(m)], white = !LN.isBlack(m);
          big.textContent = L; big.style.background = white ? LN.COLORS[L] : '#2b2350';
          big.classList.add('hit'); setTimeout(function () { big.classList.remove('hit'); }, 150);
          var k = kb.sameLetter(m); kb.light(k); meter.textContent = 'I heard ' + (white ? L : L.replace('#', ' sharp')) + '!';
        }, function (r, gated) { if (!gated && !r) meter.textContent = 'Listening…'; });
      });
    });
    onLeave(stopMic);
  };
  SCREENS.noteAsk = function (a, tok) {
    var el = screen('Play the note I ask', 'listenHub');
    var bub = Bubble('melody'); el.appendChild(bub.el);
    var dotsEl = h('div', { class: 'dots' }); el.appendChild(dotsEl);
    var big = h('div', { class: 'bignote', text: '?' }), meter = h('div', { class: 'meter' });
    el.appendChild(big); el.appendChild(meter);
    var kb = Keyboard({ silent: true }); el.appendChild(h('div', { class: 'kbwrap' }, [kb.el]));
    var pool = age() <= 5 ? ['C', 'D', 'E', 'F', 'G'] : LN.LETTERS, N = 8, i = 0, mistakes = 0, target, missed = 0, busy = false;
    for (var k = 0; k < N; k++) dotsEl.appendChild(h('i'));
    function dots() { [].forEach.call(dotsEl.children, function (d, k) { d.className = k < i ? 'on' : k === i ? 'cur' : ''; }); }
    function next() {
      if (!alive(tok)) return;
      if (i >= N) { stopMic(); var st = starsFor(mistakes, N), first = !state.stars.mic1; state.stars.mic1 = Math.max(state.stars.mic1 || 0, st); save();
        return reward({ stars: st, sticker: first ? giveSticker() : null, remember: 'Find the black key groups first. They show you where every note lives.', who: 'melody' }).then(function () { if (alive(tok)) go('listenHub', null, { noPush: true }); }); }
      dots(); var L = pick(pool.filter(function (x) { return x !== target; })); target = L; missed = 0;
      big.textContent = L; big.style.background = LN.COLORS[L]; kb.light([]);
      busy = true; bub.say('Play ' + L + ' on your piano.').then(function () { busy = false; meter.textContent = 'Listening…'; });
    }
    needMic().then(function (ok) {
      if (!ok || !alive(tok)) return;
      startMic(function (m) {
        if (busy) return;
        var heard = LN.SHARP[LN.pc(m)];
        if (heard === target) { busy = true; chime(); i++; bub.say(pick(PRAISE), 'buddy').then(next); return; }
        mistakes++; missed++; busy = true; addPractice({ t: 'note', L: target });
        var t = kb.sameLetter(LN.parseNote(target + '4')), p = kb.sameLetter(m) || m;
        if (missed >= 1) kb.light(t);
        meter.textContent = 'I heard ' + heard.replace('#', ' sharp');
        bub.say(LN.explainNote(t, p)).then(function () { busy = false; meter.textContent = 'Listening…'; });
      });
      next();
    });
    onLeave(stopMic);
  };

  // =============== Songs ===============
  SCREENS.songs = function (mode) {
    mode = mode === 'mic' ? 'mic' : 'screen';
    var el = screen('Songs', mode === 'mic' ? 'listenHub' : 'home', { music: true });
    var bub = Bubble('melody'); el.appendChild(bub.el);
    bub.set(mode === 'mic' ? 'Play these on your real piano. I\'ll listen and follow you.' : 'Pick a song. The notes fall down to the keys you need.');
    el.appendChild(h('div', { class: 'row center', style: 'margin-bottom:12px' }, [
      h('button', { class: 'btn small ' + (mode === 'screen' ? '' : 'alt'), text: '📱 On the screen', onclick: function () { go('songs', 'screen', { noPush: true }); } }),
      h('button', { class: 'btn small ' + (mode === 'mic' ? '' : 'alt'), text: '🎤 On my real piano', onclick: function () { go('songs', 'mic', { noPush: true }); } })]));
    var tiles = h('div', { class: 'tiles' });
    LN.SONGS.forEach(function (s, i) {
      tiles.appendChild(h('button', { class: 'tile c' + ((i % 6) + 1), onclick: function () { go('song', { id: s.id, mode: mode }); } }, [
        h('div', { class: 'em', text: s.emoji }), h('div', { class: 't', text: s.title }),
        h('div', { class: 's', text: ['', 'Easy', 'Medium', 'Tricky'][s.level] }), h('div', { class: 'stars', html: starsHtml(state.songs[s.id] || 0) })]));
    });
    el.appendChild(tiles);
  };
  SCREENS.song = function (arg, tok) {
    var song = LN.SONGS.filter(function (s) { return s.id === arg.id; })[0], mode = arg.mode;
    var el = screen(song.title, 'songs', { parentArg: mode });
    var bub = Bubble('melody'); el.appendChild(bub.el);
    var prog = h('div', { class: 'progress' }, [h('i')]); el.appendChild(prog);
    var btns = h('div', { class: 'row center', style: 'margin:8px 0' }); el.appendChild(btns);
    var lane = h('div', { class: 'lane' }, [h('div', { class: 'hit' })]); el.appendChild(lane);
    var lyric = h('div', { class: 'lyric' }); el.appendChild(lyric);
    var kb = Keyboard({ range: [60, 72] }); el.appendChild(h('div', { class: 'kbwrap', style: 'margin-top:4px' }, [kb.el]));
    var notes = [], beat = 0;
    song.notes.forEach(function (n) { notes.push({ m: n[0], b: beat, d: n[1], w: n[2] }); beat += n[1]; });
    var bpm = age() <= 5 ? 72 : song.level === 1 ? 84 : 92, ppb = 60, pos = -3, idx = 0, mistakes = 0, demo = false, running = false, raf = 0, last = 0, wrongOn = -1;
    var els = notes.map(function (n) {
      var L = LN.letterOf(n.m), e = h('div', { class: 'fnote', text: L, style: 'background:' + LN.COLORS[L] }); lane.appendChild(e); return e; });
    function layout() {
      var lh = lane.clientHeight; ppb = Math.max(44, Math.min(80, lh / 3.2));
      var lr = lane.getBoundingClientRect(), kr = kb.el.getBoundingClientRect();
      notes.forEach(function (n, i) { var r = kb.rect(n.m); if (!r) return; var e = els[i];
        e.style.left = (r.x + kr.left - lr.left + 4) + 'px'; e.style.width = Math.max(20, r.w - 8) + 'px'; e.style.height = Math.max(26, n.d * ppb - 6) + 'px'; });
      draw();
    }
    function draw() {
      var hitY = lane.clientHeight - 18;
      notes.forEach(function (n, i) {
        var e = els[i], bottom = hitY - (n.b - pos) * ppb, top = bottom - Math.max(26, n.d * ppb - 6);
        if (bottom < -10 || top > lane.clientHeight + 10) { e.style.display = 'none'; return; }
        e.style.display = ''; e.style.top = '0'; e.style.transform = 'translateY(' + top + 'px)';
        e.classList.toggle('done', i < idx); e.classList.toggle('next', i === idx && !demo);
      });
      prog.firstChild.style.width = (idx / notes.length * 100) + '%';
      var c = notes[Math.min(idx, notes.length - 1)];
      lyric.innerHTML = '';
      if (idx > 0) lyric.appendChild(h('span', { text: notes[idx - 1].w }));
      if (idx < notes.length) lyric.appendChild(h('b', { text: c.w }));
      if (idx + 1 < notes.length) lyric.appendChild(h('span', { text: notes[idx + 1].w }));
    }
    function loop(t) {
      if (!running || !alive(tok)) return;
      var dt = last ? Math.min(0.1, (t - last) / 1000) : 0; last = t;
      var bps = bpm / 60;
      if (demo) {
        var before = pos; pos += dt * bps;
        while (idx < notes.length && notes[idx].b <= pos) { if (notes[idx].b > before - 0.001) { piano(notes[idx].m, Math.max(0.5, notes[idx].d * 60 / bpm + 0.2)); kb.flash(notes[idx].m); } idx++; }
        if (idx >= notes.length && pos > beat + 1) { stopDemo(); return; }
      } else {
        var tgt = idx < notes.length ? notes[idx].b : beat + 2;
        pos = Math.min(pos + dt * bps, tgt);
        if (idx < notes.length && pos >= tgt - 0.01) kb.light(notes[idx].m); else kb.light([]);
      }
      draw(); raf = requestAnimationFrame(loop);
    }
    function startLoop() { running = true; last = 0; cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); }
    function handle(m, fromMic) {
      if (demo || !running || idx >= notes.length) return;
      var n = notes[idx], okNote = fromMic ? LN.pc(m) === LN.pc(n.m) : m === n.m;
      if (okNote) {
        pos = Math.max(pos, n.b); idx++; kb.light([]); kb.mark(n.m, 'good', 300);
        if (idx >= notes.length) return finish();
        return;
      }
      mistakes++; if (!fromMic) kb.mark(m, 'bad', 400); kb.light(n.m);
      if (wrongOn !== idx) { wrongOn = idx; addPractice({ t: 'note', L: LN.letterOf(n.m) });
        var p = fromMic ? (kb.sameLetter(m) || m) : m;
        bub.say(LN.isBlack(p) ? 'That was a black key. Look for the glowing ' + LN.letterOf(n.m) + '.' : 'That was ' + LN.letterOf(p) + '. This one is ' + LN.letterOf(n.m) + ', the ' + LN.COLOR_WORDS[LN.letterOf(n.m)] + ' key.'); }
    }
    kb.onPress = function (m) { handle(m, false); };
    function finish() {
      running = false; stopMic(); draw();
      var st = starsFor(mistakes, notes.length), first = !state.songs[song.id];
      state.songs[song.id] = Math.max(state.songs[song.id] || 0, st); save();
      reward({ stars: st, sticker: first ? giveSticker() : null, title: 'You played ' + song.title + '!', remember: 'Play it for someone at home today. Songs get easier every time you play them.', who: 'melody' })
        .then(function () { if (alive(tok)) go('songs', mode, { noPush: true }); });
    }
    var listenBtn = h('button', { class: 'btn small alt', text: '👂 Listen first', onclick: function () { demo ? stopDemo() : startDemo(); } });
    var playBtn = h('button', { class: 'btn small green', text: mode === 'mic' ? '🎤 Start on my piano' : '▶ Start', onclick: startPlay });
    btns.appendChild(listenBtn); btns.appendChild(playBtn);
    function reset() { pos = -3; idx = 0; mistakes = 0; wrongOn = -1; draw(); }
    function startDemo() { stopMic(); demo = true; reset(); listenBtn.textContent = '⏹ Stop'; playBtn.disabled = true; bub.say('Listen to how it goes.').then(function () { if (demo && alive(tok)) startLoop(); }); }
    function stopDemo() { demo = false; running = false; listenBtn.textContent = '👂 Listen first'; playBtn.disabled = false; reset(); }
    function startPlay() {
      demo = false; reset(); listenBtn.disabled = true; playBtn.disabled = true;
      if (mode === 'mic') {
        needMic().then(function (ok) { if (!ok || !alive(tok)) return;
          bub.say('Play each note when it reaches the line. I\'m listening!').then(function () { if (!alive(tok)) return;
            startMic(function (m) { handle(m, true); }); startLoop(); }); });
      } else bub.say('Play each note when it reaches the line. Take your time, the song waits for you.').then(function () { if (alive(tok)) startLoop(); });
    }
    requestAnimationFrame(layout);
    var onResize = function () { layout(); }; window.addEventListener('resize', onResize);
    onLeave(function () { running = false; cancelAnimationFrame(raf); stopMic(); window.removeEventListener('resize', onResize); });
    bub.say(mode === 'mic' ? 'Let\'s play ' + song.title + ' on your real piano!' : 'Let\'s play ' + song.title + '! Tap Listen first to hear it.');
  };

  // =============== Games ===============
  SCREENS.games = function () {
    var el = screen('Games', 'home', { music: true });
    var bub = Bubble('buddy'); el.appendChild(bub.el); bub.set('Which game shall we play?');
    el.appendChild(h('div', { class: 'tiles' }, [
      tile('🐦', 'Higher or lower?', 'Tweet or Rumble', 'c3', function () { go('gameHL'); }),
      tile('🧠', 'Copy my tune', 'Best: ' + (state.games.copyBest || 0) + ' notes', 'c1', function () { go('gameCopy'); }),
      tile('🥁', 'Clap the rhythm', 'With Bongo', 'c2', function () { go('gameRhythm'); }),
      tile('🔍', 'Note detective', 'Name the key', 'c5', function () { go('gameDetective'); })]));
  };
  function roundDots(el, n) { var d = h('div', { class: 'dots' }); for (var i = 0; i < n; i++) d.appendChild(h('i')); el.appendChild(d);
    return function (i) { [].forEach.call(d.children, function (x, k) { x.className = k < i ? 'on' : k === i ? 'cur' : ''; }); }; }

  SCREENS.gameHL = function (a, tok) {
    var el = screen('Higher or lower?', 'games');
    var bub = Bubble('tweet'); el.appendChild(bub.el);
    var N = 10, i = 0, mistakes = 0, streak = 0, r = null, locked = true;
    var dots = roundDots(el, N);
    var again = h('button', { class: 'btn small alt', text: '🔁 Hear it again', onclick: function () { playPair(); } });
    var hiB = h('button', { class: 'choice', onclick: function () { answer(true); } }, [h('div', { class: 'em', text: '🐦' }), 'Higher']);
    var loB = h('button', { class: 'choice', onclick: function () { answer(false); } }, [h('div', { class: 'em', text: '🐋' }), 'Lower']);
    el.appendChild(h('p', { class: 'center muted', style: 'font-weight:800', text: 'Is the second note higher or lower?' }));
    el.appendChild(h('div', { class: 'choices' }, [hiB, loB])); el.appendChild(h('div', { class: 'center' }, [again]));
    var kb = Keyboard({ silent: true, range: [55, 79] }); el.appendChild(h('div', { class: 'kbwrap' }, [kb.el]));
    function playPair() { var c = audio(); if (!c || !r) return; piano(r.a, 0.9, c.currentTime + 0.1); piano(r.b, 0.9, c.currentTime + 1.0);
      setTimeout(function () { kb.flash(r.a); }, 100); setTimeout(function () { kb.flash(r.b); }, 1000); }
    function next() {
      if (!alive(tok)) return;
      if (i >= N) { var st = starsFor(mistakes, N), first = !state.stars.hl; state.stars.hl = Math.max(state.stars.hl || 0, st); save();
        return reward({ stars: st, sticker: first ? giveSticker() : null, remember: 'High notes sound small, like Tweet. Low notes sound big, like Rumble.', who: 'tweet' }).then(function () { if (alive(tok)) go('games', null, { noPush: true }); }); }
      dots(i); r = LN.higherLowerRound(state.games.hl); kb.light([]);
      [hiB, loB].forEach(function (b) { b.classList.remove('right', 'wrong'); });
      locked = true; bub.say(i === 0 ? 'Listen to two notes. Was the second one higher, like me, or lower, like Rumble?' : pick(['Listen!', 'Here come two notes.', 'Ears ready?'])).then(function () { if (!alive(tok)) return; playPair(); setTimeout(function () { locked = false; }, 1500); });
    }
    function answer(saidHigher) {
      if (locked) return; locked = true;
      var right = (r.b > r.a) === saidHigher, btn = saidHigher ? hiB : loB;
      if (right) { btn.classList.add('right'); chime(); streak++; if (streak >= 3) { state.games.hl = Math.min(4, state.games.hl + 1); streak = 0; save(); }
        i++; bub.say(pick(PRAISE), 'buddy').then(next); return; }
      btn.classList.add('wrong'); boop(); mistakes++; streak = 0; state.games.hl = Math.max(0, state.games.hl - 1); save(); addPractice({ t: 'hl', a: r.a, b: r.b });
      kb.light([r.a, r.b]);
      bub.say(LN.explainHigherLower(r.a, r.b).replace('The first note', 'The first note'), 'melody').then(function () { if (!alive(tok)) return; playPair(); i++; setTimeout(next, 2200); });
    }
    next();
  };

  SCREENS.gameCopy = function (a, tok) {
    var el = screen('Copy my tune', 'games');
    var bub = Bubble('melody'); el.appendChild(bub.el);
    var info = h('div', { class: 'meter', style: 'font-size:18px' }); el.appendChild(info);
    var kb = Keyboard({ range: [60, 72] }); el.appendChild(h('div', { class: 'kbwrap' }, [kb.el]));
    var len = age() <= 5 ? 2 : 3, lives = 3, tune = [], step = 0, listening = false, best = 0, rounds = 0;
    function hearts() { info.textContent = '❤️'.repeat(lives) + '🤍'.repeat(3 - lives) + '   Tune length: ' + len; }
    function playTune() {
      listening = false; var c = audio(); if (!c) return Promise.resolve();
      var gap = age() <= 5 ? 0.75 : 0.6;
      tune.forEach(function (m, k) { piano(m, 0.8, c.currentTime + 0.2 + k * gap); setTimeout(function () { kb.light(m); }, 200 + k * gap * 1000); });
      return wait(200 + tune.length * gap * 1000 + 200).then(function () { kb.light([]); });
    }
    function round(newTune) {
      if (!alive(tok)) return; hearts();
      if (newTune) tune = LN.copyTuneRound(len);
      step = 0;
      bub.say(rounds === 0 ? 'Watch and listen to my tune. Then play it back!' : 'Here it comes!').then(playTune).then(function () {
        if (!alive(tok)) return; bub.say('Your turn!'); listening = true; });
    }
    kb.onPress = function (m) {
      if (!listening) return;
      if (m === tune[step]) { step++; if (step >= tune.length) { listening = false; chime(); best = Math.max(best, len); rounds++;
          state.games.copyBest = Math.max(state.games.copyBest || 0, len); save();
          if (rounds >= 6 || len >= 8) return done(); len++; bub.say(pick(PRAISE) + ' The tune gets longer!', 'buddy').then(function () { round(true); }); } return; }
      listening = false; boop(); lives--; kb.mark(m, 'bad', 500); addPractice({ t: 'note', L: LN.letterOf(tune[step]) || 'C' });
      var names = tune.map(function (x) { return LN.letterOf(x); }).join(', ');
      var say = 'The tune went ' + names + '. Note ' + (step + 1) + ' was ' + LN.letterOf(tune[step]) + ', and you played ' + (LN.letterOf(m) || 'a black key') + '.';
      if (lives <= 0) { rounds++; return bub.say(say).then(done); }
      bub.say(say + ' Let\'s try that one again.').then(function () { round(false); });
    };
    function done() {
      if (!alive(tok)) return; var st = best >= 5 ? 3 : best >= 3 ? 2 : 1, first = !state.stars.copy; state.stars.copy = Math.max(state.stars.copy || 0, st); save();
      reward({ stars: st, sticker: first ? giveSticker() : null, title: best ? 'You copied ' + best + ' notes!' : 'Good listening!', remember: 'Say the note names in your head while you listen. It helps you remember the tune.', who: 'melody' })
        .then(function () { if (alive(tok)) go('games', null, { noPush: true }); });
    }
    round(true);
  };

  SCREENS.gameRhythm = function (a, tok) {
    var el = screen('Clap the rhythm', 'games');
    var bub = Bubble('bongo'); el.appendChild(bub.el);
    var dots = roundDots(el, 6);
    var cards = h('div', { class: 'rcards' }); el.appendChild(cards);
    var drumEl = h('button', { class: 'drum', 'aria-label': 'Drum', text: '🥁' }); el.appendChild(drumEl);
    var row = h('div', { class: 'row center' }); el.appendChild(row);
    var listenB = h('button', { class: 'btn small alt', text: '👂 Listen', onclick: function () { if (!busy) demo(); } });
    var goB = h('button', { class: 'btn small green', text: '👏 My turn', onclick: function () { if (!busy) myTurn(); } });
    row.appendChild(listenB); row.appendChild(goB);
    var lvl = state.games.rhythm || 0, pool = LN.RHYTHMS.slice(0, [2, 4, 8][Math.min(lvl, 2)]), i = 0, N = 6, mistakes = 0, pat = null, busy = false, taps = null, bpm = age() <= 5 ? 72 : 84;
    var ICON = { ta: ['🥁', 'ta'], titi: ['👣', 'ti-ti'], sh: ['🤫', 'sh'] };
    function showCards() { cards.innerHTML = ''; pat.forEach(function (k) { cards.appendChild(h('div', { class: 'rcard' }, [h('div', { class: 'ic', text: ICON[k][0] }), ICON[k][1]])); }); }
    function hl(k) { [].forEach.call(cards.children, function (c, j) { c.classList.toggle('on', j === k); }); }
    function schedule(withDrum) {
      var c = audio(); if (!c) return Promise.resolve(0); var spb = 60 / bpm, t0 = c.currentTime + 0.2;
      for (var k = 0; k < 4; k++) tick(t0 + k * spb, k === 0);
      var start = t0 + 4 * spb;
      if (withDrum) LN.rhythmOnsets(pat).forEach(function (b) { drum(start + b * spb); });
      pat.forEach(function (x, k) { setTimeout(function () { if (alive(tok)) hl(k); }, (start - c.currentTime + k * spb) * 1000); });
      setTimeout(function () { if (alive(tok)) hl(-1); }, (start - c.currentTime + pat.length * spb) * 1000);
      return Promise.resolve(start);
    }
    function demo() { busy = true; schedule(true).then(function (start) { var c = audio(); setTimeout(function () { busy = false; }, (start - c.currentTime + pat.length * 60 / bpm) * 1000 + 300); }); }
    function myTurn() {
      busy = true; bub.set('Wait for four clicks, then tap the drum!');
      schedule(false).then(function (start) {
        var c = audio(); taps = []; var startPerf = performance.now() + (start - c.currentTime) * 1000;
        taps.startPerf = startPerf;
        setTimeout(function () {
          var got = taps.filter(function (t) { return t > startPerf - 250; }).map(function (t) { return t / 1000; }); taps = null;
          var j = LN.judgeRhythm(pat, got);
          if (j.ok) { chime(); i++; bub.say(j.say, 'bongo').then(function () { busy = false; next(); }); }
          else { boop(); mistakes++; addPractice({ t: 'rhythm', p: pat }); bub.say(j.say + ' Listen again.', 'bongo').then(function () { if (!alive(tok)) return; demo(); setTimeout(function () { busy = false; }, 200); }); }
        }, (start - c.currentTime + (pat.length + 1.2) * 60 / bpm) * 1000);
      });
    }
    drumEl.addEventListener('pointerdown', function (e) { e.preventDefault(); drum(); drumEl.classList.add('hit'); setTimeout(function () { drumEl.classList.remove('hit'); }, 90); if (taps) taps.push(performance.now()); });
    function next() {
      if (!alive(tok)) return;
      if (i >= N) { var st = starsFor(mistakes, N), first = !state.stars.rhythm; state.stars.rhythm = Math.max(state.stars.rhythm || 0, st);
        if (mistakes <= 1) state.games.rhythm = Math.min(2, lvl + 1); save();
        return reward({ stars: st, sticker: first ? giveSticker() : null, remember: 'Ta is one slow clap. Ti-ti is two quick claps. Sh means stay quiet for a beat.', who: 'bongo' }).then(function () { if (alive(tok)) go('games', null, { noPush: true }); }); }
      dots(i); pat = pick(pool.filter(function (p) { return p !== pat; })); showCards();
      busy = true;
      bub.say(i === 0 ? 'I\'m Bongo! Ta is one clap, ti-ti is two quick claps, and sh means quiet. Listen to my drum first.' : 'New rhythm! Listen.').then(function () { if (alive(tok)) demo(); });
    }
    next();
  };

  SCREENS.gameDetective = function (a, tok) {
    var el = screen('Note detective', 'games');
    var bub = Bubble('melody'); el.appendChild(bub.el);
    var N = 8, i = 0, mistakes = 0, target = null, locked = true;
    var dots = roundDots(el, N);
    var ch = h('div', { class: 'choices' }); el.appendChild(ch);
    var kb = Keyboard({ labels: false, range: [60, 72] }); el.appendChild(h('div', { class: 'kbwrap' }, [kb.el]));
    kb.el.querySelectorAll('.band').forEach(function (b) { b.style.display = 'none'; });
    var pool = age() <= 5 ? [60, 62, 64, 65, 67] : [60, 62, 64, 65, 67, 69, 71];
    function next() {
      if (!alive(tok)) return;
      if (i >= N) { var st = starsFor(mistakes, N), first = !state.stars.det; state.stars.det = Math.max(state.stars.det || 0, st); save();
        return reward({ stars: st, sticker: first ? giveSticker() : null, remember: 'Find the black keys first. They are like signposts for every white key.', who: 'melody' }).then(function () { if (alive(tok)) go('games', null, { noPush: true }); }); }
      dots(i); target = pick(pool.filter(function (m) { return m !== target; })); kb.light(target); piano(target);
      var L = LN.letterOf(target), opts = shuffle([L].concat(shuffle(LN.LETTERS.filter(function (x) { return x !== L; })).slice(0, 2)));
      ch.innerHTML = '';
      opts.forEach(function (o) { ch.appendChild(h('button', { class: 'choice letter', text: o, style: 'background:' + LN.COLORS[o], onclick: function () { answer(o, this); } })); });
      locked = false; bub.say(i === 0 ? 'Look at the glowing key. What is its name?' : pick(['What\'s this one?', 'Which note is glowing?', 'Name this key!']));
    }
    function answer(o, btn) {
      if (locked) return; locked = true; var L = LN.letterOf(target);
      if (o === L) { btn.classList.add('right'); chime(); i++; bub.say(pick(PRAISE), 'buddy').then(next); return; }
      btn.classList.add('wrong'); boop(); mistakes++; addPractice({ t: 'note', L: L });
      bub.say('You picked ' + o + '. This key is ' + L + '. ' + LN.WHERE[L]).then(function () { i++; next(); });
    }
    next();
  };

  // =============== Stories ===============
  var STORIES = [
    { id: 's1', em: '🐦', title: 'Tweet and Rumble', cast: ['tweet', 'rumble', 'melody'], lines: [
      ['tweet', 'Rumble! Rumble! Why is your voice so big and low?', [84]],
      ['rumble', 'Hello, little Tweet. I\'m a whale. Big things make low sounds. Listen.', [36, 31]],
      ['tweet', 'Wow, that made my feathers wobble! And I\'m tiny, so I sing high.', [88, 91]],
      ['melody', 'You\'re both right! On my piano, the left side sounds like Rumble.', [43, 40]],
      ['melody', 'And the right side sounds like Tweet.', [86, 89]],
      ['rumble', 'So low is left, and high is right. I\'ll remember that.'],
      ['tweet', 'Me too! Let\'s sing together!', [36, 84, 43, 91]]] },
    { id: 's2', em: '⬛', title: 'Why are some keys black?', cast: ['buddy', 'melody'], lines: [
      ['buddy', 'Melody, why does the piano have black keys? Are they broken?'],
      ['melody', 'Not broken at all! The black keys are little signposts.'],
      ['melody', 'They sit in groups of two and three. Two are like bunny ears.', [61, 63]],
      ['melody', 'Three are like a crown.', [66, 68, 70]],
      ['buddy', 'Signposts for what?'],
      ['melody', 'For finding notes! C always lives just left of the bunny ears.', [60]],
      ['buddy', 'So if I find the bunny ears, I can always find C. That\'s clever!']] },
    { id: 's3', em: '🌈', title: 'The rainbow of notes', cast: ['melody', 'buddy'], lines: [
      ['melody', 'Did you know music has its own alphabet? It only has seven letters.'],
      ['buddy', 'Only seven? Our alphabet has twenty six!'],
      ['melody', 'Here they are: C, D, E, F, G, A, B.', [60, 62, 64, 65, 67, 69, 71]],
      ['buddy', 'What comes after B?'],
      ['melody', 'We start again at C, just a bit higher. Like a rainbow that goes round and round.', [72]],
      ['buddy', 'And each note has its own colour in this app. C is red like a strawberry!']] },
    { id: 's4', em: '🎸', title: 'Strummy\'s six strings', cast: ['strummy', 'bongo'], lines: [
      ['bongo', 'Strummy, how do you remember all six string names?'],
      ['strummy', 'I use a silly sentence: Eddie Ate Dynamite, Good Bye Eddie!', 'chordE'],
      ['bongo', 'Ha ha! Poor Eddie.'],
      ['strummy', 'The first letters are E, A, D, G, B, E. That\'s every string, from thick to thin.'],
      ['bongo', 'Why are some strings thick?'],
      ['strummy', 'Thick strings wiggle slowly, so they sound low. Thin strings wiggle fast, so they sound high.']] },
    { id: 's5', em: '🥁', title: 'Bongo\'s heartbeat', cast: ['bongo', 'tweet'], lines: [
      ['tweet', 'Bongo, what\'s that steady boom boom sound?', 'beat'],
      ['bongo', 'That\'s the beat! Every song has one, like a heartbeat.'],
      ['bongo', 'A ta is one slow clap. Ta, ta, ta, ta.', 'ta'],
      ['tweet', 'And what if I want to go fast?'],
      ['bongo', 'Then use ti-ti. Two quick claps in one beat, like run-ning.', 'titi'],
      ['tweet', 'And when we\'re quiet?'],
      ['bongo', 'That\'s sh, a rest. Even quiet is part of music!']] },
    { id: 's6', em: '🔊', title: 'Where does sound come from?', cast: ['strummy', 'melody'], lines: [
      ['strummy', 'Melody, where does sound come from?'],
      ['melody', 'Sound is a wiggle! When something wiggles, it pushes the air, and the air wiggles into your ears.'],
      ['strummy', 'So when I pluck a string, it wiggles?', 'pluck'],
      ['melody', 'Yes! It wiggles so fast you can\'t even see it.'],
      ['strummy', 'But your piano doesn\'t have strings to pluck.'],
      ['melody', 'It does, inside! When I press a key, a little hammer taps a string.', [60, 64, 67]],
      ['strummy', 'Pianos are secret guitars! I love it.']] }
  ];
  SCREENS.stories = function () {
    var el = screen('Stories', 'home', { music: true });
    var bub = Bubble('buddy'); el.appendChild(bub.el); bub.set('Pick a story to watch.');
    var tiles = h('div', { class: 'tiles' });
    STORIES.forEach(function (s, i) { tiles.appendChild(h('button', { class: 'tile c' + ((i % 6) + 1) + (state.stars['st_' + s.id] ? ' done' : ''), onclick: function () { go('story', s.id); } }, [
      h('div', { class: 'em', text: s.em }), h('div', { class: 't', text: s.title })])); });
    el.appendChild(tiles);
  };
  SCREENS.story = function (id, tok) {
    var s = STORIES.filter(function (x) { return x.id === id; })[0];
    var el = screen(s.title, 'stories', { noStars: true });
    var stage = h('div', { class: 'stage' }), actors = {};
    s.cast.forEach(function (k) { var w = who(k), a = h('div', { class: 'actor' }, [h('div', { class: 'avatar', text: w.em, style: 'background:' + w.color }), w.name]); actors[k] = a; stage.appendChild(a); });
    el.appendChild(stage);
    var box = h('div', { class: 'storyline' }, [h('div', { class: 'who' }), h('div', { class: 'txt' })]); el.appendChild(box);
    var i = 0, paused = false;
    var pauseB = h('button', { class: 'btn small alt', text: '⏸ Pause', onclick: function () { paused = !paused; pauseB.textContent = paused ? '▶ Play' : '⏸ Pause'; if (paused) stopSpeech(); else show(); } });
    el.appendChild(h('div', { class: 'row center' }, [
      h('button', { class: 'btn small alt', text: '⏮ Again', onclick: function () { i = 0; paused = false; pauseB.textContent = '⏸ Pause'; show(); } }), pauseB,
      h('button', { class: 'btn small alt', text: '⏭ Next', onclick: function () { i++; show(); } })]));
    function sfxFor(x) {
      var c = audio(); if (!c || !x) return;
      if (Array.isArray(x)) x.forEach(function (m, k) { piano(m, 1.2, c.currentTime + k * 0.32); });
      else if (x === 'chordE') { [40, 45, 50, 55, 59, 64].forEach(function (m, k) { pluck(m, c.currentTime + k * 0.18); }); }
      else if (x === 'pluck') { pluck(52); }
      else if (x === 'beat' || x === 'ta') { for (var k = 0; k < 4; k++) drum(c.currentTime + k * 0.6); }
      else if (x === 'titi') { for (var k2 = 0; k2 < 8; k2++) drum(c.currentTime + k2 * 0.3); }
    }
    var showTok = 0;
    function show() {
      var my = ++showTok;
      if (!alive(tok)) return;
      if (i >= s.lines.length) { state.stars['st_' + s.id] = 1; save(); box.firstChild.textContent = ''; box.lastChild.textContent = 'The end! ⭐'; Object.keys(actors).forEach(function (k) { actors[k].classList.add('on'); }); chime(); return; }
      var ln = s.lines[i], w = who(ln[0]);
      Object.keys(actors).forEach(function (k) { actors[k].classList.toggle('on', k === ln[0]); actors[k].querySelector('.avatar').classList.toggle('talk', k === ln[0]); });
      box.firstChild.textContent = w.name; box.firstChild.style.color = w.label; box.lastChild.textContent = fill(ln[1]);
      speak(fill(ln[1]), ln[0]).then(function () {
        if (my !== showTok || !alive(tok) || paused) return;
        sfxFor(ln[2]);
        setTimeout(function () { if (my === showTok && !paused && alive(tok)) { i++; show(); } }, ln[2] ? 1900 : 500);
      });
    }
    show();
  };

  // =============== Practice corner ===============
  SCREENS.practice = function (a, tok) {
    var el = screen('Practice corner', 'home');
    var bub = Bubble('buddy'); el.appendChild(bub.el);
    var items = state.practice.filter(function (p) { return p.item.t !== 'rhythm' && (p.item.t !== 'string' || true); }).slice(-8);
    var rhythmNote = state.practice.some(function (p) { return p.item.t === 'rhythm'; });
    if (!items.length) {
      bub.say(rhythmNote ? 'Your clapping needs a little practice. Try Clap the rhythm in Games!' : 'Nothing to practise right now. Everything you missed is fixed. Amazing!');
      el.appendChild(h('div', { class: 'center' }, [h('button', { class: 'btn green', text: rhythmNote ? '🥁 Clap the rhythm' : '🏠 Home', onclick: function () { if (rhythmNote) { state.practice = state.practice.filter(function (p) { return p.item.t !== 'rhythm'; }); save(); go('gameRhythm'); } else go('home'); } })]));
      return;
    }
    items = shuffle(items);
    var area = h('div', { class: 'grow', style: 'display:flex;flex-direction:column' }); el.appendChild(area);
    var i = 0;
    function next() {
      if (!alive(tok)) return;
      area.innerHTML = '';
      if (i >= items.length) { return reward({ title: 'Practice done!', remember: 'Things we practise become easy. You fixed ' + items.length + ' tricky ones today!', who: 'buddy' }).then(function () { if (alive(tok)) go('home', null, { noPush: true }); }); }
      var p = items[i], it = p.item;
      function right() { chime(); practiceDone(p.key); i++; bub.say(pick(PRAISE), 'buddy').then(next); }
      if (it.t === 'note' || it.t === 'staff') {
        var L = it.t === 'note' ? it.L : LN.letterOf(it.m);
        if (it.t === 'staff') area.appendChild(Staff(it.m));
        var kb = Keyboard({ octaves: true }); area.appendChild(h('div', { class: 'kbwrap' }, [kb.el]));
        var tgt = kb.sameLetter(LN.parseNote(L + '4'));
        bub.say(it.t === 'staff' ? 'Which key is this note?' : 'Let\'s practise ' + L + '. Can you find it?');
        kb.onPress = function (m) { if (LN.letterOf(m) === L) { kb.onPress = null; right(); } else { boop(); kb.light(tgt); bub.say(LN.explainNote(tgt, m)); } };
      } else if (it.t === 'hl') {
        var hiB = h('button', { class: 'choice' }, [h('div', { class: 'em', text: '🐦' }), 'Higher']), loB = h('button', { class: 'choice' }, [h('div', { class: 'em', text: '🐋' }), 'Lower']);
        function play() { var c = audio(); piano(it.a, 0.9, c.currentTime + 0.1); piano(it.b, 0.9, c.currentTime + 1); }
        area.appendChild(h('div', { class: 'choices' }, [hiB, loB])); area.appendChild(h('div', { class: 'center' }, [h('button', { class: 'btn small alt', text: '🔁 Hear it again', onclick: play })]));
        function ans(up) { if ((it.b > it.a) === up) right(); else { boop(); bub.say(LN.explainHigherLower(it.a, it.b)).then(play); } }
        hiB.onclick = function () { ans(true); }; loB.onclick = function () { ans(false); };
        bub.say('Is the second note higher or lower?').then(play);
      } else if (it.t === 'string') {
        var gt = Guitar({ mode: 'note' }); area.appendChild(gt.el);
        bub.say('Tap the ' + LN.stringLabel(it.s) + ' string.', 'strummy');
        gt.onNote = function (s) { if (s === it.s) { gt.onNote = null; right(); } else { boop(); gt.lightString(it.s); bub.say(LN.explainString(it.s, s), 'strummy'); } };
      } else { practiceDone(p.key); i++; next(); }
    }
    bub.say('Welcome to the Practice corner! These are the ones that were tricky before.').then(next);
  };

  SCREENS.stickers = function () {
    var el = screen('Sticker book', 'home', { music: true });
    var bub = Bubble('buddy'); el.appendChild(bub.el);
    bub.set(state.stickers.length ? 'Look at all your stickers, {name}!' : 'Finish a lesson, song or game to win your first sticker!');
    var p = h('div', { class: 'panel' }, [h('h2', { text: '⭐ ' + totalStars() + ' stars' }), h('div', { class: 'stickers', text: state.stickers.join(' ') || '…' })]);
    el.appendChild(p);
  };

  // =============== Settings (grown-ups) ===============
  function backupCode() { return LN.encodeBackup({ profile: state.profile, stars: state.stars, songs: state.songs, games: state.games, stickers: state.stickers, practice: state.practice, settings: state.settings }); }
  function restoreBox() {
    var ta = h('textarea', { class: 'field', style: 'min-height:90px;font-size:14px', placeholder: 'Paste the backup code here (it starts with LN1-)' });
    var msg = h('p', { class: 'small', style: 'color:#c0392b' });
    modal([h('h2', { text: 'Use a backup code' }), h('p', { class: 'small muted', text: 'This replaces the progress on this device with the progress in the code.' }), ta, msg,
      h('div', { class: 'row center', style: 'margin-top:10px' }, [
        h('button', { class: 'btn alt', text: 'Cancel', onclick: closeOverlay }),
        h('button', { class: 'btn green', text: 'Restore', onclick: function () {
          var r = LN.decodeBackup(ta.value), d = r.ok ? r.state : null;
          if (!d) { msg.textContent = 'That code doesn\'t look right. Copy the whole code and try again.'; return; }
          var f = freshState(); Object.keys(d).forEach(function (k) { if (k in f) f[k] = d[k]; });
          var fs = freshState(); ['settings', 'games'].forEach(function (k) { f[k] = Object.assign(fs[k], f[k] || {}); }); state = f; save(); closeOverlay(); toast('Welcome back, ' + childName() + '!'); go('home', null, { noPush: true }); } })])]);
  }
  SCREENS.settings = function () {
    var el = screen('Grown-ups', 'home', { noStars: true });
    var set = h('div', { class: 'set' }); el.appendChild(set);
    function panel(title, kids) { set.appendChild(h('div', { class: 'panel' }, [h('h2', { text: title })].concat(kids))); }
    function sw(label, val, onChange) { var i = h('input', { type: 'checkbox' }); i.checked = !!val; i.addEventListener('change', function () { onChange(i.checked); });
      return h('label', { class: 'switch' }, [h('span', { text: label }), i]); }

    // Child, backup and app install live in the main Curious Minds grown-ups area
    panel('👧 Child', [h('p', { class: 'small muted', text: 'Name, age, buddy and voice are set in Curious Minds → Grown-ups → Settings, and shared by every module.' })]);

    // Sound
    var vol = h('input', { type: 'range', min: '0.2', max: '1', step: '0.1', value: String(state.settings.sound), style: 'width:100%' });
    vol.addEventListener('change', function () { state.settings.sound = +vol.value; save(); if (master) master.gain.value = state.settings.sound; piano(67, 0.5); });
    panel('🔊 Sound', [sw('Background music on menus', state.settings.music, function (v) { state.settings.music = v; save(); if (!v) stopMusic(); }),
      h('label', { text: 'Volume' }), vol]);

    // Voice
    var vSel = h('select'), list = bestVoices();
    vSel.appendChild(h('option', { value: '', text: 'Best voice (automatic)' + (list[0] ? ': ' + list[0].name : '') }));
    list.forEach(function (v) { var o = h('option', { value: v.name, text: v.name + ' (' + v.lang + ')' }); if (v.name === state.settings.voice) o.selected = true; vSel.appendChild(o); });
    vSel.addEventListener('change', function () { state.settings.voice = vSel.value; save(); speak('Hi ' + childName() + '! This is how I sound.', 'buddy'); });
    var tip = isIOS ? 'iPhone or iPad: Settings → Accessibility → Spoken Content → Voices → English. Download an "Enhanced" or "Premium" voice (for example Ava or Serena), then pick it here.'
      : /Android/i.test(ua) ? 'Android: Settings → search "Text-to-speech" → Preferred engine "Speech Services by Google" → Install voice data → English. Then reopen Curious Minds.'
      : /Edg\//.test(ua) ? 'Microsoft Edge already has natural voices: pick one with "Natural" or "Online" in its name.'
      : 'For the most natural voice, open Curious Minds in Microsoft Edge or Chrome, or install a better voice in your computer\'s speech settings.';
    panel('🗣️ Voice', [!synth ? h('p', { class: 'muted', text: 'This browser can\'t read aloud. Text still shows in the bubbles.' }) : h('label', { text: 'Reading voice' }), synth ? vSel : null,
      synth ? h('div', { style: 'margin-top:10px' }, [h('button', { class: 'btn small alt', text: '▶ Test voice', onclick: function () { speak('Hello {name}! I\'m {buddy}. Let\'s make music!', 'buddy'); } })]) : null,
      h('p', { class: 'small muted', style: 'margin-top:10px', text: '💡 Better voice: ' + tip })]);

    // Learning
    var stSel = h('select');
    [['auto', 'Automatic: from age 7'], ['on', 'Always show the music staff'], ['off', 'Colours and letters only']].forEach(function (x) { var o = h('option', { value: x[0], text: x[1] }); if (x[0] === state.settings.staff) o.selected = true; stSel.appendChild(o); });
    stSel.addEventListener('change', function () { state.settings.staff = stSel.value; save(); toast('Saved'); });
    var micOut = h('p', { class: 'small muted' });
    panel('📚 Learning', [h('label', { text: 'Reading real music notes' }), stSel,
      h('label', { text: 'Real piano microphone' }),
      h('p', { class: 'small muted', text: 'The Music Studio listens only while a "My real piano" screen is open. Nothing is recorded, saved or sent anywhere.' }),
      h('button', { class: 'btn small alt', text: '🎤 Test microphone', onclick: function () {
        if (!micSupported()) { micOut.textContent = 'This browser can\'t use the microphone.'; return; }
        micOut.textContent = 'Play one note on your piano…';
        startMic(function (m) { micOut.textContent = 'Heard ' + LN.nameOf(m) + ' ✅'; micState = 'on'; setTimeout(stopMic, 300); }).then(function () { setTimeout(function () { if (mic.on) { stopMic(); if (/…$/.test(micOut.textContent)) micOut.textContent = 'Heard nothing yet. Move closer to the piano and try again.'; } }, 8000); },
          function () { micState = 'refused'; micOut.textContent = 'Microphone is blocked. Allow it in the browser\'s site settings (the 🔒 next to the address), then try again.'; });
      } }), micOut,
      h('div', { style: 'margin-top:10px' }, [h('button', { class: 'btn small alt', text: '🧩 Clear Practice corner', onclick: function () { state.practice = []; save(); toast('Cleared'); } })])]);
    onLeave(function () { if (mic.on) stopMic(); });

    // Backup and reset
    panel('💾 Backup', [h('p', { class: 'small muted', text: 'Music progress is included in the Curious Minds backup code (Grown-ups → Settings).' })]);
    panel('🎵 Music Studio', [h('p', { class: 'small muted', style: 'margin-top:4px', text: 'Music Studio ' + VERSION + ' (formerly Little Notes). Songs are traditional public-domain tunes. All sounds are made by the app. No data leaves this device.' }),
      h('div', { style: 'margin-top:10px' }, [h('button', { class: 'btn small pink', text: '🗑️ Reset music progress', onclick: function () {
        confirmBox('This deletes ' + childName() + '\'s music stars, songs and music stickers on this device. Lessons in the other modules are kept.', 'Reset music').then(function (ok) {
          if (!ok) return; var p = state.profile; state = freshState(); state.profile = p; save(); go('home', null, { noPush: true }); });
      } })])]);
  };

  // =============== Boot ===============
  document.addEventListener('visibilitychange', function () { if (document.hidden) { stopSpeech(); stopMusic(); if (mic.on) stopMic(); } });
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('../sw.js', { scope: '../' }).catch(function () {});
    var reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (reloaded) return; reloaded = true;
      if (cur.name === 'home' || cur.name === 'welcome') location.reload(); else toast('A new version is ready. It will load next time.');
    });
  }
  state.lessonTotal = LESSONS.length; save(); // Curious Minds shows music progress out of this
  try { history.replaceState({ s: 'root' }, ''); } catch (e) {}
  go(state.profile ? 'home' : 'welcome', null, { noPush: true });
  // Curious Minds' "Music time" card opens music/#next: go straight to the next lesson
  if (state.profile && location.hash === '#next') {
    try { history.replaceState({ s: 'root' }, '', location.pathname); } catch (e) {}
    var nx = nextLesson(); if (nx) go('lesson', nx.id);
  }
})();
