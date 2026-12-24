// Names, colours, lines and numbers. Nothing here draws or moves.

const STATUS = {
  working: { label: 'Working', color: '#7fd08a' }, thinking: { label: 'Thinking', color: '#8fc4f5' },
  waiting: { label: 'Needs you', color: '#ffd36b' }, error: { label: 'Problem', color: '#ff8d7e' },
  done: { label: 'Done', color: '#7fd08a' }, holding: { label: 'Waiting', color: '#c9adff' }, idle: { label: 'On a break', color: '#c9bfd6' },
};
const INK = '#2a1c22';
const SKIN = ['#f0c39c', '#dba274', '#a56a45', '#7a4a30', '#f7d6b8'];
const HAIR = ['#2c2026', '#5a3424', '#b4552f', '#d8ad58', '#8b8a99', '#3a4668', '#7d3f5e'];
const SHIRT = ['#c8553f', '#3f8f86', '#5377b5', '#7a578f', '#d99a3d', '#b5678a', '#5f8a55', '#4f6f86'];
const WALL = 58, PITCH = 92, DESK_W = 94, WALK = 44; // art pixels; pixels walked per second

const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.codePointAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ h >>> 13) >>> 0; };
const rng = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, f) => a.map((v, i) => v + (b[i] - v) * f);
const css = a => `rgb(${a.map(v => Math.round(v)).join(',')})`;
const tone = (c, f) => css(rgb(c).map(v => f < 1 ? v * f : v + (255 - v) * (f - 1)));
const lookOf = id => { const h = hash(id); return { skin: SKIN[h % 5], hair: HAIR[(h >>> 4) % 7], shirt: SHIRT[(h >>> 9) % 8], cut: (h >>> 14) % 4, mug: SHIRT[(h >>> 19) % 8], seed: h % 997 }; };
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

// What agents say about their real work. @ is the file. Ready-made lines, so talking costs nothing.
const LINES = {
  edit5: ['@ again?', 'Me and @, old friends.', 'One more change to @.'], edit10: ['That was change number 10 in @.', '@ knows me by name now.'], read4: ['Reading @ again.', 'What does @ do again?'],
  candle: ['Who has a candle?', 'Did you pay the bill?', 'Cosy.'], light: ['And we are back.', 'Saved my work. Phew.'], bird: ['Is that a pigeon?', 'Who left the window open?', 'New team member?'],
  fail1: ['Hm. I can fix that.', 'A bug! Kylf!', 'So close.'], fail2: ['Again? Really?', 'It does not like me.'], fail4: ['Not my day.', 'I need a coffee.'],
  green: ['Green at last!', 'Finally, all green!'], built: ['It builds again!'], tests: ['Fingers crossed.', 'Please be green.'], compile: ['Compiling. Coffee?'], search: ['Where did I see that?', 'It is here somewhere.'], web: ['The internet will know.'],
  long: ['This is a big one.', 'Still going.'], day: ['Long day.', 'Two hours already?'], helpers: ['I have a good team.', 'Teamwork!'], finish: ['Finally done!', 'That was a big one.'], error: ['Ouch.'],
};

/** Is today this agent's birthday? Every month at first, then every year. Says how old, or ''. */
function birthday(born, now = new Date()) {
  const b = new Date(born || NaN); if (isNaN(b)) return '';
  const n = (now.getFullYear() - b.getFullYear()) * 12 + now.getMonth() - b.getMonth(), last = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  if (n < 1 || now.getDate() !== Math.min(b.getDate(), last) || (n > 12 && n % 12)) return '';
  return n < 12 ? `${n} month${n > 1 ? 's' : ''}` : `${n / 12} year${n > 12 ? 's' : ''}`;
}

// Small talk. One says the first line, the other answers.
const CHATS = [
  ['Coffee?', 'Always.'], ['It works on my machine.', 'Then ship your machine.'], ['Tabs or spaces?', 'Yes.'], ['Found a bug!', 'That is a feature.'], ['Nice sweater.', 'It has pockets!'],
  ['One more level?', 'You said that before.'], ['Who ate my cookie?', 'Not me. Crunch.'], ['I dreamed in code.', 'Did it compile?'], ['Rock, paper...', 'Scissors!'], ['Lunch?', 'Best idea today.'],
  ['I renamed a variable.', 'You are a hero.'], ['Is it Friday?', 'In my heart, yes.'],
];
const CAT_CHATS = [['@ sat on my keyboard.', 'Best code all day.'], ['Where is @?', 'Napping. As usual.'], ['Who is a good cat?', '@ is!']];
const SKY_CHATS = { rain: [['It is pouring.', 'Good day to code.']], storm: [['Did you save?', 'Saving now!']], snow: [['It is snowing!', 'Snowball fight?']], clear: [['Sunny out there.', 'What is outside?']], cloudy: [['Looks like rain.', 'I like rain.']] };
const NIGHT_CHATS = [['Is it that late?', 'Just one more fix.'], ['Yaaawn.', 'Now I am yawning too.']], XMAS_CHATS = [['What is in the box?', 'No peeking!'], ['Nice tree.', '@ thinks so too.']];

