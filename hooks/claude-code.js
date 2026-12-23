#!/usr/bin/env node
// Claude Code hook: shows each session and its subagents in the office.
// When the office is closed, it leaves a note in the memory folder, so the office can catch up later.
// It never prints anything and always exits 0, so it cannot block or change Claude's work.
'use strict';
const fs = require('node:fs'), path = require('node:path');
const OFFICE = (process.env.AGENT_OFFICE_URL || 'http://127.0.0.1:4141').replace(/\/$/, '');
const base = p => String(p || '').split(/[\\/]/).pop();

function describe(tool, i = {}) {
  tool = String(tool || ''); i = i || {};
  const file = base(i.file_path || i.notebook_path), cmd = String(i.command || '');
  if (/^mcp__.*unity/i.test(tool)) return `Unity Editor: ${tool.split('__').pop().replace(/[_-]+/g, ' ')}`;
  if (tool === 'Bash' || tool === 'PowerShell') {
    if (/-runTests/i.test(cmd)) return 'Running Unity tests';
    if (/-(batchmode|executeMethod)|-build\w*Player/i.test(cmd)) return 'Running Unity from the command line';
    if (/\bdotnet\s+(build|msbuild)|\bmsbuild\b/i.test(cmd)) return 'Compiling C#';
    if (/\bdotnet\s+test/i.test(cmd)) return 'Running C# tests';
    return i.description || 'Running a command';
  }
  const known = { Read: `Reading ${file}`, Edit: `Editing ${file}`, MultiEdit: `Editing ${file}`, Write: `Writing ${file}`, Grep: 'Searching the code', Glob: 'Looking for files', WebSearch: 'Searching the web', WebFetch: 'Reading a web page', Agent: `Asking for help: ${i.description || 'a subtask'}`, Task: `Asking for help: ${i.description || 'a subtask'}`, TodoWrite: 'Updating the to-do list', SendMessage: 'Talking to a teammate', SubagentHandback: 'Handing back the result', Skill: i.skill ? `Using the ${String(i.skill).split(':').pop()} skill` : 'Using a skill', ToolSearch: 'Looking for the right tool', AskUserQuestion: (i.questions && i.questions[0] && i.questions[0].question) || 'I have a question for you', ExitPlanMode: 'My plan is ready for you' };
  return known[tool] || `Using ${tool.replace(/^mcp__/, '').replace(/__/g, ': ').replace(/_/g, ' ')}`;
}

// Did a test run or a build just pass or fail? Only { kind, ok } leaves this function, never the output itself.
// When the result is not clear, it says nothing.
function outcome(h, failed) {
  const tool = String(h.tool_name || ''), cmd = String((h.tool_input && h.tool_input.command) || ''), shell = tool === 'Bash' || tool === 'PowerShell', unity = /^mcp__.*unity/i.test(tool), name = tool.split('__').pop();
  let kind = null;
  if (shell) {
    if (/-runTests\b|\bdotnet\s+test\b|\b(npm|pnpm|yarn|bun)\s+(run\s+)?test\b|\bpytest\b|\b(jest|vitest|mocha)\b|\bcargo\s+test\b|\bgo\s+test\b|\bnode\s+--test\b/i.test(cmd)) kind = 'tests';
    else if (/\bdotnet\s+(build|msbuild|publish)\b|\bmsbuild\b|-build\w*Player\b|-executeMethod\s+\S*build|\b(npm|pnpm|yarn|bun)\s+run\s+build\b|\bcargo\s+build\b/i.test(cmd)) kind = 'build';
  } else if (unity) kind = /test/i.test(name) ? 'tests' : /build|compile/i.test(name) ? 'build' : null;
  if (!kind || h.is_interrupt) return undefined;
  let text = ''; try { text = JSON.stringify(h.tool_response === undefined ? h.error || '' : h.tool_response).slice(-60000); } catch {}
  const count = re => { let n = -1; for (const m of text.matchAll(re)) n = Math.max(n, Number(m[1])); return n; };
  const bad = Math.max(count(/\bfail(?:ed|ures?)?\W{1,6}(\d+)/gi), count(/\b(\d+)\s+(?:tests?\s+)?fail(?:ed|ures?|ing)?\b/gi), kind === 'build' ? count(/\b(\d+)\s+Error\(s\)/gi) : -1);
  const good = Math.max(count(/\bpass(?:ed|es)?\W{1,6}(\d+)/gi), count(/\b(\d+)\s+(?:tests?\s+)?pass(?:ed|ing)?\b/gi));
  if (bad > 0 || /\berror CS\d{4}\b|\bBuild FAILED\b|Test Run Failed/i.test(text)) return { kind, ok: false };
  if (good > 0 || (kind === 'build' && (bad === 0 || /Build succeeded/i.test(text)))) return { kind, ok: true };
  if (failed) return shell && /timed? ?out|not found|not recognized|permission/i.test(text) ? undefined : { kind, ok: false };
  // a plain command that ended well. Pipes and background runs hide the real result, so those stay quiet.
  return shell && !/[|;&]/.test(cmd) && !/background/i.test(text) && !(h.tool_input && h.tool_input.run_in_background) ? { kind, ok: true } : undefined;
}

