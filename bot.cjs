#!/usr/bin/env node
// A World-wide WAD bot to start your own from. It joins a place, stands where it is told or walks a fixed round, and
// answers what is said to it. What it answers is in answer.cjs, and as it comes that is an echo: "Ada: hello".
// It is an ordinary client of the protocol (wwwad-core's client/wwwad.js, the same file a page uses), let in by a key
// that the site's owner gave it: see wwwad-core's docs/BOTS.md.
//
//   WWWAD_BOT_KEY=<the key>  node bot.cjs --url wss://example.org/ws --at 5,1.5,-8 --yaw 180
//   WWWAD_BOT_KEY=<the key>  node bot.cjs --url wss://example.org/ws --route route.example.json
//
//   --url      the site's WebSocket address: its page's address with wss:// (or ws://) and /ws
//   --at       where to stand, x,y,z in the site's metres. Give this or --route, not both.
//   --yaw      which way to face when standing, in degrees (0 looks along -Z, positive turns left). Default 0.
//   --route    a file that says where to walk: see lib/route.cjs and route.example.json.
//   --colour   its colour, as #rrggbb. Default #f5f0e4.
//   --near     how close someone must be for anything they say to count as said to the bot, in metres. Default 3.
//   --hail     how close someone must be for the bot to answer to its name, in metres. Default 12.
//
// The key comes from the environment and not from the command line, where anyone on the machine could read it.
// The bot's name is not set here: the site's owner chose it, in the site's list of bots, and the server tells the bot.
//
// What counts as said to it, since everything said in a place is heard by everyone there:
//   - anything said by someone within --near metres of it, or
//   - anything with its name in it, from someone within --hail metres: "Echo, hello".
// It never answers another bot, or two bots would talk for ever, and it never says more than the server allows (one
// line every two seconds or so; the rest wait their turn, and beyond a few they are dropped).
// What it logs: that it arrived, and what went wrong. Never what anyone said, or who said it.

const fs = require('node:fs');
const { wwwadConnect, wwwadCleanText, wwwadCleanName, WWWAD_SAY_LENGTH } = require('wwwad-core/client/wwwad.js');
const { walker, length } = require('./lib/route.cjs');
const { answer } = require('./answer.cjs');

