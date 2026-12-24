// <agent-office> itself: the element, the news from the server, sound, and one frame at a time.
// The other files add their methods to this class with part(). See ../../bundle.js for the order.

const here = document.currentScript && document.currentScript.src;
if (here && /office\.js/.test(here)) for (const w of [400, 700]) { const f = new FontFace('Atkinson Hyperlegible', `url(${new URL(`fonts/atkinson-${w}.woff2`, here)})`, { weight: String(w) }); f.load().then(() => document.fonts.add(f), () => {}); }

/** Adds the methods of a small class to AgentOffice. */
const part = methods => { for (const [k, d] of Object.entries(Object.getOwnPropertyDescriptors(methods.prototype))) if (k !== 'constructor') { if (k in AgentOffice.prototype && Object.hasOwn(AgentOffice.prototype, k)) throw new Error(`${k} is defined twice`); Object.defineProperty(AgentOffice.prototype, k, d); } };

const TEMPLATE = `<style>
  :host{display:block;position:relative;background:#2a1c22;overflow:clip;font-family:"Atkinson Hyperlegible",system-ui,"Segoe UI",sans-serif}
  canvas{display:block;width:100%;image-rendering:pixelated}
  #box{position:sticky;bottom:14px;margin:-118px clamp(8px,2.4%,24px) 14px;min-height:104px;box-sizing:border-box;padding:12px 14px;display:flex;gap:16px;align-items:center;background:#18243e;border:3px solid #f3e7cd;border-radius:6px;box-shadow:0 0 0 3px #1d1420;color:#fff6e3}
  #box canvas{width:76px;height:76px;flex:none;border:3px solid #f3e7cd;box-sizing:border-box}
  #box div{flex:1;min-width:0} b{color:#7cc8ff;font-weight:700;font-size:19px} i{font-style:normal;font-size:16px;margin-left:10px}
  p{margin:3px 0 0;font-size:18px;line-height:1.3;overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
  @media(max-width:560px){#box canvas{width:56px;height:56px}p{font-size:16px}}
</style><canvas id="room" role="img"></canvas><section id="box" aria-live="polite"><canvas width="24" height="24" aria-hidden="true"></canvas><div><b></b><i></i><p></p></div></section>`;

class AgentOffice extends HTMLElement {
  static get observedAttributes() { return ['src', 'day', 'season', 'off', 'quiet']; }

  constructor() {
    super();
    this.people = new Map();
    this.finished = 0;
    this.selected = null;
    const n = new Date();
    this.hour = n.getHours() + n.getMinutes() / 60;
    this.cat = { x: null, y: 0, path: [], mode: 'nap', t: 12, right: false, love: 0 }; this.chat = null; this.lull = 5; this.guest = null; this.bird = null; this.cut = null; this.power = 1; this.fate = null; this.partied = new Set(); this.bugs = []; this.quip = null; this.hush = 0; this.prog = null; this.loot = new Set(); this.news = null; this.mess = {}; this.robot = null; this.swept = false; this.pizza = null; this.meal = ''; this.dance = null; this.groove = 45 + Math.random() * 60; this.hearts = [];
    this.papers = []; this.bits = []; this.alarm = 0; this.passed = 0; this.dice = Math.floor(Math.random() * 1e6); this.air = null; this.flash = 0; this.strike = 6;
    const root = this.attachShadow({ mode: 'open' });
    root.innerHTML = TEMPLATE;
    this.cv = root.querySelector('#room');
    this.box = root.querySelector('#box');
    this.out = this.cv.getContext('2d');
    this.cv.addEventListener('click', e => {
      if (this.onCat(e)) return this.pet();
      if (this.onGame(e)) return this.dispatchEvent(new CustomEvent('arcade-open', { bubbles: true }));
      if (this.onBoard(e)) return this.dispatchEvent(new CustomEvent('board-open', { bubbles: true }));
      const p = this.hit(e);
      this.select(p ? p.a.id : null);
      this.dispatchEvent(new CustomEvent('agent-select', { detail: p ? p.a : null, bubbles: true }));
    });
    this.cv.addEventListener('mousemove', e => { this.hover = this.onCat(e); this.cv.style.cursor = this.hover || this.onGame(e) || this.onBoard(e) || this.hit(e) ? 'pointer' : ''; });
    this.cv.addEventListener('mouseleave', () => { this.hover = false; });
  }

