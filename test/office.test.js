'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
require('../public/factory.js');
const F = globalThis.AgentFactory, { translate } = require('../hooks/claude-code.js'), { apply, EVENTS } = require('../install.js');
process.env.AGENT_OFFICE_MEMORY = fs.mkdtempSync(path.join(os.tmpdir(), 'memory-'));
process.env.CLAUDE_CONFIG_DIR = path.join(process.env.AGENT_OFFICE_MEMORY, 'no-claude'); // the tests must not see your own sessions
process.on('exit', () => fs.rmSync(process.env.AGENT_OFFICE_MEMORY, { recursive: true, force: true }));
const root = path.join(__dirname, '..'), PORT = 4391, url = `http://127.0.0.1:${PORT}`;

test('agent files survive a round trip', () => {
  const a = F.parse(F.toMarkdown({ name: 'C# reviewer', role: 'Finds: "bugs" & more', instructions: 'Line one\nLine two', can: ['read'] }));
  assert.deepEqual([a.id, a.name, a.role, a.instructions, a.tools], ['c-reviewer', 'C# reviewer', 'Finds: "bugs" & more', 'Line one\nLine two', ['Read', 'Grep', 'Glob']]);
  assert.match(F.slug('ผู้ช่วย'), /^agent-[a-z0-9]+$/);
  assert.equal(F.parse('---\nname: x-y\ndescription: >\n  two\n  lines\n---\nHi').role, 'two lines');
});

test('installer keeps existing settings, is repeatable and can be undone', () => {
  const mine = { permissions: { allow: ['Bash(ls)'] }, hooks: { Stop: [{ hooks: [{ type: 'command', command: 'beep' }] }] } };
  const once = apply(mine), twice = apply(once);
  assert.deepEqual(once, twice); assert.equal(once.hooks.Stop.length, 2); assert.equal(Object.keys(once.hooks).length, EVENTS.length);
  assert.deepEqual(apply(twice, true), mine);
});

test('hook events become office events', () => {
  const env = { CLAUDE_PROJECT_DIR: 'D:\\Games\\SpaceGame' }, t = h => translate({ session_id: 'abcdefgh-1', ...h }, env);
  assert.equal(t({ hook_event_name: 'UserPromptSubmit' }).name, 'Claude: SpaceGame');
  assert.equal(t({ hook_event_name: 'PreToolUse', tool_name: 'Edit', tool_input: { file_path: 'D:\\Games\\SpaceGame\\Assets\\Player.cs' } }).task, 'Editing Player.cs');
  assert.equal(t({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'Unity.exe -batchmode -runTests' } }).task, 'Running Unity tests');
  const p = t({ hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_input: { command: 'rm x', description: 'Delete x' }, agent_id: 'r1', agent_type: 'c-reviewer' });
  assert.deepEqual([p.agent, p.run, p.status, p.task], ['c-reviewer', 'r1', 'waiting', 'May I? Delete x']);
});

test('test and build results: clear ones only', () => {
  const { outcome } = require('../hooks/claude-code.js');
  const o = (command, tool_response, failed = false, more = {}) => { const r = outcome({ tool_name: 'Bash', tool_input: { command }, tool_response, ...more }, failed); return r ? `${r.kind} ${r.ok}` : 'quiet'; };
  assert.equal(o('dotnet test', { stdout: 'Passed!  - Failed:     0, Passed:    12' }), 'tests true');
  assert.equal(o('dotnet test | tail -5', { stdout: 'Failed!  - Failed:     2, Passed:    10' }), 'tests false');
  assert.equal(o('Unity.exe -batchmode -runTests -testResults r.xml', { stdout: '' }), 'tests true');
  assert.equal(o('Unity.exe -runTests; cat r.xml', { stdout: '<test-run total="9" passed="8" failed="1">' }), 'tests false');
  assert.equal(o('Unity.exe -runTests; cat r.xml', { stdout: '<test-run total="9" passed="9" failed="0">' }), 'tests true');
  assert.equal(o('dotnet build', { stdout: 'Player.cs(4,2): error CS1002: ; expected\n    1 Error(s)' }, true), 'build false');
  assert.equal(o('dotnet build', { stdout: 'Build succeeded.\n    0 Warning(s)\n    0 Error(s)' }), 'build true');
  assert.equal(o('npm test | tail', { stdout: 'ok' }), 'quiet'); assert.equal(o('npm test', { backgroundTaskId: 'x' }), 'quiet');
  assert.equal(o('ls', { stdout: '3 failed' }), 'quiet'); assert.equal(o('git status', {}, true), 'quiet'); assert.equal(o('dotnet test', undefined, true, { is_interrupt: true }), 'quiet');
  assert.equal(o('dotnet test', undefined, true, { error: 'dotnet: command not found' }), 'quiet');
  assert.equal(o('', [{ type: 'text', text: '{"summary":{"passed":5,"failed":0}}' }], false, { tool_name: 'mcp__unity-mcp__run_tests' }), 'tests true');
  assert.equal(o('', { text: 'started' }, false, { tool_name: 'mcp__unity-mcp__run_tests' }), 'quiet');
});

