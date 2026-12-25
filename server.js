#!/usr/bin/env node
// Agent office server. No dependencies.
//   node server.js                              agents are kept in ./agents
//   node server.js "D:/Games/A" "D:/Games/B"    use each project's .claude/agents
'use strict';
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
require('./public/factory.js');
const { bundle } = require('./bundle.js');
const { atWork } = require('./sessions.js');
const { slug, title, toMarkdown, parse } = globalThis.AgentFactory;

const PORT = Number(process.env.PORT || 4141);
const HOST = process.env.HOST || '127.0.0.1';
const PROJECTS = process.argv.slice(2).map(p => ({ name: path.basename(path.resolve(p)), root: path.resolve(p), dir: path.join(path.resolve(p), '.claude', 'agents') }));
if (!PROJECTS.length) PROJECTS.push({ name: 'This office', dir: path.join(__dirname, 'agents') });
for (const p of PROJECTS) if (p.root && !fs.existsSync(p.root)) { console.error(`There is no folder at ${p.root}`); process.exit(1); }
const STALE = Number(process.env.STALE_MINUTES || 15) * 60e3;
const ORIGINS = (process.env.ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
const STATUSES = ['working', 'thinking', 'waiting', 'error', 'done', 'idle'];
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/;
const FONTS = Object.fromEntries([400, 700].map(w => [`/fonts/atkinson-${w}.woff2`, [`fonts/atkinson-${w}.woff2`, 'font/woff2']]));
const FILES = { ...FONTS, '/': ['index.html', 'text/html'], '/office.js': [bundle, 'text/javascript'], '/arcade.js': ['arcade.js', 'text/javascript'], '/factory.js': ['factory.js', 'text/javascript'] };

const agents = new Map();  // id -> what the office shows
const runs = new Map();    // id -> Set of runs in progress, for agents working in parallel
const files = new Map();   // full path -> { text, id }
const watchers = new Set();

// How long an agent may stay silent before the office assumes it stopped. One long command
// sends nothing until it ends, and an agent that waits for you may wait all day.
const COMMAND = Math.max(STALE, 3 * 3600e3);
const patience = a => (a.status === 'waiting' || a.status === 'holding' ? Math.max(STALE, 12 * 3600e3) : a.status === 'working' && a.tool ? COMMAND : STALE);

const send = m => { for (const w of watchers) w.write(`data: ${JSON.stringify(m)}\n\n`); };
const cut = (v, n) => (v === undefined || v === null ? undefined : String(v).replace(/\s+/g, ' ').trim().slice(0, n));

function put(id, change) {
  const a = { id, name: title(id), role: '', status: 'idle', task: '', ...agents.get(id) };
  for (const k in change) if (change[k] !== undefined) a[k] = change[k];
  a.updated = Date.now();
  agents.set(id, a); meet(a);
  send({ type: 'update', agent: a });
  remember();
  if ([...agents.values()].filter(q => q.status === 'working' || q.status === 'thinking').length >= 5) award('crowd', a.updated);
  return a;
}
function drop(id) { forget(id); agents.delete(id); runs.delete(id); send({ type: 'remove', id }); remember(); }

// ---- helpers: while they work, the main agent waits at its desk
const helpers = new Map();   // run -> { boss, id }
const leaving = new Map();   // boss -> when to stop waiting. A moment of grace, so the result can be handed over.
const awaits = boss => [...new Set([...helpers.values()].filter(h => h.boss === boss).map(h => agents.get(h.id)?.name || title(h.id)))];
const holding = names => `Waiting for ${names.length > 2 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names.join(' and ')}`;
function settle(boss) {
  const b = agents.get(boss); if (!b || !['idle', 'done', 'holding'].includes(b.status)) return;
  const names = awaits(boss);
  if (names.length) { leaving.delete(boss); if (b.status !== 'holding' || b.task !== holding(names)) put(boss, { status: 'holding', task: holding(names), tool: '' }); }
  else if (b.status === 'holding' && !leaving.has(boss)) { leaving.set(boss, Date.now() + 9000); put(boss, { task: 'Getting the result' }); }
}
function forget(id) { for (const [run, h] of helpers) if (h.id === id || h.boss === id) { helpers.delete(run); if (h.boss !== id) settle(h.boss); } }

// ---- the day log: finished jobs and checks, one small file for each real day, kept for 30 days
const KEEP = Number(process.env.KEEP_DAYS || 30);
const jobs = new Map();      // what is going on now: key -> { id, name, start, last, on, busy }
const dayOf = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const days = () => { try { return fs.readdirSync(path.join(MEMORY, 'days')).filter(f => f.endsWith('.jsonl')).map(f => f.slice(0, -6)).filter(d => DAY.test(d)).sort(); } catch { return []; } };
const lines = d => { try { return fs.readFileSync(path.join(MEMORY, 'days', `${d}.jsonl`), 'utf8').split('\n').flatMap(l => { try { return l ? [JSON.parse(l)] : []; } catch { return []; } }); } catch { return []; } };
let today = { date: '', jobs: 0 };
function countToday() { const d = dayOf(Date.now()); if (today.date !== d) { today = { date: d, jobs: lines(d).filter(l => l.t === 'job' && l.ok).length }; send({ type: 'day', ...today }); clean(); } return today; }
function clean() { const old = dayOf(Date.now() - KEEP * 864e5); for (const d of days()) if (d <= old) try { fs.unlinkSync(path.join(MEMORY, 'days', `${d}.jsonl`)); } catch {} }
function log(at, line) {
  countToday();
  try { fs.mkdirSync(path.join(MEMORY, 'days'), { recursive: true }); fs.appendFileSync(path.join(MEMORY, 'days', `${dayOf(at)}.jsonl`), JSON.stringify(line) + '\n'); } catch { return; }
  if (progress) { grow(line, at); keepProgress(); }
  if (line.t === 'job' && line.ok && dayOf(at) === today.date) { today.jobs++; send({ type: 'day', ...today }); }
}
// ---- trophies: what all the work so far has earned. Kept for good, unlike the day log.
const PROGRESS = () => path.join(MEMORY, 'progress.json'), HATS = ['party', 'santa', 'crown', 'top', 'bow', 'none'];
let progress = null;         // { jobs, hat, streak, broken, trophies: { key: when } }
/** The day an agent first showed up, for its birthday. Only for agents that stay: hired ones and main agents. */
function meet(a) {
  if (!progress || !(a.hired || a.main)) return;
  if (!progress.met[a.id]) { progress.met[a.id] = a.updated || Date.now(); keepProgress(); }
  a.born = progress.met[a.id];
}
function award(key, at) { if (progress && !progress.trophies[key]) { progress.trophies[key] = at; keepProgress(); } }
function grow(l, at) {
  const p = progress, first = l.start || l.at || at; if (l.id && !(p.met[l.id] <= first)) p.met[l.id] = first;
  const win = key => { p.trophies[key] = p.trophies[key] || at; };
  if (l.t === 'job' && l.ok) { p.jobs++; if (new Date(l.end).getHours() < 5) win('night'); }
  if (l.t === 'check' && l.kind === 'tests') { p.streak = l.ok ? p.streak + 1 : 0; if (l.ok) win('green'); if (p.streak >= 10) win('streak'); }
  if (l.t === 'check' && l.kind === 'build') { if (l.ok && p.broken) win('fixed'); p.broken = !l.ok; }
}
const shown = () => ({ jobs: progress.jobs, hat: progress.hat, streak: progress.streak, trophies: progress.trophies });
function keepProgress() {
  try { fs.mkdirSync(MEMORY, { recursive: true }); fs.writeFileSync(PROGRESS() + '.new', JSON.stringify(progress)); fs.renameSync(PROGRESS() + '.new', PROGRESS()); } catch {}
  send({ type: 'progress', ...shown() });
}
function loadProgress() {
  let old = null; try { old = JSON.parse(fs.readFileSync(PROGRESS(), 'utf8')); } catch {}
  progress = { jobs: 0, hat: 'party', streak: 0, broken: false, trophies: {}, met: {} };
  const all = days().flatMap(lines);
  if (old && Number.isFinite(old.jobs)) {
    Object.assign(progress, old, { trophies: { ...old.trophies }, met: { ...old.met } });
    if (!old.met) for (const l of all) { const at = l.start || l.at; if (l.id && at && !(progress.met[l.id] <= at)) progress.met[l.id] = at; }
    return agents.forEach(meet);
  }
  for (const l of all) grow(l, l.end || l.at || Date.now()); // the first time: count the work already done
  agents.forEach(meet); keepProgress();
}
function wear(b) { if (!HATS.includes(b?.hat)) throw [400, `hat must be one of: ${HATS.join(', ')}`]; progress.hat = b.hat; keepProgress(); return shown(); }

/** Follows one job from its first step to its last. Only time spent working or thinking counts. */
function track(key, id, status, at) {
  const on = status === 'working' || status === 'thinking'; let j = jobs.get(key);
  if (!j) { if (on) jobs.set(key, { id, name: agents.get(id)?.name || title(id), start: at, last: at, on, busy: 0 }); return; }
  if (j.on) j.busy += Math.max(0, Math.min(at - j.last, 3 * 3600e3));
  j.last = at; j.on = on;
  if (['done', 'idle', 'gone'].includes(status)) { jobs.delete(key); log(at, { t: 'job', id: j.id, name: j.name, start: j.start, end: at, busy: Math.round(j.busy), ok: status === 'done' }); }
}
function summary(d) {
  const all = lines(d), done = all.filter(l => l.t === 'job'), who = new Map(), hours = Array(24).fill(0), checks = { tests: { pass: 0, fail: 0 }, build: { pass: 0, fail: 0 } };
  for (const j of done) {
    const a = who.get(j.id) || { id: j.id, name: j.name, jobs: 0, stopped: 0, time: 0, longest: 0 }; who.set(j.id, a);
    a.name = j.name; a[j.ok ? 'jobs' : 'stopped']++; a.time += j.busy; a.longest = Math.max(a.longest, j.busy);
    const from = Math.max(j.start, new Date(`${d}T00:00:00`).getTime()), span = Math.max(1, j.end - from); // spread the working time over the hours it took
    for (let t = from; t <= j.end;) { const h = new Date(t), next = new Date(t); next.setHours(h.getHours() + 1, 0, 0, 0); const to = Math.min(j.end, next.getTime()); hours[h.getHours()] += j.busy * (to - t || 1) / span; if (to >= j.end) break; t = to; }
  }
  for (const c of all) if (c.t === 'check' && checks[c.kind]) checks[c.kind][c.ok ? 'pass' : 'fail']++;
  const list = [...who.values()].sort((a, b) => b.time - a.time);
  return { date: d, jobs: done.filter(j => j.ok).length, time: list.reduce((n, a) => n + a.time, 0), agents: list, checks, hours: hours.map(Math.round), going: d === dayOf(Date.now()) ? jobs.size : 0 };
}

// ---- memory: who was busy, so a restart does not send everyone on a break
const MEMORY = process.env.AGENT_OFFICE_MEMORY || path.join(__dirname, 'memory');
const STATE = path.join(MEMORY, 'state.json'), MISSED = path.join(MEMORY, 'missed.jsonl');
let saving = null, ready = false;
function save() {
  clearTimeout(saving); saving = null; if (!ready) return;
  const busy = [...agents.values()].filter(a => !['idle', 'done'].includes(a.status)).map(({ id, name, role, status, task, tool, updated }) => ({ id, name, role, status, task, tool, updated, runs: [...(runs.get(id) || [])] }));
  const sessions = PROJECTS.filter(p => p.main).map(p => ({ main: p.main, session: p.session || null, seen: Boolean(p.seen) }));
  try { fs.mkdirSync(MEMORY, { recursive: true }); fs.writeFileSync(STATE + '.new', JSON.stringify({ at: Date.now(), busy, sessions, helpers: [...helpers], jobs: [...jobs] })); fs.renameSync(STATE + '.new', STATE); } catch {}
}
function remember() { if (ready && !saving) { saving = setTimeout(save, 400); saving.unref(); } }
function recall() {
  loadProgress();
  let old = {}; try { old = JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch {}
  for (const s of old.sessions || []) { const p = PROJECTS.find(q => q.main === s.main); if (p) { p.session = s.session; if (s.seen) { p.seen = true; put(p.main, { role: `Main agent for ${p.name}` }); } } }
  for (const b of old.busy || []) {
    if (!agents.has(b.id) && !/^session-/.test(b.id)) continue; // another project, or an agent that is gone
    runs.set(b.id, new Set(b.runs)); const known = agents.get(b.id);
    put(b.id, { ...(known ? {} : { name: b.name, role: b.role }), status: b.status, task: b.task, tool: b.tool, runs: b.runs.length }).updated = b.updated;
  }
  for (const [run, h] of old.helpers || []) if (agents.has(h.boss) && agents.has(h.id) && runs.get(h.id)?.has(run)) helpers.set(run, h);
  for (const [key, j] of old.jobs || []) if (agents.has(j.id)) jobs.set(key, j);
  let text = ''; try { fs.renameSync(MISSED, MISSED + '.read'); text = fs.readFileSync(MISSED + '.read', 'utf8'); fs.unlinkSync(MISSED + '.read'); } catch {}
  for (const line of text.split('\n')) {
    let e; try { e = JSON.parse(line); } catch { continue; }
    if (!e || e.at < old.at || (e.project && !projectOf(e.project))) continue; // the office was open then, and knows better
    try { const a = event(e, Number(e.at) || Date.now()); if (a.id && agents.has(a.id)) agents.get(a.id).updated = Number(e.at) || Date.now(); } catch {}
  }
  for (const a of agents.values()) if (a.status === 'done' || (a.status !== 'idle' && Date.now() - a.updated > patience(a))) { end(a); put(a.id, { status: 'idle', task: '', tool: '', runs: 0 }); }
  arrive();
  for (const a of agents.values()) if (a.main || /^session-/.test(a.id)) settle(a.id);
  countToday(); clean(); ready = true; save();
}
// ---- agents that were at work before the office opened, and that the hook has not told us about
const found = new Map();     // run or session -> its event. Followed until the hook speaks up or the work ends.
const keyOf = e => String(e.run || e.agent);
const deskOf = e => { const own = slug(e.agent), p = projectOf(e.project); return e.main && p.session === own ? p.main : own; };
const sessions = () => { try { return atWork(inCommand => (inCommand ? COMMAND : STALE)).filter(e => projectOf(e.project)); } catch { return []; } }; // never a reason not to open
function arrive() {
  for (const e of sessions()) {
    if (e.status === 'done' || (e.run ? runs.get(deskOf(e))?.has(e.run) : !['idle', 'done'].includes(agents.get(deskOf(e))?.status || 'idle'))) continue; // finished, or known already
    event(e); found.set(keyOf(e), e);
  }
}
function follow() {
  if (!found.size) return;
  const now = new Map(sessions().map(e => [keyOf(e), e]));
  for (const [key, old] of found) {
    const e = now.get(key);
    if (!e || e.status === 'done') { event(e || { ...old, status: 'idle', task: '', tool: '' }); found.delete(key); } // gone without finishing: a break, not a finished job
    else if (e.status !== old.status || e.task !== old.task) { event(e); found.set(key, e); }
    else { const a = agents.get(deskOf(e)); if (a) a.updated = Date.now(); } // still busy with the same thing
  }
}

/** An agent went silent for too long: close its jobs, counting only the time up to its last news. */
function end(a) { runs.delete(a.id); forget(a.id); for (const [key, j] of jobs) if (j.id === a.id) { j.on = false; track(key, a.id, 'idle', j.last); } }
process.on('exit', save);
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(0));

// Agent files are the source of truth, so files added by hand or by git show up too.
// Two projects with an agent of the same name share one desk.
function scan() {
  const seen = new Set();
  for (const { dir, name } of PROJECTS) {
    let list = [];
    try { list = fs.readdirSync(dir).filter(f => f.endsWith('.md')); } catch {}
    for (const f of list) {
      const full = path.join(dir, f), old = files.get(full);
      let text; try { text = fs.readFileSync(full, 'utf8'); } catch { continue; }
      seen.add(full);
      if (old?.text === text) continue;
      const a = parse(text, f.slice(0, -3));
      files.set(full, { text, id: a && a.id, project: name });
      if (old?.id && old.id !== a?.id) gone(old.id);
      if (a) put(a.id, { name: a.name, role: a.role, tools: a.tools, instructions: a.instructions, hired: true, projects: homes(a.id) });
    }
  }
  for (const [f, v] of files) if (!seen.has(f)) { files.delete(f); if (v.id) gone(v.id); }
}
const homes = id => [...new Set([...files.values()].filter(v => v.id === id).map(v => v.project))];
function gone(id) { if (homes(id).length) put(id, { projects: homes(id) }); else drop(id); }

// Every project has a desk for its main agent, even before Claude Code has said anything.
// A second session at the same time gets a desk of its own.
if (process.argv.length > 2) for (const p of PROJECTS) {
  p.main = 'main-' + slug(p.name);
  put(p.main, { name: `Claude: ${p.name}`, role: `Main agent for ${p.name}. No news from Claude Code since the office opened. Send it a message and it gets to work.`, main: true });
}
const plain = s => String(s || '').replace(/\\/g, '/').replace(/^\/([a-z])\//i, '$1:/').replace(/\/+$/, '').toLowerCase();
function projectOf(folder) {
  const f = plain(folder); if (!f) return null;
  return PROJECTS.find(p => p.main && (f === plain(p.root) || f.startsWith(plain(p.root) + '/'))) || PROJECTS.find(p => p.main && f.split('/').pop() === p.name.toLowerCase()) || null;
}
function deskFor(e) { // which desk does this session sit at?
  const own = slug(e.agent), p = projectOf(e.project);
  if (p && !p.seen) { p.seen = true; put(p.main, { role: `Main agent for ${p.name}` }); }
  if (!p || !e.main || agents.has(own)) return own;
  const quiet = ['idle', 'done'].includes(agents.get(p.main).status);
  if (p.session === own || !p.session || quiet) { p.session = e.status === 'gone' ? null : own; return p.main; }
  if (e.status !== 'gone') { let n = 2; while ([...agents.values()].some(a => a.name === `Claude: ${p.name} ${n}`)) n++; e.name = `Claude: ${p.name} ${n}`; }
  return own;
}

// "The last step ended" can arrive just after "I am done". Without this, a finished agent would look busy again.
const ended = new Set();
function late(e, id) {
  const key = String(e.run || (e.main && e.agent) || ''); if (!key) return false;
  if (e.after) return ended.has(key) && Boolean(agents.get(id));
  if (e.status === 'done' || e.status === 'gone') { ended.add(key); if (ended.size > 500) ended.delete(ended.values().next().value); } else ended.delete(key);
  return false;
}

function event(e, at = Date.now()) {
  if (!e || typeof e !== 'object' || !cut(e.agent, 80)) throw [400, 'Send at least {"agent": "name", "status": "working"}'];
  const id = deskFor(e), known = agents.get(id);
  if (late(e, id)) return known;
  const key = e.run ? `r:${e.run}` : e.main ? `s:${slug(e.agent)}` : `a:${id}`;
  if (e.status === 'gone') { track(key, id, 'gone', at); forget(id); if (known?.hired || known?.main) put(id, { status: 'idle', task: '', tool: '', runs: 0 }); else drop(id); runs.delete(id); return { ok: true }; }
  if (e.status !== undefined && !STATUSES.includes(e.status)) throw [400, `status must be one of: ${STATUSES.join(', ')}, gone`];
  let status = e.status || known?.status || 'working';
  const set = runs.get(id) || new Set();
  if (e.run) {
    if (status === 'done' || status === 'idle') { set.delete(String(e.run)); if (set.size) status = known.status; } else set.add(String(e.run));
  } else if (status === 'idle' || status === 'done') set.clear();
  runs.set(id, set);
  leaving.delete(id);
  const waits = !e.run && (status === 'idle' || status === 'done') ? awaits(id) : []; // its helpers are still busy
  if (waits.length) status = 'holding';
  const a = put(id, {
    name: known?.main || (known && e.main) ? undefined : cut(e.name, 60) || (known ? undefined : cut(e.agent, 60) === id ? title(id) : cut(e.agent, 60)),
    role: known?.hired || known?.main ? undefined : cut(e.role, 200), status, runs: set.size,
    task: waits.length ? holding(waits) : cut(e.task, 200) ?? (status === 'idle' ? '' : undefined), tool: cut(e.tool, 60) ?? '',
  });
  // the main agent hands work to a helper, and gets it back when the helper's last copy is done
  const boss = e.run && bossOf(e), kind = e.begin ? 'give' : e.run && e.status === 'done' && !set.size ? 'return' : null;
  if (boss && boss !== id) { if (set.has(String(e.run))) helpers.set(String(e.run), { boss, id }); else helpers.delete(String(e.run)); settle(boss); }
  if (e.status) track(key, id, e.status, at);
  if (boss && kind && boss !== id) send({ type: 'visit', from: boss, to: id, kind });
  if (e.moment && ['tests', 'build'].includes(e.moment.kind)) send({ type: 'moment', id, kind: e.moment.kind, ok: e.moment.ok === true }), log(at, { t: 'check', id, name: a.name, kind: e.moment.kind, ok: e.moment.ok === true, at });
  return a;
}
function bossOf(e) { const own = slug(e.session || 'none'), p = projectOf(e.project); return agents.has(own) ? own : p ? p.main : null; }

function hire(b) {
  const name = cut(b?.name, 60), role = cut(b?.role, 400);
  if (!name || !role) throw [400, 'An agent needs a name and a job'];
  const home = b.project ? PROJECTS.find(p => p.name === b.project) : PROJECTS[0];
  if (!home) throw [400, 'The office does not know that project'];
  const id = slug(name), full = path.join(home.dir, `${id}.md`);
  scan();
  if (fs.existsSync(full) || homes(id).includes(home.name)) throw [409, `${home.name} already has an agent called ${name}`];
  fs.mkdirSync(home.dir, { recursive: true });
  fs.writeFileSync(full, toMarkdown({ name, role, instructions: String(b.instructions || '').slice(0, 20000), can: Array.isArray(b.can) ? b.can : [] }), { flag: 'wx' });
  scan();
  return agents.get(id);
}

function letGo(id) {
  for (const [f, v] of files) if (v.id === id) { // keep the file, under a name nothing loads
    let to = `${f}.removed`; for (let i = 2; fs.existsSync(to); i++) to = `${f}.removed${i}`;
    fs.renameSync(f, to); files.delete(f);
  }
  drop(id);
  return { ok: true };
}

const body = req => new Promise((ok, no) => {
  if (!/^application\/json/.test(req.headers['content-type'] || '')) return no([415, 'Send JSON with Content-Type: application/json']);
  let s = ''; req.setEncoding('utf8');
  req.on('data', d => { s += d; if (s.length > 100e3) { no([413, 'Too large']); req.destroy(); } });
  req.on('end', () => { try { ok(JSON.parse(s)); } catch { no([400, 'That is not valid JSON']); } });
});

// Only pages on this computer (or listed in ORIGINS) may talk to the office, so a
// random website open in your browser cannot create agent files.
function guard(req, res) {
  const host = (req.headers.host || '').replace(/:\d+$/, '');
  if (LOCAL.test(HOST) && !LOCAL.test(host)) return false;
  const o = req.headers.origin;
  if (!o) return true;
  let name = '', full = ''; try { const u = new URL(o); name = u.hostname; full = u.host; } catch {}
  if (!(LOCAL.test(name) || full === req.headers.host || ORIGINS.includes(o))) return false;
  res.setHeader('Access-Control-Allow-Origin', o); res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Headers', 'content-type'); res.setHeader('Access-Control-Allow-Methods', 'GET,POST,DELETE');
  return true;
}

const server = http.createServer(async (req, res) => {
  const json = (code, v) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(v)); };
  try {
    const url = new URL(req.url, 'http://x').pathname, at = `${req.method} ${url}`;
    if (!guard(req, res)) return json(403, { error: 'This origin is not allowed. See ORIGINS in the README.' });
    if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
    if (req.method === 'GET' && FILES[url]) { res.writeHead(200, { 'Content-Type': FILES[url][1] + (/^text/.test(FILES[url][1]) ? '; charset=utf-8' : ''), 'Cache-Control': 'no-cache' }); return res.end(typeof FILES[url][0] === 'function' ? FILES[url][0]() : fs.readFileSync(path.join(__dirname, 'public', FILES[url][0]))); }
    if (at === 'GET /api/agents') return json(200, [...agents.values()]);
    if (at === 'GET /api/projects') return json(200, PROJECTS.map(p => p.name));
    if (at === 'GET /api/days') return json(200, [...new Set([...days(), dayOf(Date.now())])].sort());
    const day = /^\/api\/days\/(\d{4}-\d{2}-\d{2})$/.exec(url);
    if (day && req.method === 'GET') return json(200, summary(day[1]));
    if (at === 'GET /api/stream') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
      res.write(`data: ${JSON.stringify({ type: 'snapshot', agents: [...agents.values()], day: countToday(), progress: progress && shown() })}\n\n`);
      watchers.add(res); req.on('close', () => watchers.delete(res)); return;
    }
    if (at === 'POST /api/events') { const e = await body(req), a = event(e); found.delete(keyOf(e)); return json(200, a); }
    if (at === 'GET /api/progress') return json(200, shown());
    if (at === 'POST /api/progress') return json(200, wear(await body(req)));
    if (at === 'POST /api/agents') return json(201, hire(await body(req)));
    const one = /^\/api\/agents\/([a-z0-9-]+)$/.exec(url);
    if (one && req.method === 'DELETE') return agents.has(one[1]) ? json(200, letGo(one[1])) : json(404, { error: 'No such agent' });
    json(404, { error: 'Not found' });
  } catch (e) { if (Array.isArray(e)) json(e[0], { error: e[1] }); else { console.error(e); json(500, { error: 'Something went wrong in the office server' }); } }
});

