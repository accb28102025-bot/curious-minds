/* Curious Minds – daily routines (window.CMR): pure data and question makers, no DOM, so they run in Node tests too.
   Each routine is a short, evidence-backed daily habit taken from the UAE KG1–Grade 3 benchmark (Teaching Methods sheet):
   - Morning check-in ........ Responsive Classroom morning meeting, CASEL social and emotional learning
   - Quick Facts ............. number sense routines (subitising, ten frames, bonds) and retrieval practice for fact fluency
   - Sounds and Words ........ systematic synthetic phonics review, high-frequency (Dolch) words, explicit Tier 2 vocabulary
   - Move break .............. Finnish model short lessons with movement breaks, PE and self-regulation
   Each ladder has levels tied to the measurable end-of-year benchmarks (Benchmarks sheet), so Grown-ups can see
   "on track" by UAE grade. Questions use the same formats as lesson practice (choice, number), so the activity engine plays them. */
(function (root) {
  'use strict';

  function rnd(rand) { return rand || Math.random; }
  function ri(a, b, rand) { return a + Math.floor(rnd(rand)() * (b - a + 1)); }
  function pick(a, rand) { return a[Math.floor(rnd(rand)() * a.length)]; }
  function shuffle(a, rand) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd(rand)() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function others(list, not, n, rand) { return shuffle(list.filter(function (x) { return not.indexOf(x) < 0; }), rand).slice(0, n); }

  // ---------------- Morning check-in
  var MOODS = [
    { id: 'happy', em: '😄', t: 'Happy', reply: 'I am so glad you feel happy, {name}! Let\'s use that sunshine for learning.' },
    { id: 'excited', em: '🤩', t: 'Excited', reply: 'Excited is a great learning feeling! Let\'s go!' },
    { id: 'calm', em: '😌', t: 'Calm', reply: 'Calm and ready. That is the perfect way to start.' },
    { id: 'tired', em: '😴', t: 'Tired', reply: 'Thank you for telling me. Let\'s stretch first, and we will take it gently today.' },
    { id: 'worried', em: '😟', t: 'Worried', reply: 'It is OK to feel worried. Take a slow breath with me. You can tell a grown-up what is on your mind.' },
    { id: 'sad', em: '😢', t: 'Sad', reply: 'I am sorry you feel sad. Feelings come and go. A hug or a chat with a grown-up can help.' },
    { id: 'angry', em: '😠', t: 'Cross', reply: 'Feeling cross is OK. Let\'s breathe out slowly together: in through the nose, out like blowing a candle.' }
  ];
  var WONDERS = [
    'What is one thing you are looking forward to today?', 'Who made you smile this week?', 'If you could be any animal today, which would you be?',
    'What is something you are getting better at?', 'What would you like to learn about next?', 'What is one kind thing you could do today?',
    'What did you dream about, or what would you like to dream about?', 'What is your favourite sound?', 'Which food would you like to cook one day?',
    'If you made a new invention, what would it do?', 'Where in the world would you like to visit?', 'What makes a good friend?'
  ];

  // ---------------- Quick Facts (maths fluency ladder)
  // grade: the UAE grade by whose end the level is expected (Benchmarks sheet)
  var FACT_LEVELS = [
    { n: 1, name: 'Seeing amounts to 5', grade: 'KG1', bench: 'Subitise to 5 (UK EYFS early learning goal)', secs: 6 },
    { n: 2, name: 'Number bonds to 5', grade: 'KG1', bench: 'Recall number bonds to 5 (EYFS ELG Number)', secs: 6 },
    { n: 3, name: 'Number bonds to 10', grade: 'KG2', bench: 'Bonds to 10; add and take away within 5 fluently (CCSS K.OA.5)', secs: 6 },
    { n: 4, name: 'Doubles to 10 + 10', grade: 'KG2', bench: 'Double facts (EYFS ELG; Singapore P1)', secs: 6 },
    { n: 5, name: 'Adding and taking away within 10', grade: 'Grade 1', bench: 'Add and subtract within 10 fluently (CCSS 1.OA.6; NIPUN Class 1)', secs: 5 },
    { n: 6, name: 'Adding and taking away within 20', grade: 'Grade 2', bench: 'All sums of two one-digit numbers from memory (CCSS 2.OA.2; UK Y2 facts to 20)', secs: 5 },
    { n: 7, name: '×2, ×5 and ×10 tables', grade: 'Grade 2', bench: '×2, ×5, ×10 recalled (England Year 2)', secs: 6 },
    { n: 8, name: '×3, ×4 and ×8 tables', grade: 'Grade 3', bench: '×3, ×4, ×8 recalled (England Year 3)', secs: 6 },
    { n: 9, name: 'All tables to 12 × 12', grade: 'Grade 4', bench: 'All products to 12 × 12 in 6 seconds each (England Multiplication Tables Check; CCSS 3.OA.7 to 10 × 10)', secs: 6 }
  ];
  function dots(n) { return new Array(n + 1).join('🔵'); }
  function factQuestion(level, rand) {
    var a, b, q;
    switch (level) {
      case 1:
        a = ri(1, 5, rand);
        var ch = [a].concat(others([1, 2, 3, 4, 5, 6], [a], 2, rand));
        return { type: 'choice', q: 'How many dots? Look, don\'t count!', pic: dots(a), choices: ch.map(function (x) { return x === a ? { t: String(x), ok: true } : { t: String(x), why: 'Look again: there are ' + a + '. Try to see the shape of ' + a + ' at once.' }; }), key: 'see' + a };
      case 2:
        a = ri(0, 5, rand);
        return { type: 'number', q: a + ' + ? = 5', answer: 5 - a, explain: a + ' and ' + (5 - a) + ' make 5. Show it on one hand!', key: 'b5-' + a };
      case 3:
        a = ri(0, 10, rand);
        return { type: 'number', q: a + ' + ? = 10', answer: 10 - a, explain: a + ' and ' + (10 - a) + ' make 10. Think of a ten frame.', key: 'b10-' + a };
      case 4:
        a = ri(1, 10, rand);
        return { type: 'number', q: 'Double ' + a + ' = ?', answer: a * 2, explain: 'Double ' + a + ' is ' + a + ' + ' + a + ' = ' + (a * 2) + '.', key: 'd' + a };
      case 5:
        if (rnd(rand)() < 0.5) { a = ri(0, 10, rand); b = ri(0, 10 - a, rand); return { type: 'number', q: a + ' + ' + b + ' = ?', answer: a + b, explain: a + ' + ' + b + ' = ' + (a + b) + '. Start at the bigger number and count on.', key: 'a' + a + '+' + b }; }
        a = ri(1, 10, rand); b = ri(0, a, rand); return { type: 'number', q: a + ' − ' + b + ' = ?', answer: a - b, explain: a + ' − ' + b + ' = ' + (a - b) + '. Think: ' + b + ' + ? = ' + a + '.', key: 's' + a + '-' + b };
      case 6:
        if (rnd(rand)() < 0.5) { a = ri(2, 9, rand); b = ri(2, 9, rand); return { type: 'number', q: a + ' + ' + b + ' = ?', answer: a + b, explain: a + ' + ' + b + ' = ' + (a + b) + '. Make 10 first, then add the rest.', key: 'a' + a + '+' + b }; }
        a = ri(11, 20, rand); b = ri(2, 9, rand); return { type: 'number', q: a + ' − ' + b + ' = ?', answer: a - b, explain: a + ' − ' + b + ' = ' + (a - b) + '. Take away to get to 10 first.', key: 's' + a + '-' + b };
      case 7: a = pick([2, 5, 10], rand); b = ri(1, 12, rand); break;
      case 8: a = pick([3, 4, 8], rand); b = ri(1, 12, rand); break;
      default: a = ri(2, 12, rand); b = ri(2, 12, rand);
    }
    if (rnd(rand)() < 0.5) { var t = a; a = b; b = t; }
    q = a + ' × ' + b + ' = ?';
    return { type: 'number', q: q, answer: a * b, explain: a + ' × ' + b + ' = ' + (a * b) + '.', key: 'm' + Math.min(a, b) + 'x' + Math.max(a, b) };
  }
  function factStart(age) { return age <= 4 ? 1 : age === 5 ? 3 : age === 6 ? 5 : age === 7 ? 6 : age === 8 ? 7 : age === 9 ? 8 : 9; }

  // ---------------- Sounds and Words (literacy ladder)
  var SOUNDS = {
    s: [['🐍', 'snake'], ['☀️', 'sun'], ['🧦', 'sock']], a: [['🐜', 'ant'], ['🍎', 'apple'], ['🐊', 'alligator']], t: [['🐯', 'tiger'], ['🍅', 'tomato'], ['⛺', 'tent']],
    p: [['🐷', 'pig'], ['🍕', 'pizza'], ['🐧', 'penguin']], i: [['🐛', 'insect'], ['🦎', 'iguana'], ['🧊', 'igloo']], n: [['👃', 'nose'], ['🔩', 'nut'], ['🥅', 'net']],
    m: [['🐒', 'monkey'], ['🌙', 'moon'], ['🥭', 'mango']], d: [['🐶', 'dog'], ['🦆', 'duck'], ['🥁', 'drum']], g: [['🐐', 'goat'], ['🍇', 'grapes'], ['🎸', 'guitar']],
    o: [['🐙', 'octopus'], ['🍊', 'orange'], ['🦦', 'otter']], c: [['🐱', 'cat'], ['🥕', 'carrot'], ['🐄', 'cow']], k: [['🪁', 'kite'], ['🦘', 'kangaroo'], ['🔑', 'key']],
    e: [['🥚', 'egg'], ['🐘', 'elephant'], ['✉️', 'envelope']], u: [['☂️', 'umbrella'], ['⬆️', 'up'], ['🦄', 'unicorn']], r: [['🐇', 'rabbit'], ['🌈', 'rainbow'], ['🚀', 'rocket']],
    h: [['🐴', 'horse'], ['🎩', 'hat'], ['🏠', 'house']], b: [['🐻', 'bear'], ['⚽', 'ball'], ['🍌', 'banana']], f: [['🐟', 'fish'], ['🦊', 'fox'], ['🐸', 'frog']],
    l: [['🦁', 'lion'], ['🍋', 'lemon'], ['🍭', 'lolly']], w: [['🐳', 'whale'], ['🍉', 'watermelon'], ['🌊', 'wave']], j: [['🧃', 'juice'], ['🕹️', 'joystick'], ['🧥', 'jacket']],
    v: [['🚐', 'van'], ['🎻', 'violin'], ['🌋', 'volcano']], y: [['🪀', 'yo-yo'], ['🧶', 'yarn'], ['🛥️', 'yacht']], z: [['🦓', 'zebra'], ['0️⃣', 'zero'], ['🤐', 'zip']]
  };
  // the first word of each sound must really start with that sound (u: umbrella, up; i: insect; o: octopus)
  var SOUND_ORDER = ['s', 'a', 't', 'p', 'i', 'n', 'm', 'd', 'g', 'o', 'c', 'k', 'e', 'u', 'r', 'h', 'b', 'f', 'l', 'j', 'v', 'w', 'y', 'z'];
  var CVC = [['cat', '🐱'], ['dog', '🐶'], ['hat', '🎩'], ['sun', '☀️'], ['pig', '🐷'], ['bus', '🚌'], ['bed', '🛏️'], ['cup', '🥤'], ['fox', '🦊'], ['hen', '🐔'],
    ['net', '🥅'], ['pen', '🖊️'], ['map', '🗺️'], ['log', '🪵'], ['bat', '🦇'], ['box', '📦'], ['bug', '🐛'], ['rat', '🐀'], ['web', '🕸️'], ['van', '🚐'], ['jet', '✈️'], ['pin', '📌']];
  var DIGRAPH = [['ship', '🚢'], ['fish', '🐟'], ['shell', '🐚'], ['chick', '🐥'], ['chips', '🍟'], ['ring', '💍'], ['duck', '🦆'], ['sock', '🧦'], ['frog', '🐸'], ['star', '⭐'], ['crab', '🦀'],
    ['drum', '🥁'], ['tent', '⛺'], ['flag', '🚩'], ['clock', '🕰️'], ['snail', '🐌'], ['plant', '🪴'], ['bath', '🛁'], ['thumb', '👍'], ['lunch', '🥪'], ['truck', '🚚'], ['swim', '🏊']];
  var VOWELTEAM = [['rain', '🌧️'], ['train', '🚂'], ['tree', '🌳'], ['bee', '🐝'], ['sheep', '🐑'], ['night', '🌃'], ['light', '💡'], ['boat', '⛵'], ['goat', '🐐'], ['coat', '🧥'], ['moon', '🌙'],
    ['spoon', '🥄'], ['book', '📖'], ['car', '🚗'], ['shark', '🦈'], ['corn', '🌽'], ['fork', '🍴'], ['cow', '🐄'], ['owl', '🦉'], ['coin', '🪙'], ['boy', '👦'], ['teeth', '🦷'], ['queen', '👸'], ['snow', '❄️']];
  var DOLCH = {
    preprimer: 'a and away big blue can come down find for funny go help here I in is it jump little look make me my not one play red run said see the three to two up we where yellow you'.split(' '),
    primer: 'all am are at ate be black brown but came did do eat four get good have he into like must new no now on our out please pretty ran ride saw say she so soon that there they this too under want was well went what white who will with yes'.split(' '),
    first: 'after again an any as ask by could every fly from give going had has her him his how just know let live may of old once open over put round some stop take thank them then think walk were when'.split(' '),
    second: 'always around because been before best both buy call cold does don\'t fast first five found gave goes green its made many off or pull read right sing sit sleep tell their these those upon us use very wash which why wish work would write your'.split(' ')
  };
  // Tier 2 words: useful in many subjects, met in books more than in talk (Beck, McKeown and Kucan; NELI)
  var VOCAB = [
    ['enormous', 'very, very big', ['very small', 'very fast']], ['tiny', 'very small', ['very loud', 'very old']], ['furious', 'very angry', ['very sleepy', 'very happy']],
    ['delighted', 'very pleased', ['very cross', 'very cold']], ['exhausted', 'very tired', ['very hungry', 'very brave']], ['ancient', 'very old', ['brand new', 'very shiny']],
    ['brave', 'not scared to do something hard', ['very lazy', 'very noisy']], ['curious', 'wanting to find out', ['wanting to sleep', 'feeling bored']], ['gigantic', 'huge', ['thin', 'quiet']],
    ['whisper', 'talk very quietly', ['shout loudly', 'sing a song']], ['gather', 'bring things together', ['throw things away', 'break things']], ['observe', 'watch carefully', ['close your eyes', 'run away']],
    ['predict', 'say what you think will happen', ['forget what happened', 'tidy up']], ['compare', 'see how things are the same and different', ['paint something', 'count to ten']],
    ['fragile', 'easy to break', ['very heavy', 'very sticky']], ['generous', 'happy to share and give', ['keeping everything', 'running fast']], ['cautious', 'careful', ['careless', 'noisy']],
    ['scorching', 'very hot', ['freezing cold', 'wet']], ['shimmer', 'shine with a soft, wavy light', ['go very dark', 'make a loud bang']], ['journey', 'a trip from one place to another', ['a kind of food', 'a short nap']],
    ['decide', 'make up your mind', ['change clothes', 'fall asleep']], ['nervous', 'a bit worried', ['very proud', 'very full']], ['rapid', 'very quick', ['very slow', 'very wide']],
    ['vanish', 'disappear', ['appear', 'grow']], ['create', 'make something new', ['break something', 'find something old']], ['examine', 'look at very closely', ['ignore', 'hide']],
    ['peculiar', 'strange or unusual', ['normal', 'tasty']], ['solitary', 'alone', ['in a big crowd', 'upside down']], ['abundant', 'lots and lots', ['hardly any', 'just one']],
    ['reluctant', 'not wanting to do something', ['very keen', 'very sleepy']], ['triumph', 'a great win', ['a sad loss', 'a quiet walk']], ['frequently', 'often', ['never', 'once']],
    ['admire', 'think something is wonderful', ['dislike', 'forget']], ['investigate', 'find out by looking and testing', ['guess without looking', 'give up']], ['ascend', 'go up', ['go down', 'go round']],
    ['descend', 'go down', ['go up', 'stand still']], ['patient', 'able to wait calmly', ['in a big hurry', 'very loud']], ['ordinary', 'normal, not special', ['magic', 'very rare']]
  ];
  var WORD_LEVELS = [
    { n: 1, name: 'Letter sounds', grade: 'KG1', bench: 'Knows the sound for each letter (England Reception phonics; CCSS RF.K.3a)' },
    { n: 2, name: 'Blending three-sound words', grade: 'KG1', bench: 'Blends 8 of 10 spoken and written CVC words (KG1 phonological awareness outcome)' },
    { n: 3, name: 'First tricky words (Dolch pre-primer 40)', grade: 'KG2', bench: 'Reads 80% of Dolch pre-primer words on sight by end of KG2' },
    { n: 4, name: 'Digraphs and blends (sh, ch, th, ng, st, fr…)', grade: 'KG2', bench: 'Phonics Screening Check standard: 31 of 40 words (England Year 1 = UAE KG2)' },
    { n: 5, name: 'More tricky words (Dolch primer 52)', grade: 'KG2', bench: 'Reads 80% of Dolch primer words on sight by end of KG2' },
    { n: 6, name: 'Vowel teams (ai, ee, igh, oa, oo, ar, or, ow, oi)', grade: 'Grade 1', bench: 'Reads vowel teams and alternatives (England Year 2; CCSS RF.1.3c)' },
    { n: 7, name: 'Grade 1 words (Dolch first grade 41)', grade: 'Grade 1', bench: 'Reads 90% of Dolch first-grade words on sight' },
    { n: 8, name: 'Grade 2 words (Dolch second grade 46)', grade: 'Grade 2', bench: 'Reads Dolch second-grade words; about 100 words a minute by end of Grade 2 (Hasbrouck and Tindal)' },
    { n: 9, name: 'Word power (Tier 2 vocabulary)', grade: 'Grade 3', bench: 'Knows meanings of rich book words; supports PIRLS-style comprehension' }
  ];
  function wordStart(age) { return age <= 4 ? 1 : age === 5 ? 2 : age === 6 ? 4 : age === 7 ? 6 : age === 8 ? 8 : 9; }
  function pictureWord(list, rand) {
    var w = pick(list, rand), ch = [w].concat(others(list, [w], 2, rand));
    return { type: 'choice', q: 'Read the word. Which picture is it?', pic: w[0].length ? w[0] : '', big: w[0], choices: ch.map(function (x) { return x === w ? { t: x[1], ok: true, why: 'Yes! ' + w[0] + '.' } : { t: x[1], why: 'That picture is ' + x[0] + '. Sound out the word again, one sound at a time.' }; }), word: w[0], key: 'w-' + w[0] };
  }
  function wordQuestion(level, rand) {
    var w, ch;
    if (level === 1) {
      var g = pick(SOUND_ORDER, rand), right = SOUNDS[g][0];
      var wrong = others(SOUND_ORDER, [g], 2, rand).map(function (x) { return SOUNDS[x][0]; });
      ch = [right].concat(wrong);
      return { type: 'choice', q: 'Which picture starts with this sound?', pic: g, big: g,
        choices: ch.map(function (x) { return x === right ? { t: x[0], ok: true, why: 'Yes! ' + x[1] + ' starts with ' + g + '.' } : { t: x[0], why: x[1] + ' does not start with ' + g + '. Say each word slowly and listen to the first sound.' }; }), key: 'l-' + g };
    }
    if (level === 2) return pictureWord(CVC, rand);
    if (level === 4) return pictureWord(DIGRAPH, rand);
    if (level === 6) return pictureWord(VOWELTEAM, rand);
    var list = level === 3 ? DOLCH.preprimer : level === 5 ? DOLCH.primer : level === 7 ? DOLCH.first : level === 8 ? DOLCH.second : null;
    if (list) {
      w = pick(list, rand); ch = [w].concat(others(list, [w], 3, rand));
      return { type: 'choice', q: 'Listen, then tap the word you hear. 🔊', hear: 'Find the word: ' + w + '.', choices: ch.map(function (x) { return x === w ? { t: x, ok: true, why: 'Yes! That word is ' + w + '.' } : { t: x, why: 'That word is ' + x + '. Listen again and look at the first letter.' }; }), key: 'd-' + w };
    }
    var v = pick(VOCAB, rand);
    ch = [v[1]].concat(v[2]);
    return { type: 'choice', q: 'What does “' + v[0] + '” mean?', choices: ch.map(function (x) { return x === v[1] ? { t: x, ok: true, why: v[0] + ' means ' + v[1] + '.' } : { t: x, why: 'Not quite. ' + v[0] + ' means ' + v[1] + '. Try to use it in a sentence today!' }; }), key: 'v-' + v[0] };
  }

  // ---------------- Levels move with the child (mastery: most right, at a good pace)
  // runs: [{ level, right, n, ms }] most recent last. Up after two strong runs in a row; down after a weak run.
  function nextLevel(level, runs, max, secs) {
    var r = (runs || []).filter(function (x) { return x.level === level; }).slice(-2);
    var last = r[r.length - 1];
    if (!last) return level;
    var strong = function (x) { return x.right >= x.n - 1 && x.ms / Math.max(1, x.n) <= secs * 1000; };
    if (r.length === 2 && strong(r[0]) && strong(r[1])) return Math.min(max, level + 1);
    if (last.right <= Math.floor(last.n / 3)) return Math.max(1, level - 1);
    return level;
  }
  // expected level by the END of a UAE grade
  function expectedLevel(levels, grade) {
    var order = ['KG1', 'KG2', 'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4'], gi = order.indexOf(grade);
    if (gi < 0) gi = grade === 'Pre-KG' ? -1 : order.length - 1;
    var best = 0; levels.forEach(function (l) { if (order.indexOf(l.grade) <= gi) best = Math.max(best, l.n); });
    return best;
  }

  // ---------------- Move breaks
  var MOVES = [
    { em: '🐸', t: 'Frog jumps', how: 'Squat down low, then leap up like a frog. Do 8 big jumps.', secs: 40, kind: 'animal' },
    { em: '🦩', t: 'Flamingo balance', how: 'Stand on one leg like a flamingo. Count to 10, then swap legs.', secs: 40, kind: 'balance' },
    { em: '🌳', t: 'Tree pose', how: 'Stand tall, put one foot on your other leg, and stretch your arms up like branches. Sway gently in the wind.', secs: 40, kind: 'yoga' },
    { em: '🐻', t: 'Bear walk', how: 'Hands and feet on the floor, bottom up high. Walk like a bear across the room and back.', secs: 40, kind: 'animal' },
    { em: '⭐', t: 'Star jumps', how: 'Jump your arms and legs out wide like a star, then back together. Do 10.', secs: 35, kind: 'cardio' },
    { em: '🐪', t: 'Camel walk', how: 'Walk slowly with long steps and a proud head, like a camel crossing the desert dunes.', secs: 35, kind: 'animal' },
    { em: '❌', t: 'Cross-crawl', how: 'Touch your right hand to your left knee, then your left hand to your right knee. 10 times each side.', secs: 40, kind: 'cross' },
    { em: '🐱', t: 'Cat and cow stretch', how: 'On hands and knees, round your back up like a cat, then let it dip like a cow. Breathe slowly. 5 times.', secs: 40, kind: 'yoga' },
    { em: '🦀', t: 'Crab walk', how: 'Sit, put your hands behind you, lift your tummy and walk sideways like a crab on the beach.', secs: 40, kind: 'animal' },
    { em: '🏃', t: 'Running on the spot', how: 'Run on the spot, fast feet! Then slow… then fast again!', secs: 30, kind: 'cardio' },
    { em: '🦅', t: 'Falcon wings', how: 'Stretch your arms out like falcon wings. Make 10 big slow circles forwards, then 10 backwards.', secs: 40, kind: 'stretch' },
    { em: '🧘', t: 'Mountain and breathe', how: 'Stand tall and still like a mountain. Breathe in for 4, out for 4. Do it 4 times.', secs: 40, kind: 'calm' },
    { em: '🐒', t: 'Monkey reach', how: 'Reach up high with one hand to pick a banana, then the other. 10 reaches. Now touch your toes!', secs: 35, kind: 'stretch' },
    { em: '🦘', t: 'Kangaroo hops', how: 'Feet together, hop forwards 5 times, then backwards 5 times.', secs: 35, kind: 'animal' },
    { em: '🪞', t: 'Mirror me', how: 'Ask a grown-up to make slow moves. Copy them like a mirror. Then you lead!', secs: 45, kind: 'partner' },
    { em: '🧊', t: 'Freeze dance', how: 'Dance to a song in your head. When the grown-up says FREEZE, stop like a statue!', secs: 45, kind: 'dance' },
    { em: '🐍', t: 'Snake stretch', how: 'Lie on your tummy, hands under your shoulders, and gently lift your head and chest. Hiss like a snake. 3 times.', secs: 35, kind: 'yoga' },
    { em: '⚖️', t: 'Tightrope walk', how: 'Walk heel to toe along a straight line, arms out for balance. Walk back without wobbling.', secs: 40, kind: 'balance' },
    { em: '🌀', t: 'Body twist', how: 'Feet still, gently twist your body to look behind you on one side, then the other. 8 twists.', secs: 30, kind: 'stretch' },
    { em: '🎈', t: 'Balloon breaths', how: 'Hands on your tummy. Breathe in and blow your tummy up like a balloon, then slowly let it down. 5 times.', secs: 35, kind: 'calm' },
    { em: '🐧', t: 'Penguin waddle', how: 'Keep your arms by your sides and waddle like a penguin. Slide on your tummy… just pretend!', secs: 30, kind: 'animal' },
    { em: '🥋', t: 'Slow-motion karate', how: 'Do 5 slow punches and 5 slow kicks, as slowly as you can, with a strong steady body.', secs: 40, kind: 'balance' },
    { em: '🦶', t: 'Toe and heel', how: 'Rise up on your toes, then rock back on your heels. 10 times, slow and steady.', secs: 30, kind: 'balance' },
    { em: '🌊', t: 'Ocean arms', how: 'Make waves with your arms: small waves, big waves, a giant storm wave, then a calm sea.', secs: 35, kind: 'stretch' }
  ];

  function moveFor(dayKey, i) { var h = 0, s = dayKey + ':' + (i || 0); for (var k = 0; k < s.length; k++) h = (h * 31 + s.charCodeAt(k)) >>> 0; return MOVES[h % MOVES.length]; }

  // How the app teaches: the blend of methods (from the benchmark's Teaching Methods sheet) and where each lives in the app.
  var METHODS = [
    { m: 'Systematic synthetic phonics', where: 'Reading and Writing lessons (ages 4–6) and the daily Sounds and Words', dose: '5–10 min daily plus 2 lessons a week', ev: 'EEF Toolkit: phonics +5 months; England Reading Framework 2023', pri: 'Core' },
    { m: 'Decodable reading and fluency', where: 'Sounds and Words word ladders; read-aloud home activities', dose: 'Daily', ev: 'National Reading Panel 2000; Hasbrouck and Tindal fluency norms', pri: 'Core' },
    { m: 'Dialogic reading and read-aloud', where: 'Every lesson opens with a character story read aloud; home activities ask "talk about it" questions', dose: 'Every lesson', ev: 'What Works Clearinghouse: positive effects on oral language', pri: 'Core' },
    { m: 'Explicit vocabulary (Tier 2 words)', where: 'Word power level of Sounds and Words; vocabulary lessons', dose: '5 min daily', ev: 'Beck and McKeown; NELI trials (EEF)', pri: 'Core' },
    { m: 'Concrete → pictorial → abstract', where: 'Maths activities: ten frames, number lines, base-ten blocks, bar models, coins', dose: 'Every maths lesson', ev: 'Singapore maths; EEF maths guidance', pri: 'Core' },
    { m: 'Number sense routines and fact fluency', where: 'Quick Facts: subitising, bonds, doubles, tables, with levels tied to benchmarks', dose: '2–3 min daily', ev: 'EYFS ELG; CCSS fluency standards; England MTC', pri: 'Core' },
    { m: 'Retrieval and spaced practice', where: 'Warm-up and Practice: missed questions return after 1, 3, 7 and 14 days', dose: '5 min daily', ev: 'EEF; Rosenshine principle 1 and 9; Dunlosky et al. 2013', pri: 'Core' },
    { m: 'Explicit instruction (I do, we do, you do)', where: 'Lesson flow: story and goal (I do), guided hands-on with hints (we do), practice (you do)', dose: 'Every lesson', ev: 'Rosenshine\'s Principles of Instruction', pri: 'Core' },
    { m: 'Guided inquiry (5E)', where: 'Science simulations: predict, test, explain; the daily "why?" question and Try it', dose: '2–3 lessons a week', ev: 'NGSS practices; EEF science guidance', pri: 'Core' },
    { m: 'Guided play and game-based learning', where: 'Sorting, matching, picking and building activities; Music Studio games', dose: 'Every lesson', ev: 'Weisberg, Hirsh-Pasek et al.: guided play beats free play for learning goals', pri: 'Core (KG)' },
    { m: 'Montessori practical life', where: 'Practical Life module and its home activities: real tools, real tasks, self-correcting steps', dose: '1–2 a week', ev: 'Lillard et al. 2017 Montessori trial', pri: 'Strong' },
    { m: 'Project-based learning and units of inquiry', where: 'Project of the week: a driving question, a step each day, a show-and-tell', dose: '1 project a week', ev: 'IB PYP units of inquiry; PBL meta-analyses', pri: 'Strong' },
    { m: 'Metacognition (plan, monitor, review)', where: 'Each lesson starts with "Today: goal" and ends with "How did that feel?"; tricky lessons come back sooner', dose: 'Every lesson', ev: 'EEF: metacognition +7 months', pri: 'Core' },
    { m: 'Formative assessment', where: 'Every answer gets instant, specific feedback; weak spots and weekly report for grown-ups', dose: 'Every lesson', ev: 'Black and Wiliam; EEF feedback +6 months', pri: 'Core' },
    { m: 'Social and emotional learning (CASEL 5)', where: 'Morning check-in, Feelings and Friends module, breathing activities', dose: 'Daily check-in plus 1 lesson a week', ev: 'Durlak et al. 2011: +11 percentile points', pri: 'Core' },
    { m: 'Movement breaks and active learning', where: 'Move break between lessons; PE-style home activities', dose: '1 minute between lessons', ev: 'Finnish short lessons with breaks; EEF physical activity', pri: 'Optional' },
    { m: 'Computational thinking: unplugged to blocks; AI4K12', where: 'Logic and Coding robot puzzles; AI module training activities', dose: '1 a week', ev: 'UAE MoE AI curriculum 2025-26; AI4K12 five big ideas', pri: 'Core (UAE)' },
    { m: 'Vowelled-text Arabic decoding', where: 'Arabic module: letters with harakat, then short words', dose: '2 a week (plus school Arabic)', ev: 'UAE MoE KG Arabic guidelines 2025', pri: 'Core (UAE)' },
    { m: 'Parental engagement', where: 'A home activity with every lesson; weekly report to share', dose: 'Weekly', ev: 'EEF parental engagement +4 months', pri: 'Core' },
    { m: 'Universal Design for Learning', where: 'Everything is read aloud, shown with pictures and done by tapping; levels per module', dose: 'Always', ev: 'CAST UDL 3.0', pri: 'Strong' }
  ];

  var CMR = {
    MOODS: MOODS, WONDERS: WONDERS, FACT_LEVELS: FACT_LEVELS, WORD_LEVELS: WORD_LEVELS, MOVES: MOVES, METHODS: METHODS,
    SOUNDS: SOUNDS, SOUND_ORDER: SOUND_ORDER, CVC: CVC, DIGRAPH: DIGRAPH, VOWELTEAM: VOWELTEAM, DOLCH: DOLCH, VOCAB: VOCAB,
    factQuestion: factQuestion, factStart: factStart, wordQuestion: wordQuestion, wordStart: wordStart,
    nextLevel: nextLevel, expectedLevel: expectedLevel, moveFor: moveFor
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = CMR;
  root.CMR = CMR;
})(typeof window !== 'undefined' ? window : this);
