// The bot's tests: what it takes as said to it and what it answers, by themselves; walking, with no network and no
// clock; its settings; and then the whole bot beside people on wwwad-core's real server, standing and walking.
// Nothing here knows about any site's walls: for that, see tools/legs.cjs and docs/PLACING.md.
// Run with: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { settings, heard, run, start } = require('../bot.cjs');
const { landlord, AM_A_BOT } = require('../answer.cjs');
const { walker, check, facing, between } = require('../lib/route.cjs');
const { wwwadConnect } = require('wwwad-core/client/wwwad.js');
const { startServer } = require('wwwad-core/test/server.cjs');

// The place the tests run in is the example one that wwwad-core's test server uses: a street, with arrival points at
// [0.6, 0, 58] and [0.4, 0, 10.5] among others.
const PLACE = path.join(path.dirname(require.resolve('wwwad-core/test/server.cjs')), 'place.json');
const KEY = 'a-key-for-the-bot-in-its-own-tests-long-enough';
const AT = [2, 0, 50];
const O = { near: 3, hail: 12 };
const person = (name, p, more) => ({ appearance: { name, colour: '#2ee6ff' }, p, ...more });
const next = (net, type, accept = () => true, ms = 8000) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('no "' + type + '" event within ' + ms + ' ms')), ms);
  net.on(type, (data) => { if (accept(data)) { clearTimeout(timer); resolve(data); } });
});
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function present(net, name) {                        // wait until `net` has someone of this name among the people it knows of
  for (let i = 0; i < 80; i++) { const p = net.people.find((q) => q.appearance.name === name); if (p) return p; await pause(100); }
  throw new Error(name + ' never appeared');
}
// People in a test: signed in through the test server's stand-in for Google, and standing where they are put.
async function people(server, t, spots) {
  const all = {};
  for (const [name, p] of Object.entries(spots)) {
    const net = wwwadConnect({ url: server.ws, headers: { Cookie: await server.cookieFor(name.toLowerCase() + '@example.com') } });
    t.after(() => net.close());
    const done = next(net, 'welcome'); net.enter({ name, colour: '#2ee6ff' }, { p, yaw: 0 }); await done;
    all[name] = net;
  }
  return all;
}

test('what counts as said to it: anyone near, or its name from within hailing distance, and never a bot', () => {
  const me = { name: 'Echo', p: AT };
  assert.deepEqual(heard(me, person('Ada', [3, 0, 51]), 'hello', O, () => true), { text: 'hello', from: 'Ada', named: false }, 'someone standing near');
  assert.equal(heard(me, person('Ada', [10, 0, 50]), 'hello', O, () => true), null, 'eight metres off, and not by name');
  assert.deepEqual(heard(me, person('Ada', [10, 0, 50]), 'Echo, are you there?', O, () => true), { text: 'are you there?', from: 'Ada', named: true }, 'by name, from within hail; the name is taken off the front');
  assert.deepEqual(heard(me, person('Ada', [10, 0, 50]), 'are you there, echo?', O, () => true).text, 'are you there, echo?', 'the name anywhere in the line, whatever the case');
  assert.equal(heard(me, person('Ada', [40, 0, 50]), 'Echo, are you there?', O, () => true), null, 'by name, but from much too far');
  assert.equal(heard(me, person('Ada', [10, 0, 50]), 'Echoes are odd', O, () => true), null, 'a word that only begins with its name is not its name');
  assert.deepEqual(heard(me, person('Ada', [3, 0, 51]), 'Echo!', O, () => true), { text: '', from: 'Ada', named: true }, 'its name alone: heard, with nothing after it');
  assert.equal(heard(me, person('Other', [2, 0, 50], { bot: true }), 'Echo, hello', O, () => true), null, 'never another bot, however near');
  assert.equal(heard(me, person('Ada', [2, 9, 50]), 'hello', O, () => true), null, 'height counts: someone on a floor above is not near');
  assert.deepEqual(heard(me, person('A‮dA', [2, 0, 50]), '  two\nlines  ', O, () => true), { text: 'two lines', from: 'AdA', named: false }, 'names and words are cleaned');
  assert.equal(heard(me, person('Ada', [2, 0, 50]), 'x'.repeat(400), O, () => true).text.length, 280, 'and cut to the length of a line');
});

