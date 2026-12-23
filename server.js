#!/usr/bin/env node
// Agent office server. No dependencies.
//   node server.js                              agents are kept in ./agents
//   node server.js "D:/Games/A" "D:/Games/B"    use each project's .claude/agents
'use strict';
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
require('./public/factory.js');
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
const FILES = { ...FONTS, '/': ['index.html', 'text/html'], '/office.js': ['office.js', 'text/javascript'], '/factory.js': ['factory.js', 'text/javascript'] };

const agents = new Map();  // id -> what the office shows
const runs = new Map();    // id -> Set of runs in progress, for agents working in parallel
const files = new Map();   // full path -> { text, id }
const watchers = new Set();

// How long an agent may stay silent before the office assumes it stopped. One long command
// sends nothing until it ends, and an agent that waits for you may wait all day.
const patience = a => (a.status === 'waiting' ? Math.max(STALE, 12 * 3600e3) : a.status === 'working' && a.tool ? Math.max(STALE, 3 * 3600e3) : STALE);

const send = m => { for (const w of watchers) w.write(`data: ${JSON.stringify(m)}\n\n`); };
const cut = (v, n) => (v === undefined || v === null ? undefined : String(v).replace(/\s+/g, ' ').trim().slice(0, n));

function put(id, change) {
  const a = { id, name: title(id), role: '', status: 'idle', task: '', ...agents.get(id) };
  for (const k in change) if (change[k] !== undefined) a[k] = change[k];
  a.updated = Date.now();
  agents.set(id, a);
  send({ type: 'update', agent: a });
  remember();
  return a;
}
function drop(id) { agents.delete(id); runs.delete(id); send({ type: 'remove', id }); remember(); }

