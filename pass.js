/* Family Pass: one pass unlocks the full version of Curious Minds and Little Knights Chess on this device.
   Shared, self-contained file: the same copy goes into both apps (curious-minds/pass.js and Chess/src/pass.js).
   - No child data: the pass is an unlock code signed by us. The app checks the signature on the device.
   - Both apps live on the same web address, so a code entered in one app unlocks the other on that device.
   - CONFIG.enforce = false keeps everything open (today). Grown-ups can preview the locks with ?fp=preview
     on the web address, and turn the preview off with ?fp=off. */
(function () {
  'use strict';
  var CONFIG = {
    enforce: false,          // switch to true on launch day: Plus parts then need a pass
    salesOpen: false,        // switch to true once the Paddle checkout is approved
    checkout: { month: '', year: '', life: '' },   // Paddle checkout links, one per plan
    prices: { month: 'US$3.99 a month', year: 'US$29.99 a year', life: 'US$49 once (founding families)' },
    site: 'https://accb28102025-bot.github.io/curious-minds/family-pass/',
    refreshUrl: '',          // later: the unlock service that renews monthly and yearly codes
    publicKey: { kty: 'EC', crv: 'P-256', x: '3iSsF5KMimg2GuKXT7P_rlfK59PRWmrQNvJigf1dU9A', y: 'HWHJ9rvdLXy-iOqfeJA9kNIWKQH6R0rJTksma2k_z2w' }
  };
  var KEY = 'familyPass.v1', PREVIEW = 'familyPass.preview', DAY = 864e5;
  var PLAN_NAME = { month: 'Monthly', year: 'Yearly', life: 'Lifetime' };

  function store(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); } catch (e) {} }
  function read(k) { try { var v = localStorage.getItem(k); return v && v.charAt(0) === '{' ? JSON.parse(v) : v; } catch (e) { return null; } }

  // ?fp=preview / ?fp=off on the address turns the local preview of the locks on or off
  try { var q = /[?&]fp=(preview|off)\b/.exec(location.search); if (q) store(PREVIEW, q[1] === 'preview' ? '1' : null); } catch (e) {}

  function previewing() { return read(PREVIEW) === '1'; }
  function enforced() { return CONFIG.enforce || previewing(); }
  function current() {
    var s = read(KEY);
    if (!s || typeof s !== 'object' || !s.code) return null;
    if (s.x && s.x * DAY + DAY <= Date.now()) return null;   // expired (codes run to the end of their last day)
    return s;
  }
  function has() { return !!current(); }
  function locked() { return enforced() && !has(); }

  // ---- codes: FP1.<payload>.<signature>, both base64url; payload = {v, id, p: month|year|life, x: expiry day (0 = never), d: issue day}
  function b64uToBytes(s) {
    s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '=';
    var bin = atob(s), out = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out;
  }
  function clean(code) { return String(code || '').replace(/\s+/g, ''); }
  function parse(code) {
    var parts = clean(code).split('.');
    if (parts.length !== 3 || parts[0] !== 'FP1') return null;
    try { var p = JSON.parse(new TextDecoder().decode(b64uToBytes(parts[1]))); return p && p.v === 1 && PLAN_NAME[p.p] ? { payload: parts[1], sig: parts[2], data: p } : null; } catch (e) { return null; }
  }
  var keyP = null;
  function pubKey() {
    if (!keyP) keyP = crypto.subtle.importKey('jwk', CONFIG.publicKey, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    return keyP;
  }
  function verify(code) {
    var c = parse(code);
    if (!c) return Promise.resolve({ ok: false, why: 'That does not look like a Family Pass code. Check that the whole code was copied.' });
    if (!window.crypto || !crypto.subtle) return Promise.resolve({ ok: false, why: 'This browser cannot check codes. Open the app from its web address (https) and try again.' });
    return pubKey().then(function (k) {
      return crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, k, b64uToBytes(c.sig), new TextEncoder().encode(c.payload));
    }).then(function (good) {
      if (!good) return { ok: false, why: 'That code is not valid. Check that the whole code was copied.' };
      if (c.data.x && c.data.x * DAY + DAY <= Date.now()) return { ok: false, why: 'That code has expired. Use the newest code from your email.' };
      return { ok: true, data: c.data };
    }, function () { return { ok: false, why: 'The code could not be checked on this device.' }; });
  }
  function redeem(code) {
    return verify(code).then(function (r) {
      if (r.ok) { store(KEY, { code: clean(code), id: r.data.id, p: r.data.p, x: r.data.x, at: Date.now() }); fire(); }
      return r;
    });
  }
  function forget() { store(KEY, null); fire(); }
  // re-check the saved code once per start, so a hand-edited value cannot unlock anything
  (function recheck() {
    var s = read(KEY); if (!s || typeof s !== 'object' || !s.code) return;
    verify(s.code).then(function (r) { if (!r.ok && !/browser|device/.test(r.why || '')) { store(KEY, null); fire(); } else maybeRefresh(s); });
  })();
  function maybeRefresh(s) {
    if (!CONFIG.refreshUrl || !s.x || s.x * DAY - Date.now() > 10 * DAY || !navigator.onLine) return;
    fetch(CONFIG.refreshUrl + '?id=' + encodeURIComponent(s.id)).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { if (j && j.code) redeem(j.code); }).catch(function () {});
  }
  var listeners = [];
  function onChange(fn) { listeners.push(fn); }
  function fire() { listeners.forEach(function (f) { try { f(has()); } catch (e) {} }); }

  // ---- screens -------------------------------------------------------------------------------------------
  var css = '.fp-veil{position:fixed;inset:0;z-index:9999;background:rgba(20,24,40,.55);display:flex;align-items:center;justify-content:center;padding:16px;-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px)}' +
    '.fp-box{background:#fff;color:#1f2433;border-radius:24px;max-width:460px;width:100%;max-height:92vh;overflow:auto;padding:24px 22px;box-shadow:0 20px 60px rgba(0,0,0,.3);font-family:inherit;text-align:center}' +
    '.fp-box h2{margin:6px 0 8px;font-size:24px;line-height:1.2}.fp-box p{margin:6px 0;line-height:1.45}.fp-mute{color:#5d6478;font-size:14px}' +
    '.fp-art{font-size:56px;line-height:1}.fp-row{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:16px}' +
    '.fp-btn{font:inherit;font-weight:800;font-size:17px;border:0;border-radius:16px;padding:12px 20px;min-height:50px;cursor:pointer;background:#eef1f7;color:#1f2433}' +
    '.fp-btn.go{background:linear-gradient(#ffb02e,#f08c00);color:#fff;box-shadow:0 4px 0 #c86f00}.fp-btn.ok{background:linear-gradient(#34c38f,#16a36a);color:#fff;box-shadow:0 4px 0 #0e7f52}' +
    '.fp-btn:disabled{opacity:.5;cursor:default}.fp-x{float:right;background:none;border:0;font-size:26px;line-height:1;cursor:pointer;color:#5d6478;padding:0 4px}' +
    '.fp-keys{display:grid;grid-template-columns:repeat(3,64px);gap:10px;justify-content:center;margin:14px 0 6px}.fp-keys button{font:inherit;font-size:26px;font-weight:800;height:64px;border-radius:16px;border:2px solid #dfe4ee;background:#f7f9fc;cursor:pointer;color:#1f2433}' +
    '.fp-said{font-size:20px;font-weight:800;margin:8px 0}.fp-got{letter-spacing:10px;font-size:26px;font-weight:800;min-height:34px}' +
    '.fp-plans{text-align:left;margin:14px 0;display:grid;gap:8px}.fp-plan{display:flex;align-items:center;gap:10px;border:2px solid #e6eaf2;border-radius:16px;padding:10px 12px}.fp-plan b{flex:1}' +
    '.fp-plan a{font-weight:800;text-decoration:none;background:#16a36a;color:#fff;border-radius:12px;padding:8px 12px;white-space:nowrap}' +
    '.fp-list{text-align:left;margin:10px 0 0;padding-left:20px;line-height:1.5}.fp-code{width:100%;box-sizing:border-box;font:13px/1.4 monospace;border:2px solid #dfe4ee;border-radius:12px;padding:10px;margin-top:8px;min-height:70px;resize:vertical;color:#1f2433;background:#fff}' +
    '.fp-msg{min-height:22px;font-weight:700;margin-top:8px}.fp-msg.bad{color:#c0392b}.fp-msg.good{color:#11845b}.fp-links{margin-top:14px;font-size:13px}.fp-links a{color:#2f5ea8;margin:0 6px}' +
    '.fp-badge{display:inline-flex;align-items:center;gap:4px;font-size:12px;font-weight:800;background:#fff3d6;color:#9a5b00;border-radius:999px;padding:2px 8px;vertical-align:middle}' +
    '.fp-card{text-align:left}.fp-card .fp-code{min-height:56px}';
  function addCss() { if (document.getElementById('fp-css')) return; var s = document.createElement('style'); s.id = 'fp-css'; s.textContent = css; document.head.appendChild(s); }
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { if (k === 'text') e.textContent = attrs[k]; else if (k === 'html') e.innerHTML = attrs[k]; else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), attrs[k]); else e.setAttribute(k, attrs[k]); });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  var veil = null;
  function close() { if (veil) { veil.remove(); veil = null; } }
  function show(kids) {
    addCss(); close();
    var box = el('div', { class: 'fp-box', role: 'dialog', 'aria-modal': 'true' }, kids);
    veil = el('div', { class: 'fp-veil' }, [box]);
    veil.addEventListener('click', function (e) { if (e.target === veil) close(); });
    document.body.appendChild(veil);
    return box;
  }
  window.addEventListener('hashchange', close); window.addEventListener('popstate', close);
  var NUMW = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];

  // Grown-ups check: tap three numbers written as words (young children cannot read them yet).
  function gate(onPass, onCancel) {
    var want = [], got = [];
    while (want.length < 3) { var n = 1 + Math.floor(Math.random() * 9); if (want.indexOf(n) < 0) want.push(n); }
    var said = el('div', { class: 'fp-said', text: want.map(function (n) { return NUMW[n]; }).join(', ') });
    var shown = el('div', { class: 'fp-got', text: '' });
    var keys = el('div', { class: 'fp-keys' });
    [1, 2, 3, 4, 5, 6, 7, 8, 9].sort(function () { return Math.random() - 0.5; }).forEach(function (n) {
      keys.appendChild(el('button', { text: String(n), 'aria-label': String(n), onclick: function () {
        got.push(n); shown.textContent = got.join('');
        if (got.length === want.length) {
          if (got.join() === want.join()) { close(); onPass(); }
          else setTimeout(function () { gate(onPass, onCancel); }, 350);
        }
      } }));
    });
    show([el('button', { class: 'fp-x', 'aria-label': 'Close', text: '×', onclick: function () { close(); if (onCancel) onCancel(); } }),
      el('div', { class: 'fp-art', text: '🔐' }), el('h2', { text: 'For grown-ups' }),
      el('p', { class: 'fp-mute', text: 'Tap these numbers in order:' }), said, shown, keys]);
  }

  // The parent's page: what the pass includes, prices, buy links, and the place to type a code.
  function parentPanel(after) {
    var msg = el('div', { class: 'fp-msg' }), area = el('textarea', { class: 'fp-code', placeholder: 'Paste your Family Pass code here', 'aria-label': 'Family Pass code' });
    var s = current();
    var plans = el('div', { class: 'fp-plans' });
    ['month', 'year', 'life'].forEach(function (p) {
      var link = CONFIG.salesOpen && CONFIG.checkout[p] ? el('a', { href: CONFIG.checkout[p], target: '_blank', rel: 'noopener', text: 'Buy' }) : null;
      plans.appendChild(el('div', { class: 'fp-plan' }, [el('b', { text: PLAN_NAME[p] }), el('span', { text: CONFIG.prices[p] }), link]));
    });
    var unlock = el('button', { class: 'fp-btn ok', text: 'Unlock', onclick: function () {
      unlock.disabled = true; msg.className = 'fp-msg'; msg.textContent = 'Checking…';
      redeem(area.value).then(function (r) {
        unlock.disabled = false;
        if (!r.ok) { msg.className = 'fp-msg bad'; msg.textContent = r.why; return; }
        msg.className = 'fp-msg good'; msg.textContent = 'Unlocked! Thank you for supporting Curious Minds.';
        setTimeout(function () { close(); if (after) after(true); }, 1200);
      });
    } });
    show([el('button', { class: 'fp-x', 'aria-label': 'Close', text: '×', onclick: function () { close(); if (after) after(has()); } }),
      el('div', { class: 'fp-art', text: '🌟' }), el('h2', { text: 'Family Pass' }),
      s ? el('p', { class: 'fp-msg good', text: 'This device has the ' + PLAN_NAME[s.p] + ' pass' + (s.x ? ', valid until ' + new Date(s.x * DAY).toLocaleDateString() : '') + '.' }) : null,
      el('p', { text: 'One pass unlocks everything in Curious Minds and Little Knights Chess, for every child in your family.' }),
      el('ul', { class: 'fp-list' }, [el('li', { text: 'All lessons in every Curious Minds module and the full Music Studio' }), el('li', { text: 'Every land in Little Knights, the Think-Ahead Tower, all games and unlimited puzzles' }),
        el('li', { text: 'No ads, ever. We collect nothing about your child.' })]),
      plans,
      CONFIG.salesOpen ? el('p', { class: 'fp-mute', text: 'After paying you get a code by email. Paste it below on each of your family’s devices.' }) : el('p', { class: 'fp-mute', text: 'The Family Pass is not on sale yet. If you already have a code, paste it below.' }),
      area, el('div', { class: 'fp-row' }, [unlock]), msg,
      el('div', { class: 'fp-links' }, [el('a', { href: CONFIG.site, target: '_blank', rel: 'noopener', text: 'About the pass' }), el('a', { href: CONFIG.site + 'privacy.html', target: '_blank', rel: 'noopener', text: 'Privacy' }),
        el('a', { href: CONFIG.site + 'terms.html', target: '_blank', rel: 'noopener', text: 'Terms' }), el('a', { href: CONFIG.site + 'refunds.html', target: '_blank', rel: 'noopener', text: 'Refunds' })])]);
  }

  // What a child sees when they tap a Plus part. opts: { what: 'name of the part', say: fn(text), done: fn(unlocked) }
  function lockScreen(opts) {
    opts = opts || {};
    var line = 'This part is in the Family Pass. Ask a grown-up to unlock it!';
    if (opts.say) try { opts.say(line); } catch (e) {}
    show([el('div', { class: 'fp-art', text: '⭐' }), el('h2', { text: opts.what || 'Family Pass' }),
      el('p', { text: 'This part is in the Family Pass. Ask a grown-up to unlock it!' }),
      el('div', { class: 'fp-row' }, [el('button', { class: 'fp-btn', text: 'OK', onclick: function () { close(); if (opts.done) opts.done(false); } }),
        el('button', { class: 'fp-btn go', text: 'Grown-ups', onclick: function () { gate(function () { parentPanel(opts.done); }, function () { if (opts.done) opts.done(false); }); } })])]);
  }
  // Runs fn now if the part is open, otherwise shows the lock screen (and runs fn after a successful unlock).
  function guard(what, fn, say) { if (!locked()) return fn(); lockScreen({ what: what, say: say, done: function (ok) { if (ok && !locked()) fn(); } }); }

  // A card for the apps' grown-up settings (already behind their own grown-ups check). Empty while the pass is not in use.
  function settingsCard() {
    if (!enforced() && !has()) return null;
    addCss();
    var s = current();
    var card = el('div', { class: 'fp-card' }, [el('h3', { text: '🌟 Family Pass' + (previewing() && !CONFIG.enforce ? ' (preview)' : '') }),
      el('p', { text: s ? 'Unlocked: ' + PLAN_NAME[s.p] + ' pass' + (s.x ? ', valid until ' + new Date(s.x * DAY).toLocaleDateString() : '') + '.' : 'Not unlocked on this device. The free version stays free.' }),
      el('div', { class: 'fp-row', style: 'justify-content:flex-start' }, [el('button', { class: 'fp-btn go', text: s ? 'Pass details' : 'Get or enter a pass', onclick: function () { parentPanel(function () { location.reload(); }); } }),
        s ? el('button', { class: 'fp-btn', text: 'Remove from this device', onclick: function () { if (confirm('Remove the Family Pass from this device? You can enter the code again later.')) { forget(); location.reload(); } } }) : null])]);
    return card;
  }
  function badge() { addCss(); return '<span class="fp-badge">⭐ Pass</span>'; }

  window.FamilyPass = { CONFIG: CONFIG, has: has, locked: locked, enforced: enforced, previewing: previewing, current: current, verify: verify, redeem: redeem, forget: forget,
    onChange: onChange, gate: gate, parentPanel: parentPanel, lockScreen: lockScreen, guard: guard, settingsCard: settingsCard, badge: badge, close: close };
})();
