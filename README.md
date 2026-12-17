# A World-wide WAD bot to start from

[World-wide WAD](https://github.com/gpjt/world-wide-wad) is a
cheap-and-cheerful metaverse: you do not need to be a big company to
build a world of your own. Each world is an ordinary web page that draws its
own 3D place, where visitors see each other and chat. A bot is a
program that is present in one of those places as a person is: it has a
name, stands or walks somewhere, and hears and says things. Everyone
sees it marked **BOT**.

This repository is a working bot to make your own from. It stands at a
spot, or walks a fixed round, and repeats what is said to it: say
"hello" beside it and it says "Ada: hello". It is deliberately plain.
What it answers is one small file, `answer.cjs`, and that is the place
to start changing it.

You will almost certainly build with a coding agent. `AGENTS.md` is
written for it, whichever one you use.

## Starting

On GitHub, press "Use this template" to make a repository of your own,
and clone it. You need Node 22 or later, and
[`uv`](https://docs.astral.sh/uv/), which runs the server that the
tests and `npm run talk` start on your machine (it fetches Python by
itself).

```
npm install
npm test
npm run talk
```

`npm run talk` needs nothing set up: no site, no key, no sign-in. It
puts the bot in a place on your own machine and stands you beside it.
Type a line and the bot answers. Ctrl-C stops it.

## Making it yours

1. **Change what it says**, in `answer.cjs`. Try it with `npm run
   talk`, and keep `npm test` passing: change the tests of what it
   answers along with the answers.
2. **Choose a site and a spot**: `docs/PLACING.md`. The examples here
   are for the courtyard of
   [`gpjt/wwwad-site-template`](https://github.com/gpjt/wwwad-site-template),
   so that you can try the bot in a site of your own first.
3. **Get it let in and run it**: `docs/RUNNING.md`. A bot joins a site
   only if the site's owner has listed it, by name, with a key.
4. **Rename things.** "Echo" appears in `package.json`,
   `deploy/bot.service`, `docs/RUNNING.md` and the tests. The name
   visitors see is not in this repository at all: the site's owner
   chooses it.

## Giving it a mind

`answer.cjs` may return a promise, so an answer can come from anywhere:
a language model, a database, a game. Nothing else needs to change.
[`gpjt/ivo-bot`](https://github.com/gpjt/ivo-bot) is a bot built this
way, a noodle cook who answers with a language model; read it for how
it keeps its key, limits what it spends, and says what it is.

If a model answers, three things matter more than they did:

- People should be able to find out that they are talking to one. This
  is a strong recommendation, and less obvious than it sounds: a site
  need not draw the BOT mark as plainly as the ones built so far do,
  and a model will happily play a person. Keep the rule in `answer.cjs`
  that says so when asked.
- What visitors type now leaves your machine. Say so somewhere they can
  read it, and send no more than the answer needs.
- What they type is written by strangers. Treat it as untrusted in
  whatever you pass it to.

## What is here

- `bot.cjs` the bot: its settings, who it takes to be speaking to it,
  how it joins, walks and talks. The comment at the top lists the
  settings.
- `answer.cjs` what it says back.
- `lib/route.cjs` walking a fixed round. No network and no clock.
- `route.example.json` an example round, in the template site's
  courtyard.
- `tools/talk.cjs` talk to it from the terminal (`npm run talk`).
- `tools/legs.cjs` check a round against a site's real walls
  (`docs/PLACING.md`).
- `test/` its tests, which run it beside people on a real server.
- `deploy/`, `docs/RUNNING.md` running it for real.
- `AGENTS.md` for your coding agent. `CLAUDE.md` only points to it.

The bot talks to a site through
[`wwwad-core`](https://github.com/gpjt/wwwad-core), pinned to a commit
in `package.json`. Its `docs/BOTS.md` says what a bot is to a site, and
`docs/PROTOCOL.md` what passes between them.

## Licence

Apache 2.0: see `LICENSE`.