test('the server, end to end with two projects', async t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'office-')), A = path.join(tmp, 'SpaceGame'), B = path.join(tmp, 'FarmGame'); fs.mkdirSync(A); fs.mkdirSync(B);
  const srv = spawn(process.execPath, [path.join(root, 'server.js'), A, B], { env: { ...process.env, PORT } });
  t.after(() => { srv.kill(); fs.rmSync(tmp, { recursive: true, force: true }); });
  await new Promise(r => srv.stdout.once('data', r));
  const post = (p, b, h = {}) => fetch(url + p, { method: 'POST', headers: { 'Content-Type': 'application/json', ...h }, body: JSON.stringify(b) });
  const get = async id => (await (await fetch(url + '/api/agents')).json()).find(a => a.id === id);
  const job = { name: 'C# reviewer', role: 'Reviews', instructions: 'Look', can: ['read'] };

  assert.equal((await post('/api/agents', { ...job, project: 'FarmGame' })).status, 201);
  assert.ok(fs.existsSync(path.join(B, '.claude/agents/c-reviewer.md')));
  assert.equal((await post('/api/agents', { ...job, project: 'FarmGame' })).status, 409);
  assert.equal((await post('/api/agents', { ...job, project: 'SpaceGame' })).status, 201);
  assert.deepEqual((await get('c-reviewer')).projects.sort(), ['FarmGame', 'SpaceGame']);
  assert.equal((await post('/api/agents', { ...job, name: '../../evil', project: 'SpaceGame' })).status, 201);
  assert.ok(fs.existsSync(path.join(A, '.claude/agents/evil.md')));

  const first = await (await fetch(url + '/api/agents')).json(); assert.deepEqual(first.slice(0, 2).map(a => [a.name, a.status]), [['Claude: SpaceGame', 'idle'], ['Claude: FarmGame', 'idle']]);

  // two copies of one subagent: busy until both finish
  await post('/api/events', { agent: 'c-reviewer', run: 'a', status: 'working', task: 'One' }); await post('/api/events', { agent: 'c-reviewer', run: 'b', status: 'working', task: 'Two' });
  assert.equal((await get('c-reviewer')).runs, 2);
  await post('/api/events', { agent: 'c-reviewer', run: 'a', status: 'done' }); assert.equal((await get('c-reviewer')).status, 'working');
  await post('/api/events', { agent: 'c-reviewer', run: 'b', status: 'done' }); assert.equal((await get('c-reviewer')).status, 'done');

  // the real hook script, fed the way Claude Code feeds it
  const hook = h => { const r = spawnSync(process.execPath, [path.join(root, 'hooks/claude-code.js')], { input: JSON.stringify({ session_id: 's1234567', cwd: A, ...h }), env: { ...process.env, AGENT_OFFICE_URL: url, CLAUDE_PROJECT_DIR: A }, encoding: 'utf8' }); assert.equal(r.status, 0); assert.equal(r.stdout + r.stderr, ''); };
  hook({ hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: A + '/Assets/Enemy.cs' } });
  const main = async () => { const s = await get('main-spacegame'); return [s.name, s.status, s.task]; };
  assert.deepEqual(await main(), ['Claude: SpaceGame', 'working', 'Writing Enemy.cs']); assert.equal(await get('session-s1234567'), undefined);
  assert.equal((await get('main-spacegame')).role, 'Main agent for SpaceGame'); assert.match((await get('main-farmgame')).role, /No news/);
  // a second session while the first is busy gets its own desk, and leaves it when it ends
  hook({ session_id: 'other999', hook_event_name: 'UserPromptSubmit' });
  assert.deepEqual([(await get('session-other999')).name, (await main())[1]], ['Claude: SpaceGame 2', 'working']);
  hook({ session_id: 'other999', hook_event_name: 'SessionEnd' }); assert.equal(await get('session-other999'), undefined);
  // the main agent stays when its session ends, and the next session takes the same desk
  hook({ hook_event_name: 'SessionEnd' }); assert.deepEqual(await main(), ['Claude: SpaceGame', 'idle', '']);
  hook({ session_id: 'next5555', hook_event_name: 'UserPromptSubmit' }); assert.equal((await main())[1], 'thinking'); assert.equal(await get('session-next5555'), undefined);
  // Windows and Git Bash spellings of one folder are the same project
  await post('/api/events', { agent: 'session-next5555', main: true, project: A.toUpperCase().replace(/\//g, '\\') + '\\', status: 'waiting', task: 'Hm?' }); assert.equal((await main())[1], 'waiting');

  // visits and big moments reach the page, in order, without any command output
  const news = [], stop = new AbortController(), live = await fetch(url + '/api/stream', { signal: stop.signal });
  (async () => { let s = ''; for await (const c of live.body) { s += Buffer.from(c); let i; while ((i = s.indexOf('\n\n')) >= 0) { if (s.startsWith('data: ')) { const m = JSON.parse(s.slice(6, i)); if (m.type === 'visit' || m.type === 'moment') news.push(Object.values(m).join(' ')); } s = s.slice(i + 2); } } })().catch(() => {});
  const sub = { session_id: 'next5555', agent_id: 'r9', agent_type: 'c-reviewer' };
  hook({ ...sub, hook_event_name: 'SubagentStart' });
  hook({ ...sub, hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_input: { command: 'dotnet test' }, tool_response: { stdout: 'SECRET Failed: 0, Passed: 3' } });
  hook({ ...sub, hook_event_name: 'SubagentStop' });
  await new Promise(r => setTimeout(r, 200)); stop.abort();
  assert.deepEqual(news, ['visit main-spacegame c-reviewer give', 'moment c-reviewer tests true', 'visit main-spacegame c-reviewer return']);

  // other websites may not touch it
  assert.equal((await post('/api/agents', job, { Origin: 'https://evil.example' })).status, 403);
  assert.equal((await fetch(url + '/api/agents', { method: 'POST', body: JSON.stringify(job) })).status, 415);
  assert.equal((await post('/api/events', { agent: 'x', status: 'dancing' })).status, 400);

  assert.equal((await fetch(url + '/api/agents/evil', { method: 'DELETE' })).status, 200);
  assert.ok(fs.existsSync(path.join(A, '.claude/agents/evil.md.removed')));
});

test('the hook stays silent when the office is closed', () => {
  const r = spawnSync(process.execPath, [path.join(root, 'hooks/claude-code.js')], { input: '{"hook_event_name":"Stop"}', env: { ...process.env, AGENT_OFFICE_URL: 'http://127.0.0.1:9' }, encoding: 'utf8' });
  assert.deepEqual([r.status, r.stdout, r.stderr], [0, '', '']);
});

test('the launcher asks once, remembers, connects and starts', async t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'launch-')), app = path.join(tmp, 'My office (1)'), A = path.join(tmp, 'Space Game'), B = path.join(tmp, 'เกมฟาร์ม'), port = '4392';
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  fs.cpSync(root, app, { recursive: true, filter: f => !f.endsWith('projects.txt') && !/[\\/]memory$/.test(f) }); fs.mkdirSync(A); fs.mkdirSync(B);
  const run = (input, args = []) => new Promise(done => {
    const c = spawn(process.execPath, ['start.js', ...args], { cwd: app, env: { ...process.env, PORT: port, NO_BROWSER: '1' } }); let out = '';
    c.stdout.on('data', d => { out += d; if (/office is open: http/.test(out)) done({ out, c }); }); c.stderr.on('data', d => { out += d; }); c.on('exit', code => done({ out, code }));
    if (input) c.stdin.write(input);
  });
  const stop = c => new Promise(r => { c.once('exit', r); c.kill(); });
  const names = async () => (await fetch(`http://127.0.0.1:${port}/api/projects`)).json();

  const one = await run(`\n"${A}"\n${tmp}/nowhere\n"${A}"\n\n`);
  assert.ok(one.c, one.out); assert.match(one.out, /at least one folder/); assert.match(one.out, /no folder at/); assert.match(one.out, /already on the list/);
  assert.deepEqual(await names(), ['Space Game']);
  assert.ok(JSON.parse(fs.readFileSync(path.join(A, '.claude/settings.local.json'))).hooks.Stop);
  const again = await run('', [B]); // a second window, adding a project while the first is open
  assert.equal(again.code, 0); assert.match(again.out, /not watching เกมฟาร์ม yet/);
  await stop(one.c);

  const before = fs.statSync(path.join(A, '.claude/settings.local.json')).mtimeMs, two = await run('');
  assert.deepEqual(await names(), ['Space Game', 'เกมฟาร์ม']); assert.doesNotMatch(two.out, /Which projects/);
  assert.equal(fs.statSync(path.join(A, '.claude/settings.local.json')).mtimeMs, before);
  await stop(two.c);
});