function translate(h, env = process.env) {
  const folder = env.CLAUDE_PROJECT_DIR || h.cwd || '', project = base(folder) || 'Claude';
  const who = h.agent_id ? { agent: h.agent_type || 'helper', run: h.agent_id, project: folder, session: `session-${String(h.session_id || 'main').slice(0, 8)}` }
    : { agent: `session-${String(h.session_id || 'main').slice(0, 8)}`, name: `Claude: ${project}`, role: `Claude Code session in ${project}`, main: true, project: folder };
  const say = (status, task, tool) => ({ ...who, status, task, tool });
  const asks = /^(AskUserQuestion|ExitPlanMode)$/.test(h.tool_name || '');
  switch (h.hook_event_name) {
    case 'SessionStart': return h.source === 'compact' ? null : say('idle');
    case 'UserPromptSubmit': return say('thinking', 'Reading your message');
    case 'PreToolUse': return say(asks ? 'waiting' : 'working', describe(h.tool_name, h.tool_input), h.tool_name);
    case 'PermissionRequest': return say('waiting', asks ? describe(h.tool_name, h.tool_input) : `May I? ${describe(h.tool_name, h.tool_input)}`);
    case 'PostToolUse': return { ...say('thinking', 'Looking at the result'), after: true, moment: outcome(h, false) };
    case 'PostToolUseFailure': return { ...say('thinking', 'That did not work, trying again'), after: true, moment: outcome(h, true) };
    case 'SubagentStart': return { ...say('thinking', 'Getting started'), begin: true };
    case 'SubagentStop': case 'Stop': return say('done', 'All done');
    case 'StopFailure': return say('error', 'Stopped by an error');
    case 'Interrupt': return say('idle');
    case 'SessionEnd': return say('gone');
    default: return null;
  }
}

// A plain request starts faster than fetch, and this runs on every tool call.
function post(url, body) {
  return new Promise(done => {
    const lib = require(url.startsWith('https:') ? 'node:https' : 'node:http');
    const req = lib.request(url, { method: 'POST', agent: false, headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } }, res => { res.resume(); res.on('end', () => done(true)); });
    req.on('error', () => done(false));
    setTimeout(() => { req.destroy(); done(false); }, 800);
    req.end(body);
  });
}

function note(event) {
  const dir = process.env.AGENT_OFFICE_MEMORY || path.join(__dirname, '..', 'memory'), file = path.join(dir, 'missed.jsonl');
  const { moment, begin, ...rest } = event; // old confetti is no fun
  fs.mkdirSync(dir, { recursive: true });
  let size = 0; try { size = fs.statSync(file).size; } catch {}
  fs[size > 2e6 ? 'writeFileSync' : 'appendFileSync'](file, JSON.stringify({ at: Date.now(), ...rest }) + '\n'); // only recent news matters
}

async function main() {
  let s = '';
  for await (const d of process.stdin) s += d;
  const event = translate(JSON.parse(s));
  if (event && !await post(OFFICE + '/api/events', JSON.stringify(event))) note(event);
}
if (require.main === module) main().catch(() => {}).finally(() => process.exit(0));
module.exports = { translate, describe, outcome };