test('Bert hears the bar and his aliases across the room, never through the wall', () => {
  const bert = { name: 'Bert Shortmeasure', p: [7.62, 0, -14.5] };
  const ask = (text, p = [3.7, 0, -10.6]) => heard(bert, person('Ada', p), text, O);
  for (const name of ['Bert', 'BERTRAM', 'Shortmeasure', 'Bert Shortmeasure']) {
    assert.equal(ask(name + ', hello').text, 'hello');
  }
  assert.equal(ask('Albert!'), null);
  assert.equal(ask('hello'), null);
  assert.equal(ask('hello', [6, 0, -12.8]).text, 'hello');
  for (const p of [[6, 0, -16], [6, 0, -9.9], [9.1, 0, -14], [2, 0, -14], [6, 3, -14]]) {
    assert.equal(ask('Bert!', p), null);
  }
});

test('the offline rehearsal can follow up the tall tale', async () => {
  const { answer } = landlord();
  assert.match(await answer({ id: 1, text: '' }), /listening/);
  assert.match(await answer({ id: 1, text: 'At the ford?' }), /bridge/);
  assert.match(await answer({ id: 1, text: 'Nothing?' }), /proper chit/);
  assert.doesNotMatch(await answer({ id: 2, text: 'Nothing?' }), /proper chit/);
});

test('its settings come from the command line, and its key from the environment only', () => {
  const env = { WWWAD_BOT_KEY: KEY };
  const o = settings(['--url', 'wss://example.org/ws', '--at', '2.5,0,-17', '--yaw', '90'], env);
  assert.equal(o.replies, 'scripted');
  const args = ['--url', o.url, '--at', AT.join(','), '--replies'];
  assert.throws(() => start([...args, 'openai'], env), /Missing OpenAI key/);
  assert.throws(() => start([...args, 'unknown'], env), /--replies/);
  assert.deepEqual([o.url, o.at, o.yaw, o.near, o.hail, o.colour, o.key, o.route], ['wss://example.org/ws', [2.5, 0, -17], 90, 3, 12, '#3dff8e', KEY, undefined]);
  assert.equal(settings(['--url', o.url, '--at', AT.join(','), '--colour', '#ffb02e'], env).colour, '#ffb02e');
  const w = settings(['--url', 'ws://127.0.0.1:8780/ws', '--route', 'route.example.json', '--near', '2'], env);
  assert.deepEqual([w.route, w.at, w.near], ['route.example.json', undefined, 2]);
  assert.throws(() => settings(['--url', 'wss://example.org/ws', '--at', '2.5,0,-17'], {}), /WWWAD_BOT_KEY/);
  assert.throws(() => settings(['--url', 'https://example.org/', '--at', '2.5,0,-17'], env), /--url/);
  assert.throws(() => settings(['--url', 'wss://example.org/ws', '--at', 'the counter'], env), /--at/);
  assert.throws(() => settings(['--url', 'wss://example.org/ws'], env), /--at .* or --route/);
  assert.throws(() => settings(['--url', 'wss://example.org/ws', '--at', '1,2,3', '--route', 'r.json'], env), /not both/);
  assert.throws(() => settings(['--url', 'wss://example.org/ws', '--at', '1,2,3', '--near', 'close'], env), /--near/);
});

