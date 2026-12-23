// Used by "Start office.bat": remembers your projects, connects them, starts the office, opens the browser.
'use strict';
const fs = require('node:fs'), path = require('node:path'), readline = require('node:readline');
const { exec } = require('node:child_process');
const { connect } = require('./install.js');

const LIST = path.join(__dirname, 'projects.txt'), PORT = Number(process.env.PORT || 4141), URL_ = `http://localhost:${PORT}`;
const HEAD = '# Projects the office watches, one folder per line. Lines that start with # are ignored.';
const clean = s => s.replace(/^\uFEFF/, '').trim().replace(/^& /, '').replace(/^(["'])(.*)\1$/, '$2').trim();
const isFolder = p => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
const key = p => { const r = path.resolve(p); return process.platform === 'win32' ? r.toLowerCase() : r; };

function load() { try { return fs.readFileSync(LIST, 'utf8').split(/\r?\n/).map(clean).filter(l => l && !l.startsWith('#')); } catch { return []; } }
function add(list, p) {
  if (!isFolder(p)) { console.log(`  There is no folder at ${p}`); return; }
  if (list.some(q => key(q) === key(p))) { console.log('  That one is already on the list.'); return; }
  list.push(path.resolve(p));
  let text = HEAD + '\n'; try { text = fs.readFileSync(LIST, 'utf8').replace(/\s*$/, '\n'); } catch {}
  fs.writeFileSync(LIST, text + path.resolve(p) + '\n');
  console.log(`  Added ${path.resolve(p)}`);
}

async function ask(list) {
  console.log('Which projects should the office watch?\n\nDrag a project folder into this window and press Enter. Repeat for each project.\nPress Enter on an empty line when you are done.\n');
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, prompt: 'Project folder: ' });
  rl.prompt();
  for await (const line of rl) {
    const p = clean(line);
    if (!p && list.length) break;
    if (p) add(list, p); else console.log('  Add at least one folder first.');
    rl.prompt();
  }
  rl.close();
  console.log('');
}

const running = async () => { try { const r = await fetch(URL_ + '/api/projects', { signal: AbortSignal.timeout(800) }); const v = await r.json(); return Array.isArray(v) ? v : null; } catch { return null; } };
function open() {
  if (process.env.NO_BROWSER) return;
  exec(process.platform === 'win32' ? `start "" "${URL_}"` : `${process.platform === 'darwin' ? 'open' : 'xdg-open'} "${URL_}"`, () => {});
}

async function main() {
  if (Number(process.versions.node.split('.')[0]) < 18) { console.log(`Agent office needs Node.js 18 or newer, and this is ${process.version}. Get the LTS version from https://nodejs.org`); process.exit(1); }
  const list = load();
  process.argv.slice(2).map(clean).filter(Boolean).forEach(p => add(list, p));
  if (!list.length) await ask(list);
  const ready = [];
  for (const p of list) { const r = connect(p); console.log(r.text); if (isFolder(p)) ready.push(path.resolve(p)); }
  if (!ready.length) { console.log('\nNone of the folders could be found. Check projects.txt, or delete it to choose again.'); process.exit(1); }

  const already = await running();
  if (already) {
    const missing = ready.map(p => path.basename(p)).filter(n => !already.includes(n));
    console.log(missing.length ? `\nThe office is already open, but it is not watching ${missing.join(' and ')} yet.\nClose the other Agent office window, then start this again.` : '\nThe office is already open.');
    open(); process.exit(0);
  }
  console.log('\nKeep this window open. Closing it closes the office.\nNew here? Start a new Claude Code session in each project.\n');
  process.argv = [process.argv[0], path.join(__dirname, 'server.js'), ...ready];
  require('./server.js');
  for (let i = 0; i < 20; i++) { if (await running()) { open(); break; } await new Promise(r => setTimeout(r, 200)); }
}
main();
