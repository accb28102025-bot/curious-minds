/* Curious Minds characters: original drawn faces (SVG) for the cast and the buddies.
   Every face blinks on its own, and its mouth moves while it talks (add class "talking").
   CMFaces.svg(key) -> SVG string, or '' for an unknown key (the app then shows the emoji). */
(function (root) {
  'use strict';
  var O = 'stroke="#2a2f45" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"';
  var INK = '#2a2f45';
  // eyes: x offset, y, size; lid colour = head colour so the blink looks natural
  function eyes(c, o) {
    o = o || {};
    var y = o.y || 50, dx = o.dx || 13, r = o.r || 6.5, lid = o.lid || c.head, white = o.white !== false;
    function one(x) {
      return (white ? '<ellipse cx="' + x + '" cy="' + y + '" rx="' + (r + 2.2) + '" ry="' + (r + 2.8) + '" fill="#fff" ' + O + '/>' : '') +
        '<circle cx="' + (x + 0.6) + '" cy="' + (y + 1) + '" r="' + r * 0.72 + '" fill="' + INK + '"/>' +
        '<circle cx="' + (x + 2.4) + '" cy="' + (y - 1.4) + '" r="' + r * 0.26 + '" fill="#fff"/>' +
        '<ellipse class="lid" cx="' + x + '" cy="' + y + '" rx="' + (r + 3.4) + '" ry="' + (r + 4) + '" fill="' + lid + '" style="transform-origin:' + x + 'px ' + (y - r - 4) + 'px;transform:scaleY(0)"/>';
    }
    return '<g class="eyes">' + one(50 - dx) + one(50 + dx) + '</g>';
  }
  // mouth: a smile at rest, an open mouth that opens and closes while talking
  function mouth(y, w, col) {
    y = y || 70; w = w || 8;
    return '<g class="mouth"><path class="m-shut" d="M' + (50 - w) + ' ' + y + 'q' + w + ' ' + (w * 0.8) + ' ' + w * 2 + ' 0" fill="none" ' + O + '/>' +
      '<g class="m-open" style="transform-origin:50px ' + y + 'px;transform:scaleY(0)"><ellipse cx="50" cy="' + (y + 2) + '" rx="' + w * 0.75 + '" ry="' + w * 0.7 + '" fill="#7a2638" ' + O + '/>' +
      '<ellipse cx="50" cy="' + (y + 5) + '" rx="' + w * 0.42 + '" ry="' + w * 0.25 + '" fill="' + (col || '#ff8fa3') + '"/></g></g>';
  }
  function beak(y, col, hook) {
    y = y || 62; col = col || '#ffb020';
    return '<g class="mouth"><path d="M42 ' + y + 'q8 -6 16 0' + (hook ? 'q-3 9 -8 11q-5 -2 -8 -11z' : 'l-8 8z') + '" fill="' + col + '" ' + O + '/>' +
      '<g class="m-open" style="transform-origin:50px ' + (y + 3) + 'px;transform:scaleY(0)"><path d="M44 ' + (y + 3) + 'q6 7 12 0" fill="#7a2638" ' + O + '/></g></g>';
  }
  function cheeks(y, col) { y = y || 64; return '<circle cx="27" cy="' + y + '" r="5" fill="' + (col || '#ff8fa3') + '" opacity=".5"/><circle cx="73" cy="' + y + '" r="5" fill="' + (col || '#ff8fa3') + '" opacity=".5"/>'; }
  function head(c, r) { return '<circle cx="50" cy="54" r="' + (r || 34) + '" fill="' + c.head + '" ' + O + '/>'; }
  function earsRound(c, col, inner) { return '<circle cx="22" cy="28" r="12" fill="' + (col || c.head) + '" ' + O + '/><circle cx="78" cy="28" r="12" fill="' + (col || c.head) + '" ' + O + '/><circle cx="22" cy="28" r="6" fill="' + (inner || c.alt) + '"/><circle cx="78" cy="28" r="6" fill="' + (inner || c.alt) + '"/>'; }
  function earsPointy(c, inner) { return '<path d="M20 42 22 8 46 26z" fill="' + c.head + '" ' + O + '/><path d="M80 42 78 8 54 26z" fill="' + c.head + '" ' + O + '/><path d="M26 32l1-14 9 8z" fill="' + (inner || c.alt) + '"/><path d="M74 32l-1-14-9 8z" fill="' + (inner || c.alt) + '"/>'; }
  function whiskers() { return '<path d="M10 62h16M12 70l14-4M90 62H74M88 70l-14-4" stroke="' + INK + '" stroke-width="1.5" stroke-linecap="round"/>'; }
  function nose(y, w) { y = y || 62; w = w || 5; return '<ellipse cx="50" cy="' + y + '" rx="' + w + '" ry="' + w * 0.72 + '" fill="' + INK + '"/>'; }
  var F = {
    pip: function () { var c = { head: '#2b3550' }; // penguin
      return head(c) + '<path d="M50 30c-14 0-24 9-24 22 0 15 11 24 24 24s24-9 24-24c0-13-10-22-24-22z" fill="#fff"/>' + eyes(c, { y: 48, dx: 11, lid: '#fff' }) + beak(60) + cheeks(62); },
    hoot: function () { var c = { head: '#b5733c' }; // owl professor
      return '<path d="M18 34 22 10 38 24zM82 34 78 10 62 24z" fill="' + c.head + '" ' + O + '/>' + head(c) +
        '<circle cx="37" cy="50" r="13" fill="#f6dcb8"/><circle cx="63" cy="50" r="13" fill="#f6dcb8"/>' + eyes(c, { y: 50, dx: 13, lid: '#f6dcb8' }) +
        '<circle cx="37" cy="50" r="12" fill="none" stroke="' + INK + '" stroke-width="2.4"/><circle cx="63" cy="50" r="12" fill="none" stroke="' + INK + '" stroke-width="2.4"/><path d="M49 49h2" ' + O + '/>' + beak(64, '#f2a33a'); },
    fizz: function () { var c = { head: '#6cc24a' }; // gecko
      return '<circle cx="30" cy="30" r="12" fill="' + c.head + '" ' + O + '/><circle cx="70" cy="30" r="12" fill="' + c.head + '" ' + O + '/>' +
        '<ellipse cx="50" cy="58" rx="38" ry="30" fill="' + c.head + '" ' + O + '/><circle cx="34" cy="74" r="3" fill="#4ea233"/><circle cx="66" cy="76" r="2.5" fill="#4ea233"/><circle cx="58" cy="40" r="2.5" fill="#4ea233"/>' +
        eyes(c, { y: 31, dx: 20, r: 6 }) + mouth(66, 13) + cheeks(62, '#c77dff'); },
    fern: function () { var c = { head: '#8bc48a' }; // turtle
      return '<path d="M14 80c4-20 20-30 36-30s32 10 36 30z" fill="#5e8f3a" ' + O + '/><path d="M30 70l8-10h24l8 10" fill="none" stroke="#3f6a25" stroke-width="2"/>' +
        '<ellipse cx="50" cy="48" rx="28" ry="26" fill="' + c.head + '" ' + O + '/>' + eyes(c, { y: 44, dx: 11, r: 5.5 }) + mouth(58, 7) + cheeks(54); },
    zara: function () { var c = { head: '#f28b30', alt: '#fff4e6' }; // fox
      return earsPointy(c) + head(c) + '<path d="M50 50c-12 0-22 8-24 20 8 8 16 11 24 11s16-3 24-11c-2-12-12-20-24-20z" fill="#fff4e6"/>' + eyes(c, { y: 48 }) + nose(62) + mouth(70, 6); },
    mo: function () { var c = { head: '#a8713f', alt: '#e8c39a' }; // bear
      return earsRound(c) + head(c) + '<ellipse cx="50" cy="68" rx="17" ry="13" fill="#e8c39a"/>' + eyes(c, { y: 50 }) + nose(63) + mouth(71, 6) + cheeks(64); },
    penny: function () { var c = { head: '#ffb3c7' }; // pig
      return '<path d="M20 36 24 12 42 26zM80 36 76 12 58 26z" fill="#ff9ab5" ' + O + '/>' + head(c) + eyes(c, { y: 46 }) +
        '<ellipse cx="50" cy="62" rx="13" ry="9" fill="#ff8fab" ' + O + '/><ellipse cx="45" cy="62" rx="2.4" ry="3.2" fill="#a23b5b"/><ellipse cx="55" cy="62" rx="2.4" ry="3.2" fill="#a23b5b"/>' + mouth(76, 6) + cheeks(66, '#ff6f91'); },
    bolt: function () { var c = { head: '#b9c3f5' }; // robot
      return '<path d="M50 20V8" ' + O + '/><circle class="antenna" cx="50" cy="7" r="4.5" fill="#ff5c8a" ' + O + '/>' +
        '<rect x="16" y="20" width="68" height="64" rx="18" fill="' + c.head + '" ' + O + '/><rect x="10" y="44" width="8" height="18" rx="3" fill="#8f9be0" ' + O + '/><rect x="82" y="44" width="8" height="18" rx="3" fill="#8f9be0" ' + O + '/>' +
        '<rect x="24" y="34" width="52" height="26" rx="10" fill="#1e2a5a"/>' +
        '<g class="eyes"><rect x="33" y="40" width="10" height="14" rx="5" fill="#6ff3ff"/><rect x="57" y="40" width="10" height="14" rx="5" fill="#6ff3ff"/>' +
        '<rect class="lid" x="31" y="38" width="38" height="18" fill="#1e2a5a" style="transform-origin:50px 38px;transform:scaleY(0)"/></g>' +
        '<g class="mouth"><rect class="m-shut" x="38" y="68" width="24" height="5" rx="2.5" fill="#3b4bd1"/><g class="m-open" style="transform-origin:50px 70px;transform:scaleY(0)"><rect x="36" y="66" width="28" height="10" rx="4" fill="#3b4bd1"/><path d="M42 66v10M50 66v10M58 66v10" stroke="#9fb0ff" stroke-width="1.5"/></g></g>'; },
    dot: function () { var c = { head: '#2a2f45' }; // ladybird
      return '<path d="M38 24 30 8M62 24 70 8" ' + O + ' fill="none"/><circle cx="30" cy="8" r="3.5" fill="' + INK + '"/><circle cx="70" cy="8" r="3.5" fill="' + INK + '"/>' +
        '<circle cx="50" cy="56" r="34" fill="#ef3e5b" ' + O + '/><circle cx="26" cy="64" r="5" fill="' + INK + '"/><circle cx="74" cy="64" r="5" fill="' + INK + '"/><circle cx="32" cy="80" r="3.5" fill="' + INK + '"/><circle cx="68" cy="80" r="3.5" fill="' + INK + '"/>' +
        '<ellipse cx="50" cy="44" rx="24" ry="20" fill="' + INK + '"/>' + eyes({ head: INK }, { y: 42, dx: 10, r: 5.5 }) + '<g style="--mc:#fff">' + mouth(54, 6, '#ff8fa3').replace('stroke="#2a2f45"', 'stroke="#fff"') + '</g>'; },
    daisy: function () { var c = { head: '#a9b0bd', alt: '#f1d4dc' }; // koala doctor
      return '<circle cx="18" cy="34" r="16" fill="' + c.head + '" ' + O + '/><circle cx="82" cy="34" r="16" fill="' + c.head + '" ' + O + '/><circle cx="18" cy="34" r="9" fill="#f1d4dc"/><circle cx="82" cy="34" r="9" fill="#f1d4dc"/>' +
        head(c) + '<path d="M24 30q26-14 52 0" fill="none" stroke="#e8edf5" stroke-width="5"/><circle cx="50" cy="24" r="7" fill="#dfe8f5" ' + O + '/><circle cx="50" cy="24" r="3" fill="#fff"/>' +
        eyes(c, { y: 50, dx: 14, r: 5.5 }) + '<ellipse cx="50" cy="62" rx="8" ry="10" fill="#3a3f55"/>' + mouth(76, 5) + cheeks(66); },
    sunny: function () { var c = { head: '#ffd84d' }; // chick
      return '<path d="M46 22q2-12 6-2q3-10 6 0" fill="#ffc21a" ' + O + '/>' + head(c) + eyes(c, { y: 50 }) + beak(60, '#ff8c1a') + cheeks(64, '#ff9f68'); },
    inky: function () { var c = { head: '#ff9a6b' }; // octopus
      var arms = ''; [22, 36, 50, 64, 78].forEach(function (x, i) { arms += '<path d="M' + x + ' 72q' + (i % 2 ? 6 : -6) + ' 14 ' + (i < 2 ? -6 : i > 2 ? 6 : 0) + ' 22" fill="none" stroke="' + c.head + '" stroke-width="9" stroke-linecap="round"/>'; });
      return arms + '<path d="M16 76c0-36 14-60 34-60s34 24 34 60z" fill="' + c.head + '" ' + O + '/><circle cx="34" cy="30" r="3" fill="#ffc2a6"/><circle cx="66" cy="26" r="2.4" fill="#ffc2a6"/>' + eyes(c, { y: 52 }) + mouth(67, 6) + cheeks(62, '#ff5c8a'); },
    jamal: function () { var c = { head: '#d9a86c' }; // camel
      return '<ellipse cx="22" cy="34" rx="6" ry="10" fill="' + c.head + '" ' + O + ' transform="rotate(-30 22 34)"/><ellipse cx="78" cy="34" rx="6" ry="10" fill="' + c.head + '" ' + O + ' transform="rotate(30 78 34)"/>' +
        '<path d="M38 22q4-10 12-4q8-6 12 4" fill="#b8844a" ' + O + '/>' + head(c) + '<ellipse cx="50" cy="70" rx="20" ry="14" fill="#efcf9f" ' + O + '/>' + eyes(c, { y: 46 }) +
        '<path d="M43 65q2 2 4 0M53 65q2 2 4 0" ' + O + ' fill="none"/>' + mouth(74, 6) + '<path d="M32 40q5-4 10 0M58 40q5-4 10 0" ' + O + ' fill="none"/>'; },
    saqr: function () { var c = { head: '#8a5a2b' }; // falcon
      return head(c) + '<path d="M26 44q24-16 48 0v14q-24 22-48 0z" fill="#f5e6c8"/><path d="M30 56q6 10 4 20M70 56q-6 10-4 20" stroke="#5b3a1a" stroke-width="4" stroke-linecap="round"/>' +
        eyes(c, { y: 48, lid: '#f5e6c8' }) + '<path d="M28 40q10-6 18 2M72 40q-10-6-18 2" stroke="' + INK + '" stroke-width="3" stroke-linecap="round" fill="none"/>' + beak(58, '#ffc21a', true); },
    coco: function () { var c = { head: '#ff4f6d' }; // parrot
      return '<path d="M44 22q-6-14 2-18q2 8 4 14q4-10 10-12q2 8-6 18" fill="#ffd23f" ' + O + '/>' + head(c) + '<ellipse cx="50" cy="56" rx="24" ry="20" fill="#ffe3e8"/>' +
        eyes(c, { y: 48, lid: '#ffe3e8' }) + beak(58, '#3a3f55', true) + '<path d="M18 70q8 10 20 12M82 70q-8 10-20 12" stroke="#2ec4b6" stroke-width="6" stroke-linecap="round" fill="none"/>'; },
    melody: function () { var c = { head: '#b8bccb', alt: '#ffc2dc' }; // mouse
      return '<circle cx="20" cy="26" r="16" fill="' + c.head + '" ' + O + '/><circle cx="80" cy="26" r="16" fill="' + c.head + '" ' + O + '/><circle cx="20" cy="26" r="9" fill="#ffc2dc"/><circle cx="80" cy="26" r="9" fill="#ffc2dc"/>' +
        head(c) + eyes(c, { y: 50 }) + '<circle cx="50" cy="63" r="4.5" fill="#ff6f9a" ' + O + '/>' + whiskers() + mouth(71, 5) + cheeks(64); },
    curio: function () { var c = { head: '#9a6a43' }; // monkey
      return '<circle cx="16" cy="52" r="11" fill="' + c.head + '" ' + O + '/><circle cx="84" cy="52" r="11" fill="' + c.head + '" ' + O + '/><circle cx="16" cy="52" r="6" fill="#f2c9a0"/><circle cx="84" cy="52" r="6" fill="#f2c9a0"/>' +
        head(c) + '<path d="M50 30c-10 0-20 6-20 16 0 4 2 6 4 8-4 4-6 8-6 12 0 9 10 15 22 15s22-6 22-15c0-4-2-8-6-12 2-2 4-4 4-8 0-10-10-16-20-16z" fill="#f2c9a0"/>' +
        eyes(c, { y: 48, dx: 10, lid: '#f2c9a0' }) + '<path d="M46 61q4 2 8 0" ' + O + ' fill="none"/>' + mouth(69, 7); },
    // buddies
    cat: function () { var c = { head: '#ffb26b', alt: '#ffd6e2' };
      return earsPointy(c) + head(c) + '<path d="M40 26l4 10M50 24v11M60 26l-4 10" stroke="#e8893a" stroke-width="3" stroke-linecap="round"/>' + eyes(c, { y: 50 }) + '<path d="M46 60h8l-4 4z" fill="#ff6f91" ' + O + '/>' + whiskers() + mouth(69, 5) + cheeks(64); },
    dog: function () { var c = { head: '#e7b877' };
      return '<path d="M20 30c-10 4-12 26-4 36 6-2 10-12 12-22z" fill="#9a6438" ' + O + '/><path d="M80 30c10 4 12 26 4 36-6-2-10-12-12-22z" fill="#9a6438" ' + O + '/>' + head(c) +
        '<ellipse cx="62" cy="46" rx="10" ry="9" fill="#f6dbb3"/><ellipse cx="50" cy="68" rx="16" ry="12" fill="#f6dbb3"/>' + eyes(c, { y: 48 }) + nose(62, 6) + mouth(71, 6); },
    bunny: function () { var c = { head: '#f4f0ff' };
      return '<ellipse cx="36" cy="16" rx="9" ry="24" fill="' + c.head + '" ' + O + ' transform="rotate(-10 36 16)"/><ellipse cx="64" cy="16" rx="9" ry="24" fill="' + c.head + '" ' + O + ' transform="rotate(10 64 16)"/>' +
        '<ellipse cx="36" cy="18" rx="4" ry="15" fill="#ffb3c7" transform="rotate(-10 36 18)"/><ellipse cx="64" cy="18" rx="4" ry="15" fill="#ffb3c7" transform="rotate(10 64 18)"/>' +
        head(c) + eyes(c, { y: 52 }) + '<path d="M46 62h8l-4 4z" fill="#ff8fab" ' + O + '/>' + mouth(70, 5) + cheeks(66); },
    panda: function () { var c = { head: '#ffffff' };
      return earsRound(c, INK, '#555b70') + head(c) + '<ellipse cx="36" cy="51" rx="10" ry="12" fill="' + INK + '" transform="rotate(20 36 51)"/><ellipse cx="64" cy="51" rx="10" ry="12" fill="' + INK + '" transform="rotate(-20 64 51)"/>' +
        eyes(c, { y: 51, dx: 14, r: 4.5, white: true, lid: INK }) + nose(63) + mouth(71, 6) + cheeks(66); },
    giraffe: function () { var c = { head: '#ffd166' };
      return '<path d="M38 24V8M62 24V8" stroke="#c98b2b" stroke-width="5" stroke-linecap="round"/><circle cx="38" cy="7" r="5" fill="#a86a1a" ' + O + '/><circle cx="62" cy="7" r="5" fill="#a86a1a" ' + O + '/>' +
        '<ellipse cx="18" cy="38" rx="11" ry="6" fill="' + c.head + '" ' + O + ' transform="rotate(-20 18 38)"/><ellipse cx="82" cy="38" rx="11" ry="6" fill="' + c.head + '" ' + O + ' transform="rotate(20 82 38)"/>' +
        head(c) + '<circle cx="30" cy="38" r="5" fill="#e09a3e"/><circle cx="72" cy="34" r="4" fill="#e09a3e"/><circle cx="78" cy="60" r="3.5" fill="#e09a3e"/>' +
        '<ellipse cx="50" cy="70" rx="18" ry="13" fill="#ffe7a8"/>' + eyes(c, { y: 48 }) + '<path d="M44 66q2 2 4 0M52 66q2 2 4 0" ' + O + ' fill="none"/>' + mouth(74, 5); },
    elephant: function () { var c = { head: '#9fb4d6' };
      return '<path d="M24 30c-20-6-24 30-4 40 6-6 8-24 4-40z" fill="#b7c8e6" ' + O + '/><path d="M76 30c20-6 24 30 4 40-6-6-8-24-4-40z" fill="#b7c8e6" ' + O + '/>' + head(c) +
        eyes(c, { y: 46, dx: 15, r: 5.5 }) + '<path d="M44 56c0 14 2 24 10 28 4 2 8-1 6-4-4-2-6-8-6-24z" fill="' + c.head + '" ' + O + '/>' +
        '<g class="mouth"><path class="m-shut" d="M34 66q4 4 8 2" ' + O + ' fill="none"/><g class="m-open" style="transform-origin:38px 68px;transform:scaleY(0)"><ellipse cx="37" cy="68" rx="4" ry="3.5" fill="#7a2638" ' + O + '/></g></g>' + cheeks(60); }
  };
  function svg(key, cls) {
    var f = F[key]; if (!f) return '';
    return '<svg class="cmface ' + (cls || '') + '" viewBox="0 -4 100 108" aria-hidden="true" style="--bd:-' + (Math.random() * 5).toFixed(1) + 's">' + f() + '</svg>';
  }
  root.CMFaces = { svg: svg, has: function (k) { return !!F[k]; }, keys: Object.keys(F) };
})(typeof window !== 'undefined' ? window : this);
