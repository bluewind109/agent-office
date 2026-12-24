// How people, the cat, hats and rewards are drawn, pixel by pixel.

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