test('the office remembers who was busy, and catches up on what it missed', async t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'recall-')), A = path.join(tmp, 'SpaceGame'), memory = path.join(tmp, 'memory'), port = 4393;
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  fs.mkdirSync(path.join(A, '.claude/agents'), { recursive: true }); for (const n of ['qa', 'audio', 'writer']) fs.writeFileSync(path.join(A, `.claude/agents/${n}.md`), `---\nname: ${n}\ndescription: x\n---\nHi`);
  const env = { ...process.env, PORT: port, AGENT_OFFICE_MEMORY: memory, AGENT_OFFICE_URL: `http://127.0.0.1:${port}`, CLAUDE_PROJECT_DIR: A };
  const open = async () => { const c = spawn(process.execPath, [path.join(root, 'server.js'), A], { env }); await new Promise(r => c.stdout.once('data', r)); return c; };
  const close = c => new Promise(r => { c.once('exit', r); c.kill(); });
  const who = async () => Object.fromEntries((await (await fetch(`http://127.0.0.1:${port}/api/agents`)).json()).map(a => [a.id, [a.status, a.task, a.runs || 0].join('|')]));
  const hook = h => spawnSync(process.execPath, [path.join(root, 'hooks/claude-code.js')], { input: JSON.stringify({ session_id: 's1', ...h }), env });
  const sub = (id, type, name, more) => hook({ agent_id: id, agent_type: type, hook_event_name: name, ...more });

  let c = await open();
  hook({ hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_input: { description: 'test it' } });
  sub('q1', 'qa', 'PreToolUse', { tool_name: 'Bash', tool_input: { description: 'Long batch' } }); sub('a1', 'audio', 'SubagentStart');
  await close(c); c = await open(); // a plain restart
  let w = await who(); assert.equal(w.qa, 'working|Long batch|1'); assert.equal(w['main-spacegame'], 'working|Asking for help: test it|0'); assert.equal(w.audio, 'thinking|Getting started|1');
  await close(c);
  sub('a1', 'audio', 'SubagentStop'); sub('w1', 'writer', 'SubagentStart'); // while it is closed
  assert.equal(fs.readFileSync(path.join(memory, 'missed.jsonl'), 'utf8').trim().split('\n').length, 2);
  c = await open(); w = await who();
  assert.equal(w.audio, 'idle||0'); assert.equal(w.writer, 'thinking|Getting started|1'); assert.equal(w.qa, 'working|Long batch|1'); assert.ok(!fs.existsSync(path.join(memory, 'missed.jsonl')));
  sub('q1', 'qa', 'SubagentStop'); assert.match((await who()).qa, /^done/);
  fs.writeFileSync(path.join(memory, 'missed.jsonl'), JSON.stringify({ at: Date.now() - 1000, agent: 'qa', run: 'q1', status: 'working', task: 'Old', project: A }) + '\n');
  await close(c); c = await open(); assert.match((await who()).qa, /^idle/); await close(c);
  // a real order of events: the handback step ends after the agent is already done
  c = await open();
  sub('w1', 'writer', 'PreToolUse', { tool_name: 'SubagentHandback' }); assert.equal((await who()).writer, 'working|Handing back the result|1');
  sub('w1', 'writer', 'SubagentStop'); sub('w1', 'writer', 'PostToolUse', { tool_name: 'SubagentHandback' }); assert.match((await who()).writer, /^done.*\|0$/);
  sub('w1', 'writer', 'SubagentStart'); sub('w1', 'writer', 'PostToolUse', { tool_name: 'Read' }); assert.match((await who()).writer, /^thinking.*\|1$/); // the same helper, called again
  hook({ hook_event_name: 'Stop' }); hook({ hook_event_name: 'PostToolUse', tool_name: 'Read' }); assert.equal((await who())['main-spacegame'], 'holding|Waiting for Writer|0');
  hook({ hook_event_name: 'PreToolUse', tool_name: 'Edit', tool_input: { file_path: 'a.cs' } }); await close(c);
  // old news is not news: 20 silent minutes end a thought, but not a long command
  const f = path.join(memory, 'state.json'), s = JSON.parse(fs.readFileSync(f)); for (const b of s.busy) b.updated -= 20 * 60e3; fs.writeFileSync(f, JSON.stringify(s));
  c = await open(); w = await who(); assert.match(w.writer, /^idle/); assert.match(w['main-spacegame'], /^working/); await close(c);
  fs.writeFileSync(f, '{broken'); fs.writeFileSync(path.join(memory, 'missed.jsonl'), 'junk\n{}\n'); c = await open(); assert.match((await who()).qa, /^idle/); await close(c);
});