  connectedCallback() {
    const still = this.still = matchMedia('(prefers-reduced-motion: reduce)'), office = this;
    this.calm = { get matches() { return still.matches || office.quiet; } }; // calm: no play. still: no movement at all
    this.sizer = new ResizeObserver(() => this.layout(true));
    this.sizer.observe(this);
    let last = performance.now();
    const loop = () => {
      this.next(loop);
      const now = performance.now();
      if (now - last < (this.still.matches ? 500 : 40)) return; // about 24 frames a second suits pixel art
      const dt = Math.min(5, (now - last) / 1000);
      last = now;
      this.tick(dt);
    };
    this.loop = loop; this.next(loop);
    this.wake = () => { if (this.sound) this.audio(); };
    for (const e of ['pointerdown', 'keydown']) addEventListener(e, this.wake);
    if (this.getAttribute('src') !== null) this.connect(this.getAttribute('src'));
    this.talk();
  }

  // Browsers stop the frames of a hidden tab. While the mini window is open, it keeps the time instead.
  next(loop) { this.beat = this.mini ? this.mini.win : window; this.raf = this.beat.requestAnimationFrame(loop); }

  get asleep() { return document.hidden && !this.mini; }

  disconnectedCallback() { this.closeMini(); for (const e of ['pointerdown', 'keydown']) removeEventListener(e, this.wake); if (this.ctx) this.ctx.close(); this.ctx = null; this.beat.cancelAnimationFrame(this.raf); this.sizer.disconnect(); if (this.stream) this.stream.close(); this.stream = null; }

  attributeChangedCallback(name, old, val) { if (name === 'src' && this.isConnected && old !== val && val !== null) this.connect(val); if (name === 'season' && this.W && old !== val) { this.W = 0; this.layout(true); } if ((name === 'off' || name === 'quiet') && old !== val) this.tidy(old, val); }

  /** quiet: everybody stays calm, and only questions make a sound. off: a list of extras to leave out. */
  get quiet() { return this.hasAttribute('quiet'); }

  set quiet(on) { this.toggleAttribute('quiet', Boolean(on)); }

  get off() { return (this.getAttribute('off') || '').split(/[\s,]+/).filter(k => EXTRAS.includes(k)); }

  set off(list) { this.setAttribute('off', [...list].join(' ')); }

  fun(key) { return !this.off.includes(key) && !(this.quiet && ['bugs', 'talk', 'surprises', 'breaks'].includes(key)); }

  tidy(old, val) { // something was switched on or off: put away what no longer belongs
    if (!this.W) return;
    if (!this.fun('bugs')) this.bugs = [];
    if (!this.fun('talk')) this.chat = this.quip = null;
    if (!this.fun('surprises')) { if (this.guest && this.guest.box && this.fun('breaks')) this.pizza = PIZZA(); this.guest = this.bird = this.cut = null; this.power = 1; }
    if (!this.fun('mess') || this.quiet) this.robot = null;
    if (!this.fun('breaks')) { this.dance = this.pizza = this.invite = null; if (this.guest) this.guest = null; }
    if (this.quiet) { const c = this.cat; if (c.path.length) { c.path = []; c.fast = c.fright = false; c.mode = 'sit'; c.t = 9; } this.bits = []; this.alarm = 0; }
    this.dayCheck = 0;
    const cat = v => String(v || '').includes('cat'); if (cat(old) !== cat(val)) { this.W = 0; this.layout(); }
    for (const p of this.people.values()) if (p.a.status === 'idle' && p.spot && !p.errand && p.act !== 'rest' && !this.fun('breaks')) this.go(p);
    this.talk();
  }

  get sound() { return this.hasAttribute('sound'); }

  set sound(on) { this.toggleAttribute('sound', Boolean(on)); if (on) this.audio(); }

  audio() { // must first be called from a click or key press
    const A = window.AudioContext || window.webkitAudioContext;
    if (!A) return;
    if (!this.ctx) this.ctx = new A();
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }

  /** Play a chime: 'start', 'done' or 'ask'. Chimes that arrive together are spread out a little. */
  play(name, id = '') {
    if (!this.sound || !this.ctx || this.ctx.state !== 'running' || (this.quiet && name !== 'ask')) return false;
    const now = this.ctx.currentTime, at = Math.max(now + .01, this.nextChime || 0);
    if (at > now + 2 && name !== 'ask') return false; // enough at once, but never skip a question
    this.nextChime = at + (name === 'ask' ? .9 : .22);
    chime(this.ctx, this.ctx.destination, name, lookOf(id).seed, at);
    return true;
  }

  /** Real minutes per office day. 0 follows the real clock. */
  get day() { const v = this.getAttribute('day'); return v === null || isNaN(v) ? 24 : Math.max(0, Number(v)); }

