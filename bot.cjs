#!/usr/bin/env node
// Bert's WWWAD connection. Production hearing is confined to the taproom.
// The terminal audition uses the same landlord without joining a site.
// It is an ordinary client of the protocol (wwwad-core's client/wwwad.js, the same file a page uses), let in by a key
// that the site's owner gave it: see wwwad-core's docs/BOTS.md.
//
//   node bot.cjs --url wss://example.org/ws --at 5,1.5,-8 --yaw 180
//   node bot.cjs --url wss://example.org/ws --route route.example.json
//
//   --url      the site's WebSocket address: its page's address with wss:// (or ws://) and /ws
//   --at       where to stand, x,y,z in the site's metres. Give this or --route, not both.
//   --yaw      which way to face when standing, in degrees (0 looks along -Z, positive turns left). Default 0.
//   --route    a file that says where to walk: see lib/route.cjs and route.example.json.
//   --colour   its colour, as #rrggbb. Default #3dff8e, Tallowwick's standard green.
//   --near     how close someone must be for anything they say to count as said to the bot, in metres. Default 3.
//   --hail     how close someone must be for the bot to answer to its name, in metres. Default 12.
//   --replies  scripted (default) or openai (paid, requires OPENAI_API_KEY).
//
// The key comes from the environment and not from the command line, where anyone on the machine could read it.
// The bot's name is not set here: the site's owner chose it, in the site's list of bots, and the server tells the bot.
//
// What counts as said to it, since everything said in a place is heard by everyone there:
//   - anything said by someone within --near metres of it, or
//   - anything with its name in it, from someone within --hail metres: "Bert, hello".
// It never answers another bot, or two bots would talk for ever, and it never says more than the server allows (one
// line every two seconds or so; the rest wait their turn, and beyond a few they are dropped).
// What it logs: that it arrived, and what went wrong. Never what anyone said, or who said it.

const fs = require('node:fs');
const { wwwadConnect, wwwadCleanText, wwwadCleanName, WWWAD_SAY_LENGTH } = require('wwwad-core/client/wwwad.js');
const { walker, length } = require('./lib/route.cjs');
const { landlord } = require('./answer.cjs');
const { openAI } = require('./lib/openai.cjs');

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
  const replies = given.replies ?? 'scripted';
  if (!['scripted', 'openai'].includes(replies)) throw new Error('--replies must be scripted or openai');
  const number = (name, otherwise) => { const n = given[name] === undefined ? otherwise : Number(given[name]); if (!Number.isFinite(n)) throw new Error('--' + name + ' must be a number'); return n; };
  const o = { url: given.url, key: env.WWWAD_BOT_KEY, replies, colour: given.colour || '#3dff8e', near: number('near', 3), hail: number('hail', 12) };
  if (given.route !== undefined) return { ...o, route: given.route };
  const at = given.at.split(',').map(Number);
  if (at.length !== 3 || !at.every(Number.isFinite)) throw new Error('--at must be three numbers, like 5,1.5,-8');
  return { ...o, at, yaw: number('yaw', 0) };
}

// --- was that said to the bot? ------------------------------------------------------------
// Returns what answer.cjs is given, { text, from, named }, or null if the line was not said to the bot.
// `me` is { name, p }: the bot's name and where it is now. Kept apart from the network so that it can be tested by itself.
function inPub([x, y, z]) {
  return x >= 2.2 && x <= 9 && Math.abs(y) < 0.5 && z >= -15.9 && z <= -10;
}

function heard(me, person, text, o, inside = inPub) {
  if (person.bot || !inside(person.p)) return null;
  let said = wwwadCleanText(text, WWWAD_SAY_LENGTH);
  const registered = me.name.replace(/[.*+?^\x24{}()|[\]\\]/g, '\\$&');
  const names = new RegExp('(?<![\\p{L}\\p{N}])(?:' + registered + '|(?:Bertram|Bert)(?: Shortmeasure)?|Shortmeasure)(?![\\p{L}\\p{N}])', 'iu');
  const match = names.exec(said), named = !!match;
  const far = Math.hypot(person.p[0] - me.p[0], person.p[1] - me.p[1], person.p[2] - me.p[2]);                  // height counts: someone on a floor above is not near
  if (!said || far > (named ? Math.max(o.hail, o.near) : o.near)) return null;
  if (match?.index === 0) said = said.slice(match[0].length).replace(/^[\s,:;.!?-]+/, '');                       // "Bert, hi" is heard as "hi"
  return { text: said, from: wwwadCleanName(person.appearance.name), named };
}