test('the main agent waits for its helpers, and the day log adds up', { timeout: 60000 }, async t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'day-')), A = path.join(tmp, 'SpaceGame'), memory = path.join(tmp, 'memory'), port = 4394, base = `http://127.0.0.1:${port}`;
  fs.mkdirSync(path.join(A, '.claude/agents'), { recursive: true }); for (const n of ['qa', 'audio']) fs.writeFileSync(path.join(A, `.claude/agents/${n}.md`), `---\nname: ${n}\ndescription: x\n---\nHi`);
  const env = { ...process.env, PORT: port, AGENT_OFFICE_MEMORY: memory }; let c;
  t.after(() => { c?.kill(); fs.rmSync(tmp, { recursive: true, force: true }); });
  const open = async () => { c = spawn(process.execPath, [path.join(root, 'server.js'), A], { env }); await new Promise(r => c.stdout.once('data', r)); };
  const close = () => new Promise(r => { c.once('exit', r); c.kill(); });
  const json = async p => (await fetch(base + p)).json(), main = async () => { const a = (await json('/api/agents')).find(x => x.id === 'main-spacegame'); return `${a.status}|${a.task}`; };
  const post = e => fetch(base + '/api/events', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ project: A, ...e }) });
  const boss = (status, more) => post({ agent: 'session-1', main: true, status, ...more }), sub = (agent, run, status, more) => post({ agent, run, session: 'session-1', status, ...more });
  const D = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, day = D(new Date());

  await open(); await boss('thinking'); await sub('qa', 'q', 'thinking', { begin: true }); await sub('audio', 'a', 'thinking', { begin: true });
  assert.match(await main(), /^thinking/);
  await boss('done'); assert.equal(await main(), 'holding|Waiting for Qa and Audio');
  await sub('audio', 'a', 'done'); assert.equal(await main(), 'holding|Waiting for Qa');
  await close(); await open(); assert.equal(await main(), 'holding|Waiting for Qa'); // also after a restart
  await boss('thinking', { task: 'New question' }); assert.equal(await main(), 'thinking|New question'); await boss('done'); assert.equal(await main(), 'holding|Waiting for Qa');
  await sub('qa', 'q', 'thinking', { moment: { kind: 'tests', ok: true } }); await sub('qa', 'q', 'thinking', { moment: { kind: 'build', ok: false } });
  await sub('qa', 'q', 'done'); assert.equal(await main(), 'holding|Getting the result');
  let s = await json('/api/days/' + day); assert.equal(s.jobs, 4); assert.deepEqual(s.checks, { tests: { pass: 1, fail: 0 }, build: { pass: 0, fail: 1 } }); assert.deepEqual(s.agents.map(a => [a.id, a.jobs]).sort(), [['audio', 1], ['main-spacegame', 2], ['qa', 1]]);
  await close();

  // times: work that happened while the office was closed. 10 minutes of work and 5 of waiting for you, across an hour change.
  const y = new Date(); y.setDate(y.getDate() - 1); const at = (h, m) => new Date(y.getFullYear(), y.getMonth(), y.getDate(), h, m).getTime(), f = path.join(memory, 'state.json');
  const st = JSON.parse(fs.readFileSync(f)); st.at = 0; fs.writeFileSync(f, JSON.stringify(st));
  fs.writeFileSync(path.join(memory, 'missed.jsonl'), [[9, 50, 'thinking'], [9, 55, 'waiting'], [10, 0, 'working'], [10, 5, 'done']].map(([h, m, status]) => JSON.stringify({ at: at(h, m), agent: 'qa', run: 'z', session: 'session-1', project: A, status })).join('\n') + '\n');
  const old = D(new Date(Date.now() - 31 * 864e5)); fs.writeFileSync(path.join(memory, 'days', old + '.jsonl'), '{"t":"job"}\n'); fs.writeFileSync(path.join(memory, 'days', D(new Date(Date.now() - 29 * 864e5)) + '.jsonl'), 'junk\n');
  await open(); s = await json('/api/days/' + D(y));
  assert.equal(s.agents[0].time, 10 * 60e3); assert.equal(s.jobs, 1); assert.equal(s.hours[9] + s.hours[10], 10 * 60e3); assert.ok(s.hours[9] > s.hours[10]);
  const list = await json('/api/days'); assert.ok(!list.includes(old)); assert.equal(list.length, 3); assert.equal(list[2], day);
  assert.equal((await fetch(base + '/api/days/..%2f..%2fstate')).status, 404);
  assert.equal(await main(), 'holding|Getting the result'); await new Promise(r => setTimeout(r, 11500)); assert.equal(await main(), 'idle|'); // then it takes a break
});