  set day(v) { this.setAttribute('day', v); }

  /** auto, or a fixed kind of weather. */
  get weather() { const v = this.getAttribute('weather'); return WEATHER[v] ? v : 'auto'; }

  set weather(v) { this.setAttribute('weather', v); }

  get season() { return this.getAttribute('season') || seasonNow(); }

  set season(v) { this.setAttribute('season', v); }

  /** The weather outside right now. */
  get sky() {
    if (this.weather !== 'auto') return this.weather;
    const roll = hash('w' + (this.dice + Math.floor(this.passed / 5))) % 100, winter = [11, 0, 1].includes(new Date().getMonth());
    return roll < 40 ? 'clear' : roll < 60 ? 'cloudy' : roll < (winter ? 78 : 88) ? 'rain' : roll < (winter ? 84 : 100) ? 'storm' : 'snow';
  }

  get time() { const m = Math.floor(this.hour * 60) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; }

  /** Follow a running agent-office server. */
  connect(base = '') {
    if (this.stream) this.stream.close();
    this.stream = new EventSource(base.replace(/\/$/, '') + '/api/stream');
    this.stream.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.type === 'snapshot') {
        const keep = new Set(m.agents.map(a => a.id));
        for (const id of [...this.people.keys()]) if (!keep.has(id)) this.remove(id);
        m.agents.forEach(a => this.update(a, true));
        if (m.day) this.tally = m.day.jobs;
        if (m.progress) this.progress = m.progress;
      } else if (m.type === 'update') this.update(m.agent);
      else if (m.type === 'remove') this.remove(m.id);
      else if (m.type === 'day') this.tally = m.jobs;
      else if (m.type === 'progress') this.progress = m;
      else if (m.type === 'visit') this.visit(m.from, m.to, m.kind);
      else if (m.type === 'moment') this.moment(m.id, m.kind, m.ok);
      this.dispatchEvent(new CustomEvent('office-message', { detail: m }));
    };
    this.stream.onopen = () => this.dispatchEvent(new CustomEvent('office-online'));
    this.stream.onerror = () => this.dispatchEvent(new CustomEvent('office-offline'));
  }

  /** Add an agent, or change what it is doing. settled = appear in place, without walking in. */
  update(agent, settled = false) {
    if (!agent || !agent.id) return;
    let p = this.people.get(agent.id);
    const before = p && p.a.status;
    if (!p) {
      const taken = new Set([...this.people.values()].map(q => q.seat));
      let seat = 0; while (taken.has(seat)) seat++;
      p = { a: { id: agent.id, name: agent.id, status: 'idle', task: '' }, look: lookOf(agent.id), seat, spot: null, path: [], x: null, dir: 'front', roam: 0 };
      this.people.set(agent.id, p);
    }
    const task = p.a.task; p.a = { ...p.a, ...agent };
    if (!STATUS[p.a.status]) p.a.status = 'working';
    if (before !== p.a.status) p.since = performance.now();
    const busy = s => s && s !== 'idle' && s !== 'done' && s !== 'holding';
    if (busy(p.a.status)) { if (!busy(before)) p.busyFrom = performance.now(); } else p.busyFrom = 0;
    if (p.a.status === 'done' && before !== 'done') { this.finished++; p.party = 4; }
    if (!settled && p.a.status === 'waiting' && before !== 'waiting') this.play('ask', agent.id);
    else if (!settled && busy(p.a.status) && !busy(before)) this.play('start', agent.id);
    if (!settled && p.a.status === 'done' && before !== 'done') this.play('done', agent.id);
    if (!settled) this.notice(p, before, task, busy);
    p.newest = performance.now();
    this.layout();
    if (this.W && p.x === null) { if (settled) this.settle(p); else { p.x = this.door.x; p.y = WALL + 8; this.go(p); } }
    else if (p.errand) { // real news comes first: let the paper fly the rest of the way
      const s = p.a.status, drop = s === 'waiting' || s === 'error' || (p.errand.kind === 'return' && busy(s));
      if (drop) { this.fly(p, p.errand.to); p.errand = null; this.go(p); }
    } else if ((before === 'idle') !== (p.a.status === 'idle')) this.go(p);
    this.talk();
  }

  /** What the work so far has earned: { jobs, hat, trophies }. Something new gets a small celebration. */
  get progress() { return this.prog; }

  set progress(p) {
    const old = this.prog, fresh = [...Object.keys(LOOT).filter(k => p.jobs >= LOOT[k].at && !this.loot.has(k)).map(k => [k, LOOT[k].name, LOOT[k].news]), ...Object.keys(p.trophies || {}).filter(k => TROPHIES[k] && old && !(old.trophies || {})[k]).map(k => ['', TROPHIES[k][0], TROPHIES[k][1]])];
    this.prog = { jobs: p.jobs, hat: HATS[p.hat] ? p.hat : 'party', trophies: { ...p.trophies } };
    const more = fresh.some(f => f[0]); for (const f of fresh) if (f[0]) this.loot.add(f[0]);
    if (more && this.W) { this.W = 0; this.layout(); }
    if (old && fresh.length) this.celebrate(...fresh[0]);
    this.dispatchEvent(new CustomEvent('progress-change', { detail: fresh.map(f => f[1]) }));
  }

  /** A test run or build ended. ok: it worked. */
  moment(id, kind, ok) {
    const p = this.people.get(id); if (!p || !this.W || this.asleep) return;
    p.mood = { ok, kind, t: 3.2 }; this.talk();
    p.fails = ok ? 0 : (p.fails || 0) + 1; if (p.fails > 1) { const m = this.litter(id); m.balls = Math.min(4, m.balls + 1); }
    if (ok) { if (p.lost >= 2) this.quote(p, kind === 'build' ? 'built' : 'green'); p.lost = 0; } else { p.lost = (p.lost || 0) + 1; this.quote(p, p.lost >= 4 ? 'fail4' : p.lost >= 2 ? 'fail2' : 'fail1', .6); }
    const mine = b => b.of === id || (b.kind === kind && (b.homes || []).some(h => (p.a.projects || []).includes(h)));
    if (ok) { for (const b of this.bugs) if (mine(b)) b.over = true; if (this.calm.matches) this.bugs = this.bugs.filter(b => !b.over); }
    else if (this.bugs.length < 5 && this.fun('bugs')) { const d = this.desk(p.seat); this.bugs.push({ of: id, kind, homes: p.a.projects, x: d.x + 24, y: d.y + 47, path: [], age: 0, rest: .6, flee: 0, right: true }); }
    if (this.calm.matches) return;
    if (!ok) { this.alarm = 2; return; }
    p.cheer = 2;
    for (const q of this.people.values()) if (q !== p && q.a.status === 'idle' && !q.path.length) q.cheer = 1 + Math.random();
    const d = this.desk(p.seat);
    for (let i = 0; i < 110; i++) { const a = -Math.PI / 2 + (Math.random() - .5) * 1.9, v = 60 + Math.random() * 90, l = i % 2 ? -26 : 26; this.bits.push({ x: d.x + l, y: d.y + 6, vx: Math.cos(a) * v, vy: Math.sin(a) * v, c: BULBS[i % 5], t: 1.7 + Math.random() * 1.3, s: Math.random() * 6 }); }
    if (this.bits.length > 400) this.bits.splice(0, this.bits.length - 400);
  }

  remove(id) { this.people.delete(id); if (this.selected === id) this.selected = null; this.layout(); this.talk(); }

  clear() { this.people.clear(); this.selected = null; this.finished = 0; this.layout(); this.talk(); }

  select(id) { this.selected = id; this.talk(); }

  get agents() { return [...this.people.values()].map(p => p.a); }

  // The dialogue box: whoever you picked, else whoever needs you, else the latest news.
  talk() {
    const all = [...this.people.values()], pick = f => all.filter(f).sort((a, b) => b.newest - a.newest)[0];
    const p = this.people.get(this.selected) || pick(q => q.a.status === 'waiting') || pick(q => q.mood) || pick(q => q.a.status === 'error') || pick(q => q.a.status !== 'idle') || pick(() => true);
    const [face, b, i, t] = [this.box.querySelector('canvas'), this.box.querySelector('b'), this.box.querySelector('i'), this.box.querySelector('p')];
    face.hidden = !p; face.style.display = p ? '' : 'none';
    const set = (el, v) => { if (el.textContent !== v) el.textContent = v; };
    set(b, p ? p.a.name : 'The office is empty');
    if (this.news && !(p && p.a.status === 'waiting')) { face.style.display = 'none'; set(b, this.news.title); set(i, ''); set(t, this.news.text); return; }
    const mood = p && p.a.status !== 'waiting' && p.mood, look = p && STATUS[mood ? (mood.ok ? 'done' : 'error') : p.a.status];
    set(i, mood ? (mood.ok ? 'Hooray!' : 'Uh-oh') : p ? look.label : ''); if (p) i.style.color = look.color;
    set(t, mood ? `The ${mood.kind === 'build' ? 'build' : 'tests'} ${mood.ok ? (mood.kind === 'build' ? 'worked!' : 'passed!') : 'failed.'}` : p ? p.a.task || { idle: this.resting(p) && p.act !== 'rest' ? ACTS[p.act][1].replace('@', this.catName || 'the cat') : p.a.role || 'Taking a break.', thinking: 'Hmm, let me think.', waiting: 'I need an answer from you.', error: 'Something went wrong.', done: 'All done.' }[p.a.status] || 'On it.' : 'Agents walk in when they start working.');
    if (p && this.faceOf !== p.look) { this.faceOf = p.look; const g = face.getContext('2d'); g.fillStyle = '#33506b'; g.fillRect(0, 0, 24, 24); g.fillStyle = '#41627f'; g.fillRect(0, 0, 24, 10); g.drawImage(sprite(p.look, 'front', 0, true), 0, 1); }
    this.cv.setAttribute('aria-label', 'Office. ' + (all.map(q => `${q.a.name}: ${STATUS[q.a.status].label}${q.a.task ? ', ' + q.a.task : ''}`).join('. ') || 'Nobody here yet.') + (this.catName ? ` ${this.catName} the cat is here too.` : ''));
  }

  tick(dt) {
    const day = this.day, n = new Date();
    this.passed += day ? dt * 24 / (day * 60) : dt / 3600;
    this.hour = day ? (this.hour + dt * 24 / (day * 60)) % 24 : n.getHours() + n.getMinutes() / 60;
    const to = WEATHER[this.sky], ease = this.air ? Math.min(1, dt / 1.6) : 1;
    this.air = Object.fromEntries(Object.keys(to).map(k => [k, this.air ? this.air[k] + (to[k] - this.air[k]) * ease : to[k]]));
    this.flash = Math.max(0, this.flash - dt);
    if (this.sky === 'storm' && !this.calm.matches && (this.strike -= dt) <= 0) { this.strike = 7 + Math.random() * 12; this.flash = .32; } // one soft flash, never a strobe
    for (const p of this.people.values()) {
      if (p.party > 0 && (p.party -= dt) <= 0 && p.a.status === 'done') { p.a = { ...p.a, status: 'idle', task: '' }; if (!p.errand) this.go(p); this.talk(); }
      if (p.mood && (p.mood.t -= dt) <= 0) { p.mood = null; this.talk(); }
      if (p.cheer > 0) p.cheer -= dt;
      if (p.errand) this.run(p, dt);
      const left = WALK * (this.roving(p) || p.hurry ? 1.7 : 1) * Math.min(dt, .2);
      this.walk(p, left);
      if (!p.path.length && p.a.status !== 'idle') p.hurry = false;
      if (p.playing && !(this.resting(p) && p.spot[5] === 'play')) { this.dispatchEvent(new CustomEvent('arcade-score', { detail: { name: p.a.name, score: Math.round(p.playing * (8 + Math.random() * 14)) * 10 } })); p.playing = 0; }
      if (this.resting(p)) { if (!p.at) this.begin(p); p.at = (p.at || 0) + dt; }
      if (this.resting(p) && p.spot[5] === 'play') p.playing = (p.playing || 0) + dt;
      if (p.a.status === 'idle' && !p.errand && !p.path.length && p.x !== null && !this.calm.matches && !this.chatting(p) && (p.roam -= dt) <= 0) this.go(p);
    }
    if (this.news && (this.news.t -= dt) <= 0) { this.news = null; this.talk(); }
    this.litters(dt); this.sweep(dt); this.crawl(dt); this.happenings(dt);
    this.hush -= dt; if (this.quip && ((this.quip.t -= dt) <= 0 || (this.quip.p !== this.guest && !this.people.has(this.quip.p.a.id)) || this.quip.p.a.status === 'waiting')) this.quip = null;
    for (const p of this.people.values()) if (['working', 'thinking'].includes(p.a.status)) { p.hours = (p.hours || 0) + dt; if (!p.long && p.busyFrom && performance.now() - p.busyFrom > 600000) { p.long = true; this.quote(p, 'long'); } if (p.hours > 7200 && !p.tired) p.tired = this.quote(p, 'day'); }
    this.breaks(dt); this.prowl(dt);
    this.alarm = Math.max(0, this.alarm - dt);
    this.papers = this.papers.filter(q => (q.t += dt) < q.T);
    this.bits = this.bits.filter(b => (b.t -= dt) > 0);
    for (const b of this.bits) { b.vy = Math.min(38, b.vy + 150 * dt); b.vx *= 1 - 1.6 * dt; b.x += (b.vx + Math.sin(b.s + b.t * 6) * 8) * dt; b.y += b.vy * dt; }
    this.draw();
  }

  onCat(e) { const c = this.cat; if (!this.W || !this.catName || c.x === null) return false; const b = this.cv.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * this.W, y = (e.clientY - b.top) / b.height * this.H; return Math.abs(x - c.x) < 11 && y > c.y - 15 && y < c.y + 3; }

  onGame(e) { const q = this.game; if (!this.W || !q) return false; const b = this.cv.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * this.W, y = (e.clientY - b.top) / b.height * this.H; return Math.abs(x - q.x) < 13 && y > q.y - 45 && y < q.y - 4; }

  onBoard(e) { const q = this.board; if (!this.W || !q) return false; const b = this.cv.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * this.W, y = (e.clientY - b.top) / b.height * this.H; return x > q.x && x < q.x + q.w && y > q.y && y < q.y + q.h; }

  hit(e) {
    if (!this.W) return null;
    const b = this.cv.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * this.W, y = (e.clientY - b.top) / b.height * this.H;
    for (const p of this.people.values()) if (Math.abs(x - p.x) < 10 && y > p.y - 26 && y < p.y + 4) return p;
    for (const p of this.people.values()) { const d = this.desk(p.seat); if (Math.abs(x - d.x) < 34 && y > d.y - 16 && y < d.y + 58) return p; }
    return null;
  }

  r(c, x, y, w = 1, h = 1) { this.pen.fillStyle = c; this.pen.fillRect(x, y, w, h); }

  ob(c, x, y, w, h, hi, lo) { this.r(INK, x, y, w, h); this.r(c, x + 1, y + 1, w - 2, h - 2); if (hi) { this.r(hi, x + 1, y + 1, w - 2, 1); this.r(hi, x + 1, y + 1, 1, h - 2); } if (lo) { this.r(lo, x + 1, y + h - 2, w - 2, 1); this.r(lo, x + w - 2, y + 1, 1, h - 2); } }

  draw() {
    if (!this.W) return;
    const g = this.pen = this.g, t = this.still && this.still.matches ? 0 : performance.now() / 1000, sky = this.climate(skyAt(this.hour));
    const seated = new Map();
    for (const p of this.people.values()) if (p.x !== null && !p.path.length && !this.roving(p) && (p.a.status !== 'idle' || !p.spot)) seated.set(p.seat, p);
    g.drawImage(this.floor, 0, 0);
    this.outside(sky, t);
    this.clock();
    if (this.selected && this.people.has(this.selected)) { const d = this.desk(this.people.get(this.selected).seat); g.fillStyle = 'rgba(124,200,255,.24)'; g.fillRect(d.x - 38, d.y - 20, 76, 80); }
    // everything that stands on the floor, back to front
    const shaking = [...this.people.values()].some(p => this.shaking(p)), list = this.things.filter(q => !(q.gift && shaking)).map(q => ({ y: q.base, f: () => g.drawImage(q.c, q.x, q.y) }));
    for (let i = 0; i < this.cols * this.rows; i++) { const d = this.desk(i); list.push({ y: d.y + 47, f: () => this.chair(d.x, d.y + 47, seated.has(i) && !this.up(seated.get(i))) }); }
    for (const p of this.people.values()) if (this.messy(p)) { const d = this.desk(p.seat); list.push({ y: d.y + 35.6, f: () => this.drawMess(p, d) }, { y: d.y + 34, f: () => this.drawMess(p, d, true) }); }
    if (this.guest) list.push({ y: this.guest.y, f: () => this.drawGuest(t) });
    if (this.bird) list.push({ y: this.bird.mode === 'fly' ? 1e4 : this.bird.y, f: () => this.drawBird(this.bird, t) });
    for (const b of this.bugs) list.push({ y: b.y, f: () => this.drawBug(b, t) });
    if (this.robot) list.push({ y: this.robot.y - .1, f: () => this.drawRobot(t) });
    if (this.places.tank) { const { x, y } = this.places.tank; list.push({ y: y + .1, f: () => { for (const [i, c, h] of [[0, '#ff8a3c', 19], [1, '#ffd36b', 16]]) { const u = Math.sin(t * (.5 + i * .17) + i * 2), a = Math.round(x + u * 12), b = y - h + Math.round(Math.sin(t * 1.3 + i) * 1), s = Math.cos(t * (.5 + i * .17) + i * 2) > 0 ? 1 : -1; this.r(c, a - 2, b - 1, 4, 3); this.r(c, a - s * 3 - (s < 0 ? 0 : 1), b - 1 + Math.floor(t * 4) % 2, 2, 2); this.r(INK, a + (s > 0 ? 1 : -2), b - 1); } for (let i = 0; i < 2; i++) { const f = t ? (t * .5 + i * .5) % 1 : .4; this.r('#d8f2ff', x + 7 + i, y - 16 - Math.floor(f * 7)); } } }); }
    if (this.places.record) { const { x, y } = this.places.record; list.push({ y: this.places.record.y + 29.5, f: () => { const k = this.dance && t ? Math.floor(t * 8) % 4 : 0; this.r('#5a5870', x - 5 + [0, 6, 6, 0][k], y - 9 + [0, 0, 5, 5][k], 1, 1); } }); }
    if (this.bowl && this.bowl.food > 0) list.push({ y: this.bowl.y + .1, f: () => { const b = this.bowl, w = Math.ceil(b.food * 5); this.r('#b9743f', b.x - w, b.y - 6, w * 2, 2); this.r('#d99a5b', b.x - w + 1, b.y - 7, Math.max(1, w * 2 - 3), 1); } });
    if (this.pizza) list.push({ y: this.snack.y + 21.5, f: () => this.box6(this.snack.x, this.snack.y + 1) });
    const jobs = new Map([...this.people.values()].map(p => [p.seat, jobOf(p.a)]));
    for (let i = 0; i < this.cols * this.rows; i++) { const d = this.desk(i), c = this.props(jobs.get(i) || 'plain', i); list.push({ y: d.y + 35.5, f: () => g.drawImage(c, d.x - 32, d.y - 22) }); }
    for (const p of this.people.values()) if (p.x !== null) list.push({ y: this.standY(p), f: () => this.person(p, t) });
    if (this.catName && this.cat.x !== null) list.push({ y: this.cat.den ? this.cat.y + .6 : this.cat.y, f: () => this.drawCat(t) });
    list.sort((a, b) => a.y - b.y).forEach(q => { this.pen = g; q.f(); });
    this.lights(sky, seated, t);
    // screens and lampshades glow, so they are drawn after the light
    this.pen = g;
    for (let i = 0; i < this.cols * this.rows; i++) { const d = this.desk(i), p = this.power > .5 ? seated.get(i) : null; this.screen(d.x - 13, d.y - 13, p && p.mood && p.a.status !== 'waiting' ? { ...p, a: { ...p.a, status: p.mood.ok ? 'done' : 'error' } } : p, t); if (jobs.get(i) === 'dev') this.second(d.x - 29, d.y - 10, p && p.a.status !== 'idle' ? p : null, t); if (p && p.a.status !== 'idle' && sky.dark > .15) { this.ob('#f0c862', d.x + 18, d.y - 10, 11, 7, '#ffeeb4'); } }
    this.drawCakes(t);
    if (this.places.neon && this.power > .5) { const { x, y } = this.places.neon, off = t && t % 11 > 10.7 && Math.floor(t * 20) % 2; if (!off) spell((...a) => this.r(...a), NEON, x - 7, y - 14, { p: '#ff8ac4', b: '#9fdcff', y: '#ffe08a' }); }
    if (this.power > .5) this.festive(t);
    this.playful(t);
    if (this.power < .7) for (const [x, y] of this.candles) { this.r(INK, x - 2, y - 7, 5, 8); this.r('#fff3d6', x - 1, y - 6, 3, 6); this.r('#ffb13c', x - 1, y - 11, 3, 4); this.r('#fff6c8', x, y - 10 - Math.floor(t * 6 + x) % 2, 1, 3); }
    if (this.catName && sky.dark > .3 && this.cat.mode === 'sit' && !(this.robot && this.robot.on) && !this.cat.path.length && this.cat.love <= 0 && t % 3.7 >= .16) { const c = this.cat, x = Math.round(c.x) - 7, y = Math.round(c.y) - 13; this.r('#d9e85c', x + 3, y + 4, 1, 2); this.r('#d9e85c', x + 8, y + 4, 1, 2); }
    this.loose(t);
    for (const p of this.people.values()) if (p.x !== null) this.icon(p, t);
    const o = this.out; o.imageSmoothingEnabled = false; o.drawImage(this.scene, 0, 0, this.W * this.k, this.H * this.k);
    this.names(o, this.k, window.devicePixelRatio || 1);
    if (this.mini) this.drawMini();
  }

  speech(o, k, dpr) { // what someone is saying, in real text
    if (this.chat) { const c = this.chat; this.balloon(o, k, dpr, c.line ? c.b : c.a, c.words[c.line]); }
    if (this.quip) this.balloon(o, k, dpr, this.quip.p, this.quip.text);
  }

  balloon(o, k, dpr, p, text) {
    const size = Math.round(14 * dpr), pad = 8 * dpr; o.font = `400 ${size}px "Atkinson Hyperlegible", system-ui, "Segoe UI", sans-serif`;
    const w = o.measureText(text).width + pad * 2, h = size + pad * 1.3, tip = p.x * k, x = Math.max(4 * dpr, Math.min(this.W * k - w - 4 * dpr, tip - w / 2)), y = Math.max(2 * dpr, (p.y - 30) * k - h);
    const box = (g, c) => { o.fillStyle = c; o.fillRect(x - g + k, y - g, w + g * 2 - k * 2, h + g * 2); o.fillRect(x - g, y - g + k, w + g * 2, h + g * 2 - k * 2); };
    box(k, INK); o.fillRect(tip - 3 * k, y + h, 6 * k, 3 * k); box(0, '#fffaf0'); o.fillRect(tip - 2 * k, y + h - k, 4 * k, 2 * k); o.fillRect(tip - k, y + h + k, 2 * k, k);
    o.fillStyle = '#2b1f2b'; o.fillText(text, x + w / 2, y + h / 2 + dpr);
  }

  names(o, k, dpr) { // real text at full resolution, so it stays sharp and any alphabet works
    const size = Math.round(15 * dpr);
    o.font = `700 ${size}px "Atkinson Hyperlegible", system-ui, "Segoe UI", sans-serif`; o.textAlign = 'center'; o.textBaseline = 'middle'; o.lineJoin = 'round'; o.lineWidth = Math.max(3, 4 * dpr); o.strokeStyle = '#1d1420';
    const placed = []; // names that would overlap move down a line
    for (const p of [...this.people.values()].sort((a, b) => a.x - b.x)) {
      if (p.x === null || p.path.length) continue;
      const away = this.roving(p) || (p.a.status === 'idle' && p.spot), d = this.desk(p.seat);
      const x = (away ? p.x : d.x) * k, y = (away ? p.y + (p.spot && p.spot[3] ? 14 : 7) : d.y + 60) * k, max = (away ? 80 : this.area / this.cols - 4) * k;
      let s = (p.a.name + (p.a.runs > 1 ? ` x${p.a.runs}` : ''));
      if (o.measureText(s).width > max) { let c = [...s]; while (c.length > 1 && o.measureText(c.join('') + '…').width > max) c.pop(); s = c.join('').trimEnd() + '…'; }
      const half = o.measureText(s).width / 2 + 3 * dpr; let cx = Math.max(half, Math.min(this.W * k - half, x));
      for (const q of placed) { const need = q[2] + half + 4 * dpr - (cx - q[0]); if (Math.abs(q[1] - y) < size && need > 0 && need < 22 * dpr && cx + need + half < this.W * k) cx += need; } // nearly fits: slide it sideways
      let ny = y; const gap = 2 * dpr, hits = () => placed.some(q => Math.abs(q[0] - cx) < q[2] + half && Math.abs(q[1] - ny) < size);
      while (hits()) ny += gap;
      placed.push([cx, ny, half]);
      o.strokeText(s, cx, ny); o.fillStyle = p.a.status === 'waiting' ? '#ffd36b' : '#fff6e3'; o.fillText(s, cx, ny);
    }
    if (this.catName && this.cat.x !== null && (this.hover || this.cat.love > 0)) { const c = this.cat, half = o.measureText(this.catName).width / 2 + 3 * dpr; let y = (c.y + 7) * k; while (placed.some(q => Math.abs(q[0] - c.x * k) < q[2] + half && Math.abs(q[1] - y) < size)) y += 2 * dpr; o.strokeText(this.catName, c.x * k, y); o.fillStyle = '#d9e85c'; o.fillText(this.catName, c.x * k, y); }
    if (this.board) { // today's finished jobs, in chalk
      const q = this.board, x = (q.x + q.w / 2) * k, font = n => `700 ${Math.round(n * k)}px "Atkinson Hyperlegible", system-ui, "Segoe UI", sans-serif`;
      o.fillStyle = '#eaf5ee'; o.font = font(6.5); o.fillText('Today', x, (q.y + 7) * k); o.font = font(13); o.fillText(String(this.tally ?? this.finished), x, (q.y + 18) * k);
    }
    this.speech(o, k, dpr);
  }

  /** A small office that stays on top of other programs. Needs Chrome or Edge, and a click to open. */
  static get canMini() { return 'documentPictureInPicture' in window && window.top === window; }
}
