/* Curious Minds – Music Studio core (formerly Little Notes): music facts, pitch detection, rhythm judging, backup codes, songs.
   No DOM here, so the same file runs in the browser (window.LN) and in Node tests. */
(function (root) {
  'use strict';

  // ---------- Notes ----------
  var SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  var LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  var WHITE_PC = [0, 2, 4, 5, 7, 9, 11];
  var COLORS = { C: '#ff5a5f', D: '#ff9f1c', E: '#ffd23f', F: '#3ddc84', G: '#29c5f6', A: '#5b6cff', B: '#b45bff' };
  var COLOR_WORDS = { C: 'red', D: 'orange', E: 'yellow', F: 'green', G: 'sky blue', A: 'blue', B: 'purple' };
  var WHERE = {
    C: 'C sits just to the left of the two black keys.',
    D: 'D sits in the middle of the two black keys.',
    E: 'E sits just to the right of the two black keys.',
    F: 'F sits just to the left of the three black keys.',
    G: 'G is the first white key inside the three black keys.',
    A: 'A is the second white key inside the three black keys.',
    B: 'B sits just to the right of the three black keys.'
  };

  function pc(m) { return ((m % 12) + 12) % 12; }
  function isBlack(m) { return WHITE_PC.indexOf(pc(m)) < 0; }
  function letterOf(m) { return isBlack(m) ? null : SHARP[pc(m)]; }
  function octaveOf(m) { return Math.floor(m / 12) - 1; }
  function nameOf(m) { return SHARP[pc(m)] + octaveOf(m); }
  function midiToFreq(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function freqToMidiFloat(f) { return 69 + 12 * Math.log(f / 440) / Math.LN2; }
  function parseNote(s) { // "C4", "F#3"
    var mm = /^([A-G])(#?)(-?\d)$/.exec(s);
    if (!mm) throw new Error('bad note ' + s);
    return (parseInt(mm[3], 10) + 1) * 12 + SHARP.indexOf(mm[1] + mm[2]);
  }
  function whiteIndex(m) { // white key count from C0, for distances
    var o = Math.floor(m / 12), p = pc(m);
    var idx = WHITE_PC.indexOf(p);
    if (idx < 0) idx = WHITE_PC.indexOf(p - 1) + 0.5;
    return o * 7 + idx;
  }
  function blackGroupOf(m) { // 2 or 3 for black keys
    var p = pc(m);
    if (p === 1 || p === 3) return 2;
    if (p === 6 || p === 8 || p === 10) return 3;
    return 0;
  }
  function numWord(n) { return ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'][n] || String(n); }

  // Explain a wrong key so the child remembers where the right one lives.
  function explainNote(target, played) {
    var tl = letterOf(target);
    if (played == null) return 'Listen and look for ' + tl + '. ' + WHERE[tl];
    if (isBlack(played)) {
      return 'That was a black key. ' + tl + ' is a white key. ' + WHERE[tl];
    }
    var pl = letterOf(played);
    if (pl === tl) {
      return 'That was a ' + tl + ' too, just ' + (played > target ? 'higher' : 'lower') + '. Try the ' + tl + ' I lit up.';
    }
    var d = whiteIndex(target) - whiteIndex(played);
    var steps = Math.abs(d);
    var dir = d > 0 ? 'right' : 'left';
    var how = steps === 1 ? 'the very next white key to the ' + dir : numWord(steps) + ' white keys to the ' + dir;
    return 'That was ' + pl + '. ' + tl + ' is ' + how + ', the ' + COLOR_WORDS[tl] + ' one. ' + WHERE[tl];
  }

  function explainHigherLower(a, b, saidFirstHigher) {
    var firstHigher = a > b;
    var la = SHARP[pc(a)], lb = SHARP[pc(b)];
    var s = 'The first note was ' + la + ' and the second was ' + lb + '. ';
    s += (firstHigher ? la + ' is further to the right, so the first one was higher.' : lb + ' is further to the right, so the second one was higher.');
    s += ' High notes sound small, like Tweet the bird. Low notes sound big, like Rumble the whale.';
    return s;
  }

  // ---------- Guitar ----------
  var STRINGS = [
    { name: 'E', midi: 40, word: 'Eddie', thick: 'thickest' },
    { name: 'A', midi: 45, word: 'Ate' },
    { name: 'D', midi: 50, word: 'Dynamite' },
    { name: 'G', midi: 55, word: 'Good' },
    { name: 'B', midi: 59, word: 'Bye' },
    { name: 'e', midi: 64, word: 'Eddie', thick: 'thinnest' }
  ];
  function stringLabel(i) { return i === 0 ? 'thick E' : i === 5 ? 'thin E' : STRINGS[i].name; }
  // frets per string, -1 = don't play
  var CHORDS = {
    Em: { label: 'E minor', frets: [0, 2, 2, 0, 0, 0], fingers: 2, mood: 'a bit sad and dreamy' },
    G: { label: 'Easy G', frets: [-1, -1, 0, 0, 0, 3], fingers: 1, mood: 'bright and sunny' },
    C: { label: 'Easy C', frets: [-1, -1, -1, 0, 1, 0], fingers: 1, mood: 'happy and calm' }
  };
  function chordMidis(name) {
    var c = CHORDS[name], out = [];
    for (var i = 0; i < 6; i++) if (c.frets[i] >= 0) out.push(STRINGS[i].midi + c.frets[i]);
    return out;
  }
  function explainString(target, tapped) {
    var t = stringLabel(target), p = stringLabel(tapped);
    var dir = tapped < target ? 'thinner' : 'thicker';
    var n = Math.abs(target - tapped);
    return 'That was the ' + p + ' string. The ' + t + ' string is ' + (n === 1 ? 'the next one' : numWord(n) + ' strings') + ' toward the ' + dir + ' side. Remember: Eddie Ate Dynamite, Good Bye Eddie.';
  }
  // Which finger spots differ from the chord shape
  function checkChordShape(name, placed) { // placed: {stringIndex: fret}
    var c = CHORDS[name], missing = [], extra = [];
    for (var i = 0; i < 6; i++) {
      var want = c.frets[i] > 0 ? c.frets[i] : 0;
      var have = placed[i] || 0;
      if (want > 0 && have !== want) missing.push(i);
      if (have > 0 && have !== want) extra.push(i);
    }
    return { ok: !missing.length && !extra.length, missing: missing, extra: extra };
  }

  // ---------- Pitch detection (YIN) ----------
  function rms(buf) {
    var s = 0;
    for (var i = 0; i < buf.length; i++) s += buf[i] * buf[i];
    return Math.sqrt(s / buf.length);
  }
  function yin(buf, sr, opts) {
    opts = opts || {};
    var minF = opts.minF || 60, maxF = opts.maxF || 1400, thr = opts.threshold || 0.15;
    var W = Math.floor(buf.length / 2);
    var tauMin = Math.max(2, Math.floor(sr / maxF));
    var tauMax = Math.min(W - 1, Math.ceil(sr / minF));
    var d = new Float32Array(tauMax + 2);
    for (var tau = 1; tau <= tauMax + 1; tau++) {
      var sum = 0;
      for (var i = 0; i < W; i++) { var x = buf[i] - buf[i + tau]; sum += x * x; }
      d[tau] = sum;
    }
    var run = 0, cm = new Float32Array(tauMax + 2);
    cm[0] = 1;
    for (tau = 1; tau <= tauMax + 1; tau++) { run += d[tau]; cm[tau] = run > 0 ? d[tau] * tau / run : 1; }
    var best = -1;
    for (tau = tauMin; tau <= tauMax; tau++) {
      if (cm[tau] < thr) {
        while (tau + 1 <= tauMax && cm[tau + 1] < cm[tau]) tau++;
        best = tau; break;
      }
    }
    if (best < 0) {
      var mv = 1;
      for (tau = tauMin; tau <= tauMax; tau++) if (cm[tau] < mv) { mv = cm[tau]; best = tau; }
      if (mv > 0.35) return null;
    }
    var x0 = cm[best - 1], x1 = cm[best], x2 = cm[best + 1];
    var den = x0 + x2 - 2 * x1;
    var shift = den !== 0 ? (x0 - x2) / (2 * den) : 0;
    if (Math.abs(shift) > 1) shift = 0;
    return { freq: sr / (best + shift), clarity: 1 - x1 };
  }

  // Turns a stream of frames into "note started" events.
  function PitchTracker(opts) {
    opts = opts || {};
    this.minRms = opts.minRms || 0.01;
    this.stableFrames = opts.stableFrames || 3;
    this.hist = [];
    this.lastEmit = null;
    this.armed = true;
    this.prevRms = 0;
    this.quiet = 0;
  }
  PitchTracker.prototype.reset = function () { this.hist = []; this.lastEmit = null; this.armed = true; this.prevRms = 0; this.prevRms2 = 0; this.quiet = 0; };
  // returns {midi, freq, cents, onset:boolean} or null for silence
  PitchTracker.prototype.feed = function (buf, sr) {
    var r = rms(buf);
    var ref = Math.min(this.prevRms, this.prevRms2 || this.prevRms);
    var attack = ref > 0 && r > ref * 1.35 && r > this.minRms * 2;
    this.prevRms2 = this.prevRms;
    this.prevRms = r;
    if (r < this.minRms) {
      this.quiet++;
      if (this.quiet >= 2) { this.armed = true; this.hist = []; }
      return null;
    }
    this.quiet = 0;
    if (attack) { this.armed = true; this.hist = []; }
    var p = yin(buf, sr);
    if (!p) { this.hist = []; return null; }
    var mf = freqToMidiFloat(p.freq), m = Math.round(mf);
    var cents = Math.round((mf - m) * 100);
    this.hist.push(m);
    if (this.hist.length > this.stableFrames) this.hist.shift();
    var stable = this.hist.length === this.stableFrames && this.hist.every(function (v) { return v === m; });
    var onset = false;
    if (stable && (this.armed || this.lastEmit !== m)) {
      onset = true; this.armed = false; this.lastEmit = m;
    }
    return { midi: m, freq: p.freq, cents: cents, onset: onset, rms: r };
  };

  // ---------- Rhythm ----------
  // tokens: ta = 1 clap 1 beat, titi = 2 claps half beat each, sh = 1 beat rest
  var RHYTHMS = [
    ['ta', 'ta', 'ta', 'ta'],
    ['ta', 'ta', 'titi', 'ta'],
    ['titi', 'ta', 'titi', 'ta'],
    ['ta', 'sh', 'ta', 'ta'],
    ['titi', 'titi', 'ta', 'ta'],
    ['ta', 'titi', 'sh', 'ta'],
    ['titi', 'ta', 'sh', 'titi'],
    ['ta', 'titi', 'titi', 'ta']
  ];
  function rhythmOnsets(tokens) {
    var t = 0, out = [];
    tokens.forEach(function (k) {
      if (k === 'ta') { out.push(t); t += 1; }
      else if (k === 'titi') { out.push(t); out.push(t + 0.5); t += 1; }
      else t += 1;
    });
    return out;
  }
  // taps: times in seconds. Tempo-free: compares the shape of the gaps.
  function judgeRhythm(tokens, taps) {
    var on = rhythmOnsets(tokens);
    if (taps.length !== on.length) {
      return { ok: false, kind: 'count', heard: taps.length, want: on.length,
        say: 'I heard ' + numWord(taps.length) + ' claps, but this rhythm has ' + numWord(on.length) + '. Ta gets one clap, ti-ti gets two quick claps, and sh gets none.' };
    }
    var eg = [], ag = [], i;
    for (i = 1; i < on.length; i++) { eg.push(on[i] - on[i - 1]); ag.push(taps[i] - taps[i - 1]); }
    var se = eg.reduce(function (a, b) { return a + b; }, 0), sa = ag.reduce(function (a, b) { return a + b; }, 0);
    if (sa <= 0) return { ok: false, kind: 'count', say: 'Those claps all came at once. Clap along slowly with the pictures.' };
    var scale = sa / se, worst = -1, worstErr = 0;
    var dev = eg.map(function (e, k) { return Math.log(ag[k] / (e * scale)); });
    for (i = 0; i < eg.length; i++) {
      if (Math.abs(dev[i]) > Math.log(1.8) && Math.abs(dev[i]) > worstErr) { worst = i; worstErr = Math.abs(dev[i]); }
    }
    for (i = 0; i + 1 < eg.length; i++) { // neighbouring gaps must keep their long/short shape
      var pairErr = Math.abs(Math.log((ag[i + 1] / ag[i]) / (eg[i + 1] / eg[i])));
      if (pairErr > Math.log(1.7) && pairErr > worstErr) {
        var s0 = eg[i] !== 1, s1 = eg[i + 1] !== 1; // blame the gap that holds a ti-ti or a sh
        worst = s1 && !s0 ? i + 1 : s0 && !s1 ? i : (Math.abs(dev[i + 1]) >= Math.abs(dev[i]) ? i + 1 : i);
        worstErr = pairErr;
      }
    }
    if (worst < 0) return { ok: true, say: 'Perfect clapping! Your claps matched the rhythm.' };
    var gapWant = eg[worst], quick = dev[worst] < 0;
    var n = worst + 2, say;
    if (gapWant < 1) say = 'Clap ' + n + ' came a bit late. Ti-ti claps are quick, like run-ning.';
    else if (gapWant > 1) say = 'Clap ' + n + ' came too soon. Remember the sh: stay quiet for one beat first.';
    else if (quick) say = 'Clap ' + n + ' came too soon. Ta is a slow walking clap, one whole beat.';
    else say = 'Clap ' + n + ' came a bit late. Keep a steady walk: ta, ta, ta.';
    return { ok: false, kind: quick ? 'early' : 'late', index: worst + 1, say: say };
  }

  // ---------- Games ----------
  function rand(n, rng) { return Math.floor((rng || Math.random)() * n); }
  function higherLowerRound(level, rng) {
    var gaps = [9, 7, 5, 3, 2];
    var gap = gaps[Math.min(level, gaps.length - 1)];
    var whites = [60, 62, 64, 65, 67, 69, 71, 72, 74, 76];
    for (var tries = 0; tries < 50; tries++) {
      var a = whites[rand(whites.length, rng)];
      var up = rand(2, rng) === 1;
      var b = a + (up ? gap : -gap);
      if (b >= 55 && b <= 79 && !isBlack(b)) return { a: a, b: b };
    }
    return { a: 60, b: 67 };
  }
  function copyTuneRound(length, rng) {
    var pool = length <= 3 ? [60, 62, 64] : length <= 4 ? [60, 62, 64, 65, 67] : [60, 62, 64, 65, 67, 69, 71, 72];
    var out = [];
    for (var i = 0; i < length; i++) {
      var n = pool[rand(pool.length, rng)];
      if (i > 0 && n === out[i - 1] && rand(3, rng) > 0) n = pool[(pool.indexOf(n) + 1) % pool.length];
      out.push(n);
    }
    return out;
  }

  // ---------- Backup codes ----------
  function fnv(s) {
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return ('0000000' + h.toString(16)).slice(-8);
  }
  function toB64(str) {
    if (typeof Buffer !== 'undefined') return Buffer.from(str, 'utf8').toString('base64');
    return btoa(unescape(encodeURIComponent(str)));
  }
  function fromB64(b) {
    if (typeof Buffer !== 'undefined') return Buffer.from(b, 'base64').toString('utf8');
    return decodeURIComponent(escape(atob(b)));
  }
  function encodeBackup(state) {
    var json = JSON.stringify(state);
    var b = toB64(json).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return 'LN1-' + fnv(json) + '-' + b;
  }
  function decodeBackup(code) {
    if (typeof code !== 'string') return { ok: false, why: 'empty' };
    code = code.replace(/\s+/g, '');
    var m = /^LN1-([0-9a-f]{8})-([A-Za-z0-9_-]+)$/.exec(code);
    if (!m) return { ok: false, why: 'shape' };
    var b = m[2].replace(/-/g, '+').replace(/_/g, '/');
    while (b.length % 4) b += '=';
    var json;
    try { json = fromB64(b); } catch (e) { return { ok: false, why: 'decode' }; }
    if (fnv(json) !== m[1]) return { ok: false, why: 'checksum' };
    var obj;
    try { obj = JSON.parse(json); } catch (e) { return { ok: false, why: 'json' }; }
    if (!obj || typeof obj !== 'object' || !obj.profile || typeof obj.profile.name !== 'string') return { ok: false, why: 'content' };
    return { ok: true, state: obj };
  }

  // ---------- Songs (all public domain) ----------
  // each note: [note, beats, lyric]
  function S(str) {
    return str.trim().split(/\s+/).map(function (tok) {
      var p = tok.split(':');
      return [parseNote(p[0]), parseFloat(p[1] || '1'), (p[2] || '').replace(/_/g, ' ')];
    });
  }
  var SONGS = [
    { id: 'buns', title: 'Hot Cross Buns', emoji: '🥐', level: 1,
      notes: S('E4:1:Hot D4:1:cross C4:2:buns E4:1:hot D4:1:cross C4:2:buns C4:.5:one C4:.5:a C4:.5:pen C4:.5:ny D4:.5:two D4:.5:a D4:.5:pen D4:.5:ny E4:1:hot D4:1:cross C4:2:buns') },
    { id: 'mary', title: 'Mary Had a Little Lamb', emoji: '🐑', level: 1,
      notes: S('E4:1:Ma D4:1:ry C4:1:had D4:1:a E4:1:lit E4:1:tle E4:2:lamb D4:1:lit D4:1:tle D4:2:lamb E4:1:lit G4:1:tle G4:2:lamb E4:1:Ma D4:1:ry C4:1:had D4:1:a E4:1:lit E4:1:tle E4:1:lamb E4:1:its D4:1:fleece D4:1:was E4:1:white D4:1:as C4:4:snow') },
    { id: 'twinkle', title: 'Twinkle Twinkle Little Star', emoji: '⭐', level: 2,
      notes: S('C4:1:Twin C4:1:kle G4:1:twin G4:1:kle A4:1:lit A4:1:tle G4:2:star F4:1:how F4:1:I E4:1:won E4:1:der D4:1:what D4:1:you C4:2:are G4:1:up G4:1:a F4:1:bove F4:1:the E4:1:world E4:1:so D4:2:high G4:1:like G4:1:a F4:1:dia F4:1:mond E4:1:in E4:1:the D4:2:sky C4:1:twin C4:1:kle G4:1:twin G4:1:kle A4:1:lit A4:1:tle G4:2:star F4:1:how F4:1:I E4:1:won E4:1:der D4:1:what D4:1:you C4:2:are') },
    { id: 'farm', title: 'Old MacDonald', emoji: '🐄', level: 2,
      notes: S('C4:1:Old C4:1:Mac C4:1:Don G4:1:ald A4:1:had A4:1:a G4:2:farm E4:1:E E4:1:I D4:1:E D4:1:I C4:2:O C4:1:and C4:1:on C4:1:his C4:1:farm G4:1:he A4:1:had A4:1:a G4:2:cow E4:1:E E4:1:I D4:1:E D4:1:I C4:2:O') },
    { id: 'bridge', title: 'London Bridge', emoji: '🌉', level: 2,
      notes: S('G4:1.5:Lon A4:.5:don G4:1:Bridge F4:1:is E4:1:fall F4:1:ing G4:2:down D4:1:fall E4:1:ing F4:2:down E4:1:fall F4:1:ing G4:2:down G4:1.5:Lon A4:.5:don G4:1:Bridge F4:1:is E4:1:fall F4:1:ing G4:2:down D4:2:my G4:2:fair E4:1:la C4:3:dy') },
    { id: 'joy', title: 'Ode to Joy', emoji: '🎉', level: 3,
      notes: S('E4:1:E E4:1:E F4:1:F G4:1:G G4:1:G F4:1:F E4:1:E D4:1:D C4:1:C C4:1:C D4:1:D E4:1:E E4:1.5:E D4:.5:D D4:2:D E4:1:E E4:1:E F4:1:F G4:1:G G4:1:G F4:1:F E4:1:E D4:1:D C4:1:C C4:1:C D4:1:D E4:1:E D4:1.5:D C4:.5:C C4:2:C') },
    { id: 'jingle', title: 'Jingle Bells', emoji: '🔔', level: 3,
      notes: S('E4:1:Jin E4:1:gle E4:2:bells E4:1:jin E4:1:gle E4:2:bells E4:1:jin G4:1:gle C4:1.5:all D4:.5:the E4:4:way F4:1:oh F4:1:what F4:1.5:fun F4:.5:it F4:1:is E4:1:to E4:1:ride E4:.5:in E4:.5:a E4:1:one D4:1:horse D4:1:o E4:1:pen D4:2:sleigh G4:2:hey E4:1:Jin E4:1:gle E4:2:bells E4:1:jin E4:1:gle E4:2:bells E4:1:jin G4:1:gle C4:1.5:all D4:.5:the E4:4:way F4:1:oh F4:1:what F4:1.5:fun F4:.5:it F4:1:is E4:1:to E4:1:ride E4:.5:in E4:.5:a G4:1:one G4:1:horse F4:1:o D4:1:pen C4:4:sleigh') },
    { id: 'boat', title: 'Row Row Row Your Boat', emoji: '🚣', level: 3,
      notes: S('C4:1:Row C4:1:row C4:.75:row D4:.25:your E4:1:boat E4:.75:gent D4:.25:ly E4:.75:down F4:.25:the G4:2:stream C5:.33:mer C5:.33:ri C5:.34:ly G4:.33:mer G4:.33:ri G4:.34:ly E4:.33:mer E4:.33:ri E4:.34:ly C4:.33:mer C4:.33:ri C4:.34:ly G4:.75:life F4:.25:is E4:.75:but D4:.25:a C4:2:dream') }
  ];

  // Strum-along sequences for the guitar (one strum per card)
  var STRUM_SONGS = [
    { id: 'emg', title: 'Sunny and dreamy', cards: ['Em', 'Em', 'G', 'G', 'Em', 'Em', 'G', 'G'] },
    { id: 'gc', title: 'Happy walk', cards: ['G', 'G', 'C', 'C', 'G', 'G', 'C', 'G'] },
    { id: 'all3', title: 'Three friends', cards: ['C', 'G', 'Em', 'C', 'G', 'Em', 'G', 'C'] }
  ];

  var LN = {
    SHARP: SHARP, LETTERS: LETTERS, COLORS: COLORS, COLOR_WORDS: COLOR_WORDS, WHERE: WHERE,
    pc: pc, isBlack: isBlack, letterOf: letterOf, octaveOf: octaveOf, nameOf: nameOf,
    midiToFreq: midiToFreq, freqToMidiFloat: freqToMidiFloat, parseNote: parseNote,
    whiteIndex: whiteIndex, blackGroupOf: blackGroupOf, numWord: numWord,
    explainNote: explainNote, explainHigherLower: explainHigherLower,
    STRINGS: STRINGS, stringLabel: stringLabel, CHORDS: CHORDS, chordMidis: chordMidis,
    explainString: explainString, checkChordShape: checkChordShape,
    rms: rms, yin: yin, PitchTracker: PitchTracker,
    RHYTHMS: RHYTHMS, rhythmOnsets: rhythmOnsets, judgeRhythm: judgeRhythm,
    higherLowerRound: higherLowerRound, copyTuneRound: copyTuneRound,
    encodeBackup: encodeBackup, decodeBackup: decodeBackup,
    SONGS: SONGS, STRUM_SONGS: STRUM_SONGS
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = LN;
  else root.LN = LN;
})(typeof window !== 'undefined' ? window : this);
