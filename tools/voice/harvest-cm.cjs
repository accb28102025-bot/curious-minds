// Collects every fixed sentence Curious Minds speaks, with its speaker and a priority tier.
// Output: cm-lines.json = [{who, key, say, tier}], sorted by tier (gen.py records in this order).
// key = sentence as the app sees it with the child's name kept as {name}; say = what is recorded (name dropped).
const fs = require('fs'), path = require('path'), vm = require('vm');
const APP = process.argv[2] || '/home/user/curious-minds';
const ctxG = { console }; ctxG.window = ctxG; vm.createContext(ctxG);
vm.runInContext(fs.readFileSync(path.join(APP, 'core.js'), 'utf8'), ctxG);
const CM = ctxG.CM || ctxG.window.CM;
const BUDDIES = ['Kiki', 'Biscuit', 'Hops', 'Bao', 'Gigi', 'Ellie'];
const HOST = {}; CM.MODULES.forEach(m => { HOST[m.id] = m.host; });
const AR = /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]+(?:[\s،؟]+[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]+)*/g;
const SKIP = new Set(['uk', 'cbse', 'ib', 'uae', 'us', 'id', 'unit', 'skill', 'type', 'em', 'scene', 'pic', 'topic', 'time', 'module', 'band', 'tags', 'icon', 'color', 'label', 'name', 'title', 'materials', 'items', 't', 'pairs', 'img', 'cat', 'share']);
const split = t => (t.match(/[^.!?]+[.!?]*\s*/g) || [t]).map(s => s.trim()).filter(s => /[A-Za-z0-9]/.test(s));
const norm = t => t.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').split(/\s+/).join(' ').trim().toLowerCase();
const out = new Map();
function add(who, text, tier) {
  if (typeof text !== 'string' || !/[A-Za-z]/.test(text)) return;
  const variants = /\{buddy\}/.test(text) ? BUDDIES.map(b => text.replace(/\{buddy\}/g, b)) : [text];
  for (const v of variants) {
    const said = CM.speechText(v, { name: '{name}', buddy: 'Buddy', cur: 'AED' }).replace(AR, ' ');
    for (const s of split(said)) {
      if (/[{}<>=$`]/.test(s.replace(/\{name\}/g, ''))) continue;
      const rec = s.replace(/,?\s*\{name\}\s*([!?.,])/g, '$1').replace(/\{name\},?\s*/g, '').replace(/\s+([!?.,])/g, '$1').replace(/^\W+/, '').trim();
      if (!/[A-Za-z0-9]/.test(rec)) continue;
      const k = who + '|' + norm(s);
      const cur = out.get(k);
      if (!cur || cur.tier > tier) out.set(k, { who, key: s, say: rec, tier });
    }
  }
}
function walk(x, who, tier, key) {
  if (Array.isArray(x)) {
    if (key === 'story') { x.forEach(p => Array.isArray(p) && add(p[0] || who, p[1], tier)); return; }
    x.forEach(v => walk(v, who, tier, key));
  } else if (x && typeof x === 'object') {
    for (const [k, v] of Object.entries(x)) if (!SKIP.has(k)) walk(v, who, tier, k);
  } else if (typeof x === 'string' && !SKIP.has(key)) add(who, x, tier);
}
const dir = path.join(APP, 'content');
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json'))) {
  const d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  const base = f.replace('.json', '');
  if (/^why-/.test(base)) {
    const list = Array.isArray(d) ? d : (d.items || d.whys || d.days || Object.values(d).find(Array.isArray) || []);
    list.forEach((it, i) => walk(it, 'curio', i < 14 ? 1 : i < 60 ? 2 : 3));
  } else if (base === 'projects') {
    walk(d, 'curio', 2);
  } else {
    const m = base.replace(/-\d$/, ''), host = HOST[m] || 'curio';
    (d.lessons || []).forEach(l => { const n = +String(l.id).slice(-2); walk(l, host, n <= 3 ? 1 : n <= 10 ? 2 : 3); });
  }
}
// fixed lines in the app code: speak('...') / say('...') literals, spoken by the buddy unless a speaker is named
for (const f of ['app.js', 'activities.js', 'routines.js']) {
  const src = fs.readFileSync(path.join(APP, f), 'utf8');
  const re = /(?:speak|say)\(\s*'((?:[^'\\]|\\.)*)'\s*(?:,\s*'([a-z]+)')?\s*\)/g; let m;
  while ((m = re.exec(src))) add(m[2] || (f === 'app.js' ? 'buddy' : 'curio'), m[1].replace(/\\'/g, "'"), 0);
}
const lines = [...out.values()].sort((a, b) => a.tier - b.tier);
fs.writeFileSync(process.argv[3] || 'cm-lines.json', JSON.stringify(lines));
const by = {}; lines.forEach(l => { by[l.tier] = by[l.tier] || [0, 0]; by[l.tier][0]++; by[l.tier][1] += l.say.length; });
console.log('lines', lines.length, 'by tier [count, chars]', JSON.stringify(by));
