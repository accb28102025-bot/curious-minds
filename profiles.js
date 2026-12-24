/* Curious Minds – children on this device. Each child keeps their own progress (and Music Studio progress) under their own
   saved-data keys. The first child keeps the original keys, so nothing moves for families with one child.
   Loaded before app.js, and by the Music Studio page (music/index.html) so both pages use the same child. */
(function () {
  'use strict';
  var REG = 'curiousMinds.profiles', WHO = 'curiousMinds.who';
  var reg = null;
  try { reg = JSON.parse(localStorage.getItem(REG) || 'null'); } catch (e) {}
  if (!reg || !reg.list || !reg.list.length) reg = { list: [{ id: 'a' }], active: 'a' };
  if (!reg.list.some(function (p) { return p.id === reg.active; })) reg.active = reg.list[0].id;
  function saveReg() { try { localStorage.setItem(REG, JSON.stringify(reg)); } catch (e) {} }
  function keyFor(base, id) { id = id || reg.active; return id === 'a' ? base : base + '.' + id; }
  function info(id) {
    try { var s = JSON.parse(localStorage.getItem(keyFor('curiousMinds.v1', id)) || 'null'); return s && s.profile ? s.profile : null; } catch (e) { return null; }
  }
  function chosen() { try { return !!sessionStorage.getItem(WHO); } catch (e) { return true; } }
  function markChosen() { try { sessionStorage.setItem(WHO, '1'); } catch (e) {} }
  function switchTo(id) { reg.active = id; saveReg(); markChosen(); location.reload(); }
  function add() { var id = Date.now().toString(36); reg.list.push({ id: id }); saveReg(); switchTo(id); }
  function remove(id) {
    if (id === reg.active) return false;
    ['curiousMinds.v1', 'littleNotes.v1'].forEach(function (b) { try { localStorage.removeItem(keyFor(b, id)); } catch (e) {} });
    reg.list = reg.list.filter(function (p) { return p.id !== id; }); saveReg(); return true;
  }
  window.CMProfiles = {
    list: function () { return reg.list.map(function (p) { return { id: p.id, active: p.id === reg.active, profile: info(p.id) }; }); },
    active: function () { return reg.active; }, count: function () { return reg.list.length; },
    keyFor: keyFor, switchTo: switchTo, add: add, remove: remove, chosen: chosen, markChosen: markChosen
  };
})();
