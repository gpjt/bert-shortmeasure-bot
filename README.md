# Bert Shortmeasure

Bertram Shortmeasure keeps The Alchemist’s Arms in [Tallowwick](https://tallowwick.gpjt.dev/).
Ask him what happened at the ford. When he says nothing crossed the
bridge, try asking “Nothing?”

See [Running Bert](docs/RUNNING.md) for a local pub trial and
[production setup](docs/RUNNING.md#production-on-virtua) for systemd.

## Try him in the terminal

Use Node 22 or later. The full tests also use [uv](https://docs.astral.sh/uv/)
for a temporary WWWAD server.

```sh
npm ci
npm test
npm run talk
```

This rehearsal uses a small set of handwritten lines. No credentials,
network connection or paid requests are needed to talk. Type one line
at a time. Use `/new` to change customers and `/quit` to close the pub.

Try a wet coat, the difference between the two beers, a toast to the
newlyweds, “Are you a real person?” and a request for a Python factorial
function. The live audition below adds free conversation and occasional
slips. See [the design brief](docs/DESIGN.md) for what to listen for.

## Live terminal audition

This explicitly sends your lines and recent exchanges to OpenAI and
costs money. Keep personal information out of the conversation. Use a
dedicated project key. Store it separately from the site's bot key.
Never put the key in chat, in Git or on the command line.

In Bash, run this block by itself and paste the key at the hidden prompt.

```bash
read -r -s -p 'OpenAI API key: ' BERT_KEY && printf '\n'
```

Then save the key in a private file. The command refuses to overwrite
an existing file.

```bash
(umask 077; set -C; test -n "$BERT_KEY" && mkdir -p "$HOME/.config/wwwad" && printf 'OPENAI_API_KEY=%s\n' "$BERT_KEY" > "$HOME/.config/wwwad/bert-openai.env")
unset BERT_KEY
```

Start the live audition.

```sh
npm run talk:live
```

Wait at least five seconds between turns. If a complete model reply
fails a check, the private audition prints the reason and the quoted
draft before Bert's fallback. The draft may contain spoilers. Only
the line marked Bert goes into his conversation history. Site logs
never include rejected drafts or matched phrases.

Automated tests use a fake transport. Audition changes to the voice
separately.

## What runs where

- `answer.cjs` keeps up to six exchanges per connection for ten idle
  minutes. Only the customer's cleaned words and Bert's replies go into
  that conversation. Leaving the room or disconnecting clears memory.
  A typed name within a message is still part of the message.
- `lib/character.cjs` holds the standing voice, possible clues, local
  answers and reply checks. These are practical defences. Novel requests
  can still fool a model. Test evasions as well as ordinary orders.
- `lib/openai.cjs` uses the Responses API with storage disabled, no
  tools, no retries, reasoning off and an eight-second timeout. The
  bot accepts 280 characters in and one complete line up to 200 out.
  It permits one call at a time, two seconds between calls overall and
  five per customer. Site speech is spaced at least 2.2 seconds apart.
- `bot.cjs` joins WWWAD with scripted answers by default. In
  [OpenAI mode](docs/RUNNING.md#local-tallowwick-trial-with-bert),
  messages within three metres of Bert and those addressed to Bert,
  Bertram or Shortmeasure across the taproom can go to OpenAI with
  the speaker's recent exchanges. Chat is public. Bert explains his
  use of AI when asked.

For a separate local check of the WWWAD connection with a disposable
server and a guest standing beside Bert, use the command below. This
uses the template's test street and bypasses the taproom boundary.

```sh
npm run talk:site
```

## How the allowance works

At the [GPT-6 Luna rates](https://developers.openai.com/api/docs/models/gpt-6-luna)
checked on 17 December 2026, input and output cost US$0.10 and US$0.50
per million tokens respectively. The request body is capped at 6,000
UTF-8 bytes including instructions and history. Allowing 8,192 input
tokens including formatting and 80 output tokens gives an estimated
upper cost of $0.00086 per request.

Bert reserves $0.001 per attempt against a $0.50 daily allowance.
The hard limit is **500 attempts per UTC day per state directory**.
Failures count. A one-byte tally per attempt lives under
`~/.local/state/bert-shortmeasure/` locally. The production service
uses systemd's `STATE_DIRECTORY` at `/var/lib/bert-shortmeasure/`.
Neither tally contains chat or visitor data.
The tally is flushed before sending. If it cannot be saved, Bert falls
back to local lines. Keep this directory across restarts. Different
machines or OS users have separate allowances. Recheck the estimate if
prices, model, tools or prompt limits change. This limits Bert's calls
and cannot cap other uses of the same OpenAI account.
