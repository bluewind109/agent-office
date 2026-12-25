#!/usr/bin/env node
// Makes the download for friends: the office with its own copy of Node.js inside, so they need nothing else.
//   node pack.js                    on Windows, uses the Node.js that runs this script
//   node pack.js path/to/node.exe   uses another Windows copy
// The result is dist/Agent-office-windows.zip. It never includes your project list or your memory folder.
'use strict';
const fs = require('node:fs'), path = require('node:path'), { spawnSync } = require('node:child_process');
const FILES = ['Agent office.exe', 'Start office.bat', 'README.md', 'package.json', 'server.js', 'start.js', 'install.js', 'bundle.js', 'sessions.js', 'hooks', 'public', 'clients', 'examples', 'docs/guide.md'];

function pack(exe = process.execPath, out = path.join(__dirname, 'dist')) {
  const head = Buffer.alloc(2); try { const f = fs.openSync(exe, 'r'); fs.readSync(f, head, 0, 2, 0); fs.closeSync(f); } catch { throw new Error(`There is no file at ${exe}`); }
  if (head.toString() !== 'MZ') throw new Error('That is not a Windows program. Give the path to a Windows node.exe.');
  const name = 'Agent office', dir = path.join(out, name), zip = path.join(out, 'Agent-office-windows.zip');
  fs.rmSync(dir, { recursive: true, force: true }); fs.rmSync(zip, { force: true }); fs.mkdirSync(path.join(dir, 'node'), { recursive: true });
  for (const f of FILES) fs.cpSync(path.join(__dirname, f), path.join(dir, f), { recursive: true });
  fs.copyFileSync(exe, path.join(dir, 'node', 'node.exe'));
  fs.copyFileSync(path.join(__dirname, 'launcher', 'node-license.txt'), path.join(dir, 'node', 'LICENSE.txt'));
  // Windows 10 and 11 have tar, and it writes zip files. Elsewhere, use zip.
  const r = process.platform === 'win32' ? spawnSync(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe'), ['-a', '-cf', zip, name], { cwd: out }) : spawnSync('zip', ['-qr', zip, name], { cwd: out });
  if (r.error || r.status) throw new Error('Could not write the zip file. ' + (r.error ? r.error.message : r.stderr));
  return zip;
}
if (require.main === module) {
  try { const zip = pack(process.argv[2]); console.log(`Ready: ${zip} (${Math.round(fs.statSync(zip).size / 1e6)} MB)`); } catch (e) { console.error(e.message); process.exit(1); }
}
module.exports = { pack, FILES };