test('agents that were at work before the office opened show up, and leave when they finish', { timeout: 60000 }, async t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'before-')), A = path.join(tmp, 'SpaceGame'), claude = path.join(tmp, 'claude'), port = 4398, at = `http://127.0.0.1:${port}`;
  fs.mkdirSync(path.join(A, '.claude/agents'), { recursive: true }); fs.writeFileSync(path.join(A, '.claude/agents/qa.md'), '---\nname: qa\ndescription: x\n---\nHi');
  const write = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, v); };
  const session = (id, pid, status) => write(path.join(claude, 'sessions', `${id}.json`), JSON.stringify({ pid, sessionId: id, cwd: A, status }));
  const helper = (sid, id, type, last, meta) => { const f = path.join(claude, 'projects/some-name', sid, 'subagents', `agent-${id}`); write(f + '.jsonl', last.map(l => JSON.stringify(l)).join('\n') + '\n{"type":"api-request"}\n'); write(f + '.meta.json', JSON.stringify({ agentType: type, ...meta })); return f; };
  const ask = { type: 'user', message: { content: 'Test it' } }, bash = { type: 'assistant', message: { stop_reason: 'tool_use', content: [{ type: 'tool_use', name: 'Bash', input: { command: 'x', description: 'Long test' } }] } }, end = { type: 'assistant', message: { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Ok' }] } };
  const dead = spawnSync(process.execPath, ['-e', '']).pid;
  session('live1111-a', process.pid, 'busy'); session('dead2222-b', dead, 'busy');
  const qa = helper('live1111-a', 'q1', 'qa', [ask, bash]), writer = helper('live1111-a', 'w1', 'writer', [ask]), audio = helper('live1111-a', 'a1', 'audio', [ask, bash]);
  helper('live1111-a', 'f1', 'finished', [ask, bash], { finished: true }); helper('live1111-a', 'e1', 'ended', [ask, end]);
  helper('live1111-a', 'i1', 'stopped', [bash, { type: 'user', message: { content: [{ type: 'text', text: '[Request interrupted by user for tool use]' }] } }]);
  const old = helper('live1111-a', 'o1', 'silent', [ask]); fs.utimesSync(old + '.jsonl', new Date(), new Date(Date.now() - 20 * 60e3));
  helper('dead2222-b', 'd1', 'crashed', [ask, bash]);
  write(path.join(claude, 'sessions/junk.json'), '{broken'); write(path.join(claude, 'sessions/null.json'), 'null'); helper('live1111-a', 'j1', 'junk', [null, { type: 'user', message: null }, 5]); write(path.join(claude, 'projects/some-name/live1111-a/subagents/agent-n1.jsonl'), 'junk');
  const c = spawn(process.execPath, [path.join(root, 'server.js'), A], { env: { ...process.env, PORT: port, AGENT_OFFICE_MEMORY: path.join(tmp, 'memory'), CLAUDE_CONFIG_DIR: claude } });
  t.after(async () => { await new Promise(r => { c.once('exit', r); c.kill(); }); fs.rmSync(tmp, { recursive: true, force: true }); });
  await new Promise(r => c.stdout.once('data', r));
  const who = async () => Object.fromEntries((await (await fetch(at + '/api/agents')).json()).map(a => [a.id, `${a.status}|${a.task}`]));
  const until = async (id, re) => { let w; for (let i = 0; i < 60; i++) { w = await who(); if (re.test(w[id])) return w; await new Promise(r => setTimeout(r, 100)); } assert.match(w[id], re); };
  assert.deepEqual(await who(), { 'main-spacegame': 'thinking|Already at work', qa: 'working|Long test', writer: 'thinking|Already at work', audio: 'working|Long test', junk: 'thinking|Already at work' });
  // the hook takes over as soon as it speaks, whatever the files say
  await fetch(at + '/api/events', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ agent: 'audio', run: 'a1', project: A, session: 'session-live1111', status: 'waiting', task: 'May I?' }) });
  fs.writeFileSync(audio + '.meta.json', '{"agentType":"audio","finished":true}'); fs.writeFileSync(qa + '.meta.json', '{"agentType":"qa","finished":true}');
  let w = await until('qa', /^done/); assert.equal(w.audio, 'waiting|May I?'); assert.equal(w.writer, 'thinking|Already at work');
  session('live1111-a', dead, 'busy'); w = await until('writer', /^idle/); // Claude Code was closed: nobody finished anything
  const jobs = fs.readFileSync(path.join(tmp, 'memory/days', fs.readdirSync(path.join(tmp, 'memory/days'))[0]), 'utf8').trim().split('\n').map(l => JSON.parse(l)); assert.deepEqual(jobs.filter(j => j.ok).map(j => j.id), ['qa']);
});