scan();
server.once('listening', recall); // only the office that got the port may read the notes
setInterval(() => {
  scan(); countToday(); follow();
  for (const [boss, t] of leaving) if (Date.now() > t) { leaving.delete(boss); if (agents.get(boss)?.status === 'holding' && !awaits(boss).length) put(boss, { status: 'idle', task: '' }); }
  for (const w of watchers) w.write(': hi\n\n');
  for (const a of agents.values()) {
    const quiet = Date.now() - a.updated;
    if (!a.hired && !a.main && a.status === 'idle' && quiet > 4 * STALE) drop(a.id); // a terminal that was closed without saying goodbye
    else if (a.status === 'done' && quiet > 5000) put(a.id, { status: 'idle', task: '' });
    else if (a.status !== 'idle' && quiet > patience(a)) { end(a); put(a.id, { status: 'idle', task: '', runs: 0 }); }
  }
}, 2000).unref();
server.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is busy. Try: PORT=4200 node server.js` : e.message); process.exit(1); });
// Started by Agent office.exe: close when that app closes, even if it crashes.
if (process.env.AGENT_OFFICE_LAUNCHER) { try { process.stdin.on('error', () => {}).on('close', () => process.exit(0)).resume(); } catch {} }
server.listen(PORT, HOST, () => console.log(`Agent office is open: http://localhost:${PORT}\nAgent files:\n${PROJECTS.map(p => `  ${p.name}: ${p.dir}`).join('\n')}`));
