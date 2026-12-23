/* Kylf in Space: the game on the arcade machine. An original little game for the office cat.
 *   const game = new KylfInSpace(canvas, { blip, change, over });
 *   game.start(); game.pause('Qa needs you'); game.resume(); game.stop(); */
(() => {
  const W = 256, H = 176, INK = '#0b0918';
  const SHIP = ['......ooooo......', '....oowggggoo....', '...owbgggggbgo...', '...ogbbgggbbgo...', '..oggbbbbbbbggo..', '..oggbyybyybggo..', '..oggbbbpbbbggo..', '.ooooooooooooooo.', 'omMMMMMMMMMMMMMmo', 'omMyMMyMMMyMMyMmo', '.ommmmmmmmmmmmmo.', '...ooooooooooo...'];
  const FISH = ['...ooooo...', '.oofffffo.o', 'ofkfffffofo', 'offffffffo.', 'ofFffFffofo', '.ooffffo.oo', '...oooo....'];
  const INKS = { o: INK, w: '#ffffff', g: '#a9d8f5', b: '#2a2733', y: '#e6f06a', p: '#ff9fb0', m: '#7a6fc0', M: '#a99cf0', f: '#7fd0ff', F: '#4aa3dd', k: INK };
  const GOLD = { ...INKS, f: '#ffd36b', F: '#e0a02e' };
  function stamp(rows, inks) { const c = document.createElement('canvas'); c.width = rows[0].length; c.height = rows.length; const g = c.getContext('2d'); rows.forEach((r, y) => [...r].forEach((q, x) => { if (inks[q]) { g.fillStyle = inks[q]; g.fillRect(x, y, 1, 1); } })); return c; }
  // space junk, drawn around the middle: colour, x, y, width, height
  const JUNK = {
    can: [[INK, -7, -10, 14, 20], ['#b9c4d2', -6, -9, 12, 18], ['#e4572e', -6, -5, 12, 10], ['#ffd36b', -4, -2, 8, 4], ['#fff', -5, -9, 2, 18], ['#7d8a9c', -6, 7, 12, 2]],
    boot: [[INK, -8, -10, 10, 20], [INK, -8, 1, 17, 9], ['#a0633a', -7, -9, 8, 17], ['#a0633a', -7, 2, 15, 5], ['#c98a58', -6, -9, 2, 14], ['#5a3424', -7, 7, 15, 2], ['#f3e7cd', -2, -6, 3, 1], ['#f3e7cd', -2, -3, 3, 1], ['#f3e7cd', -2, 0, 3, 1]],
    robot: [[INK, -9, -8, 18, 16], ['#6fb7a8', -8, -7, 16, 14], ['#a5ddd0', -8, -7, 16, 2], [INK, -6, -4, 5, 5], [INK, 1, -4, 5, 5], ['#ffd36b', -5, -3, 3, 3], ['#ff8d7e', 2, -3, 3, 3], [INK, -4, 3, 8, 2], [INK, -1, -12, 2, 4], ['#ff5a4e', -2, -13, 4, 3]],
    dish: [[INK, -11, -5, 9, 10], [INK, 2, -5, 9, 10], ['#3f6f9e', -10, -4, 7, 8], ['#3f6f9e', 3, -4, 7, 8], ['#8fc4e8', -10, -1, 7, 1], ['#8fc4e8', 3, -1, 7, 1], [INK, -4, -7, 8, 14], ['#d9cdb4', -3, -6, 6, 12], ['#fff', -3, -6, 2, 12]],
    bolt: [[INK, -5, -5, 10, 10], ['#c9a35c', -4, -4, 8, 8], ['#f0d58a', -4, -4, 8, 2], [INK, -2, -2, 4, 4]],
    lid: [[INK, -5, -4, 10, 8], [INK, -4, -5, 8, 10], ['#b9c4d2', -4, -4, 8, 8], ['#fff', -3, -3, 3, 2], ['#7d8a9c', -1, 0, 4, 2]],
    chip: [[INK, -5, -4, 10, 8], ['#3a9a5c', -4, -3, 8, 6], ['#c9adff', -2, -1, 4, 2], ['#f0d58a', -4, -5, 1, 2], ['#f0d58a', 0, -5, 1, 2], ['#f0d58a', 3, -5, 1, 2]],
  };
  const BIG = ['can', 'boot', 'robot', 'dish'], SMALL = ['bolt', 'lid', 'chip'], rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)];
  const wrap = (v, m) => ((v + 14) % (m + 28) + m + 28) % (m + 28) - 14;

  class KylfInSpace {
    constructor(canvas, { blip = () => {}, change = () => {}, over = () => {} } = {}) {
      this.cv = canvas; canvas.width = W; canvas.height = H; this.g = canvas.getContext('2d'); this.g.imageSmoothingEnabled = false;
      Object.assign(this, { blip, change, over, keys: new Set(), state: 'ready', score: 0, lives: 3, wave: 0, time: 0 });
      this.art = { ship: stamp(SHIP, INKS), fish: stamp(FISH, INKS), gold: stamp(FISH, GOLD) };
      this.stars = Array.from({ length: 70 }, (_, i) => ({ x: Math.random() * W, y: Math.random() * H, z: 1 + i % 3, c: ['#4d4a80', '#8a86c8', '#fff6d0'][i % 3] }));
      this.reset(); this.junk = [0, 1, 2, 3].map(i => this.make(BIG[i], i % 2 ? 40 : W - 46, 34 + i * 34, .3)); this.draw();
    }
    reset() { Object.assign(this, { score: 0, lives: 3, wave: 0, junk: [], yarn: [], bits: [], fish: null, triple: 0, safe: 2, cool: 0, rest: 0, fishIn: 9, ship: { x: W / 2, y: H / 2, vx: 0, vy: 0, a: -Math.PI / 2 } }); this.keys.clear(); }
    make(kind, x, y, speed) { const a = Math.random() * Math.PI * 2, big = BIG.includes(kind), v = (big ? rnd(12, 24) : rnd(24, 42)) * speed; return { kind, big, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, a: Math.random() * 6, spin: rnd(-1.3, 1.3), r: big ? 10 : 6 }; }
    start() { this.reset(); this.go('play'); this.next(); }
    go(state, why = '') { this.state = state; this.why = why; cancelAnimationFrame(this.raf); if (state === 'play') { let last = performance.now(), left = 0; const f = now => { this.raf = requestAnimationFrame(f); left += Math.min(.1, (now - last) / 1000); last = now; while (left >= 1 / 60) { this.step(1 / 60); left -= 1 / 60; if (this.state !== 'play') return; } this.draw(); }; this.raf = requestAnimationFrame(f); } this.change(this); }
    pause(why = '') { if (this.state === 'play') { this.keys.clear(); this.go('pause', why); } }
    resume() { if (this.state === 'pause') { this.safe = Math.max(this.safe, 1); this.go('play'); } }
    stop() { cancelAnimationFrame(this.raf); this.keys.clear(); if (this.state === 'play') this.go('pause'); }
    next() { // a new wave arrives from the edges, never on top of the ship
      this.wave++; const speed = 1 + (this.wave - 1) * .14;
      for (let i = 0; i < Math.min(9, 2 + this.wave); i++) { const side = i % 4, x = side === 0 ? -10 : side === 1 ? W + 10 : rnd(0, W), y = side === 2 ? -10 : side === 3 ? H + 10 : rnd(0, H); this.junk.push(this.make(pick(BIG), x, y, speed)); }
      if (this.wave > 1) { this.blip(520, 780, .18); } this.change(this);
    }
    press(k, on) { if (on) this.keys.add(k); else this.keys.delete(k); }
    puff(x, y, colors, n, v = 50) { for (let i = 0; i < n && this.bits.length < 220; i++) { const a = Math.random() * 6.3, s = rnd(.2, 1) * v; this.bits.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: rnd(.3, .8), c: pick(colors) }); } }
    step(dt) {
      const s = this.ship, k = this.keys, ax = (k.has('right') ? 1 : 0) - (k.has('left') ? 1 : 0), ay = (k.has('down') ? 1 : 0) - (k.has('up') ? 1 : 0);
      this.time += dt; this.safe -= dt; this.cool -= dt; this.triple -= dt;
      if (ax || ay) { const n = Math.hypot(ax, ay); s.vx += ax / n * 230 * dt; s.vy += ay / n * 230 * dt; s.a = Math.atan2(ay, ax); if (Math.random() < .4) this.bits.push({ x: s.x - ax * 7 + rnd(-3, 3), y: s.y + 6 - ay * 5, vx: -ax * 30, vy: -ay * 30, t: .3, c: pick(['#ffd36b', '#a99cf0', '#7cc8ff']) }); }
      const drag = Math.exp(-1.9 * dt); s.vx *= drag; s.vy *= drag; s.x = wrap(s.x + s.vx * dt, W); s.y = wrap(s.y + s.vy * dt, H);
      if (k.has('fire') && this.cool <= 0) { this.cool = .24; for (const o of this.triple > 0 ? [-.28, 0, .28] : [0]) this.yarn.push({ x: s.x + Math.cos(s.a) * 10, y: s.y + Math.sin(s.a) * 10, vx: Math.cos(s.a + o) * 165 + s.vx * .4, vy: Math.sin(s.a + o) * 165 + s.vy * .4, t: .85, tail: [] }); this.blip(880, 520, .07, .04); }
      for (const y of this.yarn) { y.tail.unshift([y.x, y.y]); y.tail.length = Math.min(9, y.tail.length); y.x += y.vx * dt; y.y += y.vy * dt; y.t -= dt; }
      for (const j of this.junk) { j.x = wrap(j.x + j.vx * dt, W); j.y = wrap(j.y + j.vy * dt, H); j.a += j.spin * dt; }
      for (const b of this.bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.t -= dt; }
      const born = [];
      for (const y of this.yarn) for (const j of this.junk) if (!j.gone && y.t > 0 && Math.hypot(y.x - j.x, y.y - j.y) < j.r + 4) {
        y.t = 0; j.gone = true; this.score += j.big ? 20 : 50; this.puff(j.x, j.y, ['#ffd36b', '#ff9fd0', '#fff', '#8a86c8'], j.big ? 14 : 8); this.blip(j.big ? 170 : 260, 80, .16, .08, 'square');
        if (j.big) for (let i = 0; i < 2; i++) born.push(this.make(pick(SMALL), j.x, j.y, 1 + (this.wave - 1) * .14));
        this.change(this); break;
      }
      this.junk = this.junk.filter(j => !j.gone).concat(born); this.yarn = this.yarn.filter(y => y.t > 0); this.bits = this.bits.filter(b => b.t > 0);
      // fish swim by. A golden one makes three yarn balls at once.
      if (!this.fish && (this.fishIn -= dt) <= 0) { const d = Math.random() < .5 ? 1 : -1; this.fish = { x: d > 0 ? -12 : W + 12, y: rnd(24, H - 24), d, gold: Math.random() < .4 }; this.fishIn = rnd(11, 18); }
      const f = this.fish; if (f) { f.x += f.d * 32 * dt; if (f.x < -16 || f.x > W + 16) this.fish = null; else if (Math.hypot(f.x - s.x, f.y - s.y) < 14) { this.fish = null; this.score += 100; if (f.gold) this.triple = 8; this.puff(f.x, f.y, ['#7fd0ff', '#ffd36b', '#fff'], 14); this.blip(660, 1320, .2, .08); this.change(this); } }
      if (this.safe <= 0) for (const j of this.junk) if (Math.hypot(j.x - s.x, j.y - s.y) < j.r + 5) {
        this.lives--; this.safe = 2.4; s.vx = (s.x - j.x) * 9; s.vy = (s.y - j.y) * 9; this.puff(s.x, s.y, ['#ff5a4e', '#ffd36b', '#a99cf0'], 24, 80); this.blip(320, 60, .4, .1, 'sawtooth'); this.triple = 0;
        if (this.lives <= 0) { this.draw(); this.go('over'); this.over(this.score); return; } this.change(this); break;
      }
      if (!this.junk.length) { if ((this.rest += dt) > 1.2) { this.rest = 0; this.safe = Math.max(this.safe, 1.2); this.next(); } }
    }
    draw() {
      const g = this.g, r = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); }, s = this.ship;
      r('#141030', 0, 0, W, H); r('#1b1540', 0, 96, W, 34); r('#231a4e', 0, 130, W, 46);
      for (let y = -15; y <= 15; y++) { const q = Math.round(Math.sqrt(240 - y * y)); r('#332a6b', 208 - q, 36 + y, q * 2, 1); r('#40357f', 208 - q, 36 + y, Math.max(0, q - 3 + (y >> 2)), 1); } r('#2a2259', 206, 40, 9, 4); r('#2a2259', 198, 30, 5, 3); r('#574a9c', 188, 38, 40, 1); r('#574a9c', 184, 40, 48, 1); // a far planet
      for (const q of this.stars) { const x = ((q.x - this.time * q.z * 2) % W + W) % W; r(q.c, x, q.y, q.z === 3 && Math.sin(this.time * 2 + q.y) > .7 ? 2 : 1, 1); }
      for (const j of this.junk) for (const [dx, dy] of [[0, 0]]) { g.save(); g.translate(Math.round(j.x + dx), Math.round(j.y + dy)); g.rotate(Math.round(j.a / (Math.PI / 8)) * Math.PI / 8); for (const q of JUNK[j.kind]) { g.fillStyle = q[0]; g.fillRect(q[1], q[2], q[3], q[4]); } g.restore(); }
      if (this.fish) { const f = this.fish, art = f.gold ? this.art.gold : this.art.fish; g.save(); g.translate(Math.round(f.x), Math.round(f.y + Math.sin(this.time * 5) * 2)); g.scale(-f.d, 1); g.drawImage(art, -5, -3); g.restore(); }
      for (const y of this.yarn) { y.tail.forEach((p, i) => { if (i % 2) r('#ff9fd0', p[0] + Math.sin(i + this.time * 20), p[1], 1, 1); }); r(INK, y.x - 3, y.y - 2, 6, 4); r(INK, y.x - 2, y.y - 3, 4, 6); r('#ff6fb0', y.x - 2, y.y - 2, 4, 4); r('#ffc2de', y.x - 1, y.y - 2, 2, 1); r('#d14a8c', y.x - 1, y.y + 1, 3, 1); }
      for (const b of this.bits) r(b.c, b.x, b.y, b.t > .4 ? 2 : 1, b.t > .4 ? 2 : 1);
      if (this.state !== 'ready' && !(this.state === 'over') && (this.safe <= 0 || Math.floor(this.time * 10) % 2)) {
        g.drawImage(this.art.ship, Math.round(s.x) - 8, Math.round(s.y) - 7);
        const ax = s.x + Math.cos(s.a) * 15, ay = s.y + Math.sin(s.a) * 13; r(this.triple > 0 ? '#ffd36b' : '#ff9fd0', ax - 1, ay - 1, 2, 2);
      }
    }
  }
  globalThis.KylfInSpace = KylfInSpace;
})();