// --- settings ---------------------------------------------------------------------------
function settings(argv, env) {
  const given = {};
  for (let i = 0; i < argv.length; i += 2) {
    if (!argv[i].startsWith('--') || argv[i + 1] === undefined) throw new Error('expected --name value pairs, at "' + argv[i] + '"');
    given[argv[i].slice(2)] = argv[i + 1];
  }
  if (!/^wss?:\/\//.test(given.url || '')) throw new Error('--url must be the site\'s WebSocket address, like wss://example.org/ws');
  if ((given.at === undefined) === (given.route === undefined)) throw new Error('give --at (where to stand) or --route (a file that says where to walk), and not both');
  if (!env.WWWAD_BOT_KEY) throw new Error('set WWWAD_BOT_KEY to the key the site\'s owner gave this bot');
  const number = (name, otherwise) => { const n = given[name] === undefined ? otherwise : Number(given[name]); if (!Number.isFinite(n)) throw new Error('--' + name + ' must be a number'); return n; };
  const o = { url: given.url, key: env.WWWAD_BOT_KEY, colour: given.colour || '#f5f0e4', near: number('near', 3), hail: number('hail', 12) };
  if (given.route !== undefined) return { ...o, route: given.route };
  const at = given.at.split(',').map(Number);
  if (at.length !== 3 || !at.every(Number.isFinite)) throw new Error('--at must be three numbers, like 5,1.5,-8');
  return { ...o, at, yaw: number('yaw', 0) };
}

// --- was that said to the bot? ------------------------------------------------------------
// Returns what answer.cjs is given, { text, from, named }, or null if the line was not said to the bot.
// `me` is { name, p }: the bot's name and where it is now. Kept apart from the network so that it can be tested by itself.
function heard(me, person, text, o) {
  if (person.bot) return null;
  let said = wwwadCleanText(text, WWWAD_SAY_LENGTH);
  const name = me.name.toLowerCase(), found = said.toLowerCase().indexOf(name);
  const letter = (c) => /[\p{L}\p{N}]/u.test(c);
  const named = found >= 0 && !letter(said.charAt(found - 1)) && !letter(said.charAt(found + name.length));      // "Echo, hi" and "hi echo", but not "Echoes are odd"
  const far = Math.hypot(person.p[0] - me.p[0], person.p[1] - me.p[1], person.p[2] - me.p[2]);                  // height counts: someone on a floor above is not near
  if (!said || far > (named ? Math.max(o.hail, o.near) : o.near)) return null;
  if (named && found === 0) said = said.slice(name.length).replace(/^[\s,:;.!?-]+/, '');                       // "Echo, hi" is heard as "hi"
  return { text: said, from: wwwadCleanName(person.appearance.name), named };
}

// --- running ------------------------------------------------------------------------------
// o is the settings. The tests pass their own log and clock, and their own answer in place of answer.cjs.
function run(o, { log = console.log, now = () => Date.now(), reply = answer } = {}) {
  const STEP_MS = 100;                                     // a walking bot moves ten times a second, which is as often as the client sends
  const SAY_EVERY_MS = 2200;                               // the server allows a line every two seconds
  const MOST_WAITING = 5;                                  // more answers than this, waiting or being worked out, are dropped and not saved up
  const STAND_S = 6;                                       // how long a walking bot stands facing someone it has answered
  const route = o.route ? JSON.parse(fs.readFileSync(o.route, 'utf8')) : null;
  const feet = route ? walker(route) : null;               // null for a bot that stands
  const where = () => (feet ? feet.p : o.at), facing = () => (feet ? feet.yaw : o.yaw);
  const net = wwwadConnect({ url: o.url, headers: { Authorization: 'Bearer ' + o.key }, firstTries: Infinity });       // keep trying for ever: the site may start after the bot does
  const waiting = [];
  let name = null, lastSaid = 0, lastStep = now(), sayTimer = null, working = 0, closing = false;

  function sayNext() {                                     // say the answer that has waited longest, if the server would take it now
    sayTimer = null;
    if (!waiting.length || net.state !== 'present') { waiting.length = 0; return; }
    const wait = lastSaid + SAY_EVERY_MS - now();
    if (wait > 0) { sayTimer = setTimeout(sayNext, wait); return; }
    net.say(waiting.shift()); lastSaid = now();
    if (waiting.length) sayTimer = setTimeout(sayNext, SAY_EVERY_MS);
  }

  const walkTimer = feet && setInterval(() => {            // walk on by however long it has been, and tell the server where the bot is now
    const t = now(), seconds = Math.min(1, (t - lastStep) / 1000); lastStep = t;
    if (net.state !== 'present') return;                   // not there: it does not walk while nobody can see it
    feet.step(seconds);
    net.move(feet.p, feet.yaw, 0);                         // the client sends this on only if it has changed
  }, STEP_MS);

  net.on('watching', ({ account }) => {                    // connected, or connected again. The server says which bot this key is; then join in.
    if (!account) { log('connected, but the server does not know this bot: is the key in the site\'s list of bots?'); return; }
    name = account.name;
    if (feet) feet.restart();                              // from the start of the round: the server puts it where it asks, and refuses jumps afterwards
    net.enter({ name, colour: o.colour }, { p: where(), yaw: facing() });
  });
  net.on('welcome', () => log(name + (feet ? ' is walking a round of ' + route.points.length + ' points and ' + Math.round(length(route)) + ' m' : ' is standing at ' + o.at.join(', '))));
  net.on('say', async ({ person, text, mine }) => {
    if (mine || name === null || net.state !== 'present') return;
    const line = heard({ name, p: where() }, person, text, o);
    if (line === null || waiting.length + working >= MOST_WAITING) return;
    let said = null;
    working++;
    try { said = await reply({ ...line, name }); } catch (err) { log('could not work out an answer: ' + err.message); }
    working--;
    said = wwwadCleanText(said === null || said === undefined ? '' : String(said), WWWAD_SAY_LENGTH).slice(0, WWWAD_SAY_LENGTH);
    if (!said || net.state !== 'present') return;
    if (feet) feet.hold(STAND_S, [person.p[0], person.p[2]]);      // stop and turn to whoever spoke
    waiting.push(said);
    if (!sayTimer) sayNext();
  });
  net.on('error', ({ code, message }) => log('the server said: ' + code + ' (' + message + ')'));
  net.on('status', ({ state }) => { if (state === 'closed' && !closing) log('not connected; trying again. If this goes on, check the address and the key.'); });
  return { close() { closing = true; clearInterval(walkTimer); clearTimeout(sayTimer); net.close(); }, net, feet };
}

if (require.main === module) {
  let bot;
  try { bot = run(settings(process.argv.slice(2), process.env)); } catch (err) { console.error('bot: ' + err.message); process.exit(2); }
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { bot.close(); process.exit(0); });
}

module.exports = { settings, heard, run };
