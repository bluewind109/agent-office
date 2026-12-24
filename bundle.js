// The office is written in small files in public/office/, and pages load it as one office.js.
// The server joins the files when a page asks for them, so there is nothing to build.
//
//   node bundle.js my-page/office.js     writes that one file, for a page with no server
'use strict';
const fs = require('node:fs'), path = require('node:path');
const PARTS = ['data', 'sprites', 'office', 'room', 'light', 'people', 'cat', 'events', 'mini', 'start'];
const ABOUT = `/* <agent-office> : a top-down pixel office where every agent has a desk.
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
 */`;
const bundle = () => `${ABOUT}\n(() => {\n'use strict';\n${PARTS.map(p => `// ---- ${p}.js\n${fs.readFileSync(path.join(__dirname, 'public', 'office', `${p}.js`), 'utf8')}`).join('\n')}})();\n`;
module.exports = { bundle, PARTS };
if (require.main === module) {
  const to = process.argv[2]; if (!to) { console.log('Where to? Like this: node bundle.js my-page/office.js'); process.exit(1); }
  fs.writeFileSync(to, bundle()); console.log(`Wrote ${to}`);
}