test('site mode handles the first nearby order, leaves outside chat alone and discloses AI locally', async t => {
  const server = await startServer({ place: PLACE, bots: { 'Bert Shortmeasure': KEY } });
  const calls = [], logs = [];
  const bot = start(['--url', server.ws, '--at', '7.62,0,-14.5', '--yaw', '180', '--replies', 'openai'],
    { WWWAD_BOT_KEY: KEY, OPENAI_API_KEY: 'test-model-key', STATE_DIRECTORY: '/var/lib/bert-shortmeasure' }, {
      log: line => logs.push(line),
      createModel({ key, dir }) {
        assert.equal(key, 'test-model-key');
        assert.equal(dir, '/var/lib/bert-shortmeasure');
        return async request => { calls.push(request); return 'One pint for the gentleman in the hat.'; };
      }
    });
  t.after(async () => { bot.close(); await server.stop(); });
  const { Ada, Ben } = await people(server, t, { Ada: [7, 0, -12.6], Ben: [7, 0, -16.3] });
  await present(Ada, 'Bert Shortmeasure');
  const outside = next(bot.net, 'say', s => s.text === 'Bert, more beer!');
  Ben.say('Bert, more beer!');
  await outside;
  const first = next(Ada, 'say', s => s.person.bot);
  Ada.say('One pint, please.');
  assert.equal((await first).text, 'One pint for the gentleman in the hat.');
  const second = next(Ada, 'say', s => s.person.bot);
  Ada.say('Are you an AI?');
  assert.equal((await second).text, AM_A_BOT);
  assert.deepEqual(calls.map(c => c.input), [[{ role: 'user', content: 'One pint, please.' }]]);
  assert.doesNotMatch(logs.join(' '), /test-model-key|pint|beer|Ada|Ben/);
});

test('angles are the protocol\'s: 0 looks along -Z, and positive turns left', () => {
  assert.deepEqual([facing([0, 0], [0, -1]), facing([0, 0], [-1, 0]), facing([0, 0], [1, 0]), Math.abs(facing([0, 0], [0, 1]))], [0, 90, -90, 180]);
  assert.deepEqual([between(170, -170), between(-170, 170), between(10, 50)], [20, -20, 40], 'the short way round');
});

test('walking a route: it stands where the route says, turns before it sets off, and never moves faster than its speed', () => {
  const route = { y: 2, speed: 1, points: [{ at: [0, 0], stop: 3, look: [0, -5] }, { at: [4, 0] }, { at: [4, 3], stop: 1 }] };
  const w = walker(route);
  assert.deepEqual([w.p, w.yaw, w.standing], [[0, 2, 0], 0, true], 'at the first point, facing what it is told to look at');
  for (let i = 0; i < 29; i++) w.step(0.1);
  assert.deepEqual(w.p, [0, 2, 0], 'still standing just before the three seconds are up');
  let last = w.p, most = 0, turnedFirst = false;
  for (let i = 0; i < 40 && w.at === 0; i++) {
    w.step(0.1);
    if (w.p[0] === 0 && Math.abs(w.yaw) > 1) turnedFirst = true;      // turning on the spot towards +X before the first step
    most = Math.max(most, Math.hypot(w.p[0] - last[0], w.p[2] - last[2])); last = w.p;
  }
  assert.ok(turnedFirst, 'it turned before walking');
  assert.ok(most <= 0.1 + 1e-9 && most > 0.09, 'a tenth of a second is a tenth of a metre at 1 m/s, got ' + most);
  for (let i = 0; i < 600 && !(w.at === 0 && w.standing); i++) { w.step(0.1); assert.equal(w.p[1], 2, 'always at the route\'s height'); }
  assert.deepEqual([w.at, w.p], [0, [0, 2, 0]], 'round the last point and back to the first');

  w.restart(); for (let i = 0; i < 45; i++) w.step(0.1);     // walking east now
  const where = w.p;
  w.hold(2, [where[0], where[2] - 3]);                       // someone speaks from the north
  for (let i = 0; i < 15; i++) w.step(0.1);
  assert.deepEqual(w.p, where, 'it stands still for them');
  assert.ok(Math.abs(w.yaw) < 1, 'and has turned to face them, yaw ' + w.yaw);
  for (let i = 0; i < 20; i++) w.step(0.1);
  assert.ok(w.p[0] > where[0], 'and then walks on');
});

test('a route that makes no sense is refused in words that say what is wrong, and the example route makes sense', () => {
  assert.throws(() => check({ speed: 1, points: [] }), /"y"/);
  assert.throws(() => check({ y: 0, speed: 0, points: [] }), /"speed"/);
  assert.throws(() => check({ y: 0, speed: 1, points: [{ at: [0, 0] }] }), /two points/);
  assert.throws(() => check({ y: 0, speed: 1, points: [{ at: [0, 0] }, { at: [1] }] }), /point 1/);
  assert.throws(() => check({ y: 0, speed: 1, points: [{ at: [0, 0] }, { at: [0, 0] }] }), /same spot/);
  const example = check(require('../route.example.json'));
  assert.ok(example.speed >= 0.8 && example.speed <= 1.6, 'a walking pace');
});

