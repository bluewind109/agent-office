/* <agent-office> : a top-down pixel office where every agent has a desk.
 *
 *   <script src="http://localhost:4141/office.js"></script>
 *   <agent-office src="http://localhost:4141" day="24"></agent-office>
 *
 * Or drive it yourself, with no server:
 *   const office = document.querySelector('agent-office');
 *   office.update({ id: 'writer', name: 'Writer', status: 'working', task: 'Drafting' });
 *   office.remove('writer');
 *
 * status: working | thinking | waiting | holding | error | done | idle
 *         waiting = needs you. holding = waiting for a helper.
 * sound:  add this attribute to hear a chime when an agent starts, finishes or needs you.
 *         Browsers allow sound only after the first click or key press on the page.
 * weather: auto | clear | cloudy | rain | storm | snow. auto changes every few office hours.
 * cat:     the office cat's name. Kylf unless you say otherwise. none = no cat.
 * season:  follows today's date. Set christmas, halloween or none to choose.
 * day:    real minutes for one full office day. 24 = an hour passes each minute. 0 = real time.
 */
(() => {
  const here = document.currentScript && document.currentScript.src;
  if (here && /office\.js/.test(here)) for (const w of [400, 700]) { const f = new FontFace('Atkinson Hyperlegible', `url(${new URL(`fonts/atkinson-${w}.woff2`, here)})`, { weight: String(w) }); f.load().then(() => document.fonts.add(f), () => {}); }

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

  // ---------------------------------------------------------------- characters
  // o outline, H/h/d hair, S/s skin, E eye, W eye light, C/c/L shirt, P trousers, B shoe
  const FRONT = `
................
.....oooooo.....
...oohhHHHHoo...
..ohhhHHHHHHHo..
..ohhHHHHHHHHo..
.ohHHHHHHHHHHHo.
.oHHHHHHHHHHHHo.
.oHHSHHSSHHSHHo.
.oHSSSSSSSSSSHo.
.oHSEESSSSEESHo.
.oHSEWSSSSEWSHo.
..oSSSSSSSSSSo..
...osSSSSSSso...
....oossssoo....
...oCCLSSLCCo...
..oCCCCLLCCCCo..
..oCoCCCCCCoCo..
..oCoCCCCCCoCo..
..oSoccccccoSo..`.trim().split('\n');
  const BACK = FRONT.slice(0, 7).concat(`
.oHHHHHHHHHHHHo.
.oHHHHHHHHHHHHo.
.oHHHHHHHHHHHHo.
.oHHHHHHHHHHHHo.
..oHHHHHHHHHHo..
...oHHdHHdHHo...
....oodssdoo....
...oCCCCCCCCo...
..oCCCCCCCCCCo..`.trim().split('\n'), FRONT.slice(16));
  const SIDE = FRONT.slice(0, 7).concat(`
.oSHSSHHHHHHHHo.
.oSSSSSHHHHHHHo.
.oSESSSSHHHHHHo.
.oSESSSSHHHHHHo.
..oSSSSSSHHHHo..
...oSSSSSHHoo...
....oossssoo....
.....oCCCCo.....
....oCCCCCCo....
....oCCooCCo....
....oCCooCCo....
....occSScco....`.trim().split('\n'));
  const LEGS = {
    stand: ['...ooPPPPPPoo...', '....oPPooPPo....', '....oPPooPPo....', '....oBBooBBo....', '.....oo..oo.....'],
    step: ['...ooPPPPPPoo...', '....oPPooPPo....', '....oPPooBBo....', '....oBBo.oo.....', '.....oo.........'],
    couch: ['...oPPPPPPPPo...', '...oPPPooPPPo...', '...oPPPooPPPo...', '...oppo..oppo...', '...oPPo..oPPo...', '...oPPo..oPPo...', '..oBBBo..oBBBo..', '..oBBBo..oBBBo..', '...ooo....ooo...'],
    side: ['.....oPPPPo.....', '.....oPPPPo.....', '.....oPPPPo.....', '.....oBBBBo.....', '......oooo......'],
    stride: ['.....oPPPPo.....', '....oPPPPPPo....', '...oPPooooPPo...', '...oBBo..oBBo...', '....oo....oo....'],
  };
  const flip = rows => rows.map(r => [...r].reverse().join(''));

  /** One cached sprite. pose: front | back | left | right, step 0-2, sit, arm: wave | cheer | mug, blink */
  const sprites = new Map();
  function sprite(L, pose, step = 0, sit = false, arm = '', blink = false) {
    const key = [L.skin, L.hair, L.shirt, L.cut, pose, step, sit, arm, blink].join();
    if (sprites.has(key)) return sprites.get(key);
    const c = canvas(24, 32), g = c.getContext('2d'), px = (col, x, y, w = 1, h = 1) => { g.fillStyle = col; g.fillRect(x + 4, y + 4, w, h); };
    const pal = { o: INK, H: L.hair, h: tone(L.hair, 1.25), d: tone(L.hair, .7), S: L.skin, s: tone(L.skin, .82), E: '#2b2233', W: '#fff', C: L.shirt, c: tone(L.shirt, .75), L: tone(L.shirt, 1.35), P: '#3b4262', p: '#2c3250', B: '#4a2f28' };
    const side = pose === 'left' || pose === 'right';
    let rows = side ? SIDE : pose === 'back' ? BACK : FRONT, legs = side ? (step ? LEGS.stride : LEGS.side) : step ? LEGS.step : LEGS.stand;
    if (!side && step === 2) legs = flip(legs);
    rows = sit === 'couch' ? rows.concat(LEGS.couch) : sit ? rows : rows.concat(legs);
    if (pose === 'right') rows = flip(rows);
    rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== '.') px(blink && (ch === 'E' || ch === 'W') ? (y === 10 ? '#2b2233' : L.skin) : pal[ch], x, y); }));
    if (L.cut === 1) { // long hair
      if (pose === 'back') { px(INK, 2, 12, 12, 5); px(L.hair, 3, 11, 10, 5); px(pal.d, 5, 12, 1, 4); px(pal.d, 10, 12, 1, 4); }
      else if (side) { const x = pose === 'left' ? 9 : 3; px(INK, x, 12, 5, 5); px(L.hair, x + (pose === 'left' ? 0 : 1), 11, 4, 5); }
      else [[2, 3], [13, 12]].forEach(([o, h]) => { px(INK, o, 11, 1, 6); px(L.hair, h, 10, 1, 7); });
    } else if (L.cut === 2) { px(INK, 5, -3, 6, 5); px(L.hair, 6, -2, 4, 4); px(pal.h, 6, -2, 2, 1); } // bun
    else if (L.cut === 3) { px(INK, 4, 0, 2, 2); px(L.hair, 5, 0, 2, 2); px(INK, 9, 0, 3, 2); px(L.hair, 9, 1, 2, 2); } // tufts
    const raise = (x, y) => { px(INK, x - 1, y - 1, 5, 12); px(L.shirt, x, y + 3, 3, 7); px(L.skin, x, y, 3, 3); };
    if (arm === 'wave' || arm === 'cheer') raise(13, 5 - step);
    if (arm === 'cheer') raise(0, 5 - step);
    if (arm === 'mug') { px(INK, 11, 13, 6, 6); px('#fff8ea', 12, 14, 4, 4); }
    sprites.set(key, c);
    return c;
  }

  // the office cat. o outline, b fur, h shine, y eye, p nose, c closed eye
  const CAT = {
    walk: ['..o.o.............', '.obob...........oo', '.obbbo.........obo', 'obybbbo........obo', 'obbbbbboooooooobbo', 'opbbbbhhhhhhhbbbo.', '.oobbbbbbbbbbbbbo.', '...obbbbbbbbbbbbo.', '...obbboooooobbbo.', '...obobo....obobo.', '...obobo....obobo.', '...oo.oo....oo.oo.'],
    trot: ['..o.o............o', '.obob..........obo', '.obbbo........obo.', 'obybbbo.......obo.', 'obbbbbboooooooobo.', 'opbbbbhhhhhhhbbbo.', '.oobbbbbbbbbbbbbo.', '...obbbbbbbbbbbbo.', '...obbboooooobbbo.', '..obo.obo..obo.obo', '.obo...obo.obo..ob', '.oo.....oo.oo...oo'],
    sit: ['..o......o....', '.obo....obo...', '.obboooobbo...', '.obbbbbbbbo...', '.obybbbbybo...', '.obybppbybo...', '.obbbbbbbbo...', '..obbbbbbo....', '..obhhhhbo....', '.obbhhhhbbo...', '.obbbhhbbbo.oo', '.obbbbbbbbbobo', '.obobbbbobbbo.', '..oo.oo.oooo..'],
    blink: null,
    nap: ['................', '....oooooooo....', '..oobbhhhhbboo..', '.obbbhhhhhhbbbo.', 'obobbbbbbbbbbbbo', 'obbbbbbbbbbbbbbo', 'obcbbcbobbbbbbbo', '.obbbbobbbbbbbo.', '..oooooooooooo..'],
    breathe: ['....oooooooo....', '..oobbhhhhbboo..', '.obbbhhhhhhbbbo.', '.obbbhhhhhhbbbo.', 'obobbbbbbbbbbbbo', 'obbbbbbbbbbbbbbo', 'obcbbcbobbbbbbbo', '.obbbbobbbbbbbo.', '..oooooooooooo..'],
    eat: ['................oo', '...............obo', '...............obo', '......oooooooo.obo', '....oobhhhhhhboobo', '..o.obbbbbbbbbbbo.', '.obobbbbbbbbbbbbo.', '.obbbbbbbbbbbbbbo.', 'obccbbbooooobbbbo.', 'obbbbbo....obbobo.', '.opbbo.....obo.obo', '..ooo......oo..oo.'],
    swat: ['..oo.....', '.obbo.o..', '.obbobbo.', '..oobbbbo', '.oobybbyo', 'obbobbpbo', 'obbbbbbbo', '.oobbbbo.', '..obhhbo.', '..obhhbo.', '..obbbbo.', '.obbbbbo.', '.obbbbbbo', '.obbobbboo', '.obbobbobbo', '..oo.oo.oo.'],
  };
  CAT.swat = CAT.swat.map(r => r.padEnd(11, '.'));
  CAT.blink = CAT.sit.map((r, y) => y === 4 ? r.replace(/y/g, 'b') : r.replace(/y/g, 'c'));
  function catSprite(pose, right) {
    const key = 'cat' + pose + right; if (sprites.has(key)) return sprites.get(key);
    const rows = right ? flip(CAT[pose]) : CAT[pose], c = canvas(rows[0].length, rows.length), g = c.getContext('2d'), pal = { o: '#0f0d14', b: '#2c2a36', h: '#474556', y: '#d9e85c', p: '#d98a96', c: '#8f8ca3' };
    rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== '.') { g.fillStyle = pal[ch]; g.fillRect(x, y, 1, 1); } }));
    sprites.set(key, c); return c;
  }

  // ---------------------------------------------------------------- what finished work earns
  const HATS = {
    party: ['..o..', '.oyo.', '.opo.', 'opppo', 'oyyyo', 'ooooo'], santa: ['...ooooo.', '..orrrrwo', '.orrrrrro', 'orrrrrro.', 'owwwwwwo.', 'oooooooo.'],
    crown: ['o..o..o', 'oyoyoyo', 'oyyryyo', 'oyyyyyo', 'ooooooo'], top: ['.ooooo.', '.oddDo.', '.oddDo.', '.orrro.', 'odddddo', 'ooooooo'], bow: ['oo...oo', 'orropro', 'orrRrro', 'oo.o.oo'], none: [],
  };
  const HAT_INK = { o: '#0f0d14', y: '#ffd36b', p: '#ff6fb0', r: '#e4433a', R: '#ffc2cf', w: '#ffffff', d: '#3b4262', D: '#575c78' };
  const SCALP = { sit: [5, 3], blink: [5, 3], walk: [3, 3], trot: [3, 3], nap: [3, 4], breathe: [3, 4], eat: [3, 6], swat: [4, 2] }; // where a hat sits, in each pose
  const NEON = ['..p.........p..', '.p.p.......p.p.', '.p..ppppppp..p.', 'p.............p', 'p...b.....b...p', 'p...b.....b...p', 'p......y......p', '.p...y.y.y...p.', '..p...y.y...p..', '...ppppppppp...'];
  const spell = (r, rows, x, y, pal) => rows.forEach((row, j) => [...row].forEach((c, i) => { if (pal[c]) r(pal[c], x + i, y + j); }));
  /** Each reward: how many finished jobs it takes, and how to draw it standing at x, y. */
  const LOOT = {
    tank: { at: 10, name: 'Fish tank', news: 'Two goldfish have moved into the break area.', size: 40, art(r, ob, x, y) {
      ob('#7a4c33', x - 19, y - 9, 38, 9, '#94654a', '#5c3725'); r(INK, x, y - 8, 1, 7); ob('#2f7fb0', x - 20, y - 27, 40, 19, '#a9dcf5', '#22618a'); r('#5fb0d8', x - 18, y - 25, 36, 2); r('#e0c083', x - 18, y - 12, 36, 2); r('#c9a35c', x - 10, y - 12, 5, 1);
      for (const [a, h, c] of [[-15, 9, '#3d8558'], [-13, 6, '#57a56c'], [12, 8, '#3d8558'], [14, 11, '#57a56c']]) for (let i = 0; i < h; i++) r(c, x + a + (i >> 1) % 2, y - 13 - i, 2, 1); r('#8d93a3', x + 3, y - 15, 6, 3); r('#b9c0cf', x + 4, y - 16, 3, 1); } },
    hat: { at: 25, name: 'A hat for the cat', news: 'Pick one on the trophies page.', size: 22, art(r, ob, x, y) { spell(r, CAT.sit, x - 6, y - 14, { o: '#0f0d14', b: '#2c2a36', h: '#474556', y: '#d9e85c', p: '#d98a96' }); spell(r, HATS.party, x - 3, y - 17, HAT_INK); } },
    neon: { at: 50, name: 'Neon sign', news: 'The wall has a new light. It looks best at night.', size: 24, art(r, ob, x, y) { spell(r, NEON, x - 7, y - 14, { p: '#ff6fb0', b: '#7cc8ff', y: '#ffd36b' }); } },
    record: { at: 100, name: 'Record player', news: 'Dance breaks last longer and come more often now.', size: 22, art(r, ob, x, y) { ob('#8a4b32', x - 8, y - 10, 16, 10, '#b56d4a', '#5c3020'); r(INK, x - 6, y - 9, 9, 6); r('#2c2a36', x - 5, y - 9, 7, 6); r('#e4572e', x - 3, y - 7, 3, 2); r('#dfe7ee', x + 4, y - 9, 1, 5); r('#dfe7ee', x + 2, y - 5, 3, 1); r('#ffd36b', x + 5, y - 2, 1, 1); } },
    gold: { at: 200, name: 'Golden arcade machine', news: 'Kylf in Space, now in solid gold. Almost.', size: 48, art(r, ob, x, y) { machine(r, ob, x, y, true); } },
    statue: { at: 400, name: 'Statue of the cat', news: 'The highest honour in the office.', size: 34, art(r, ob, x, y) { ob('#8d93a3', x - 11, y - 5, 22, 5, '#b9c0cf', '#5f6577'); ob('#a7adbb', x - 9, y - 12, 18, 8, '#ccd2de', '#6d7288'); r('#ffd36b', x - 4, y - 9, 8, 2); spell(r, CAT.sit, x - 6, y - 25, { o: '#6b4410', b: '#e8b23c', h: '#ffe08a', y: '#fff6d0', p: '#c98a24' }); } },
  };
  const TROPHIES = {
    green: ['First green test', 'A test run passed.'], streak: ['Ten in a row', 'Ten test runs passed without a failure in between.'], fixed: ['Good as new', 'A failed build worked again.'],
    night: ['Night owl', 'A job was finished between midnight and five.'], crowd: ['Full house', 'Five agents were busy at the same time.'],
  };
  function machine(r, ob, x, y, gold) { // the arcade machine
    const a = gold ? '#e0a93a' : '#4b3f8f', b = gold ? '#ffe08a' : '#7a6fc0', c = gold ? '#9a6a18' : '#2f2766';
    ob(a, x - 11, y - 38, 22, 38, b, c); r(gold ? '#fff6d0' : '#ff6fb0', x - 10, y - 5, 20, 1); r(gold ? '#fff6d0' : '#7cc8ff', x - 10, y - 3, 20, 1);
    ob('#2c2a36', x - 12, y - 44, 24, 9, '#474556'); ob('#0b0918', x - 9, y - 33, 18, 15); ob(gold ? '#b8801f' : '#332a6e', x - 12, y - 18, 24, 7, gold ? '#ffd36b' : '#5a4fa8');
    r(INK, x - 7, y - 20, 2, 4); r('#e4572e', x - 8, y - 22, 4, 3); r('#ffd36b', x + 1, y - 16, 2, 2); r('#6fe39a', x + 5, y - 16, 2, 2); r(gold ? '#5c3a08' : '#1d1940', x - 5, y - 10, 10, 5); r('#ffd36b', x - 1, y - 8, 2, 1);
  }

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

  const WEATHER = { clear: { cloud: 0, rain: 0, snow: 0 }, cloudy: { cloud: .8, rain: 0, snow: 0 }, rain: { cloud: .9, rain: .6, snow: 0 }, storm: { cloud: 1, rain: 1, snow: 0 }, snow: { cloud: .75, rain: 0, snow: 1 } };
  const BULBS = ['#ff5a4e', '#ffd36b', '#6fe39a', '#7cc8ff', '#ff9fd0'];
  function seasonNow(d = new Date()) {
    const m = d.getMonth() + 1, n = d.getDate();
    return m === 12 || (m === 1 && n <= 6) ? 'christmas' : m === 10 && n >= 18 ? 'halloween' : 'none';
  }

  const TEMPLATE = `<style>
    :host{display:block;position:relative;background:#2a1c22;overflow:clip;font-family:"Atkinson Hyperlegible",system-ui,"Segoe UI",sans-serif}
    canvas{display:block;width:100%;image-rendering:pixelated}
    #box{position:sticky;bottom:14px;margin:-118px clamp(8px,2.4%,24px) 14px;min-height:104px;box-sizing:border-box;padding:12px 14px;display:flex;gap:16px;align-items:center;background:#18243e;border:3px solid #f3e7cd;border-radius:6px;box-shadow:0 0 0 3px #1d1420;color:#fff6e3}
    #box canvas{width:76px;height:76px;flex:none;border:3px solid #f3e7cd;box-sizing:border-box}
    #box div{flex:1;min-width:0} b{color:#7cc8ff;font-weight:700;font-size:19px} i{font-style:normal;font-size:16px;margin-left:10px}
    p{margin:3px 0 0;font-size:18px;line-height:1.3;overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
    @media(max-width:560px){#box canvas{width:56px;height:56px}p{font-size:16px}}
  </style><canvas id="room" role="img"></canvas><section id="box" aria-live="polite"><canvas width="24" height="24" aria-hidden="true"></canvas><div><b></b><i></i><p></p></div></section>`;

  class AgentOffice extends HTMLElement {
    static get observedAttributes() { return ['src', 'day', 'season']; }

    constructor() {
      super();
      this.people = new Map();
      this.finished = 0;
      this.selected = null;
      const n = new Date();
      this.hour = n.getHours() + n.getMinutes() / 60;
      this.cat = { x: null, y: 0, path: [], mode: 'nap', t: 12, right: false, love: 0 }; this.chat = null; this.quiet = 5; this.guest = null; this.bird = null; this.cut = null; this.power = 1; this.fate = null; this.partied = new Set(); this.bugs = []; this.quip = null; this.hush = 0; this.prog = null; this.loot = new Set(); this.news = null; this.mess = {}; this.robot = null; this.swept = false; this.pizza = null; this.meal = ''; this.dance = null; this.groove = 45 + Math.random() * 60; this.hearts = [];
      this.papers = []; this.bits = []; this.alarm = 0; this.passed = 0; this.dice = Math.floor(Math.random() * 1e6); this.air = null; this.flash = 0; this.strike = 6;
      const root = this.attachShadow({ mode: 'open' });
      root.innerHTML = TEMPLATE;
      this.cv = root.querySelector('#room');
      this.box = root.querySelector('#box');
      this.out = this.cv.getContext('2d');
      this.cv.addEventListener('click', e => {
        if (this.onCat(e)) return this.pet();
        if (this.onGame(e)) return this.dispatchEvent(new CustomEvent('arcade-open', { bubbles: true }));
        if (this.onBoard(e)) return this.dispatchEvent(new CustomEvent('board-open', { bubbles: true }));
        const p = this.hit(e);
        this.select(p ? p.a.id : null);
        this.dispatchEvent(new CustomEvent('agent-select', { detail: p ? p.a : null, bubbles: true }));
      });
      this.cv.addEventListener('mousemove', e => { this.hover = this.onCat(e); this.cv.style.cursor = this.hover || this.onGame(e) || this.onBoard(e) || this.hit(e) ? 'pointer' : ''; });
      this.cv.addEventListener('mouseleave', () => { this.hover = false; });
    }

    connectedCallback() {
      this.calm = matchMedia('(prefers-reduced-motion: reduce)');
      this.sizer = new ResizeObserver(() => this.layout(true));
      this.sizer.observe(this);
      let last = performance.now();
      const loop = () => {
        this.next(loop);
        const now = performance.now();
        if (now - last < (this.calm.matches ? 500 : 40)) return; // about 24 frames a second suits pixel art
        const dt = Math.min(5, (now - last) / 1000);
        last = now;
        this.tick(dt);
      };
      this.loop = loop; this.next(loop);
      this.wake = () => { if (this.sound) this.audio(); };
      for (const e of ['pointerdown', 'keydown']) addEventListener(e, this.wake);
      if (this.getAttribute('src') !== null) this.connect(this.getAttribute('src'));
      this.talk();
    }
    // Browsers stop the frames of a hidden tab. While the mini window is open, it keeps the time instead.
    next(loop) { this.beat = this.mini ? this.mini.win : window; this.raf = this.beat.requestAnimationFrame(loop); }
    get asleep() { return document.hidden && !this.mini; }
    disconnectedCallback() { this.closeMini(); for (const e of ['pointerdown', 'keydown']) removeEventListener(e, this.wake); if (this.ctx) this.ctx.close(); this.ctx = null; this.beat.cancelAnimationFrame(this.raf); this.sizer.disconnect(); if (this.stream) this.stream.close(); this.stream = null; }
    attributeChangedCallback(name, old, val) { if (name === 'src' && this.isConnected && old !== val && val !== null) this.connect(val); if (name === 'season' && this.W && old !== val) { this.W = 0; this.layout(true); } }

    get sound() { return this.hasAttribute('sound'); }
    set sound(on) { this.toggleAttribute('sound', Boolean(on)); if (on) this.audio(); }
    audio() { // must first be called from a click or key press
      const A = window.AudioContext || window.webkitAudioContext;
      if (!A) return;
      if (!this.ctx) this.ctx = new A();
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    }
    /** Play a chime: 'start', 'done' or 'ask'. Chimes that arrive together are spread out a little. */
    play(name, id = '') {
      if (!this.sound || !this.ctx || this.ctx.state !== 'running') return false;
      const now = this.ctx.currentTime, at = Math.max(now + .01, this.nextChime || 0);
      if (at > now + 2 && name !== 'ask') return false; // enough at once, but never skip a question
      this.nextChime = at + (name === 'ask' ? .9 : .22);
      chime(this.ctx, this.ctx.destination, name, lookOf(id).seed, at);
      return true;
    }

    /** Real minutes per office day. 0 follows the real clock. */
    get day() { const v = this.getAttribute('day'); return v === null || isNaN(v) ? 24 : Math.max(0, Number(v)); }
    set day(v) { this.setAttribute('day', v); }
    /** auto, or a fixed kind of weather. */
    get weather() { const v = this.getAttribute('weather'); return WEATHER[v] ? v : 'auto'; }
    set weather(v) { this.setAttribute('weather', v); }
    get season() { return this.getAttribute('season') || seasonNow(); }
    set season(v) { this.setAttribute('season', v); }
    /** The weather outside right now. */
    get sky() {
      if (this.weather !== 'auto') return this.weather;
      const roll = hash('w' + (this.dice + Math.floor(this.passed / 5))) % 100, winter = [11, 0, 1].includes(new Date().getMonth());
      return roll < 40 ? 'clear' : roll < 60 ? 'cloudy' : roll < (winter ? 78 : 88) ? 'rain' : roll < (winter ? 84 : 100) ? 'storm' : 'snow';
    }
    get time() { const m = Math.floor(this.hour * 60) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; }

    /** Follow a running agent-office server. */
    connect(base = '') {
      if (this.stream) this.stream.close();
      this.stream = new EventSource(base.replace(/\/$/, '') + '/api/stream');
      this.stream.onmessage = e => {
        const m = JSON.parse(e.data);
        if (m.type === 'snapshot') {
          const keep = new Set(m.agents.map(a => a.id));
          for (const id of [...this.people.keys()]) if (!keep.has(id)) this.remove(id);
          m.agents.forEach(a => this.update(a, true));
          if (m.day) this.tally = m.day.jobs;
          if (m.progress) this.progress = m.progress;
        } else if (m.type === 'update') this.update(m.agent);
        else if (m.type === 'remove') this.remove(m.id);
        else if (m.type === 'day') this.tally = m.jobs;
        else if (m.type === 'progress') this.progress = m;
        else if (m.type === 'visit') this.visit(m.from, m.to, m.kind);
        else if (m.type === 'moment') this.moment(m.id, m.kind, m.ok);
        this.dispatchEvent(new CustomEvent('office-message', { detail: m }));
      };
      this.stream.onopen = () => this.dispatchEvent(new CustomEvent('office-online'));
      this.stream.onerror = () => this.dispatchEvent(new CustomEvent('office-offline'));
    }

    /** Add an agent, or change what it is doing. settled = appear in place, without walking in. */
    update(agent, settled = false) {
      if (!agent || !agent.id) return;
      let p = this.people.get(agent.id);
      const before = p && p.a.status;
      if (!p) {
        const taken = new Set([...this.people.values()].map(q => q.seat));
        let seat = 0; while (taken.has(seat)) seat++;
        p = { a: { id: agent.id, name: agent.id, status: 'idle', task: '' }, look: lookOf(agent.id), seat, spot: null, path: [], x: null, dir: 'front', roam: 0 };
        this.people.set(agent.id, p);
      }
      const task = p.a.task; p.a = { ...p.a, ...agent };
      if (!STATUS[p.a.status]) p.a.status = 'working';
      if (before !== p.a.status) p.since = performance.now();
      const busy = s => s && s !== 'idle' && s !== 'done' && s !== 'holding';
      if (busy(p.a.status)) { if (!busy(before)) p.busyFrom = performance.now(); } else p.busyFrom = 0;
      if (p.a.status === 'done' && before !== 'done') { this.finished++; p.party = 4; }
      if (!settled && p.a.status === 'waiting' && before !== 'waiting') this.play('ask', agent.id);
      else if (!settled && busy(p.a.status) && !busy(before)) this.play('start', agent.id);
      if (!settled && p.a.status === 'done' && before !== 'done') this.play('done', agent.id);
      if (!settled) this.notice(p, before, task, busy);
      p.newest = performance.now();
      this.layout();
      if (this.W && p.x === null) { if (settled) this.settle(p); else { p.x = this.door.x; p.y = WALL + 8; this.go(p); } }
      else if (p.errand) { // real news comes first: let the paper fly the rest of the way
        const s = p.a.status, drop = s === 'waiting' || s === 'error' || (p.errand.kind === 'return' && busy(s));
        if (drop) { this.fly(p, p.errand.to); p.errand = null; this.go(p); }
      } else if ((before === 'idle') !== (p.a.status === 'idle')) this.go(p);
      this.talk();
    }
    /** Something worth a comment? Only facts that really happened. */
    notice(p, before, was, busy) {
      const s = p.a.status, task = p.a.task || '', fresh = s === 'working' && (before !== s || was !== task);
      if (busy(s) && !busy(before)) { p.files = {}; p.long = false; }
      if (s === 'done' && before !== 'done' && p.files && p.long) this.quote(p, 'finish', 1);
      if (s === 'error' && before !== s) this.quote(p, 'error', 1);
      if (s === 'holding' && before !== s) this.quote(p, 'helpers', .4);
      if (!fresh) return;
      const m = /^(Editing|Writing|Reading) (\S.*\.\w+)$/.exec(task);
      if (m) {
        const read = m[1] === 'Reading', key = (read ? 'r:' : 'w:') + m[2], n = (p.files = p.files || {})[key] = (p.files[key] || 0) + 1;
        if (!read && n === 5) this.quote(p, 'edit5', 1, m[2]); else if (!read && n === 10) this.quote(p, 'edit10', 1, m[2]); else if (read && n === 4) this.quote(p, 'read4', 1, m[2]);
      } else if (/\btests$/i.test(task)) this.quote(p, 'tests', .35); else if (/^Compiling/.test(task)) this.quote(p, 'compile', .3); else if (/^Searching the code|^Looking for files/.test(task)) this.quote(p, 'search', .12); else if (/^Searching the web/.test(task)) this.quote(p, 'web', .25);
    }
    quote(p, kind, chance = 1, file = '') { // rare on purpose, and never two at once
      if (!this.W || this.asleep || this.quip || this.hush > 0 || (p.quiet || 0) > performance.now() || p.a.status === 'waiting' || Math.random() > chance) return false;
      const pool = LINES[kind].filter(l => this.catName || !l.includes('Kylf')), name = [...file]; let l = pool[Math.floor(Math.random() * pool.length)];
      l = l.replace('Kylf', () => this.catName).replace('@', () => name.length > 24 ? name.slice(0, 16).join('') + '…' + name.slice(-6).join('') : file);
      this.quip = { p, text: l, t: 3.6 }; this.hush = 20; p.quiet = performance.now() + 60000; return true;
    }

    /** One agent hands work to another ('give'), or a helper brings the result back ('return'). */
    visit(from, to, kind = 'give') {
      if (!this.W || this.asleep || this.calm.matches) return;
      const p = this.people.get(kind === 'give' ? from : to), other = this.people.get(kind === 'give' ? to : from);
      if (!p || !other || p === other || p.x === null) return;
      const s = p.a.status, tied = s === 'waiting' || s === 'error' || (kind === 'return' && s !== 'done' && s !== 'idle');
      p.want = null;
      if (p.errand || tied) return this.fly(p, other.a.id); // cannot leave now: send a paper plane
      const crowd = [...this.people.values()].some(q => q.errand && q.errand.to === other.a.id);
      p.errand = { to: other.a.id, kind, side: crowd ? 1 : -1, wait: kind === 'return' ? 1.3 : .2, on: false, patience: 9 };
      if (kind === 'give') other.hurry = true; // do not keep the visitor waiting
    }
    fly(p, to) {
      const q = this.people.get(to); if (!q || !this.W || this.papers.length > 6) return;
      const d = this.desk(q.seat), x0 = p.x, y0 = p.y - 14; this.papers.push({ x0, y0, x1: d.x - 8, y1: d.y + 14, t: 0, T: Math.max(.7, Math.hypot(d.x - x0, d.y - y0) / 150), plane: true });
    }

    /** What the work so far has earned: { jobs, hat, trophies }. Something new gets a small celebration. */
    get progress() { return this.prog; }
    set progress(p) {
      const old = this.prog, fresh = [...Object.keys(LOOT).filter(k => p.jobs >= LOOT[k].at && !this.loot.has(k)).map(k => [k, LOOT[k].name, LOOT[k].news]), ...Object.keys(p.trophies || {}).filter(k => TROPHIES[k] && old && !(old.trophies || {})[k]).map(k => ['', TROPHIES[k][0], TROPHIES[k][1]])];
      this.prog = { jobs: p.jobs, hat: HATS[p.hat] ? p.hat : 'party', trophies: { ...p.trophies } };
      const more = fresh.some(f => f[0]); for (const f of fresh) if (f[0]) this.loot.add(f[0]);
      if (more && this.W) { this.W = 0; this.layout(); }
      if (old && fresh.length) this.celebrate(...fresh[0]);
      this.dispatchEvent(new CustomEvent('progress-change', { detail: fresh.map(f => f[1]) }));
    }
    has(key) { return this.loot.has(key); }
    celebrate(key, name, text, title = `New: ${name}`) {
      this.news = { title, text, t: 9 }; this.talk(); this.play('done');
      const at = key === 'hat' ? this.cat : this.places && this.places[key] || (this.board ? { x: this.board.x + 19, y: 50 } : this.door); if (!this.W || this.asleep || this.calm.matches || at.x === null) return;
      for (let i = 0; i < 70; i++) { const a = -Math.PI / 2 + (Math.random() - .5) * 2.4, v = 40 + Math.random() * 70; this.bits.push({ x: at.x, y: (at.y || 60) - 14, vx: Math.cos(a) * v, vy: Math.sin(a) * v, c: BULBS[i % 5], t: 1.6 + Math.random() * 1.2, s: Math.random() * 6 }); }
    }

    /** A test run or build ended. ok: it worked. */
    moment(id, kind, ok) {
      const p = this.people.get(id); if (!p || !this.W || this.asleep) return;
      p.mood = { ok, kind, t: 3.2 }; this.talk();
      p.fails = ok ? 0 : (p.fails || 0) + 1; if (p.fails > 1) { const m = this.litter(id); m.balls = Math.min(4, m.balls + 1); }
      if (ok) { if (p.lost >= 2) this.quote(p, kind === 'build' ? 'built' : 'green'); p.lost = 0; } else { p.lost = (p.lost || 0) + 1; this.quote(p, p.lost >= 4 ? 'fail4' : p.lost >= 2 ? 'fail2' : 'fail1', .6); }
      const mine = b => b.of === id || (b.kind === kind && (b.homes || []).some(h => (p.a.projects || []).includes(h)));
      if (ok) { for (const b of this.bugs) if (mine(b)) b.over = true; if (this.calm.matches) this.bugs = this.bugs.filter(b => !b.over); }
      else if (this.bugs.length < 5) { const d = this.desk(p.seat); this.bugs.push({ of: id, kind, homes: p.a.projects, x: d.x + 24, y: d.y + 47, path: [], age: 0, rest: .6, flee: 0, right: true }); }
      if (this.calm.matches) return;
      if (!ok) { this.alarm = 2; return; }
      p.cheer = 2;
      for (const q of this.people.values()) if (q !== p && q.a.status === 'idle' && !q.path.length) q.cheer = 1 + Math.random();
      const d = this.desk(p.seat);
      for (let i = 0; i < 110; i++) { const a = -Math.PI / 2 + (Math.random() - .5) * 1.9, v = 60 + Math.random() * 90, l = i % 2 ? -26 : 26; this.bits.push({ x: d.x + l, y: d.y + 6, vx: Math.cos(a) * v, vy: Math.sin(a) * v, c: BULBS[i % 5], t: 1.7 + Math.random() * 1.3, s: Math.random() * 6 }); }
      if (this.bits.length > 400) this.bits.splice(0, this.bits.length - 400);
    }

    remove(id) { this.people.delete(id); if (this.selected === id) this.selected = null; this.layout(); this.talk(); }
    clear() { this.people.clear(); this.selected = null; this.finished = 0; this.layout(); this.talk(); }
    select(id) { this.selected = id; this.talk(); }
    get agents() { return [...this.people.values()].map(p => p.a); }

    // The dialogue box: whoever you picked, else whoever needs you, else the latest news.
    talk() {
      const all = [...this.people.values()], pick = f => all.filter(f).sort((a, b) => b.newest - a.newest)[0];
      const p = this.people.get(this.selected) || pick(q => q.a.status === 'waiting') || pick(q => q.mood) || pick(q => q.a.status === 'error') || pick(q => q.a.status !== 'idle') || pick(() => true);
      const [face, b, i, t] = [this.box.querySelector('canvas'), this.box.querySelector('b'), this.box.querySelector('i'), this.box.querySelector('p')];
      face.hidden = !p; face.style.display = p ? '' : 'none';
      const set = (el, v) => { if (el.textContent !== v) el.textContent = v; };
      set(b, p ? p.a.name : 'The office is empty');
      if (this.news && !(p && p.a.status === 'waiting')) { face.style.display = 'none'; set(b, this.news.title); set(i, ''); set(t, this.news.text); return; }
      const mood = p && p.a.status !== 'waiting' && p.mood, look = p && STATUS[mood ? (mood.ok ? 'done' : 'error') : p.a.status];
      set(i, mood ? (mood.ok ? 'Hooray!' : 'Uh-oh') : p ? look.label : ''); if (p) i.style.color = look.color;
      set(t, mood ? `The ${mood.kind === 'build' ? 'build' : 'tests'} ${mood.ok ? (mood.kind === 'build' ? 'worked!' : 'passed!') : 'failed.'}` : p ? p.a.task || { idle: this.resting(p) && p.act !== 'rest' ? ACTS[p.act][1].replace('@', this.catName || 'the cat') : p.a.role || 'Taking a break.', thinking: 'Hmm, let me think.', waiting: 'I need an answer from you.', error: 'Something went wrong.', done: 'All done.' }[p.a.status] || 'On it.' : 'Agents walk in when they start working.');
      if (p && this.faceOf !== p.look) { this.faceOf = p.look; const g = face.getContext('2d'); g.fillStyle = '#33506b'; g.fillRect(0, 0, 24, 24); g.fillStyle = '#41627f'; g.fillRect(0, 0, 24, 10); g.drawImage(sprite(p.look, 'front', 0, true), 0, 1); }
      this.cv.setAttribute('aria-label', 'Office. ' + (all.map(q => `${q.a.name}: ${STATUS[q.a.status].label}${q.a.task ? ', ' + q.a.task : ''}`).join('. ') || 'Nobody here yet.') + (this.catName ? ` ${this.catName} the cat is here too.` : ''));
    }

    // ------------------------------------------------------------ floor plan
    layout(resized) {
      const wide = this.clientWidth;
      if (!wide) return;
      const dpr = window.devicePixelRatio || 1, want = wide < 600 ? 1.34 : wide < 1500 ? 2 : 3;
      const k = Math.max(1, Math.round(want * dpr)), W = Math.floor(wide * dpr / k), side = W >= 400;
      const area = side ? W - 146 : W, cols = Math.max(1, Math.floor((area - 6) / DESK_W));
      const seats = Math.max(cols * 2, ...[...this.people.values()].map(p => p.seat + 1)), rows = Math.ceil(seats / cols);
      const deskEnd = 88 + rows * PITCH - 22, foot = Math.ceil(134 * dpr / k), H = Math.max(side ? 330 : 0, deskEnd + (side ? 0 : 176)) + foot;
      if (this.W === W && this.H === H && this.k === k) return;
      // remember who stands where, so a new floor plan does not send everyone somewhere else
      const was = this.W, places = new Map([...this.people.values()].map(p => [p, p.spot ? this.spots.indexOf(p.spot) : -1]));
      Object.assign(this, { W, H, k, cols, rows, side, area, deskEnd, foot });
      this.cv.width = W * k; this.cv.height = H * k; this.cv.style.height = H * k / dpr + 'px';
      this.scene = canvas(W, H); this.g = this.scene.getContext('2d');
      this.shade = canvas(W, H); this.l = this.shade.getContext('2d');
      this.plan();
      for (const [p, i] of places) if (i >= 0) p.spot = this.spots[i] || null;
      for (const p of this.people.values()) {
        if (p.x === null) this.settle(p);
        else if (p.path.length) { if (resized && was) p.x = p.x * W / was; this.go(p, true); } // keep walking to the same place
        else if (resized) { const roam = p.roam; this.settle(p); p.roam = roam; }
        else { const g = this.goal(p); if (g[0] !== p.x || g[1] !== p.y) this.go(p, true); }
      }
      this.draw();
    }

    desk(i) { return { x: Math.round((i % this.cols + .5) * this.area / this.cols), y: 88 + Math.floor(i / this.cols) * PITCH }; }

    plan() {
      const { W, H, side, area } = this, rand = rng(7);
      this.things = [];           // furniture, drawn in order of its front edge so people can pass behind
      this.blocks = [[0, 0, W, WALL + 4]]; // where nobody can walk
      this.windows = []; this.lamps = []; this.spots = []; this.greens = [];
      const floor = this.floor = canvas(W, H), f = floor.getContext('2d');
      const on = g => { this.pen = g; };
      on(f);
      const r = (...a) => this.r(...a), ob = (...a) => this.ob(...a);
      // floorboards
      for (let y = WALL; y < H; y += 8) {
        for (let x = -Math.floor(rand() * 40), w; x < W; x += w) {
          w = 34 + Math.floor(rand() * 26);
          r(['#a9764c', '#b07d52', '#a27047', '#b58258'][Math.floor(rand() * 4)], x, y, w, 8);
          r('#8a5c3a', x + w - 1, y, 1, 8); r('#c4926a', x, y, w - 1, 1);
          for (let i = 0; i < 2; i++) r('#94653f', x + 2 + Math.floor(rand() * (w - 12)), y + 3 + Math.floor(rand() * 4), 4 + Math.floor(rand() * 5), 1);
        }
        r('#86583a', 0, y + 7, W, 1);
      }
      // wallpaper and panelling
      r('#6b8096', 0, 0, W, WALL); for (let x = 0; x < W; x += 12) r('#758ba1', x, 8, 6, 36);
      r('#3a2a30', 0, 0, W, 6); r('#54404a', 0, 6, W, 2);
      r('#7b5038', 0, 44, W, 14); r('#95664a', 0, 44, W, 2); r('#5a3828', 0, 56, W, 2);
      for (let x = 0; x < W; x += 24) { r('#643f2c', x, 47, 1, 9); r('#8c5e43', x + 1, 47, 1, 9); }
      r('#6b472f', 0, WALL, W, 3);
      // along the wall: door at the end of the desks, windows in the rest, a notice board where it fits
      const dx = (side ? area - 14 : W) - 40;
      this.door = { x: dx + 16 };
      ob('#6f4530', dx, 10, 32, 48, '#8d5d43', '#4f2f20'); ob('#7d5039', dx + 4, 14, 24, 18, '#94654a'); ob('#7d5039', dx + 4, 35, 24, 20, '#94654a'); r('#e8c264', dx + 23, 34, 2, 3);
      const n = Math.max(1, Math.floor((dx - 14) / 104)), gap = (dx - 6) / n;
      for (let i = 0; i < n; i++) this.window(Math.round(gap * i + gap / 2 - 26), rand);
      this.board = null;
      if (gap > 104) for (let i = 1; i < n; i++) if (i === n - 1) { const x = Math.round(gap * i - 19); this.board = { x, y: 12, w: 38, h: 29 }; ob('#8a583a', x, 12, 38, 29, '#a87350', '#6a4029'); r('#2f5a4c', x + 2, 14, 34, 24); r('#3b6d5c', x + 2, 14, 34, 1); r('#f3efe6', x + 5, 38, 7, 1); r('#ffd36b', x + 14, 38, 5, 1); }
      // the lounge: beside the desks when there is room, else below them
      const L = side ? { x: W - 132, y: 62, bar: [W - 88, 60], rug: [W - 128, 134] } : { x: 0, y: this.deskEnd, bar: [8, this.deskEnd + 24], rug: [W - 126, this.deskEnd + 8] };
      if (side) {
        const x = area - 5, h = Math.min(70, H);
        this.solid(x, WALL, 8, h - 12); r(INK, x, WALL, 8, h - 6); r('#7b5038', x + 1, WALL, 6, h - 7); r('#a87350', x + 1, WALL, 2, h - 7); r('#5a3828', x, WALL + h - 14, 8, 8);
        this.solid(x, 186, 8, H - 186); r(INK, x, 186, 8, H - 186); r('#7b5038', x + 1, 187, 6, H - 187); r('#a87350', x + 1, 187, 2, H - 187);
        this.shelf(W - 134, 18, rand);
      } else this.rug(8, this.deskEnd + 2, 0, 0);
      const [rx, ry] = L.rug; this.rug(rx, ry, 112, 92);
      this.bar(...L.bar); this.sofa(rx + 14, ry + 12); this.table(rx + 35, ry + 66);
      this.plant(side ? W - 12 : W - 9, side ? 132 : this.deskEnd + 10); if (area / this.cols > DESK_W + 5) this.plant(10, 80);
      this.pong(side ? W - 66 : Math.round(W / 2), side ? 274 : this.deskEnd + 122);
      if (side && this.deskEnd < 300) { this.plant(22, 324); this.plant(area - 26, 324); this.shelf(Math.round(area / 2) - 20, 278, rand, true); }
      if (side) for (let y = 362; y < H - this.foot - 6; y += PITCH) { this.plant(W - 24, y + 26); this.shelf(W - 118, y - 16, rand, true); }
      for (let i = 0; i < this.cols * this.rows; i++) this.addDesk(i);
      this.tree = null;
      if (this.season === 'christmas') this.xmas(side ? W - 19 : Math.round((86 + W - 126) / 2), side ? 249 : this.deskEnd + 98);
      if (this.season === 'halloween') this.pumpkins(side ? W - 19 : Math.round((86 + W - 126) / 2), side ? 247 : this.deskEnd + 98);
      if (this.catName) this.dish(...(side ? [W - 119, 106] : [58, this.deskEnd + 112])); else this.bowl = null;
      this.places = {}; // what finished work has earned
      const own = (key, x, y, base = y, dim = 0) => { if (!this.has(key)) return; const q = LOOT[key], n = q.size + 8; this.places[key] = { x, y }; if (dim) { this.dim(x, y, dim, 3); this.solid(x - dim, y - 8, dim * 2, 9); } this.thing(base, n, n, x - (n >> 1), y - n + 1, () => q.art(r, ob, x, y)); };
      own('tank', side ? W - 54 : W - 62, side ? 328 : this.deskEnd + 146, undefined, 20); own('statue', side ? W - 112 : W - 22, side ? 328 : this.deskEnd + 166, undefined, 11);
      own('record', L.bar[0] + 69, L.bar[1] + 8, L.bar[1] + 37.2);
      if (this.has('neon')) { const x = side ? W - 40 : 22, y = side ? 34 : 38; this.places.neon = { x, y }; on(f); ob('#3a3244', x - 14, y - 19, 29, 20, '#54495f', '#29222f'); spell(r, NEON, x - 7, y - 14, { p: '#8a4a68', b: '#4c6a86', y: '#8a7544' }); }
      this.cabinet(side ? W - 124 : 24, side ? 262 : this.deskEnd + 150);
      this.grid();
      // places to spend a break: x, y, facing, sitting, and where to step on and off the couch
      const [bx, by] = L.bar;
      [[bx + 14, by + 52, 'back'], [bx + 38, by + 54, 'front'], [bx + 62, by + 52, 'back'], [rx + 39, ry + 40, 'front', 1, ry + 58], [rx + 73, ry + 40, 'front', 1, ry + 58], [rx + 20, ry + 84, 'right'], ...(side && this.season !== 'none' ? [] : [[rx + 93, ry + 82, 'left']])].forEach(s => this.spots.push(s));
      if (side) this.spots.push([W - 108, 80, 'back']);
      for (let i = 0; i < n; i++) this.spots.push([Math.round(gap * i + gap / 2), 74, 'back']);
      const b = this.table2; this.spots.push([b.x - 37, b.y + 24, 'right', 0, 0, 'pong'], [b.x + 37, b.y + 24, 'left', 0, 0, 'pong']);
      for (const [gx, gy] of this.greens.filter(q => q[1] !== 132 && q[1] !== this.deskEnd + 10).slice(0, 4)) { const s = gx > 40 ? [gx - 17, gy + 3, 'right'] : [gx + 17, gy + 3, 'left']; this.spots.push([...s, 0, 0, 'water']); }
      this.spots.push([this.game.x, this.game.y + 13, 'back', 0, 0, 'play']);
      const deco = this.tree ? [this.tree.x - 12, this.tree.y + 14] : this.gourds && this.season === 'halloween' ? [this.gourds[0][0] - 12, this.gourds[0][1] + 13] : null;
      if (deco) this.spots.push([...deco, 'back', 0, 0, 'season']);
      if (this.bowl) this.spots.push([this.bowl.x + 16, this.bowl.y + 1, 'left', 0, 0, 'feed']);
      (side ? [[W - 99, 247], [W - 73, 257], [W - 47, 247]] : [-45, -15, 15, 45].map((q, i) => [Math.round(W / 2) + q, this.deskEnd + (i % 2 ? 160 : 166)])).forEach(q => this.spots.push([...q, 'front', 0, 0, 'dance']));
      this.books = side ? [W - 108, 80] : null; this.snack = { x: rx + 47, y: ry + 66 };
      this.spots = this.spots.filter(s => s[3] || this.free(s[0], s[1]));
      this.near = this.spots.filter(s => !s[5] && Math.abs(s[0] - rx - 56) < 45 && s[1] > ry + 30 && s[1] < ry + 92); // close enough to reach the pizza
      this.den = [rx + 56, ry + 35, ry + 58]; // the cat's side of the couch
      const c = this.cat; c.path = []; if (c.x === null || (c.mode === 'nap' && c.den)) { c.den = true; c.x = this.den[0]; c.y = this.den[1]; } else { const q = this.cell(Math.min(c.x, W - 8), Math.min(c.y, H - this.foot)); c.x = q % this.gw * 8 + 4; c.y = Math.floor(q / this.gw) * 8 + 4; }
      for (const p of this.people.values()) p.spot = null;
    }

    thing(base, w, h, x, y, paint) { const c = canvas(w, h), g = c.getContext('2d'); this.pen = g; g.translate(-x, -y); paint(); this.things.push({ base, c, x, y }); }
    solid(x, y, w, h) { this.blocks.push([x, y, x + w, y + h]); }
    dim(x, y, rx, ry) { const g = this.floor.getContext('2d'); g.fillStyle = 'rgba(30,12,16,.32)'; for (let j = -ry; j <= ry; j++) { const w = Math.round(rx * Math.sqrt(1 - (j / (ry + .5)) ** 2)); g.fillRect(x - w, y + j, w * 2, 1); } }

    window(x, rand) {
      const r = (...a) => this.r(...a), city = [];
      for (let bx = 3; bx < 47;) { const w = Math.min(5 + Math.floor(rand() * 5), 49 - bx), h = 6 + Math.floor(rand() * 12), lit = []; for (let y = 44 - h; y < 41; y += 3) for (let q = bx + 1; q < bx + w - 1; q += 2) if (rand() < .5) lit.push([q, y, rand()]); city.push({ x: bx, w, h, lit }); bx += w; }
      const stars = Array.from({ length: 12 }, () => [4 + Math.floor(rand() * 43), 12 + Math.floor(rand() * 15)]);
      this.windows.push({ x, city, stars });
      this.ob('#dccdb2', x, 9, 52, 36, '#f4e9d2', '#a8977c');
      for (const [a, b] of [[-5, 1], [48, 54]]) { r('#8d4a52', x + a, 7, 9, 40); r('#a85c62', x + a + 1, 7, 2, 40); r('#743a44', x + b, 7, 2, 40); }
      r('#c9a35c', x - 8, 5, 68, 2); this.ob('#e8dcc2', x - 1, 44, 54, 4, '#fff4dc');
    }
    shelf(x, y, rand, free) {
      const paint = () => {
        this.ob('#8a583a', x, y, 40, 46, '#a87350', '#6a4029');
        for (let k = 0; k < 3; k++) {
          this.r('#3d2620', x + 3, y + 4 + k * 13, 34, 10);
          for (let b = x + 4; b < x + 34;) { const w = 2 + Math.floor(rand() * 3), h = 6 + Math.floor(rand() * 4); this.r(['#b4483f', '#3f6f9e', '#d6b25a', '#4c8a63', '#80538c', '#d9cdb4'][Math.floor(rand() * 6)], b, y + 14 + k * 13 - h, Math.min(w, x + 37 - b), h); b += w + (rand() < .12 ? 4 : 0); }
          this.r('#a87350', x + 3, y + 14 + k * 13, 34, 1);
        }
      };
      if (free) this.dim(x + 20, y + 45, 22, 3);
      this.thing(y + 46, 40, 46, x, y, paint); this.solid(x, y + 30, 40, 16);
    }
    rug(x, y, w, h) {
      if (!w) return;
      this.pen = this.floor.getContext('2d'); const r = (...a) => this.r(...a);
      r('#8a3f4b', x, y, w, h); r('#d3a35d', x + 3, y + 3, w - 6, h - 6); r('#8a3f4b', x + 6, y + 6, w - 12, h - 12);
      for (let i = x + 10; i < x + w - 12; i += 12) for (let j = y + 10; j < y + h - 10; j += 12) { r('#a1535c', i + 2, j, 2, 6); r('#a1535c', i, j + 2, 6, 2); }
      for (let j = y; j < y + h; j += 3) { r('#d9c79e', x - 2, j, 2, 1); r('#d9c79e', x + w, j, 2, 1); }
    }
    bar(x, y) {
      this.dim(x + 38, y + 38, 39, 4); this.solid(x, y + 8, 78, 30);
      this.thing(y + 37, 80, 60, x - 1, y - 22, () => {
        const ob = (...a) => this.ob(...a), r = (...a) => this.r(...a);
        ob('#7a4c33', x + 2, y + 10, 74, 27, '#94654a', '#5c3725'); ob('#d9c9ab', x, y, 78, 13, '#f3e7cd', '#b7a584');
        for (let i = 0; i < 3; i++) ob('#875640', x + 6 + i * 23, y + 17, 20, 16, '#9c6a4e');
        ob('#4b4f60', x + 8, y - 20, 20, 25, '#7a8096', '#33364a'); r('#d64f45', x + 12, y - 15, 2, 2); r('#8fe3b0', x + 16, y - 15, 6, 2); r('#22242f', x + 12, y - 8, 12, 9); r('#f3e7cd', x + 16, y - 4, 4, 4);
        ['#d64f45', '#f3e7cd', '#5b93c4'].forEach((c, i) => ob(c, x + 38 + i * 9, y - 2, 6, 7));
      });
      this.lamps.push([x + 24, y + 4, 62, 54, .7]);
    }
    table(x, y) {
      this.dim(x + 21, y + 22, 21, 4); this.solid(x, y + 6, 42, 15);
      this.thing(y + 21, 42, 22, x, y, () => { this.ob('#7a4c33', x + 1, y + 4, 40, 17, null, '#5c3725'); this.ob('#c08a5c', x, y, 42, 14, '#dcab7c', '#a06f45'); this.ob('#efe6d2', x + 5, y + 2, 11, 8, '#fff'); this.ob('#d64f45', x + 27, y + 2, 5, 6); });
      this.lamps.push([x + 22, y + 6, 100, 80, .85]);
    }
    pong(x, y) {
      this.table2 = { x, y }; this.dim(x, y + 32, 30, 4); this.solid(x - 27, y + 4, 54, 27);
      this.thing(y + 31, 58, 36, x - 29, y - 3, () => {
        const r = (...a) => this.r(...a);
        r('#2c3550', x - 24, y + 24, 3, 8); r('#2c3550', x + 21, y + 24, 3, 8); this.ob('#2f7d6b', x - 28, y, 56, 24, '#46a08b', '#235f51'); r('#f3f7f2', x - 26, y + 2, 52, 1); r('#f3f7f2', x - 26, y + 19, 52, 1); r('#f3f7f2', x - 26, y + 2, 1, 18); r('#f3f7f2', x + 25, y + 2, 1, 18); r('#cfe3da', x - 26, y + 10, 52, 1); r('#1f5246', x - 27, y + 21, 54, 2);
        r(INK, x - 1, y - 3, 3, 25); r('#e8eef0', x, y - 2, 1, 22);
      });
    }
    cabinet(x, y) { // the arcade machine
      this.game = { x, y }; this.dim(x, y, 13, 3); this.solid(x - 11, y - 9, 22, 10);
      this.thing(y, 28, 46, x - 14, y - 45, () => machine((...a) => this.r(...a), (...a) => this.ob(...a), x, y, this.has('gold')));
    }
    sofa(x, y) {
      this.dim(x + 42, y + 36, 43, 5); this.solid(x, y + 4, 84, 32);
      const ob = (...a) => this.ob(...a);
      this.thing(y + 20, 84, 38, x, y, () => { ob('#5f7f63', x + 2, y + 6, 80, 30, '#7d9f80', '#456048'); ob('#6d8e70', x + 8, y, 68, 18, '#92b394', '#52704f'); this.r('#456048', x + 41, y + 2, 1, 15); this.r('#6d8e70', x + 9, y + 18, 66, 9); this.r('#456048', x + 9, y + 27, 66, 1); });
      this.thing(y + 36, 84, 38, x, y, () => { ob('#5f7f63', x, y + 4, 10, 32, '#86a888', '#456048'); ob('#5f7f63', x + 74, y + 4, 10, 32, '#86a888', '#456048'); });
    }
    plant(x, y) {
      this.dim(x, y, 8, 2); this.solid(x - 6, y - 8, 12, 9); this.greens.push([x, y]);
      this.thing(y, 28, 40, x - 14, y - 36, () => {
        this.ob('#b5633f', x - 6, y - 11, 13, 11, '#d38259', '#8c4529'); this.r('#8c4529', x - 7, y - 11, 15, 2);
        for (const [dx, dy, h, c] of [[-8, -20, 10, '#2f6b48'], [-5, -28, 17, '#3d8558'], [-1, -33, 22, '#57a56c'], [3, -27, 16, '#3d8558'], [7, -20, 9, '#2f6b48']]) {
          for (let i = 0; i < h; i++) this.r(c, x + dx + Math.trunc((i - h) * dx * .02), y + dy + i, 4 - (i < 2) * 2 - (i > h - 4), 1);
          this.r('#7cc487', x + dx + 1, y + dy + 2, 1, h >> 1);
        }
      });
    }
    addDesk(i) {
      const { x, y } = this.desk(i), r = (...a) => this.r(...a), ob = (...a) => this.ob(...a);
      this.dim(x, y + 36, 33, 4); this.solid(x - 31, y, 62, 35);
      this.thing(y + 35, 64, 54, x - 32, y - 17, () => {
        ob('#7a4c33', x - 30, y + 18, 60, 17, null, '#5c3725'); ob('#875640', x - 27, y + 21, 15, 11, '#9c6a4e'); ob('#875640', x + 12, y + 21, 15, 11, '#9c6a4e'); r('#4a2c20', x - 10, y + 20, 20, 14);
        ob('#c08a5c', x - 31, y + 2, 62, 18, '#dcab7c', '#a06f45'); r('#b07c50', x - 24, y + 9, 44, 1);
        r(INK, x - 4, y + 5, 8, 4); ob('#4b4f60', x - 15, y - 15, 30, 21, '#6d7288', '#33364a');
        ob('#d8d2c8', x - 11, y + 10, 22, 6, '#f0ebe2'); r('#a8a196', x - 9, y + 12, 18, 1);
        r(INK, x + 20, y + 6, 7, 3); r('#c9a35c', x + 23, y - 4, 1, 10); ob('#b9a06a', x + 18, y - 10, 11, 7, '#d8c08a');
      });
    }
    /** The things on a desk, drawn once for each kind of job. */
    props(job, i) {
      const key = job === 'plain' ? 'plain' + i % 4 : job;
      this.kits = this.kits || new Map();
      if (this.kits.has(key)) return this.kits.get(key);
      const c = canvas(64, 58), g = c.getContext('2d'), was = this.pen; g.translate(32, 22); this.pen = g;
      const r = (...a) => this.r(...a), ob = (...a) => this.ob(...a);
      const sheet = (x, y, w = 11, h = 8) => { ob('#efe6d2', x, y, w, h, '#fff'); for (let j = 2; j < h - 2; j += 2) r('#a79c88', x + 2, y + j + 1, w - 4 - (j % 4 ? 0 : 2), 1); };
      const mug = (x, y, col) => { ob(col, x, y, 6, 6); r(INK, x + 6, y + 1, 1, 3); };
      const kit = {
        main() { // a finer desk: dark wood, a blue runner, a team board and a gold plate
          r('#7d4a2e', -30, 3, 60, 1); r('#8f5a3a', -30, 4, 60, 15); r('#a56c48', -30, 4, 60, 1); r('#2b5f92', -16, 4, 32, 15); r('#7cc8ff', -16, 4, 1, 15); r('#7cc8ff', 15, 4, 1, 15);
          ob('#d8d2c8', -11, 10, 22, 6, '#f0ebe2'); r('#a8a196', -9, 12, 18, 1); r(INK, 20, 6, 7, 3); r('#c9a35c', 23, 1, 1, 5);
          ob('#2b5f92', -31, -17, 15, 20, '#4f8fc7'); [['#f0c39c', '#b4552f'], ['#a56a45', '#2c2026'], ['#f7d6b8', '#d8ad58'], ['#dba274', '#5a3424']].forEach((q, j) => { const a = -29 + j % 2 * 6, b = -15 + (j >> 1) * 8; r(q[1], a, b, 5, 2); r(q[0], a, b + 2, 5, 3); });
          ob('#ffd36b', -8, 24, 16, 6, '#ffeeb4', '#c9963a'); r('#8a5a1c', -5, 26, 10, 1); mug(19, 11, '#7cc8ff');
        },
        audio() {
          ob('#33364a', -31, -14, 14, 24, '#575c78', '#22242f'); for (const [y, s] of [[-11, 6], [-3, 9]]) { const x = -24 - (s >> 1); r('#16171f', x + 1, y, s - 2, s); r('#16171f', x, y + 1, s, s - 2); r('#8d93a3', x + (s >> 1), y + (s >> 1), 2, 2); }
          r(INK, 14, 9, 13, 8); r('#e4572e', 15, 10, 11, 2); r('#c08a5c', 17, 12, 7, 6); r('#e4572e', 14, 12, 3, 5); r('#e4572e', 24, 12, 3, 5); r(INK, 13, 12, 1, 5); r(INK, 27, 12, 1, 5);
          ob('#fff', -30, 12, 17, 6); for (let j = 0; j < 5; j++) r(INK, -28 + j * 3, 13, 1, 3);
        },
        art() {
          [['#e4572e', -30], ['#5b93c4', -25], ['#f2b134', -20]].forEach(([q, x], j) => { ob('#d5e3ea', x, -3, 6, 8, '#fff'); r(q, x + 1, 0, 4, 4); r('#c9a35c', x + 2, -10 + j, 1, 7 - j); r(q, x + 2, -12 + j, 1, 2); });
          ob('#2a2d3d', -30, 7, 17, 11, '#575c78'); r('#f4efe4', -28, 9, 13, 7); r('#e4572e', -26, 13, 3, 2); r('#f2b134', -24, 11, 4, 2); r('#5b93c4', -21, 13, 4, 2); r('#fff', -14, 6, 1, 6);
          ob('#c08a5c', 14, 10, 14, 8, '#dcab7c'); ['#e4572e', '#f2b134', '#57a56c', '#5b93c4'].forEach((q, j) => r(q, 16 + j * 3, 12 + j % 2 * 2, 2, 2));
        },
        ui() {
          ['#ff8d7e', '#ffd36b', '#7fd08a', '#7cc8ff', '#c9adff'].forEach((q, j) => { r(INK, -31 + j * 3, -13 + j, 4, 17 - j); r(q, -30 + j * 3, -12 + j, 2, 15 - j); });
          ob('#fff', -30, 6, 17, 12); r('#5b93c4', -28, 8, 13, 2); r('#c5ced6', -28, 11, 5, 5); r('#c5ced6', -22, 11, 7, 2); r('#ff8d7e', -22, 14, 4, 2);
          ob('#ffd36b', 14, 10, 7, 7); ob('#ff9fd0', 21, 11, 7, 7);
        },
        design() {
          ob('#c08a5c', -31, -17, 16, 20, '#dcab7c'); [['#ffd36b', -29, -15], ['#ff9fd0', -23, -14], ['#7cc8ff', -29, -8], ['#7fd08a', -23, -7]].forEach(([q, x, y]) => { r(q, x, y, 5, 5); r('rgba(0,0,0,.3)', x + 1, y + 2, 3, 1); }); r('#7a4c33', -29, 3, 2, 3); r('#7a4c33', -20, 3, 2, 3);
          sheet(-29, 9, 14, 9);
          ob('#fff', 13, 11, 7, 7); r(INK, 15, 13); r(INK, 17, 15); ob('#e4572e', 21, 10, 7, 7); r('#fff', 24, 13);
        },
        dev() {
          r(INK, -25, 5, 5, 3); ob('#4b4f60', -31, -12, 16, 17, '#6d7288', '#33364a');
          r(INK, 13, 11, 15, 7); r('#575c78', 14, 11, 13, 5); r('#575c78', 14, 16, 4, 1); r('#575c78', 23, 16, 4, 1); r('#fff', 16, 12, 1, 3); r('#fff', 15, 13, 3, 1); r('#ff8d7e', 24, 12); r('#7fd08a', 23, 14);
          mug(-29, 11, '#e4572e'); sheet(-22, 9, 9, 9);
        },
        qa() {
          r(INK, -29, -9, 11, 14); r('#cfe8ee', -28, -8, 9, 12); r('#fff', -27, -7, 1, 9); ob('#c9a35c', -30, -11, 13, 4, '#ecc583'); r('#7a1f1a', -26, -2, 5, 4); r('#e4572e', -25, -2, 3, 4); r(INK, -24, -3, 1, 6); r(INK, -27, -1); r(INK, -21, -1); r(INK, -27, 1); r(INK, -21, 1);
          ob('#fff', -29, 7, 14, 11); for (let j = 0; j < 3; j++) { r(j < 2 ? '#2f8a57' : '#c5ced6', -27, 9 + j * 3, 2, 2); r('#98a0ac', -23, 9 + j * 3, 6, 1); }
          ob('#2f8a57', 14, 11, 6, 6, '#7fd08a'); ob('#b8322c', 21, 11, 6, 6, '#ff8d7e');
        },
        review() {
          for (let j = 0; j < 8; j++) ob(j % 3 === 1 ? '#fff' : '#efe6d2', -31 + (j * 5) % 3, 2 - j * 2, 14, 4);
          sheet(-29, 8, 14, 10); r('#e4572e', -26, 11, 7, 1); r('#e4572e', -20, 14, 4, 1);
          r(INK, 14, 8, 9, 9); r('#c9a35c', 15, 9, 7, 7); r('#d5efff', 16, 10, 5, 5); r('#fff', 17, 11, 2, 1); for (let j = 0; j < 5; j++) r(j ? '#7a4c33' : INK, 22 + j, 15 + (j >> 1), 2, 2);
        },
        write() {
          r('#efe6d2', -28, -10, 9, 8); r('#a79c88', -26, -8, 5, 1); r('#a79c88', -26, -6, 4, 1); ob('#3f8f86', -31, -4, 15, 10, '#6fc0b4', '#2b6660'); r(INK, -31, -4, 15, 2); for (let j = 0; j < 8; j++) r('#f3e7cd', -29 + j % 4 * 3, 1 + (j >> 2) * 2, 2, 1);
          sheet(-29, 9, 13, 9);
          ob('#80538c', 14, 13, 14, 5, '#a877b5'); ob('#d6b25a', 15, 9, 12, 5, '#f0d58a'); r('#fff', 24, 1, 2, 5); r('#dfe7ee', 23, 4, 2, 4);
        },
        chess() {
          ob('#7a4c33', -30, 7, 17, 11); for (let a = 0; a < 7; a++) for (let b = 0; b < 4; b++) r((a + b) % 2 ? '#8a5c3a' : '#f3e7cd', -29 + a * 2 + (a > 6 ? 0 : 0), 8 + b * 2, 2, 2); r('#fff', -26, 6, 2, 3); r(INK, -20, 9, 2, 3); r('#fff', -18, 5, 2, 3);
          r(INK, -28, -12, 9, 17); r('#fffaf0', -27, 1, 7, 3); r('#fffaf0', -26, -6, 5, 7); r('#fffaf0', -27, -9, 7, 3); r('#fffaf0', -24, -13, 1, 4); r('#fffaf0', -25, -12, 3, 1); r('#cfc6b4', -22, -6, 1, 7);
          ob('#c9a35c', 16, 7, 9, 3); r('#d5efff', 17, 10, 7, 6); r('#e8c264', 19, 11, 3, 1); r('#e8c264', 18, 14, 5, 2); ob('#c9a35c', 16, 15, 9, 3);
        },
        research() {
          r(INK, -29, -12, 12, 12); r('#5b93c4', -28, -11, 10, 10); r('#57a56c', -27, -9, 4, 3); r('#57a56c', -23, -5, 4, 3); r('#8fc4e8', -26, -11, 3, 1); r('#c9a35c', -24, 0, 2, 3); ob('#7a4c33', -28, 2, 10, 4);
          ob('#fff', -30, 9, 9, 8); ob('#fff', -22, 9, 9, 8); for (let j = 0; j < 3; j++) { r('#a79c88', -28, 11 + j * 2, 5, 1); r('#a79c88', -20, 11 + j * 2, 5, 1); }
          ob('#b4483f', 14, 13, 14, 5); ob('#3f6f9e', 15, 9, 12, 5);
        },
        plain() {
          sheet(-28, 6, 10, 8); const v = i % 4;
          if (v === 0) { ob('#b4483f', -28, -1, 9, 5); ob('#80538c', -27, -5, 8, 5); } else if (v === 1) { ob('#b5633f', -27, 0, 7, 5); r('#3d8558', -25, -6, 3, 6); r('#57a56c', -25, -6, 1, 6); } else if (v === 2) { ob('#3f6f9e', -28, -1, 9, 5); }
        },
      };
      kit[job]();
      this.pen = was; this.kits.set(key, c);
      return c;
    }
    second(x, y, p, t) { // the extra monitor on a programmer's desk
      this.r(p ? '#1f2744' : '#20232f', x, y, 12, 13); if (!p) return;
      const roll = Math.floor(t * 2); for (let i = 0; i < 5; i++) { const q = roll + i; this.r(['#9fe07c', '#84d4ee', '#f5d06c', '#f08aa0'][hash('b' + q) % 4], x + 1 + q % 2 * 2, y + 1 + i * 2, 3 + hash('l' + q) % 6, 1); }
    }

    // ------------------------------------------------------------ seasons
    xmas(x, y) {
      this.dim(x, y, 14, 3); this.solid(x - 10, y - 7, 20, 8); this.tree = { x, y };
      this.thing(y, 44, 60, x - 22, y - 56, () => {
        const r = (...a) => this.r(...a), ob = (...a) => this.ob(...a);
        ob('#6b4429', x - 3, y - 9, 6, 8); 
        for (const [top, h, w] of [[-52, 14, 9], [-42, 16, 13], [-30, 21, 17]]) for (let j = 0; j < h; j++) { const q = Math.round(2 + (w - 2) * j / (h - 1)); r(INK, x - q - 1, y + top + j, q * 2 + 2, 1); r('#2f6b48', x - q, y + top + j, q * 2, 1); r('#3d8558', x - q, y + top + j, q + 1 - (j % 3), 1); if (j % 4 === 1) r('#57a56c', x - q + 2, y + top + j, Math.max(1, q >> 1), 1); if (j === h - 1) r(INK, x - q, y + top + j + 1, q * 2, 1); }
        ob('#3f6f9e', x + 6, y - 6, 11, 7, '#6b9bc9'); r('#fff', x + 6 + 1, y - 4, 9, 2); r('#fff', x + 10, y - 6, 2, 6);
      });
      this.thing(y + .2, 14, 12, x - 18, y - 11, () => this.present(x - 17, y - 8)); this.things[this.things.length - 1].gift = true;
      this.lamps.push([x, y - 26, 50, 50, .75]);
    }
    present(x, y) { this.ob('#c8433a', x, y, 12, 9, '#ea6a5c'); this.r('#ffd36b', x + 5, y, 2, 8); this.r('#ffd36b', x + 3, y - 2, 2, 2); this.r('#ffd36b', x + 7, y - 2, 2, 2); }
    dish(x, y) { // the cat's bowl
      this.bowl = { x, y, food: this.bowl ? this.bowl.food : 0 }; this.dim(x, y, 7, 2); this.solid(x - 5, y - 4, 10, 5);
      this.thing(y, 16, 9, x - 8, y - 8, () => { this.ob('#3f6f9e', x - 7, y - 6, 14, 7, '#6b9bc9', '#2c5078'); this.r(INK, x - 5, y - 6, 10, 2); this.r('#fff', x - 1, y - 3, 2, 2); });
    }
    pumpkins(x, y) {
      this.dim(x, y, 15, 3); this.solid(x - 13, y - 7, 26, 8); this.gourds = [[x - 7, y, 8], [x + 8, y - 1, 6]];
      this.thing(y, 40, 26, x - 20, y - 22, () => { for (const [a, b, s] of this.gourds) { this.r(INK, a - s, b - s * 1.5 | 0, s * 2, s * 1.5 | 0); this.r('#e07b28', a - s + 1, (b - s * 1.5 | 0) + 1, s * 2 - 2, (s * 1.5 | 0) - 2); this.r('#f09a45', a - s + 2, (b - s * 1.5 | 0) + 1, 3, (s * 1.5 | 0) - 3); this.r('#3d8558', a - 1, (b - s * 1.5 | 0) - 3, 3, 3); } });
      this.lamps.push([x, y - 6, 34, 28, .6]);
    }
    festive(t) { // little lights, drawn after the room light so they glow
      const s = this.season, r = (...a) => this.r(...a);
      if (s === 'christmas') {
        const on = i => (Math.floor(t * 1.2) + i) % 4 !== 0; // slow twinkle
        for (let x = 6, i = 0; x < this.W - 4; x += 9, i++) { const y = 9 + Math.round(Math.sin((x % 54) / 54 * Math.PI) * 4); r('#24402f', x - 4, y - 1, 5, 1); r('#24402f', x + 1, y - 1, 4, 1); const c = BULBS[i % 5]; r(on(i) ? c : tone(c, .5), x, y, 2, 3); if (on(i)) r('rgba(255,255,255,.7)', x, y); }
        if (this.tree) { const { x, y } = this.tree; [[-3, -43], [4, -39], [-7, -32], [2, -31], [8, -27], [-11, -20], [-3, -21], [5, -18], [12, -14], [-8, -13], [1, -12]].forEach(([a, b], i) => { const c = BULBS[(i * 2) % 5]; r(on(i) ? c : tone(c, .55), x + a, y + b, 2, 2); });
          r('#ffe07a', x - 1, y - 58, 2, 7); r('#ffe07a', x - 3, y - 56, 6, 2); r('#ffe07a', x - 2, y - 54, 4, 2); r('#fff8d6', x - 1, y - 56, 2, 2); }
      } else if (s === 'halloween' && this.gourds) for (const [a, b, q] of this.gourds) { const y = b - q, c = Math.sin(t * 5 + a) > -.6 ? '#ffd36b' : '#f0a83c'; r(c, a - q / 2 - 1 | 0, y, 2, 2); r(c, a + q / 2 - 1 | 0, y, 2, 2); r(c, a - q / 2 | 0, y + 4, q, 1); }
    }

    // ------------------------------------------------------------ walking (shortest route on an 8-pixel grid)
    grid() {
      const w = this.gw = Math.floor(this.W / 8), h = this.gh = Math.floor((this.H - this.foot + 12) / 8);
      this.map = new Uint8Array(w * h);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const x = i * 8 + 4, y = j * 8 + 4;
        if (x < 7 || x > this.W - 7 || this.blocks.some(b => x > b[0] - 5 && x < b[2] + 5 && y > b[1] - 1 && y < b[3] + 3)) this.map[j * w + i] = 1;
      }
    }
    free(x, y) { const i = Math.floor(x / 8), j = Math.floor(y / 8); return i >= 0 && j >= 0 && i < this.gw && j < this.gh && !this.map[j * this.gw + i]; }
    cell(x, y) { // the nearest place to stand
      let best = 0, near = 1e9;
      for (let c = 0; c < this.map.length; c++) if (!this.map[c]) { const d = (c % this.gw * 8 + 4 - x) ** 2 + (Math.floor(c / this.gw) * 8 + 4 - y) ** 2; if (d < near) { near = d; best = c; } }
      return best;
    }
    route(x0, y0, x1, y1) {
      const w = this.gw, a = this.cell(x0, y0), b = this.cell(x1, y1), from = new Int32Array(this.map.length).fill(-1), q = [b];
      from[b] = b;
      for (let i = 0; i < q.length && from[a] < 0; i++) { const c = q[i], cx = c % w; for (const d of [1, -1, w, -w]) { const n = c + d; if (n < 0 || n >= from.length || from[n] >= 0 || this.map[n] || (d === 1 && cx === w - 1) || (d === -1 && cx === 0)) continue; from[n] = c; q.push(n); } }
      const pts = []; let c = a, dir = 0;
      if (from[a] < 0) return [{ x: x1, y: y1 }];
      while (c !== b) { const n = from[c]; if (n - c !== dir) { pts.push({ x: c % w * 8 + 4, y: Math.floor(c / w) * 8 + 4 }); dir = n - c; } c = n; }
      pts.push({ x: b % w * 8 + 4, y: Math.floor(b / w) * 8 + 4 }, { x: x1, y: y1 });
      return pts;
    }
    goal(p) {
      const d = this.desk(p.seat), seat = [d.x, d.y + 41, 'back', 2];
      if (this.roving(p)) { const q = this.people.get(p.errand.to), e = this.desk(q ? q.seat : p.seat); return [e.x + 20 * p.errand.side, e.y + 51]; }
      if (p.a.status !== 'idle') return seat;
      if (p.spot === null) {
        const used = new Set([...this.people.values()].map(q => q.spot)), open = this.spots.filter(s => !used.has(s));
        if (p.want && open.includes(p.want)) { p.spot = p.want; p.act = p.wish || p.want[5] || 'rest'; } else this.choose(p, open);
        p.want = p.wish = null; p.at = 0; p.last = p.act;
        if (p.spot && p.spot[5] === 'pong') this.invite = this.spots.find(s => s[5] === 'pong' && s !== p.spot && !used.has(s)) || null; // nobody plays alone
      }
      return p.spot || seat; // the lounge is full: rest at the desk
    }
    choose(p, open) { // something new each time, and the favourite more often
      const love = LOVES[jobOf(p.a)], all = [], calm = this.calm && this.calm.matches, taken = act => [...this.people.values()].some(q => q !== p && q.spot && q.act === act);
      const add = (s, act, n) => all.push([s, act, n * (act === love ? 2.5 : 1) * (act === p.last ? .12 : 1)]);
      for (const s of open) {
        if (s[5] === 'dance') continue;
        if (s[5] === 'feed') { if (this.catName && !this.bowl.food && !(performance.now() - this.fed < 150000)) add(s, 'feed', 1.2); continue; }
        if (s[5]) { add(s, s[5], s[5] === 'pong' ? .55 : 1); continue; }
        add(s, 'rest', s[3] ? .5 : .6); add(s, 'music', .3);
        if (s[3]) add(s, 'read', 1.1); else { add(s, 'stretch', .25); if (this.catName && !calm && !taken('tease')) add(s, 'tease', .25); }
      }
      let n = Math.random() * all.reduce((sum, q) => sum + q[2], 0); const got = all.find(q => (n -= q[2]) <= 0) || all[0];
      p.spot = got ? got[0] : undefined; p.act = got ? got[1] : 'rest'; p.keen = Math.random() < .75;
    }
    roving(p) { return Boolean(p.errand && p.errand.on); }
    settle(p) { p.errand = null; if (p.a.status !== 'idle') p.spot = null; const g = this.goal(p); p.x = g[0]; p.y = g[1]; p.path = []; p.roam = ACTS[p.act || 'rest'][0] + Math.random() * 16; p.hold = p.act === 'read'; }
    go(p, keep) { // keep = same destination, new route
      if (!this.W || p.x === null) return;
      const off = !p.path.length && p.spot && p.spot[3] ? [{ x: p.x, y: p.spot[4] }] : []; // step down in front of the couch first
      if (!keep) p.spot = null;
      if (this.calm && this.calm.matches) return this.settle(p);
      const g = this.goal(p), start = [p.x, off.length ? off[0].y : p.y]; let way = [];
      if (!keep && p.spot && p.act === 'read' && this.books) { way = this.route(...start, ...this.books); if (way.length) way[way.length - 1].take = true; start.splice(0, 2, ...this.books); } // fetch a book on the way
      p.path = [...off, ...way, ...this.route(...start, g[0], g[4] || g[1])]; if (g[4]) p.path.push({ x: g[0], y: g[1] });
      p.hold = Boolean(p.spot) && p.act === 'read' && !way.length; p.roam = ACTS[p.spot ? p.act : 'rest'][0] + Math.random() * (p.act === 'stretch' ? 5 : 16);
    }

    // ------------------------------------------------------------ one frame
    tick(dt) {
      const day = this.day, n = new Date();
      this.passed += day ? dt * 24 / (day * 60) : dt / 3600;
      this.hour = day ? (this.hour + dt * 24 / (day * 60)) % 24 : n.getHours() + n.getMinutes() / 60;
      const to = WEATHER[this.sky], ease = this.air ? Math.min(1, dt / 1.6) : 1;
      this.air = Object.fromEntries(Object.keys(to).map(k => [k, this.air ? this.air[k] + (to[k] - this.air[k]) * ease : to[k]]));
      this.flash = Math.max(0, this.flash - dt);
      if (this.sky === 'storm' && !this.calm.matches && (this.strike -= dt) <= 0) { this.strike = 7 + Math.random() * 12; this.flash = .32; } // one soft flash, never a strobe
      for (const p of this.people.values()) {
        if (p.party > 0 && (p.party -= dt) <= 0 && p.a.status === 'done') { p.a = { ...p.a, status: 'idle', task: '' }; if (!p.errand) this.go(p); this.talk(); }
        if (p.mood && (p.mood.t -= dt) <= 0) { p.mood = null; this.talk(); }
        if (p.cheer > 0) p.cheer -= dt;
        if (p.errand) this.run(p, dt);
        const left = WALK * (this.roving(p) || p.hurry ? 1.7 : 1) * Math.min(dt, .2);
        this.walk(p, left);
        if (!p.path.length && p.a.status !== 'idle') p.hurry = false;
        if (p.playing && !(this.resting(p) && p.spot[5] === 'play')) { this.dispatchEvent(new CustomEvent('arcade-score', { detail: { name: p.a.name, score: Math.round(p.playing * (8 + Math.random() * 14)) * 10 } })); p.playing = 0; }
        if (this.resting(p)) { if (!p.at) this.begin(p); p.at = (p.at || 0) + dt; }
        if (this.resting(p) && p.spot[5] === 'play') p.playing = (p.playing || 0) + dt;
        if (p.a.status === 'idle' && !p.errand && !p.path.length && p.x !== null && !this.calm.matches && !this.chatting(p) && (p.roam -= dt) <= 0) this.go(p);
      }
      if (this.news && (this.news.t -= dt) <= 0) { this.news = null; this.talk(); }
      this.litters(dt); this.sweep(dt); this.crawl(dt); this.happenings(dt);
      this.hush -= dt; if (this.quip && ((this.quip.t -= dt) <= 0 || (this.quip.p !== this.guest && !this.people.has(this.quip.p.a.id)) || this.quip.p.a.status === 'waiting')) this.quip = null;
      for (const p of this.people.values()) if (['working', 'thinking'].includes(p.a.status)) { p.hours = (p.hours || 0) + dt; if (!p.long && p.busyFrom && performance.now() - p.busyFrom > 600000) { p.long = true; this.quote(p, 'long'); } if (p.hours > 7200 && !p.tired) p.tired = this.quote(p, 'day'); }
      this.breaks(dt); this.prowl(dt);
      this.alarm = Math.max(0, this.alarm - dt);
      this.papers = this.papers.filter(q => (q.t += dt) < q.T);
      this.bits = this.bits.filter(b => (b.t -= dt) > 0);
      for (const b of this.bits) { b.vy = Math.min(38, b.vy + 150 * dt); b.vx *= 1 - 1.6 * dt; b.x += (b.vx + Math.sin(b.s + b.t * 6) * 8) * dt; b.y += b.vy * dt; }
      this.draw();
    }
    walk(o, left) {
      while (o.path.length && left > 0) {
        const t = o.path[0], dx = t.x - o.x, dy = t.y - o.y, d = Math.hypot(dx, dy);
        if (d <= left) { o.x = t.x; o.y = t.y; o.path.shift(); left -= d; if (t.take) o.hold = true; }
        else { o.x += dx / d * left; o.y += dy / d * left; o.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'back' : 'front'; if (Math.abs(dx) > .5) o.right = dx > 0; left = 0; }
      }
    }

    // ------------------------------------------------------------ surprises: a courier, a pigeon, a power cut, a birthday
    order() { // a courier brings the pizza
      this.guest = { a: { id: '', name: '', status: 'idle' }, look: { ...lookOf('courier-3'), shirt: '#d6453a' }, x: this.door.x, y: WALL + 8, dir: 'front', path: this.route(this.door.x, WALL + 8, this.snack.x + 9, this.snack.y + 40), box: true, t: 1.8 };
    }
    get asking() { return [...this.people.values()].some(p => p.a.status === 'waiting' || p.a.status === 'error'); }
    happenings(dt) {
      const calm = this.calm.matches, g = this.guest, all = [...this.people.values()];
      if (g) {
        if (g.path.length) this.walk(g, 46 * Math.min(dt, .2));
        else if (g.box) { g.dir = 'back'; if ((g.t -= dt) < 1.1) { g.box = false; this.pizza = PIZZA(); if (!this.quip) this.quip = { p: g, text: ['Pizza!', 'Six slices, still hot.', 'Who ordered this?'][Math.floor(Math.random() * 3)], t: 2.4 }; } }
        else if ((g.t -= dt) <= 0) { if (g.out) this.guest = null; else { g.out = true; g.t = 0; g.path = this.route(g.x, g.y, this.door.x, WALL + 8); } }
      }
      // birthdays: a cake all day, and one small party
      this.dayCheck = (this.dayCheck || 0) - dt;
      if (this.dayCheck <= 0) { this.dayCheck = 60; for (const p of all) p.cake = birthday(p.a.born); }
      const star = !calm && !this.asleep && all.find(p => p.cake && !this.partied.has(p.a.id));
      if (star && (this.cakeIn = (this.cakeIn === undefined ? 25 : this.cakeIn) - dt) <= 0 && !this.news && !this.asking) {
        this.partied.add(star.a.id); this.cakeIn = 40; const d = this.desk(star.seat); this.places.cake = { x: d.x - 20, y: d.y + 10 };
        this.celebrate('cake', star.a.name, `With us for ${star.cake} today. There is cake!`, `Happy birthday, ${star.a.name}!`); this.groove = 0;
      }
      if (calm || !all.length) { this.bird = null; this.cut = null; this.power = 1; return; }
      // about one surprise in each office day
      const f = this.fate = this.fate || { at: this.passed + 1.5 + Math.random() * 3, kind: Math.random() < .5 ? 'bird' : 'cut' };
      if (this.passed >= f.at && !this.bird && !this.cut && !this.asking) {
        const dark = this.hour >= 19 || this.hour < 5;
        if (f.kind === 'bird' ? this.hour > 6.5 && this.hour < 18.5 : dark) { this.surprise(f.kind); this.fate = { at: this.passed + 18 + Math.random() * 8, kind: f.kind === 'bird' ? 'cut' : 'bird' }; }
      }
      // the power: it fades, it never flashes, and it comes back at once when somebody needs you
      if (this.cut) { const c = this.cut; c.t -= dt; if (c.t < 18 && !c.said) { c.said = true; this.anyone('candle'); } if (c.t <= 0 || this.asking) { this.cut = null; this.hush = 0; this.anyone('light'); } }
      const to = this.cut ? 0 : 1; this.power += Math.sign(to - this.power) * Math.min(Math.abs(to - this.power), dt / 1.2);
      const b = this.bird; if (b) this.flutter(b, dt);
    }
    surprise(kind) { // 'bird', 'cut' or 'pizza'
      if (kind === 'cut') this.cut = { t: 24 };
      else if (kind === 'pizza') { if (!this.guest && !this.pizza) this.order(); }
      else if (this.windows.length) { const w = this.windows[Math.floor(Math.random() * this.windows.length)], x = w.x + 14; this.bird = { x, y: 34, home: [x, 34], mode: 'fly', hops: 3 + Math.floor(Math.random() * 2), age: 0, t: 0, right: true }; this.perch(this.bird); }
    }
    anyone(kind) { this.hush = 0; const free = [...this.people.values()].filter(p => p.x !== null && !p.path.length && p.a.status !== 'waiting' && !this.chatting(p)); if (free.length) this.quote(free[Math.floor(Math.random() * free.length)], kind); }
    fly2(b, x, y, last) { b.from = [b.x, b.y]; b.to = [x, y]; b.f = 0; b.T = Math.max(.7, Math.hypot(x - b.x, y - b.y) / 95); b.mode = 'fly'; b.right = x > b.x; b.last = last; }
    perch(b) { // somewhere on the floor, away from the cat and from people
      const c = this.cat; let best = null, far = -1;
      for (let i = 0; i < 14; i++) { const n = Math.floor(Math.random() * this.map.length); if (this.map[n]) continue; const x = n % this.gw * 8 + 4, y = Math.floor(n / this.gw) * 8 + 4, d = Math.min(140, c.x === null ? 140 : Math.hypot(x - c.x, y - c.y), ...[...this.people.values()].filter(p => p.x !== null).map(p => Math.hypot(x - p.x, y - p.y) * 3)); if (y > WALL + 20 && d > far) { far = d; best = [x, y]; } }
      if (best) this.fly2(b, ...best, false);
    }
    flutter(b, dt) {
      b.age += dt;
      if (b.mode === 'fly') {
        b.f = Math.min(1, b.f + dt / b.T); const u = b.f; b.x = b.from[0] + (b.to[0] - b.from[0]) * u; b.y = b.from[1] + (b.to[1] - b.from[1]) * u; b.up = Math.sin(u * Math.PI) * 26;
        if (u >= 1) { if (b.last) { this.bird = null; return; } b.mode = 'sit'; b.t = 0; b.up = 0; if (!b.seen) { b.seen = true; this.anyone('bird'); } }
        return;
      }
      b.t += dt; const c = this.cat, near = this.catName && c.x !== null && !c.den && Math.hypot(c.x - b.x, c.y - b.y) < 24;
      if (near || b.t > 14 || b.age > 70) { for (let i = 0; i < (near ? 5 : 0); i++) this.bits.push({ x: b.x, y: b.y - 6, vx: (Math.random() - .5) * 50, vy: -20 - Math.random() * 20, c: i % 2 ? '#cfd6e2' : '#8d93a3', t: .9 + Math.random() * .5, s: Math.random() * 6 }); if (--b.hops <= 0 || b.age > 70) this.fly2(b, ...b.home, true); else this.perch(b); }
    }
    drawBird(b, t) {
      const x = Math.round(b.x), up = Math.round(b.up || 0), y = Math.round(b.y) - up, s = b.right ? 1 : -1, r = (...a) => this.r(...a), px = (c, a, q, w = 1, h = 1) => r(c, s > 0 ? x + a : x - a - w + 1, y + q, w, h);
      if (b.mode === 'fly') {
        if (!b.last && b.f > .15) r('rgba(30,12,16,.25)', x - 3, Math.round(b.y), 7, 1); const w = Math.floor(t * 14) % 2;
        px(INK, -5, -7, 11, 5); px('#8d93a3', -4, -6, 9, 3); px(INK, 5, -10, 4, 5); px('#5f7fa8', 6, -9, 2, 3); px('#f2a03c', 9, -8, 2, 1); px(INK, -8, -6, 3, 3); px('#6d7288', -7, -5, 2, 1);
        if (w) { px(INK, -3, -14, 6, 8); px('#b9c0cf', -2, -13, 4, 7); } else { px(INK, -3, -4, 6, 5); px('#b9c0cf', -2, -4, 4, 4); } return;
      }
      const peck = t && t * 1.3 % 2 < .35 ? 3 : 0, bob = t && !peck ? Math.floor(t * 3) % 2 : 0; r('rgba(30,12,16,.3)', x - 4, y, 9, 1);
      px(INK, -5, -7, 10, 6); px('#8d93a3', -4, -6, 8, 4); px('#6d7288', -3, -5, 5, 2); px('#e0e5ee', -4, -3, 7, 1); px(INK, -7, -6, 2, 3); px('#e07a5f', -1, -1, 1, 1); px('#e07a5f', 1, -1, 1, 1);
      px(INK, 2 + bob, -11 + peck, 5, 6); px('#5f7fa8', 3 + bob, -10 + peck, 3, 4); px('#6fbf9a', 3 + bob, -7 + peck, 3, 1); px(INK, 5 + bob, -9 + peck); px('#f2a03c', 7 + bob, -8 + peck, 2, 1);
    }
    drawGuest(t) {
      const p = this.guest, x = Math.round(p.x), y = Math.round(p.y), f = p.path.length && t ? 1 + Math.floor(t * 7) % 2 : 0, r = (...a) => this.r(...a), ob = (...a) => this.ob(...a); r('rgba(30,12,16,.3)', x - 7, y - 2, 14, 3);
      this.g.drawImage(sprite(p.look, p.dir, f, false, '', false), x - 12, y - 28);
      const h = y - 25; ob('#d6453a', x - 7, h - 1, 14, 5, '#ff8d7e'); if (p.dir === 'front') { r(INK, x - 7, h + 4, 14, 2); r('#a8322a', x - 6, h + 4, 12, 1); r('#fff', x - 1, h, 3, 2); } else if (p.dir !== 'back') { const s = p.dir === 'left' ? -1 : 1; r(INK, x + (s < 0 ? -11 : 6), h + 2, 5, 3); r('#a8322a', x + (s < 0 ? -10 : 6), h + 3, 4, 1); }
      if (p.box && p.dir !== 'back') ob('#d9b98a', x - 9, y - 13, 19, 5, '#ecd3ab', '#a9855a'); else if (p.box) { r(INK, x - 10, y - 12, 2, 5); r(INK, x + 9, y - 12, 2, 5); r('#d9b98a', x - 9, y - 11, 1, 3); r('#d9b98a', x + 9, y - 11, 1, 3); }
    }
    get candles() { // where candles stand during a power cut
      const at = []; for (const p of this.people.values()) if (p.a.status !== 'idle' && !p.path.length) { const d = this.desk(p.seat); at.push([d.x + 13, d.y + 9]); }
      if (this.snack) at.push([this.snack.x + 1, this.snack.y + 2], [this.snack.x + 17, this.snack.y + 2]); if (this.game) at.push([this.game.x + 1, this.game.y - 45]); return at;
    }
    drawCakes(t) { // on the desk of whoever has a birthday
      for (const p of this.people.values()) if (p.cake) {
        const d = this.desk(p.seat), x = d.x - 21, y = d.y + 11, r = (...a) => this.r(...a), ob = (...a) => this.ob(...a);
        for (const [i, c] of [[0, '#e4572e'], [1, '#ffd36b'], [2, '#7cc8ff']]) { const s = t ? Math.round(Math.sin(t * .9 + i * 2)) : 0, a = d.x - 36 + i * 5 + s, b = d.y - 31 - [0, 7, 2][i]; for (let j = 0; j < 9; j++) r('#d8cdb8', Math.round(a + 2 + (d.x - 31 - a - 2) * j / 9), b + 9 + Math.round((d.y + 2 - b - 9) * j / 9), 1, 3); r(INK, a - 1, b + 1, 9, 7); r(INK, a + 1, b - 1, 5, 11); r(c, a, b + 1, 7, 6); r(c, a + 1, b, 5, 8); r('rgba(255,255,255,.7)', a + 1, b + 1, 2, 2); }
        ob('#ffb3d1', x - 8, y - 5, 17, 9, '#ffe3ee', '#d97aa3'); r('#fff', x - 7, y - 4, 15, 2); for (let i = 0; i < 4; i++) r('#fff', x - 6 + i * 4, y - 2, 2, 1 + i % 2); r('#8a4b32', x - 7, y + 1, 15, 1);
        for (let i = 0; i < 3; i++) { r(['#7cc8ff', '#ffd36b', '#7fd08a'][i], x - 4 + i * 4, y - 9, 1, 4); r('#ffb13c', x - 4 + i * 4, y - 11 - (t ? Math.floor(t * 5 + i) % 2 : 0), 1, 2); }
      }
    }

    // ------------------------------------------------------------ bugs: they come out of a failed test, and stay until it passes
    crawl(dt) {
      const c = this.cat, cat = this.catName && c.x !== null && !c.den;
      this.bugs = this.bugs.filter(b => {
        b.age += dt; if (!this.people.has(b.of) || b.age > 900) b.over = true;
        if (b.over) b.end = (b.end || 0) + dt;
        if (this.calm.matches) return !b.over;
        if (b.over && (b.end > 25 || (!this.catName && b.end > 4))) { this.puff(b); return false; }
        const near = cat ? Math.hypot(c.x - b.x, c.y - b.y) : 1e9;
        if (!b.over && near < 34 && b.flee <= 0 && c.path.length) { // run!
          let best = null, far = 0; for (let i = 0; i < 8; i++) { const n = Math.floor(Math.random() * this.map.length); if (this.map[n]) continue; const x = n % this.gw * 8 + 4, y = Math.floor(n / this.gw) * 8 + 4, d = Math.hypot(x - c.x, y - c.y) - Math.hypot(x - b.x, y - b.y) * .4; if (d > far) { far = d; best = [x, y]; } }
          if (best) b.path = this.route(b.x, b.y, ...best); b.flee = 1.6;
        }
        b.flee -= dt;
        if (b.path.length) { this.walk(b, (b.over ? 9 : b.flee > 0 ? 115 : 20) * Math.min(dt, .2)); b.rest = 1 + Math.random() * 3; }
        else if (!this.free(b.x, b.y)) { const i = this.cell(b.x, b.y); b.x = i % this.gw * 8 + 4; b.y = Math.floor(i / this.gw) * 8 + 4; }
        else if ((b.rest -= dt) <= 0) for (let i = 0; i < 12; i++) { const x = b.x + (Math.random() - .5) * 130, y = b.y + (Math.random() - .5) * 90; if (this.free(x, y)) { b.path = this.route(b.x, b.y, x, y); break; } }
        return true;
      });
    }
    puff(b) { for (let i = 0; i < 14; i++) { const a = Math.random() * 6.28, v = 14 + Math.random() * 26; this.bits.push({ x: b.x, y: b.y - 3, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 14, c: ['#fff8ea', '#d8cdb8', '#ff8d7e'][i % 3], t: .5 + Math.random() * .4, s: 0 }); } }
    get prey() { // the bug the cat is after: a beaten one first, otherwise only now and then
      const c = this.cat, by = (a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y);
      return this.bugs.filter(b => b.over).sort(by)[0] || (c.hunt > 0 && this.bugs.slice().sort(by)[0]) || (this.bird && this.bird.mode === 'sit' && this.bird.t > 2.2 && this.bird) || null;
    }
    drawBug(b, t) {
      const x = Math.round(b.x), y = Math.round(b.y), go = b.path.length, f = go ? Math.floor(t * (b.flee > 0 ? 18 : 9)) % 2 : 0, s = b.right ? 1 : -1, r = (...a) => this.r(...a);
      r('rgba(30,12,16,.3)', x - 5, y, 11, 1); for (const i of [-3, 0, 3]) { r(INK, x + i + (f ? 1 : 0), y - 1, 1, 2); r(INK, x + i + (f ? 0 : 1), y - 7, 1, 1); }
      r(INK, x - 5, y - 6, 11, 6); r(b.over ? '#8d93a3' : '#d6453a', x - 4, y - 5, 9, 4); r(b.over ? '#b9c0cf' : '#ff8d7e', x - 3, y - 5, 5, 1); r(INK, x, y - 5, 1, 4); r(INK, x - 3, y - 3); r(INK, x + 3, y - 4);
      r(INK, x + s * 5 - (s < 0 ? 1 : 0), y - 5, 2, 4); r('#fff', x + s * 5, y - 4); r(INK, x + s * 7, y - 7 + f, 1, 2);
    }

    // ------------------------------------------------------------ desks that fill up, and the night robot
    litter(id) { return this.mess[id] = this.mess[id] || { n: 0, balls: 0, w: 0 }; } // n: cups, notes and paper so far
    litters(dt) {
      for (const p of this.people.values()) if (['working', 'thinking'].includes(p.a.status) && !p.path.length) { const m = this.litter(p.a.id); if (m.n < 12 && (m.w += dt) > 75) { m.w = 0; m.n++; } }
    }
    messy(p) { const m = this.mess[p.a.id]; return m && m.n + m.balls > 0 ? m : null; }
    sweep(dt) {
      if (!this.late()) this.swept = false;
      const all = [...this.people.values()], q = this.robot;
      if (this.calm.matches) { if (this.late() && !this.swept) { this.swept = true; for (const p of all) { const m = this.messy(p); if (m) m.n = m.balls = 0; } } this.robot = null; return; }
      if (!q) {
        if (!this.late() || this.swept || !all.some(p => this.messy(p))) return;
        this.swept = true; const c = this.cat; this.robot = { x: this.door.x, y: WALL + 8, path: [], wait: 1, todo: all.filter(p => this.messy(p)).sort((a, b) => a.seat - b.seat).map(p => p.a.id), rider: Boolean(this.catName) && Math.random() < .5, right: false };
        if (this.robot.rider) { this.robot.wait = 9; if (!c.den) c.path = []; }
        return;
      }
      if (q.rider && !q.on) { if ((q.wait -= dt) <= 0) q.rider = false; return; } // wait for the cat to hop on
      if (!q.on && (q.wait -= dt) > 0) return;
      if (q.path.length) { this.walk(q, 38 * Math.min(dt, .2)); return; }
      const p = q.at && this.people.get(q.at), m = p && this.messy(p);
      if (m) { if ((q.beat = (q.beat || 0) - dt) <= 0) { q.beat = .4; if (m.balls) m.balls--; else m.n--; } return; }
      q.at = q.todo.shift();
      if (q.at) { const w = this.people.get(q.at); if (!w) return; const d = this.desk(w.seat); q.path = this.route(q.x, q.y, d.x + 40, d.y + 47); return; }
      if (q.home) { this.robot = null; return; }
      q.home = true; if (q.on) { const c = this.cat, i = this.cell(q.x, q.y); c.x = i % this.gw * 8 + 4; c.y = Math.floor(i / this.gw) * 8 + 4; c.mode = 'sit'; c.t = 5; q.on = q.rider = false; }
      q.path = this.route(q.x, q.y, this.door.x, WALL + 8);
    }
    drawMess(p, d, floor) {
      const m = this.messy(p); if (!m) return; const { x, y } = d, h = hash(p.a.id), r = (...a) => this.r(...a), ob = (...a) => this.ob(...a), n = [0, 0, 0]; // notes, cups, paper
      for (let i = 0; i < m.n; i++) n[[0, 1, 2, 0, 2, 1, 0, 2, 2, 1, 0, 2][i]]++;
      if (floor) {
        for (let i = 0; i < n[2]; i++) { const s = (h >> i) % 3 - 1; ob(i % 2 ? '#fff' : '#efe6d2', x - 45 + s, y + 33 - i * 3, 12, 4); } if (n[2]) r('#a79c88', x - 42 + ((h >> (n[2] - 1)) % 3 - 1), y + 34 - (n[2] - 1) * 3, 5, 1);
        [[36, 41], [28, 47], [-31, 45], [43, 36]].slice(0, m.balls).forEach(([a, b]) => { r(INK, x + a - 2, y + b - 4, 5, 5); r('#fff8ea', x + a - 1, y + b - 4, 3, 5); r('#fff8ea', x + a - 2, y + b - 3, 5, 3); r('#b9ac93', x + a, y + b - 2, 2, 1); r('#b9ac93', x + a - 1, y + b, 2, 1); });
        return;
      }
      const inks = ['#ffe27a', '#ff9fd0', '#8fdcf5', '#a8e6a0']; [[13, -14], [-24, 23], [17, 24], [-18, -7]].slice(0, n[0]).forEach(([a, b], i) => { const c = inks[(h + i) % 4]; r('rgba(30,12,16,.35)', x + a, y + b + 1, 6, 6); r(c, x + a, y + b, 6, 6); r('rgba(60,40,20,.45)', x + a + 1, y + b + 2, 4, 1); r('rgba(60,40,20,.45)', x + a + 1, y + b + 4, 2, 1); });
      [[-20, 3], [15, 3], [25, 11]].slice(0, n[1]).forEach(([a, b], i) => { r(INK, x + a - 1, y + b - 1, 7, 9); r('#fff8ea', x + a, y + b, 5, 7); r(['#7a4c33', '#b4483f', '#3f6f9e'][(h + i) % 3], x + a, y + b + 2, 5, 3); r('#d8cdb8', x + a + 4, y + b, 1, 7); });
    }
    drawRobot(t) {
      const q = this.robot, x = Math.round(q.x), y = Math.round(q.y), r = (...a) => this.r(...a), blink = Math.floor(t * 3) % 2; r('rgba(30,12,16,.3)', x - 9, y - 1, 18, 3);
      this.ob('#cfd6e2', x - 9, y - 7, 18, 7, '#f4f7fb', '#8d93a3'); r('#7cc8ff', x - 7, y - 4, 14, 1); this.ob('#e7ecf4', x - 6, y - 10, 12, 4, '#fff'); r(INK, x - 4, y - 2, 3, 2); r(INK, x + 2, y - 2, 3, 2);
      if (!q.on) { r(INK, x, y - 14, 1, 4); r(blink ? '#6fe39a' : '#2f8a57', x - 1, y - 15, 3, 2); }
      if (!q.path.length && q.at) for (let i = 0; i < 3; i++) r('#d8cdb8', x - 14 + (Math.floor(t * 12) + i * 4) % 6, y - 3 + i % 3, 1, 1);
    }

    // ------------------------------------------------------------ break time
    resting(p) { return p.x !== null && p.a.status === 'idle' && !p.errand && !p.path.length && Boolean(p.spot); }
    get gamer() { return [...this.people.values()].find(p => this.resting(p) && p.spot[5] === 'play') || null; }
    late() { return this.hour >= 22 || this.hour < 6; }
    dozing(p) { return this.late() && this.resting(p) && Boolean(p.spot[3]) && !this.chatting(p) && !(p.cheer > 0); }
    chatting(p) { return Boolean(this.chat && (this.chat.a === p || this.chat.b === p)); }
    get match() { const two = [...this.people.values()].filter(p => this.resting(p) && p.spot[5] === 'pong'); return two.length === 2 ? two.sort((a, b) => a.x - b.x) : null; }
    get teaser() { return [...this.people.values()].find(p => this.resting(p) && p.act === 'tease' && !this.chatting(p)) || null; }
    begin(p) { // they arrived
      if (p.act === 'stretch') { const q = [...this.people.values()].filter(q => q !== p && this.resting(q) && q.act === 'rest' && !q.spot[3] && !this.chatting(q) && Math.hypot(q.x - p.x, q.y - p.y) < 110)[0]; if (q) { q.act = q.last = 'stretch'; q.at = .01; q.roam = p.roam; } } // stretching is catching
      if (p.act === 'snack') this.slice(p);
      if (p.a.id === this.selected) this.talk();
    }
    slice(p) { const z = this.pizza; if (!z || !z.left || z.ate.has(p)) { p.act = 'rest'; return; } z.left--; z.ate.add(p); p.act = p.last = 'snack'; p.at = .01; p.roam = 9 + Math.random() * 4; if (p.a.id === this.selected) this.talk(); }
    together(dt, free) { // the pizza and the dance break
      const calm = this.calm.matches, h = this.hour, meal = h >= 12 && h < 13.5 ? 'lunch' : h >= 19 && h < 20.5 ? 'dinner' : '', easy = free.filter(p => LOOSE.includes(p.act) && !p.spot[5] && !this.chatting(p) && !this.dozing(p));
      if (!meal) this.meal = '';
      else if (this.meal !== meal && free.length) { this.meal = meal; if (calm) this.pizza = PIZZA(); else if (!this.guest) this.order(); }
      const z = this.pizza;
      if (z) {
        for (const p of easy) if (z.left && !z.ate.has(p) && this.near.includes(p.spot)) this.slice(p);
        if (!calm && z.left && (z.call -= dt) <= 0) {
          z.call = 1.6; const used = new Set([...this.people.values()].map(q => q.spot)), s = this.near.find(s => !used.has(s)), p = easy.find(p => !z.ate.has(p) && p.act !== 'snack');
          if (s && p) { p.want = s; p.wish = 'snack'; this.go(p); }
        }
        if ((z.t -= dt) <= 0 || (!z.left && !free.some(p => p.act === 'snack'))) { this.pizza = null; if (calm) for (const p of free) if (p.act === 'snack') p.act = 'rest'; }
      }
      const d = this.dance;
      if (d) {
        const on = free.filter(p => p.act === 'dance'); if (on.length) d.t -= dt; else d.wait -= dt;
        if (d.t <= 0 || d.wait <= 0) { this.dance = null; this.groove = (150 + Math.random() * 150) * (this.has('record') ? .6 : 1); for (const p of this.people.values()) if (p.act === 'dance' && p.spot && p.a.status === 'idle' && !p.errand) this.go(p); }
      } else if (!calm && !z && !this.late() && (this.groove -= dt) <= 0) {
        const floor = this.spots.filter(s => s[5] === 'dance'), who = easy.sort(() => Math.random() - .5).slice(0, Math.min(4, floor.length)); this.groove = 12;
        if (who.length > 1) { this.dance = { t: this.has('record') ? 20 : 13, wait: 25 }; who.forEach((p, i) => { p.want = floor[i]; p.wish = 'dance'; this.go(p); }); }
      }
      for (const p of free) if (p.act === 'feed' && this.bowl && p.at > 3 && p.at < 4 && !this.bowl.food) { this.bowl.food = 1; this.fed = performance.now(); }
    }
    breaks(dt) {
      this.together(dt, [...this.people.values()].filter(p => this.resting(p)));
      const free = [...this.people.values()].filter(p => this.resting(p));
      if (this.invite && !this.calm.matches) { // find a partner for table tennis
        const s = this.invite, q = free.filter(p => !p.spot[5] && LOOSE.includes(p.act) && !this.chatting(p) && !this.dozing(p)).sort((a, b) => Math.hypot(a.x - s[0], a.y - s[1]) - Math.hypot(b.x - s[0], b.y - s[1]))[0];
        if (q) { q.want = s; this.invite = null; this.go(q); }
      }
      const c = this.chat;
      if (c) {
        if (!this.resting(c.a) || !this.resting(c.b)) this.chat = null;
        else if ((c.t -= dt) <= 0) { if (c.line === 0) { c.line = 1; c.t = 2.8; } else { this.chat = null; this.quiet = 9 + Math.random() * 12; } }
      } else if ((this.quiet -= dt) <= 0) {
        this.quiet = 4;
        const pairs = []; for (const a of free) for (const b of free) if (a !== b && [a, b].every(q => !q.spot[5] && ['rest', 'read', 'snack'].includes(q.act)) && Math.hypot(a.x - b.x, a.y - b.y) < 72) pairs.push([a, b]);
        const pair = pairs[Math.floor(Math.random() * pairs.length)];
        if (pair) {
          const cat = this.catName, pool = [...CHATS, ...(cat ? [...CAT_CHATS, ...CAT_CHATS] : []), ...SKY_CHATS[this.sky], ...SKY_CHATS[this.sky], ...(this.late() ? [...NIGHT_CHATS, ...NIGHT_CHATS] : []), ...(this.season === 'christmas' && cat ? XMAS_CHATS : [])].filter(q => q !== this.lastChat);
          const words = this.lastChat = pool[Math.floor(Math.random() * pool.length)];
          this.chat = { a: pair[0], b: pair[1], words: words.map(w => w.replace('@', cat)), line: 0, t: 2.6 };
        }
      }
    }

    // ------------------------------------------------------------ the cat
    get catName() { const v = this.getAttribute('cat'); return v === null ? 'Kylf' : v === 'none' ? '' : v; }
    onCat(e) { const c = this.cat; if (!this.W || !this.catName || c.x === null) return false; const b = this.cv.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * this.W, y = (e.clientY - b.top) / b.height * this.H; return Math.abs(x - c.x) < 11 && y > c.y - 15 && y < c.y + 3; }
    onGame(e) { const q = this.game; if (!this.W || !q) return false; const b = this.cv.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * this.W, y = (e.clientY - b.top) / b.height * this.H; return Math.abs(x - q.x) < 13 && y > q.y - 45 && y < q.y - 4; }
    onBoard(e) { const q = this.board; if (!this.W || !q) return false; const b = this.cv.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * this.W, y = (e.clientY - b.top) / b.height * this.H; return x > q.x && x < q.x + q.w && y > q.y && y < q.y + q.h; }
    pet() {
      const c = this.cat; c.love = 3; c.path = c.den ? c.path : []; if (!c.den) { c.mode = 'sit'; } c.t = Math.max(c.t, 6);
      for (let i = 0; i < 5; i++) this.hearts.push({ x: c.x - 8 + i * 4, y: c.y - 12, t: 1.5 + i * .12, s: i });
      if (this.sound && this.ctx && this.ctx.state === 'running') { const o = this.ctx.createOscillator(), g = this.ctx.createGain(), t = this.ctx.currentTime; o.type = 'triangle'; o.frequency.setValueAtTime(560, t); o.frequency.linearRampToValueAtTime(860, t + .12); o.frequency.linearRampToValueAtTime(500, t + .38); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.09, t + .04); g.gain.linearRampToValueAtTime(0, t + .4); o.connect(g).connect(this.ctx.destination); o.start(t); o.stop(t + .42); }
      this.dispatchEvent(new CustomEvent('cat-pet', { bubbles: true }));
    }
    prowl(dt) {
      const c = this.cat; this.hearts = this.hearts.filter(h => (h.t -= dt) > 0); if (c.love > 0) c.love -= dt;
      if (!this.catName || !this.W || c.x === null || this.calm.matches) return;
      const bot = this.robot; if (bot && bot.on) { if (this.alarm > 1.9) { bot.on = bot.rider = false; const i = this.cell(c.x, c.y); c.x = i % this.gw * 8 + 4; c.y = Math.floor(i / this.gw) * 8 + 4; } else { c.x = bot.x; c.y = bot.y; c.mode = 'sit'; c.t = 6; return; } }
      if (this.alarm > 1.9 && !c.path.length) { c.t = 0; c.fast = true; c.fright = true; } // that noise!
      const go = (x, y, mode, fast) => { const from = c.den ? [{ x: c.x, y: this.den[2] }] : []; c.path = [...from, ...this.route(c.x, from.length ? this.den[2] : c.y, x, y)]; c.exit = from[0] || null; c.next = mode; c.toDen = c.den = false; c.fast = fast; };
      if (this.bugs.length) { c.hunt = (c.hunt === undefined ? -3 : c.hunt) - dt; if (c.hunt < -26) c.hunt = 7; } else c.hunt = -12;
      const prey = !c.fright && c.love <= 0 && !(c.exit && c.path[0] === c.exit) && this.prey;
      if (prey) {
        if (prey.over && !c.den && Math.hypot(prey.x - c.x, prey.y - c.y) < 11) { this.bugs.splice(this.bugs.indexOf(prey), 1); this.puff(prey); c.path = []; c.fast = false; c.mode = 'sit'; c.t = 7; if (!this.bugs.some(b => b.over)) { this.hearts.push({ x: c.x, y: c.y - 12, t: 1.6, s: 1 }); } return; }
        if ((c.aim = (c.aim || 0) - dt) <= 0) { c.aim = .45; go(prey.x, prey.y, 'sit', true); }
      }
      if (c.path.length) { this.walk(c, (c.fast ? 95 : 30) * Math.min(dt, .2)); if (!c.path.length) { c.fast = false; c.mode = c.next; c.den = c.next === 'nap' && c.toDen; c.t = c.next === 'nap' ? 30 + Math.random() * 35 : 9 + Math.random() * 13; } return; }
      const send = (x, y, mode, fast, den) => { const from = c.den ? [{ x: c.x, y: this.den[2] }] : []; c.path = [...from, ...this.route(c.x, from.length ? this.den[2] : c.y, x, den ? this.den[2] : y)]; if (den) c.path.push({ x, y }); c.next = mode; c.toDen = Boolean(den); c.den = false; c.fast = Boolean(fast); };
      if (!c.fright && c.love <= 0) { // toys first, then dinner
        if (bot && bot.rider) { if (Math.hypot(c.x - bot.x, c.y - bot.y) < 4) { bot.on = true; return; } return send(bot.x, bot.y, 'sit', true); }
        const q = this.teaser, b = this.bowl;
        if (q && q.keen) { const s = [-1, 1].find(s => this.free(q.x + s * 19, q.y + 2)); if (s) { if (Math.hypot(c.x - q.x - s * 19, c.y - q.y - 2) > 3) send(q.x + s * 19, q.y + 2, 'swat', true); else c.mode = 'swat'; return; } }
        if (b && b.food > 0) { if (Math.hypot(c.x - b.x + 16, c.y - b.y) > 3) send(b.x - 16, b.y, 'eat', true); else { c.mode = 'eat'; if ((b.food -= dt / 10) <= 0) { b.food = 0; c.mode = 'sit'; c.t = 7; this.hearts.push({ x: c.x, y: c.y - 12, t: 1.6, s: 1 }); } } return; }
      }
      if (c.mode === 'swat' || c.mode === 'eat') { c.mode = 'sit'; c.t = Math.min(c.t, 6); }
      if ((c.t -= dt) > 0) return;
      const spots = [], now = performance.now(), sun = this.hour > 8 && this.hour < 17 && ['clear', 'cloudy'].includes(this.sky);
      const hard = [...this.people.values()].filter(p => p.busyFrom && now - p.busyFrom > 45000 && !p.path.length && !p.errand).sort((a, b) => a.busyFrom - b.busyFrom)[0];
      const add = (n, x, y, mode, den) => { for (let i = 0; i < n; i++) spots.push({ x, y, mode, den }); };
      if (!c.den) add(this.late() ? 5 : 3, this.den[0], this.den[1], 'nap', true);
      if (hard && !c.fright) { const d = this.desk(hard.seat); add(6, d.x + 27, d.y + 52, 'sit'); }
      if (sun && this.windows.length) { const w = this.windows[Math.floor(Math.random() * this.windows.length)]; if (this.free(w.x + 26, 70)) add(3, w.x + 26, 70, 'nap'); }
      if (this.tree) add(2, this.tree.x - 24, this.tree.y + 3, 'sit');
      const i = Math.floor(Math.random() * this.map.length); if (!this.map[i]) add(2, i % this.gw * 8 + 4, Math.floor(i / this.gw) * 8 + 4, 'sit');
      const to = spots[Math.floor(Math.random() * spots.length)]; c.fright = false; if (!to) { c.t = 2; return; }
      send(to.x, to.y, to.mode, c.fast, to.den);
    }
    drawCat(t) {
      const c = this.cat, x = Math.round(c.x), moving = c.path.length > 0, f = Math.floor(t * (c.fast ? 12 : 6)) % 2, act = !moving && ['swat', 'eat'].includes(c.mode) && c.love <= 0 ? c.mode : '', leap = act === 'swat' ? Math.max(0, Math.sin(t * 4.4)) : 0, y = Math.round(c.y), q = act === 'swat' && this.teaser;
      const pose = act === 'eat' ? 'eat' : act ? (leap > .15 ? 'swat' : 'sit') : moving ? (f ? 'trot' : 'walk') : c.mode === 'nap' ? (c.love > 0 ? 'nap' : Math.floor(t * .8) % 2 ? 'nap' : 'breathe') : c.love > 0 || t % 3.7 < .16 ? 'blink' : 'sit';
      const s = catSprite(pose, moving ? c.right : pose === 'swat' && q ? q.x > c.x : pose === 'eat');
      const ride = this.robot && this.robot.on ? 9 : 0;
      if (!c.den && !ride) { this.g.fillStyle = 'rgba(30,12,16,.3)'; this.g.fillRect(x - (moving ? 7 : 6), y - 1, moving ? 14 : 13, 2); }
      const left = x - (s.width >> 1), top = y - s.height + 1 - Math.round(leap * 7) - ride; this.g.drawImage(s, left, top);
      const hat = this.has('hat') && HATS[this.prog.hat]; if (hat && hat.length) { const [a, b] = SCALP[pose], flipped = moving ? c.right : pose === 'swat' && q ? q.x > c.x : pose === 'eat', was = this.pen; this.pen = this.g; spell((...z) => this.r(...z), hat, left + (flipped ? s.width - 1 - a : a) - (hat[0].length >> 1), top + b - hat.length, HAT_INK); this.pen = was; }
    }
    playful(t) { // the ball, watering cans, hearts and sleepy z's, drawn after the light
      const two = this.match, r = (...a) => this.r(...a);
      if (two && t) {
        const b = this.table2, beat = t * 1.15, f = beat % 1, back = Math.floor(beat) % 2, u = back ? 1 - f : f, hop = Math.abs(Math.sin((f < .55 ? f / .55 * .5 + .5 : (f - .55) / .45) * Math.PI));
        r('#fff', Math.round(b.x - 27 + u * 54), Math.round(b.y + 9 + Math.sin(Math.floor(beat) * 2.4) * 5 * f - hop * 11), 2, 2);
        for (const [p, s, hit] of [[two[0], 1, back ? f > .82 : f < .18], [two[1], -1, back ? f < .18 : f > .82]]) { const px = Math.round(p.x + s * (hit ? 9 : 7)), py = Math.round(p.y - (hit ? 15 : 11)); r(INK, px - 2, py - 3, 5, 6); r(s > 0 ? '#e4572e' : '#3f6f9e', px - 1, py - 2, 3, 4); r('#c9a35c', px, py + 3, 1, 2); }
      }
      if (this.game && this.power > .5) { // the machine's screen and sign glow
        const { x, y } = this.game, u = t * 1.4, on = Math.floor(t * 2) % 2;
        r('#141030', x - 8, y - 32, 16, 13); for (let i = 0; i < 6; i++) r('#8a86c8', x - 8 + (((i * 5 - Math.floor(t * 6)) % 16) + 16) % 16, y - 31 + i * 7 % 12);
        const cx = x - 1 + Math.round(Math.sin(u) * 4), cy = y - 25 + Math.round(Math.cos(u * .7) * 3); r('#a99cf0', cx - 2, cy + 1, 5, 1); r('#2c2a36', cx - 1, cy - 1, 3, 2); r('#e6f06a', cx - 1, cy); r('#e6f06a', cx + 1, cy);
        const j = Math.floor(t * 5) % 22; if (j < 15) r('#c9a35c', x + 6 - j, y - 29 + j % 3, 2, 2); if (on) r('#ff6fb0', cx + 4, cy);
        r(on ? '#ffd36b' : '#ff9fd0', x - 10, y - 43, 20, 1); r(on ? '#ff9fd0' : '#ffd36b', x - 10, y - 37, 20, 1); // a cat face on the sign
        r('#e6f06a', x - 3, y - 41, 2, 2); r('#e6f06a', x + 2, y - 41, 2, 2); r('#ff9fb0', x, y - 39); for (const s of [-1, 1]) { r('#8f8ca3', x + (s < 0 ? -7 : 5), y - 40, 3, 1); r('#8f8ca3', x + (s < 0 ? -7 : 5), y - 38, 3, 1); }
      }
      for (const p of this.people.values()) {
        if (this.resting(p) && p.spot[5] === 'play' && !this.chatting(p)) { const tap = Math.floor(t * 6 + p.look.seed) % 2, x = Math.round(p.x), y = Math.round(p.y); r(p.look.skin, x - 7, y - 16 - tap, 3, 2); r(p.look.skin, x + 5, y - 17 + tap, 3, 2); }
        if (this.resting(p) && p.spot[5] === 'water' && !this.chatting(p)) {
          const s = p.spot[2] === 'right' ? 1 : -1, x = Math.round(p.x) + s * 8, y = Math.round(p.y) - 12, pour = (t + p.look.seed) % 5 < 2.6;
          this.ob('#5b93c4', x - 3, y - 1, 7, 6, '#8fc0e4'); r(INK, x + s * 4, y - (pour ? 0 : 2), 2, 2); r('#5b93c4', x - 1, y - 3, 3, 1);
          if (pour && t) for (let i = 0; i < 3; i++) r('#a9dcf5', x + s * (5 + i % 2), y + 2 + Math.floor((t * 16 + i * 4) % 10), 1, 2);
        }
        if (this.resting(p) && (p.act === 'music' || p.act === 'dance') && !this.dozing(p) && !this.chatting(p)) for (let i = 0; i < 2; i++) { const f = t ? (t * .4 + i * .5 + p.look.seed * .17) % 1 : .3 + i * .3, x = Math.round(p.x + (i ? 9 : -11) + Math.sin(f * 9) * 2), y = Math.round(p.y - 22 - f * 14); if (f < .9) { r(INK, x - 1, y - 1, 3, 3); r(INK, x + 1, y - 6, 3, 4); const k = BULBS[(i + Math.floor(p.look.seed)) % 5]; r(k, x, y, 2, 1); r(k, x + 1, y - 5, 1, 5); r(k, x + 2, y - 5, 1, 1); } }
        if (this.dozing(p)) for (let i = 0; i < 2; i++) { const f = t ? (t * .45 + i * .5 + p.look.seed * .13) % 1 : .3 + i * .4, x = Math.round(p.x + 5 + f * 7 + i), y = Math.round(p.y - 26 - f * 12), n = f > .4 ? 4 : 3; if (f < .92) { r('#fff', x, y, n, 1); r('#fff', x, y + n - 1, n, 1); for (let j = 1; j < n - 1; j++) r('#fff', x + n - 1 - j, y + j); } }
      }
      const c = this.cat, dark = this.catName && c.x !== null && !c.path.length ? skyAt(this.hour).dark : 0;
      if (dark > .3) { this.g.globalAlpha = .5 * dark; this.drawCat(t); this.g.globalAlpha = 1; } // a black cat at night still needs to be seen
      for (const h of this.hearts) { const x = Math.round(h.x + Math.sin(h.t * 5 + h.s) * 2), y = Math.round(h.y - (2 - h.t) * 12); r('#ff6b8a', x - 2, y - 1, 2, 2); r('#ff6b8a', x + 1, y - 1, 2, 2); r('#ff6b8a', x - 2, y, 5, 2); r('#ff6b8a', x - 1, y + 2, 3, 1); r('#ff6b8a', x, y + 3); r('#ffc2cf', x - 1, y - 1); }
    }

    run(p, dt) { // one step of an errand: wait, walk over, hand the paper across, go back
      const e = p.errand, q = this.people.get(e.to);
      if (!q) { p.errand = null; return this.go(p); }
      if (!e.on) { if ((e.wait -= dt) <= 0 && !p.path.length) { e.on = true; this.go(p); } return; }
      if (p.path.length) return;
      p.dir = e.side > 0 ? 'left' : 'right';
      if (e.hand === undefined) {
        const here = !q.path.length && !q.errand && q.a.status !== 'idle';
        if (e.kind === 'give' && !here && (e.patience -= dt) > 0) return; // wait for them to sit down
        const d = this.desk(q.seat); e.hand = .8;
        this.papers.push({ x0: p.x - 6 * e.side, y0: p.y - 12, x1: d.x - 24 + (e.side < 0 ? 0 : 38), y1: d.y + 13, t: 0, T: .45 });
      } else if ((e.hand -= dt) <= 0) { p.errand = null; p.hurry = p.a.status !== 'idle'; this.go(p); }
    }
    up(p) { const s = p.a.status; return !p.path.length && !this.roving(p) && (s === 'waiting' || s === 'done' || (p.cheer > 0 && s !== 'idle')); } // out of the chair, facing you
    loose(t) { // paper in the air and confetti, drawn after the light
      for (const q of this.papers) {
        const f = q.t / q.T, x = Math.round(q.x0 + (q.x1 - q.x0) * f), y = Math.round(q.y0 + (q.y1 - q.y0) * f - Math.sin(f * Math.PI) * (q.plane ? 22 : 7));
        if (!q.plane) { this.ob('#fff8ea', x - 3, y - 4, 7, 8); this.r('#a79c88', x - 1, y - 2, 3, 1); this.r('#a79c88', x - 1, y, 3, 1); continue; }
        const s = q.x1 < q.x0 ? -1 : 1;
        ['oo........', 'oWWoo.....', '.oWWWWoo..', '..oWWWWWWo', '..oDDDDoo.', '.oDDoo....', 'ooo.......'].forEach((row, j) => [...row].forEach((c, i) => { if (c !== '.') this.r({ o: INK, W: '#ffffff', D: '#b9cbdd' }[c], x + s * (i - 5), y + j - 3); }));
      }
      for (const b of this.bits) { const flat = Math.sin(b.t * 9 + b.s) > 0; this.r(b.c, Math.round(b.x), Math.round(b.y), flat ? 3 : 2, flat ? 1 : 2); }
    }

    hit(e) {
      if (!this.W) return null;
      const b = this.cv.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * this.W, y = (e.clientY - b.top) / b.height * this.H;
      for (const p of this.people.values()) if (Math.abs(x - p.x) < 10 && y > p.y - 26 && y < p.y + 4) return p;
      for (const p of this.people.values()) { const d = this.desk(p.seat); if (Math.abs(x - d.x) < 34 && y > d.y - 16 && y < d.y + 58) return p; }
      return null;
    }

    r(c, x, y, w = 1, h = 1) { this.pen.fillStyle = c; this.pen.fillRect(x, y, w, h); }
    ob(c, x, y, w, h, hi, lo) { this.r(INK, x, y, w, h); this.r(c, x + 1, y + 1, w - 2, h - 2); if (hi) { this.r(hi, x + 1, y + 1, w - 2, 1); this.r(hi, x + 1, y + 1, 1, h - 2); } if (lo) { this.r(lo, x + 1, y + h - 2, w - 2, 1); this.r(lo, x + w - 2, y + 1, 1, h - 2); } }

    draw() {
      if (!this.W) return;
      const g = this.pen = this.g, t = this.calm && this.calm.matches ? 0 : performance.now() / 1000, sky = this.climate(skyAt(this.hour));
      const seated = new Map();
      for (const p of this.people.values()) if (p.x !== null && !p.path.length && !this.roving(p) && (p.a.status !== 'idle' || !p.spot)) seated.set(p.seat, p);
      g.drawImage(this.floor, 0, 0);
      this.outside(sky, t);
      this.clock();
      if (this.selected && this.people.has(this.selected)) { const d = this.desk(this.people.get(this.selected).seat); g.fillStyle = 'rgba(124,200,255,.24)'; g.fillRect(d.x - 38, d.y - 20, 76, 80); }
      // everything that stands on the floor, back to front
      const shaking = [...this.people.values()].some(p => this.shaking(p)), list = this.things.filter(q => !(q.gift && shaking)).map(q => ({ y: q.base, f: () => g.drawImage(q.c, q.x, q.y) }));
      for (let i = 0; i < this.cols * this.rows; i++) { const d = this.desk(i); list.push({ y: d.y + 47, f: () => this.chair(d.x, d.y + 47, seated.has(i) && !this.up(seated.get(i))) }); }
      for (const p of this.people.values()) if (this.messy(p)) { const d = this.desk(p.seat); list.push({ y: d.y + 35.6, f: () => this.drawMess(p, d) }, { y: d.y + 34, f: () => this.drawMess(p, d, true) }); }
      if (this.guest) list.push({ y: this.guest.y, f: () => this.drawGuest(t) });
      if (this.bird) list.push({ y: this.bird.mode === 'fly' ? 1e4 : this.bird.y, f: () => this.drawBird(this.bird, t) });
      for (const b of this.bugs) list.push({ y: b.y, f: () => this.drawBug(b, t) });
      if (this.robot) list.push({ y: this.robot.y - .1, f: () => this.drawRobot(t) });
      if (this.places.tank) { const { x, y } = this.places.tank; list.push({ y: y + .1, f: () => { for (const [i, c, h] of [[0, '#ff8a3c', 19], [1, '#ffd36b', 16]]) { const u = Math.sin(t * (.5 + i * .17) + i * 2), a = Math.round(x + u * 12), b = y - h + Math.round(Math.sin(t * 1.3 + i) * 1), s = Math.cos(t * (.5 + i * .17) + i * 2) > 0 ? 1 : -1; this.r(c, a - 2, b - 1, 4, 3); this.r(c, a - s * 3 - (s < 0 ? 0 : 1), b - 1 + Math.floor(t * 4) % 2, 2, 2); this.r(INK, a + (s > 0 ? 1 : -2), b - 1); } for (let i = 0; i < 2; i++) { const f = t ? (t * .5 + i * .5) % 1 : .4; this.r('#d8f2ff', x + 7 + i, y - 16 - Math.floor(f * 7)); } } }); }
      if (this.places.record) { const { x, y } = this.places.record; list.push({ y: this.places.record.y + 29.5, f: () => { const k = this.dance && t ? Math.floor(t * 8) % 4 : 0; this.r('#5a5870', x - 5 + [0, 6, 6, 0][k], y - 9 + [0, 0, 5, 5][k], 1, 1); } }); }
      if (this.bowl && this.bowl.food > 0) list.push({ y: this.bowl.y + .1, f: () => { const b = this.bowl, w = Math.ceil(b.food * 5); this.r('#b9743f', b.x - w, b.y - 6, w * 2, 2); this.r('#d99a5b', b.x - w + 1, b.y - 7, Math.max(1, w * 2 - 3), 1); } });
      if (this.pizza) list.push({ y: this.snack.y + 21.5, f: () => this.box6(this.snack.x, this.snack.y + 1) });
      const jobs = new Map([...this.people.values()].map(p => [p.seat, jobOf(p.a)]));
      for (let i = 0; i < this.cols * this.rows; i++) { const d = this.desk(i), c = this.props(jobs.get(i) || 'plain', i); list.push({ y: d.y + 35.5, f: () => g.drawImage(c, d.x - 32, d.y - 22) }); }
      for (const p of this.people.values()) if (p.x !== null) list.push({ y: this.standY(p), f: () => this.person(p, t) });
      if (this.catName && this.cat.x !== null) list.push({ y: this.cat.den ? this.cat.y + .6 : this.cat.y, f: () => this.drawCat(t) });
      list.sort((a, b) => a.y - b.y).forEach(q => { this.pen = g; q.f(); });
      this.lights(sky, seated, t);
      // screens and lampshades glow, so they are drawn after the light
      this.pen = g;
      for (let i = 0; i < this.cols * this.rows; i++) { const d = this.desk(i), p = this.power > .5 ? seated.get(i) : null; this.screen(d.x - 13, d.y - 13, p && p.mood && p.a.status !== 'waiting' ? { ...p, a: { ...p.a, status: p.mood.ok ? 'done' : 'error' } } : p, t); if (jobs.get(i) === 'dev') this.second(d.x - 29, d.y - 10, p && p.a.status !== 'idle' ? p : null, t); if (p && p.a.status !== 'idle' && sky.dark > .15) { this.ob('#f0c862', d.x + 18, d.y - 10, 11, 7, '#ffeeb4'); } }
      this.drawCakes(t);
      if (this.places.neon && this.power > .5) { const { x, y } = this.places.neon, off = t && t % 11 > 10.7 && Math.floor(t * 20) % 2; if (!off) spell((...a) => this.r(...a), NEON, x - 7, y - 14, { p: '#ff8ac4', b: '#9fdcff', y: '#ffe08a' }); }
      if (this.power > .5) this.festive(t);
      this.playful(t);
      if (this.power < .7) for (const [x, y] of this.candles) { this.r(INK, x - 2, y - 7, 5, 8); this.r('#fff3d6', x - 1, y - 6, 3, 6); this.r('#ffb13c', x - 1, y - 11, 3, 4); this.r('#fff6c8', x, y - 10 - Math.floor(t * 6 + x) % 2, 1, 3); }
      if (this.catName && sky.dark > .3 && this.cat.mode === 'sit' && !(this.robot && this.robot.on) && !this.cat.path.length && this.cat.love <= 0 && t % 3.7 >= .16) { const c = this.cat, x = Math.round(c.x) - 7, y = Math.round(c.y) - 13; this.r('#d9e85c', x + 3, y + 4, 1, 2); this.r('#d9e85c', x + 8, y + 4, 1, 2); }
      this.loose(t);
      for (const p of this.people.values()) if (p.x !== null) this.icon(p, t);
      const o = this.out; o.imageSmoothingEnabled = false; o.drawImage(this.scene, 0, 0, this.W * this.k, this.H * this.k);
      this.names(o, this.k, window.devicePixelRatio || 1);
      if (this.mini) this.drawMini();
    }

    outside(sky, t) {
      for (const w of this.windows) {
        const x = w.x;
        for (let i = 0; i < 6; i++) this.r(css(mix(sky.sky[Math.floor(i / 2)], sky.sky[Math.min(3, Math.floor(i / 2) + 1)], i % 2 / 2)), x + 3, 12 + i * 5, 46, 5);
        if (sky.dark > .6 && sky.air.cloud < .5) w.stars.forEach((s, i) => { if ((t * .7 + i * 1.7) % 6 > .4) this.r(i % 3 ? '#b9c4f0' : '#fff6d0', x + s[0], s[1]); });
        const n = Math.round(2 + sky.air.cloud * 5), puff = css(mix([255, 255, 255], sky.sky[1], Math.min(.8, sky.air.cloud * .55 + sky.dark * .5)));
        if (sky.dark < .5 || sky.air.cloud > .4) for (let i = 0; i < n; i++) { const c = 3 + Math.floor((t * (.9 + i % 3 * .4) + i * (58 / n) + x) % 58) - 12, a = Math.max(3, c), b = Math.min(49, c + 12); if (b > a) { const cy = 15 + i * 7 % 12; this.r(puff, x + a, cy + 1, b - a, 2); if (b - a > 6) this.r(puff, x + a + 2, cy, b - a - 5, 1); } }
        const wall = css(mix(mix(rgb('#171a38'), rgb('#6f8fae'), 1 - sky.dark), sky.sky[3], .12));
        for (const b of w.city) { this.r(wall, x + b.x, 42 - b.h, b.w, b.h); for (const l of b.lit) if (l[2] < sky.dark * 1.1 - .1) this.r('#ffd37a', x + l[0], l[1]); }
        this.falling(x, sky, t);
        if (this.flash > 0) this.r(`rgba(235,240,255,${Math.min(.85, this.flash * 3)})`, x + 3, 12, 46, 30);
        this.r('#dccdb2', x + 25, 12, 2, 30); this.r('#dccdb2', x + 3, 26, 46, 1);
        if (sky.air.snow > .3) { this.r('#f4f8ff', x + 3, 40, 22, 2); this.r('#f4f8ff', x + 27, 40, 22, 2); this.r('#f4f8ff', x + 3, 25, 9, 1); this.r('#f4f8ff', x + 40, 25, 9, 1); }
      }
    }
    falling(x, sky, t) { // rain and snow behind the glass
      const { rain, snow } = sky.air;
      for (let i = 0; i < Math.round(rain * 26); i++) {
        const h = hash('r' + i + x), v = 46 + h % 24, y = Math.floor((t * v + h % 97) % 34), px = 3 + (h >>> 7) % 46 - Math.floor(y / 6);
        for (let j = 0; j < 4; j++) if (y + j < 30 && px >= 3 && px < 49) this.r(j < 2 ? 'rgba(190,215,245,.55)' : 'rgba(225,238,255,.85)', x + px, 12 + y + j);
      }
      for (let i = 0; i < Math.round(snow * 22); i++) {
        const h = hash('s' + i + x), y = Math.floor((t * (5 + h % 5) + h % 61) % 30), px = 3 + Math.floor((h >>> 7) % 44 + Math.sin(t * .9 + i) * 2);
        if (px >= 3 && px < 48) this.r('#ffffff', x + px, 12 + y, i % 4 ? 1 : 2, i % 4 ? 1 : Math.min(2, 30 - y));
      }
    }
    climate(sky) { // clouds make the day grey and dim, so the lamps come on
      const a = this.air || WEATHER[this.sky], grey = sky.sky.map(c => { const v = c[0] * .3 + c[1] * .5 + c[2] * .2; return a.snow > .5 ? [v * .98, v, v * 1.06] : [v * .74, v * .8, v * .9]; });
      const dim = a.cloud * .1 + a.rain * .16, f = this.flash > 0 ? Math.min(.55, this.flash * 2) : 0;
      if (this.alarm > 0) { const red = Math.sin(this.alarm * Math.PI) ** 2 * .7; sky = { ...sky, light: mix(sky.light, [.85, .2, .2], red) }; } // two slow pulses, about one a second
      return { air: a, dark: Math.max(sky.dark, a.rain * .42 + a.cloud * .06), sky: sky.sky.map((c, i) => mix(c, grey[i], a.cloud * .85)), light: sky.light.map((v, i) => Math.min(1.1, v * (1 - dim * [1.15, 1, .7][i]) + f)) };
    }

    clock() { // a small wall clock beside the door, showing office time
      if (!this.side) return;
      const x = this.door.x - 26, y = 24, h = this.hour;
      this.r(INK, x - 5, y - 4, 11, 11); this.r('#fff6e3', x - 4, y - 3, 9, 9);
      const hand = (a, l) => { for (let i = 0; i <= l; i++) this.r(INK, x + Math.round(Math.sin(a) * i), y + 1 - Math.round(Math.cos(a) * i)); };
      hand(h % 1 * 2 * Math.PI, 3); hand(h % 12 / 6 * Math.PI, 2);
    }

    chair(x, y, taken) { this.r(INK, x - 1, y - 5, 3, 5); this.r(INK, x - 6, y - 1, 13, 1); if (!taken) this.r('#38506a', x - 6, y - 17, 13, 4); this.ob('#4e6a86', x - 8, y - 14, 17, 9, '#7391ad', '#38506a'); }

    standY(p) { return this.up(p) ? p.y + 12 : !p.path.length && p.spot && p.spot[3] ? p.y + .5 : p.y; }
    person(p, t) {
      const L = p.look, s = p.a.status, x = Math.round(p.x), tt = t + L.seed, blink = tt % 4.3 < .13;
      const put = (c, y, dx = 0) => this.g.drawImage(c, x - 12 + dx, Math.round(y) - 28);
      const shade = y => { this.g.fillStyle = 'rgba(30,12,16,.32)'; this.g.fillRect(x - 7, y - 2, 14, 3); this.g.fillRect(x - 5, y - 3, 10, 5); };
      if (p.path.length) { const f = Math.floor(t * 7) % 4; shade(Math.round(p.y)); put(sprite(L, p.dir, [1, 0, 2, 0][f]), p.y - (f % 2 ? 0 : 1)); if (this.roving(p)) this.carry(p, x); else if (p.hold && p.dir !== 'back') this.ob('#80538c', x + { left: -9, right: 3, front: -4 }[p.dir], Math.round(p.y) - 11, p.dir === 'front' ? 9 : 6, 7, '#a678b3'); return; }
      if (this.roving(p)) { shade(Math.round(p.y)); put(sprite(L, p.dir, 0, false, '', blink), p.y); if (p.errand.hand === undefined) this.carry(p, x); return; }
      if (this.up(p)) { // up from the chair and facing you
        const y = p.y + 12, up = t ? Math.floor(t * 4) % 2 : 0; shade(y);
        return put(sprite(L, 'front', up, false, s === 'waiting' ? 'wave' : 'cheer', blink), y - (s === 'waiting' ? 0 : up * 3));
      }
      if (s === 'idle' && p.spot) {
        const sit = p.spot[3]; if (!sit) shade(p.y);
        if (p.cheer > 0 && !sit) { const hop = Math.floor(t * 4) % 2; return put(sprite(L, 'front', hop, false, 'cheer', blink), p.y - hop * 3); }
        if (p.act && p.act !== 'rest' && !this.dozing(p) && (!this.chatting(p) || sit)) { if (this.doing(p, t, x, put, blink)) return; }
        const c = this.chat, turn = this.chatting(p) && !sit ? ((c.a === p ? c.b : c.a).x < p.x ? 'left' : 'right') : p.spot[2];
        return put(sprite(L, turn, 0, sit ? 'couch' : false, turn === 'front' && !this.dozing(p) ? 'mug' : '', blink || this.dozing(p)), p.y - (tt % 3 < .25 && !sit ? 1 : 0));
      }
      const tap = s === 'working' && t ? Math.floor(tt * 7) % 2 : 0;
      put(sprite(L, 'back', 0, true), p.y - 2 + (s === 'thinking' && tt % 2.4 < 1.2 ? 1 : 0));
      if (s !== 'idle' && s !== 'holding') { this.r(L.skin, x - 8, Math.round(p.y) - 27 - tap, 3, 2); this.r(L.skin, x + 5, Math.round(p.y) - 28 + tap, 3, 2); }
    }

    shaking(p) { return Boolean(this.tree) && this.resting(p) && p.act === 'season' && p.look.seed % 2 < 1 && p.at > .6 && p.at < 8; }
    box6(x, y) { // an open pizza box, seen from above
      this.ob('#d9b98a', x - 9, y - 1, 19, 13, '#ecd3ab', '#a9855a'); const n = this.pizza.left, at = [[-7, 0], [-1, 0], [5, 0], [-7, 5], [-1, 5], [5, 5]];
      for (let i = 0; i < n; i++) { const [a, b] = at[i]; this.r('#c9803a', x + a - 1, y + b, 5, 1); this.r('#ffcf5a', x + a - 1, y + b + 1, 5, 4); this.r('#d64f45', x + a + i % 2, y + b + 2, 2, 2); }
    }
    doing(p, t, x, put, blink) { // one break activity. Says no when the plain pose will do
      const L = p.look, y = Math.round(p.y), tt = t + L.seed, sit = p.spot[3] ? 'couch' : false, r = (...a) => this.r(...a), ob = (...a) => this.ob(...a);
      const lean = (c, dy, dx) => { const u = Math.round(dy) - 28; [[0, 17, 1], [17, 6, .5], [23, 9, 0]].forEach(([a, h, k]) => this.g.drawImage(c, 0, a, 24, h, x - 12 + Math.round(dx * k), u + a, 24, h)); };
      const hands = (a, b, h) => { r(L.skin, x + a, y + h, 2, 3); r(L.skin, x + b, y + h, 2, 3); };
      if (p.act === 'read') {
        put(sprite(L, 'front', 0, sit, '', blink || tt % 6 < 3 && tt % 1.4 < .1), p.y); const turn = t && tt % 5 < .5;
        ob('#80538c', x - 8, y - 11, 17, 9); r('#fff8ea', x - 7, y - 11, 7, 7); r('#fff8ea', x + 1, y - 11, 7, 7); r('#b7a584', x, y - 11, 1, 7);
        for (let i = 0; i < 3; i++) { r('#b9ac93', x - 6, y - 9 + i * 2, 5, 1); r('#b9ac93', x + 2, y - 9 + i * 2, 5 - i % 2, 1); }
        if (turn) { const f = Math.round((tt % 5) / .5 * 7); r('#fff', x + 5 - f, y - 13, 3, 8); r('#b7a584', x + 5 - f, y - 13, 1, 8); } hands(-9, 8, -7); return true;
      }
      if (p.act === 'music') {
        const d = t ? Math.round(Math.sin(tt * 3.1) * 1.6) : 0, c = sprite(L, 'front', 0, sit, '', t ? tt % 7 > 2 : false); lean(c, p.y - (t && tt * 3.1 % 3.14 < 1 ? 1 : 0), d);
        const h = y - 24 - (t && tt * 3.1 % 3.14 < 1 ? 1 : 0); r(INK, x - 6 + d, h - 1, 12, 3); r('#e4572e', x - 5 + d, h, 10, 1); r(INK, x - 9 + d, h + 6, 4, 7); r('#e4572e', x - 8 + d, h + 7, 2, 5); r(INK, x + 5 + d, h + 6, 4, 7); r('#e4572e', x + 6 + d, h + 7, 2, 5); return true;
      }
      if (p.act === 'stretch') {
        const u = t ? performance.now() / 1000 % 4.4 : 1; // together with whoever joined
        lean(sprite(L, 'front', 0, false, u < 3.6 ? 'cheer' : '', u > .4 && u < 3.2), p.y - (u < .9 ? 1 : 0), u < .9 || u > 3.4 ? 0 : u < 2.1 ? -4 : 4); return true;
      }
      if (p.act === 'dance') {
        if (!t) return false; const i = this.spots.indexOf(p.spot), b = Math.floor(t * 4), move = Math.floor(b / 8 + i) % 4, up = b % 2, side = up ? -3 : 3;
        if (move === 0) put(sprite(L, 'front', up + 1, false, 'cheer', false), p.y - up * 3);
        else if (move === 1) lean(sprite(L, 'front', up + 1, false, up ? 'wave' : '', false), p.y, side);
        else if (move === 2) put(sprite(L, ['front', 'left', 'back', 'right'][b % 4], 0, false, '', false), p.y - up); // a spin
        else lean(sprite(L, 'front', 0, false, 'cheer', b % 4 === 0), p.y - up, side);
        return true;
      }
      if (p.act === 'snack') {
        const bite = Math.min(3, Math.floor(p.at / 2.6)), munch = t && tt % 1.4 < .7 ? 1 : 0, dir = sit ? 'front' : p.spot[2], s = dir === 'left' ? -1 : 1; put(sprite(L, dir, 0, sit, '', blink), p.y);
        const a = x + (dir === 'front' ? 1 : s * 6) - (s < 0 ? 5 : 0), b = y - 13 - munch * 2; if (bite < 3) { r(INK, a - 1, b - 1, 8 - bite * 2, 7); r('#c9803a', a, b, 6 - bite * 2, 2); r('#ffcf5a', a, b + 2, 6 - bite * 2, 2); r('#ffcf5a', a + 1, b + 4, Math.max(1, 4 - bite * 2), 1); r('#d64f45', a + 1, b + 2, 2, 1); r(L.skin, a + 1, b + 5, 2, 2); }
        return true;
      }
      if (p.act === 'tease') {
        const s = this.cat.x < p.x ? -1 : 1, w = Math.sin(t * 4.4); put(sprite(L, s < 0 ? 'left' : 'right', 0, false, '', blink), p.y);
        const hx = x + s * 6, hy = y - 11, ex = x + s * 17, ey = y - 25 + Math.round(w * 2); for (const [c, o] of [[INK, 1], ['#e0b96a', 0]]) for (let i = 0; i <= 16; i++) r(c, Math.round(hx + (ex - hx) * i / 16), Math.round(hy + (ey - hy) * i / 16) + o, 1, 1); r(L.skin, hx - 1, hy, 3, 3);
        const fx = ex + Math.round(w * 3), fy = ey + 7; r('#f3e7cd', ex, ey + 1, 1, 6); r(INK, fx - 2, fy - 1, 5, 6); r('#ff6fb0', fx - 1, fy, 3, 3); r('#ffd36b', fx, fy + 3, 1, 2); return true;
      }
      if (p.act === 'feed') {
        put(sprite(L, 'left', 0, false, '', blink), p.y); const pour = p.at > .8 && p.at < 3.2 || !t, h = y - (pour ? 15 : 12); ob('#e08a3c', x - 13, h, pour ? 10 : 8, pour ? 7 : 10, '#f5ad68', '#b0652a'); r('#fff8ea', x - 10, h + 2, 4, 3); r('#2c2a36', x - 9, h + 3, 2, 1); r(L.skin, x - 6, h + 4, 3, 3);
        if (pour && t) for (let i = 0; i < 4; i++) r('#b9743f', x - 15 + i * 7 % 4, y - 11 + Math.floor((t * 20 + i * 3) % 7), 1, 1); return true;
      }
      if (p.act === 'season') {
        if (this.shaking(p)) { const j = t && tt % 2 < 1.1 ? Math.floor(t * 12) % 3 - 1 : 0; put(sprite(L, 'front', 0, false, '', blink), p.y); this.present(x - 6 + j, y - 11 - (j ? 1 : 0)); hands(-8 + j, 6 + j, -7); return true; }
        if (this.tree) { const reach = !t || tt % 2.6 < 1.7; put(sprite(L, 'back', 0, false, reach ? 'wave' : '', false), p.y); if (reach) { r(INK, x + 5, y - 24, 5, 5); r(BULBS[Math.floor(tt / 2.6) % BULBS.length], x + 6, y - 23, 3, 3); } return true; }
        const boo = !t || tt % 3.4 < 1.6, h = boo ? y - 22 : y - 12; put(sprite(L, 'front', 0, false, '', blink), p.y - (boo ? 1 : 0)); // a pumpkin for a face
        ob('#e07b28', x - 7, h, 15, 11, '#f09a45', '#b55d18'); r('#3d8558', x - 1, h - 2, 3, 3); r(INK, x - 4, h + 3, 3, 2); r(INK, x + 2, h + 3, 3, 2); r(INK, x - 3, h + 7, 7, 1); hands(-9, 8, h - y + 5); return true;
      }
      return false;
    }

    screen(x, y, p, t) {
      const r = (...a) => this.r(...a), s = p ? p.a.status : 'idle';
      if (s === 'idle') { r('#20232f', x, y, 26, 16); r('#2c3040', x + 2, y + 1, 7, 1); return; }
      if (s === 'waiting') { r('#f4c64a', x, y, 26, 16); r('#5c3a08', x + 12, y + 3, 2, 6); r('#5c3a08', x + 12, y + 11, 2, 2); return; }
      if (s === 'error') { r('#b8322c', x, y, 26, 16); for (let i = 0; i < 8; i++) { r('#ffe9e0', x + 9 + i, y + 4 + i, 2, 1); r('#ffe9e0', x + 16 - i, y + 4 + i, 2, 1); } return; }
      if (s === 'done') { r('#2f8a57', x, y, 26, 16); for (let i = 0; i < 4; i++) r('#e9ffe9', x + 7 + i, y + 7 + i, 2, 2); for (let i = 0; i < 7; i++) r('#e9ffe9', x + 11 + i, y + 10 - i, 2, 2); return; }
      if (s === 'thinking') { r('#2d4f86', x, y, 26, 16); for (let i = 0; i < 3; i++) r(Math.floor(t * 3) % 3 === i ? '#ffffff' : '#7fa6dc', x + 7 + i * 5, y + 7, 2, 2); return; }
      if (s === 'holding') { r('#2b2648', x, y, 26, 16); const f = Math.floor(t * 2) % 4; r('#c9adff', x + 9, y + 2, 8, 1); r('#c9adff', x + 9, y + 13, 8, 1); for (let i = 0; i < 5; i++) { const w = 6 - i; r('#6f62a8', x + 13 - (w >> 1), y + 3 + i, w, 1); r('#6f62a8', x + 13 - (w >> 1), y + 12 - i, w, 1); } r('#ffd36b', x + 11, y + 4 + (f >> 1), 4, 2 - (f >> 1)); r('#ffd36b', x + 12, y + 7 + f, 1, 1); r('#ffd36b', x + 11, y + 11, 4, 2); return; } // an hourglass
      const seed = p.look.seed, roll = Math.floor(t * 3) + seed, kind = kindOf(p.a), len = (i, m) => 5 + hash(i + 'x' + seed) % m;
      if (kind === 'web') { r('#e9f1f5', x, y, 26, 16); r('#5b93c4', x, y, 26, 3); r('#e8a25a', x + 2, y + 5, 8, 6); for (let i = 0; i < 5; i++) r('#98a8b8', x + 12, y + 5 + i * 2, len((roll >> 2) + i, 8), 1); r('#98a8b8', x + 2, y + 13, 8, 1); return; }
      if (kind === 'unity') { // a small scene view: a cube on a grid, with panels
        r('#3a3d46', x, y, 26, 16); r('#5c7fa8', x + 6, y + 2, 14, 6); r('#6f8a62', x + 6, y + 8, 14, 4); const c = Math.round(Math.sin(t * 1.5) * 3); r('#e8e2d2', x + 11 + c, y + 5, 4, 4); r('#b0a890', x + 15 + c, y + 6, 1, 3);
        for (let i = 0; i < 5; i++) { r('#8d93a3', x + 1, y + 2 + i * 2, 2 + (i * 7 + seed) % 3, 1); r('#8d93a3', x + 21, y + 2 + i * 2, 2 + (i * 5 + seed) % 3, 1); } r('#d6b25a', x + 6, y + 13, 5, 2); r('#8fb7d6', x + 12, y + 13, 5, 2); return;
      }
      const doc = kind === 'doc', inks = doc ? ['#98a0ac'] : kind === 'code' ? ['#f08aa0', '#84d4ee', '#f5d06c', '#9fe07c'] : ['#5fd68b'];
      r(doc ? '#f4efe4' : kind === 'code' ? '#1f2744' : '#14261f', x, y, 26, 16);
      for (let i = 0; i < 6; i++) { const q = roll + i; r(inks[hash('c' + q) % inks.length], x + 2 + (kind === 'code' ? q % 3 * 3 : 0), y + 2 + i * 2, i === 5 ? 1 + Math.floor(t * 12 % 9) : len(q, doc ? 16 : 11), 1); }
    }

    // Night comes from multiplying the room by a light map; lamps and screens add to it.
    carry(p, x) { const y = Math.round(p.y), a = { left: -10, right: 4, front: -3, back: 4 }[p.dir]; this.ob('#fff8ea', x + a, y - 15, 7, 8); this.r('#a79c88', x + a + 2, y - 13, 3, 1); this.r('#a79c88', x + a + 2, y - 11, 3, 1); }

    lights(sky, seated, t) {
      const l = this.l, { W, H } = this, d = sky.dark;
      l.globalCompositeOperation = 'source-over'; l.fillStyle = css(sky.light.map(v => v * 255)); l.fillRect(0, 0, W, H);
      l.globalCompositeOperation = 'lighter';
      const glow = (x, y, rx, ry, c, a) => { if (a < .02) return; const s = this.glow(c); l.globalAlpha = Math.min(1, a); l.drawImage(s, x - rx, y - ry, rx * 2, ry * 2); l.globalAlpha = 1; };
      const on = this.power, candles = on < 1 ? this.candles : []; for (const [x, y] of candles) glow(x, y - 8, 58, 46, '255,168,80', (1 - on) * (.82 + Math.sin(t * 7 + x) * .04 + Math.sin(t * 11.3 + y) * .03));
      for (const [x, y, rx, ry, a] of this.lamps) glow(x, y, rx, ry, '255,176,96', a * d * on);
      if (this.game) glow(this.game.x, this.game.y - 18, 34, 34, '190,130,255', .7 * d * on);
      if (this.places.neon) glow(this.places.neon.x, this.places.neon.y - 6, 46, 40, '255,110,180', (.75 * d + .08) * on);
      if (this.places.tank) glow(this.places.tank.x, this.places.tank.y - 16, 40, 30, '90,190,255', .8 * d * on);
      if (this.robot) glow(this.robot.x, this.robot.y - 6, 26, 20, '150,210,255', .7 * d);
      for (const [i, p] of seated) {
        if (p.a.status === 'idle') continue;
        const q = this.desk(i), c = { waiting: '255,205,70', error: '255,90,70', done: '110,230,150' }[p.a.status] || '130,190,255';
        glow(q.x + 23, q.y + 2, 60, 50, '255,184,92', d * on); glow(q.x, q.y + 6, 44, 40, c, (.5 * d + .12) * on);
      }
      // sunlight or moonlight falling through the windows
      const h = this.hour, sun = h > 6 && h < 19, lean = sun ? (12.5 - h) / 9 : .28, a = (sun ? Math.max(0, .5 - Math.abs(h - 12.5) / 15) * .55 + .08 : .14 * d) * (1 - sky.air.cloud * .85);
      l.fillStyle = sun ? (Math.abs(h - 12.5) > 4 ? '255,170,100' : '255,240,200').replace(/^/, 'rgba(') + `,${a.toFixed(3)})` : `rgba(120,150,255,${a.toFixed(3)})`;
      for (const w of this.windows) for (let y = WALL; y < WALL + 84; y += 2) { const x = Math.round(w.x + 4 + (y - 40) * lean), z = Math.round(44 + (y - WALL) * .12); l.fillRect(x, y, Math.floor(z / 2) - 1, 2); l.fillRect(x + Math.floor(z / 2) + 1, y, Math.floor(z / 2) - 1, 2); }
      for (const w of this.windows) { l.fillStyle = '#fff'; l.fillRect(w.x + 3, 12, 46, 30); }
      const g = this.g; g.globalCompositeOperation = 'multiply'; g.drawImage(this.shade, 0, 0);
      // a little bloom, so lamplight feels warm and not just less dark
      g.globalCompositeOperation = 'lighter';
      const bloom = (x, y, rx, ry, a) => { if (a < .02) return; g.globalAlpha = a; g.drawImage(this.glow('255,170,80'), x - rx, y - ry, rx * 2, ry * 2); };
      for (const [i, p] of seated) if (p.a.status !== 'idle') { const q = this.desk(i); bloom(q.x + 23, q.y - 2, 40, 34, .26 * d * on); }
      for (const [x, y, rx, ry] of this.lamps) bloom(x, y, rx * .8, ry * .8, .1 * d * on);
      for (const [x, y] of candles) bloom(x, y - 9, 26, 22, .3 * (1 - on));
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    }
    glow(c) { // a round light in visible steps, like old games
      this.glows = this.glows || new Map();
      if (!this.glows.has(c)) {
        const s = canvas(128, 128), g = s.getContext('2d'), m = g.createImageData(128, 128), [R, G, B] = c.split(',').map(Number);
        for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) { const f = Math.max(0, 1 - Math.hypot(x - 63.5, y - 63.5) / 64) ** 1.5; m.data.set([R, G, B, Math.round(Math.round(f * 14) / 14 * 255)], (y * 128 + x) * 4); }
        g.putImageData(m, 0, 0); this.glows.set(c, s);
      }
      return this.glows.get(c);
    }

    icon(p, t) {
      const real = p.a.status, s = p.mood && real !== 'waiting' ? (p.mood.ok ? 'done' : 'error') : real, r = (...a) => this.r(...a);
      if (p.path.length || this.roving(p) || (real === 'idle' && (p.cheer > 0 || this.chatting(p) || this.dozing(p))) || (real === 'idle' && (!p.spot || p.spot[2] !== 'front' || (p.act && p.act !== 'rest')))) return;
      const up = this.up(p), desk = real !== 'idle' && !up;
      const x = Math.round(p.x) + (desk ? 21 : 0), y = Math.round(this.standY(p)) - (desk ? 6 : up ? 27 : 25) - (s === 'waiting' && t && Math.floor(t * 3) % 2 ? 1 : 0);
      const bg = { waiting: '#f4c64a', error: '#ff8d7e' }[s] || '#fffaf0';
      r(INK, x - 9, y - 15, 18, 14); r(INK, x - 8, y - 16, 16, 16); r(bg, x - 8, y - 14, 16, 12); r(bg, x - 7, y - 15, 14, 14);
      if (desk) { r(INK, x - 10, y - 9, 1, 3); r(bg, x - 9, y - 9, 2, 3); } else { r(INK, x - 2, y, 4, 1); r(bg, x - 1, y - 1, 2, 2); r(INK, x - 1, y + 1, 2, 1); }
      const k = '#4a4560';
      if (s === 'waiting' || s === 'error') { r('#7a1f1a', x - 1, y - 13, 3, 7); r('#7a1f1a', x - 1, y - 5, 3, 2); }
      else if (s === 'holding') { r(k, x - 4, y - 13, 9, 2); r(k, x - 4, y - 4, 9, 2); for (let i = 0; i < 4; i++) { r('#a98be0', x - 3 + i, y - 11 + i, 7 - i * 2, 1); r('#a98be0', x - 3 + i, y - 5 - i, 7 - i * 2, 1); } r('#e0a92e', x - 1, y - 6, 3, 2); }
      else if (s === 'thinking') for (let i = 0; i < 3; i++) r(k, x - 6 + i * 5, y - 8 - (Math.floor(t * 4) % 4 === i ? 1 : 0), 3, 3);
      else if (s === 'done') { for (let i = 0; i < 3; i++) r('#2f8a57', x - 5 + i, y - 8 + i, 2, 2); for (let i = 0; i < 6; i++) r('#2f8a57', x - 2 + i, y - 6 - i, 2, 2); }
      else if (s === 'idle') { this.ob('#f3e7cd', x - 5, y - 10, 8, 7); r('#8b6a4a', x - 4, y - 9, 6, 2); r(INK, x + 3, y - 9, 2, 4); }
      else {
        const kind = kindOf(p.a);
        if (kind === 'web') { r('#3f6f9e', x - 5, y - 12, 7, 1); r('#3f6f9e', x - 5, y - 6, 7, 1); r('#3f6f9e', x - 6, y - 11, 1, 5); r('#3f6f9e', x + 2, y - 11, 1, 5); for (let i = 0; i < 3; i++) r(k, x + 2 + i, y - 6 + i, 2, 2); }
        else if (kind === 'term') { for (let i = 0; i < 3; i++) { r('#2f8a57', x - 6 + i, y - 12 + i, 2, 1); r('#2f8a57', x - 6 + i, y - 7 - i, 2, 1); } r(k, x, y - 5, 5, 1); }
        else if (kind === 'code') { for (let i = 0; i < 3; i++) { r('#5a5fb0', x - 4 - i, y - 11 + i, 2, 1); r('#5a5fb0', x - 4 - i, y - 6 - i, 2, 1); r('#5a5fb0', x + 3 + i, y - 11 + i, 2, 1); r('#5a5fb0', x + 3 + i, y - 6 - i, 2, 1); } r('#c8553f', x, y - 12, 1, 8); }
        else if (kind === 'unity') { r('#c9b27a', x - 5, y - 10, 7, 7); r('#e8d8a8', x - 3, y - 13, 7, 3); r('#94804f', x + 2, y - 11, 3, 6); r(INK, x - 5, y - 3, 7, 1); }
        else { r('#8c7a5c', x - 4, y - 13, 9, 11); r('#fff', x - 3, y - 12, 7, 9); for (let i = 0; i < 3; i++) r('#98a0ac', x - 2, y - 10 + i * 2, 5 - i, 1); }
      }
    }

    // ------------------------------------------------------------ the mini window
    /** A small office that stays on top of other programs. Needs Chrome or Edge, and a click to open. */
    static get canMini() { return 'documentPictureInPicture' in window && window.top === window; }
    async openMini() {
      if (this.mini || !AgentOffice.canMini) return false;
      const win = await documentPictureInPicture.requestWindow({ width: 340, height: 300 }), d = win.document;
      const base = d.createElement('base'), style = d.createElement('style'); base.href = location.href;
      let fonts = ''; for (const s of document.styleSheets) try { for (const r of s.cssRules) if (r.type === 5) fonts += r.cssText; } catch {}
      style.textContent = fonts + `html,body{height:100%;margin:0}body{display:flex;flex-direction:column;background:#18243e;color:#fff6e3;font:16px/1.3 "Atkinson Hyperlegible",system-ui,"Segoe UI",sans-serif;overflow:hidden}
        canvas{flex:1;min-height:0;width:100%;display:block;cursor:pointer}
        button{all:unset;box-sizing:border-box;width:100%;padding:8px 12px 9px;border-top:3px solid #f3e7cd;cursor:pointer}button:focus-visible{outline:3px solid #7cc8ff;outline-offset:-4px}
        b{color:#7cc8ff}i{font-style:normal;margin-left:8px;font-size:15px}span{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}em{float:right;font-style:normal;font-size:14px;color:#b9c7e0;margin-left:8px}
        .ask{background:#ffd36b;color:#241a08}.ask b,.ask i,.ask em{color:#241a08!important}`;
      d.head.append(base, style); d.title = document.title;
      const cv = d.createElement('canvas'), strip = d.createElement('button'), more = d.createElement('em'), b = d.createElement('b'), i = d.createElement('i'), t = d.createElement('span');
      strip.type = 'button'; strip.title = 'Open the full office'; strip.append(more, b, i, t); d.body.append(cv, strip);
      const back = () => window.focus(); strip.onclick = back;
      cv.onclick = e => { const m = this.mini, r = cv.getBoundingClientRect(), x = m.x + (e.clientX - r.left) / r.width * m.w, y = m.y + (e.clientY - r.top) / r.height * m.h, c = this.cat; if (this.catName && c.x !== null && Math.abs(x - c.x) < 11 && y > c.y - 15 && y < c.y + 3) this.pet(); else back(); };
      this.beat.cancelAnimationFrame(this.raf);
      this.mini = { win, cv, strip, more, b, i, t, ink: document.createElement('canvas'), x: null, y: null, turn: 0, who: null };
      win.addEventListener('pagehide', () => this.closeMini(), { once: true });
      this.next(this.loop); this.draw();
      this.dispatchEvent(new CustomEvent('mini-change', { detail: true }));
      return true;
    }
    closeMini() {
      const m = this.mini; if (!m) return;
      this.beat.cancelAnimationFrame(this.raf); this.mini = null; try { m.win.close(); } catch {}
      if (this.isConnected) this.next(this.loop);
      this.dispatchEvent(new CustomEvent('mini-change', { detail: false }));
    }
    // Who to show: someone who needs you, then trouble or good news, then each busy agent in turn.
    star(now) {
      const all = [...this.people.values()].filter(p => p.x !== null), m = this.mini, newest = (a, b) => b.newest - a.newest;
      const first = all.filter(p => p.a.status === 'waiting').sort(newest)[0] || all.filter(p => p.mood).sort(newest)[0] || all.filter(p => p.a.status === 'error').sort(newest)[0];
      if (first) { m.turn = now + 1500; return m.who = first; }
      let busy = all.filter(p => ['working', 'thinking'].includes(p.a.status)); if (!busy.length) busy = all.filter(p => p.a.status === 'holding' || p.a.status === 'done');
      if (!busy.length) return m.who = null;
      if (!busy.includes(m.who) || now > m.turn) { m.who = busy[(busy.indexOf(m.who) + 1) % busy.length]; m.turn = now + 9000; }
      return m.who;
    }
    drawMini() {
      const m = this.mini, dpr = m.win.devicePixelRatio || 1, W = Math.round(m.cv.clientWidth * dpr), H = Math.round(m.cv.clientHeight * dpr); if (W < 8 || H < 8) return;
      if (m.cv.width !== W || m.cv.height !== H) { m.cv.width = m.ink.width = W; m.cv.height = m.ink.height = H; m.x = null; }
      const now = performance.now(), p = this.star(now), k = Math.max(1, Math.round(1.9 * dpr)), w = W / k, h = H / k, floor = this.H - this.foot + 14;
      const at = p ? { x: p.x, y: p.y - 12 } : { x: this.den[0], y: this.den[1] - 4 }, clamp = (v, size, max) => (size >= max ? (max - size) / 2 : Math.max(0, Math.min(max - size, v)));
      const tx = clamp(at.x - w / 2, w, this.W), ty = clamp(at.y - h / 2, h, floor), glide = m.x === null || this.calm.matches ? 1 : .14;
      if (m.x === null) { m.x = tx; m.y = ty; } m.x += (tx - m.x) * glide; m.y += (ty - m.y) * glide; m.w = w; m.h = h;
      const o = m.ink.getContext('2d'), x = Math.round(m.x * k), y = Math.round(m.y * k); // drawn here first, because this page has the fonts
      o.setTransform(1, 0, 0, 1, 0, 0); o.fillStyle = INK; o.fillRect(0, 0, W, H); o.imageSmoothingEnabled = false; o.translate(-x, -y);
      o.drawImage(this.scene, 0, 0, this.W * k, this.H * k); this.names(o, k, dpr);
      m.cv.getContext('2d').drawImage(m.ink, 0, 0);
      const set = (el, v) => { if (el.textContent !== v) el.textContent = v; }, s = p && p.a.status, mood = p && s !== 'waiting' && p.mood, busy = [...this.people.values()].filter(q => q !== p && ['working', 'thinking'].includes(q.a.status)).length, asks = [...this.people.values()].filter(q => q !== p && q.a.status === 'waiting').length;
      set(m.b, p ? p.a.name : 'All quiet'); set(m.i, !p ? '' : mood ? (mood.ok ? 'Hooray!' : 'Uh-oh') : STATUS[s].label); m.i.style.color = p ? STATUS[mood ? (mood.ok ? 'done' : 'error') : s].color : '';
      set(m.t, !p ? 'Everyone is on a break.' : mood ? `The ${mood.kind === 'build' ? 'build' : 'tests'} ${mood.ok ? (mood.kind === 'build' ? 'worked!' : 'passed!') : 'failed.'}` : p.a.task || STATUS[s].label);
      set(m.more, asks ? `+${asks} more` : busy ? `+${busy} working` : ''); m.strip.className = s === 'waiting' ? 'ask' : '';
    }

    speech(o, k, dpr) { // what someone is saying, in real text
      if (this.chat) { const c = this.chat; this.balloon(o, k, dpr, c.line ? c.b : c.a, c.words[c.line]); }
      if (this.quip) this.balloon(o, k, dpr, this.quip.p, this.quip.text);
    }
    balloon(o, k, dpr, p, text) {
      const size = Math.round(14 * dpr), pad = 8 * dpr; o.font = `400 ${size}px "Atkinson Hyperlegible", system-ui, "Segoe UI", sans-serif`;
      const w = o.measureText(text).width + pad * 2, h = size + pad * 1.3, tip = p.x * k, x = Math.max(4 * dpr, Math.min(this.W * k - w - 4 * dpr, tip - w / 2)), y = Math.max(2 * dpr, (p.y - 30) * k - h);
      const box = (g, c) => { o.fillStyle = c; o.fillRect(x - g + k, y - g, w + g * 2 - k * 2, h + g * 2); o.fillRect(x - g, y - g + k, w + g * 2, h + g * 2 - k * 2); };
      box(k, INK); o.fillRect(tip - 3 * k, y + h, 6 * k, 3 * k); box(0, '#fffaf0'); o.fillRect(tip - 2 * k, y + h - k, 4 * k, 2 * k); o.fillRect(tip - k, y + h + k, 2 * k, k);
      o.fillStyle = '#2b1f2b'; o.fillText(text, x + w / 2, y + h / 2 + dpr);
    }

    names(o, k, dpr) { // real text at full resolution, so it stays sharp and any alphabet works
      const size = Math.round(15 * dpr);
      o.font = `700 ${size}px "Atkinson Hyperlegible", system-ui, "Segoe UI", sans-serif`; o.textAlign = 'center'; o.textBaseline = 'middle'; o.lineJoin = 'round'; o.lineWidth = Math.max(3, 4 * dpr); o.strokeStyle = '#1d1420';
      const placed = []; // names that would overlap move down a line
      for (const p of [...this.people.values()].sort((a, b) => a.x - b.x)) {
        if (p.x === null || p.path.length) continue;
        const away = this.roving(p) || (p.a.status === 'idle' && p.spot), d = this.desk(p.seat);
        const x = (away ? p.x : d.x) * k, y = (away ? p.y + (p.spot && p.spot[3] ? 14 : 7) : d.y + 60) * k, max = (away ? 80 : this.area / this.cols - 4) * k;
        let s = (p.a.name + (p.a.runs > 1 ? ` x${p.a.runs}` : ''));
        if (o.measureText(s).width > max) { let c = [...s]; while (c.length > 1 && o.measureText(c.join('') + '…').width > max) c.pop(); s = c.join('').trimEnd() + '…'; }
        const half = o.measureText(s).width / 2 + 3 * dpr; let cx = Math.max(half, Math.min(this.W * k - half, x));
        for (const q of placed) { const need = q[2] + half + 4 * dpr - (cx - q[0]); if (Math.abs(q[1] - y) < size && need > 0 && need < 22 * dpr && cx + need + half < this.W * k) cx += need; } // nearly fits: slide it sideways
        let ny = y; const gap = 2 * dpr, hits = () => placed.some(q => Math.abs(q[0] - cx) < q[2] + half && Math.abs(q[1] - ny) < size);
        while (hits()) ny += gap;
        placed.push([cx, ny, half]);
        o.strokeText(s, cx, ny); o.fillStyle = p.a.status === 'waiting' ? '#ffd36b' : '#fff6e3'; o.fillText(s, cx, ny);
      }
      if (this.catName && this.cat.x !== null && (this.hover || this.cat.love > 0)) { const c = this.cat, half = o.measureText(this.catName).width / 2 + 3 * dpr; let y = (c.y + 7) * k; while (placed.some(q => Math.abs(q[0] - c.x * k) < q[2] + half && Math.abs(q[1] - y) < size)) y += 2 * dpr; o.strokeText(this.catName, c.x * k, y); o.fillStyle = '#d9e85c'; o.fillText(this.catName, c.x * k, y); }
      if (this.board) { // today's finished jobs, in chalk
        const q = this.board, x = (q.x + q.w / 2) * k, font = n => `700 ${Math.round(n * k)}px "Atkinson Hyperlegible", system-ui, "Segoe UI", sans-serif`;
        o.fillStyle = '#eaf5ee'; o.font = font(6.5); o.fillText('Today', x, (q.y + 7) * k); o.font = font(13); o.fillText(String(this.tally ?? this.finished), x, (q.y + 18) * k);
      }
      this.speech(o, k, dpr);
    }
  }
  AgentOffice.STATUS = STATUS;
  AgentOffice.chime = chime; AgentOffice.birthday = birthday;
  AgentOffice.LOOT = LOOT; AgentOffice.TROPHIES = TROPHIES; AgentOffice.HATS = Object.keys(HATS);
  const painter = g => { const r = (c, x, y, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h); }; return [r, (c, x, y, w, h, hi, lo) => { r(INK, x, y, w, h); r(c, x + 1, y + 1, w - 2, h - 2); if (hi) { r(hi, x + 1, y + 1, w - 2, 1); r(hi, x + 1, y + 1, 1, h - 2); } if (lo) { r(lo, x + 1, y + h - 2, w - 2, 1); r(lo, x + w - 2, y + 1, 1, h - 2); } }]; };
  /** A small picture of a reward, a trophy or the cat in a hat. dark = not earned yet. */
  AgentOffice.picture = (el, kind, key, dark) => {
    const n = kind === 'loot' ? LOOT[key].size + 4 : 22, g = el.getContext('2d'); el.width = el.height = n; const [r, ob] = painter(g), x = n >> 1;
    if (kind === 'loot') LOOT[key].art(r, ob, x, n - 2);
    else if (kind === 'hat') { spell(r, CAT.sit, x - 6, 7, { o: '#0f0d14', b: '#2c2a36', h: '#474556', y: '#d9e85c', p: '#d98a96' }); const h = HATS[key]; if (h.length) spell(r, h, x - 1 - (h[0].length >> 1), 10 - h.length, HAT_INK); }
    else { ob('#ffd36b', x - 5, 3, 11, 8, '#fff0b8', '#c98a24'); r('#e0a93a', x - 8, 4, 3, 1); r('#e0a93a', x - 8, 5, 1, 3); r('#e0a93a', x - 7, 8, 2, 1); r('#e0a93a', x + 6, 4, 3, 1); r('#e0a93a', x + 8, 5, 1, 3); r('#e0a93a', x + 6, 8, 2, 1); ob('#e0a93a', x - 3, 10, 7, 4); r(INK, x - 1, 14, 3, 2); r('#e0a93a', x, 13, 1, 3); ob('#7a4c33', x - 5, 16, 11, 4, '#94654a'); r('#fff', x - 3, 5, 1, 4); }
    if (dark) { g.globalCompositeOperation = 'source-in'; g.fillStyle = '#3a4c70'; g.fillRect(0, 0, n, n); }
  };
  AgentOffice.portrait = (id, el) => { const g = el.getContext('2d'); el.width = 24; el.height = 24; g.drawImage(sprite(lookOf(id), 'front', 0, true), 0, 1); };
  if (!customElements.get('agent-office')) customElements.define('agent-office', AgentOffice);
  globalThis.AgentOffice = AgentOffice;
})();
