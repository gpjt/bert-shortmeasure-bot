# Working on this bot

This is a World-wide WAD bot: a Node program that joins a place on
somebody's site, stands or walks there, and answers what is said to it.
It began as a copy of `gpjt/wwwad-bot-template`.

Read `README.md` first for what is here, then the comments at the top
of `bot.cjs` and `answer.cjs`. `node_modules/wwwad-core/docs/BOTS.md`
says what a bot is to a site. The project this belongs to is described
in `gpjt/world-wide-wad` (`DESIGN.md` there); you do not need it to
work here.

This file is for any coding agent. If the owner gives you a rule for
this project, or you learn something the next agent will need, add it
here.

## Bert Shortmeasure

Read `docs/DESIGN.md` before changing Bert's character, hearing or
spending limits. Keep the full history in `docs/BACKSTORY.md` under
version control. It contains spoilers. Consult it when writing Bert's
tall tales and the occasional clue. Keep the full account out of model
prompts and logs. The bot must run without reading the author’s notes.
Repeated visits should reward the visitor's memory without storing
transcripts.

Keep `TEMPLATE-NOTES.md` updated for the bot template maintainer while
this project is underway. Distinguish code inspection, tests and owner
reports. The owner will hand it over when we're done.

## What you may change freely, and what you may not

- **Yours to change:** everything here outside `node_modules/`.
- **Not yours to change:** anything under `node_modules/`. The bot
  talks to a site with `wwwad-core`'s client, which sites' pages use
  too. It is pinned to a commit in `package.json`. If it seems wrong,
  tell the owner; do not patch a copy.
- **Start in `answer.cjs`.** Most of what an owner wants ("make it a
  shopkeeper", "have it tell the time") is a change to what the bot
  answers, and needs nothing else touched.

## Rules

- **The bot's key is a secret. It never goes in the repository, on a
  command line, in a log, or in a conversation with an agent.** It
  lives in a file on the machine that runs the bot, made by a command
  that does not show it (`docs/RUNNING.md`). Do not ask the owner to
  paste it to you, and do not ask for the output of a command that
  would show it. The same goes for any other key the bot comes to need,
  such as one for a language model.
- **A site's owner decides whether the bot comes in, and under what
  name.** Do not try to join a site that has not listed the bot. The
  name visitors see is the owner's choice and is not set here.
- **It should be able to say what it is** (a strong recommendation;
  the owner decides). Everyone sees the BOT mark; beyond that, someone
  who asks whether they are talking to a program gets a straight
  answer. Keep that rule in `answer.cjs`, and its test, unless the
  owner has knowingly chosen otherwise.
- **Never answer another bot** (`person.bot`), or two bots will talk
  for ever. `bot.cjs` already refuses; do not undo it.
- **Stay within what the server allows.** A line every two seconds or
  so (the bot queues its answers to keep to this), and no jumps: a
  walking bot moves at a walking pace along its route. A bot that is
  refused gets an `error` event, which is logged.
- **Names and chat are text typed by strangers.** `bot.cjs` cleans
  them (`wwwadCleanText`, `wwwadCleanName`) before `answer.cjs` sees
  them. They are still untrusted: never run them, never build a file
  path, a command or a query from them, and if they are passed to a
  language model, treat what comes back as untrusted too.
- **The log holds no names and nothing anyone said.** Keep it so. If
  the owner wants conversations kept, that is a decision for them to
  make knowingly, and visitors should be told.
- **The server knows nothing of walls.** It will let the bot stand
  inside one or walk through it. After changing where the bot stands or
  walks, check it against the site as `docs/PLACING.md` says, and look
  at it in the site's page. The bot's own tests cannot see walls.
- **Nothing about the bot belongs in a site's repository**, and
  nothing of a site's belongs here except the numbers for where the bot
  stands or walks.
- **`lib/route.cjs` has no network and no clock**, so it can be tested
  by stepping it. Keep it so.
- **Every command the owner must run goes in a command block**, not
  only in a sentence. A command that waits for something to be typed
  (`read`) gets a block to itself: pasted together with the lines after
  it, it can take the next line as its answer.
- Commit or push only when the owner asks.

## Commands

```
npm install
npm test            # everything: what it hears and answers, walking, and the bot on a real server
npm run talk        # talk to it from the terminal; nothing needs setting up
```

`npm test` and `npm run talk` start `wwwad-core`'s real server on this
machine, which needs `uv`. The server in the tests has a stand-in for
Google sign-in and three people who may join: ada, ben and
cy@example.com.

To try one thing quickly, pipe lines in:

```
printf 'hello\nEcho, what are you?\n' | npm run -s talk
```

## How the code is laid out

- `bot.cjs`: `settings(argv, env)` reads the command line and takes
  the key from the environment; `heard(me, person, text, o)` decides
  whether a line was said to the bot and returns what `answer` is
  given; `run(o, { log, now, reply })` connects, joins, walks if there
  is a route, and says the answers in turn. Tests pass their own `log`,
  clock and `reply`.
- `answer.cjs`: `answer(heard)` returns a string, or null to say
  nothing, or a promise of either.
- `lib/route.cjs`: `walker(route)` with `step(seconds)`, `restart()`,
  `hold(seconds, look)`, and `p`, `yaw`, `at`, `standing`.
- Positions are `[x, y, z]` in the site's metres; `y` is up. A yaw is
  in degrees: 0 looks along -Z and positive turns left.
- From core's client: `net.on('watching' | 'welcome' | 'say' | 'join' |
  'leave' | 'move' | 'error' | 'status', ...)`, `net.enter`,
  `net.move`, `net.say`, `net.people`, `net.state`. The comment at the
  top of `node_modules/wwwad-core/client/wwwad.js` describes them.

## Things that are easy to get wrong

- **After a reconnection the bot joins again from the start.** The
  server puts a bot where it asks to be when it enters and refuses
  jumps afterwards, so a walking bot restarts its round. Do not try to
  resume from where it was.
- **Everything said in a place is heard by everyone in it.** There are
  no private messages. `heard` in `bot.cjs` is the whole of how the bot
  decides a line was meant for it.
- **Two people's lines can reach the bot in either order.** Tests must
  not assume otherwise.
- **An answer that takes long** (a model) arrives after the speaker
  may have walked off or others have spoken. The bot drops answers
  beyond five waiting; think about what a late answer should look like.
- **`--at` and the route's `y`** are where the bot's feet are. On a
  raised floor that is the floor's height, as the site's position
  readout gives it.

## Helping the owner run the bot

`docs/RUNNING.md` has the steps. The commands run on the owner's
machine, usually typed by them. Give one step at a time, each command
in a command block, say what it should print, and wait to hear what
happened. Follow the guide; where it says something is untried, tell
the owner before they rely on it, and correct the guide if a step turns
out wrong.