// ---------------------------------------------------------------- the clock and the light
const KEYS = [ // hour, light on the room, sky from top to bottom
  [0, [.40, .41, .68], ['#141a3c', '#1b2148', '#262a56', '#343263']],
  [5, [.46, .45, .70], ['#1d2450', '#2f2e62', '#55467a', '#8a6088']],
  [6.5, [.82, .68, .68], ['#5a6aa8', '#a583ae', '#eaa38f', '#ffd29a']],
  [8.5, [1, .97, .92], ['#6fb3e8', '#8cc6ee', '#b2dcf2', '#d8eef2']],
  [15.5, [1, .97, .91], ['#5fa8e4', '#7fbdec', '#a6d5f2', '#cfe9f3']],
  [18, [.95, .72, .60], ['#5667a8', '#b0759c', '#ee8f6e', '#ffc56e']],
  [19.5, [.58, .50, .70], ['#232a5a', '#44397a', '#7d5488', '#b86c80']],
  [21, [.42, .42, .69], ['#161c40', '#20254e', '#2e2f5e', '#443c70']],
  [24, [.40, .41, .68], ['#141a3c', '#1b2148', '#262a56', '#343263']],
];
function skyAt(h) {
  let i = 0; while (KEYS[i + 1][0] < h) i++;
  const [a, b] = [KEYS[i], KEYS[i + 1]], f = (h - a[0]) / (b[0] - a[0]);
  const light = mix(a[1], b[1], f);
  return { light, dark: Math.max(0, Math.min(1, (.95 - light[1]) / .5)), sky: a[2].map((c, k) => mix(rgb(c), rgb(b[2][k]), f)) };
}

// ---------------------------------------------------------------- sound
// Little synthesized chimes, so there are no audio files. Each agent has its own pitch.
// note: semitones above the agent's pitch, start and length in seconds
const CHIMES = {
  start: [[0, 0, .09], [7, .09, .16]],
  done: [[0, 0, .1], [4, .1, .1], [7, .2, .1], [12, .3, .42]],
  ask: [[12, 0, .12], [17, .14, .26], [12, .56, .12], [17, .7, .4]], // a doorbell, rung twice
};
const PITCH_OF = [0, 2, 4, 7, 9]; // five notes that sound fine together
function chime(ctx, out, name, seed, at) {
  for (const [semi, t, len] of CHIMES[name]) {
    const f = 392 * 2 ** ((PITCH_OF[seed % 5] + semi) / 12), t0 = at + t;
    for (const [type, mult, vol] of [['triangle', 1, .16], ['square', 2, .018]]) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.value = f * mult;
      g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + .008); g.gain.exponentialRampToValueAtTime(.0008, t0 + len + .12);
      o.connect(g).connect(out); o.start(t0); o.stop(t0 + len + .14);
    }
  }
}

// What the monitor shows and which icon floats above, guessed from the tool or the task.
function kindOf(a) {
  const s = `${a.tool || ''} ${a.task || ''}`.toLowerCase();
  if (/unity|scene|prefab|gameobject/.test(s)) return 'unity';
  if (/bash|shell|terminal|command|\btests?\b|deploy|build|compil/.test(s)) return 'term';
  if (/web|brows|internet/.test(s)) return 'web';
  if (/edit|write|cod(e|ing)|fix|refactor|patch|implement|\.cs\b/.test(s)) return 'code';
  return 'doc';
}

// Which desk suits this agent? The name decides, and the job description helps if the name says nothing.
const JOBS = [
  ['audio', /audio|sound|music|sfx|composer/], ['art', /sprite|artist|\barts?\b|pixel|illustrat|animat|\b3d\b/], ['ui', /\bui\b|\bux\b|interface|\bhud\b/],
  ['review', /review|audit|critic/], ['dev', /\bfix/], ['qa', /\bqa\b|test|quality|\bbugs?\b/], ['design', /design|level|balanc/], ['chess', /challeng|devil|strateg|\bplan|architect/],
  ['research', /research|scout|analy/], ['write', /scenario|writ|story|narrat|\blore\b|dialog|\bdocs?\b/], ['dev', /dev\b|develop|program|engineer|cod(e|er|ing)\b|gameplay|script/],
];
function jobOf(a) {
  if (a.main || /^(main|claude|session)-/.test(a.id)) return 'main';
  for (const text of [`${a.name} ${a.id}`, a.role || '']) { const s = text.toLowerCase(), j = JOBS.find(j => j[1].test(s)); if (j) return j[0]; }
  return 'plain';
}

// What people do on a break: how long it lasts at least, and how the dialogue box says it. Each job has a favourite.
const ACTS = {
  rest: [9, 'Taking a break.'], read: [20, 'Reading a good book.'], music: [16, 'Listening to music.'], stretch: [8, 'Stretching.'], tease: [15, 'Playing with @.'], feed: [9, 'Feeding @.'], season: [10, 'Looking at the decorations.'],
  snack: [8, 'Pizza!'], dance: [60, 'Dancing!'], pong: [26, 'Playing table tennis.'], play: [20, 'Playing Kylf in Space.'], water: [9, 'Watering the plants.'],
};
const LOVES = { write: 'read', research: 'read', review: 'read', audio: 'music', ui: 'music', dev: 'play', design: 'play', chess: 'pong', art: 'water', qa: 'tease', main: 'feed', plain: 'stretch' };
const PIZZA = () => ({ left: 6, t: 70, call: 1, ate: new Set() });
const LOOSE = ['rest', 'read', 'music', 'stretch']; // easy to talk into something else

const EXTRAS = ['bugs', 'talk', 'surprises', 'breaks', 'mess', 'cat']; // what the settings can switch off
const WEATHER = { clear: { cloud: 0, rain: 0, snow: 0 }, cloudy: { cloud: .8, rain: 0, snow: 0 }, rain: { cloud: .9, rain: .6, snow: 0 }, storm: { cloud: 1, rain: 1, snow: 0 }, snow: { cloud: .75, rain: 0, snow: 1 } };
const BULBS = ['#ff5a4e', '#ffd36b', '#6fe39a', '#7cc8ff', '#ff9fd0'];
function seasonNow(d = new Date()) {
  const m = d.getMonth() + 1, n = d.getDate();
  return m === 12 || (m === 1 && n <= 6) ? 'christmas' : m === 10 && n >= 18 ? 'halloween' : 'none';
}
