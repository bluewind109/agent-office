// Time of day, weather and light.

part(class {
  festive(t) { // little lights, drawn after the room light so they glow
    const s = this.season, r = (...a) => this.r(...a);
    if (s === 'christmas') {
      const on = i => (Math.floor(t * 1.2) + i) % 4 !== 0; // slow twinkle
      for (let x = 6, i = 0; x < this.W - 4; x += 9, i++) { const y = 9 + Math.round(Math.sin((x % 54) / 54 * Math.PI) * 4); r('#24402f', x - 4, y - 1, 5, 1); r('#24402f', x + 1, y - 1, 4, 1); const c = BULBS[i % 5]; r(on(i) ? c : tone(c, .5), x, y, 2, 3); if (on(i)) r('rgba(255,255,255,.7)', x, y); }
      if (this.tree) { const { x, y } = this.tree; [[-3, -43], [4, -39], [-7, -32], [2, -31], [8, -27], [-11, -20], [-3, -21], [5, -18], [12, -14], [-8, -13], [1, -12]].forEach(([a, b], i) => { const c = BULBS[(i * 2) % 5]; r(on(i) ? c : tone(c, .55), x + a, y + b, 2, 2); });
        r('#ffe07a', x - 1, y - 58, 2, 7); r('#ffe07a', x - 3, y - 56, 6, 2); r('#ffe07a', x - 2, y - 54, 4, 2); r('#fff8d6', x - 1, y - 56, 2, 2); }
    } else if (s === 'halloween' && this.gourds) for (const [a, b, q] of this.gourds) { const y = b - q, c = Math.sin(t * 5 + a) > -.6 ? '#ffd36b' : '#f0a83c'; r(c, a - q / 2 - 1 | 0, y, 2, 2); r(c, a + q / 2 - 1 | 0, y, 2, 2); r(c, a - q / 2 | 0, y + 4, q, 1); }
  }

  outside(sky, t) {
    for (const w of this.windows) {
      const x = w.x;
      for (let i = 0; i < 6; i++) this.r(css(mix(sky.sky[Math.floor(i / 2)], sky.sky[Math.min(3, Math.floor(i / 2) + 1)], i % 2 / 2)), x + 3, 12 + i * 5, 46, 5);
      if (sky.dark > .6 && sky.air.cloud < .5) w.stars.forEach((s, i) => { if ((t * .7 + i * 1.7) % 6 > .4) this.r(i % 3 ? '#b9c4f0' : '#fff6d0', x + s[0], s[1]); });
      const n = Math.round(2 + sky.air.cloud * 5), puff = css(mix([255, 255, 255], sky.sky[1], Math.min(.8, sky.air.cloud * .55 + sky.dark * .5)));
      if (sky.dark < .5 || sky.air.cloud > .4) for (let i = 0; i < n; i++) { const c = 3 + Math.floor((t * (.9 + i % 3 * .4) + i * (58 / n) + x) % 58) - 12, a = Math.max(3, c), b = Math.min(49, c + 12); if (b > a) { const cy = 15 + i * 7 % 12; this.r(puff, x + a, cy + 1, b - a, 2); if (b - a > 6) this.r(puff, x + a + 2, cy, b - a - 5, 1); } }
      const wall = css(mix(mix(rgb('#171a38'), rgb('#6f8fae'), 1 - sky.dark), sky.sky[3], .12));
      for (const b of w.city) { this.r(wall, x + b.x, 42 - b.h, b.w, b.h); for (const l of b.lit) if (l[2] < sky.dark * 1.1 - .1) this.r('#ffd37a', x + l[0], l[1]); }
      this.falling(x, sky, t);
      if (this.flash > 0) this.r(`rgba(235,240,255,${Math.min(.85, this.flash * 3)})`, x + 3, 12, 46, 30);
      this.r('#dccdb2', x + 25, 12, 2, 30); this.r('#dccdb2', x + 3, 26, 46, 1);
      if (sky.air.snow > .3) { this.r('#f4f8ff', x + 3, 40, 22, 2); this.r('#f4f8ff', x + 27, 40, 22, 2); this.r('#f4f8ff', x + 3, 25, 9, 1); this.r('#f4f8ff', x + 40, 25, 9, 1); }
    }
  }

  falling(x, sky, t) { // rain and snow behind the glass
    const { rain, snow } = sky.air;
    for (let i = 0; i < Math.round(rain * 26); i++) {
      const h = hash('r' + i + x), v = 46 + h % 24, y = Math.floor((t * v + h % 97) % 34), px = 3 + (h >>> 7) % 46 - Math.floor(y / 6);
      for (let j = 0; j < 4; j++) if (y + j < 30 && px >= 3 && px < 49) this.r(j < 2 ? 'rgba(190,215,245,.55)' : 'rgba(225,238,255,.85)', x + px, 12 + y + j);
    }
    for (let i = 0; i < Math.round(snow * 22); i++) {
      const h = hash('s' + i + x), y = Math.floor((t * (5 + h % 5) + h % 61) % 30), px = 3 + Math.floor((h >>> 7) % 44 + Math.sin(t * .9 + i) * 2);
      if (px >= 3 && px < 48) this.r('#ffffff', x + px, 12 + y, i % 4 ? 1 : 2, i % 4 ? 1 : Math.min(2, 30 - y));
    }
  }

  climate(sky) { // clouds make the day grey and dim, so the lamps come on
    const a = this.air || WEATHER[this.sky], grey = sky.sky.map(c => { const v = c[0] * .3 + c[1] * .5 + c[2] * .2; return a.snow > .5 ? [v * .98, v, v * 1.06] : [v * .74, v * .8, v * .9]; });
    const dim = a.cloud * .1 + a.rain * .16, f = this.flash > 0 ? Math.min(.55, this.flash * 2) : 0;
    if (this.alarm > 0) { const red = Math.sin(this.alarm * Math.PI) ** 2 * .7; sky = { ...sky, light: mix(sky.light, [.85, .2, .2], red) }; } // two slow pulses, about one a second
    return { air: a, dark: Math.max(sky.dark, a.rain * .42 + a.cloud * .06), sky: sky.sky.map((c, i) => mix(c, grey[i], a.cloud * .85)), light: sky.light.map((v, i) => Math.min(1.1, v * (1 - dim * [1.15, 1, .7][i]) + f)) };
  }

  clock() { // a small wall clock beside the door, showing office time
    if (!this.side) return;
    const x = this.door.x - 26, y = 24, h = this.hour;
    this.r(INK, x - 5, y - 4, 11, 11); this.r('#fff6e3', x - 4, y - 3, 9, 9);
    const hand = (a, l) => { for (let i = 0; i <= l; i++) this.r(INK, x + Math.round(Math.sin(a) * i), y + 1 - Math.round(Math.cos(a) * i)); };
    hand(h % 1 * 2 * Math.PI, 3); hand(h % 12 / 6 * Math.PI, 2);
  }

  screen(x, y, p, t) {
    const r = (...a) => this.r(...a), s = p ? p.a.status : 'idle';
    if (s === 'idle') { r('#20232f', x, y, 26, 16); r('#2c3040', x + 2, y + 1, 7, 1); return; }
    if (s === 'waiting') { r('#f4c64a', x, y, 26, 16); r('#5c3a08', x + 12, y + 3, 2, 6); r('#5c3a08', x + 12, y + 11, 2, 2); return; }
    if (s === 'error') { r('#b8322c', x, y, 26, 16); for (let i = 0; i < 8; i++) { r('#ffe9e0', x + 9 + i, y + 4 + i, 2, 1); r('#ffe9e0', x + 16 - i, y + 4 + i, 2, 1); } return; }
    if (s === 'done') { r('#2f8a57', x, y, 26, 16); for (let i = 0; i < 4; i++) r('#e9ffe9', x + 7 + i, y + 7 + i, 2, 2); for (let i = 0; i < 7; i++) r('#e9ffe9', x + 11 + i, y + 10 - i, 2, 2); return; }
    if (s === 'thinking') { r('#2d4f86', x, y, 26, 16); for (let i = 0; i < 3; i++) r(Math.floor(t * 3) % 3 === i ? '#ffffff' : '#7fa6dc', x + 7 + i * 5, y + 7, 2, 2); return; }
    if (s === 'holding') { r('#2b2648', x, y, 26, 16); const f = Math.floor(t * 2) % 4; r('#c9adff', x + 9, y + 2, 8, 1); r('#c9adff', x + 9, y + 13, 8, 1); for (let i = 0; i < 5; i++) { const w = 6 - i; r('#6f62a8', x + 13 - (w >> 1), y + 3 + i, w, 1); r('#6f62a8', x + 13 - (w >> 1), y + 12 - i, w, 1); } r('#ffd36b', x + 11, y + 4 + (f >> 1), 4, 2 - (f >> 1)); r('#ffd36b', x + 12, y + 7 + f, 1, 1); r('#ffd36b', x + 11, y + 11, 4, 2); return; } // an hourglass
    const seed = p.look.seed, roll = Math.floor(t * 3) + seed, kind = kindOf(p.a), len = (i, m) => 5 + hash(i + 'x' + seed) % m;
    if (kind === 'web') { r('#e9f1f5', x, y, 26, 16); r('#5b93c4', x, y, 26, 3); r('#e8a25a', x + 2, y + 5, 8, 6); for (let i = 0; i < 5; i++) r('#98a8b8', x + 12, y + 5 + i * 2, len((roll >> 2) + i, 8), 1); r('#98a8b8', x + 2, y + 13, 8, 1); return; }
    if (kind === 'unity') { // a small scene view: a cube on a grid, with panels
      r('#3a3d46', x, y, 26, 16); r('#5c7fa8', x + 6, y + 2, 14, 6); r('#6f8a62', x + 6, y + 8, 14, 4); const c = Math.round(Math.sin(t * 1.5) * 3); r('#e8e2d2', x + 11 + c, y + 5, 4, 4); r('#b0a890', x + 15 + c, y + 6, 1, 3);
      for (let i = 0; i < 5; i++) { r('#8d93a3', x + 1, y + 2 + i * 2, 2 + (i * 7 + seed) % 3, 1); r('#8d93a3', x + 21, y + 2 + i * 2, 2 + (i * 5 + seed) % 3, 1); } r('#d6b25a', x + 6, y + 13, 5, 2); r('#8fb7d6', x + 12, y + 13, 5, 2); return;
    }
    const doc = kind === 'doc', inks = doc ? ['#98a0ac'] : kind === 'code' ? ['#f08aa0', '#84d4ee', '#f5d06c', '#9fe07c'] : ['#5fd68b'];
    r(doc ? '#f4efe4' : kind === 'code' ? '#1f2744' : '#14261f', x, y, 26, 16);
    for (let i = 0; i < 6; i++) { const q = roll + i; r(inks[hash('c' + q) % inks.length], x + 2 + (kind === 'code' ? q % 3 * 3 : 0), y + 2 + i * 2, i === 5 ? 1 + Math.floor(t * 12 % 9) : len(q, doc ? 16 : 11), 1); }
  }

  lights(sky, seated, t) {
    const l = this.l, { W, H } = this, d = sky.dark;
    l.globalCompositeOperation = 'source-over'; l.fillStyle = css(sky.light.map(v => v * 255)); l.fillRect(0, 0, W, H);
    l.globalCompositeOperation = 'lighter';
    const glow = (x, y, rx, ry, c, a) => { if (a < .02) return; const s = this.glow(c); l.globalAlpha = Math.min(1, a); l.drawImage(s, x - rx, y - ry, rx * 2, ry * 2); l.globalAlpha = 1; };
    const on = this.power, candles = on < 1 ? this.candles : []; for (const [x, y] of candles) glow(x, y - 8, 58, 46, '255,168,80', (1 - on) * (.82 + Math.sin(t * 7 + x) * .04 + Math.sin(t * 11.3 + y) * .03));
    for (const [x, y, rx, ry, a] of this.lamps) glow(x, y, rx, ry, '255,176,96', a * d * on);
    if (this.game) glow(this.game.x, this.game.y - 18, 34, 34, '190,130,255', .7 * d * on);
    if (this.places.neon) glow(this.places.neon.x, this.places.neon.y - 6, 46, 40, '255,110,180', (.75 * d + .08) * on);
    if (this.places.tank) glow(this.places.tank.x, this.places.tank.y - 16, 40, 30, '90,190,255', .8 * d * on);
    if (this.robot) glow(this.robot.x, this.robot.y - 6, 26, 20, '150,210,255', .7 * d);
    for (const [i, p] of seated) {
      if (p.a.status === 'idle') continue;
      const q = this.desk(i), c = { waiting: '255,205,70', error: '255,90,70', done: '110,230,150' }[p.a.status] || '130,190,255';
      glow(q.x + 23, q.y + 2, 60, 50, '255,184,92', d * on); glow(q.x, q.y + 6, 44, 40, c, (.5 * d + .12) * on);
    }
    // sunlight or moonlight falling through the windows
    const h = this.hour, sun = h > 6 && h < 19, lean = sun ? (12.5 - h) / 9 : .28, a = (sun ? Math.max(0, .5 - Math.abs(h - 12.5) / 15) * .55 + .08 : .14 * d) * (1 - sky.air.cloud * .85);
    l.fillStyle = sun ? (Math.abs(h - 12.5) > 4 ? '255,170,100' : '255,240,200').replace(/^/, 'rgba(') + `,${a.toFixed(3)})` : `rgba(120,150,255,${a.toFixed(3)})`;
    for (const w of this.windows) for (let y = WALL; y < WALL + 84; y += 2) { const x = Math.round(w.x + 4 + (y - 40) * lean), z = Math.round(44 + (y - WALL) * .12); l.fillRect(x, y, Math.floor(z / 2) - 1, 2); l.fillRect(x + Math.floor(z / 2) + 1, y, Math.floor(z / 2) - 1, 2); }
    for (const w of this.windows) { l.fillStyle = '#fff'; l.fillRect(w.x + 3, 12, 46, 30); }
    const g = this.g; g.globalCompositeOperation = 'multiply'; g.drawImage(this.shade, 0, 0);
    // a little bloom, so lamplight feels warm and not just less dark
    g.globalCompositeOperation = 'lighter';
    const bloom = (x, y, rx, ry, a) => { if (a < .02) return; g.globalAlpha = a; g.drawImage(this.glow('255,170,80'), x - rx, y - ry, rx * 2, ry * 2); };
    for (const [i, p] of seated) if (p.a.status !== 'idle') { const q = this.desk(i); bloom(q.x + 23, q.y - 2, 40, 34, .26 * d * on); }
    for (const [x, y, rx, ry] of this.lamps) bloom(x, y, rx * .8, ry * .8, .1 * d * on);
    for (const [x, y] of candles) bloom(x, y - 9, 26, 22, .3 * (1 - on));
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }

  glow(c) { // a round light in visible steps, like old games
    this.glows = this.glows || new Map();
    if (!this.glows.has(c)) {
      const s = canvas(128, 128), g = s.getContext('2d'), m = g.createImageData(128, 128), [R, G, B] = c.split(',').map(Number);
      for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) { const f = Math.max(0, 1 - Math.hypot(x - 63.5, y - 63.5) / 64) ** 1.5; m.data.set([R, G, B, Math.round(Math.round(f * 14) / 14 * 255)], (y * 128 + x) * 4); }
      g.putImageData(m, 0, 0); this.glows.set(c, s);
    }
    return this.glows.get(c);
  }
});