// ---- memory: who was busy, so a restart does not send everyone on a break
const MEMORY = process.env.AGENT_OFFICE_MEMORY || path.join(__dirname, 'memory');
const STATE = path.join(MEMORY, 'state.json'), MISSED = path.join(MEMORY, 'missed.jsonl');
let saving = null, ready = false;
function save() {
  clearTimeout(saving); saving = null; if (!ready) return;
  const busy = [...agents.values()].filter(a => !['idle', 'done'].includes(a.status)).map(({ id, name, role, status, task, tool, updated }) => ({ id, name, role, status, task, tool, updated, runs: [...(runs.get(id) || [])] }));
  const sessions = PROJECTS.filter(p => p.main).map(p => ({ main: p.main, session: p.session || null, seen: Boolean(p.seen) }));
  try { fs.mkdirSync(MEMORY, { recursive: true }); fs.writeFileSync(STATE + '.new', JSON.stringify({ at: Date.now(), busy, sessions })); fs.renameSync(STATE + '.new', STATE); } catch {}
}
function remember() { if (ready && !saving) { saving = setTimeout(save, 400); saving.unref(); } }
function recall() {
  let old = {}; try { old = JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch {}
  for (const s of old.sessions || []) { const p = PROJECTS.find(q => q.main === s.main); if (p) { p.session = s.session; if (s.seen) { p.seen = true; put(p.main, { role: `Main agent for ${p.name}` }); } } }
  for (const b of old.busy || []) {
    if (!agents.has(b.id) && !/^session-/.test(b.id)) continue; // another project, or an agent that is gone
    runs.set(b.id, new Set(b.runs)); const known = agents.get(b.id);
    put(b.id, { ...(known ? {} : { name: b.name, role: b.role }), status: b.status, task: b.task, tool: b.tool, runs: b.runs.length }).updated = b.updated;
  }
  let text = ''; try { fs.renameSync(MISSED, MISSED + '.read'); text = fs.readFileSync(MISSED + '.read', 'utf8'); fs.unlinkSync(MISSED + '.read'); } catch {}
  for (const line of text.split('\n')) {
    let e; try { e = JSON.parse(line); } catch { continue; }
    if (!e || e.at < old.at || (e.project && !projectOf(e.project))) continue; // the office was open then, and knows better
    try { const a = event(e); if (a.id && agents.has(a.id)) agents.get(a.id).updated = Number(e.at) || Date.now(); } catch {}
  }
  for (const a of agents.values()) if (a.status === 'done' || (a.status !== 'idle' && Date.now() - a.updated > patience(a))) { runs.delete(a.id); put(a.id, { status: 'idle', task: '', tool: '', runs: 0 }); }
  ready = true; save();
}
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

function event(e) {
  if (!e || typeof e !== 'object' || !cut(e.agent, 80)) throw [400, 'Send at least {"agent": "name", "status": "working"}'];
  const id = deskFor(e), known = agents.get(id);
  if (late(e, id)) return known;
  if (e.status === 'gone') { if (known?.hired || known?.main) put(id, { status: 'idle', task: '', tool: '', runs: 0 }); else drop(id); runs.delete(id); return { ok: true }; }
  if (e.status !== undefined && !STATUSES.includes(e.status)) throw [400, `status must be one of: ${STATUSES.join(', ')}, gone`];
  let status = e.status || known?.status || 'working';
  const set = runs.get(id) || new Set();
  if (e.run) {
    if (status === 'done' || status === 'idle') { set.delete(String(e.run)); if (set.size) status = known.status; } else set.add(String(e.run));
  } else if (status === 'idle' || status === 'done') set.clear();
  runs.set(id, set);
  const a = put(id, {
    name: known?.main || (known && e.main) ? undefined : cut(e.name, 60) || (known ? undefined : cut(e.agent, 60) === id ? title(id) : cut(e.agent, 60)),
    role: known?.hired || known?.main ? undefined : cut(e.role, 200), status, runs: set.size,
    task: cut(e.task, 200) ?? (status === 'idle' ? '' : undefined), tool: cut(e.tool, 60) ?? '',
  });
  // the main agent hands work to a helper, and gets it back when the helper's last copy is done
  const boss = e.run && bossOf(e), kind = e.begin ? 'give' : e.run && e.status === 'done' && !set.size ? 'return' : null;
  if (boss && kind && boss !== id) send({ type: 'visit', from: boss, to: id, kind });
  if (e.moment && ['tests', 'build'].includes(e.moment.kind)) send({ type: 'moment', id, kind: e.moment.kind, ok: e.moment.ok === true });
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
    if (req.method === 'GET' && FILES[url]) { res.writeHead(200, { 'Content-Type': FILES[url][1] + (/^text/.test(FILES[url][1]) ? '; charset=utf-8' : ''), 'Cache-Control': 'no-cache' }); return res.end(fs.readFileSync(path.join(__dirname, 'public', FILES[url][0]))); }
    if (at === 'GET /api/agents') return json(200, [...agents.values()]);
    if (at === 'GET /api/projects') return json(200, PROJECTS.map(p => p.name));
    if (at === 'GET /api/stream') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
      res.write(`data: ${JSON.stringify({ type: 'snapshot', agents: [...agents.values()] })}\n\n`);
      watchers.add(res); req.on('close', () => watchers.delete(res)); return;
    }
    if (at === 'POST /api/events') return json(200, event(await body(req)));
    if (at === 'POST /api/agents') return json(201, hire(await body(req)));
    const one = /^\/api\/agents\/([a-z0-9-]+)$/.exec(url);
    if (one && req.method === 'DELETE') return agents.has(one[1]) ? json(200, letGo(one[1])) : json(404, { error: 'No such agent' });
    json(404, { error: 'Not found' });
  } catch (e) { if (Array.isArray(e)) json(e[0], { error: e[1] }); else { console.error(e); json(500, { error: 'Something went wrong in the office server' }); } }
});

scan();
server.once('listening', recall); // only the office that got the port may read the notes
setInterval(() => {
  scan();
  for (const w of watchers) w.write(': hi\n\n');
  for (const a of agents.values()) {
    const quiet = Date.now() - a.updated;
    if (!a.hired && !a.main && a.status === 'idle' && quiet > 4 * STALE) drop(a.id); // a terminal that was closed without saying goodbye
    else if (a.status === 'done' && quiet > 5000) put(a.id, { status: 'idle', task: '' });
    else if (a.status !== 'idle' && quiet > patience(a)) { runs.delete(a.id); put(a.id, { status: 'idle', task: '', runs: 0 }); }
  }
}, 2000).unref();
server.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is busy. Try: PORT=4200 node server.js` : e.message); process.exit(1); });
// Started by Agent office.exe: close when that app closes, even if it crashes.
if (process.env.AGENT_OFFICE_LAUNCHER) { try { process.stdin.on('error', () => {}).on('close', () => process.exit(0)).resume(); } catch {} }
server.listen(PORT, HOST, () => console.log(`Agent office is open: http://localhost:${PORT}\nAgent files:\n${PROJECTS.map(p => `  ${p.name}: ${p.dir}`).join('\n')}`));
