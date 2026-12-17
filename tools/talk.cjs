#!/usr/bin/env node
// Talk to the bot from the terminal, with nothing set up: no site, no key, no sign-in. It starts wwwad-core's server
// on this machine as the tests do, puts the bot in it, stands you beside the bot, and then says whatever you type and
// prints whatever the bot says. For trying a change to answer.cjs quickly. To see the bot, run it in a site's page
// (docs/RUNNING.md).
//
//   npm run talk:site
//   npm run talk:site -- --place ../my-site/place.json --at 5,1.5,-8
//   npm run talk:site -- --route route.example.json --place ../my-site/place.json
//
//   --place   the place to run in: a site's place.json. Default: the example place that comes with wwwad-core.
//   --name    the bot's name, as a site's owner would give it. Default Bert.
//   Anything else is passed to the bot (--at, --yaw, --route, --near, --hail, --colour). With neither --at nor --route
//   it stands at the place's first arrival point.
//
// Lines you type are said by you, standing one metre from where the bot starts. A walking bot walks off: once it is
// more than a few metres away, use its name ("Bert, hello") to be heard.
const path = require('node:path');
const readline = require('node:readline');
const crypto = require('node:crypto');
const { wwwadConnect } = require('wwwad-core/client/wwwad.js');
const { startServer } = require('wwwad-core/test/server.cjs');
const { settings, run } = require('../bot.cjs');

(async () => {
  const argv = process.argv.slice(2), mine = { place: path.join(path.dirname(require.resolve('wwwad-core/test/server.cjs')), 'place.json'), name: 'Bert' }, rest = [];
  for (let i = 0; i < argv.length; i += 2) { const k = argv[i].replace(/^--/, ''); if (k in mine) mine[k] = argv[i + 1]; else rest.push(argv[i], argv[i + 1]); }
  const place = require(path.resolve(mine.place));
  if (!rest.includes('--at') && !rest.includes('--route')) rest.push('--at', place.arrivals[0].p.join(','), '--yaw', String(place.arrivals[0].yaw || 0));
  const key = crypto.randomBytes(32).toString('base64url');      // made for this run and never shown
  const server = await startServer({ place: path.resolve(mine.place), bots: { [mine.name]: key } });
  let stopping = false;
  const bot = run(settings(['--url', server.ws, ...rest], { WWWAD_BOT_KEY: key }), { inside: () => true, log: (line) => { if (!stopping) console.log('  [bot] ' + line); } });
  const you = wwwadConnect({ url: server.ws, headers: { Cookie: await server.cookieFor('ada@example.com') } });
  const stop = async () => { stopping = true; you.close(); bot.close(); await server.stop(); process.exit(0); };
  you.on('say', ({ person, text, mine: own }) => { if (!own) console.log(person.appearance.name + (person.bot ? ' [bot]' : '') + ': ' + text); });
  you.on('error', ({ code, message }) => console.log('  [server] ' + code + ' (' + message + ')'));
  you.on('join', (person) => {
    if (!person.bot || you.state === 'present') return;
    you.enter({ name: 'You', colour: '#2ee6ff' }, { p: [person.p[0] + 1, person.p[1], person.p[2]], yaw: 90 });
  });
  you.on('welcome', () => {
    console.log('You are standing beside ' + mine.name + ' in ' + place.name + '. Type a line and press Enter; Ctrl-C to stop.');
    const lines = readline.createInterface({ input: process.stdin });
    lines.on('line', (line) => { if (line.trim()) you.say(line); });
    lines.on('close', () => setTimeout(stop, 3000));         // the end of piped input: give the bot time to answer the last line
  });
  process.on('SIGINT', stop);
})().catch((err) => { console.error('talk: ' + err.message); process.exit(1); });
