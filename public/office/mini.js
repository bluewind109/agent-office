// The mini window that stays on top.

part(class {
  async openMini() {
    if (this.mini || !AgentOffice.canMini) return false;
    const win = await documentPictureInPicture.requestWindow({ width: 340, height: 300 }), d = win.document;
    const base = d.createElement('base'), style = d.createElement('style'); base.href = location.href;
    let fonts = ''; for (const s of document.styleSheets) try { for (const r of s.cssRules) if (r.type === 5) fonts += r.cssText; } catch {}
    style.textContent = fonts + `html,body{height:100%;margin:0}body{display:flex;flex-direction:column;background:#18243e;color:#fff6e3;font:16px/1.3 "Atkinson Hyperlegible",system-ui,"Segoe UI",sans-serif;overflow:hidden}
      canvas{flex:1;min-height:0;width:100%;display:block;cursor:pointer}
      button{all:unset;box-sizing:border-box;width:100%;padding:8px 12px 9px;border-top:3px solid #f3e7cd;cursor:pointer}button:focus-visible{outline:3px solid #7cc8ff;outline-offset:-4px}
      b{color:#7cc8ff}i{font-style:normal;margin-left:8px;font-size:15px}span{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}em{float:right;font-style:normal;font-size:14px;color:#b9c7e0;margin-left:8px}
      .ask{background:#ffd36b;color:#241a08}.ask b,.ask i,.ask em{color:#241a08!important}`;
    d.head.append(base, style); d.title = document.title;
    const cv = d.createElement('canvas'), strip = d.createElement('button'), more = d.createElement('em'), b = d.createElement('b'), i = d.createElement('i'), t = d.createElement('span');
    strip.type = 'button'; strip.title = 'Open the full office'; strip.append(more, b, i, t); d.body.append(cv, strip);
    const back = () => window.focus(); strip.onclick = back;
    cv.onclick = e => { const m = this.mini, r = cv.getBoundingClientRect(), x = m.x + (e.clientX - r.left) / r.width * m.w, y = m.y + (e.clientY - r.top) / r.height * m.h, c = this.cat; if (this.catName && c.x !== null && Math.abs(x - c.x) < 11 && y > c.y - 15 && y < c.y + 3) this.pet(); else back(); };
    this.beat.cancelAnimationFrame(this.raf);
    this.mini = { win, cv, strip, more, b, i, t, ink: document.createElement('canvas'), x: null, y: null, turn: 0, who: null };
    win.addEventListener('pagehide', () => this.closeMini(), { once: true });
    this.next(this.loop); this.draw();
    this.dispatchEvent(new CustomEvent('mini-change', { detail: true }));
    return true;
  }

  closeMini() {
    const m = this.mini; if (!m) return;
    this.beat.cancelAnimationFrame(this.raf); this.mini = null; try { m.win.close(); } catch {}
    if (this.isConnected) this.next(this.loop);
    this.dispatchEvent(new CustomEvent('mini-change', { detail: false }));
  }

  // Who to show: someone who needs you, then trouble or good news, then each busy agent in turn.
  star(now) {
    const all = [...this.people.values()].filter(p => p.x !== null), m = this.mini, newest = (a, b) => b.newest - a.newest;
    const first = all.filter(p => p.a.status === 'waiting').sort(newest)[0] || all.filter(p => p.mood).sort(newest)[0] || all.filter(p => p.a.status === 'error').sort(newest)[0];
    if (first) { m.turn = now + 1500; return m.who = first; }
    let busy = all.filter(p => ['working', 'thinking'].includes(p.a.status)); if (!busy.length) busy = all.filter(p => p.a.status === 'holding' || p.a.status === 'done');
    if (!busy.length) return m.who = null;
    if (!busy.includes(m.who) || now > m.turn) { m.who = busy[(busy.indexOf(m.who) + 1) % busy.length]; m.turn = now + 9000; }
    return m.who;
  }

  drawMini() {
    const m = this.mini, dpr = m.win.devicePixelRatio || 1, W = Math.round(m.cv.clientWidth * dpr), H = Math.round(m.cv.clientHeight * dpr); if (W < 8 || H < 8) return;
    if (m.cv.width !== W || m.cv.height !== H) { m.cv.width = m.ink.width = W; m.cv.height = m.ink.height = H; m.x = null; }
    const now = performance.now(), p = this.star(now), k = Math.max(1, Math.round(1.9 * dpr)), w = W / k, h = H / k, floor = this.H - this.foot + 14;
    const at = p ? { x: p.x, y: p.y - 12 } : { x: this.den[0], y: this.den[1] - 4 }, clamp = (v, size, max) => (size >= max ? (max - size) / 2 : Math.max(0, Math.min(max - size, v)));
    const tx = clamp(at.x - w / 2, w, this.W), ty = clamp(at.y - h / 2, h, floor), glide = m.x === null || this.still.matches ? 1 : .14;
    if (m.x === null) { m.x = tx; m.y = ty; } m.x += (tx - m.x) * glide; m.y += (ty - m.y) * glide; m.w = w; m.h = h;
    const o = m.ink.getContext('2d'), x = Math.round(m.x * k), y = Math.round(m.y * k); // drawn here first, because this page has the fonts
    o.setTransform(1, 0, 0, 1, 0, 0); o.fillStyle = INK; o.fillRect(0, 0, W, H); o.imageSmoothingEnabled = false; o.translate(-x, -y);
    o.drawImage(this.scene, 0, 0, this.W * k, this.H * k); this.names(o, k, dpr);
    m.cv.getContext('2d').drawImage(m.ink, 0, 0);
    const set = (el, v) => { if (el.textContent !== v) el.textContent = v; }, s = p && p.a.status, mood = p && s !== 'waiting' && p.mood, busy = [...this.people.values()].filter(q => q !== p && ['working', 'thinking'].includes(q.a.status)).length, asks = [...this.people.values()].filter(q => q !== p && q.a.status === 'waiting').length;
    set(m.b, p ? p.a.name : 'All quiet'); set(m.i, !p ? '' : mood ? (mood.ok ? 'Hooray!' : 'Uh-oh') : STATUS[s].label); m.i.style.color = p ? STATUS[mood ? (mood.ok ? 'done' : 'error') : s].color : '';
    set(m.t, !p ? 'Everyone is on a break.' : mood ? `The ${mood.kind === 'build' ? 'build' : 'tests'} ${mood.ok ? (mood.kind === 'build' ? 'worked!' : 'passed!') : 'failed.'}` : p.a.task || STATUS[s].label);
    set(m.more, asks ? `+${asks} more` : busy ? `+${busy} working` : ''); m.strip.className = s === 'waiting' ? 'ask' : '';
  }
});
