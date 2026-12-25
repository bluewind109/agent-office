// Finds agents that were already at work before the office opened, in Claude Code's own session files.
// It only reads. If those files are missing or look different one day, it finds nobody and the hook still works.
'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { translate } = require('./hooks/claude-code.js');
const home = () => process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
const json = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const list = d => { try { return fs.readdirSync(d); } catch { return []; } };
const alive = pid => { if (!Number.isInteger(pid) || pid <= 0) return false; try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };

/** The last message in a transcript. Those files can be huge, so it reads only the end. */
function lastMessage(file) {
  let fd; try {
    fd = fs.openSync(file, 'r');
    const { size } = fs.fstatSync(fd), n = Math.min(size, 512e3), b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, size - n);
    for (const line of b.toString('utf8').split('\n').reverse()) {
      let l; try { l = JSON.parse(line); } catch { continue; }
      if ((l?.type === 'user' || l?.type === 'assistant') && l.message) return l;
    }
  } catch {} finally { if (fd !== undefined) fs.closeSync(fd); }
  return null;
}

/** What is this helper doing? { over } when it finished, null when it was stopped or has been silent for too long. */
function doing(file, patience) {
  if (json(file.replace(/\.jsonl$/, '.meta.json'))?.finished) return { over: true };
  let quiet; try { quiet = Date.now() - fs.statSync(file).mtimeMs; } catch { return null; }
  const l = lastMessage(file), parts = [].concat(l?.message.content ?? []), text = parts.map(p => (typeof p === 'string' ? p : p?.text || '')).join(' ');
  if (l?.isApiErrorMessage || (l?.type === 'user' && text.startsWith('[Request interrupted'))) return null;
  const step = l?.type === 'assistant' ? parts.filter(p => p?.type === 'tool_use').pop() : null;
  if (l?.type === 'assistant' && !step && l.message.stop_reason && l.message.stop_reason !== 'tool_use') return { over: true };
  return quiet > patience(Boolean(step)) ? null : { step };
}

/** The helpers and main agents of every open session, as events for the office. Those that finished have the status "done".
 * patience(inCommand) says how long silence is fine. */
function atWork(patience) {
  const root = home(), found = [];
  for (const f of list(path.join(root, 'sessions')).filter(f => f.endsWith('.json'))) {
    const s = json(path.join(root, 'sessions', f));
    if (!s || typeof s.sessionId !== 'string' || !/^[\w-]+$/.test(s.sessionId) || !s.cwd || !alive(s.pid)) continue;
    const say = (h, { step, over }) => { const { after, begin, moment, ...e } = translate({ session_id: s.sessionId, ...h, ...(step ? { hook_event_name: 'PreToolUse', tool_name: step.name, tool_input: step.input } : { hook_event_name: 'PostToolUse' }) }, { CLAUDE_PROJECT_DIR: s.cwd }); return over ? { ...e, status: 'done', task: 'All done' } : step ? e : { ...e, task: 'Already at work' }; };
    if (s.status) found.push(say({}, { over: s.status !== 'busy' }));
    for (const p of list(path.join(root, 'projects'))) {
      const dir = path.join(root, 'projects', p, s.sessionId, 'subagents');
      for (const a of list(dir)) {
        const id = /^agent-(.+)\.jsonl$/.exec(a)?.[1], type = id && json(path.join(dir, `agent-${id}.meta.json`))?.agentType, now = type && doing(path.join(dir, a), patience);
        if (now) found.push(say({ agent_id: id, agent_type: type }, now));
      }
    }
  }
  return found;
}
module.exports = { atWork };
