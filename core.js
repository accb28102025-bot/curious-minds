/* Curious Minds core: modules, cast, simulation models, puzzle solvers, daily plan,
   spaced review, placement, money, backup codes. No DOM here, so the same file runs
   in the browser (window.CM) and in Node tests and the content validator. */
(function (root) {
  'use strict';

  // ---------- Modules and cast ----------
  var MODULES = [
    { id: 'english', name: 'Reading and Writing', em: '📖', color: '#e8590c', host: 'inky', blurb: 'Phonics, reading, words, grammar and writing' },
    { id: 'maths', name: 'Maths', em: '🔢', color: '#4f8cff', host: 'pip', blurb: 'Numbers, shapes, measuring and patterns' },
    { id: 'arabic', name: 'Arabic', em: '🐪', color: '#0e9f6e', host: 'jamal', blurb: 'Letters, sounds, words and everyday Arabic' },
    { id: 'physics', name: 'Physics', em: '🧲', color: '#ff8a3d', host: 'hoot', blurb: 'Forces, light, sound, magnets and electricity' },
    { id: 'chemistry', name: 'Chemistry', em: '🧪', color: '#b45cff', host: 'fizz', blurb: 'Materials, mixing and changes' },
    { id: 'biology', name: 'Biology', em: '🌱', color: '#2fbf71', host: 'fern', blurb: 'Plants, animals and our bodies' },
    { id: 'earth', name: 'Earth and Space', em: '🌍', color: '#1fa2c7', host: 'zara', blurb: 'Weather, rocks, maps and the sky' },
    { id: 'world', name: 'UAE and Our World', em: '🏛️', color: '#a16207', host: 'saqr', blurb: 'Our country, cultures, history, values and citizenship' },
    { id: 'life', name: 'Practical Life', em: '🧺', color: '#e0a106', host: 'mo', blurb: 'Cooking, caring, planning and making' },
    { id: 'money', name: 'Money', em: '🪙', color: '#d4a017', host: 'penny', blurb: 'Coins, shopping, saving and choices' },
    { id: 'ai', name: 'AI', em: '🤖', color: '#5b6cff', host: 'bolt', blurb: 'How computers learn, and using AI wisely' },
    { id: 'coding', name: 'Logic and Coding', em: '🧩', color: '#ff5c8a', host: 'dot', blurb: 'Steps, loops, bugs and puzzles' },
    { id: 'health', name: 'Health and Safety', em: '🩺', color: '#ef4444', host: 'daisy', blurb: 'Healthy bodies and staying safe' },
    { id: 'feelings', name: 'Feelings and Friends', em: '💛', color: '#f59e0b', host: 'sunny', blurb: 'Feelings, kindness and talking' },
    { id: 'art', name: 'Art and Design', em: '🎨', color: '#db2777', host: 'coco', blurb: 'Colour, drawing, patterns, artists and making' },
    { id: 'music', name: 'Music Studio', em: '🎵', color: '#7c5cff', host: 'melody', blurb: 'Piano, guitar, songs and rhythm', page: 'music/' },
    { id: 'why', name: 'Curious Minds', em: '❓', color: '#14b8a6', host: 'curio', blurb: 'A new "why?" question every day' }
  ];
  // lesson modules have content/<id>-<band>.json files; Music Studio is its own page (music/) and "why" is the daily question
  var LESSON_MODULES = MODULES.filter(function (m) { return m.id !== 'why' && !m.page; }).map(function (m) { return m.id; });
  // The daily core: planned about twice as often as other modules; the daily routines (Sounds and Words, Quick Facts) add literacy and numeracy every day
  var CORE_MODULES = ['english', 'maths'];
  // voice: pitch and rate offsets for the device voice
  var CAST = {
    pip: { name: 'Pip', em: '🐧', color: '#cfe0ff', label: '#2f63d6', pitch: 1.3, rate: 1.02 },
    hoot: { name: 'Professor Hoot', em: '🦉', color: '#ffe0c7', label: '#c25a12', pitch: 0.78, rate: 0.93 },
    fizz: { name: 'Fizz', em: '🦎', color: '#ecd9ff', label: '#8a35d6', pitch: 1.15, rate: 1.06 },
    fern: { name: 'Fern', em: '🐢', color: '#cdf3dc', label: '#1d8a4f', pitch: 0.95, rate: 0.9 },
    zara: { name: 'Zara', em: '🦊', color: '#cdeefa', label: '#137a96', pitch: 1.1, rate: 1 },
    mo: { name: 'Mo', em: '🐻', color: '#fbe8b5', label: '#9a6c00', pitch: 0.8, rate: 0.95 },
    penny: { name: 'Penny', em: '🐷', color: '#ffd8e6', label: '#c43b74', pitch: 1.35, rate: 1 },
    bolt: { name: 'Bolt', em: '🤖', color: '#dde1ff', label: '#3b4bd1', pitch: 0.7, rate: 1.04 },
    dot: { name: 'Dot', em: '🐞', color: '#ffd3df', label: '#d6336c', pitch: 1.45, rate: 1.08 },
    daisy: { name: 'Doctor Daisy', em: '🐨', color: '#ffd9d9', label: '#c62828', pitch: 1.05, rate: 0.95 },
    sunny: { name: 'Sunny', em: '🐥', color: '#fff0c2', label: '#b77900', pitch: 1.5, rate: 1 },
    inky: { name: 'Inky', em: '🐙', color: '#ffe1cc', label: '#b8460b', pitch: 1.18, rate: 0.98 },
    jamal: { name: 'Jamal', em: '🐪', color: '#ccf2e3', label: '#0b7a55', pitch: 0.9, rate: 0.95 },
    saqr: { name: 'Saqr', em: '🦅', color: '#f6e3c4', label: '#8a5a00', pitch: 0.85, rate: 0.97 },
    coco: { name: 'Coco', em: '🦜', color: '#ffd6ea', label: '#b0215f', pitch: 1.4, rate: 1.05 },
    melody: { name: 'Melody', em: '🐭', color: '#ffd1e8', label: '#d63384', pitch: 1.25, rate: 0.98 },
    curio: { name: 'Curio', em: '🐒', color: '#c9f3ee', label: '#0f8a7e', pitch: 1.2, rate: 1.05 }
  };
  function moduleById(id) { return MODULES.filter(function (m) { return m.id === id; })[0] || null; }

  // Skill vocabulary: the same skill ids run across all three bands, so a skill map can follow a child upwards.
  var SKILLS = {
    maths: { number: 'Counting and number sense', place: 'Place value', addsub: 'Adding and taking away', multdiv: 'Times and sharing', fractions: 'Fractions, decimals and percent', measure: 'Measuring', time: 'Time', shape: 'Shapes and angles', position: 'Position, direction and maps', data: 'Charts and data', reasoning: 'Patterns and problem solving' },
    physics: { forces: 'Forces and motion', magnets: 'Magnets', light: 'Light and shadows', sound: 'Sound', electricity: 'Electricity', energy: 'Energy', machines: 'Simple machines' },
    chemistry: { materials: 'Materials and their properties', states: 'Solids, liquids and gases', mixtures: 'Mixing, dissolving and separating', changes: 'Changes that can and cannot be undone', reactions: 'Reactions, acids and bases', testing: 'Fair tests and investigating' },
    biology: { living: 'Living things and sorting them', plants: 'Plants', animals: 'Animals', body: 'The human body', lifecycles: 'Life cycles', habitats: 'Habitats and food chains', adaptation: 'Adaptation and change' },
    earth: { rocks: 'Rocks, soil and fossils', weather: 'Weather and seasons', water: 'Water and the water cycle', space: 'Sun, Moon and planets', places: 'Maps, continents and oceans', planet: 'Caring for our planet' },
    life: { selfcare: 'Looking after myself', kitchen: 'Kitchen and cooking', homecare: 'Caring for our home', planning: 'Time and planning', community: 'Out and about', making: 'Making and fixing', nature: 'Growing and outdoors' },
    money: { coins: 'Coins and notes', buying: 'Buying and change', saving: 'Saving and goals', choices: 'Needs, wants and choices', earning: 'Earning and work', budgeting: 'Budgeting', banking: 'Banks, interest and borrowing', giving: 'Sharing and giving' },
    ai: { everyday: 'AI around us', data: 'Data and examples', training: 'Training a computer', patterns: 'Patterns and predictions', spotting: 'Spotting AI-made things', fairness: 'Fairness and mistakes', safety: 'Safe and kind use' },
    coding: { sequence: 'Steps in order (algorithms)', debug: 'Finding and fixing bugs', loops: 'Loops', conditions: 'If this, then that', logic: 'Logic puzzles', binary: 'Codes and binary', decompose: 'Breaking problems down' },
    health: { hygiene: 'Keeping clean', food: 'Healthy eating', active: 'Being active', sleep: 'Sleep and rest', homesafety: 'Safety at home', roadsafety: 'Safety outside', firstaid: 'Getting help and first aid', online: 'Online safety' },
    feelings: { emotions: 'Naming feelings', calming: 'Calming down', empathy: 'Kindness and empathy', friendship: 'Friendship', communication: 'Listening and speaking', problemsolving: 'Solving problems together', mindset: 'Trying again (growth mindset)', boundaries: 'Personal space and saying no' },
    english: { phonics: 'Phonics: sounds and letters', reading: 'Reading words and fluency', vocab: 'Words and vocabulary', comprehension: 'Understanding what I read', grammar: 'Sentences, grammar and punctuation', spelling: 'Spelling', writing: 'Writing and composing', speaking: 'Speaking and listening' },
    arabic: { letters: 'Letters and their sounds', harakat: 'Short and long vowels', reading: 'Reading words', vocab: 'Everyday words', speaking: 'Greetings and talking', numbers: 'Numbers', writing: 'Letter shapes and writing' },
    world: { me: 'Me, my family and community', uae: 'The UAE: land and people', heritage: 'Heritage and traditions', values: 'Values and character', civic: 'Rules, rights and citizenship', history: 'Then and now', geography: 'Places and maps', cultures: 'Cultures of the world' },
    art: { colour: 'Colour', line: 'Line, shape and form', pattern: 'Pattern and texture', drawing: 'Drawing and looking closely', artists: 'Artists and art from many places', making: 'Making and design' },
    why: { why: 'Asking why' }
  };

  // ---------- Bands ----------
  var BANDS = [
    { n: 1, ages: '4–6', min: 4, max: 6, uae: 'KG1–Grade 1', uk: 'Reception–Year 2', us: 'Pre-K–Grade 1', cbse: 'Balvatika–Class 1', ib: 'PYP Early Years–Phase 1' },
    { n: 2, ages: '7–8', min: 7, max: 8, uae: 'Grades 2–3', uk: 'Years 3–4', us: 'Grades 2–3', cbse: 'Classes 2–3', ib: 'PYP Phase 2' },
    { n: 3, ages: '9–10', min: 9, max: 10, uae: 'Grades 4–5', uk: 'Years 5–6', us: 'Grades 4–5', cbse: 'Classes 4–5', ib: 'PYP Phase 3' }
  ];
  // UAE grade by age on 31 December (the cut-off from 2026-27): 4 = KG1, 5 = KG2, 6 = Grade 1 ...
  function uaeGrade(age) { return age <= 3 ? 'Pre-KG' : age === 4 ? 'KG1' : age === 5 ? 'KG2' : 'Grade ' + (age - 5); }
  function bandForAge(age) { return age <= 6 ? 1 : age <= 8 ? 2 : 3; }

  // ---------- Money ----------
  var CURRENCIES = {
    AED: { name: 'UAE dirham', fmt: function (v) { return 'AED ' + nice(v); }, coins: [1], notes: [5, 10, 20, 50, 100, 200], unit: 'dirham', units: 'dirhams' },
    GBP: { name: 'British pound', fmt: function (v) { return '£' + nice(v); }, coins: [1, 2], notes: [5, 10, 20, 50], unit: 'pound', units: 'pounds' },
    INR: { name: 'Indian rupee', fmt: function (v) { return '₹' + nice(v); }, coins: [1, 2, 5, 10, 20], notes: [50, 100, 200, 500], unit: 'rupee', units: 'rupees' },
    USD: { name: 'US dollar', fmt: function (v) { return '$' + nice(v); }, coins: [1], notes: [2, 5, 10, 20, 50, 100], unit: 'dollar', units: 'dollars' },
    EUR: { name: 'Euro', fmt: function (v) { return '€' + nice(v); }, coins: [1, 2], notes: [5, 10, 20, 50, 100, 200], unit: 'euro', units: 'euros' }
  };
  function nice(v) { return Math.round(v * 100) % 100 === 0 ? String(Math.round(v)) : (Math.round(v * 100) / 100).toFixed(2); }
  function money(v, cur) { return (CURRENCIES[cur] || CURRENCIES.AED).fmt(v); }
  function denominations(cur) { var c = CURRENCIES[cur] || CURRENCIES.AED; return c.coins.concat(c.notes); }
  // Can an amount be made with the coins and notes of a currency (unlimited of each)?
  function canMake(amount, cur) { return Math.round(amount) === amount && amount >= 0; }

  // Text tokens: {name} {buddy} {m:5} money, {shape:hexagon}
  function fillText(t, ctx) {
    ctx = ctx || {};
    return String(t == null ? '' : t)
      .replace(/\{name\}/g, ctx.name || 'friend')
      .replace(/\{buddy\}/g, ctx.buddy || 'Buddy')
      .replace(/\{m:(-?[0-9.]+)\}/g, function (_, v) { return money(+v, ctx.cur); })
      .replace(/\{shape:([a-z]+)\}/g, function (_, s) { return ctx.shapeText ? ctx.shapeText(s) : s; });
  }
  function speechText(t, ctx) {
    // what the voice reads: drop emoji and shape tokens become words
    var c = Object.assign({}, ctx || {}, { shapeText: function (s) { return SHAPE_NAMES[s] || s; } });
    var cur = CURRENCIES[c.cur] || CURRENCIES.AED;
    return String(t == null ? '' : t)
      .replace(/\{m:(-?[0-9.]+)\}/g, function (_, v) { v = +v; return nice(v) + ' ' + (v === 1 ? cur.unit : cur.units); })
      .replace(/\{name\}/g, c.name || 'friend').replace(/\{buddy\}/g, c.buddy || 'Buddy')
      .replace(/\{shape:([a-z]+)\}/g, function (_, s) { return SHAPE_NAMES[s] || s; })
      .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}\u{20E3}]/gu, '')
      .replace(/\s+/g, ' ').trim();
  }
  var SHAPE_NAMES = { circle: 'circle', square: 'square', rectangle: 'rectangle', triangle: 'triangle', pentagon: 'pentagon', hexagon: 'hexagon', octagon: 'octagon', oval: 'oval', star: 'star', rhombus: 'rhombus', trapezium: 'trapezium', semicircle: 'semicircle', kite: 'kite', parallelogram: 'parallelogram', righttriangle: 'right-angled triangle', cube: 'cube', cuboid: 'cuboid', cylinder: 'cylinder', cone: 'cone', sphere: 'sphere', pyramid: 'pyramid', prism: 'triangular prism' };

  // ---------- Simulations ----------
  // Each sim: vars (controls), out(state) -> outputs. A challenge goal is an object whose keys are
  // var names or output names (exact match) or output names ending in Min / Max (number bounds).
  function E(values) { return { type: 'enum', values: values }; }
  function I(min, max) { return { type: 'int', min: min, max: max }; }
  var B = { type: 'bool' };
  var CONDUCTORS = { copper: 1, steel: 1, foil: 1, coin: 1, pencil: 0.4 };
  var MAGNETIC = { nail: 1, paperclip: 1, pin: 1, filings: 1 };
  var FLOATS = { apple: [1, 1], cork: [1, 1], stone: [0, 0], coin: [0, 0], duck: [1, 1], key: [0, 0], ball: [0, 0], boat: [1, 1], leaf: [1, 1], ice: [1, 1], egg: [0, 1], grape: [0, 1] };
  var CITY_OFFSET = { Dubai: 4, London: 0, Delhi: 5.5, 'New York': -5, Sydney: 10, Tokyo: 9 };
  var MOON = ['new moon', 'waxing crescent', 'first quarter', 'waxing gibbous', 'full moon', 'waning gibbous', 'last quarter', 'waning crescent'];
  var INDICATOR = { lemon: ['red', 'acid'], vinegar: ['pink', 'acid'], cola: ['pink', 'acid'], water: ['purple', 'neutral'], milk: ['purple', 'neutral'], soap: ['blue', 'base'], bakingsoda: ['green', 'base'], toothpaste: ['blue', 'base'] };
  var MELT = { water: [0, 100], chocolate: [35, null], butter: [35, null], wax: [60, null] };
  var SOLUBLE = { salt: 1, sugar: 1, coffee: 1, sand: 0, flour: 0, chalk: 0, oil: 0, pepper: 0 };
  var SIMS = {
    ramp: { vars: { surface: E(['ice', 'wood', 'carpet', 'sand']), height: I(1, 5) },
      out: function (s) { var f = { ice: 1, wood: 0.7, carpet: 0.4, sand: 0.2 }[s.surface]; return { dist: Math.round(s.height * f * 10) / 10 }; } },
    circuit: { vars: { batteries: I(0, 2), bulbs: I(1, 2), closed: B, gap: E(['none', 'copper', 'steel', 'foil', 'coin', 'pencil', 'plastic', 'wood', 'rubber', 'glass', 'paper']) },
      out: function (s) {
        var c = s.gap === 'none' ? 1 : (CONDUCTORS[s.gap] || 0);
        var lit = !!(s.closed && s.batteries > 0 && c > 0);
        var bright = lit ? Math.round(c * s.batteries / s.bulbs * 10) / 10 : 0;
        return { lit: lit, bright: bright, conductor: c > 0 };
      } },
    magnets: { vars: { mode: E(['object', 'poles']), object: E(['nail', 'paperclip', 'pin', 'filings', 'can', 'foil', 'copper', 'ring', 'ruler', 'spoon', 'rubber', 'marble']), poles: E(['N-S', 'N-N', 'S-S']) },
      out: function (s) { return s.mode === 'poles' ? { attract: s.poles === 'N-S', repel: s.poles !== 'N-S' } : { attract: !!MAGNETIC[s.object], repel: false }; } },
    floatsink: { vars: { object: E(Object.keys(FLOATS)), liquid: E(['water', 'saltwater']) },
      out: function (s) { return { floats: !!FLOATS[s.object][s.liquid === 'saltwater' ? 1 : 0] }; } },
    shadow: { vars: { distance: I(1, 5), lightHeight: E(['low', 'mid', 'high']) },
      out: function (s) { return { size: 6 - s.distance, length: { low: 3, mid: 2, high: 1 }[s.lightHeight] }; } },
    sound: { vars: { length: I(1, 5), tension: I(1, 5), strength: I(1, 3) },
      out: function (s) { return { pitch: s.tension - s.length + 5, loud: s.strength }; } },
    plant: { vars: { water: I(0, 3), light: I(0, 3) },
      out: function (s) {
        var w = s.water === 2 ? 3 : s.water === 1 ? 2 : s.water === 3 ? 1 : 0;
        var l = s.light;
        var health = Math.min(w, l);
        return { health: health, height: health * 4 + (l === 0 && w > 0 ? 3 : 0), pale: l === 0 };
      } },
    states: { vars: { substance: E(Object.keys(MELT)), temp: I(-30, 130) },
      out: function (s) { var m = MELT[s.substance]; var st = s.temp < m[0] ? 'solid' : (m[1] != null && s.temp >= m[1]) ? 'gas' : 'liquid'; return { state: st }; } },
    dissolve: { vars: { solute: E(Object.keys(SOLUBLE)), water: E(['cold', 'warm']), stir: B },
      out: function (s) { var d = !!SOLUBLE[s.solute]; return { dissolves: d, speed: d ? 1 + (s.water === 'warm' ? 1 : 0) + (s.stir ? 1 : 0) : 0 }; } },
    daynight: { vars: { turn: I(0, 23), city: E(Object.keys(CITY_OFFSET)) },
      out: function (s) { var hr = ((s.turn + CITY_OFFSET[s.city]) % 24 + 24) % 24; return { hour: hr, day: hr >= 6 && hr < 18 }; } },
    moon: { vars: { day: I(0, 29) },
      out: function (s) { return { phase: MOON[Math.floor(((s.day + 1.85) % 29.53) / 29.53 * 8) % 8] }; } },
    seasons: { vars: { month: I(1, 12), place: E(['London', 'Sydney', 'Dubai']) },
      out: function (s) {
        var north = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'][s.month - 1];
        var flip = { winter: 'summer', summer: 'winter', spring: 'autumn', autumn: 'spring' };
        var season = s.place === 'Sydney' ? flip[north] : north;
        var lat = { London: 51.5, Sydney: -33.9, Dubai: 25.2 }[s.place];
        var dec = 23.44 * Math.sin(2 * Math.PI * ((s.month - 1) * 30.4 + 15 - 80) / 365);
        var x = -Math.tan(lat * Math.PI / 180) * Math.tan(dec * Math.PI / 180);
        var daylight = Math.round(2 * Math.acos(Math.max(-1, Math.min(1, x))) * 180 / Math.PI / 15);
        return { season: season, daylight: daylight };
      } },
    lever: { vars: { leftWeight: I(1, 5), leftPos: I(1, 4), rightWeight: I(1, 5), rightPos: I(1, 4) },
      out: function (s) { var l = s.leftWeight * s.leftPos, r = s.rightWeight * s.rightPos; return { balanced: l === r, tilt: l > r ? 'left' : r > l ? 'right' : 'level' }; } },
    heart: { vars: { activity: E(['sleep', 'sit', 'walk', 'dance', 'run']) },
      out: function (s) { var i = ['sleep', 'sit', 'walk', 'dance', 'run'].indexOf(s.activity); return { bpm: [70, 85, 105, 130, 150][i], breaths: [16, 20, 26, 34, 40][i] }; } },
    germs: { vars: { water: B, soap: B, seconds: I(0, 30) },
      out: function (s) {
        var left = !s.water ? 90 : !s.soap ? Math.max(40, 80 - s.seconds * 2) : Math.max(2, 70 - s.seconds * 3.4);
        left = Math.round(left); return { germsLeft: left, clean: left <= 5 };
      } },
    colours: { vars: { mode: E(['paint', 'light']), c1: E(['red', 'yellow', 'blue', 'green']), c2: E(['red', 'yellow', 'blue', 'green']) },
      out: function (s) {
        var a = [s.c1, s.c2].sort().join('+');
        var paint = { 'red+yellow': 'orange', 'blue+yellow': 'green', 'blue+red': 'purple', 'green+red': 'brown', 'green+yellow': 'yellow-green', 'blue+green': 'teal' };
        var light = { 'green+red': 'yellow', 'blue+green': 'cyan', 'blue+red': 'magenta', 'red+yellow': 'orange', 'green+yellow': 'yellow-green', 'blue+yellow': 'white' };
        var mix = s.c1 === s.c2 ? s.c1 : (s.mode === 'paint' ? paint : light)[a];
        return { mix: mix };
      } },
    indicator: { vars: { liquid: E(Object.keys(INDICATOR)) },
      out: function (s) { var x = INDICATOR[s.liquid]; return { colour: x[0], kind: x[1] }; } },
    parachute: { vars: { size: I(1, 5), mass: I(1, 3) },
      out: function (s) { return { time: Math.round((1 + s.size * 0.8 / s.mass) * 10) / 10 }; } },
    spring: { vars: { mass: I(0, 5) },
      out: function (s) { return { stretch: s.mass * 2 }; } }
  };
  function simDefaults(name) {
    var sim = SIMS[name], st = {};
    Object.keys(sim.vars).forEach(function (k) { var v = sim.vars[k]; st[k] = v.type === 'enum' ? v.values[0] : v.type === 'int' ? v.min : false; });
    return st;
  }
  function simOut(name, st) { return SIMS[name].out(st); }
  function goalMet(name, st, goal) {
    var o = simOut(name, st);
    return Object.keys(goal).every(function (k) {
      var g = goal[k];
      if (/Min$/.test(k)) { var a = o[k.slice(0, -3)]; if (a == null) a = st[k.slice(0, -3)]; return a >= g; }
      if (/Max$/.test(k)) { var b = o[k.slice(0, -3)]; if (b == null) b = st[k.slice(0, -3)]; return b <= g; }
      var v = k in o ? o[k] : st[k];
      return v === g;
    });
  }
  // Is a goal reachable by some setting of the controls? Returns a state or null.
  function goalReachable(name, goal) {
    var sim = SIMS[name], keys = Object.keys(sim.vars), found = null;
    function rec(i, st) {
      if (found) return;
      if (i === keys.length) { if (goalMet(name, st, goal)) found = Object.assign({}, st); return; }
      var v = sim.vars[keys[i]], vals = v.type === 'enum' ? v.values : v.type === 'bool' ? [false, true] : range(v.min, v.max);
      vals.forEach(function (x) { st[keys[i]] = x; rec(i + 1, st); });
    }
    rec(0, {});
    return found;
  }
  function goalKeysOk(name, goal) {
    var sim = SIMS[name]; if (!sim) return ['unknown sim ' + name];
    var outs = Object.keys(simOut(name, simDefaults(name))), bad = [];
    Object.keys(goal).forEach(function (k) {
      var base = k.replace(/(Min|Max)$/, '');
      if (!(k in sim.vars) && outs.indexOf(k) < 0 && !((k !== base) && (outs.indexOf(base) >= 0 || base in sim.vars))) bad.push('unknown goal key ' + k);
      else if (k in sim.vars && sim.vars[k].type === 'enum' && sim.vars[k].values.indexOf(goal[k]) < 0) bad.push('bad value ' + k + '=' + goal[k]);
    });
    return bad;
  }
  function range(a, b) { var r = []; for (var i = a; i <= b; i++) r.push(i); return r; }

  // ---------- Robot grid puzzles ----------
  // grid: array of strings. S start (facing east), G goal, # wall, * gem, . empty.
  var DIRS = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] };
  var HEAD = ['up', 'right', 'down', 'left'];
  function parseGrid(grid) {
    var g = { w: grid[0].length, h: grid.length, walls: {}, gems: [], start: null, goal: null };
    grid.forEach(function (row, y) {
      for (var x = 0; x < row.length; x++) {
        var c = row[x];
        if (c === '#') g.walls[x + ',' + y] = 1;
        else if (c === 'S') g.start = [x, y];
        else if (c === 'G') g.goal = [x, y];
        else if (c === '*') g.gems.push([x, y]);
      }
    });
    return g;
  }
  // Run a program. prog: list of blocks: 'up','down','left','right' (arrows mode) or 'fwd','left','right' (turns mode),
  // or { repeat: n, body: [blocks] }. Returns { ok, path, crashed, gems, reason }.
  function runRobot(grid, mode, prog, limit) {
    var g = parseGrid(grid), x = g.start[0], y = g.start[1], hd = 1, path = [[x, y, hd]], got = {}, crashed = false, steps = 0;
    limit = limit || 400;
    function step(b) {
      if (crashed || steps > limit) return;
      if (typeof b === 'object') { for (var i = 0; i < b.repeat; i++) b.body.forEach(step); return; }
      steps++;
      var d;
      if (mode === 'arrows') d = DIRS[b];
      else if (b === 'left') { hd = (hd + 3) % 4; path.push([x, y, hd]); return; }
      else if (b === 'right') { hd = (hd + 1) % 4; path.push([x, y, hd]); return; }
      else d = DIRS[HEAD[hd]];
      if (mode === 'arrows') hd = HEAD.indexOf(b);
      var nx = x + d[0], ny = y + d[1];
      if (nx < 0 || ny < 0 || nx >= g.w || ny >= g.h || g.walls[nx + ',' + ny]) { crashed = true; path.push([x, y, hd, 'bump']); return; }
      x = nx; y = ny; path.push([x, y, hd]);
      g.gems.forEach(function (p, i) { if (p[0] === x && p[1] === y) got[i] = 1; });
    }
    prog.forEach(step);
    var allGems = Object.keys(got).length === g.gems.length;
    var atGoal = x === g.goal[0] && y === g.goal[1];
    return { ok: !crashed && atGoal && allGems, path: path, crashed: crashed, atGoal: atGoal, gems: Object.keys(got).length, gemsTotal: g.gems.length };
  }
  function countBlocks(prog) { return prog.reduce(function (n, b) { return n + (typeof b === 'object' ? 1 + countBlocks(b.body) : 1); }, 0); }
  // Fewest blocks needed. Without loops: fewest moves. With loops: each straight run of 2+ moves is one repeat block
  // (repeat + its one move = 2 blocks), which is a simple, child-sized use of loops.
  function robotMinBlocks(grid, mode, loops) {
    var g = parseGrid(grid), best = null;
    var gemIdx = {}; g.gems.forEach(function (p, i) { gemIdx[p[0] + ',' + p[1]] = i; });
    var full = (1 << g.gems.length) - 1;
    // state: x,y,heading,mask,runLen(0,1,2+ means current straight run length bucket)
    // cost model: arrows: each move costs 1; with loops a run of k>=2 costs 2 total.
    // turns: turn costs 1; forward costs 1; with loops a run of k>=2 forwards costs 2.
    var start = { x: g.start[0], y: g.start[1], hd: 1, m: 0, run: 0, lastDir: -1 };
    var dist = {}, queue = [[0, start]];
    function key(s) { return s.x + ',' + s.y + ',' + s.hd + ',' + s.m + ',' + s.run + ',' + s.lastDir; }
    dist[key(start)] = 0;
    while (queue.length) {
      queue.sort(function (a, b) { return a[0] - b[0]; });
      var cur = queue.shift(), c = cur[0], s = cur[1];
      if (dist[key(s)] < c) continue;
      if (s.x === g.goal[0] && s.y === g.goal[1] && s.m === full) { best = c; break; }
      var moves = [];
      if (mode === 'arrows') {
        [0, 1, 2, 3].forEach(function (d) { moves.push({ kind: 'move', d: d }); });
      } else {
        moves.push({ kind: 'move', d: s.hd }); moves.push({ kind: 'turn', hd: (s.hd + 3) % 4 }); moves.push({ kind: 'turn', hd: (s.hd + 1) % 4 });
      }
      moves.forEach(function (mv) {
        var ns, cost;
        if (mv.kind === 'turn') { ns = { x: s.x, y: s.y, hd: mv.hd, m: s.m, run: 0, lastDir: -1 }; cost = 1; }
        else {
          var dd = DIRS[HEAD[mv.d]], nx = s.x + dd[0], ny = s.y + dd[1];
          if (nx < 0 || ny < 0 || nx >= g.w || ny >= g.h || g.walls[nx + ',' + ny]) return;
          var m = s.m; if ((nx + ',' + ny) in gemIdx) m |= 1 << gemIdx[nx + ',' + ny];
          var same = s.lastDir === mv.d;
          var run = same ? Math.min(2, s.run + 1) : 1;
          cost = loops ? (same ? (s.run === 1 ? 1 : 0) : 1) : 1;
          ns = { x: nx, y: ny, hd: mode === 'arrows' ? mv.d : s.hd, m: m, run: run, lastDir: mv.d };
        }
        var k = key(ns), nc = c + cost;
        if (dist[k] == null || nc < dist[k]) { dist[k] = nc; queue.push([nc, ns]); }
      });
    }
    return best;
  }

  // ---------- AI trainer (nearest neighbour) ----------
  function knnPredict(train, f) {
    var best = null, bd = Infinity;
    train.forEach(function (t) {
      var d = 0; for (var i = 0; i < f.length; i++) d += (t.f[i] - f[i]) * (t.f[i] - f[i]);
      if (d < bd) { bd = d; best = t; }
    });
    return best ? best.label : -1;
  }

  // ---------- Shop helpers ----------
  function subsetSums(prices) {
    var sums = { 0: 1 };
    prices.forEach(function (p) { Object.keys(sums).map(Number).forEach(function (s) { sums[Math.round((s + p) * 100) / 100] = 1; }); });
    return sums;
  }

  // ---------- Dates ----------
  function dayKey(d) { d = d || new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function parseDay(k) { var p = k.split('-'); return new Date(+p[0], +p[1] - 1, +p[2], 12); }
  function addDays(k, n) { var d = parseDay(k); d.setDate(d.getDate() + n); return dayKey(d); }
  function daysBetween(a, b) { return Math.round((parseDay(b) - parseDay(a)) / 864e5); }
  function weekStart(k, firstDay) { var d = parseDay(k); var back = (d.getDay() - (firstDay || 0) + 7) % 7; return addDays(k, -back); }

  // ---------- Spaced review (Leitner boxes) ----------
  var BOX_DAYS = [0, 1, 3, 7, 14, 30];
  // review item: { ref: 'maths-1-04#2', box: 1, due: 'YYYY-MM-DD', misses: n, skill: 'maths.addsub' }
  function reviewMiss(list, ref, skill, today) {
    var it = list.filter(function (r) { return r.ref === ref; })[0];
    if (!it) { it = { ref: ref, box: 1, due: addDays(today, 1), misses: 0, skill: skill }; list.push(it); }
    it.box = 1; it.due = addDays(today, 1); it.misses = (it.misses || 0) + 1;
    return list;
  }
  function reviewHit(list, ref, today) {
    list.forEach(function (it) { if (it.ref === ref) { it.box = Math.min(5, it.box + 1); it.due = addDays(today, BOX_DAYS[it.box]); } });
    return list.filter(function (it) { return it.box < 5; }); // mastered after box 4 is passed
  }
  function reviewDue(list, today, max) {
    return list.filter(function (it) { return it.due <= today; })
      .sort(function (a, b) { return a.due < b.due ? -1 : a.due > b.due ? 1 : (b.misses || 0) - (a.misses || 0); })
      .slice(0, max == null ? 99 : max);
  }

  // ---------- Daily plan ----------
  // progress: { pos: { maths: 12, ... } (index into the module track), done: { lessonId: stars } }
  // A module track is band 1 lessons, then band 2, then band 3. pos counts lessons done on the track.
  // settings.days: array of weekday numbers (0 Sun..6 Sat) that are school days. settings.load: 1..3 module lessons a day.
  function isSchoolDay(k, days) { return (days || [1, 2, 3, 4, 5]).indexOf(parseDay(k).getDay()) >= 0; }
  function planDay(opts) {
    // opts: { today, days, load, pos, totals: { maths: 90, ... }, history: { 'YYYY-MM-DD': ['maths', ...] }, focus: [] , reviewCount }
    var today = opts.today, load = opts.load || 2;
    if (!isSchoolDay(today, opts.days)) return { school: false, lessons: [], why: true, review: 0 };
    // the last day of the school week is a review day: one fewer new lesson, longer review
    var days = (opts.days || [1, 2, 3, 4, 5]).slice().sort();
    var dow = parseDay(today).getDay();
    var reviewDay = dow === lastSchoolDay(days);
    var n = Math.max(1, load - (reviewDay && (opts.reviewCount || 0) >= 3 ? 1 : 0));
    // count how often each module was taught in the last 14 days
    var recent = {}; LESSON_MODULES.forEach(function (m) { recent[m] = 0; });
    Object.keys(opts.history || {}).forEach(function (d) {
      if (d < today && daysBetween(d, today) <= 14) (opts.history[d] || []).forEach(function (m) { if (m in recent) recent[m]++; });
    });
    var yesterday = [];
    Object.keys(opts.history || {}).filter(function (d) { return d < today; }).sort().slice(-1).forEach(function (d) { yesterday = opts.history[d] || []; });
    var focus = opts.focus || [];
    var avail = LESSON_MODULES.filter(function (m) { return (opts.pos[m] || 0) < (opts.totals[m] || 0) && (opts.off || []).indexOf(m) < 0; });
    var ranked = avail.map(function (m, i) {
      // daily-core modules (reading, maths) count half, so they come about twice as often as the others
      var score = recent[m] * ((opts.core || CORE_MODULES).indexOf(m) >= 0 ? 5 : 10) + (yesterday.indexOf(m) >= 0 ? 6 : 0) - (focus.indexOf(m) >= 0 ? 8 : 0) + i * 0.01;
      // a little steady variety: shift by the day number so equal modules take turns
      score += ((hashStr(today + m) % 7) / 10);
      return { m: m, s: score };
    }).sort(function (a, b) { return a.s - b.s; });
    // pair a "thinking" module with a "doing" module where possible
    var think = { english: 1, maths: 1, arabic: 1, physics: 1, chemistry: 1, biology: 1, earth: 1, coding: 1, ai: 1 };
    var picked = [];
    ranked.forEach(function (r) {
      if (picked.length >= n) return;
      if (picked.length === 1 && n === 2 && ranked.length > 2) {
        var a = !!think[picked[0]], b = !!think[r.m];
        if (a === b && ranked.some(function (x) { return picked.indexOf(x.m) < 0 && x.m !== r.m && !!think[x.m] !== a && x.s - r.s < 6; })) return;
      }
      picked.push(r.m);
    });
    if (picked.length < n) ranked.forEach(function (r) { if (picked.length < n && picked.indexOf(r.m) < 0) picked.push(r.m); });
    return { school: true, lessons: picked, why: true, reviewDay: reviewDay, review: reviewDay ? 8 : 3 };
  }
  function lastSchoolDay(days) {
    // the latest weekday in the school week, treating the week as starting the day after the longest gap
    var s = days.slice().sort(function (a, b) { return a - b; });
    if (!s.length) return -1;
    var bestGap = -1, end = s[s.length - 1];
    for (var i = 0; i < s.length; i++) { var a = s[i], b = s[(i + 1) % s.length]; var gap = (b - a + 7) % 7 || 7; if (gap > bestGap) { bestGap = gap; end = a; } }
    return end;
  }
  function hashStr(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }

  // ---------- Placement ----------
  // Short day-one check per area. Start at the age band; two right moves up a band, a miss moves down.
  var PLACEMENT = {
    maths: {
      1: [{ q: 'How many apples? 🍎🍎🍎🍎🍎🍎🍎', a: '7', c: ['6', '7', '8'] }, { q: 'What is 4 + 3?', a: '7', c: ['6', '7', '8'] }, { q: 'Which number comes after 15?', a: '16', c: ['14', '16', '51'] }],
      2: [{ q: 'What is 36 + 25?', a: '61', c: ['51', '61', '511'] }, { q: 'What is 4 × 5?', a: '20', c: ['9', '20', '45'] }, { q: 'What is half of 18?', a: '9', c: ['8', '9', '36'] }],
      3: [{ q: 'What is 7 × 8?', a: '56', c: ['48', '54', '56'] }, { q: 'Which is bigger?', a: '0.5', c: ['0.5', '0.35', '0.09'] }, { q: 'What is 3/4 of 20?', a: '15', c: ['5', '12', '15'] }]
    },
    science: {
      1: [{ q: 'Which one is living? 🌳 🪨 🧸', a: '🌳 tree', c: ['🌳 tree', '🪨 rock', '🧸 teddy'] }, { q: 'What do plants need to grow?', a: '💧 water and ☀️ light', c: ['💧 water and ☀️ light', '🍭 sweets', '📺 TV'] }],
      2: [{ q: 'What does a magnet pull?', a: '📎 a steel paperclip', c: ['📎 a steel paperclip', '🪵 a wooden block', '🧻 paper'] }, { q: 'Ice turning into water is called…', a: 'melting', c: ['melting', 'freezing', 'boiling'] }],
      3: [{ q: 'Which material lets electricity flow?', a: 'copper', c: ['copper', 'plastic', 'rubber'] }, { q: 'Why do we get day and night?', a: 'The Earth spins', c: ['The Earth spins', 'The Sun switches off', 'Clouds cover the Sun'] }]
    },
    money: {
      1: [{ q: 'Which is worth more?', a: '{m:10}', c: ['{m:10}', '{m:5}', '{m:1}'] }, { q: 'You have {m:5}. A ball costs {m:3}. Can you buy it?', a: 'Yes', c: ['Yes', 'No'] }],
      2: [{ q: 'You pay {m:10} for something that costs {m:7}. What change?', a: '{m:3}', c: ['{m:3}', '{m:7}', '{m:17}'] }, { q: 'Which is a need?', a: '🍞 food', c: ['🍞 food', '🎮 a game', '🍬 sweets'] }],
      3: [{ q: 'You save {m:5} a week. How many weeks to save {m:40}?', a: '8', c: ['5', '8', '35'] }, { q: 'A bank pays interest. That means…', a: 'it adds a little money to your savings', c: ['it adds a little money to your savings', 'it takes your money away', 'it prints money'] }]
    },
    logic: {
      1: [{ q: 'What comes next? 🔴🔵🔴🔵🔴…', a: '🔵', c: ['🔴', '🔵', '🟢'] }, { q: 'To brush teeth, what do you do first?', a: 'Put toothpaste on the brush', c: ['Rinse your mouth', 'Put toothpaste on the brush', 'Put the brush away'] }],
      2: [{ q: 'Repeat 3 times: step forward. How many steps?', a: '3', c: ['1', '3', '6'] }, { q: 'IF it is raining, THEN take… ', a: '☂️ an umbrella', c: ['☂️ an umbrella', '🕶️ sunglasses', '🪁 a kite'] }],
      3: [{ q: 'In binary, 1 0 1 is which number?', a: '5', c: ['3', '5', '101'] }, { q: 'A computer learns to spot cats from…', a: 'lots of example pictures', c: ['lots of example pictures', 'magic', 'one photo'] }]
    }
  };
  PLACEMENT.reading = {
    1: [{ q: 'Which word says cat? 🐱', a: 'cat', c: ['cat', 'cot', 'cut'] }, { q: 'Which word rhymes with hat?', a: 'mat', c: ['mat', 'hot', 'hen'] }],
    2: [{ q: 'Which word is spelt right?', a: 'because', c: ['becos', 'because', 'becuase'] }, { q: 'The cat sat on the mat. Where did the cat sit?', a: 'on the mat', c: ['on the mat', 'on the bed', 'in a box'] }],
    3: [{ q: 'Which word means very big?', a: 'enormous', c: ['enormous', 'tiny', 'quick'] }, { q: 'Which is a verb (a doing word)?', a: 'jumped', c: ['jumped', 'happy', 'table'] }]
  };
  var PLACEMENT_AREAS = { reading: ['english'], maths: ['maths'], science: ['physics', 'chemistry', 'biology', 'earth'], money: ['money'], logic: ['coding', 'ai'] };
  // results: { area: [ {band, right} ...] } -> start band per area
  function placementBand(age, answers) {
    var b = bandForAge(age);
    if (!answers || !answers.length) return b;
    var atBand = answers.filter(function (a) { return a.band === b; });
    var right = atBand.filter(function (a) { return a.right; }).length;
    var tried = atBand.length;
    var up = answers.filter(function (a) { return a.band === b + 1; });
    var down = answers.filter(function (a) { return a.band === b - 1; });
    if (tried && right === tried && up.length && up.every(function (a) { return a.right; })) return Math.min(3, b + 1);
    if (tried && right === 0) return down.length && down.every(function (a) { return !a.right; }) ? Math.max(1, b - 1) : Math.max(1, b - 1);
    return b;
  }
  // Which question to ask next in an area, given answers so far. Returns { band, idx } or null when done.
  function placementNext(age, answers, area) {
    var b = bandForAge(age), qs = PLACEMENT[area];
    var at = answers.filter(function (a) { return a.band === b; });
    if (at.length < Math.min(2, qs[b].length)) return { band: b, idx: at.length };
    var right = at.filter(function (a) { return a.right; }).length;
    if (right === at.length && b < 3 && !answers.some(function (a) { return a.band === b + 1; })) return { band: b + 1, idx: 0 };
    if (right === 0 && b > 1 && !answers.some(function (a) { return a.band === b - 1; })) return { band: b - 1, idx: 0 };
    return null;
  }

  // ---------- Stars ----------
  function starsFor(mistakes, items) { var r = mistakes / Math.max(1, items); return r <= 0.15 ? 3 : r <= 0.5 ? 2 : 1; }

  // ---------- Backup codes ----------
  function fnv(s) { var h = 0x811c9dc5; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return ('0000000' + h.toString(16)).slice(-8); }
  function toB64(str) { if (typeof Buffer !== 'undefined') return Buffer.from(str, 'utf8').toString('base64'); return btoa(unescape(encodeURIComponent(str))); }
  function fromB64(b) { if (typeof Buffer !== 'undefined') return Buffer.from(b, 'base64').toString('utf8'); return decodeURIComponent(escape(atob(b))); }
  function encodeBackup(state) {
    var json = JSON.stringify(state);
    return 'CM1-' + fnv(json) + '-' + toB64(json).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function decodeBackup(code) {
    if (typeof code !== 'string') return { ok: false, why: 'empty' };
    code = code.replace(/\s+/g, '');
    var m = /^CM1-([0-9a-f]{8})-([A-Za-z0-9_-]+)$/.exec(code);
    if (!m) return { ok: false, why: 'shape' };
    var b = m[2].replace(/-/g, '+').replace(/_/g, '/'); while (b.length % 4) b += '=';
    var json; try { json = fromB64(b); } catch (e) { return { ok: false, why: 'decode' }; }
    if (fnv(json) !== m[1]) return { ok: false, why: 'checksum' };
    var obj; try { obj = JSON.parse(json); } catch (e) { return { ok: false, why: 'json' }; }
    if (!obj || typeof obj !== 'object' || !obj.profile || typeof obj.profile.name !== 'string') return { ok: false, why: 'content' };
    return { ok: true, state: obj };
  }

  var CM = {
    MODULES: MODULES, LESSON_MODULES: LESSON_MODULES, CAST: CAST, SKILLS: SKILLS, BANDS: BANDS, moduleById: moduleById, bandForAge: bandForAge,
    CURRENCIES: CURRENCIES, money: money, denominations: denominations, canMake: canMake, nice: nice,
    fillText: fillText, speechText: speechText, SHAPE_NAMES: SHAPE_NAMES,
    SIMS: SIMS, simDefaults: simDefaults, simOut: simOut, goalMet: goalMet, goalReachable: goalReachable, goalKeysOk: goalKeysOk,
    MOON: MOON, CITY_OFFSET: CITY_OFFSET, INDICATOR: INDICATOR, MELT: MELT, SOLUBLE: SOLUBLE, FLOATS: FLOATS, CONDUCTORS: CONDUCTORS, MAGNETIC: MAGNETIC,
    parseGrid: parseGrid, runRobot: runRobot, robotMinBlocks: robotMinBlocks, countBlocks: countBlocks,
    knnPredict: knnPredict, subsetSums: subsetSums,
    dayKey: dayKey, parseDay: parseDay, addDays: addDays, daysBetween: daysBetween, weekStart: weekStart,
    reviewMiss: reviewMiss, reviewHit: reviewHit, reviewDue: reviewDue, BOX_DAYS: BOX_DAYS,
    isSchoolDay: isSchoolDay, planDay: planDay, lastSchoolDay: lastSchoolDay, hashStr: hashStr,
    CORE_MODULES: CORE_MODULES, uaeGrade: uaeGrade,
    PLACEMENT: PLACEMENT, PLACEMENT_AREAS: PLACEMENT_AREAS, placementBand: placementBand, placementNext: placementNext,
    starsFor: starsFor, encodeBackup: encodeBackup, decodeBackup: decodeBackup
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = CM; else root.CM = CM;
})(this);