test('finished work earns things, counts older work once, and remembers the hat', { timeout: 60000 }, async t => {
  const mem = fs.mkdtempSync(path.join(os.tmpdir(), 'progress-')), port = 4397, at = `http://127.0.0.1:${port}`, now = Date.now(), pad = n => String(n).padStart(2, '0'), d = new Date(now);
  fs.mkdirSync(path.join(mem, 'days'));
  const noon = new Date(now); noon.setHours(12, 0, 0, 0); const job = (ok, end = noon.getTime()) => ({ t: 'job', id: 'a', name: 'A', start: end - 1000, end, busy: 1000, ok }), check = (kind, ok) => ({ t: 'check', id: 'a', kind, ok, at: now });
  fs.writeFileSync(path.join(mem, 'days', `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.jsonl`), [...Array(9).fill(job(true)), job(false), check('build', false), check('build', true), ...Array(9).fill(check('tests', true))].map(l => JSON.stringify(l)).join('\n') + '\n');
  let c; const start = async () => { c = spawn(process.execPath, [path.join(root, 'server.js')], { env: { ...process.env, PORT: port, AGENT_OFFICE_MEMORY: mem } }); for (let i = 0; i < 80; i++) { try { return await (await fetch(at + '/api/progress')).json(); } catch { await new Promise(r => setTimeout(r, 100)); } } throw new Error('no answer'); };
  const stop = () => new Promise(r => { c.on('exit', r); c.kill(); }), post = (p, b) => fetch(at + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
  t.after(async () => { await stop(); fs.rmSync(mem, { recursive: true, force: true }); });
  let p = await start(); assert.deepEqual([p.jobs, p.streak, p.hat, Object.keys(p.trophies).sort()], [9, 9, 'party', ['fixed', 'green']]);
  await post('/api/events', { agent: 'b', status: 'working' }); await post('/api/events', { agent: 'b', status: 'done', moment: { kind: 'tests', ok: true } });
  for (const n of [1, 2, 3, 4, 5]) await post('/api/events', { agent: 'busy' + n, status: 'working' });
  assert.equal((await post('/api/progress', { hat: '<b>' })).status, 400); assert.equal((await (await post('/api/progress', { hat: 'crown' })).json()).hat, 'crown');
  await stop(); p = await start();
  assert.deepEqual([p.jobs, p.streak, p.hat], [10, 10, 'crown']); assert.ok(p.trophies.streak && p.trophies.crowd);
});

test('agents remember the day they first showed up, but passing sessions do not', { timeout: 60000 }, async t => {
  const mem = fs.mkdtempSync(path.join(os.tmpdir(), 'born-')), port = 4396, at = `http://127.0.0.1:${port}`, then = new Date('2020-01-05T10:00:00').getTime(), recent = new Date(Date.now() - 864e5), pad = n => String(n).padStart(2, '0');
  fs.mkdirSync(path.join(mem, 'days'));
  fs.writeFileSync(path.join(mem, 'days', `${recent.getFullYear()}-${pad(recent.getMonth() + 1)}-${pad(recent.getDate())}.jsonl`), JSON.stringify({ t: 'job', id: 'tester', name: 'Tester', start: then, end: then + 5, busy: 5, ok: true }) + '\n');
  const A = path.join(mem, 'Game'); fs.mkdirSync(path.join(A, '.claude/agents'), { recursive: true }); for (const n of ['tester', 'writer']) fs.writeFileSync(path.join(A, `.claude/agents/${n}.md`), `---\nname: ${n}\ndescription: x\n---\nHi`);
  fs.writeFileSync(path.join(mem, 'progress.json'), JSON.stringify({ jobs: 7, hat: 'bow', streak: 0, trophies: {} })); // from before birthdays existed
  const c = spawn(process.execPath, [path.join(root, 'server.js'), A], { env: { ...process.env, PORT: port, AGENT_OFFICE_MEMORY: mem } });
  t.after(async () => { await new Promise(r => { c.on('exit', r); c.kill(); }); fs.rmSync(mem, { recursive: true, force: true }); });
  for (let i = 0; i < 80; i++) { try { await fetch(at + '/api/progress'); break; } catch { await new Promise(r => setTimeout(r, 100)); } }
  await fetch(at + '/api/events', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ agent: 'session-1234', status: 'working' }) });
  await new Promise(r => setTimeout(r, 200));
  const p = JSON.parse(fs.readFileSync(path.join(mem, 'progress.json'), 'utf8')), all = await (await fetch(at + '/api/agents')).json(), list = Array.isArray(all) ? all : all.agents;
  assert.equal(p.jobs, 7);
  for (const a of list) assert.equal(Boolean(a.born), Boolean(a.hired || a.main), a.id);
  assert.equal(list.find(a => a.id === 'tester').born, then); assert.ok(list.find(a => a.id === 'writer').born > then); assert.equal(p.met['session-1234'], undefined);
});