// --- running ------------------------------------------------------------------------------
// o is the settings. The tests pass their own log and clock, and their own answer in place of answer.cjs.
function run(o, { log = console.log, now = () => Date.now(), inside = inPub, bar = landlord({ now, log }), reply = bar.answer } = {}) {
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

  function current({ person, started }) {
    return net.state === 'present' && now() - started <= 10000 &&
      net.people.includes(person) && inside(person.p);
  }

  function sayNext() {                                     // say the answer that has waited longest, if the server would take it now
    sayTimer = null;
    while (waiting.length && !current(waiting[0])) waiting.shift();
    if (!waiting.length || net.state !== 'present') { waiting.length = 0; return; }
    const wait = lastSaid + SAY_EVERY_MS - now();
    if (wait > 0) { sayTimer = setTimeout(sayNext, wait); return; }
    net.say(waiting.shift().said); lastSaid = now();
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
  net.on('welcome', () => log('Bert' + (feet ? ' is walking a round of ' + route.points.length + ' points and ' + Math.round(length(route)) + ' m' : ' is standing at ' + o.at.join(', '))));
  net.on('say', async ({ person, text, mine }) => {
    if (mine || name === null || net.state !== 'present') return;
    const line = heard({ name, p: where() }, person, text, o, inside);
    if (line === null || waiting.length + working >= MOST_WAITING) return;
    const started = now();
    let said = null;
    working++;
    try { said = await reply({ ...line, name, id: person.id }); } catch { log('could not work out an answer'); }
    working--;
    said = wwwadCleanText(said === null || said === undefined ? '' : String(said), WWWAD_SAY_LENGTH).slice(0, WWWAD_SAY_LENGTH);
    if (!said || !current({ person, started })) return;
    if (feet) feet.hold(STAND_S, [person.p[0], person.p[2]]);      // stop and turn to whoever spoke
    waiting.push({ said, person, started });
    if (!sayTimer) sayNext();
  });
  function gone(person) {
    bar.forget(person.id);
    for (let i = waiting.length - 1; i >= 0; i--) {
      if (waiting[i].person === person) waiting.splice(i, 1);
    }
  }
  net.on('leave', gone);
  net.on('move', person => { if (!inside(person.p)) gone(person); });
  net.on('error', () => log('The site refused a request.'));
  function reset() {
    bar.clear();
    waiting.length = 0;
    clearTimeout(sayTimer);
    sayTimer = null;
    name = null;
  }
  net.on('status', ({ state }) => {
    if (state !== 'closed') return;
    reset();
    if (!closing) log('Not connected. Trying again. Check the address and the key if this continues.');
  });
  return { close() { closing = true; clearInterval(walkTimer); reset(); net.close(); }, net, feet };
}

// Keep paid replies opt-in even when an API key is already in the environment.
function start(argv, env, { log = console.log, createModel = openAI } = {}) {
  const o = settings(argv, env);
  const model = o.replies === 'openai' ? createModel({
    key: env.OPENAI_API_KEY, dir: env.STATE_DIRECTORY, log
  }) : null;
  const bot = run(o, { log, bar: landlord({ model, log }) });
  log(model ? 'OpenAI replies enabled.' : 'Scripted replies enabled.');
  return bot;
}

if (require.main === module) {
  let bot;
  try { bot = start(process.argv.slice(2), process.env); } catch (err) { console.error('bot: ' + err.message); process.exit(2); }
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { bot.close(); process.exit(0); });
}

module.exports = { settings, heard, run, start, inPub };
