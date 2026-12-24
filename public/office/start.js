// What pages can use from outside, and the element's registration. This part comes last.

AgentOffice.STATUS = STATUS;
AgentOffice.chime = chime; AgentOffice.birthday = birthday;
AgentOffice.LOOT = LOOT; AgentOffice.TROPHIES = TROPHIES; AgentOffice.HATS = Object.keys(HATS);
const painter = g => { const r = (c, x, y, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h); }; return [r, (c, x, y, w, h, hi, lo) => { r(INK, x, y, w, h); r(c, x + 1, y + 1, w - 2, h - 2); if (hi) { r(hi, x + 1, y + 1, w - 2, 1); r(hi, x + 1, y + 1, 1, h - 2); } if (lo) { r(lo, x + 1, y + h - 2, w - 2, 1); r(lo, x + w - 2, y + 1, 1, h - 2); } }]; };
/** A small picture of a reward, a trophy or the cat in a hat. dark = not earned yet. */
AgentOffice.picture = (el, kind, key, dark) => {
  const n = kind === 'loot' ? LOOT[key].size + 4 : 22, g = el.getContext('2d'); el.width = el.height = n; const [r, ob] = painter(g), x = n >> 1;
  if (kind === 'loot') LOOT[key].art(r, ob, x, n - 2);
  else if (kind === 'hat') { spell(r, CAT.sit, x - 6, 7, { o: '#0f0d14', b: '#2c2a36', h: '#474556', y: '#d9e85c', p: '#d98a96' }); const h = HATS[key]; if (h.length) spell(r, h, x - 1 - (h[0].length >> 1), 10 - h.length, HAT_INK); }
  else { ob('#ffd36b', x - 5, 3, 11, 8, '#fff0b8', '#c98a24'); r('#e0a93a', x - 8, 4, 3, 1); r('#e0a93a', x - 8, 5, 1, 3); r('#e0a93a', x - 7, 8, 2, 1); r('#e0a93a', x + 6, 4, 3, 1); r('#e0a93a', x + 8, 5, 1, 3); r('#e0a93a', x + 6, 8, 2, 1); ob('#e0a93a', x - 3, 10, 7, 4); r(INK, x - 1, 14, 3, 2); r('#e0a93a', x, 13, 1, 3); ob('#7a4c33', x - 5, 16, 11, 4, '#94654a'); r('#fff', x - 3, 5, 1, 4); }
  if (dark) { g.globalCompositeOperation = 'source-in'; g.fillStyle = '#3a4c70'; g.fillRect(0, 0, n, n); }
};
AgentOffice.portrait = (id, el) => { const g = el.getContext('2d'); el.width = 24; el.height = 24; g.drawImage(sprite(lookOf(id), 'front', 0, true), 0, 1); };
if (!customElements.get('agent-office')) customElements.define('agent-office', AgentOffice);
globalThis.AgentOffice = AgentOffice;