test('standing, beside people on a real server: it joins under its owner\'s name, and answers those who speak to it', async (t) => {
  const server = await startServer({ place: PLACE, bots: { 'Bert Shortmeasure': KEY, Other: KEY + '-2' } });
  const log = [], errors = [];
  const bot = run(settings(['--url', server.ws, '--at', AT.join(','), '--yaw', '90'], { WWWAD_BOT_KEY: KEY }), { inside: () => true, log: (line) => log.push(line) });
  bot.net.on('error', (e) => errors.push(e.code));
  const other = wwwadConnect({ url: server.ws, headers: { Authorization: 'Bearer ' + KEY + '-2' } });
  other.on('watching', () => other.enter({ name: 'x', colour: '#ffffff' }, { p: [2.5, 0, 50], yaw: 0 }));       // another bot, right beside it
  t.after(async () => { other.close(); bot.close(); await server.stop(); });
  // Ben is beside it; Ada is 8 m away, within hail and not near; Cy is far down the street.
  const { Ada: ada, Ben: ben, Cy: cy } = await people(server, t, { Ada: [0.6, 0, 58], Ben: [3, 0, 51], Cy: [0.4, 0, 10.5] });
  await present(ada, 'Other');
  const bert = await present(ada, 'Bert Shortmeasure');
  assert.deepEqual([bert.bot, bert.p, bert.yaw], [true, AT, 90]);
  assert.deepEqual(bert.appearance, { name: 'Bert Shortmeasure', colour: '#3dff8e' });

  const said = [];
  ada.on('say', (s) => { if (s.person.bot && s.person.appearance.name === 'Bert Shortmeasure') said.push(s.text); });
  ada.say('nobody in particular is being spoken to');        // not near, and not by name
  cy.say('Bert Shortmeasure, can you hear me from here?');         // by name, but from much too far
  other.say('Bert Shortmeasure, I am a bot standing next to you'); // a bot: never answered
  await pause(1200);
  assert.deepEqual(said, [], 'none of those is said to it');

  ben.say('one small beer, please');                      // near
  ada.say('Bert Shortmeasure, the same again');                    // by name
  ben.say('are you a real person?');
  for (let i = 0; i < 80 && said.length < 3; i++) await pause(100);
  assert.deepEqual(said.slice().sort(), ['Small Beer. Twopence, when you have it.', 'One Larger Beer. Fourpence. Mind the lip on that glass.', AM_A_BOT].sort(), 'each is answered');       // two people's lines may reach the bot in either order
  assert.ok(said.indexOf('Small Beer. Twopence, when you have it.') < said.indexOf(AM_A_BOT), 'one person\'s lines are answered in the order they said them');
  assert.deepEqual(errors, [], 'and the server refused none of it');
  assert.ok(log.some((line) => line === 'Bert is standing at 2, 0, 50'), log.join(' | '));
  assert.ok(!/Ada|Ben|one small beer/.test(log.join(' ')), 'the log has no names and nothing anyone said');
});

test('an answer may take time, and one that fails is logged and nothing is said', async (t) => {
  const server = await startServer({ place: PLACE, bots: { Echo: KEY } });
  const log = [];
  const slow = async (line) => { await pause(300); if (line.text === 'break') throw new Error('the answering failed'); return 'after a while: ' + line.text; };
  const bot = run(settings(['--url', server.ws, '--at', AT.join(',')], { WWWAD_BOT_KEY: KEY }), { inside: () => true, log: (line) => log.push(line), reply: slow });
  t.after(async () => { bot.close(); await server.stop(); });
  const { Ben: ben } = await people(server, t, { Ben: [3, 0, 51] });
  await present(ben, 'Echo');
  const reply = next(ben, 'say', (s) => s.person.bot);
  ben.say('break'); ben.say('hello');
  assert.equal((await reply).text, 'after a while: hello');
  assert.doesNotMatch(log.join(' '), /the answering failed/);
  assert.ok(log.includes('could not work out an answer'), log.join(' | '));
});

