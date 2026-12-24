#!/usr/bin/env node
// Connects projects to the office by adding a hook to their Claude Code settings.
//   node install.js "D:/Games/ProjectA" "D:/Games/ProjectB"
//   node install.js --remove "D:/Games/ProjectA"
// It edits only .claude/settings.local.json (your personal settings) and keeps what is there.
'use strict';
const fs = require('node:fs'), path = require('node:path');
const EVENTS = ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PermissionRequest', 'PostToolUse', 'PostToolUseFailure', 'SubagentStart', 'SubagentStop', 'Stop', 'StopFailure', 'Interrupt', 'SessionEnd'];
const HOOK = path.join(__dirname, 'hooks', 'claude-code.js').replace(/\\/g, '/');
const OWN = path.join(__dirname, 'node', 'node.exe'), NODE = fs.existsSync(OWN) ? OWN.replace(/\\/g, '/') : 'node'; // a copy that came with the office, or the installed one
const ours = h => JSON.stringify([h.command, h.args]).includes('hooks/claude-code.js');

function apply(settings, remove) {
  const hooks = { ...settings.hooks };
  for (const e of Object.keys(hooks)) {
    hooks[e] = hooks[e].map(g => ({ ...g, hooks: (g.hooks || []).filter(h => !ours(h)) })).filter(g => g.hooks.length);
    if (!hooks[e].length) delete hooks[e];
  }
  if (!remove) for (const e of EVENTS) hooks[e] = [...(hooks[e] || []), { hooks: [{ type: 'command', command: NODE, args: [HOOK], timeout: 5 }] }];
  const out = { ...settings, hooks };
  if (!Object.keys(hooks).length) delete out.hooks;
  return out;
}

/** Connect or disconnect one project. Returns { ok, text }, and leaves the file alone if nothing changes. */
function connect(folder, remove = false) {
  const root = path.resolve(folder), file = path.join(root, '.claude', 'settings.local.json');
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) return { ok: false, text: `Skipped: there is no folder at ${root}` };
  let old = '', settings = {};
  if (fs.existsSync(file)) { old = fs.readFileSync(file, 'utf8'); try { settings = JSON.parse(old.replace(/^\uFEFF/, '') || '{}'); } catch { return { ok: false, text: `Skipped: ${file} is not valid JSON. Fix it, then run this again.` }; } }
  const next = apply(settings, remove);
  if (JSON.stringify(next) !== JSON.stringify(settings)) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(next, null, 2) + '\n'); }
  return { ok: true, text: `${remove ? 'Disconnected' : 'Connected'}: ${root}${fs.existsSync(path.join(root, 'ProjectSettings', 'ProjectVersion.txt')) ? ' (Unity project)' : ''}` };
}

if (require.main === module) {
  const args = process.argv.slice(2), remove = args.includes('--remove'), list = args.filter(a => a !== '--remove');
  if (!list.length) { console.log('Give one or more project folders, for example:\n  node install.js "D:/Games/ProjectA" "D:/Games/ProjectB"'); process.exit(1); }
  for (const p of list) { const r = connect(p, remove); console.log(r.text); if (!r.ok) process.exitCode = 1; }
  if (!remove) console.log(`\nNow start the office:\n  node "${path.join(__dirname, 'server.js')}" ${list.map(p => `"${path.resolve(p)}"`).join(' ')}\nThen start a new Claude Code session in each project.`);
}
module.exports = { apply, connect, EVENTS };
