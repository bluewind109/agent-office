// Things that happen: visitors, power cuts, birthdays, the night robot, celebrations and comments.

part(class {
  /** Something worth a comment? Only facts that really happened. */
  notice(p, before, was, busy) {
    const s = p.a.status, task = p.a.task || '', fresh = s === 'working' && (before !== s || was !== task);
    if (busy(s) && !busy(before)) { p.files = {}; p.long = false; }
    if (s === 'done' && before !== 'done' && p.files && p.long) this.quote(p, 'finish', 1);
    if (s === 'error' && before !== s) this.quote(p, 'error', 1);
    if (s === 'holding' && before !== s) this.quote(p, 'helpers', .4);
    if (!fresh) return;
    const m = /^(Editing|Writing|Reading) (\S.*\.\w+)$/.exec(task);
    if (m) {
      const read = m[1] === 'Reading', key = (read ? 'r:' : 'w:') + m[2], n = (p.files = p.files || {})[key] = (p.files[key] || 0) + 1;
      if (!read && n === 5) this.quote(p, 'edit5', 1, m[2]); else if (!read && n === 10) this.quote(p, 'edit10', 1, m[2]); else if (read && n === 4) this.quote(p, 'read4', 1, m[2]);
    } else if (/\btests$/i.test(task)) this.quote(p, 'tests', .35); else if (/^Compiling/.test(task)) this.quote(p, 'compile', .3); else if (/^Searching the code|^Looking for files/.test(task)) this.quote(p, 'search', .12); else if (/^Searching the web/.test(task)) this.quote(p, 'web', .25);
  }

  quote(p, kind, chance = 1, file = '') { // rare on purpose, and never two at once
    if (!this.W || this.asleep || !this.fun('talk') || this.quip || this.hush > 0 || (p.quiet || 0) > performance.now() || p.a.status === 'waiting' || Math.random() > chance) return false;
    const pool = LINES[kind].filter(l => this.catName || !l.includes('Kylf')), name = [...file]; let l = pool[Math.floor(Math.random() * pool.length)];
    l = l.replace('Kylf', () => this.catName).replace('@', () => name.length > 24 ? name.slice(0, 16).join('') + '…' + name.slice(-6).join('') : file);
    this.quip = { p, text: l, t: 3.6 }; this.hush = 20; p.quiet = performance.now() + 60000; return true;
  }

  has(key) { return this.loot.has(key); }

  celebrate(key, name, text, title = `New: ${name}`) {
    this.news = { title, text, t: 9 }; this.talk(); this.play('done');
    const at = key === 'hat' ? this.cat : this.places && this.places[key] || (this.board ? { x: this.board.x + 19, y: 50 } : this.door); if (!this.W || this.asleep || this.calm.matches || at.x === null) return;
    for (let i = 0; i < 70; i++) { const a = -Math.PI / 2 + (Math.random() - .5) * 2.4, v = 40 + Math.random() * 70; this.bits.push({ x: at.x, y: (at.y || 60) - 14, vx: Math.cos(a) * v, vy: Math.sin(a) * v, c: BULBS[i % 5], t: 1.6 + Math.random() * 1.2, s: Math.random() * 6 }); }
  }

  order() { // a courier brings the pizza
    this.guest = { a: { id: '', name: '', status: 'idle' }, look: { ...lookOf('courier-3'), shirt: '#d6453a' }, x: this.door.x, y: WALL + 8, dir: 'front', path: this.route(this.door.x, WALL + 8, this.snack.x + 9, this.snack.y + 40), box: true, t: 1.8 };
  }

  get asking() { return [...this.people.values()].some(p => p.a.status === 'waiting' || p.a.status === 'error'); }

  happenings(dt) {
    const calm = this.calm.matches, g = this.guest, all = [...this.people.values()];
    if (g) {
      if (g.path.length) this.walk(g, 46 * Math.min(dt, .2));
      else if (g.box) { g.dir = 'back'; if ((g.t -= dt) < 1.1) { g.box = false; this.pizza = PIZZA(); if (!this.quip && this.fun('talk')) this.quip = { p: g, text: ['Pizza!', 'Six slices, still hot.', 'Who ordered this?'][Math.floor(Math.random() * 3)], t: 2.4 }; } }
      else if ((g.t -= dt) <= 0) { if (g.out) this.guest = null; else { g.out = true; g.t = 0; g.path = this.route(g.x, g.y, this.door.x, WALL + 8); } }
    }
    // birthdays: a cake all day, and one small party
    this.dayCheck = (this.dayCheck || 0) - dt;
    if (this.dayCheck <= 0) { this.dayCheck = 60; for (const p of all) p.cake = this.off.includes('surprises') ? '' : birthday(p.a.born); }
    const star = !calm && !this.asleep && all.find(p => p.cake && !this.partied.has(p.a.id));
    if (star && (this.cakeIn = (this.cakeIn === undefined ? 25 : this.cakeIn) - dt) <= 0 && !this.news && !this.asking) {
      this.partied.add(star.a.id); this.cakeIn = 40; const d = this.desk(star.seat); this.places.cake = { x: d.x - 20, y: d.y + 10 };
      this.celebrate('cake', star.a.name, `With us for ${star.cake} today. There is cake!`, `Happy birthday, ${star.a.name}!`); this.groove = 0;
    }
    if (calm || !all.length || !this.fun('surprises')) { this.bird = null; this.cut = null; this.power = 1; return; }
    // about one surprise in each office day
    const f = this.fate = this.fate || { at: this.passed + 1.5 + Math.random() * 3, kind: Math.random() < .5 ? 'bird' : 'cut' };
    if (this.passed >= f.at && !this.bird && !this.cut && !this.asking) {
      const dark = this.hour >= 19 || this.hour < 5;
      if (f.kind === 'bird' ? this.hour > 6.5 && this.hour < 18.5 : dark) { this.surprise(f.kind); this.fate = { at: this.passed + 18 + Math.random() * 8, kind: f.kind === 'bird' ? 'cut' : 'bird' }; }
    }
    // the power: it fades, it never flashes, and it comes back at once when somebody needs you
    if (this.cut) { const c = this.cut; c.t -= dt; if (c.t < 18 && !c.said) { c.said = true; this.anyone('candle'); } if (c.t <= 0 || this.asking) { this.cut = null; this.hush = 0; this.anyone('light'); } }
    const to = this.cut ? 0 : 1; this.power += Math.sign(to - this.power) * Math.min(Math.abs(to - this.power), dt / 1.2);
    const b = this.bird; if (b) this.flutter(b, dt);
  }

  surprise(kind) { // 'bird', 'cut' or 'pizza'
    if (kind === 'cut') this.cut = { t: 24 };
    else if (kind === 'pizza') { if (!this.guest && !this.pizza) this.order(); }
    else if (this.windows.length) { const w = this.windows[Math.floor(Math.random() * this.windows.length)], x = w.x + 14; this.bird = { x, y: 34, home: [x, 34], mode: 'fly', hops: 3 + Math.floor(Math.random() * 2), age: 0, t: 0, right: true }; this.perch(this.bird); }
  }

  anyone(kind) { this.hush = 0; const free = [...this.people.values()].filter(p => p.x !== null && !p.path.length && p.a.status !== 'waiting' && !this.chatting(p)); if (free.length) this.quote(free[Math.floor(Math.random() * free.length)], kind); }

  drawGuest(t) {
    const p = this.guest, x = Math.round(p.x), y = Math.round(p.y), f = p.path.length && t ? 1 + Math.floor(t * 7) % 2 : 0, r = (...a) => this.r(...a), ob = (...a) => this.ob(...a); r('rgba(30,12,16,.3)', x - 7, y - 2, 14, 3);
    this.g.drawImage(sprite(p.look, p.dir, f, false, '', false), x - 12, y - 28);
    const h = y - 25; ob('#d6453a', x - 7, h - 1, 14, 5, '#ff8d7e'); if (p.dir === 'front') { r(INK, x - 7, h + 4, 14, 2); r('#a8322a', x - 6, h + 4, 12, 1); r('#fff', x - 1, h, 3, 2); } else if (p.dir !== 'back') { const s = p.dir === 'left' ? -1 : 1; r(INK, x + (s < 0 ? -11 : 6), h + 2, 5, 3); r('#a8322a', x + (s < 0 ? -10 : 6), h + 3, 4, 1); }
    if (p.box && p.dir !== 'back') ob('#d9b98a', x - 9, y - 13, 19, 5, '#ecd3ab', '#a9855a'); else if (p.box) { r(INK, x - 10, y - 12, 2, 5); r(INK, x + 9, y - 12, 2, 5); r('#d9b98a', x - 9, y - 11, 1, 3); r('#d9b98a', x + 9, y - 11, 1, 3); }
  }

  get candles() { // where candles stand during a power cut
    const at = []; for (const p of this.people.values()) if (p.a.status !== 'idle' && !p.path.length) { const d = this.desk(p.seat); at.push([d.x + 13, d.y + 9]); }
    if (this.snack) at.push([this.snack.x + 1, this.snack.y + 2], [this.snack.x + 17, this.snack.y + 2]); if (this.game) at.push([this.game.x + 1, this.game.y - 45]); return at;
  }

  drawCakes(t) { // on the desk of whoever has a birthday
    for (const p of this.people.values()) if (p.cake) {
      const d = this.desk(p.seat), x = d.x - 21, y = d.y + 11, r = (...a) => this.r(...a), ob = (...a) => this.ob(...a);
      for (const [i, c] of [[0, '#e4572e'], [1, '#ffd36b'], [2, '#7cc8ff']]) { const s = t ? Math.round(Math.sin(t * .9 + i * 2)) : 0, a = d.x - 36 + i * 5 + s, b = d.y - 31 - [0, 7, 2][i]; for (let j = 0; j < 9; j++) r('#d8cdb8', Math.round(a + 2 + (d.x - 31 - a - 2) * j / 9), b + 9 + Math.round((d.y + 2 - b - 9) * j / 9), 1, 3); r(INK, a - 1, b + 1, 9, 7); r(INK, a + 1, b - 1, 5, 11); r(c, a, b + 1, 7, 6); r(c, a + 1, b, 5, 8); r('rgba(255,255,255,.7)', a + 1, b + 1, 2, 2); }
      ob('#ffb3d1', x - 8, y - 5, 17, 9, '#ffe3ee', '#d97aa3'); r('#fff', x - 7, y - 4, 15, 2); for (let i = 0; i < 4; i++) r('#fff', x - 6 + i * 4, y - 2, 2, 1 + i % 2); r('#8a4b32', x - 7, y + 1, 15, 1);
      for (let i = 0; i < 3; i++) { r(['#7cc8ff', '#ffd36b', '#7fd08a'][i], x - 4 + i * 4, y - 9, 1, 4); r('#ffb13c', x - 4 + i * 4, y - 11 - (t ? Math.floor(t * 5 + i) % 2 : 0), 1, 2); }
    }
  }

  sweep(dt) {
    if (!this.late()) this.swept = false;
    const all = [...this.people.values()], q = this.robot;
    if (this.calm.matches) { if (this.late() && !this.swept) { this.swept = true; for (const p of all) { const m = this.messy(p); if (m) m.n = m.balls = 0; } } this.robot = null; return; }
    if (!q) {
      if (!this.late() || this.swept || !all.some(p => this.messy(p))) return;
      this.swept = true; const c = this.cat; this.robot = { x: this.door.x, y: WALL + 8, path: [], wait: 1, todo: all.filter(p => this.messy(p)).sort((a, b) => a.seat - b.seat).map(p => p.a.id), rider: Boolean(this.catName) && Math.random() < .5, right: false };
      if (this.robot.rider) { this.robot.wait = 9; if (!c.den) c.path = []; }
      return;
    }
    if (q.rider && !q.on) { if ((q.wait -= dt) <= 0) q.rider = false; return; } // wait for the cat to hop on
    if (!q.on && (q.wait -= dt) > 0) return;
    if (q.path.length) { this.walk(q, 38 * Math.min(dt, .2)); return; }
    const p = q.at && this.people.get(q.at), m = p && this.messy(p);
    if (m) { if ((q.beat = (q.beat || 0) - dt) <= 0) { q.beat = .4; if (m.balls) m.balls--; else m.n--; } return; }
    q.at = q.todo.shift();
    if (q.at) { const w = this.people.get(q.at); if (!w) return; const d = this.desk(w.seat); q.path = this.route(q.x, q.y, d.x + 40, d.y + 47); return; }
    if (q.home) { this.robot = null; return; }
    q.home = true; if (q.on) { const c = this.cat, i = this.cell(q.x, q.y); c.x = i % this.gw * 8 + 4; c.y = Math.floor(i / this.gw) * 8 + 4; c.mode = 'sit'; c.t = 5; q.on = q.rider = false; }
    q.path = this.route(q.x, q.y, this.door.x, WALL + 8);
  }

  drawRobot(t) {
    const q = this.robot, x = Math.round(q.x), y = Math.round(q.y), r = (...a) => this.r(...a), blink = Math.floor(t * 3) % 2; r('rgba(30,12,16,.3)', x - 9, y - 1, 18, 3);
    this.ob('#cfd6e2', x - 9, y - 7, 18, 7, '#f4f7fb', '#8d93a3'); r('#7cc8ff', x - 7, y - 4, 14, 1); this.ob('#e7ecf4', x - 6, y - 10, 12, 4, '#fff'); r(INK, x - 4, y - 2, 3, 2); r(INK, x + 2, y - 2, 3, 2);
    if (!q.on) { r(INK, x, y - 14, 1, 4); r(blink ? '#6fe39a' : '#2f8a57', x - 1, y - 15, 3, 2); }
    if (!q.path.length && q.at) for (let i = 0; i < 3; i++) r('#d8cdb8', x - 14 + (Math.floor(t * 12) + i * 4) % 6, y - 3 + i % 3, 1, 1);
  }
});
