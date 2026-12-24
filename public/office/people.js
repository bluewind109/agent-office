// What agents do: walk, take a break, hand over work, and how they are drawn.

part(class {
  /** One agent hands work to another ('give'), or a helper brings the result back ('return'). */
  visit(from, to, kind = 'give') {
    if (!this.W || this.asleep || this.calm.matches) return;
    const p = this.people.get(kind === 'give' ? from : to), other = this.people.get(kind === 'give' ? to : from);
    if (!p || !other || p === other || p.x === null) return;
    const s = p.a.status, tied = s === 'waiting' || s === 'error' || (kind === 'return' && s !== 'done' && s !== 'idle');
    p.want = null;
    if (p.errand || tied) return this.fly(p, other.a.id); // cannot leave now: send a paper plane
    const crowd = [...this.people.values()].some(q => q.errand && q.errand.to === other.a.id);
    p.errand = { to: other.a.id, kind, side: crowd ? 1 : -1, wait: kind === 'return' ? 1.3 : .2, on: false, patience: 9 };
    if (kind === 'give') other.hurry = true; // do not keep the visitor waiting
  }

  fly(p, to) {
    const q = this.people.get(to); if (!q || !this.W || this.papers.length > 6) return;
    const d = this.desk(q.seat), x0 = p.x, y0 = p.y - 14; this.papers.push({ x0, y0, x1: d.x - 8, y1: d.y + 14, t: 0, T: Math.max(.7, Math.hypot(d.x - x0, d.y - y0) / 150), plane: true });
  }

  grid() {
    const w = this.gw = Math.floor(this.W / 8), h = this.gh = Math.floor((this.H - this.foot + 12) / 8);
    this.map = new Uint8Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = i * 8 + 4, y = j * 8 + 4;
      if (x < 7 || x > this.W - 7 || this.blocks.some(b => x > b[0] - 5 && x < b[2] + 5 && y > b[1] - 1 && y < b[3] + 3)) this.map[j * w + i] = 1;
    }
  }

  free(x, y) { const i = Math.floor(x / 8), j = Math.floor(y / 8); return i >= 0 && j >= 0 && i < this.gw && j < this.gh && !this.map[j * this.gw + i]; }

  cell(x, y) { // the nearest place to stand
    let best = 0, near = 1e9;
    for (let c = 0; c < this.map.length; c++) if (!this.map[c]) { const d = (c % this.gw * 8 + 4 - x) ** 2 + (Math.floor(c / this.gw) * 8 + 4 - y) ** 2; if (d < near) { near = d; best = c; } }
    return best;
  }

  route(x0, y0, x1, y1) {
    const w = this.gw, a = this.cell(x0, y0), b = this.cell(x1, y1), from = new Int32Array(this.map.length).fill(-1), q = [b];
    from[b] = b;
    for (let i = 0; i < q.length && from[a] < 0; i++) { const c = q[i], cx = c % w; for (const d of [1, -1, w, -w]) { const n = c + d; if (n < 0 || n >= from.length || from[n] >= 0 || this.map[n] || (d === 1 && cx === w - 1) || (d === -1 && cx === 0)) continue; from[n] = c; q.push(n); } }
    const pts = []; let c = a, dir = 0;
    if (from[a] < 0) return [{ x: x1, y: y1 }];
    while (c !== b) { const n = from[c]; if (n - c !== dir) { pts.push({ x: c % w * 8 + 4, y: Math.floor(c / w) * 8 + 4 }); dir = n - c; } c = n; }
    pts.push({ x: b % w * 8 + 4, y: Math.floor(b / w) * 8 + 4 }, { x: x1, y: y1 });
    return pts;
  }

  goal(p) {
    const d = this.desk(p.seat), seat = [d.x, d.y + 41, 'back', 2];
    if (this.roving(p)) { const q = this.people.get(p.errand.to), e = this.desk(q ? q.seat : p.seat); return [e.x + 20 * p.errand.side, e.y + 51]; }
    if (p.a.status !== 'idle') return seat;
    if (p.spot === null) {
      const used = new Set([...this.people.values()].map(q => q.spot)), open = this.spots.filter(s => !used.has(s));
      if (p.want && open.includes(p.want)) { p.spot = p.want; p.act = p.wish || p.want[5] || 'rest'; } else this.choose(p, open);
      p.want = p.wish = null; p.at = 0; p.last = p.act;
      if (p.spot && p.spot[5] === 'pong') this.invite = this.spots.find(s => s[5] === 'pong' && s !== p.spot && !used.has(s)) || null; // nobody plays alone
    }
    return p.spot || seat; // the lounge is full: rest at the desk
  }

  choose(p, open) { // something new each time, and the favourite more often
    const love = LOVES[jobOf(p.a)], all = [], calm = this.calm && this.calm.matches, taken = act => [...this.people.values()].some(q => q !== p && q.spot && q.act === act);
    const add = (s, act, n) => all.push([s, act, n * (act === love ? 2.5 : 1) * (act === p.last ? .12 : 1)]);
    const plain = !this.fun('breaks'); if (plain && open.some(s => !s[5])) open = open.filter(s => !s[5]);
    for (const s of open) {
      if (s[5] === 'dance') continue;
      if (s[5] === 'feed') { if (this.catName && !this.bowl.food && !(performance.now() - this.fed < 150000)) add(s, 'feed', 1.2); continue; }
      if (s[5]) { add(s, s[5], s[5] === 'pong' ? .55 : 1); continue; }
      add(s, 'rest', s[3] ? .5 : .6); if (plain) continue; add(s, 'music', .3);
      if (s[3]) add(s, 'read', 1.1); else { add(s, 'stretch', .25); if (this.catName && !calm && !taken('tease')) add(s, 'tease', .25); }
    }
    let n = Math.random() * all.reduce((sum, q) => sum + q[2], 0); const got = all.find(q => (n -= q[2]) <= 0) || all[0];
    p.spot = got ? got[0] : undefined; p.act = got ? got[1] : 'rest'; p.keen = Math.random() < .75;
  }

  roving(p) { return Boolean(p.errand && p.errand.on); }

  settle(p) { p.errand = null; if (p.a.status !== 'idle') p.spot = null; const g = this.goal(p); p.x = g[0]; p.y = g[1]; p.path = []; p.roam = ACTS[p.act || 'rest'][0] + Math.random() * 16; p.hold = p.act === 'read'; }

  go(p, keep) { // keep = same destination, new route
    if (!this.W || p.x === null) return;
    const off = !p.path.length && p.spot && p.spot[3] ? [{ x: p.x, y: p.spot[4] }] : []; // step down in front of the couch first
    if (!keep) p.spot = null;
    if (this.still && this.still.matches) return this.settle(p);
    const g = this.goal(p), start = [p.x, off.length ? off[0].y : p.y]; let way = [];
    if (!keep && p.spot && p.act === 'read' && this.books) { way = this.route(...start, ...this.books); if (way.length) way[way.length - 1].take = true; start.splice(0, 2, ...this.books); } // fetch a book on the way
    p.path = [...off, ...way, ...this.route(...start, g[0], g[4] || g[1])]; if (g[4]) p.path.push({ x: g[0], y: g[1] });
    p.hold = Boolean(p.spot) && p.act === 'read' && !way.length; p.roam = ACTS[p.spot ? p.act : 'rest'][0] + Math.random() * (p.act === 'stretch' ? 5 : 16);
  }

  walk(o, left) {
    while (o.path.length && left > 0) {
      const t = o.path[0], dx = t.x - o.x, dy = t.y - o.y, d = Math.hypot(dx, dy);
      if (d <= left) { o.x = t.x; o.y = t.y; o.path.shift(); left -= d; if (t.take) o.hold = true; }
      else { o.x += dx / d * left; o.y += dy / d * left; o.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'back' : 'front'; if (Math.abs(dx) > .5) o.right = dx > 0; left = 0; }
    }
  }

  resting(p) { return p.x !== null && p.a.status === 'idle' && !p.errand && !p.path.length && Boolean(p.spot); }

  get gamer() { return [...this.people.values()].find(p => this.resting(p) && p.spot[5] === 'play') || null; }

  late() { return this.hour >= 22 || this.hour < 6; }

  dozing(p) { return this.late() && this.resting(p) && Boolean(p.spot[3]) && !this.chatting(p) && !(p.cheer > 0); }

  chatting(p) { return Boolean(this.chat && (this.chat.a === p || this.chat.b === p)); }

  get match() { const two = [...this.people.values()].filter(p => this.resting(p) && p.spot[5] === 'pong'); return two.length === 2 ? two.sort((a, b) => a.x - b.x) : null; }

  get teaser() { return [...this.people.values()].find(p => this.resting(p) && p.act === 'tease' && !this.chatting(p)) || null; }

  begin(p) { // they arrived
    if (p.act === 'stretch') { const q = [...this.people.values()].filter(q => q !== p && this.resting(q) && q.act === 'rest' && !q.spot[3] && !this.chatting(q) && Math.hypot(q.x - p.x, q.y - p.y) < 110)[0]; if (q) { q.act = q.last = 'stretch'; q.at = .01; q.roam = p.roam; } } // stretching is catching
    if (p.act === 'snack') this.slice(p);
    if (p.a.id === this.selected) this.talk();
  }

  slice(p) { const z = this.pizza; if (!z || !z.left || z.ate.has(p)) { p.act = 'rest'; return; } z.left--; z.ate.add(p); p.act = p.last = 'snack'; p.at = .01; p.roam = 9 + Math.random() * 4; if (p.a.id === this.selected) this.talk(); }

  together(dt, free) { // the pizza and the dance break
    if (!this.fun('breaks')) return;
    const calm = this.calm.matches, h = this.hour, meal = h >= 12 && h < 13.5 ? 'lunch' : h >= 19 && h < 20.5 ? 'dinner' : '', easy = free.filter(p => LOOSE.includes(p.act) && !p.spot[5] && !this.chatting(p) && !this.dozing(p));
    if (!meal) this.meal = '';
    else if (this.meal !== meal && free.length) { this.meal = meal; if (calm || !this.fun('surprises')) this.pizza = PIZZA(); else if (!this.guest) this.order(); }
    const z = this.pizza;
    if (z) {
      for (const p of easy) if (z.left && !z.ate.has(p) && this.near.includes(p.spot)) this.slice(p);
      if (!calm && z.left && (z.call -= dt) <= 0) {
        z.call = 1.6; const used = new Set([...this.people.values()].map(q => q.spot)), s = this.near.find(s => !used.has(s)), p = easy.find(p => !z.ate.has(p) && p.act !== 'snack');
        if (s && p) { p.want = s; p.wish = 'snack'; this.go(p); }
      }
      if ((z.t -= dt) <= 0 || (!z.left && !free.some(p => p.act === 'snack'))) { this.pizza = null; if (calm) for (const p of free) if (p.act === 'snack') p.act = 'rest'; }
    }
    const d = this.dance;
    if (d) {
      const on = free.filter(p => p.act === 'dance'); if (on.length) d.t -= dt; else d.wait -= dt;
      if (d.t <= 0 || d.wait <= 0) { this.dance = null; this.groove = (150 + Math.random() * 150) * (this.has('record') ? .6 : 1); for (const p of this.people.values()) if (p.act === 'dance' && p.spot && p.a.status === 'idle' && !p.errand) this.go(p); }
    } else if (!calm && !z && !this.late() && (this.groove -= dt) <= 0) {
      const floor = this.spots.filter(s => s[5] === 'dance'), who = easy.sort(() => Math.random() - .5).slice(0, Math.min(4, floor.length)); this.groove = 12;
      if (who.length > 1) { this.dance = { t: this.has('record') ? 20 : 13, wait: 25 }; who.forEach((p, i) => { p.want = floor[i]; p.wish = 'dance'; this.go(p); }); }
    }
    for (const p of free) if (p.act === 'feed' && this.bowl && p.at > 3 && p.at < 4 && !this.bowl.food) { this.bowl.food = 1; this.fed = performance.now(); }
  }

  breaks(dt) {
    this.together(dt, [...this.people.values()].filter(p => this.resting(p)));
    const free = [...this.people.values()].filter(p => this.resting(p));
    if (this.invite && !this.calm.matches) { // find a partner for table tennis
      const s = this.invite, q = free.filter(p => !p.spot[5] && LOOSE.includes(p.act) && !this.chatting(p) && !this.dozing(p)).sort((a, b) => Math.hypot(a.x - s[0], a.y - s[1]) - Math.hypot(b.x - s[0], b.y - s[1]))[0];
      if (q) { q.want = s; this.invite = null; this.go(q); }
    }
    const c = this.chat;
    if (c) {
      if (!this.resting(c.a) || !this.resting(c.b)) this.chat = null;
      else if ((c.t -= dt) <= 0) { if (c.line === 0) { c.line = 1; c.t = 2.8; } else { this.chat = null; this.lull = 9 + Math.random() * 12; } }
    } else if (this.fun('talk') && (this.lull -= dt) <= 0) {
      this.lull = 4;
      const pairs = []; for (const a of free) for (const b of free) if (a !== b && [a, b].every(q => !q.spot[5] && ['rest', 'read', 'snack'].includes(q.act)) && Math.hypot(a.x - b.x, a.y - b.y) < 72) pairs.push([a, b]);
      const pair = pairs[Math.floor(Math.random() * pairs.length)];
      if (pair) {
        const cat = this.catName, pool = [...CHATS, ...(cat ? [...CAT_CHATS, ...CAT_CHATS] : []), ...SKY_CHATS[this.sky], ...SKY_CHATS[this.sky], ...(this.late() ? [...NIGHT_CHATS, ...NIGHT_CHATS] : []), ...(this.season === 'christmas' && cat ? XMAS_CHATS : [])].filter(q => q !== this.lastChat);
        const words = this.lastChat = pool[Math.floor(Math.random() * pool.length)];
        this.chat = { a: pair[0], b: pair[1], words: words.map(w => w.replace('@', cat)), line: 0, t: 2.6 };
      }
    }
  }

  playful(t) { // the ball, watering cans, hearts and sleepy z's, drawn after the light
    const two = this.match, r = (...a) => this.r(...a);
    if (two && t) {
      const b = this.table2, beat = t * 1.15, f = beat % 1, back = Math.floor(beat) % 2, u = back ? 1 - f : f, hop = Math.abs(Math.sin((f < .55 ? f / .55 * .5 + .5 : (f - .55) / .45) * Math.PI));
      r('#fff', Math.round(b.x - 27 + u * 54), Math.round(b.y + 9 + Math.sin(Math.floor(beat) * 2.4) * 5 * f - hop * 11), 2, 2);
      for (const [p, s, hit] of [[two[0], 1, back ? f > .82 : f < .18], [two[1], -1, back ? f < .18 : f > .82]]) { const px = Math.round(p.x + s * (hit ? 9 : 7)), py = Math.round(p.y - (hit ? 15 : 11)); r(INK, px - 2, py - 3, 5, 6); r(s > 0 ? '#e4572e' : '#3f6f9e', px - 1, py - 2, 3, 4); r('#c9a35c', px, py + 3, 1, 2); }
    }
    if (this.game && this.power > .5) { // the machine's screen and sign glow
      const { x, y } = this.game, u = t * 1.4, on = Math.floor(t * 2) % 2;
      r('#141030', x - 8, y - 32, 16, 13); for (let i = 0; i < 6; i++) r('#8a86c8', x - 8 + (((i * 5 - Math.floor(t * 6)) % 16) + 16) % 16, y - 31 + i * 7 % 12);
      const cx = x - 1 + Math.round(Math.sin(u) * 4), cy = y - 25 + Math.round(Math.cos(u * .7) * 3); r('#a99cf0', cx - 2, cy + 1, 5, 1); r('#2c2a36', cx - 1, cy - 1, 3, 2); r('#e6f06a', cx - 1, cy); r('#e6f06a', cx + 1, cy);
      const j = Math.floor(t * 5) % 22; if (j < 15) r('#c9a35c', x + 6 - j, y - 29 + j % 3, 2, 2); if (on) r('#ff6fb0', cx + 4, cy);
      r(on ? '#ffd36b' : '#ff9fd0', x - 10, y - 43, 20, 1); r(on ? '#ff9fd0' : '#ffd36b', x - 10, y - 37, 20, 1); // a cat face on the sign
      r('#e6f06a', x - 3, y - 41, 2, 2); r('#e6f06a', x + 2, y - 41, 2, 2); r('#ff9fb0', x, y - 39); for (const s of [-1, 1]) { r('#8f8ca3', x + (s < 0 ? -7 : 5), y - 40, 3, 1); r('#8f8ca3', x + (s < 0 ? -7 : 5), y - 38, 3, 1); }
    }
    for (const p of this.people.values()) {
      if (this.resting(p) && p.spot[5] === 'play' && !this.chatting(p)) { const tap = Math.floor(t * 6 + p.look.seed) % 2, x = Math.round(p.x), y = Math.round(p.y); r(p.look.skin, x - 7, y - 16 - tap, 3, 2); r(p.look.skin, x + 5, y - 17 + tap, 3, 2); }
      if (this.resting(p) && p.spot[5] === 'water' && !this.chatting(p)) {
        const s = p.spot[2] === 'right' ? 1 : -1, x = Math.round(p.x) + s * 8, y = Math.round(p.y) - 12, pour = (t + p.look.seed) % 5 < 2.6;
        this.ob('#5b93c4', x - 3, y - 1, 7, 6, '#8fc0e4'); r(INK, x + s * 4, y - (pour ? 0 : 2), 2, 2); r('#5b93c4', x - 1, y - 3, 3, 1);
        if (pour && t) for (let i = 0; i < 3; i++) r('#a9dcf5', x + s * (5 + i % 2), y + 2 + Math.floor((t * 16 + i * 4) % 10), 1, 2);
      }
      if (this.resting(p) && (p.act === 'music' || p.act === 'dance') && !this.dozing(p) && !this.chatting(p)) for (let i = 0; i < 2; i++) { const f = t ? (t * .4 + i * .5 + p.look.seed * .17) % 1 : .3 + i * .3, x = Math.round(p.x + (i ? 9 : -11) + Math.sin(f * 9) * 2), y = Math.round(p.y - 22 - f * 14); if (f < .9) { r(INK, x - 1, y - 1, 3, 3); r(INK, x + 1, y - 6, 3, 4); const k = BULBS[(i + Math.floor(p.look.seed)) % 5]; r(k, x, y, 2, 1); r(k, x + 1, y - 5, 1, 5); r(k, x + 2, y - 5, 1, 1); } }
      if (this.dozing(p)) for (let i = 0; i < 2; i++) { const f = t ? (t * .45 + i * .5 + p.look.seed * .13) % 1 : .3 + i * .4, x = Math.round(p.x + 5 + f * 7 + i), y = Math.round(p.y - 26 - f * 12), n = f > .4 ? 4 : 3; if (f < .92) { r('#fff', x, y, n, 1); r('#fff', x, y + n - 1, n, 1); for (let j = 1; j < n - 1; j++) r('#fff', x + n - 1 - j, y + j); } }
    }
    const c = this.cat, dark = this.catName && c.x !== null && !c.path.length ? skyAt(this.hour).dark : 0;
    if (dark > .3) { this.g.globalAlpha = .5 * dark; this.drawCat(t); this.g.globalAlpha = 1; } // a black cat at night still needs to be seen
    for (const h of this.hearts) { const x = Math.round(h.x + Math.sin(h.t * 5 + h.s) * 2), y = Math.round(h.y - (2 - h.t) * 12); r('#ff6b8a', x - 2, y - 1, 2, 2); r('#ff6b8a', x + 1, y - 1, 2, 2); r('#ff6b8a', x - 2, y, 5, 2); r('#ff6b8a', x - 1, y + 2, 3, 1); r('#ff6b8a', x, y + 3); r('#ffc2cf', x - 1, y - 1); }
  }

  run(p, dt) { // one step of an errand: wait, walk over, hand the paper across, go back
    const e = p.errand, q = this.people.get(e.to);
    if (!q) { p.errand = null; return this.go(p); }
    if (!e.on) { if ((e.wait -= dt) <= 0 && !p.path.length) { e.on = true; this.go(p); } return; }
    if (p.path.length) return;
    p.dir = e.side > 0 ? 'left' : 'right';
    if (e.hand === undefined) {
      const here = !q.path.length && !q.errand && q.a.status !== 'idle';
      if (e.kind === 'give' && !here && (e.patience -= dt) > 0) return; // wait for them to sit down
      const d = this.desk(q.seat); e.hand = .8;
      this.papers.push({ x0: p.x - 6 * e.side, y0: p.y - 12, x1: d.x - 24 + (e.side < 0 ? 0 : 38), y1: d.y + 13, t: 0, T: .45 });
    } else if ((e.hand -= dt) <= 0) { p.errand = null; p.hurry = p.a.status !== 'idle'; this.go(p); }
  }

  up(p) { const s = p.a.status; return !p.path.length && !this.roving(p) && (s === 'waiting' || s === 'done' || (p.cheer > 0 && s !== 'idle')); } // out of the chair, facing you

  loose(t) { // paper in the air and confetti, drawn after the light
    for (const q of this.papers) {
      const f = q.t / q.T, x = Math.round(q.x0 + (q.x1 - q.x0) * f), y = Math.round(q.y0 + (q.y1 - q.y0) * f - Math.sin(f * Math.PI) * (q.plane ? 22 : 7));
      if (!q.plane) { this.ob('#fff8ea', x - 3, y - 4, 7, 8); this.r('#a79c88', x - 1, y - 2, 3, 1); this.r('#a79c88', x - 1, y, 3, 1); continue; }
      const s = q.x1 < q.x0 ? -1 : 1;
      ['oo........', 'oWWoo.....', '.oWWWWoo..', '..oWWWWWWo', '..oDDDDoo.', '.oDDoo....', 'ooo.......'].forEach((row, j) => [...row].forEach((c, i) => { if (c !== '.') this.r({ o: INK, W: '#ffffff', D: '#b9cbdd' }[c], x + s * (i - 5), y + j - 3); }));
    }
    for (const b of this.bits) { const flat = Math.sin(b.t * 9 + b.s) > 0; this.r(b.c, Math.round(b.x), Math.round(b.y), flat ? 3 : 2, flat ? 1 : 2); }
  }

  standY(p) { return this.up(p) ? p.y + 12 : !p.path.length && p.spot && p.spot[3] ? p.y + .5 : p.y; }

  person(p, t) {
    const L = p.look, s = p.a.status, x = Math.round(p.x), tt = t + L.seed, blink = tt % 4.3 < .13;
    const put = (c, y, dx = 0) => this.g.drawImage(c, x - 12 + dx, Math.round(y) - 28);
    const shade = y => { this.g.fillStyle = 'rgba(30,12,16,.32)'; this.g.fillRect(x - 7, y - 2, 14, 3); this.g.fillRect(x - 5, y - 3, 10, 5); };
    if (p.path.length) { const f = Math.floor(t * 7) % 4; shade(Math.round(p.y)); put(sprite(L, p.dir, [1, 0, 2, 0][f]), p.y - (f % 2 ? 0 : 1)); if (this.roving(p)) this.carry(p, x); else if (p.hold && p.dir !== 'back') this.ob('#80538c', x + { left: -9, right: 3, front: -4 }[p.dir], Math.round(p.y) - 11, p.dir === 'front' ? 9 : 6, 7, '#a678b3'); return; }
    if (this.roving(p)) { shade(Math.round(p.y)); put(sprite(L, p.dir, 0, false, '', blink), p.y); if (p.errand.hand === undefined) this.carry(p, x); return; }
    if (this.up(p)) { // up from the chair and facing you
      const y = p.y + 12, up = t ? Math.floor(t * 4) % 2 : 0; shade(y);
      return put(sprite(L, 'front', up, false, s === 'waiting' ? 'wave' : 'cheer', blink), y - (s === 'waiting' ? 0 : up * 3));
    }
    if (s === 'idle' && p.spot) {
      const sit = p.spot[3]; if (!sit) shade(p.y);
      if (p.cheer > 0 && !sit) { const hop = Math.floor(t * 4) % 2; return put(sprite(L, 'front', hop, false, 'cheer', blink), p.y - hop * 3); }
      if (p.act && p.act !== 'rest' && !this.dozing(p) && (!this.chatting(p) || sit)) { if (this.doing(p, t, x, put, blink)) return; }
      const c = this.chat, turn = this.chatting(p) && !sit ? ((c.a === p ? c.b : c.a).x < p.x ? 'left' : 'right') : p.spot[2];
      return put(sprite(L, turn, 0, sit ? 'couch' : false, turn === 'front' && !this.dozing(p) ? 'mug' : '', blink || this.dozing(p)), p.y - (tt % 3 < .25 && !sit ? 1 : 0));
    }
    const tap = s === 'working' && t ? Math.floor(tt * 7) % 2 : 0;
    put(sprite(L, 'back', 0, true), p.y - 2 + (s === 'thinking' && tt % 2.4 < 1.2 ? 1 : 0));
    if (s !== 'idle' && s !== 'holding') { this.r(L.skin, x - 8, Math.round(p.y) - 27 - tap, 3, 2); this.r(L.skin, x + 5, Math.round(p.y) - 28 + tap, 3, 2); }
  }

  shaking(p) { return Boolean(this.tree) && this.resting(p) && p.act === 'season' && p.look.seed % 2 < 1 && p.at > .6 && p.at < 8; }

  box6(x, y) { // an open pizza box, seen from above
    this.ob('#d9b98a', x - 9, y - 1, 19, 13, '#ecd3ab', '#a9855a'); const n = this.pizza.left, at = [[-7, 0], [-1, 0], [5, 0], [-7, 5], [-1, 5], [5, 5]];
    for (let i = 0; i < n; i++) { const [a, b] = at[i]; this.r('#c9803a', x + a - 1, y + b, 5, 1); this.r('#ffcf5a', x + a - 1, y + b + 1, 5, 4); this.r('#d64f45', x + a + i % 2, y + b + 2, 2, 2); }
  }

  doing(p, t, x, put, blink) { // one break activity. Says no when the plain pose will do
    const L = p.look, y = Math.round(p.y), tt = t + L.seed, sit = p.spot[3] ? 'couch' : false, r = (...a) => this.r(...a), ob = (...a) => this.ob(...a);
    const lean = (c, dy, dx) => { const u = Math.round(dy) - 28; [[0, 17, 1], [17, 6, .5], [23, 9, 0]].forEach(([a, h, k]) => this.g.drawImage(c, 0, a, 24, h, x - 12 + Math.round(dx * k), u + a, 24, h)); };
    const hands = (a, b, h) => { r(L.skin, x + a, y + h, 2, 3); r(L.skin, x + b, y + h, 2, 3); };
    if (p.act === 'read') {
      put(sprite(L, 'front', 0, sit, '', blink || tt % 6 < 3 && tt % 1.4 < .1), p.y); const turn = t && tt % 5 < .5;
      ob('#80538c', x - 8, y - 11, 17, 9); r('#fff8ea', x - 7, y - 11, 7, 7); r('#fff8ea', x + 1, y - 11, 7, 7); r('#b7a584', x, y - 11, 1, 7);
      for (let i = 0; i < 3; i++) { r('#b9ac93', x - 6, y - 9 + i * 2, 5, 1); r('#b9ac93', x + 2, y - 9 + i * 2, 5 - i % 2, 1); }
      if (turn) { const f = Math.round((tt % 5) / .5 * 7); r('#fff', x + 5 - f, y - 13, 3, 8); r('#b7a584', x + 5 - f, y - 13, 1, 8); } hands(-9, 8, -7); return true;
    }
    if (p.act === 'music') {
      const d = t ? Math.round(Math.sin(tt * 3.1) * 1.6) : 0, c = sprite(L, 'front', 0, sit, '', t ? tt % 7 > 2 : false); lean(c, p.y - (t && tt * 3.1 % 3.14 < 1 ? 1 : 0), d);
      const h = y - 24 - (t && tt * 3.1 % 3.14 < 1 ? 1 : 0); r(INK, x - 6 + d, h - 1, 12, 3); r('#e4572e', x - 5 + d, h, 10, 1); r(INK, x - 9 + d, h + 6, 4, 7); r('#e4572e', x - 8 + d, h + 7, 2, 5); r(INK, x + 5 + d, h + 6, 4, 7); r('#e4572e', x + 6 + d, h + 7, 2, 5); return true;
    }
    if (p.act === 'stretch') {
      const u = t ? performance.now() / 1000 % 4.4 : 1; // together with whoever joined
      lean(sprite(L, 'front', 0, false, u < 3.6 ? 'cheer' : '', u > .4 && u < 3.2), p.y - (u < .9 ? 1 : 0), u < .9 || u > 3.4 ? 0 : u < 2.1 ? -4 : 4); return true;
    }
    if (p.act === 'dance') {
      if (!t) return false; const i = this.spots.indexOf(p.spot), b = Math.floor(t * 4), move = Math.floor(b / 8 + i) % 4, up = b % 2, side = up ? -3 : 3;
      if (move === 0) put(sprite(L, 'front', up + 1, false, 'cheer', false), p.y - up * 3);
      else if (move === 1) lean(sprite(L, 'front', up + 1, false, up ? 'wave' : '', false), p.y, side);
      else if (move === 2) put(sprite(L, ['front', 'left', 'back', 'right'][b % 4], 0, false, '', false), p.y - up); // a spin
      else lean(sprite(L, 'front', 0, false, 'cheer', b % 4 === 0), p.y - up, side);
      return true;
    }
    if (p.act === 'snack') {
      const bite = Math.min(3, Math.floor(p.at / 2.6)), munch = t && tt % 1.4 < .7 ? 1 : 0, dir = sit ? 'front' : p.spot[2], s = dir === 'left' ? -1 : 1; put(sprite(L, dir, 0, sit, '', blink), p.y);
      const a = x + (dir === 'front' ? 1 : s * 6) - (s < 0 ? 5 : 0), b = y - 13 - munch * 2; if (bite < 3) { r(INK, a - 1, b - 1, 8 - bite * 2, 7); r('#c9803a', a, b, 6 - bite * 2, 2); r('#ffcf5a', a, b + 2, 6 - bite * 2, 2); r('#ffcf5a', a + 1, b + 4, Math.max(1, 4 - bite * 2), 1); r('#d64f45', a + 1, b + 2, 2, 1); r(L.skin, a + 1, b + 5, 2, 2); }
      return true;
    }
    if (p.act === 'tease') {
      const s = this.cat.x < p.x ? -1 : 1, w = Math.sin(t * 4.4); put(sprite(L, s < 0 ? 'left' : 'right', 0, false, '', blink), p.y);
      const hx = x + s * 6, hy = y - 11, ex = x + s * 17, ey = y - 25 + Math.round(w * 2); for (const [c, o] of [[INK, 1], ['#e0b96a', 0]]) for (let i = 0; i <= 16; i++) r(c, Math.round(hx + (ex - hx) * i / 16), Math.round(hy + (ey - hy) * i / 16) + o, 1, 1); r(L.skin, hx - 1, hy, 3, 3);
      const fx = ex + Math.round(w * 3), fy = ey + 7; r('#f3e7cd', ex, ey + 1, 1, 6); r(INK, fx - 2, fy - 1, 5, 6); r('#ff6fb0', fx - 1, fy, 3, 3); r('#ffd36b', fx, fy + 3, 1, 2); return true;
    }
    if (p.act === 'feed') {
      put(sprite(L, 'left', 0, false, '', blink), p.y); const pour = p.at > .8 && p.at < 3.2 || !t, h = y - (pour ? 15 : 12); ob('#e08a3c', x - 13, h, pour ? 10 : 8, pour ? 7 : 10, '#f5ad68', '#b0652a'); r('#fff8ea', x - 10, h + 2, 4, 3); r('#2c2a36', x - 9, h + 3, 2, 1); r(L.skin, x - 6, h + 4, 3, 3);
      if (pour && t) for (let i = 0; i < 4; i++) r('#b9743f', x - 15 + i * 7 % 4, y - 11 + Math.floor((t * 20 + i * 3) % 7), 1, 1); return true;
    }
    if (p.act === 'season') {
      if (this.shaking(p)) { const j = t && tt % 2 < 1.1 ? Math.floor(t * 12) % 3 - 1 : 0; put(sprite(L, 'front', 0, false, '', blink), p.y); this.present(x - 6 + j, y - 11 - (j ? 1 : 0)); hands(-8 + j, 6 + j, -7); return true; }
      if (this.tree) { const reach = !t || tt % 2.6 < 1.7; put(sprite(L, 'back', 0, false, reach ? 'wave' : '', false), p.y); if (reach) { r(INK, x + 5, y - 24, 5, 5); r(BULBS[Math.floor(tt / 2.6) % BULBS.length], x + 6, y - 23, 3, 3); } return true; }
      const boo = !t || tt % 3.4 < 1.6, h = boo ? y - 22 : y - 12; put(sprite(L, 'front', 0, false, '', blink), p.y - (boo ? 1 : 0)); // a pumpkin for a face
      ob('#e07b28', x - 7, h, 15, 11, '#f09a45', '#b55d18'); r('#3d8558', x - 1, h - 2, 3, 3); r(INK, x - 4, h + 3, 3, 2); r(INK, x + 2, h + 3, 3, 2); r(INK, x - 3, h + 7, 7, 1); hands(-9, 8, h - y + 5); return true;
    }
    return false;
  }

  // Night comes from multiplying the room by a light map; lamps and screens add to it.
  carry(p, x) { const y = Math.round(p.y), a = { left: -10, right: 4, front: -3, back: 4 }[p.dir]; this.ob('#fff8ea', x + a, y - 15, 7, 8); this.r('#a79c88', x + a + 2, y - 13, 3, 1); this.r('#a79c88', x + a + 2, y - 11, 3, 1); }

  icon(p, t) {
    const real = p.a.status, s = p.mood && real !== 'waiting' ? (p.mood.ok ? 'done' : 'error') : real, r = (...a) => this.r(...a);
    if (p.path.length || this.roving(p) || (real === 'idle' && (p.cheer > 0 || this.chatting(p) || this.dozing(p))) || (real === 'idle' && (!p.spot || p.spot[2] !== 'front' || (p.act && p.act !== 'rest')))) return;
    const up = this.up(p), desk = real !== 'idle' && !up;
    const x = Math.round(p.x) + (desk ? 21 : 0), y = Math.round(this.standY(p)) - (desk ? 6 : up ? 27 : 25) - (s === 'waiting' && t && Math.floor(t * 3) % 2 ? 1 : 0);
    const bg = { waiting: '#f4c64a', error: '#ff8d7e' }[s] || '#fffaf0';
    r(INK, x - 9, y - 15, 18, 14); r(INK, x - 8, y - 16, 16, 16); r(bg, x - 8, y - 14, 16, 12); r(bg, x - 7, y - 15, 14, 14);
    if (desk) { r(INK, x - 10, y - 9, 1, 3); r(bg, x - 9, y - 9, 2, 3); } else { r(INK, x - 2, y, 4, 1); r(bg, x - 1, y - 1, 2, 2); r(INK, x - 1, y + 1, 2, 1); }
    const k = '#4a4560';
    if (s === 'waiting' || s === 'error') { r('#7a1f1a', x - 1, y - 13, 3, 7); r('#7a1f1a', x - 1, y - 5, 3, 2); }
    else if (s === 'holding') { r(k, x - 4, y - 13, 9, 2); r(k, x - 4, y - 4, 9, 2); for (let i = 0; i < 4; i++) { r('#a98be0', x - 3 + i, y - 11 + i, 7 - i * 2, 1); r('#a98be0', x - 3 + i, y - 5 - i, 7 - i * 2, 1); } r('#e0a92e', x - 1, y - 6, 3, 2); }
    else if (s === 'thinking') for (let i = 0; i < 3; i++) r(k, x - 6 + i * 5, y - 8 - (Math.floor(t * 4) % 4 === i ? 1 : 0), 3, 3);
    else if (s === 'done') { for (let i = 0; i < 3; i++) r('#2f8a57', x - 5 + i, y - 8 + i, 2, 2); for (let i = 0; i < 6; i++) r('#2f8a57', x - 2 + i, y - 6 - i, 2, 2); }
    else if (s === 'idle') { this.ob('#f3e7cd', x - 5, y - 10, 8, 7); r('#8b6a4a', x - 4, y - 9, 6, 2); r(INK, x + 3, y - 9, 2, 4); }
    else {
      const kind = kindOf(p.a);
      if (kind === 'web') { r('#3f6f9e', x - 5, y - 12, 7, 1); r('#3f6f9e', x - 5, y - 6, 7, 1); r('#3f6f9e', x - 6, y - 11, 1, 5); r('#3f6f9e', x + 2, y - 11, 1, 5); for (let i = 0; i < 3; i++) r(k, x + 2 + i, y - 6 + i, 2, 2); }
      else if (kind === 'term') { for (let i = 0; i < 3; i++) { r('#2f8a57', x - 6 + i, y - 12 + i, 2, 1); r('#2f8a57', x - 6 + i, y - 7 - i, 2, 1); } r(k, x, y - 5, 5, 1); }
      else if (kind === 'code') { for (let i = 0; i < 3; i++) { r('#5a5fb0', x - 4 - i, y - 11 + i, 2, 1); r('#5a5fb0', x - 4 - i, y - 6 - i, 2, 1); r('#5a5fb0', x + 3 + i, y - 11 + i, 2, 1); r('#5a5fb0', x + 3 + i, y - 6 - i, 2, 1); } r('#c8553f', x, y - 12, 1, 8); }
      else if (kind === 'unity') { r('#c9b27a', x - 5, y - 10, 7, 7); r('#e8d8a8', x - 3, y - 13, 7, 3); r('#94804f', x + 2, y - 11, 3, 6); r(INK, x - 5, y - 3, 7, 1); }
      else { r('#8c7a5c', x - 4, y - 13, 9, 11); r('#fff', x - 3, y - 12, 7, 9); for (let i = 0; i < 3; i++) r('#98a0ac', x - 2, y - 10 + i * 2, 5 - i, 1); }
    }
  }
});
