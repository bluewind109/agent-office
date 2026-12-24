// The floor plan and everything that stands in it: desks, furniture, seasons and the mess on the desks.

part(class {
  layout(resized) {
    const wide = this.clientWidth;
    if (!wide) return;
    const dpr = window.devicePixelRatio || 1, want = wide < 600 ? 1.34 : wide < 1500 ? 2 : 3;
    const k = Math.max(1, Math.round(want * dpr)), W = Math.floor(wide * dpr / k), side = W >= 400;
    const area = side ? W - 146 : W, cols = Math.max(1, Math.floor((area - 6) / DESK_W));
    const seats = Math.max(cols * 2, ...[...this.people.values()].map(p => p.seat + 1)), rows = Math.ceil(seats / cols);
    const deskEnd = 88 + rows * PITCH - 22, foot = Math.ceil(134 * dpr / k), H = Math.max(side ? 330 : 0, deskEnd + (side ? 0 : 176)) + foot;
    if (this.W === W && this.H === H && this.k === k) return;
    // remember who stands where, so a new floor plan does not send everyone somewhere else
    const was = this.W, places = new Map([...this.people.values()].map(p => [p, p.spot ? this.spots.indexOf(p.spot) : -1]));
    Object.assign(this, { W, H, k, cols, rows, side, area, deskEnd, foot });
    this.cv.width = W * k; this.cv.height = H * k; this.cv.style.height = H * k / dpr + 'px';
    this.scene = canvas(W, H); this.g = this.scene.getContext('2d');
    this.shade = canvas(W, H); this.l = this.shade.getContext('2d');
    this.plan();
    for (const [p, i] of places) if (i >= 0) p.spot = this.spots[i] || null;
    for (const p of this.people.values()) {
      if (p.x === null) this.settle(p);
      else if (p.path.length) { if (resized && was) p.x = p.x * W / was; this.go(p, true); } // keep walking to the same place
      else if (resized) { const roam = p.roam; this.settle(p); p.roam = roam; }
      else { const g = this.goal(p); if (g[0] !== p.x || g[1] !== p.y) this.go(p, true); }
    }
    this.draw();
  }

  desk(i) { return { x: Math.round((i % this.cols + .5) * this.area / this.cols), y: 88 + Math.floor(i / this.cols) * PITCH }; }

  plan() {
    const { W, H, side, area } = this, rand = rng(7);
    this.things = [];           // furniture, drawn in order of its front edge so people can pass behind
    this.blocks = [[0, 0, W, WALL + 4]]; // where nobody can walk
    this.windows = []; this.lamps = []; this.spots = []; this.greens = [];
    const floor = this.floor = canvas(W, H), f = floor.getContext('2d');
    const on = g => { this.pen = g; };
    on(f);
    const r = (...a) => this.r(...a), ob = (...a) => this.ob(...a);
    // floorboards
    for (let y = WALL; y < H; y += 8) {
      for (let x = -Math.floor(rand() * 40), w; x < W; x += w) {
        w = 34 + Math.floor(rand() * 26);
        r(['#a9764c', '#b07d52', '#a27047', '#b58258'][Math.floor(rand() * 4)], x, y, w, 8);
        r('#8a5c3a', x + w - 1, y, 1, 8); r('#c4926a', x, y, w - 1, 1);
        for (let i = 0; i < 2; i++) r('#94653f', x + 2 + Math.floor(rand() * (w - 12)), y + 3 + Math.floor(rand() * 4), 4 + Math.floor(rand() * 5), 1);
      }
      r('#86583a', 0, y + 7, W, 1);
    }
    // wallpaper and panelling
    r('#6b8096', 0, 0, W, WALL); for (let x = 0; x < W; x += 12) r('#758ba1', x, 8, 6, 36);
    r('#3a2a30', 0, 0, W, 6); r('#54404a', 0, 6, W, 2);
    r('#7b5038', 0, 44, W, 14); r('#95664a', 0, 44, W, 2); r('#5a3828', 0, 56, W, 2);
    for (let x = 0; x < W; x += 24) { r('#643f2c', x, 47, 1, 9); r('#8c5e43', x + 1, 47, 1, 9); }
    r('#6b472f', 0, WALL, W, 3);
    // along the wall: door at the end of the desks, windows in the rest, a notice board where it fits
    const dx = (side ? area - 14 : W) - 40;
    this.door = { x: dx + 16 };
    ob('#6f4530', dx, 10, 32, 48, '#8d5d43', '#4f2f20'); ob('#7d5039', dx + 4, 14, 24, 18, '#94654a'); ob('#7d5039', dx + 4, 35, 24, 20, '#94654a'); r('#e8c264', dx + 23, 34, 2, 3);
    const n = Math.max(1, Math.floor((dx - 14) / 104)), gap = (dx - 6) / n;
    for (let i = 0; i < n; i++) this.window(Math.round(gap * i + gap / 2 - 26), rand);
    this.board = null;
    if (gap > 104) for (let i = 1; i < n; i++) if (i === n - 1) { const x = Math.round(gap * i - 19); this.board = { x, y: 12, w: 38, h: 29 }; ob('#8a583a', x, 12, 38, 29, '#a87350', '#6a4029'); r('#2f5a4c', x + 2, 14, 34, 24); r('#3b6d5c', x + 2, 14, 34, 1); r('#f3efe6', x + 5, 38, 7, 1); r('#ffd36b', x + 14, 38, 5, 1); }
    // the lounge: beside the desks when there is room, else below them
    const L = side ? { x: W - 132, y: 62, bar: [W - 88, 60], rug: [W - 128, 134] } : { x: 0, y: this.deskEnd, bar: [8, this.deskEnd + 24], rug: [W - 126, this.deskEnd + 8] };
    if (side) {
      const x = area - 5, h = Math.min(70, H);
      this.solid(x, WALL, 8, h - 12); r(INK, x, WALL, 8, h - 6); r('#7b5038', x + 1, WALL, 6, h - 7); r('#a87350', x + 1, WALL, 2, h - 7); r('#5a3828', x, WALL + h - 14, 8, 8);
      this.solid(x, 186, 8, H - 186); r(INK, x, 186, 8, H - 186); r('#7b5038', x + 1, 187, 6, H - 187); r('#a87350', x + 1, 187, 2, H - 187);
      this.shelf(W - 134, 18, rand);
    } else this.rug(8, this.deskEnd + 2, 0, 0);
    const [rx, ry] = L.rug; this.rug(rx, ry, 112, 92);
    this.bar(...L.bar); this.sofa(rx + 14, ry + 12); this.table(rx + 35, ry + 66);
    this.plant(side ? W - 12 : W - 9, side ? 132 : this.deskEnd + 10); if (area / this.cols > DESK_W + 5) this.plant(10, 80);
    this.pong(side ? W - 66 : Math.round(W / 2), side ? 274 : this.deskEnd + 122);
    if (side && this.deskEnd < 300) { this.plant(22, 324); this.plant(area - 26, 324); this.shelf(Math.round(area / 2) - 20, 278, rand, true); }
    if (side) for (let y = 362; y < H - this.foot - 6; y += PITCH) { this.plant(W - 24, y + 26); this.shelf(W - 118, y - 16, rand, true); }
    for (let i = 0; i < this.cols * this.rows; i++) this.addDesk(i);
    this.tree = null;
    if (this.season === 'christmas') this.xmas(side ? W - 19 : Math.round((86 + W - 126) / 2), side ? 249 : this.deskEnd + 98);
    if (this.season === 'halloween') this.pumpkins(side ? W - 19 : Math.round((86 + W - 126) / 2), side ? 247 : this.deskEnd + 98);
    if (this.catName) this.dish(...(side ? [W - 119, 106] : [58, this.deskEnd + 112])); else this.bowl = null;
    this.places = {}; // what finished work has earned
    const own = (key, x, y, base = y, dim = 0) => { if (!this.has(key)) return; const q = LOOT[key], n = q.size + 8; this.places[key] = { x, y }; if (dim) { this.dim(x, y, dim, 3); this.solid(x - dim, y - 8, dim * 2, 9); } this.thing(base, n, n, x - (n >> 1), y - n + 1, () => q.art(r, ob, x, y)); };
    own('tank', side ? W - 54 : W - 62, side ? 328 : this.deskEnd + 146, undefined, 20); own('statue', side ? W - 112 : W - 22, side ? 328 : this.deskEnd + 166, undefined, 11);
    own('record', L.bar[0] + 69, L.bar[1] + 8, L.bar[1] + 37.2);
    if (this.has('neon')) { const x = side ? W - 40 : 22, y = side ? 34 : 38; this.places.neon = { x, y }; on(f); ob('#3a3244', x - 14, y - 19, 29, 20, '#54495f', '#29222f'); spell(r, NEON, x - 7, y - 14, { p: '#8a4a68', b: '#4c6a86', y: '#8a7544' }); }
    this.cabinet(side ? W - 124 : 24, side ? 262 : this.deskEnd + 150);
    this.grid();
    // places to spend a break: x, y, facing, sitting, and where to step on and off the couch
    const [bx, by] = L.bar;
    [[bx + 14, by + 52, 'back'], [bx + 38, by + 54, 'front'], [bx + 62, by + 52, 'back'], [rx + 39, ry + 40, 'front', 1, ry + 58], [rx + 73, ry + 40, 'front', 1, ry + 58], [rx + 20, ry + 84, 'right'], ...(side && this.season !== 'none' ? [] : [[rx + 93, ry + 82, 'left']])].forEach(s => this.spots.push(s));
    if (side) this.spots.push([W - 108, 80, 'back']);
    for (let i = 0; i < n; i++) this.spots.push([Math.round(gap * i + gap / 2), 74, 'back']);
    const b = this.table2; this.spots.push([b.x - 37, b.y + 24, 'right', 0, 0, 'pong'], [b.x + 37, b.y + 24, 'left', 0, 0, 'pong']);
    for (const [gx, gy] of this.greens.filter(q => q[1] !== 132 && q[1] !== this.deskEnd + 10).slice(0, 4)) { const s = gx > 40 ? [gx - 17, gy + 3, 'right'] : [gx + 17, gy + 3, 'left']; this.spots.push([...s, 0, 0, 'water']); }
    this.spots.push([this.game.x, this.game.y + 13, 'back', 0, 0, 'play']);
    const deco = this.tree ? [this.tree.x - 12, this.tree.y + 14] : this.gourds && this.season === 'halloween' ? [this.gourds[0][0] - 12, this.gourds[0][1] + 13] : null;
    if (deco) this.spots.push([...deco, 'back', 0, 0, 'season']);
    if (this.bowl) this.spots.push([this.bowl.x + 16, this.bowl.y + 1, 'left', 0, 0, 'feed']);
    (side ? [[W - 99, 247], [W - 73, 257], [W - 47, 247]] : [-45, -15, 15, 45].map((q, i) => [Math.round(W / 2) + q, this.deskEnd + (i % 2 ? 160 : 166)])).forEach(q => this.spots.push([...q, 'front', 0, 0, 'dance']));
    this.books = side ? [W - 108, 80] : null; this.snack = { x: rx + 47, y: ry + 66 };
    this.spots = this.spots.filter(s => s[3] || this.free(s[0], s[1]));
    this.near = this.spots.filter(s => !s[5] && Math.abs(s[0] - rx - 56) < 45 && s[1] > ry + 30 && s[1] < ry + 92); // close enough to reach the pizza
    this.den = [rx + 56, ry + 35, ry + 58]; // the cat's side of the couch
    const c = this.cat; c.path = []; if (c.x === null || (c.mode === 'nap' && c.den)) { c.den = true; c.x = this.den[0]; c.y = this.den[1]; } else { const q = this.cell(Math.min(c.x, W - 8), Math.min(c.y, H - this.foot)); c.x = q % this.gw * 8 + 4; c.y = Math.floor(q / this.gw) * 8 + 4; }
    for (const p of this.people.values()) p.spot = null;
  }

  thing(base, w, h, x, y, paint) { const c = canvas(w, h), g = c.getContext('2d'); this.pen = g; g.translate(-x, -y); paint(); this.things.push({ base, c, x, y }); }

  solid(x, y, w, h) { this.blocks.push([x, y, x + w, y + h]); }

  dim(x, y, rx, ry) { const g = this.floor.getContext('2d'); g.fillStyle = 'rgba(30,12,16,.32)'; for (let j = -ry; j <= ry; j++) { const w = Math.round(rx * Math.sqrt(1 - (j / (ry + .5)) ** 2)); g.fillRect(x - w, y + j, w * 2, 1); } }

  window(x, rand) {
    const r = (...a) => this.r(...a), city = [];
    for (let bx = 3; bx < 47;) { const w = Math.min(5 + Math.floor(rand() * 5), 49 - bx), h = 6 + Math.floor(rand() * 12), lit = []; for (let y = 44 - h; y < 41; y += 3) for (let q = bx + 1; q < bx + w - 1; q += 2) if (rand() < .5) lit.push([q, y, rand()]); city.push({ x: bx, w, h, lit }); bx += w; }
    const stars = Array.from({ length: 12 }, () => [4 + Math.floor(rand() * 43), 12 + Math.floor(rand() * 15)]);
    this.windows.push({ x, city, stars });
    this.ob('#dccdb2', x, 9, 52, 36, '#f4e9d2', '#a8977c');
    for (const [a, b] of [[-5, 1], [48, 54]]) { r('#8d4a52', x + a, 7, 9, 40); r('#a85c62', x + a + 1, 7, 2, 40); r('#743a44', x + b, 7, 2, 40); }
    r('#c9a35c', x - 8, 5, 68, 2); this.ob('#e8dcc2', x - 1, 44, 54, 4, '#fff4dc');
  }

  shelf(x, y, rand, free) {
    const paint = () => {
      this.ob('#8a583a', x, y, 40, 46, '#a87350', '#6a4029');
      for (let k = 0; k < 3; k++) {
        this.r('#3d2620', x + 3, y + 4 + k * 13, 34, 10);
        for (let b = x + 4; b < x + 34;) { const w = 2 + Math.floor(rand() * 3), h = 6 + Math.floor(rand() * 4); this.r(['#b4483f', '#3f6f9e', '#d6b25a', '#4c8a63', '#80538c', '#d9cdb4'][Math.floor(rand() * 6)], b, y + 14 + k * 13 - h, Math.min(w, x + 37 - b), h); b += w + (rand() < .12 ? 4 : 0); }
        this.r('#a87350', x + 3, y + 14 + k * 13, 34, 1);
      }
    };
    if (free) this.dim(x + 20, y + 45, 22, 3);
    this.thing(y + 46, 40, 46, x, y, paint); this.solid(x, y + 30, 40, 16);
  }

  rug(x, y, w, h) {
    if (!w) return;
    this.pen = this.floor.getContext('2d'); const r = (...a) => this.r(...a);
    r('#8a3f4b', x, y, w, h); r('#d3a35d', x + 3, y + 3, w - 6, h - 6); r('#8a3f4b', x + 6, y + 6, w - 12, h - 12);
    for (let i = x + 10; i < x + w - 12; i += 12) for (let j = y + 10; j < y + h - 10; j += 12) { r('#a1535c', i + 2, j, 2, 6); r('#a1535c', i, j + 2, 6, 2); }
    for (let j = y; j < y + h; j += 3) { r('#d9c79e', x - 2, j, 2, 1); r('#d9c79e', x + w, j, 2, 1); }
  }

  bar(x, y) {
    this.dim(x + 38, y + 38, 39, 4); this.solid(x, y + 8, 78, 30);
    this.thing(y + 37, 80, 60, x - 1, y - 22, () => {
      const ob = (...a) => this.ob(...a), r = (...a) => this.r(...a);
      ob('#7a4c33', x + 2, y + 10, 74, 27, '#94654a', '#5c3725'); ob('#d9c9ab', x, y, 78, 13, '#f3e7cd', '#b7a584');
      for (let i = 0; i < 3; i++) ob('#875640', x + 6 + i * 23, y + 17, 20, 16, '#9c6a4e');
      ob('#4b4f60', x + 8, y - 20, 20, 25, '#7a8096', '#33364a'); r('#d64f45', x + 12, y - 15, 2, 2); r('#8fe3b0', x + 16, y - 15, 6, 2); r('#22242f', x + 12, y - 8, 12, 9); r('#f3e7cd', x + 16, y - 4, 4, 4);
      ['#d64f45', '#f3e7cd', '#5b93c4'].forEach((c, i) => ob(c, x + 38 + i * 9, y - 2, 6, 7));
    });
    this.lamps.push([x + 24, y + 4, 62, 54, .7]);
  }

  table(x, y) {
    this.dim(x + 21, y + 22, 21, 4); this.solid(x, y + 6, 42, 15);
    this.thing(y + 21, 42, 22, x, y, () => { this.ob('#7a4c33', x + 1, y + 4, 40, 17, null, '#5c3725'); this.ob('#c08a5c', x, y, 42, 14, '#dcab7c', '#a06f45'); this.ob('#efe6d2', x + 5, y + 2, 11, 8, '#fff'); this.ob('#d64f45', x + 27, y + 2, 5, 6); });
    this.lamps.push([x + 22, y + 6, 100, 80, .85]);
  }

  pong(x, y) {
    this.table2 = { x, y }; this.dim(x, y + 32, 30, 4); this.solid(x - 27, y + 4, 54, 27);
    this.thing(y + 31, 58, 36, x - 29, y - 3, () => {
      const r = (...a) => this.r(...a);
      r('#2c3550', x - 24, y + 24, 3, 8); r('#2c3550', x + 21, y + 24, 3, 8); this.ob('#2f7d6b', x - 28, y, 56, 24, '#46a08b', '#235f51'); r('#f3f7f2', x - 26, y + 2, 52, 1); r('#f3f7f2', x - 26, y + 19, 52, 1); r('#f3f7f2', x - 26, y + 2, 1, 18); r('#f3f7f2', x + 25, y + 2, 1, 18); r('#cfe3da', x - 26, y + 10, 52, 1); r('#1f5246', x - 27, y + 21, 54, 2);
      r(INK, x - 1, y - 3, 3, 25); r('#e8eef0', x, y - 2, 1, 22);
    });
  }

  cabinet(x, y) { // the arcade machine
    this.game = { x, y }; this.dim(x, y, 13, 3); this.solid(x - 11, y - 9, 22, 10);
    this.thing(y, 28, 46, x - 14, y - 45, () => machine((...a) => this.r(...a), (...a) => this.ob(...a), x, y, this.has('gold')));
  }

  sofa(x, y) {
    this.dim(x + 42, y + 36, 43, 5); this.solid(x, y + 4, 84, 32);
    const ob = (...a) => this.ob(...a);
    this.thing(y + 20, 84, 38, x, y, () => { ob('#5f7f63', x + 2, y + 6, 80, 30, '#7d9f80', '#456048'); ob('#6d8e70', x + 8, y, 68, 18, '#92b394', '#52704f'); this.r('#456048', x + 41, y + 2, 1, 15); this.r('#6d8e70', x + 9, y + 18, 66, 9); this.r('#456048', x + 9, y + 27, 66, 1); });
    this.thing(y + 36, 84, 38, x, y, () => { ob('#5f7f63', x, y + 4, 10, 32, '#86a888', '#456048'); ob('#5f7f63', x + 74, y + 4, 10, 32, '#86a888', '#456048'); });
  }

  plant(x, y) {
    this.dim(x, y, 8, 2); this.solid(x - 6, y - 8, 12, 9); this.greens.push([x, y]);
    this.thing(y, 28, 40, x - 14, y - 36, () => {
      this.ob('#b5633f', x - 6, y - 11, 13, 11, '#d38259', '#8c4529'); this.r('#8c4529', x - 7, y - 11, 15, 2);
      for (const [dx, dy, h, c] of [[-8, -20, 10, '#2f6b48'], [-5, -28, 17, '#3d8558'], [-1, -33, 22, '#57a56c'], [3, -27, 16, '#3d8558'], [7, -20, 9, '#2f6b48']]) {
        for (let i = 0; i < h; i++) this.r(c, x + dx + Math.trunc((i - h) * dx * .02), y + dy + i, 4 - (i < 2) * 2 - (i > h - 4), 1);
        this.r('#7cc487', x + dx + 1, y + dy + 2, 1, h >> 1);
      }
    });
  }

  addDesk(i) {
    const { x, y } = this.desk(i), r = (...a) => this.r(...a), ob = (...a) => this.ob(...a);
    this.dim(x, y + 36, 33, 4); this.solid(x - 31, y, 62, 35);
    this.thing(y + 35, 64, 54, x - 32, y - 17, () => {
      ob('#7a4c33', x - 30, y + 18, 60, 17, null, '#5c3725'); ob('#875640', x - 27, y + 21, 15, 11, '#9c6a4e'); ob('#875640', x + 12, y + 21, 15, 11, '#9c6a4e'); r('#4a2c20', x - 10, y + 20, 20, 14);
      ob('#c08a5c', x - 31, y + 2, 62, 18, '#dcab7c', '#a06f45'); r('#b07c50', x - 24, y + 9, 44, 1);
      r(INK, x - 4, y + 5, 8, 4); ob('#4b4f60', x - 15, y - 15, 30, 21, '#6d7288', '#33364a');
      ob('#d8d2c8', x - 11, y + 10, 22, 6, '#f0ebe2'); r('#a8a196', x - 9, y + 12, 18, 1);
      r(INK, x + 20, y + 6, 7, 3); r('#c9a35c', x + 23, y - 4, 1, 10); ob('#b9a06a', x + 18, y - 10, 11, 7, '#d8c08a');
    });
  }

  /** The things on a desk, drawn once for each kind of job. */
  props(job, i) {
    const key = job === 'plain' ? 'plain' + i % 4 : job;
    this.kits = this.kits || new Map();
    if (this.kits.has(key)) return this.kits.get(key);
    const c = canvas(64, 58), g = c.getContext('2d'), was = this.pen; g.translate(32, 22); this.pen = g;
    const r = (...a) => this.r(...a), ob = (...a) => this.ob(...a);
    const sheet = (x, y, w = 11, h = 8) => { ob('#efe6d2', x, y, w, h, '#fff'); for (let j = 2; j < h - 2; j += 2) r('#a79c88', x + 2, y + j + 1, w - 4 - (j % 4 ? 0 : 2), 1); };
    const mug = (x, y, col) => { ob(col, x, y, 6, 6); r(INK, x + 6, y + 1, 1, 3); };
    const kit = {
      main() { // a finer desk: dark wood, a blue runner, a team board and a gold plate
        r('#7d4a2e', -30, 3, 60, 1); r('#8f5a3a', -30, 4, 60, 15); r('#a56c48', -30, 4, 60, 1); r('#2b5f92', -16, 4, 32, 15); r('#7cc8ff', -16, 4, 1, 15); r('#7cc8ff', 15, 4, 1, 15);
        ob('#d8d2c8', -11, 10, 22, 6, '#f0ebe2'); r('#a8a196', -9, 12, 18, 1); r(INK, 20, 6, 7, 3); r('#c9a35c', 23, 1, 1, 5);
        ob('#2b5f92', -31, -17, 15, 20, '#4f8fc7'); [['#f0c39c', '#b4552f'], ['#a56a45', '#2c2026'], ['#f7d6b8', '#d8ad58'], ['#dba274', '#5a3424']].forEach((q, j) => { const a = -29 + j % 2 * 6, b = -15 + (j >> 1) * 8; r(q[1], a, b, 5, 2); r(q[0], a, b + 2, 5, 3); });
        ob('#ffd36b', -8, 24, 16, 6, '#ffeeb4', '#c9963a'); r('#8a5a1c', -5, 26, 10, 1); mug(19, 11, '#7cc8ff');
      },
      audio() {
        ob('#33364a', -31, -14, 14, 24, '#575c78', '#22242f'); for (const [y, s] of [[-11, 6], [-3, 9]]) { const x = -24 - (s >> 1); r('#16171f', x + 1, y, s - 2, s); r('#16171f', x, y + 1, s, s - 2); r('#8d93a3', x + (s >> 1), y + (s >> 1), 2, 2); }
        r(INK, 14, 9, 13, 8); r('#e4572e', 15, 10, 11, 2); r('#c08a5c', 17, 12, 7, 6); r('#e4572e', 14, 12, 3, 5); r('#e4572e', 24, 12, 3, 5); r(INK, 13, 12, 1, 5); r(INK, 27, 12, 1, 5);
        ob('#fff', -30, 12, 17, 6); for (let j = 0; j < 5; j++) r(INK, -28 + j * 3, 13, 1, 3);
      },
      art() {
        [['#e4572e', -30], ['#5b93c4', -25], ['#f2b134', -20]].forEach(([q, x], j) => { ob('#d5e3ea', x, -3, 6, 8, '#fff'); r(q, x + 1, 0, 4, 4); r('#c9a35c', x + 2, -10 + j, 1, 7 - j); r(q, x + 2, -12 + j, 1, 2); });
        ob('#2a2d3d', -30, 7, 17, 11, '#575c78'); r('#f4efe4', -28, 9, 13, 7); r('#e4572e', -26, 13, 3, 2); r('#f2b134', -24, 11, 4, 2); r('#5b93c4', -21, 13, 4, 2); r('#fff', -14, 6, 1, 6);
        ob('#c08a5c', 14, 10, 14, 8, '#dcab7c'); ['#e4572e', '#f2b134', '#57a56c', '#5b93c4'].forEach((q, j) => r(q, 16 + j * 3, 12 + j % 2 * 2, 2, 2));
      },
      ui() {
        ['#ff8d7e', '#ffd36b', '#7fd08a', '#7cc8ff', '#c9adff'].forEach((q, j) => { r(INK, -31 + j * 3, -13 + j, 4, 17 - j); r(q, -30 + j * 3, -12 + j, 2, 15 - j); });
        ob('#fff', -30, 6, 17, 12); r('#5b93c4', -28, 8, 13, 2); r('#c5ced6', -28, 11, 5, 5); r('#c5ced6', -22, 11, 7, 2); r('#ff8d7e', -22, 14, 4, 2);
        ob('#ffd36b', 14, 10, 7, 7); ob('#ff9fd0', 21, 11, 7, 7);
      },
      design() {
        ob('#c08a5c', -31, -17, 16, 20, '#dcab7c'); [['#ffd36b', -29, -15], ['#ff9fd0', -23, -14], ['#7cc8ff', -29, -8], ['#7fd08a', -23, -7]].forEach(([q, x, y]) => { r(q, x, y, 5, 5); r('rgba(0,0,0,.3)', x + 1, y + 2, 3, 1); }); r('#7a4c33', -29, 3, 2, 3); r('#7a4c33', -20, 3, 2, 3);
        sheet(-29, 9, 14, 9);
        ob('#fff', 13, 11, 7, 7); r(INK, 15, 13); r(INK, 17, 15); ob('#e4572e', 21, 10, 7, 7); r('#fff', 24, 13);
      },
      dev() {
        r(INK, -25, 5, 5, 3); ob('#4b4f60', -31, -12, 16, 17, '#6d7288', '#33364a');
        r(INK, 13, 11, 15, 7); r('#575c78', 14, 11, 13, 5); r('#575c78', 14, 16, 4, 1); r('#575c78', 23, 16, 4, 1); r('#fff', 16, 12, 1, 3); r('#fff', 15, 13, 3, 1); r('#ff8d7e', 24, 12); r('#7fd08a', 23, 14);
        mug(-29, 11, '#e4572e'); sheet(-22, 9, 9, 9);
      },
      qa() {
        r(INK, -29, -9, 11, 14); r('#cfe8ee', -28, -8, 9, 12); r('#fff', -27, -7, 1, 9); ob('#c9a35c', -30, -11, 13, 4, '#ecc583'); r('#7a1f1a', -26, -2, 5, 4); r('#e4572e', -25, -2, 3, 4); r(INK, -24, -3, 1, 6); r(INK, -27, -1); r(INK, -21, -1); r(INK, -27, 1); r(INK, -21, 1);
        ob('#fff', -29, 7, 14, 11); for (let j = 0; j < 3; j++) { r(j < 2 ? '#2f8a57' : '#c5ced6', -27, 9 + j * 3, 2, 2); r('#98a0ac', -23, 9 + j * 3, 6, 1); }
        ob('#2f8a57', 14, 11, 6, 6, '#7fd08a'); ob('#b8322c', 21, 11, 6, 6, '#ff8d7e');
      },
      review() {
        for (let j = 0; j < 8; j++) ob(j % 3 === 1 ? '#fff' : '#efe6d2', -31 + (j * 5) % 3, 2 - j * 2, 14, 4);
        sheet(-29, 8, 14, 10); r('#e4572e', -26, 11, 7, 1); r('#e4572e', -20, 14, 4, 1);
        r(INK, 14, 8, 9, 9); r('#c9a35c', 15, 9, 7, 7); r('#d5efff', 16, 10, 5, 5); r('#fff', 17, 11, 2, 1); for (let j = 0; j < 5; j++) r(j ? '#7a4c33' : INK, 22 + j, 15 + (j >> 1), 2, 2);
      },
      write() {
        r('#efe6d2', -28, -10, 9, 8); r('#a79c88', -26, -8, 5, 1); r('#a79c88', -26, -6, 4, 1); ob('#3f8f86', -31, -4, 15, 10, '#6fc0b4', '#2b6660'); r(INK, -31, -4, 15, 2); for (let j = 0; j < 8; j++) r('#f3e7cd', -29 + j % 4 * 3, 1 + (j >> 2) * 2, 2, 1);
        sheet(-29, 9, 13, 9);
        ob('#80538c', 14, 13, 14, 5, '#a877b5'); ob('#d6b25a', 15, 9, 12, 5, '#f0d58a'); r('#fff', 24, 1, 2, 5); r('#dfe7ee', 23, 4, 2, 4);
      },
      chess() {
        ob('#7a4c33', -30, 7, 17, 11); for (let a = 0; a < 7; a++) for (let b = 0; b < 4; b++) r((a + b) % 2 ? '#8a5c3a' : '#f3e7cd', -29 + a * 2 + (a > 6 ? 0 : 0), 8 + b * 2, 2, 2); r('#fff', -26, 6, 2, 3); r(INK, -20, 9, 2, 3); r('#fff', -18, 5, 2, 3);
        r(INK, -28, -12, 9, 17); r('#fffaf0', -27, 1, 7, 3); r('#fffaf0', -26, -6, 5, 7); r('#fffaf0', -27, -9, 7, 3); r('#fffaf0', -24, -13, 1, 4); r('#fffaf0', -25, -12, 3, 1); r('#cfc6b4', -22, -6, 1, 7);
        ob('#c9a35c', 16, 7, 9, 3); r('#d5efff', 17, 10, 7, 6); r('#e8c264', 19, 11, 3, 1); r('#e8c264', 18, 14, 5, 2); ob('#c9a35c', 16, 15, 9, 3);
      },
      research() {
        r(INK, -29, -12, 12, 12); r('#5b93c4', -28, -11, 10, 10); r('#57a56c', -27, -9, 4, 3); r('#57a56c', -23, -5, 4, 3); r('#8fc4e8', -26, -11, 3, 1); r('#c9a35c', -24, 0, 2, 3); ob('#7a4c33', -28, 2, 10, 4);
        ob('#fff', -30, 9, 9, 8); ob('#fff', -22, 9, 9, 8); for (let j = 0; j < 3; j++) { r('#a79c88', -28, 11 + j * 2, 5, 1); r('#a79c88', -20, 11 + j * 2, 5, 1); }
        ob('#b4483f', 14, 13, 14, 5); ob('#3f6f9e', 15, 9, 12, 5);
      },
      plain() {
        sheet(-28, 6, 10, 8); const v = i % 4;
        if (v === 0) { ob('#b4483f', -28, -1, 9, 5); ob('#80538c', -27, -5, 8, 5); } else if (v === 1) { ob('#b5633f', -27, 0, 7, 5); r('#3d8558', -25, -6, 3, 6); r('#57a56c', -25, -6, 1, 6); } else if (v === 2) { ob('#3f6f9e', -28, -1, 9, 5); }
      },
    };
    kit[job]();
    this.pen = was; this.kits.set(key, c);
    return c;
  }

  second(x, y, p, t) { // the extra monitor on a programmer's desk
    this.r(p ? '#1f2744' : '#20232f', x, y, 12, 13); if (!p) return;
    const roll = Math.floor(t * 2); for (let i = 0; i < 5; i++) { const q = roll + i; this.r(['#9fe07c', '#84d4ee', '#f5d06c', '#f08aa0'][hash('b' + q) % 4], x + 1 + q % 2 * 2, y + 1 + i * 2, 3 + hash('l' + q) % 6, 1); }
  }

  xmas(x, y) {
    this.dim(x, y, 14, 3); this.solid(x - 10, y - 7, 20, 8); this.tree = { x, y };
    this.thing(y, 44, 60, x - 22, y - 56, () => {
      const r = (...a) => this.r(...a), ob = (...a) => this.ob(...a);
      ob('#6b4429', x - 3, y - 9, 6, 8); 
      for (const [top, h, w] of [[-52, 14, 9], [-42, 16, 13], [-30, 21, 17]]) for (let j = 0; j < h; j++) { const q = Math.round(2 + (w - 2) * j / (h - 1)); r(INK, x - q - 1, y + top + j, q * 2 + 2, 1); r('#2f6b48', x - q, y + top + j, q * 2, 1); r('#3d8558', x - q, y + top + j, q + 1 - (j % 3), 1); if (j % 4 === 1) r('#57a56c', x - q + 2, y + top + j, Math.max(1, q >> 1), 1); if (j === h - 1) r(INK, x - q, y + top + j + 1, q * 2, 1); }
      ob('#3f6f9e', x + 6, y - 6, 11, 7, '#6b9bc9'); r('#fff', x + 6 + 1, y - 4, 9, 2); r('#fff', x + 10, y - 6, 2, 6);
    });
    this.thing(y + .2, 14, 12, x - 18, y - 11, () => this.present(x - 17, y - 8)); this.things[this.things.length - 1].gift = true;
    this.lamps.push([x, y - 26, 50, 50, .75]);
  }

  present(x, y) { this.ob('#c8433a', x, y, 12, 9, '#ea6a5c'); this.r('#ffd36b', x + 5, y, 2, 8); this.r('#ffd36b', x + 3, y - 2, 2, 2); this.r('#ffd36b', x + 7, y - 2, 2, 2); }

  dish(x, y) { // the cat's bowl
    this.bowl = { x, y, food: this.bowl ? this.bowl.food : 0 }; this.dim(x, y, 7, 2); this.solid(x - 5, y - 4, 10, 5);
    this.thing(y, 16, 9, x - 8, y - 8, () => { this.ob('#3f6f9e', x - 7, y - 6, 14, 7, '#6b9bc9', '#2c5078'); this.r(INK, x - 5, y - 6, 10, 2); this.r('#fff', x - 1, y - 3, 2, 2); });
  }

  pumpkins(x, y) {
    this.dim(x, y, 15, 3); this.solid(x - 13, y - 7, 26, 8); this.gourds = [[x - 7, y, 8], [x + 8, y - 1, 6]];
    this.thing(y, 40, 26, x - 20, y - 22, () => { for (const [a, b, s] of this.gourds) { this.r(INK, a - s, b - s * 1.5 | 0, s * 2, s * 1.5 | 0); this.r('#e07b28', a - s + 1, (b - s * 1.5 | 0) + 1, s * 2 - 2, (s * 1.5 | 0) - 2); this.r('#f09a45', a - s + 2, (b - s * 1.5 | 0) + 1, 3, (s * 1.5 | 0) - 3); this.r('#3d8558', a - 1, (b - s * 1.5 | 0) - 3, 3, 3); } });
    this.lamps.push([x, y - 6, 34, 28, .6]);
  }

  litter(id) { return this.mess[id] = this.mess[id] || { n: 0, balls: 0, w: 0 }; } // n: cups, notes and paper so far

  litters(dt) {
    for (const p of this.people.values()) if (['working', 'thinking'].includes(p.a.status) && !p.path.length) { const m = this.litter(p.a.id); if (m.n < 12 && (m.w += dt) > 75) { m.w = 0; m.n++; } }
  }

  messy(p) { const m = this.fun('mess') && this.mess[p.a.id]; return m && m.n + m.balls > 0 ? m : null; }

  drawMess(p, d, floor) {
    const m = this.messy(p); if (!m) return; const { x, y } = d, h = hash(p.a.id), r = (...a) => this.r(...a), ob = (...a) => this.ob(...a), n = [0, 0, 0]; // notes, cups, paper
    for (let i = 0; i < m.n; i++) n[[0, 1, 2, 0, 2, 1, 0, 2, 2, 1, 0, 2][i]]++;
    if (floor) {
      for (let i = 0; i < n[2]; i++) { const s = (h >> i) % 3 - 1; ob(i % 2 ? '#fff' : '#efe6d2', x - 45 + s, y + 33 - i * 3, 12, 4); } if (n[2]) r('#a79c88', x - 42 + ((h >> (n[2] - 1)) % 3 - 1), y + 34 - (n[2] - 1) * 3, 5, 1);
      [[36, 41], [28, 47], [-31, 45], [43, 36]].slice(0, m.balls).forEach(([a, b]) => { r(INK, x + a - 2, y + b - 4, 5, 5); r('#fff8ea', x + a - 1, y + b - 4, 3, 5); r('#fff8ea', x + a - 2, y + b - 3, 5, 3); r('#b9ac93', x + a, y + b - 2, 2, 1); r('#b9ac93', x + a - 1, y + b, 2, 1); });
      return;
    }
    const inks = ['#ffe27a', '#ff9fd0', '#8fdcf5', '#a8e6a0']; [[13, -14], [-24, 23], [17, 24], [-18, -7]].slice(0, n[0]).forEach(([a, b], i) => { const c = inks[(h + i) % 4]; r('rgba(30,12,16,.35)', x + a, y + b + 1, 6, 6); r(c, x + a, y + b, 6, 6); r('rgba(60,40,20,.45)', x + a + 1, y + b + 2, 4, 1); r('rgba(60,40,20,.45)', x + a + 1, y + b + 4, 2, 1); });
    [[-20, 3], [15, 3], [25, 11]].slice(0, n[1]).forEach(([a, b], i) => { r(INK, x + a - 1, y + b - 1, 7, 9); r('#fff8ea', x + a, y + b, 5, 7); r(['#7a4c33', '#b4483f', '#3f6f9e'][(h + i) % 3], x + a, y + b + 2, 5, 3); r('#d8cdb8', x + a + 4, y + b, 1, 7); });
  }

  chair(x, y, taken) { this.r(INK, x - 1, y - 5, 3, 5); this.r(INK, x - 6, y - 1, 13, 1); if (!taken) this.r('#38506a', x - 6, y - 17, 13, 4); this.ob('#4e6a86', x - 8, y - 14, 17, 9, '#7391ad', '#38506a'); }
});
