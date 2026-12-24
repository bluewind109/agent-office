// The cat, and what he hunts: bugs and the pigeon.

part(class {
  fly2(b, x, y, last) { b.from = [b.x, b.y]; b.to = [x, y]; b.f = 0; b.T = Math.max(.7, Math.hypot(x - b.x, y - b.y) / 95); b.mode = 'fly'; b.right = x > b.x; b.last = last; }

  perch(b) { // somewhere on the floor, away from the cat and from people
    const c = this.cat; let best = null, far = -1;
    for (let i = 0; i < 14; i++) { const n = Math.floor(Math.random() * this.map.length); if (this.map[n]) continue; const x = n % this.gw * 8 + 4, y = Math.floor(n / this.gw) * 8 + 4, d = Math.min(140, c.x === null ? 140 : Math.hypot(x - c.x, y - c.y), ...[...this.people.values()].filter(p => p.x !== null).map(p => Math.hypot(x - p.x, y - p.y) * 3)); if (y > WALL + 20 && d > far) { far = d; best = [x, y]; } }
    if (best) this.fly2(b, ...best, false);
  }

  flutter(b, dt) {
    b.age += dt;
    if (b.mode === 'fly') {
      b.f = Math.min(1, b.f + dt / b.T); const u = b.f; b.x = b.from[0] + (b.to[0] - b.from[0]) * u; b.y = b.from[1] + (b.to[1] - b.from[1]) * u; b.up = Math.sin(u * Math.PI) * 26;
      if (u >= 1) { if (b.last) { this.bird = null; return; } b.mode = 'sit'; b.t = 0; b.up = 0; if (!b.seen) { b.seen = true; this.anyone('bird'); } }
      return;
    }
    b.t += dt; const c = this.cat, near = this.catName && c.x !== null && !c.den && Math.hypot(c.x - b.x, c.y - b.y) < 24;
    if (near || b.t > 14 || b.age > 70) { for (let i = 0; i < (near ? 5 : 0); i++) this.bits.push({ x: b.x, y: b.y - 6, vx: (Math.random() - .5) * 50, vy: -20 - Math.random() * 20, c: i % 2 ? '#cfd6e2' : '#8d93a3', t: .9 + Math.random() * .5, s: Math.random() * 6 }); if (--b.hops <= 0 || b.age > 70) this.fly2(b, ...b.home, true); else this.perch(b); }
  }

  drawBird(b, t) {
    const x = Math.round(b.x), up = Math.round(b.up || 0), y = Math.round(b.y) - up, s = b.right ? 1 : -1, r = (...a) => this.r(...a), px = (c, a, q, w = 1, h = 1) => r(c, s > 0 ? x + a : x - a - w + 1, y + q, w, h);
    if (b.mode === 'fly') {
      if (!b.last && b.f > .15) r('rgba(30,12,16,.25)', x - 3, Math.round(b.y), 7, 1); const w = Math.floor(t * 14) % 2;
      px(INK, -5, -7, 11, 5); px('#8d93a3', -4, -6, 9, 3); px(INK, 5, -10, 4, 5); px('#5f7fa8', 6, -9, 2, 3); px('#f2a03c', 9, -8, 2, 1); px(INK, -8, -6, 3, 3); px('#6d7288', -7, -5, 2, 1);
      if (w) { px(INK, -3, -14, 6, 8); px('#b9c0cf', -2, -13, 4, 7); } else { px(INK, -3, -4, 6, 5); px('#b9c0cf', -2, -4, 4, 4); } return;
    }
    const peck = t && t * 1.3 % 2 < .35 ? 3 : 0, bob = t && !peck ? Math.floor(t * 3) % 2 : 0; r('rgba(30,12,16,.3)', x - 4, y, 9, 1);
    px(INK, -5, -7, 10, 6); px('#8d93a3', -4, -6, 8, 4); px('#6d7288', -3, -5, 5, 2); px('#e0e5ee', -4, -3, 7, 1); px(INK, -7, -6, 2, 3); px('#e07a5f', -1, -1, 1, 1); px('#e07a5f', 1, -1, 1, 1);
    px(INK, 2 + bob, -11 + peck, 5, 6); px('#5f7fa8', 3 + bob, -10 + peck, 3, 4); px('#6fbf9a', 3 + bob, -7 + peck, 3, 1); px(INK, 5 + bob, -9 + peck); px('#f2a03c', 7 + bob, -8 + peck, 2, 1);
  }

  crawl(dt) {
    const c = this.cat, cat = this.catName && c.x !== null && !c.den;
    this.bugs = this.bugs.filter(b => {
      b.age += dt; if (!this.people.has(b.of) || b.age > 900) b.over = true;
      if (b.over) b.end = (b.end || 0) + dt;
      if (this.calm.matches) return !b.over;
      if (b.over && (b.end > 25 || (!this.catName && b.end > 4))) { this.puff(b); return false; }
      const near = cat ? Math.hypot(c.x - b.x, c.y - b.y) : 1e9;
      if (!b.over && near < 34 && b.flee <= 0 && c.path.length) { // run!
        let best = null, far = 0; for (let i = 0; i < 8; i++) { const n = Math.floor(Math.random() * this.map.length); if (this.map[n]) continue; const x = n % this.gw * 8 + 4, y = Math.floor(n / this.gw) * 8 + 4, d = Math.hypot(x - c.x, y - c.y) - Math.hypot(x - b.x, y - b.y) * .4; if (d > far) { far = d; best = [x, y]; } }
        if (best) b.path = this.route(b.x, b.y, ...best); b.flee = 1.6;
      }
      b.flee -= dt;
      if (b.path.length) { this.walk(b, (b.over ? 9 : b.flee > 0 ? 115 : 20) * Math.min(dt, .2)); b.rest = 1 + Math.random() * 3; }
      else if (!this.free(b.x, b.y)) { const i = this.cell(b.x, b.y); b.x = i % this.gw * 8 + 4; b.y = Math.floor(i / this.gw) * 8 + 4; }
      else if ((b.rest -= dt) <= 0) for (let i = 0; i < 12; i++) { const x = b.x + (Math.random() - .5) * 130, y = b.y + (Math.random() - .5) * 90; if (this.free(x, y)) { b.path = this.route(b.x, b.y, x, y); break; } }
      return true;
    });
  }

  puff(b) { for (let i = 0; i < 14; i++) { const a = Math.random() * 6.28, v = 14 + Math.random() * 26; this.bits.push({ x: b.x, y: b.y - 3, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 14, c: ['#fff8ea', '#d8cdb8', '#ff8d7e'][i % 3], t: .5 + Math.random() * .4, s: 0 }); } }

  get prey() { // the bug the cat is after: a beaten one first, otherwise only now and then
    const c = this.cat, by = (a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y);
    return this.bugs.filter(b => b.over).sort(by)[0] || (c.hunt > 0 && this.bugs.slice().sort(by)[0]) || (this.bird && this.bird.mode === 'sit' && this.bird.t > 2.2 && this.bird) || null;
  }

  drawBug(b, t) {
    const x = Math.round(b.x), y = Math.round(b.y), go = b.path.length, f = go ? Math.floor(t * (b.flee > 0 ? 18 : 9)) % 2 : 0, s = b.right ? 1 : -1, r = (...a) => this.r(...a);
    r('rgba(30,12,16,.3)', x - 5, y, 11, 1); for (const i of [-3, 0, 3]) { r(INK, x + i + (f ? 1 : 0), y - 1, 1, 2); r(INK, x + i + (f ? 0 : 1), y - 7, 1, 1); }
    r(INK, x - 5, y - 6, 11, 6); r(b.over ? '#8d93a3' : '#d6453a', x - 4, y - 5, 9, 4); r(b.over ? '#b9c0cf' : '#ff8d7e', x - 3, y - 5, 5, 1); r(INK, x, y - 5, 1, 4); r(INK, x - 3, y - 3); r(INK, x + 3, y - 4);
    r(INK, x + s * 5 - (s < 0 ? 1 : 0), y - 5, 2, 4); r('#fff', x + s * 5, y - 4); r(INK, x + s * 7, y - 7 + f, 1, 2);
  }

  get catName() { const v = this.getAttribute('cat'); return this.off.includes('cat') ? '' : v === null ? 'Kylf' : v === 'none' ? '' : v; }

  pet() {
    const c = this.cat; c.love = 3; c.path = c.den ? c.path : []; if (!c.den) { c.mode = 'sit'; } c.t = Math.max(c.t, 6);
    for (let i = 0; i < 5; i++) this.hearts.push({ x: c.x - 8 + i * 4, y: c.y - 12, t: 1.5 + i * .12, s: i });
    if (this.sound && this.ctx && this.ctx.state === 'running') { const o = this.ctx.createOscillator(), g = this.ctx.createGain(), t = this.ctx.currentTime; o.type = 'triangle'; o.frequency.setValueAtTime(560, t); o.frequency.linearRampToValueAtTime(860, t + .12); o.frequency.linearRampToValueAtTime(500, t + .38); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.09, t + .04); g.gain.linearRampToValueAtTime(0, t + .4); o.connect(g).connect(this.ctx.destination); o.start(t); o.stop(t + .42); }
    this.dispatchEvent(new CustomEvent('cat-pet', { bubbles: true }));
  }

  prowl(dt) {
    const c = this.cat; this.hearts = this.hearts.filter(h => (h.t -= dt) > 0); if (c.love > 0) c.love -= dt;
    if (!this.catName || !this.W || c.x === null || this.calm.matches) return;
    const bot = this.robot; if (bot && bot.on) { if (this.alarm > 1.9) { bot.on = bot.rider = false; const i = this.cell(c.x, c.y); c.x = i % this.gw * 8 + 4; c.y = Math.floor(i / this.gw) * 8 + 4; } else { c.x = bot.x; c.y = bot.y; c.mode = 'sit'; c.t = 6; return; } }
    if (this.alarm > 1.9 && !c.path.length) { c.t = 0; c.fast = true; c.fright = true; } // that noise!
    const go = (x, y, mode, fast) => { const from = c.den ? [{ x: c.x, y: this.den[2] }] : []; c.path = [...from, ...this.route(c.x, from.length ? this.den[2] : c.y, x, y)]; c.exit = from[0] || null; c.next = mode; c.toDen = c.den = false; c.fast = fast; };
    if (this.bugs.length) { c.hunt = (c.hunt === undefined ? -3 : c.hunt) - dt; if (c.hunt < -26) c.hunt = 7; } else c.hunt = -12;
    const prey = !c.fright && c.love <= 0 && !(c.exit && c.path[0] === c.exit) && this.prey;
    if (prey) {
      if (prey.over && !c.den && Math.hypot(prey.x - c.x, prey.y - c.y) < 11) { this.bugs.splice(this.bugs.indexOf(prey), 1); this.puff(prey); c.path = []; c.fast = false; c.mode = 'sit'; c.t = 7; if (!this.bugs.some(b => b.over)) { this.hearts.push({ x: c.x, y: c.y - 12, t: 1.6, s: 1 }); } return; }
      if ((c.aim = (c.aim || 0) - dt) <= 0) { c.aim = .45; go(prey.x, prey.y, 'sit', true); }
    }
    if (c.path.length) { this.walk(c, (c.fast ? 95 : 30) * Math.min(dt, .2)); if (!c.path.length) { c.fast = false; c.mode = c.next; c.den = c.next === 'nap' && c.toDen; c.t = c.next === 'nap' ? 30 + Math.random() * 35 : 9 + Math.random() * 13; } return; }
    const send = (x, y, mode, fast, den) => { const from = c.den ? [{ x: c.x, y: this.den[2] }] : []; c.path = [...from, ...this.route(c.x, from.length ? this.den[2] : c.y, x, den ? this.den[2] : y)]; if (den) c.path.push({ x, y }); c.next = mode; c.toDen = Boolean(den); c.den = false; c.fast = Boolean(fast); };
    if (!c.fright && c.love <= 0) { // toys first, then dinner
      if (bot && bot.rider) { if (Math.hypot(c.x - bot.x, c.y - bot.y) < 4) { bot.on = true; return; } return send(bot.x, bot.y, 'sit', true); }
      const q = this.teaser, b = this.bowl;
      if (q && q.keen) { const s = [-1, 1].find(s => this.free(q.x + s * 19, q.y + 2)); if (s) { if (Math.hypot(c.x - q.x - s * 19, c.y - q.y - 2) > 3) send(q.x + s * 19, q.y + 2, 'swat', true); else c.mode = 'swat'; return; } }
      if (b && b.food > 0) { if (Math.hypot(c.x - b.x + 16, c.y - b.y) > 3) send(b.x - 16, b.y, 'eat', true); else { c.mode = 'eat'; if ((b.food -= dt / 10) <= 0) { b.food = 0; c.mode = 'sit'; c.t = 7; this.hearts.push({ x: c.x, y: c.y - 12, t: 1.6, s: 1 }); } } return; }
    }
    if (c.mode === 'swat' || c.mode === 'eat') { c.mode = 'sit'; c.t = Math.min(c.t, 6); }
    if ((c.t -= dt) > 0) return;
    const spots = [], now = performance.now(), sun = this.hour > 8 && this.hour < 17 && ['clear', 'cloudy'].includes(this.sky);
    const hard = [...this.people.values()].filter(p => p.busyFrom && now - p.busyFrom > 45000 && !p.path.length && !p.errand).sort((a, b) => a.busyFrom - b.busyFrom)[0];
    const add = (n, x, y, mode, den) => { for (let i = 0; i < n; i++) spots.push({ x, y, mode, den }); };
    if (!c.den) add(this.late() ? 5 : 3, this.den[0], this.den[1], 'nap', true);
    if (hard && !c.fright) { const d = this.desk(hard.seat); add(6, d.x + 27, d.y + 52, 'sit'); }
    if (sun && this.windows.length) { const w = this.windows[Math.floor(Math.random() * this.windows.length)]; if (this.free(w.x + 26, 70)) add(3, w.x + 26, 70, 'nap'); }
    if (this.tree) add(2, this.tree.x - 24, this.tree.y + 3, 'sit');
    const i = Math.floor(Math.random() * this.map.length); if (!this.map[i]) add(2, i % this.gw * 8 + 4, Math.floor(i / this.gw) * 8 + 4, 'sit');
    const to = spots[Math.floor(Math.random() * spots.length)]; c.fright = false; if (!to) { c.t = 2; return; }
    send(to.x, to.y, to.mode, c.fast, to.den);
  }

  drawCat(t) {
    const c = this.cat, x = Math.round(c.x), moving = c.path.length > 0, f = Math.floor(t * (c.fast ? 12 : 6)) % 2, act = !moving && ['swat', 'eat'].includes(c.mode) && c.love <= 0 ? c.mode : '', leap = act === 'swat' ? Math.max(0, Math.sin(t * 4.4)) : 0, y = Math.round(c.y), q = act === 'swat' && this.teaser;
    const pose = act === 'eat' ? 'eat' : act ? (leap > .15 ? 'swat' : 'sit') : moving ? (f ? 'trot' : 'walk') : c.mode === 'nap' ? (c.love > 0 ? 'nap' : Math.floor(t * .8) % 2 ? 'nap' : 'breathe') : c.love > 0 || t % 3.7 < .16 ? 'blink' : 'sit';
    const s = catSprite(pose, moving ? c.right : pose === 'swat' && q ? q.x > c.x : pose === 'eat');
    const ride = this.robot && this.robot.on ? 9 : 0;
    if (!c.den && !ride) { this.g.fillStyle = 'rgba(30,12,16,.3)'; this.g.fillRect(x - (moving ? 7 : 6), y - 1, moving ? 14 : 13, 2); }
    const left = x - (s.width >> 1), top = y - s.height + 1 - Math.round(leap * 7) - ride; this.g.drawImage(s, left, top);
    const hat = this.has('hat') && HATS[this.prog.hat]; if (hat && hat.length) { const [a, b] = SCALP[pose], flipped = moving ? c.right : pose === 'swat' && q ? q.x > c.x : pose === 'eat', was = this.pen; this.pen = this.g; spell((...z) => this.r(...z), hat, left + (flipped ? s.width - 1 - a : a) - (hat[0].length >> 1), top + b - hat.length, HAT_INK); this.pen = was; }
  }
});
