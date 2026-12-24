/* Shared celebrations for Curious Minds and Little Knights: paper confetti, a star burst and a big "Well done!" card.
   Celebrate.confetti(opts)   paper confetti from the top (opts.n pieces, opts.from = {x, y} for a burst from a point)
   Celebrate.big(title, sub)  a bouncing card in the middle of the screen with stars; returns a promise when it closes
   Respects "reduce motion": then only the card shows, without moving pieces. */
(function (root) {
  'use strict';
  var COLORS = ['#ff5c8a', '#ffd23f', '#4f8cff', '#2fbf71', '#b45cff', '#ff8a3d', '#1fa2c7'];
  var reduce = function () { try { return root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  var cv = null, ctx = null, parts = [], raf = 0;
  function canvas() {
    if (!cv) {
      cv = document.createElement('canvas'); cv.className = 'cel-canvas'; cv.setAttribute('aria-hidden', 'true');
      cv.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:9998';
      ctx = cv.getContext('2d');
    }
    if (!cv.parentNode) document.body.appendChild(cv);
    var d = Math.min(2, root.devicePixelRatio || 1);
    cv.width = innerWidth * d; cv.height = innerHeight * d; ctx.setTransform(d, 0, 0, d, 0, 0);
    return ctx;
  }
  function tick() {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    parts = parts.filter(function (p) { return p.life > 0 && p.y < innerHeight + 40; });
    parts.forEach(function (p) {
      p.vy += p.g; p.vx *= 0.99; p.vy *= 0.99; p.x += p.vx + Math.sin(p.t) * p.sway; p.y += p.vy; p.t += 0.08; p.r += p.vr; p.life--;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.globalAlpha = Math.min(1, p.life / 30); ctx.fillStyle = p.c;
      if (p.k === 0) { ctx.scale(1, Math.abs(Math.cos(p.t * 1.6))); ctx.fillRect(-p.s, -p.s * 0.6, p.s * 2, p.s * 1.2); }
      else if (p.k === 1) { ctx.beginPath(); ctx.arc(0, 0, p.s * 0.8, 0, Math.PI * 2); ctx.fill(); }
      else { star(p.s * 1.3); }
      ctx.restore();
    });
    if (parts.length) raf = requestAnimationFrame(tick); else { raf = 0; if (cv && cv.parentNode) cv.parentNode.removeChild(cv); }
  }
  function star(r) {
    ctx.beginPath();
    for (var i = 0; i < 10; i++) { var a = Math.PI / 5 * i - Math.PI / 2, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    ctx.closePath(); ctx.fill();
  }
  function confetti(o) {
    o = o || {};
    if (reduce() || !document.body) return;
    canvas();
    var n = o.n || 120, from = o.from;
    for (var i = 0; i < n; i++) {
      var p = { c: (o.colors || COLORS)[i % (o.colors || COLORS).length], s: 4 + Math.random() * 5, k: Math.random() < 0.6 ? 0 : Math.random() < 0.7 ? 1 : 2,
        r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3, t: Math.random() * 6, sway: 0.6 + Math.random(), g: 0.12 + Math.random() * 0.06, life: 160 + Math.random() * 80 };
      if (from) { var a = Math.random() * Math.PI * 2, sp = 4 + Math.random() * 9; p.x = from.x; p.y = from.y; p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp - 5; }
      else { p.x = Math.random() * innerWidth; p.y = -20 - Math.random() * innerHeight * 0.4; p.vx = (Math.random() - 0.5) * 2; p.vy = 2 + Math.random() * 3; }
      parts.push(p);
    }
    if (!raf) raf = requestAnimationFrame(tick);
  }
  var css = false;
  function addCss() {
    if (css) return; css = true;
    var s = document.createElement('style');
    s.textContent = '.cel-wrap{position:fixed;inset:0;display:grid;place-items:center;z-index:9997;background:rgba(20,24,48,.35);animation:celfade .25s ease-out}' +
      '.cel-card{position:relative;background:#fff;border-radius:28px;padding:26px 34px 22px;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.25);animation:celpop .55s cubic-bezier(.2,1.6,.4,1);max-width:86vw}' +
      '.cel-card h2{margin:6px 0 4px;font-size:clamp(26px,6vw,40px);color:#2a2f45}.cel-card p{margin:0;color:#5a6280;font-size:18px}' +
      '.cel-stars{font-size:46px;letter-spacing:6px;line-height:1}.cel-stars span{display:inline-block;animation:celstar .6s cubic-bezier(.2,1.8,.4,1) both}' +
      '.cel-stars span:nth-child(2){animation-delay:.15s;font-size:60px}.cel-stars span:nth-child(3){animation-delay:.3s}' +
      '.cel-ray{position:absolute;inset:-60px;z-index:-1;background:repeating-conic-gradient(from 0deg,rgba(255,210,63,.35) 0 10deg,transparent 10deg 20deg);border-radius:50%;animation:celspin 8s linear infinite;-webkit-mask:radial-gradient(circle,#000 30%,transparent 70%);mask:radial-gradient(circle,#000 30%,transparent 70%)}' +
      '@keyframes celfade{from{opacity:0}}@keyframes celpop{from{transform:scale(.3) rotate(-8deg);opacity:0}}@keyframes celstar{from{transform:scale(0) rotate(-90deg)}}@keyframes celspin{to{transform:rotate(360deg)}}' +
      '@media (prefers-reduced-motion:reduce){.cel-card,.cel-stars span,.cel-ray{animation:none}}';
    document.head.appendChild(s);
  }
  function big(title, sub, ms) {
    addCss();
    return new Promise(function (res) {
      var w = document.createElement('div'); w.className = 'cel-wrap'; w.setAttribute('role', 'status');
      w.innerHTML = '<div class="cel-card"><div class="cel-ray"></div><div class="cel-stars"><span>⭐</span><span>⭐</span><span>⭐</span></div><h2></h2><p></p></div>';
      w.querySelector('h2').textContent = title || 'Well done!'; w.querySelector('p').textContent = sub || '';
      var closed = false; function close() { if (closed) return; closed = true; w.remove(); res(); }
      w.addEventListener('click', close); document.body.appendChild(w);
      var r = w.querySelector('.cel-card').getBoundingClientRect();
      confetti({ n: 90, from: { x: r.left + r.width / 2, y: r.top + r.height / 2 } }); setTimeout(function () { confetti({ n: 80 }); }, 250);
      setTimeout(close, ms || 2600);
    });
  }
  root.Celebrate = { confetti: confetti, big: big };
})(typeof window !== 'undefined' ? window : this);