test('the office parts join into one script that runs', () => {
  const { bundle, PARTS } = require('../bundle.js'), here = fs.readdirSync(path.join(root, 'public', 'office')).filter(f => f.endsWith('.js')).map(f => f.slice(0, -3));
  assert.deepEqual([...PARTS].sort(), here.sort()); // a new file must be added to the list
  const vm = require('node:vm'), made = {}, box = { document: { currentScript: null }, HTMLElement: class {}, customElements: { get: () => undefined, define: (n, c) => { made[n] = c; } } };
  vm.runInNewContext(bundle(), box);
  for (const m of ['update', 'draw', 'plan', 'lights', 'person', 'prowl', 'sweep', 'openMini']) assert.equal(typeof made['agent-office'].prototype[m], 'function', m);
  assert.equal(box.AgentOffice, made['agent-office']);
});

test('the download for friends is complete, private, and uses its own Node.js', t => {
  const { pack, FILES } = require('../pack.js'), out = fs.mkdtempSync(path.join(os.tmpdir(), 'pack-')), fake = path.join(out, 'fake.exe');
  t.after(() => fs.rmSync(out, { recursive: true, force: true }));
  for (const f of FILES) assert.ok(fs.existsSync(path.join(root, f)), f);
  for (const f of ['projects.txt', 'memory', '.git', 'agents']) assert.ok(!FILES.includes(f), f);
  fs.writeFileSync(fake, 'not a program'); assert.throws(() => pack(fake, out), /not a Windows program/);
  fs.writeFileSync(fake, 'MZ pretend');
  try { pack(fake, out); } catch (e) { if (!/zip/.test(e.message)) throw e; } // the folder is made first, and a computer may have no zip tool
  const dir = path.join(out, 'Agent office'), made = require(path.join(dir, 'install.js')).apply({}, false).hooks.Stop[0].hooks[0];
  assert.equal(made.command, path.join(dir, 'node', 'node.exe').replace(/\\/g, '/')); assert.ok(made.args[0].endsWith('hooks/claude-code.js'));
  assert.equal(require('../install.js').apply({}, false).hooks.Stop[0].hooks[0].command, 'node');
});