test('walking, beside people on a real server: it is seen to walk its round, and stops for those who speak to it', async (t) => {
  const server = await startServer({ place: PLACE, bots: { Echo: KEY } });
  const log = [], errors = [];
  const bot = run(settings(['--url', server.ws, '--route', path.join(__dirname, 'route.json')], { WWWAD_BOT_KEY: KEY }), { inside: () => true, log: (l) => log.push(l) });
  bot.net.on('error', (e) => errors.push(e.code));
  t.after(async () => { bot.close(); await server.stop(); });
  const { Ada: ada } = await people(server, t, { Ada: [0.6, 0, 58] });      // 8 m from its first stop: within hail, not near
  const echo = await present(ada, 'Echo');
  assert.deepEqual([echo.bot, echo.p[1]], [true, 0]);

  // It is seen to move, in steps no bigger than its speed allows, and to go by the other points of its round.
  const seen = [echo.p.slice()]; let biggest = 0;
  ada.on('move', (p) => { if (p !== echo) return; biggest = Math.max(biggest, Math.hypot(p.p[0] - seen.at(-1)[0], p.p[2] - seen.at(-1)[2])); seen.push(p.p.slice()); });
  await pause(6500);                                         // the lap is 1.5 s standing and 13.7 m at 4 m/s, with three turns: about 6 s
  assert.ok(seen.length > 30, 'many moves were relayed, got ' + seen.length);
  assert.ok(biggest < 4 * 0.35, 'no step bigger than a few ticks\' walking, got ' + biggest);
  assert.ok(seen.some((p) => Math.hypot(p[0] - 6, p[2] - 54) < 0.5) && seen.some((p) => Math.hypot(p[0] - 6, p[2] - 50) < 0.5), 'it went by the other two points');
  assert.deepEqual(errors, [], 'and the server refused none of it');

  const reply = next(ada, 'say', (s) => s.person.bot);
  ada.say('Good evening, echo!');                            // by name, within hail
  assert.equal((await reply).text, 'Evening. Take the stool by the hearth. That one’s got all its legs.');
  const stood = echo.p.slice(); await pause(1500);
  assert.ok(Math.hypot(echo.p[0] - stood[0], echo.p[2] - stood[2]) < 0.6, 'it stops for the person who spoke');
  const toAda = facing([echo.p[0], echo.p[2]], [0.6, 58]);
  assert.ok(Math.abs(between(echo.yaw, toAda)) < 5, 'and turns to face them: yaw ' + echo.yaw + ', Ada is at ' + toAda);
  assert.ok(log.some((l) => l === 'Bert is walking a round of 3 points and 14 m'), log.join(' | '));
});

test('a guest leaving during a model request gets no public reply', { timeout: 15000 }, async t => {
  const server = await startServer({ place: PLACE, bots: { Bert: KEY } });
  const began = Promise.withResolvers(), pending = Promise.withResolvers();
  const bar = landlord({ model: () => { began.resolve(); return pending.promise; } });
  const bot = run(settings(['--url', server.ws, '--at', AT.join(',')], { WWWAD_BOT_KEY: KEY }),
    { bar, inside: () => true, log: () => {} });
  t.after(async () => { bot.close(); await server.stop(); });
  const { Ben, Ada } = await people(server, t, { Ben: [3, 0, 51], Ada: [0.6, 0, 58] });
  await present(Ben, 'Bert');
  const visitor = await present(bot.net, 'Ben');
  const said = [];
  Ada.on('say', s => { if (s.person.bot) said.push(s.text); });
  Ben.say('One beer.');
  await began.promise;
  const left = next(bot.net, 'leave', p => p === visitor);
  Ben.leave();
  await left;
  pending.resolve('Fourpence.');
  Ada.say('Bert, are you human?');
  await next(Ada, 'say', s => s.text === AM_A_BOT);
  assert.deepEqual(said, [AM_A_BOT]);
});
