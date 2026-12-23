/* The factory: turns a short form into an agent file, and reads those files back.
 * Files use the Claude Code subagent format (Markdown with a small header), so an
 * agent made here can be run by Claude Code as it is. Works in Node and the browser. */
(() => {
  const TOOLS = {
    read: { label: 'Read files', tools: ['Read', 'Grep', 'Glob'] },
    edit: { label: 'Edit files', tools: ['Edit', 'Write'] },
    run: { label: 'Run commands', tools: ['Bash'] },
    web: { label: 'Search the web', tools: ['WebSearch', 'WebFetch'] },
  };
  // Starting points for a Unity project. Edit them freely.
  const TEMPLATES = [
    { name: 'Gameplay programmer', role: 'Writes and changes C# gameplay scripts in this Unity project', can: ['read', 'edit', 'run'], instructions: 'Read the scripts around the change first and follow the patterns already used here.\nKeep MonoBehaviours small. Prefer [SerializeField] private fields to public ones, and cache component lookups instead of calling GetComponent every frame.\nDo not edit .unity, .prefab or .meta files by hand. Say which Inspector references I need to connect.' },
    { name: 'C# reviewer', role: 'Reviews C# changes for bugs, null references and slow code in Update loops', can: ['read', 'run'], instructions: 'Look at the changed scripts and the code that calls them.\nCheck for missing null checks on serialized references, events that are never unsubscribed, and memory allocated every frame.\nReport real problems only, most serious first, with the file, line and a suggested fix. Do not change files.' },
    { name: 'Bug fixer', role: 'Tracks down a bug or console error in the Unity project and fixes the cause', can: ['read', 'edit', 'run'], instructions: 'Start from the error message or the steps to reproduce it.\nFind the cause before changing anything, and keep the fix small.\nExplain what was wrong, what you changed, and how I can check it in Play mode.' },
    { name: 'Test writer', role: 'Writes Edit mode and Play mode tests for C# scripts', can: ['read', 'edit', 'run'], instructions: 'Use the Unity Test Framework and the assembly definitions this project already has.\nPrefer Edit mode tests. Use Play mode only when the behaviour needs a running scene.\nReport what passes, what fails and what is not covered.' },
    { name: 'Unity researcher', role: 'Looks up Unity APIs, packages and techniques, then reports back with sources', can: ['read', 'web'], instructions: 'Check which Unity version this project uses in ProjectSettings/ProjectVersion.txt, and match your answer to it.\nPrefer the official Unity manual and scripting reference.\nGive the answer first, then a short example, then the links.' },
    { name: 'Planner', role: 'Turns a feature idea into a short, ordered plan', can: ['read'], instructions: 'Read what exists before proposing anything.\nSplit the work into scripts, scene or prefab changes, and things to test.\nList the risks and open questions. Do not start the work.' },
  ];

  const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h >>> 0; };
  // "Code reviewer" -> "code-reviewer". Names with no Latin letters get a stable generated id.
  const slug = s => String(s).normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'agent-' + hash(s).toString(36);
  const title = s => { const w = String(s).replace(/[-_:]+/g, ' ').trim(); return w.charAt(0).toUpperCase() + w.slice(1); };
  const oneLine = s => String(s || '').replace(/\s+/g, ' ').trim();

  function toMarkdown({ name, role, instructions, can = [], tools }) {
    const list = tools || can.flatMap(k => (TOOLS[k] ? TOOLS[k].tools : []));
    return ['---', `name: ${slug(name)}`, `description: ${JSON.stringify(oneLine(role))}`, ...(list.length ? [`tools: ${list.join(', ')}`] : []), '---', '', `# ${oneLine(name)}`, '', String(instructions || '').trim(), ''].join('\n');
  }

  function parse(text, fallback) {
    const m = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
    if (!m) return null;
    const head = {}; let key = null;
    for (const line of m[1].split(/\r?\n/)) {
      const kv = /^([\w-]+):\s*(.*)$/.exec(line);
      if (kv) { key = kv[1]; head[key] = /^[|>][+-]?$/.test(kv[2]) ? '' : kv[2]; }
      else if (key && /^\s+\S/.test(line)) head[key] = oneLine(head[key] + (/^\s*-\s/.test(line) ? (head[key] ? ', ' : '') + line.replace(/^\s*-\s*/, '') : ' ' + line));
    }
    const plain = v => { v = (v || '').trim(); if (v[0] === '"') { try { return JSON.parse(v); } catch {} } return v.replace(/^(['"])([\s\S]*)\1$/, '$2').replace(/''/g, "'"); };
    const raw = plain(head.name) || fallback;
    const h1 = /^\s*# (.+)\r?\n?/.exec(m[2]);
    return { id: slug(raw), name: h1 && slug(h1[1]) === slug(raw) ? h1[1].trim() : title(raw), role: plain(head.description), tools: plain(head.tools).split(',').map(s => s.trim()).filter(Boolean), instructions: m[2].replace(/^\s*# .+\r?\n?/, '').trim() };
  }

  globalThis.AgentFactory = { TOOLS, TEMPLATES, slug, title, toMarkdown, parse };
})();
